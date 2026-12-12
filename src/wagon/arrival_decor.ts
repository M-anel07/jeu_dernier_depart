// src/wagon/arrival_decor.ts
import { Color3, Mesh, MeshBuilder, Vector3, type StandardMaterial } from "@babylonjs/core";
import { scene } from "./base.ts";
import { STATION } from "./config.ts";
import { createMaterial, seededRandom } from "./materials.ts";
import { createSign } from "./signage.ts";
import { createMemorialSet } from "./memorial.ts";
import { addToZones } from "./zones.ts";

/*
    LE TERMINUS MEUBLÉ : la dernière salle ne doit plus paraître vide.
    Mur de consignes numérotées (la 42 est la seule qui manque), bagages en tas, brancards,
    chariot, bancs, papiers au sol, bougies et fleurs, avis de recherche. Tout élément répété est
    une instance (createInstance) ; tout est rangé dans la zone « arrival ».
*/

const { X_MAX, Z_MIN, Z_MAX, FLOOR_Y, EDGE_X } = STATION.ARRIVAL;
const Y = FLOOR_Y + STATION.PLATFORM.HEIGHT; // Sol du quai d'arrivée
const rand = seededRandom(2347);

const blue    = createMaterial("terminus.locker",  { color:new Color3(0.14, 0.2, 0.34), specular:0.3 });
const steel   = createMaterial("terminus.steel",   { color:new Color3(0.55, 0.58, 0.62), specular:0.4 });
const sheet   = createMaterial("terminus.sheet",   { color:new Color3(0.72, 0.72, 0.68) });
const blood   = createMaterial("terminus.stain",   { color:new Color3(0.25, 0.01, 0.01) });
const leather = createMaterial("terminus.leather", { color:new Color3(0.3, 0.14, 0.09) });
const canvas  = createMaterial("terminus.canvas",  { color:new Color3(0.16, 0.22, 0.2) });
const paper   = createMaterial("terminus.paper",   { color:new Color3(0.62, 0.6, 0.52) });

// Modèle invisible dont on ne montre que des instances
function model(name:string, size:[number, number, number], material:StandardMaterial):Mesh {
    const mesh = MeshBuilder.CreateBox(name, { width:size[0], height:size[1], depth:size[2] }, scene);
    mesh.material  = material;
    mesh.isVisible = false;
    addToZones(mesh, ["arrival"]);
    return mesh;
}
let count = 0;
function copy(source:Mesh, x:number, y:number, z:number, yaw = 0, tilt = 0):void {
    const instance = source.createInstance(`terminus.i${count++}`);
    instance.position.set(x, y, z);
    instance.rotation.set(tilt, yaw, 0);
    instance.isPickable = false;
}
// Pavé de collision invisible
function solid(name:string, w:number, h:number, d:number, x:number, z:number):void {
    const mesh = MeshBuilder.CreateBox(name, { width:w, height:h, depth:d }, scene);
    mesh.position.set(x, Y + h / 2, z);
    mesh.isVisible = false;
    mesh.isPickable = false;
    mesh.checkCollisions = true;
}

/* MUR DE CONSIGNES : deux rangées de portes contre le mur sud */
const door   = model("terminus.door",   [0.56, 0.9, 0.34], blue);
const handle = model("terminus.handle", [0.05, 0.14, 0.04], steel);
for (let i = 0; i < 15; i++) {
    const x = EDGE_X + 1 + i * 0.6;
    for (const [row, y] of [Y + 0.46, Y + 1.4].entries()) {
        const open = (i * 3 + row * 5) % 11 === 0; // Quelques portes entrouvertes
        copy(door, x, y, Z_MIN + 0.2, open ? 0.35 : 0);
        copy(handle, x + 0.18, y, Z_MIN + 0.4);
    }
}
solid("terminus.lockers.solid", 9.2, 1.9, 0.45, EDGE_X + 5.2, Z_MIN + 0.22);

/* BAGAGES en tas, près du bord du quai et dans les angles */
const trunk = model("terminus.trunk", [0.8, 0.45, 0.35], leather);
const bag   = model("terminus.bag",   [0.55, 0.35, 0.3], canvas);
for (const [cx, cz, n] of [[97.6, 27.4, 7], [104.6, 43.6, 8], [98, 41.8, 5]]) {
    for (let k = 0; k < n; k++) {
        const level = k > 3 ? 0.42 : 0;
        copy(k % 2 ? trunk : bag, cx + (rand() - 0.5) * 1.3, Y + 0.2 + level, cz + (rand() - 0.5) * 1.1, rand() * 3, (rand() - 0.5) * 0.25);
    }
    solid(`terminus.pile.${cx}`, 1.4, 0.8, 1.2, cx, cz);
}

/* BRANCARDS des secours, restés là */
const stretcher = model("terminus.stretcher", [0.8, 0.12, 2], sheet);
const rail      = model("terminus.rail",      [0.05, 0.05, 2.1], steel);
const foot      = model("terminus.foot",      [0.07, 0.6, 0.07], steel);
const stain     = model("terminus.blood",     [0.45, 0.012, 0.6], blood);
for (const [x, z, yaw] of [[101, 41, 0.15], [103, 40.6, -0.1]]) {
    copy(stretcher, x, Y + 0.68, z, yaw);
    copy(stain, x, Y + 0.745, z + 0.25, yaw + 0.4);
    for (const s of [-0.42, 0.42]) {
        copy(rail, x + s, Y + 0.62, z, yaw);
        for (const e of [-0.8, 0.8]) copy(foot, x + s, Y + 0.3, z + e, yaw);
    }
    solid(`terminus.stretcher.${x}`, 0.9, 0.8, 2.1, x, z);
}

/* PAPIERS et traces au sol */
const scrap = model("terminus.scrap", [0.22, 0.006, 0.3], paper);
for (let i = 0; i < 60; i++) copy(scrap, EDGE_X + 0.8 + rand() * 8.4, Y + 0.012 + i * 0.00005, Z_MIN + 1 + rand() * 20, rand() * 6);
const drop = model("terminus.drop", [0.14, 0.004, 0.2], blood);
for (let i = 0; i < 26; i++) copy(drop, 103 - i * 0.22 + (rand() - 0.5) * 0.3, Y + 0.011, 40 - i * 0.18, rand() * 6);

/* BOUGIES, FLEURS et avis de recherche au pied du mur est */
const memorial = createMemorialSet("terminus.memorial", "arrival");
for (let i = 0; i < 18; i++) memorial.candle(new Vector3(X_MAX - 0.5 - rand() * 0.9, Y, 36.8 + rand() * 6), i % 3 !== 0, 0.9 + rand() * 0.4);
for (let i = 0; i < 7; i++) memorial.bouquet(new Vector3(X_MAX - 0.7 - rand() * 0.8, Y, 37 + i * 0.85), rand() * 6);
const notices = ["Avez-vous vu cette personne ?", "Voiture 6 - sans nouvelles", "Place 42 - non identifié"];
notices.forEach((text, i) => {
    const poster = createSign(`terminus.notice.${i}`, {
        width:1.4, height:1.7, emissive:true, glow:0.65, background:"#e6e1d0",
        lines:[
            { text:"RECHERCHE", size:0.14, color:"#7f1d1d", weight:700, align:"center" },
            { text:" ", size:0.4 },
            { text, size:0.062, color:"#111827", weight:700, align:"center" },
            { text:"13 mars 2026 - train 8847", size:0.06, color:"#111827", align:"center" },
        ],
        // Portrait en ombre : on ne voit jamais le visage
        decorate:(ctx, w, h) => {
            ctx.fillStyle = "#1f2937";
            ctx.beginPath(); ctx.ellipse(w / 2, h * 0.36, w * 0.13, h * 0.11, 0, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.ellipse(w / 2, h * 0.6, w * 0.27, h * 0.13, 0, Math.PI, 0); ctx.fill();
        },
    });
    poster.position.set(X_MAX - 0.03, Y + 1.75, 37.6 + i * 1.7);
    poster.rotation.y = Math.PI / 2;
    poster.isPickable = false;
});

/* HORLOGE du terminus, figée à 23:47, et peinture au mur ouest (de l'autre côté de la voie) */
const clock = createSign("terminus.clock", {
    width:2, height:0.8, emissive:true, glow:1.4, background:"#05070b", border:"#334155",
    lines:[{ text:"23:47", size:0.72, weight:700, color:"#ff2a2a", align:"center", font:`"Consolas", monospace` }],
});
clock.position.set(101, Y + 4.2, Z_MIN + 0.06);
clock.rotation.y = Math.PI;
clock.isPickable = false;
const tag = createSign("terminus.tag", {
    width:9, height:1.6, emissive:true, glow:0.5, background:"transparent",
    lines:[{ text:"PERSONNE N'EST ARRIVÉ", size:0.5, weight:700, color:"#b91c1c", align:"center", font:`"Segoe Print", cursive` }],
});
tag.position.set(STATION.ARRIVAL.X_MIN + 0.06, Y + 2.4, (Z_MIN + Z_MAX) / 2);
tag.rotation.y = -Math.PI / 2;
tag.isPickable = false;
