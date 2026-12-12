// src/wagon/environment.ts
import { Color3, Mesh, MeshBuilder, StandardMaterial, type TransformNode } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, STATION, WAGON } from "./config.ts";
import { createMaterial, MATERIALS, seededRandom } from "./materials.ts";
import { createSign } from "./signage.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { mood } from "./night.ts";
import { wavering } from "./wavering.ts";
import { addToZones, type ZoneName } from "./zones.ts";
import { wagonRoot } from "./wagon.ts";

/*
    Décorations de la gare : 8 modèles distincts, 30 objets, tous en InstancedMesh.

      M1 bancs de quai (4)              M5 barrières Vauban (4)
      M2 mâts signalétiques (4)         M6 blocs de consignes (2)
      M3 poubelles Vigipirate (3)       M7 établis (3) et fûts (3)
      M4 valises abandonnées (3)        M8 néons suspendus (4)

    Chaque modèle est caché ; ses instances sont dessinées avec SES lumières. Il est donc rangé
    dans la zone où se trouvent toutes ses instances (7 lumières au plus).

    Rien n'est resté à sa place : bancs décalés, mât penché, barrière et fût couchés, néon
    décroché. Les objets couchés ou posés au sol ne bloquent jamais la marche.

    Ce fichier contient aussi l'élément lointain : la verrière brisée et le panneau géant.
*/

const H = STATION.PLATFORM.HEIGHT;
const AY = STATION.ARRIVAL.FLOOR_Y;

/* MATÉRIAUX */
const wood    = createMaterial("deco.wood",    { color:new Color3(0.34, 0.22, 0.12) });
const green   = createMaterial("deco.green",   { color:new Color3(0.07, 0.2, 0.12), specular:0.2 });
const bag     = createMaterial("deco.bag",     { color:new Color3(0.55, 0.75, 0.6), alpha:0.4, specular:0.5 });
const leather = createMaterial("deco.leather", { color:new Color3(0.22, 0.09, 0.06), specular:0.2 });
const galva   = createMaterial("deco.galva",   { color:new Color3(0.5, 0.53, 0.56), specular:0.5, roughness:64 });
const locker  = createMaterial("deco.locker",  { color:PALETTE.BLEU_NUIT.scale(2.6), specular:0.3 });
const drum    = createMaterial("deco.drum",    { color:new Color3(0.38, 0.16, 0.06), specular:0.3 });

/* OUTILS */
// Un pavé d'un modèle : dimensions puis position, par rapport au pied de l'objet
type Part = [w:number, h:number, d:number, x:number, y:number, z:number];

// Prépare un modèle caché : matériau, collisions et zone d'éclairage (héritées par les instances)
function prepare(mesh:Mesh, material:StandardMaterial | null, zones:ZoneName[], solid:boolean):Mesh {
    if( material ) mesh.material = material;
    mesh.isVisible       = false;
    mesh.isPickable      = false;
    mesh.checkCollisions = solid;
    addToZones(mesh, zones);
    return mesh;
}
// Modèle fait de plusieurs pavés fusionnés en un seul mesh
function model(name:string, parts:Part[], material:StandardMaterial, zones:ZoneName[], solid = true):Mesh {
    const boxes = parts.map(([w, h, d, x, y, z], i) => {
        const box = MeshBuilder.CreateBox(`${name}.${i}`, { width:w, height:h, depth:d }, scene);
        box.position.set(x, y, z);
        return box;
    });
    const mesh = Mesh.MergeMeshes(boxes, true)!;
    mesh.name = name;
    return prepare(mesh, material, zones, solid);
}
// Pose un objet : une instance de chacun des modèles qui le composent
let count = 0;
// (tiltX / tiltZ : l'objet penche ou gît au sol ; solid = false : on peut marcher à travers)
function place(sources:Mesh[], x:number, y:number, z:number, rotationY = 0, tiltX = 0, tiltZ = 0, solid = true):void {
    for (const source of sources) {
        const instance = source.createInstance(`${source.name}.${count}`);
        instance.position.set(x, y, z);
        instance.rotation.set(tiltX, rotationY, tiltZ);
        instance.checkCollisions = solid && source.checkCollisions;
        instance.isPickable      = false;
    }
    count++;
}

/* M1 - BANCS DE QUAI (dossier contre le mur : le banc est tourné de +90°) */
const benchSeat = model("deco.bench.wood", [
    [2, 0.06, 0.14, 0, 0.46, -0.17], [2, 0.06, 0.14, 0, 0.46, 0], [2, 0.06, 0.14, 0, 0.46, 0.17],
    [2, 0.14, 0.05, 0, 0.68, 0.27], [2, 0.14, 0.05, 0, 0.88, 0.3],
], wood, ["quai"]);
const benchLegs = model("deco.bench.steel", [-0.85, 0.85].flatMap((x):Part[] => [
    [0.07, 0.46, 0.46, x, 0.23, 0], [0.07, 0.55, 0.06, x, 0.7, 0.25],
]), MATERIALS.steelPlain, ["quai"]);
// [x, z, écart d'angle] : bousculés dans la fuite, ils ne sont plus alignés contre le mur
[[9.9, -33, 0.04], [9.35, -14, 0.45], [9.85, 2, -0.1], [9.2, 20, -0.6]].forEach(([x, z, r]) =>
    place([benchSeat, benchLegs], x, H, z, Math.PI / 2 + r));

/* M2 - MÂTS SIGNALÉTIQUES « VOIE 6 / 8847 » (la plaque, une seule texture, est instanciée) */
const mastPole = model("deco.mast.pole", [[0.09, 2.6, 0.09, 0, 1.3, 0]], MATERIALS.steelPlain, ["quai"]);
const mastPlate = createSign("deco.mast.plate", {
    width:0.85, height:0.55, emissive:true, glow:0.85, doubleSided:true, border:PALETTE.HEX.BLANC,
    lines:[
        { text:"VOIE 6", size:0.36, weight:700, align:"center" },
        { text:"8847",   size:0.3,  weight:700, align:"center", color:PALETTE.HEX.AMBRE },
    ],
});
// La plaque est déplacée en haut du mât directement dans ses sommets (même origine que le pied)
mastPlate.position.y = 2.7;
mastPlate.bakeCurrentTransformIntoVertices();
mastPlate.isVisible  = false;
mastPlate.isPickable = false;
// [z, orientation, inclinaison] : un mât a été heurté, un autre a tourné
[[-31, 0, 0], [-5, 0.5, 0], [12, -0.2, 0.17], [22, 0, -0.04]].forEach(([z, r, tilt]) =>
    place([mastPole, mastPlate], 6.9, H, z, r, 0, tilt));

/* M3 - POUBELLES VIGIPIRATE (arceau + sac transparent) */
const ring = MeshBuilder.CreateTorus("deco.bin.ring", { diameter:0.5, thickness:0.04, tessellation:20 }, scene);
ring.position.y = 0.92;
const stem = MeshBuilder.CreateBox("deco.bin.stem", { width:0.05, height:0.95, depth:0.05 }, scene);
stem.position.set(0, 0.475, 0.27);
const binFrame = prepare(Mesh.MergeMeshes([ring, stem], true)!, green, ["quai"], true);
binFrame.name = "deco.bin.frame";
const sack = MeshBuilder.CreateCylinder("deco.bin.bag", { diameterTop:0.46, diameterBottom:0.34, height:0.8, tessellation:14 }, scene);
sack.position.y = 0.5;
sack.bakeCurrentTransformIntoVertices();
prepare(sack, bag, ["quai"], false);
[[-21, 0], [9, 0.22], [28, -0.16]].forEach(([z, tilt]) => place([binFrame, sack], 9.8, H, z, 0, 0, tilt)); // Deux penchent

/* M4 - VALISES ABANDONNÉES dans le hall */
export const suitcaseModel = model("deco.suitcase", [
    [0.75, 0.52, 0.27, 0, 0.27, 0], [0.04, 0.12, 0.04, -0.12, 0.58, 0], [0.04, 0.12, 0.04, 0.12, 0.58, 0], [0.28, 0.04, 0.05, 0, 0.65, 0],
], leather, ["hall"]);
place([suitcaseModel], 7.2, H, 47, 0.4);
place([suitcaseModel], 13, H + 0.14, 54, 2.1, Math.PI / 2, 0, false); // Tombée à plat
place([suitcaseModel], 5.5, H, 63, -0.9);

/* M5 - BARRIÈRES DE CHANTIER VAUBAN : deux lisses, onze barreaux, deux pieds */
const vauban = model("deco.vauban", [
    [2, 0.05, 0.05, 0, 1.05, 0], [2, 0.05, 0.05, 0, 0.22, 0],
    // Les barreaux des extrémités descendent jusqu'au sol, les autres s'arrêtent à la lisse basse
    ...Array.from({ length:11 }, (_, i):Part => [0.035, i % 10 ? 0.83 : 1.05, 0.035, -1 + i * 0.2, i % 10 ? 0.63 : 0.53, 0]),
    [0.06, 0.05, 0.6, -0.9, 0.025, 0], [0.06, 0.05, 0.6, 0.9, 0.025, 0],
], galva, ["hall"]);
[[4.2, 71, 0.12], [6.4, 71.5, -0.3], [10.9, 70.4, 0.55]].forEach(([x, z, r]) => place([vauban], x, H, z, r));
place([vauban], 8.7, H + 0.04, 69.6, -0.25, -Math.PI / 2, 0, false); // La quatrième a été renversée

/* M6 - BLOCS DE CONSIGNES MÉTALLIQUES (salle d'arrivée) : caisson + 12 portes en relief */
const lockerBody = model("deco.locker.body", [[3, 2.2, 0.6, 0, 1.1, 0]], MATERIALS.steelPlain, ["arrival"]);
const lockerDoors = model("deco.locker.doors", Array.from({ length:12 }, (_, i):Part =>
    [0.68, 0.64, 0.04, -1.1 + (i % 4) * 0.735, 0.42 + Math.floor(i / 4) * 0.69, -0.31]), locker, ["arrival"], false);
for (const z of [29, 41]) place([lockerBody, lockerDoors], 105.6, AY + H, z, Math.PI / 2);

/* M7 - ÉTABLIS ET FÛTS (quai du dépôt technique) */
const bench = model("deco.workbench", [
    [2, 0.08, 0.8, 0, 0.88, 0], [1.9, 0.05, 0.7, 0, 0.3, 0],
    ...[-0.93, 0.93].flatMap(x => [-0.33, 0.33].map((z):Part => [0.08, 0.86, 0.08, x, 0.43, z])),
], MATERIALS.steelPlain, ["depot"]);
place([bench], 48, H, 111);
place([bench], 40.8, H, 107.4, 0.24);  // Établis poussés de travers
place([bench], 55.2, H, 107.5, -0.38); // (celui du rapport, au centre, reste en place)
const barrel = MeshBuilder.CreateCylinder("deco.barrel", { diameter:0.62, height:0.92, tessellation:18 }, scene);
barrel.position.y = 0.46;
barrel.bakeCurrentTransformIntoVertices();
prepare(barrel, drum, ["depot"], true);
for (const [x, z] of [[39.3, 111.6], [39.6, 112.6]]) place([barrel], x, H, z);
place([barrel], 56.6, H + 0.31, 110, 0.7, 0, Math.PI / 2, false); // Un fût a roulé

/* M8 - LUMINAIRES NÉONS SUSPENDUS (hall) */
const hanger = model("deco.neon.housing", [
    [0.3, 0.1, 1.8, 0, 0, 0], [0.02, 1.4, 0.02, 0, 0.75, -0.75], [0.02, 1.4, 0.02, 0, 0.75, 0.75],
], MATERIALS.steelPlain, ["hall"], false);
const hangingTube = model("deco.neon.tube", [[0.2, 0.05, 1.65, 0, -0.07, 0]], MATERIALS.neonTube, ["hall"], false);
// L'un des luminaires agonise : son tube a un matériau à part pour pouvoir vaciller
const dyingMaterial = MATERIALS.neonTube.clone("deco.neon.dying") as StandardMaterial;
const dyingTube = model("deco.neon.tube.dying", [[0.2, 0.05, 1.65, 0, -0.07, 0]], dyingMaterial, ["hall"], false);
place([hanger, hangingTube], 8, 6.4, 38);
place([hanger, dyingTube],   8, 6.4, 48);
place([hanger, hangingTube], 8, 5.9, 60, 0.15, 0.42); // Un câble a lâché : il pend de travers
place([hanger, hangingTube], 8, 6.4, 70, -0.1);
const dying = wavering(0.8, 3);
const DYING_GLOW = PALETTE.NEON.scale(0.8);
hooksRenderLoop.set("environment.dyingNeon", (dt:number) => {
    DYING_GLOW.scaleToRef(dying(dt) * mood.power, dyingMaterial.emissiveColor);
});

/* ========================================================================== */
/* FUITE PRÉCIPITÉE : poubelles renversées, valises perdues, bancs, détritus    */
/* ========================================================================== */
// Les instances héritent des lumières de leur modèle : chaque zone a donc son propre modèle (clone)
function variant(source:Mesh, zones:ZoneName[], solid = source.checkCollisions):Mesh {
    const copy = source.clone(`${source.name}.${zones.join("-")}`);
    return prepare(copy, null, zones, solid);
}
// Pose un objet basculé ou couché
function drop(sources:Mesh[], x:number, y:number, z:number, rx:number, ry:number, rz:number, parent:TransformNode | null = null):void {
    for (const source of sources) {
        const instance = source.createInstance(`${source.name}.drop.${count}`);
        instance.parent = parent;
        instance.position.set(x, y, z);
        instance.rotation.set(rx, ry, rz);
        instance.isPickable      = false;
        instance.checkCollisions = false; // Débris : aucune collision, rien ne bloque la partie
    }
    count++;
}
const LYING = Math.PI / 2;

// Détritus : feuilles et billets froissés
const litterMaterial = createMaterial("deco.litter", { color:new Color3(0.72, 0.7, 0.62), emissive:new Color3(0.04, 0.04, 0.035) });
const litter = model("deco.litter", [[0.21, 0.006, 0.15, 0, 0, 0], [0.09, 0.04, 0.07, 0.2, 0.015, 0.12], [0.06, 0.006, 0.12, -0.18, 0, -0.14]], litterMaterial, ["quai"], false);
const clothes = createMaterial("deco.cloth", { color:new Color3(0.16, 0.2, 0.34) });
// Vêtements échappés d'une valise ouverte
const spill = model("deco.spill", [[0.4, 0.03, 0.22, 0, 0.015, 0], [0.18, 0.05, 0.3, 0.28, 0.025, 0.1], [0.3, 0.02, 0.12, -0.22, 0.01, -0.16]], clothes, ["quai"], false);

// QUAI : poubelles renversées (sac répandu), une cassée, valises et détritus
const bagSource = variant(suitcaseModel, ["quai"], false);
drop([binFrame, sack], 8.5, H + 0.27, -27.5, 0, 0.6, LYING);
drop([binFrame, sack], 8.9, H + 0.27, 5.5, LYING, 2.2, 0);
drop([binFrame], 7.8, H, 24, 0.5, 1.1, 0.35); // Arceau tordu, sac arraché
drop([bagSource], 8.2, H + 0.14, -30, LYING, 0.8, 0);
drop([spill], 7.7, H, -29.4, 0, 0.5, 0);
drop([bagSource], 4.6, H, -8, 0, 2.4, 0);
drop([bagSource], 7.6, H + 0.14, 14, LYING, -1.2, 0);
drop([spill], 8.1, H, 14.7, 0, 2, 0);
[[7.6, -27], [8.1, -26.2], [6.8, -28], [8.4, 6.4], [9.2, 4.6], [5.4, -12], [6.5, 11], [4.4, 21], [8, 23.4], [5, -33]].forEach(([x, z], i) =>
    drop([litter], x, H + 0.012, z, 0, i * 1.7, 0));

// HALL : bancs (dont un renversé), poubelles et valises
const hallSeat = variant(benchSeat, ["hall"]), hallLegs = variant(benchLegs, ["hall"]);
[[21.5, 46, 0.35], [20.8, 55, -0.12], [21.3, 64, -0.55]].forEach(([x, z, r]) => place([hallSeat, hallLegs], x, H, z, Math.PI / 2 + r));
drop([hallSeat, hallLegs], 11.5, H + 0.32, 49, 0, 0.4, -LYING * 0.95);
const hallBin = variant(binFrame, ["hall"], false), hallSack = variant(sack, ["hall"], false);
drop([hallBin, hallSack], 10.2, H + 0.27, 45, 0, -0.9, LYING);
drop([hallBin, hallSack], 15.5, H + 0.27, 66, LYING, 0.3, 0);
const hallBag = variant(suitcaseModel, ["hall"], false), hallLitter = variant(litter, ["hall"]), hallSpill = variant(spill, ["hall"]);
drop([hallBag], 9.6, H + 0.14, 52.5, LYING, 1.4, 0);
drop([hallSpill], 10.3, H, 52.9, 0, 0.9, 0);
drop([hallBag], 17, H, 46.5, 0, -0.5, 0);
drop([hallBag], 6.8, H + 0.14, 57.5, -LYING, 2.9, 0);
[[10.8, 45.6], [11.4, 44.4], [9, 51], [13, 58], [7, 66], [16, 62], [8.5, 42]].forEach(([x, z], i) => drop([hallLitter], x, H + 0.012, z, 0, i * 2.3, 0));

// DÉPÔT et TERMINUS : un banc, une valise oubliée
const depotBag = variant(suitcaseModel, ["depot"], false);
drop([depotBag], 50.4, H + 0.14, 113.6, LYING, 0.7, 0);
const arrivalSeat = variant(benchSeat, ["arrival"]), arrivalLegs = variant(benchLegs, ["arrival"]), arrivalBag = variant(suitcaseModel, ["arrival"], false);
place([arrivalSeat, arrivalLegs], 104.8, AY + H, 25.8, Math.PI);
drop([arrivalBag], 98.4, AY + H + 0.14, 31.5, LYING, 2.1, 0);

// RAMES : bagages abandonnés dans la voiture 6 (enfants du wagon) et au pied des rames garées
const wagonBag = variant(suitcaseModel, ["wagon"], false), wagonLitter = variant(litter, ["wagon"]);
const F = WAGON.FLOOR_Y;
drop([wagonBag], -1.15, F + 0.5, 0.25, 0, 0.3, 0, wagonRoot);            // Sur un siège
drop([wagonBag], -1.2, F + 0.64, -3.35, LYING, 1.3, 0, wagonRoot);       // Couché sur un autre
drop([wagonBag], 1.2, F + 0.5, -4.55, 0, -0.4, 0, wagonRoot);
drop([wagonBag], -0.62, F + 0.14, -2.9, -LYING, 0.2, 0, wagonRoot);      // Tombé au bord du couloir
drop([wagonBag], 1.5, F, 5.2, 0, 1.2, 0, wagonRoot);                     // Oublié près de la porte
[[0.3, -1.8], [-0.2, 1.9], [0.7, 4.1]].forEach(([x, z], i) => drop([wagonLitter], x, F + 0.012, z, 0, i * 2, 0, wagonRoot));
const yardBag = variant(suitcaseModel, ["exterieur"], false);
drop([yardBag], -2.75, 0.14, -1, LYING, 0.4, 0);
drop([yardBag], -2.8, 0.14, 11, -LYING, 1.9, 0);

// LAISSÉ EN PLAN : vêtements, bagages ouverts, planches arrachées aux bancs
const plank = model("deco.plank", [[1.6, 0.05, 0.13, 0, 0.025, 0], [0.5, 0.05, 0.13, 0.35, 0.025, 0.34]], wood, ["quai"], false);
[[8.6, -13.2, 0.7], [8.4, 20.8, 2.1], [8.8, -32, -0.4]].forEach(([x, z, r]) => drop([plank], x, H + 0.012, z, 0, r, 0));
[[5.2, -19, 0.3], [7.9, -2.5, 1.9], [3.9, 5, -0.8], [8.9, 17.5, 2.7], [6.2, 26.5, 0.9]].forEach(([x, z, r]) =>
    drop([spill], x, H + 0.014, z, 0, r, 0));
[[3.6, -17], [7.2, -11], [8.8, -6], [4.8, 2], [7.4, 17], [3.4, 27], [9.1, -36]].forEach(([x, z], i) =>
    drop([litter], x, H + 0.02, z, 0, i * 1.1 + 0.4, 0));
const hallPlank = variant(plank, ["hall"]);
drop([hallPlank], 20.2, H + 0.012, 45, 0, 1.2, 0);
drop([hallPlank], 12.6, H + 0.012, 48.2, 0, -0.6, 0);
[[19.8, 54, 0.4], [14.5, 60, 2.2], [8.2, 46, -1.1], [5.6, 73, 1.4]].forEach(([x, z, r]) => drop([hallSpill], x, H + 0.014, z, 0, r, 0));
const depotLitter = variant(litter, ["depot"]), depotSpill = variant(spill, ["depot"]), depotPlank = variant(plank, ["depot"]);
drop([depotSpill], 45.6, H + 0.014, 113, 0, 1.1, 0);
drop([depotPlank], 54.2, H + 0.012, 112.4, 0, 0.5, 0);
[[41.8, 113.6], [46.9, 108.8], [51.5, 110.2], [55, 114]].forEach(([x, z], i) => drop([depotLitter], x, H + 0.02, z, 0, i * 1.9, 0));
const arrivalLitter = variant(litter, ["arrival"]), arrivalSpill = variant(spill, ["arrival"]);
drop([arrivalBag], 102.6, AY + H, 40.5, 0, 0.6, 0);
drop([arrivalSpill], 99.2, AY + H + 0.014, 31, 0, -0.7, 0);
[[98, 28], [101.5, 33], [99.6, 39], [103.4, 43]].forEach(([x, z], i) => drop([arrivalLitter], x, AY + H + 0.02, z, 0, i * 2.1, 0));
const wagonSpill = variant(spill, ["wagon"]);
drop([wagonSpill], -1.15, F + 0.52, -1.75, 0, 0.4, 0, wagonRoot);  // Veste oubliée sur un siège
drop([wagonSpill], 0.2, F + 0.014, 0.9, 0, 1.7, 0, wagonRoot);     // Affaires piétinées dans l'allée

/* ========================================================================== */
/* AU LOIN : VERRIÈRE BRISÉE ET PANNEAU « 8847 - VOIE FERMÉE »                 */
/* ========================================================================== */
// Vitres brisées : un seul dessin (trou en étoile + fissures), instancié sur la verrière
const brokenPane = createSign("deco.brokenPane", {
    width:3, height:3, emissive:true, glow:1, background:"transparent", resolution:170, lines:[],
    decorate:(ctx, w, h) => {
        const rand = seededRandom(1347);
        const spikes = 18;
        // Point à la distance r (fraction de la largeur) du centre, dans la direction a
        const at = (a:number, r:number) => [w / 2 + Math.cos(a) * r * w, h / 2 + Math.sin(a) * r * h] as const;
        // Trou : rayons alternativement longs et courts → éclats pointus
        ctx.fillStyle = "rgba(3, 6, 14, 0.95)";
        ctx.beginPath();
        for (let i = 0; i < spikes; i++) ctx.lineTo(...at(i / spikes * Math.PI * 2, i % 2 ? 0.09 + rand() * 0.08 : 0.2 + rand() * 0.14));
        ctx.fill();
        // Fissures en ligne brisée qui rayonnent jusqu'au bord, reliées par quelques éclats
        ctx.strokeStyle = "rgba(205, 225, 255, 0.9)";
        ctx.lineWidth   = w * 0.011;
        for (let i = 0; i < 11; i++) {
            const a = i / 11 * Math.PI * 2 + rand() * 0.4;
            ctx.beginPath();
            ctx.moveTo(...at(a, 0.12));
            ctx.lineTo(...at(a + (rand() - 0.5) * 0.35, 0.3));
            ctx.lineTo(...at(a + (rand() - 0.5) * 0.3, 0.38 + rand() * 0.11));
            ctx.moveTo(...at(a, 0.27));
            ctx.lineTo(...at(a + 0.55, 0.23 + rand() * 0.1));
            ctx.stroke();
        }
    },
});
brokenPane.material!.fogEnabled = false;
brokenPane.isVisible  = false;
brokenPane.isPickable = false;
const Z_GLASS = STATION.HALL.Z_END - 0.12;
[[-1.5, 17.5, 1.2], [3, 20, 0.9], [13.5, 18.5, 1.4], [19, 14.5, 1.1], [22, 11, 0.7], [6.5, 22.5, 0.7], [-4, 12.5, 0.9]].forEach(([x, y, scale], i) => {
    const pane = brokenPane.createInstance(`deco.brokenPane.${i}`);
    pane.position.set(x, y, Z_GLASS);
    pane.scaling.set(scale, scale, 1);
    pane.rotation.z = i * 2.3; // Chaque impact tourné différemment
    pane.isPickable = false;
});

// Panneau à diodes géant : texte rouge découpé par une grille noire (effet matriciel)
const matrix = createSign("deco.farSign", {
    width:17, height:2.6, emissive:true, glow:1.5, background:"#100203", resolution:120,
    lines:[{ text:"8847 - VOIE FERMÉE", size:0.62, weight:700, color:"#ff2a2a", align:"center", font:`"Consolas", "Courier New", monospace` }],
    decorate:(ctx, w, h) => {
        ctx.fillStyle = "rgba(0, 0, 0, 0.75)";
        const step = h / 30;
        for (let x = 0; x < w; x += step) ctx.fillRect(x, 0, step * 0.28, h);
        for (let y = 0; y < h; y += step) ctx.fillRect(0, y, w, step * 0.28);
    },
});
matrix.position.set(9, 12.4, STATION.HALL.Z_END - 0.35);
matrix.isPickable = false;
matrix.material!.fogEnabled = false; // Visible depuis le bout du quai

// Halo rouge pulsant derrière le panneau : un grand disque additif qui « bat » comme une balise,
// pour que l'œil soit attiré depuis le bout du quai (aucune lumière ajoutée)
const beacon = MeshBuilder.CreatePlane("deco.farBeacon", { width:30, height:9 }, scene);
const beaconMaterial = new StandardMaterial("deco.farBeacon.material", scene);
beaconMaterial.disableLighting = true;
beaconMaterial.emissiveColor   = new Color3(1, 0.1, 0.08);
beaconMaterial.alpha           = 0.12;
beaconMaterial.alphaMode       = 1; // ALPHA_ADD : le halo éclaire sans masquer
beaconMaterial.fogEnabled      = false;
beacon.material   = beaconMaterial;
beacon.position.set(9, 12.4, STATION.HALL.Z_END - 0.5);
beacon.isPickable = false;
let beaconClock = 0;
hooksRenderLoop.set("deco.farBeacon", (dt:number) => {
    beaconClock += dt;
    // Pulsation lente (≈ 0,6 Hz) entre 0,08 et 0,3 de transparence
    beaconMaterial.alpha = 0.19 + 0.11 * Math.sin(beaconClock * 3.8);
});
