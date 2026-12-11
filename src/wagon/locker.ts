// src/wagon/locker.ts
import { Color3, Mesh, MeshBuilder, TransformNode, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { LOCKER, PALETTE } from "./config.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { createSign } from "./signage.ts";
import { playCreak, playMetalHit } from "./audio.ts";
import { addToZones } from "./zones.ts";

/*
    Consigne n°42 du terminus : une armoire métallique dont la porte s'ouvre quand le joueur
    descend du train. Elle contient le billet final.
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
const paper = createMaterial("locker.paper", { color:new Color3(0.9, 0.86, 0.74), emissive:new Color3(0.35, 0.3, 0.2) });
const ticket = MeshBuilder.CreateBox("locker.ticket", { width:0.17, height:0.012, depth:0.34 }, scene);
ticket.position.set(x - 0.12, y + 0.81, z);
ticket.rotation.y = 0.3;
ticket.material   = paper;
addToZones(ticket, ["arrival"]);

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
