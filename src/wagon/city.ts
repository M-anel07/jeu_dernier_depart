// src/wagon/city.ts
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Texture, Vector4 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { createMaterial, MATERIALS, seededRandom } from "./materials.ts";
import { mood } from "./night.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { addToZones } from "./zones.ts";

/*
    La ville autour de la gare. Tout est hors d'atteinte du joueur : aucune collision.

      - le sol est prolongé autour du ballast ;
      - des immeubles proches : 3 modèles avec toit débordant, en InstancedMesh, fenêtres allumées ;
      - des réverbères le long des rues, avec leur flaque de lumière (InstancedMesh) ;
      - une ligne de toits lointaine : un seul cylindre ajouré tout autour de la scène ;
      - des arbres (3 modèles : feuillu, sapin, arbre nu, en InstancedMesh).

    Aucune lumière n'est ajoutée : la zone « exterieur » (ambiance, lune, phares) suffit, et les
    fenêtres allumées sont de simples textures émissives.
*/

const rand = seededRandom(2024);

// Range un modèle dans la zone d'éclairage extérieure et le désactive comme objet de jeu
function outdoor(mesh:Mesh):Mesh {
    addToZones(mesh, ["exterieur"]);
    mesh.isPickable      = false;
    mesh.checkCollisions = false;
    return mesh;
}

/* ========================================================================== */
/* SOL AU-DELÀ DU BALLAST                                                      */
/* ========================================================================== */
// Bandes qui entourent le sol de la gare sans le recouvrir, et sans passer sur le massif du
// tunnel (x 74 → 130, z 10 → 150) : [xMin, xMax, zMin, zMax]
for (const [i, [x0, x1, z0, z1]] of ([
    [-170,  -60, -170, 230],  // Ouest
    [ 130,  230, -170, 230],  // Est
    [ -60,  130, -170, -70],  // Sud
    [  74,  130,  -70,  10],  // Entre le sol de la gare et le massif
    [ -60,  130,  150, 230],  // Nord
] as const).entries()) {
    const ground = outdoor(MeshBuilder.CreateBox(`city.ground.${i}`, { width:x1 - x0, height:0.5, depth:z1 - z0 }, scene));
    ground.position.set((x0 + x1) / 2, -0.25, (z0 + z1) / 2);
    ground.material = MATERIALS.signNavy;
}

/* ========================================================================== */
/* FAÇADES : une texture de jour et une texture des fenêtres allumées          */
/* ========================================================================== */
// Chaque motif représente 4 fenêtres de large sur 4 étages, soit 10 m × 12 m
const TILE_W = 10, TILE_H = 12;
function facadeTexture(name:string, lit:boolean):DynamicTexture {
    const texture = new DynamicTexture(name, { width:256, height:256 }, scene, true);
    const ctx     = texture.getContext() as unknown as CanvasRenderingContext2D;
    const random  = seededRandom(613); // Même graine : les fenêtres des deux textures coïncident
    ctx.fillStyle = lit ? "#05070c" : "#7d8597";
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
            const draw = random(), on = draw < 0.3; // Un peu moins d'une fenêtre sur trois reste éclairée
            ctx.fillStyle = lit ? (on ? (draw < 0.06 ? "#B5DBDD" : "#e9a52c") : "#05070c") : "#232c3a";
            ctx.fillRect(col * 64 + 18, row * 64 + 16, 28, 36);
        }
        if( !lit ) {
            ctx.fillStyle = "#555d6b"; // Bandeau d'étage
            ctx.fillRect(0, row * 64 + 58, 256, 6);
        }
    }
    texture.update();
    texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
    return texture;
}
const facade  = facadeTexture("city.facade.day", false);
const windows = facadeTexture("city.facade.lit", true);
const facadeMaterial = createMaterial("city.facade", { texture:facade, specular:0 });
facadeMaterial.emissiveTexture = windows;
const roofMaterial = createMaterial("city.roof", { color:new Color3(0.2, 0.22, 0.3), emissive:new Color3(0.03, 0.035, 0.055), specular:0 });

/* ========================================================================== */
/* IMMEUBLES PROCHES                                                           */
/* ========================================================================== */
// Pavé dont les UV répètent le motif selon sa taille réelle : les fenêtres gardent la même taille
function block(name:string, w:number, h:number, d:number):Mesh {
    const side = (length:number) => new Vector4(0, 0, length / TILE_W, h / TILE_H);
    const roof = new Vector4(0, 0, 0.02, 0.02); // Le dessus est caché sous le toit
    // Ordre des faces d'une boîte Babylon : arrière, avant, droite, gauche, dessus, dessous
    const walls = MeshBuilder.CreateBox(`${name}.walls`, {
        width:w, height:h, depth:d, wrap:true,
        faceUV:[side(w), side(w), side(d), side(d), roof, roof],
    }, scene);
    walls.position.y = h / 2;
    walls.material   = facadeMaterial;
    // Toit débordant et cheminée technique : la silhouette n'est plus un simple pavé
    const cornice = MeshBuilder.CreateBox(`${name}.cornice`, { width:w + 0.7, height:0.6, depth:d + 0.7 }, scene);
    cornice.position.y = h + 0.3;
    const hut = MeshBuilder.CreateBox(`${name}.hut`, { width:w * 0.35, height:1.8, depth:d * 0.4 }, scene);
    hut.position.set(w * 0.18, h + 1.5, -d * 0.1);
    cornice.material = hut.material = roofMaterial;
    // Fusion en un seul modèle à plusieurs matériaux ; son origine est au pied de l'immeuble
    const mesh = outdoor(Mesh.MergeMeshes([walls, cornice, hut], true, true, undefined, false, true)!);
    mesh.name      = name;
    mesh.isVisible = false;
    return mesh;
}
const models = [block("city.tower", 9, 27, 9), block("city.block", 13, 17, 10), block("city.house", 10, 11, 9)];

let count = 0;
function building(x:number, z:number, kind?:number):void {
    const model    = models[kind ?? Math.floor(rand() * models.length)];
    const instance = model.createInstance(`city.building.${count++}`);
    instance.position.set(x + (rand() - 0.5) * 4, 0, z + (rand() - 0.5) * 4);
    instance.rotation.y = Math.floor(rand() * 4) * Math.PI / 2; // Façade différente à chaque fois
    instance.scaling.y  = 0.8 + rand() * 0.45;
    instance.isPickable = false;
}
// Est : petites maisons derrière le quai, puis immeubles ; on s'arrête avant le dépôt.
// La bande x 11 → 33 derrière le quai reste libre : ce sont les tunnels et les salles (annex.ts)
for (let z = -56; z <= 18; z += 15) building(43, z, 2);
for (let z = -56; z <= 92; z += 17) { building(55, z); building(71, z + 8); }
// Ouest, au-delà du triage
for (let z = -60; z <= 150; z += 16) { building(-40, z); building(-58, z + 8); }
// Sud (derrière le joueur au départ) et nord (derrière la verrière)
for (let x = -52; x <= 68; x += 16) { building(x, -66); building(x + 8, -88); }
for (let x = -60; x <= 72; x += 17) { building(x, 166); building(x + 8, 190, 0); }

/* ========================================================================== */
/* LIGNE DE TOITS LOINTAINE                                                    */
/* ========================================================================== */
const skylineTexture = new DynamicTexture("city.skyline.texture", { width:2048, height:256 }, scene, true);
const sky = skylineTexture.getContext() as unknown as CanvasRenderingContext2D;
sky.clearRect(0, 0, 2048, 256); // Fond transparent : on voit le ciel au-dessus des toits
for (let x = 0; x < 2048; ) {
    const w = 18 + rand() * 50, h = 45 + rand() * (rand() < 0.1 ? 190 : 100);
    sky.fillStyle = "#000000"; // Silhouette noire : sa couleur vient de l'émissif du matériau
    sky.fillRect(x, 256 - h, w + 1, h);
    sky.fillStyle = "#8a6420";
    for (let k = 0; k < w * h * 0.0016; k++) sky.fillRect(x + 3 + rand() * (w - 8), 260 - h + rand() * (h - 16), 2, 3);
    x += w;
}
skylineTexture.update();
skylineTexture.hasAlpha = true;

const skylineMaterial = new StandardMaterial("city.skyline.material", scene);
skylineMaterial.disableLighting = true;
skylineMaterial.backFaceCulling = false;          // On voit le cylindre de l'intérieur
skylineMaterial.fogEnabled      = false;          // La teinte jour / nuit remplace la brume
skylineMaterial.emissiveTexture = skylineTexture; // Fenêtres lointaines
skylineMaterial.opacityTexture  = skylineTexture; // Découpe des toits
const skyline = MeshBuilder.CreateCylinder("city.skyline", {
    diameter:440, height:46, tessellation:64, cap:Mesh.NO_CAP,
}, scene);
skyline.position.set(20, 22, 40);
skyline.material   = skylineMaterial;
skyline.isPickable = false;
skyline.alphaIndex = 1; // Dessiné après le ciel de jour, avant les vitres

/* ========================================================================== */
/* RÉVERBÈRES                                                                  */
/* ========================================================================== */
const postMaterial = createMaterial("city.lamp.post", { color:new Color3(0.08, 0.1, 0.14) });
const headMaterial = createMaterial("city.lamp.head", { color:Color3.Black(), emissive:new Color3(1, 0.72, 0.3) });
const post = MeshBuilder.CreateCylinder("city.lamp.pole", { diameter:0.18, height:7, tessellation:6 }, scene);
post.position.y = 3.5;
post.material   = postMaterial;
const head = MeshBuilder.CreateSphere("city.lamp.globe", { diameter:0.6, segments:6 }, scene);
head.position.y = 7.1;
head.material   = headMaterial;
const streetLamp = outdoor(Mesh.MergeMeshes([post, head], true, true, undefined, false, true)!);
streetLamp.name      = "city.lamp";
streetLamp.isVisible = false;

let lamps = 0;
// Une file de réverbères de (x0, z0) à (x1, z1)
function street(x0:number, z0:number, x1:number, z1:number, step:number):void {
    const total = Math.floor(Math.hypot(x1 - x0, z1 - z0) / step);
    for (let i = 0; i <= total; i++) {
        const instance = streetLamp.createInstance(`city.lamp.${lamps++}`);
        instance.position.set(x0 + (x1 - x0) * i / total, 0, z0 + (z1 - z0) * i / total);
        instance.isPickable = false;
    }
}
street(36, -54, 36, 92, 14);    // Rue derrière les salles du quai
street(-30, -46, -30, 140, 14); // Boulevard ouest
street(-22, -50, 30, -50, 13);  // Sud

/* ========================================================================== */
/* ARBRES                                                                      */
/* ========================================================================== */
// Une légère émission garde les feuillages lisibles dans la nuit
const bark   = createMaterial("city.bark",    { color:new Color3(0.3, 0.22, 0.16), emissive:new Color3(0.04, 0.03, 0.025), specular:0 });
const needle = createMaterial("city.needles", { color:new Color3(0.14, 0.34, 0.24), emissive:new Color3(0.025, 0.065, 0.05), specular:0 });
const leaves = createMaterial("city.leaves",  { color:new Color3(0.26, 0.36, 0.2), emissive:new Color3(0.045, 0.065, 0.04), specular:0 });

// Fusionne les morceaux d'un arbre (chacun avec son matériau) en un modèle à instancier
function treeModel(name:string, parts:Mesh[]):Mesh {
    const mesh = outdoor(Mesh.MergeMeshes(parts, true, true, undefined, false, true)!);
    mesh.name      = name;
    mesh.isVisible = false;
    return mesh;
}
// Tronc commun aux trois modèles
function trunk(height:number, top:number, bottom:number):Mesh {
    const mesh = MeshBuilder.CreateCylinder("city.trunk", { diameterTop:top, diameterBottom:bottom, height, tessellation:7 }, scene);
    mesh.position.y = height / 2;
    mesh.material   = bark;
    return mesh;
}
// Branche partant de la hauteur `base`, tournée de `turn` autour du tronc et inclinée de `tilt`
function branch(base:number, turn:number, tilt:number, length:number):Mesh {
    const mesh = MeshBuilder.CreateCylinder("city.branch", { diameterTop:0.03, diameterBottom:0.13, height:length, tessellation:5 }, scene);
    // Le centre de la branche est à mi-longueur le long de sa direction (sinus / cosinus)
    mesh.position.set(
        Math.sin(turn) * Math.sin(tilt) * length / 2,
        base + Math.cos(tilt) * length / 2,
        Math.cos(turn) * Math.sin(tilt) * length / 2,
    );
    mesh.rotation.set(tilt, turn, 0);
    mesh.material = bark;
    return mesh;
}
// Arbre nu : neuf branches réparties selon l'angle d'or (≈ 2.4 rad)
const bare = treeModel("city.tree.bare", [
    trunk(4.6, 0.14, 0.42),
    ...Array.from({ length:9 }, (_, i) => branch(2.2 + i * 0.28, i * 2.4, 0.6 + rand() * 0.45, 1.3 + rand() * 1.4)),
]);
// Sapin : quatre étages de plus en plus étroits
const pine = treeModel("city.tree.pine", [
    trunk(1.6, 0.26, 0.4),
    ...[0, 1, 2, 3].map((i) => {
        const cone = MeshBuilder.CreateCylinder("city.cone", { diameterTop:0.1, diameterBottom:3.4 - i * 0.7, height:1.9, tessellation:11 }, scene);
        cone.position.y = 2 + i * 1.05;
        cone.rotation.y = i * 0.5;
        cone.material   = needle;
        return cone;
    }),
]);
// Feuillu : une couronne de boules aplaties, de tailles inégales
const leafy = treeModel("city.tree.leafy", [
    trunk(3.4, 0.22, 0.45),
    ...([[0, 4.5, 0, 2.9], [1.1, 3.8, 0.3, 1.9], [-1, 3.9, -0.4, 2.1], [0.2, 5.5, -0.6, 1.8], [-0.3, 3.7, 1, 1.7]] as const).map(([x, y, z, size]) => {
        const crown = MeshBuilder.CreateIcoSphere("city.crown", { radius:size / 2, subdivisions:2, flat:true }, scene);
        crown.position.set(x, y, z);
        crown.scaling.y = 0.82;
        crown.material  = leaves;
        return crown;
    }),
]);

// Sème des arbres dans un rectangle [x0, x1] × [z0, z1]
let trees = 0;
function grove(total:number, x0:number, x1:number, z0:number, z1:number, size = 1):void {
    for (let i = 0; i < total; i++) {
        const draw     = rand();
        const instance = (draw < 0.5 ? leafy : draw < 0.8 ? pine : bare).createInstance(`city.tree.${trees++}`);
        // Une tranche de z par arbre : ils s'espacent au lieu de s'entasser
        instance.position.set(x0 + rand() * (x1 - x0), 0, z0 + (z1 - z0) * (i + rand() * 0.8) / total);
        instance.rotation.y = rand() * Math.PI * 2;
        instance.scaling.setAll(size * (0.85 + rand() * 0.4));
        instance.isPickable = false;
    }
}
grove(22,  33.5,  37,  -52,  24, 1.35); // Alignement derrière les salles du quai (cimes visibles)
grove(13, -10.8,  -9,  -44,  28, 1.1);  // Entre les voies de garage, côté ouest
grove(30, -34,   -24,  -48, 140, 1.2);  // Lisière ouest
grove(14,  29,    36,   26,  96, 1.2);  // Entre la halle et la ville
for (let x = -22; x < 28; x += 8) grove(2, x, x + 8, -57, -43, 1.2); // Au sud, derrière le début du quai

/* ========================================================================== */
/* COUPURE DE COURANT                                                          */
/* ========================================================================== */
const LAMP_GLOW = headMaterial.emissiveColor.clone();
skylineMaterial.emissiveColor = Color3.FromHexString("#122038");
hooksRenderLoop.set("city.power", () => {
    windows.level        = mood.power; // Les fenêtres et les réverbères s'éteignent avec le courant
    skylineTexture.level = mood.power;
    LAMP_GLOW.scaleToRef(mood.power, headMaterial.emissiveColor);
});
