// src/wagon/signals.ts
import { Mesh, MeshBuilder, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, STATION } from "./config.ts";
import { VM } from "./village_materials.ts";
import { createSign } from "./signage.ts";
import { addToZones } from "./zones.ts";

/*
    Ligne électrique : poteaux caténaires, fil de contact au-dessus de la voie et panneaux
    ferroviaires (danger haute tension, « coupez courant », « baissez le pantographe »).
    Poteaux et panneaux répétés sont des InstancedMesh.
*/

const H = STATION.PLATFORM.HEIGHT;
const MAST_X = -2.55, WIRE_Y = 5.15;

/* POTEAUX CATÉNAIRES : mât, console tendue vers la voie et isolateur */
function part(name:string, size:[number, number, number], position:Vector3):Mesh {
    const box = MeshBuilder.CreateBox(name, { width:size[0], height:size[1], depth:size[2] }, scene);
    box.position = position;
    return box;
}
const mast = Mesh.MergeMeshes([
    part("signals.mast.pole",      [0.18, 6, 0.18],   new Vector3(0, 3, 0)),
    part("signals.mast.arm",       [2.75, 0.07, 0.07], new Vector3(1.3, 5.45, 0)),
    part("signals.mast.stay",      [0.04, 0.28, 0.04], new Vector3(-MAST_X, 5.3, 0)),
    part("signals.mast.insulator", [0.16, 0.12, 0.16], new Vector3(0.3, 5.45, 0)),
], true)!;
mast.name       = "signals.mast";
mast.material   = VM.mast;
mast.isVisible  = false;
mast.isPickable = false;
addToZones(mast, ["quai", "exterieur"]);
[-36, -18, 0, 23, 86, 102].forEach((z, i) => {
    const instance = mast.createInstance(`signals.mast.${i}`);
    instance.position.set(MAST_X, 0, z);
});
// Fil de contact : un tube fin tendu d'un poteau à l'autre (continu, sous le portique, jusqu'au dépôt)
for (const [from, to] of [[-40, 106]]) {
    const wire = MeshBuilder.CreateTube(`signals.wire.${from}`, { path:[new Vector3(0, WIRE_Y, from), new Vector3(0, WIRE_Y, to)], radius:0.018, tessellation:6 }, scene);
    wire.material   = VM.iron;
    wire.isPickable = false;
    addToZones(wire, ["quai", "exterieur"]);
}

/* PANNEAUX : un seul dessin par type, instancié */
// Triangle jaune à éclair et texte d'avertissement
function danger(ctx:CanvasRenderingContext2D, w:number, h:number):void {
    ctx.save();
    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = w * 0.025;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.06);
    ctx.lineTo(w * 0.8, h * 0.52);
    ctx.lineTo(w * 0.2, h * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#111827";
    ctx.beginPath(); // Éclair
    for (const [x, y] of [[0.53, 0.18], [0.43, 0.37], [0.5, 0.37], [0.45, 0.49], [0.59, 0.3], [0.51, 0.3], [0.58, 0.18]]) ctx.lineTo(w * x, h * y);
    ctx.fill();
    ctx.restore();
}
const warning = createSign("signals.danger", {
    width:0.8, height:0.9, emissive:true, glow:0.75, background:"#f8fafc", border:"#111827", resolution:320,
    lines:[
        { text:" ", size:0.5 }, // Place du triangle
        { text:"DANGER",           size:0.15,  color:"#b91c1c", weight:700, align:"center" },
        { text:"HAUTE TENSION",    size:0.1,   color:"#111827", weight:700, align:"center" },
        { text:"25 000 V",         size:0.1,   color:"#111827", weight:700, align:"center" },
    ],
    decorate:danger,
});
// Carré bleu à symbole blanc, comme les pancartes de caténaire
function catenaryBoard(name:string, code:string, caption:string):Mesh {
    return createSign(name, {
        width:0.6, height:0.6, emissive:true, glow:0.8, background:"#1d4ed8", border:PALETTE.HEX.BLANC, resolution:320,
        lines:[
            { text:code,    size:0.46, weight:700, align:"center" },
            { text:caption, size:0.12, weight:700, align:"center" },
        ],
    });
}
const cutPower = catenaryBoard("signals.cc", "CC", "COUPEZ COURANT");
const lowerPan = catenaryBoard("signals.bp", "BP", "BAISSEZ PANTO");
for (const source of [warning, cutPower, lowerPan]) {
    source.isVisible  = false;
    source.isPickable = false;
}
let count = 0;
function hang(source:Mesh, x:number, y:number, z:number, rotationY = 0):void {
    const instance = source.createInstance(`${source.name}.${count++}`);
    instance.position.set(x, y, z);
    instance.rotation.y = rotationY;
    instance.isPickable = false;
}
// Sur les poteaux, face au quai (sens de la marche)
for (const z of [-36, 0, 86]) hang(warning, MAST_X, 2.9, z - 0.11);
hang(cutPower, MAST_X, 3.9, -18.11);
hang(lowerPan, MAST_X, 3.9, 22.89);
hang(cutPower, MAST_X, 3.9, 101.89);
// Sur le mur du fond du quai, tournés vers la voie
for (const z of [-38, -3, 11]) hang(warning, STATION.PLATFORM.BACK_X - 0.04, H + 2.9, z, Math.PI / 2);

/* AVIS DE FERMETURE DE 2024 : au milieu du quai, découvert en marchant vers le chalet */
const notice = createSign("signals.closure", {
    width:1.9, height:1.2, emissive:true, glow:0.65, background:"#d9d4c3", border:"#b91c1c",
    lines:[
        { text:"LIGNE FERMÉE",                          size:0.2,  color:"#b91c1c", weight:700, align:"center" },
        { text:"depuis le 8 novembre 2024",             size:0.12, color:"#111827", weight:700, align:"center" },
        { text:"Rame 8847 accidentée. Aucun départ.",   size:0.1,  color:"#111827", align:"center" },
    ],
});
notice.position.set(STATION.PLATFORM.BACK_X - 0.05, H + 1.6, 10.65); // Entre l'affiche et l'arche de la porte
notice.rotation.y = Math.PI / 2;
notice.rotation.z = 0.035; // Collé de travers
notice.isPickable = false;
