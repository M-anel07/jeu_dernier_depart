// src/wagon/wagon.ts
import { Color3, Mesh, MeshBuilder, TransformNode, Vector3, type AbstractMesh } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, WAGON } from "./config.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { createSign } from "./signage.ts";
import { TRACK_LENGTH, trackPoint } from "./track.ts";
import { addToZones } from "./zones.ts";

/*
    Voiture 6 de la rame 8847.

    Tout est construit dans le repère LOCAL de wagonRoot (origine au niveau du rail, au centre
    de la voiture, +Z = avant) : déplacer wagonRoot déplace la voiture, et tout ce qui lui est
    parenté (levier, phares, passager) suit automatiquement.
    Les pavés d'un même matériau sont fusionnés (MergeMeshes : un seul appel de dessin) et les
    éléments répétés (sièges, roues, barres) sont des InstancedMesh.
*/

const { LENGTH, HALF_WIDTH, FLOOR_Y, ROOF_Y, DOOR_Z, DOOR_HALF, BOGIE_OFFSET, START_DISTANCE } = WAGON;
const HL = LENGTH / 2;     // Demi-longueur
const HW = HALF_WIDTH;
const T  = 0.08;           // Épaisseur des parois
const SILL = 2.05, LINTEL = 3.15; // Bas et haut des fenêtres

export const wagonRoot = new TransformNode("wagon.root", scene);

// Tous les meshes du wagon sont rangés dans la zone « wagon » (éclairés par le plafonnier)
function inWagon<M extends AbstractMesh>(mesh:M):M {
    addToZones(mesh, ["wagon"]);
    return mesh;
}

/* MATÉRIAUX */
const livery  = createMaterial("wagon.livery",  { color:PALETTE.BLEU_NUIT.scale(1.8), specular:0.35, roughness:64 });
const panel   = createMaterial("wagon.panel",   { color:new Color3(0.46, 0.46, 0.45) });
const floor   = createMaterial("wagon.floor",   { color:new Color3(0.19, 0.18, 0.18) });
const fabric  = createMaterial("wagon.fabric",  { color:new Color3(0.11, 0.15, 0.26) });
const inox    = createMaterial("wagon.inox",    { color:new Color3(0.7, 0.72, 0.75), specular:0.45, roughness:48 });
const glass   = createMaterial("wagon.glass",   { color:new Color3(0.25, 0.35, 0.45), alpha:0.18, specular:0.6, roughness:128, twoSided:true });
const stripe  = createMaterial("wagon.stripe",  { color:PALETTE.AMBRE, emissive:PALETTE.AMBRE.scale(0.15) });

/* OUTIL : pavés fusionnés */
type Box = [x0:number, x1:number, y0:number, y1:number, z0:number, z1:number];
function mergedBoxes(name:string, boxes:Box[], material:typeof livery):Mesh {
    const parts = boxes.map(([x0, x1, y0, y1, z0, z1], i) => {
        const box = MeshBuilder.CreateBox(`${name}.${i}`, { width:x1 - x0, height:y1 - y0, depth:z1 - z0 }, scene);
        box.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
        return box;
    });
    const mesh = Mesh.MergeMeshes(parts, true)!; // true : les pavés d'origine sont supprimés
    mesh.name           = name;
    mesh.material       = material;
    mesh.parent         = wagonRoot;
    mesh.isPickable     = false;
    mesh.receiveShadows = true;
    return inWagon(mesh);
}

/* CAISSE */
const outer:Box[] = [], inner:Box[] = [], glasses:Box[] = [], stripes:Box[] = [];
for (const side of [-1, 1]) {
    // Intervalle [x0, x1] d'une paroi latérale, entre les profondeurs a et b (0 = face extérieure)
    const wx = (a:number, b:number):[number, number] => side > 0 ? [HW - b, HW - a] : [-HW + a, -HW + b];
    // La paroi est coupée en deux tronçons par la porte
    for (const [z0, z1] of [[-HL, DOOR_Z - DOOR_HALF], [DOOR_Z + DOOR_HALF, HL]]) {
        outer.push([...wx(0, T / 2), FLOOR_Y, SILL, z0, z1], [...wx(0, T / 2), LINTEL, ROOF_Y, z0, z1]);
        inner.push([...wx(T / 2, T), FLOOR_Y, SILL, z0, z1], [...wx(T / 2, T), LINTEL, ROOF_Y, z0, z1]);
        glasses.push([...wx(0.03, 0.04), SILL, LINTEL, z0, z1]);
        for (let z = z0; z < z1; z += 1.5) outer.push([...wx(0, T), SILL, LINTEL, z, Math.min(z + 0.12, z1)]); // Montants
        outer.push([...wx(0, T), SILL, LINTEL, z1 - 0.12, z1]);
        stripes.push([...wx(-0.01, 0), 1.84, 1.96, z0, z1]);
    }
    outer.push([...wx(0, T), 3.35, ROOF_Y, DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF]); // Linteau de porte
}
// Cloisons d'extrémité : allège, bandeau, trois montants et deux vitres
for (const end of [-1, 1]) {
    const z0 = end > 0 ? HL - T : -HL, z1 = z0 + T;
    inner.push([-HW, HW, FLOOR_Y, SILL, z0, z1], [-HW, HW, LINTEL, ROOF_Y, z0, z1], [-0.5, 0.5, SILL, LINTEL, z0, z1],
               [-HW, -HW + 0.25, SILL, LINTEL, z0, z1], [HW - 0.25, HW, SILL, LINTEL, z0, z1]);
    glasses.push([-HW + 0.25, -0.5, SILL, LINTEL, z0 + 0.03, z0 + 0.04], [0.5, HW - 0.25, SILL, LINTEL, z0 + 0.03, z0 + 0.04]);
}
mergedBoxes("wagon.shell", outer, livery);
mergedBoxes("wagon.panels", inner, panel);
mergedBoxes("wagon.glass", glasses, glass);
mergedBoxes("wagon.stripes", stripes, stripe);
mergedBoxes("wagon.roof",  [[-HW, HW, ROOF_Y, ROOF_Y + 0.18, -HL, HL]], livery);
mergedBoxes("wagon.floor", [[-HW, HW, FLOOR_Y - 0.18, FLOOR_Y, -HL, HL]], floor);

/* CHÂSSIS, BOGIES, ROUES */
mergedBoxes("wagon.underframe", [
    [-1.3, 1.3, 0.55, 0.92, -2.4, 2.4],
    [-0.9, 0.9, 0.5, 0.8, -BOGIE_OFFSET - 1.1, -BOGIE_OFFSET + 1.1],
    [-0.9, 0.9, 0.5, 0.8, BOGIE_OFFSET - 1.1, BOGIE_OFFSET + 1.1],
], floor);
const wheelModel = inWagon(MeshBuilder.CreateCylinder("wagon.wheel", { diameter:0.84, height:0.1, tessellation:20 }, scene));
wheelModel.material  = MATERIALS.steelPlain;
wheelModel.isVisible = false; // Modèle caché : seules les instances sont dessinées
let wheelIndex = 0;
for (const x of [-0.72, 0.72]) for (const bogie of [-BOGIE_OFFSET, BOGIE_OFFSET]) for (const dz of [-0.7, 0.7]) {
    const wheel = wheelModel.createInstance(`wagon.wheel.${wheelIndex++}`);
    wheel.parent = wagonRoot;
    wheel.position.set(x, 0.5, bogie + dz);
    wheel.rotation.z = Math.PI / 2; // Axe du cylindre en travers de la voie
}

/* SIÈGES : un siège double fusionné, instancié */
const seatParts = ([
    [-0.55, 0.55, 0.36, 0.5, -0.25, 0.3],    // Assise
    [-0.55, 0.55, 0.5, 1.2, -0.34, -0.22],   // Dossier
    [-0.45, 0.45, 0, 0.36, -0.1, 0.1],       // Pied
] as Box[]).map(([x0, x1, y0, y1, z0, z1], i) => {
    const box = MeshBuilder.CreateBox(`wagon.seatPart.${i}`, { width:x1 - x0, height:y1 - y0, depth:z1 - z0 }, scene);
    box.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return box;
});
const seatModel = inWagon(Mesh.MergeMeshes(seatParts, true)!);
seatModel.name      = "wagon.seat";
seatModel.material  = fabric;
seatModel.isVisible = false;
const SEAT_ROWS = [-4.6, -3.4, -2.2, -1.0, 0.2, 1.4];
for (const x of [-1.15, 1.15]) SEAT_ROWS.forEach((z, i) => {
    const seat = seatModel.createInstance(`wagon.seat.${x}.${i}`);
    seat.parent     = wagonRoot;
    seat.isPickable = false;
    seat.position.set(x, FLOOR_Y, z);
});

/* BARRES INOX */
const poleModel = inWagon(MeshBuilder.CreateCylinder("wagon.pole", { diameter:0.05, height:ROOF_Y - FLOOR_Y, tessellation:10 }, scene));
poleModel.material  = inox;
poleModel.isVisible = false;
[[-1.35, 2.35], [1.35, 2.35], [-1.35, 4.85], [1.35, 4.85], [0.55, -2.8], [-0.55, 0.8]].forEach(([x, z], i) => {
    const pole = poleModel.createInstance(`wagon.pole.${i}`);
    pole.parent = wagonRoot;
    pole.position.set(x, (FLOOR_Y + ROOF_Y) / 2, z);
});

/* PLAFONNIERS (émissifs : ils ne coûtent aucune lumière) */
for (const x of [-0.8, 0.8]) {
    const strip = MeshBuilder.CreateBox(`wagon.lamp.${x}`, { width:0.14, height:0.04, depth:LENGTH - 1 }, scene);
    strip.parent     = wagonRoot;
    strip.position.set(x, ROOF_Y - 0.02, 0);
    strip.material   = MATERIALS.neonTube;
    strip.isPickable = false;
}

/* SIGNALÉTIQUE : fil rouge 8847 · Voiture 6 · Place 42 */
function plate(name:string, text:string, width:number, height:number, position:Vector3, rotationY:number, size = 0.55, background:string = PALETTE.HEX.BLEU_NUIT):void {
    const sign = createSign(name, {
        width, height, background, border:PALETTE.HEX.BLANC, resolution:384,
        lines:[{ text, size, weight:700, align:"center" }],
    });
    sign.parent     = wagonRoot;
    sign.position   = position;
    sign.rotation.y = rotationY;
    sign.isPickable = false;
    inWagon(sign);
}
// Extérieur, des deux côtés (le plan regarde vers −Z : une rotation de ∓90° le tourne vers ±X)
for (const side of [-1, 1]) {
    const ry = -side * Math.PI / 2;
    plate(`wagon.sign.car.${side}`,   "VOITURE 6",  1.5, 0.4, new Vector3(side * (HW + 0.015), 1.5, DOOR_Z - 1.7), ry);
    plate(`wagon.sign.train.${side}`, "TRAIN 8847", 2,   0.4, new Vector3(side * (HW + 0.015), 1.5, -2), ry);
}
// Intérieur : au-dessus du levier, et sur la cloison arrière
plate("wagon.sign.front", "Voiture 6", 1.2, 0.32, new Vector3(0, 3.42, HL - T - 0.01), 0);
plate("wagon.sign.rear",  "Train 8847", 1.4, 0.32, new Vector3(0, 3.42, -HL + T + 0.01), Math.PI);
// Place 42 : au dos et sur la têtière du siège
const SEAT_42 = new Vector3(1.15, FLOOR_Y + 1.02, -1.0);
plate("wagon.sign.seat42.back",  "Place 42", 0.5, 0.18, SEAT_42.add(new Vector3(0, 0, -0.345)), 0, 0.6, PALETTE.HEX.ROUGE);
plate("wagon.sign.seat42.front", "Place 42", 0.5, 0.18, SEAT_42.add(new Vector3(0, 0, -0.215)), Math.PI, 0.6, PALETTE.HEX.ROUGE);

/* ESPACE DE MARCHE À BORD (repère local) */
// Le wagon bouge : plutôt que des collisions physiques, on autorise deux rectangles au sol.
export function isWalkable(x:number, z:number):boolean {
    const aisle     = Math.abs(x) <= 0.5  && z >= -5.5 && z <= 5.4; // Couloir central
    const vestibule = Math.abs(x) <= 1.35 && z >= 2.35 && z <= 5.4; // Plateforme des portes
    return aisle || vestibule;
}

/* POSITION SUR LA VOIE */
// La voiture repose sur deux bogies : on prend les deux points du rail correspondants ;
// leur milieu donne la position, leur différence la direction (virages ET pente).
export function placeWagon(distance:number):void {
    const front = trackPoint((distance + BOGIE_OFFSET) / TRACK_LENGTH);
    const rear  = trackPoint((distance - BOGIE_OFFSET) / TRACK_LENGTH);
    front.addToRef(rear, wagonRoot.position);
    wagonRoot.position.scaleInPlace(0.5);
    const dir = front.subtract(rear).normalize();
    // Lacet = atan2(x, z) ; tangage : une rotation X positive pique du nez, d'où le signe −
    wagonRoot.rotation.set(-Math.asin(dir.y), Math.atan2(dir.x, dir.z), 0);
    wagonRoot.computeWorldMatrix(true);
}
placeWagon(START_DISTANCE);
