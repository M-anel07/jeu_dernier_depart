// src/wagon/locker.ts
import { Color3, Mesh, MeshBuilder, TransformNode, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { LOCKER, PALETTE } from "./config.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { wornPaperMaterial } from "./wear.ts";
import { createSign } from "./signage.ts";
import { playCreak, playMetalHit } from "./audio.ts";
import { addToZones } from "./zones.ts";

/*
    Consigne n°42 du terminus : une armoire métallique dont la porte s'ouvre quand le joueur
    descend du train. Elle contient le billet final. Elle ne s'ouvre plus d'elle-même : le voyageur doit l'ouvrir avec E,
    une fois en possession du billet, du reçu et des pièces de l'atelier (inquiry.ts, interactions.ts).
*/

const { x, y, z } = LOCKER.POSITION;
const WIDTH = 1.1, HEIGHT = 1.5, DEPTH = 0.6;

// Caisson : fond, côtés, dessus, dessous et étagère fusionnés en un seul mesh (ouvert vers −X)
function panel(name:string, size:[number, number, number], offset:[number, number, number]):Mesh {
    const box = MeshBuilder.CreateBox(name, { width:size[0], height:size[1], depth:size[2] }, scene);
    box.position.set(x + offset[0], y + offset[1], z + offset[2]);
    return box;
}
const cabinet = Mesh.MergeMeshes([
    panel("locker.back",   [0.05, HEIGHT, WIDTH], [DEPTH / 2, HEIGHT / 2, 0]),
    panel("locker.left",   [DEPTH, HEIGHT, 0.05], [0, HEIGHT / 2, -WIDTH / 2]),
    panel("locker.right",  [DEPTH, HEIGHT, 0.05], [0, HEIGHT / 2,  WIDTH / 2]),
    panel("locker.top",    [DEPTH, 0.05, WIDTH],  [0, HEIGHT, 0]),
    panel("locker.bottom", [DEPTH, 0.1, WIDTH],   [0, 0.05, 0]),
    panel("locker.shelf",  [DEPTH, 0.04, WIDTH],  [0, 0.78, 0]),
], true)!;
cabinet.name            = "locker.cabinet";
cabinet.material        = MATERIALS.steelPlain;
cabinet.checkCollisions = true;
addToZones(cabinet, ["arrival"]);

// Billet posé sur l'étagère, éclairé de lui-même pour attirer l'œil
// Papier usé (jauni, taché, bords rongés) : le billet n'est jamais neuf ; un peu plus lumineux pour attirer l'œil
const paper = wornPaperMaterial("locker.paper", 31, "#ece3c8");
paper.emissiveColor = new Color3(0.32, 0.28, 0.19);
export const lockerTicket = MeshBuilder.CreateBox("locker.ticket", { width:0.17, height:0.012, depth:0.34 }, scene);
lockerTicket.position.set(x - 0.12, y + 0.81, z);
lockerTicket.rotation.y = 0.3;
lockerTicket.material   = paper;
addToZones(lockerTicket, ["arrival"]);

// Porte articulée : le pivot est sur la charnière, la porte s'étend le long de +Z
const hinge = new TransformNode("locker.hinge", scene);
hinge.position.set(x - DEPTH / 2 - 0.01, y + HEIGHT / 2, z - WIDTH / 2);
const doorMaterial = createMaterial("locker.door", { color:PALETTE.BLEU_NUIT.scale(2.6), specular:0.35 });
const door = MeshBuilder.CreateBox("locker.doorPanel", { width:0.035, height:HEIGHT, depth:WIDTH }, scene);
door.parent   = hinge;
door.position = new Vector3(0, 0, WIDTH / 2);
door.material = doorMaterial;
addToZones(door, ["arrival"]);
const number = createSign("locker.number", {
    width:0.36, height:0.26, emissive:true, glow:0.9, border:PALETTE.HEX.BLANC,
    lines:[{ text:"42", size:0.7, weight:700, align:"center" }],
});
number.parent     = hinge;
number.position.set(-0.025, 0.35, WIDTH / 2);
number.rotation.y = Math.PI / 2; // Regarde vers −X, comme la porte
number.isPickable = false;

/* OUVERTURE : la porte tourne d'environ 110° vers le quai, avec départ et arrivée en douceur */
let opening = -1; // < 0 : fermée ; sinon avancement de 0 à 1
export function openLocker():void {
    if( opening >= 0 ) return;
    opening = 0;
    playMetalHit(0.35);
    playCreak();
}
scene.onBeforeRenderObservable.add(() => {
    if( opening < 0 || opening >= 1 ) return;
    opening = Math.min(1, opening + scene.getEngine().getDeltaTime() / 1000 / LOCKER.OPEN_DURATION);
    const k = opening * opening * (3 - 2 * opening);
    hinge.rotation.y = -1.95 * k; // Angle négatif : le bord libre part vers −X
});
