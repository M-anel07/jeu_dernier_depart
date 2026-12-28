// src/wagon/arrival_decor.ts
import { Color3, Mesh, MeshBuilder, Vector3, type StandardMaterial } from "@babylonjs/core";
import { scene } from "./base.ts";
import { STATION } from "./config.ts";
import { createMaterial, seededRandom } from "./materials.ts";
import { lockerFace } from "./locker.ts";
import { Kit } from "./build_kit.ts";
import { duffel, sheetOfPaper, suitcase } from "./luggage.ts";
import { createPlates, createSign, type Plate } from "./signage.ts";
import { sprayTag } from "./spray.ts";
import { createMemorialSet } from "./memorial.ts";
import { missing, paste, tear } from "./posters.ts";
import { addToZones } from "./zones.ts";

/*
    LA HALTE MEUBLÉE (le bâti est dans halt.ts) : mur de consignes numérotées (la 42 y est encastrée, voir locker.ts), bagages en tas, brancards,
    chariot, bancs, papiers au sol, bougies et fleurs, avis de recherche. Tout élément répété est
    une instance (createInstance) ; tout est rangé dans la zone « arrival ».
*/

const { X_MAX, Z_MIN, Z_MAX, FLOOR_Y, EDGE_X } = STATION.ARRIVAL;
const Y = FLOOR_Y + STATION.PLATFORM.HEIGHT; // Sol du quai d'arrivée
const rand = seededRandom(2347);

const blue    = createMaterial("terminus.locker",  { color:new Color3(0.14, 0.2, 0.34), specular:0.3 });
const steel   = createMaterial("terminus.steel",   { color:new Color3(0.55, 0.58, 0.62), specular:0.4 });
const sheet   = createMaterial("terminus.sheet",   { color:new Color3(0.34, 0.33, 0.29) });
const wool    = createMaterial("terminus.wool",    { color:new Color3(0.3, 0.12, 0.1) });
const blood   = createMaterial("terminus.stain",   { color:new Color3(0.25, 0.01, 0.01) });
const linen   = createMaterial("terminus.linen",   { color:new Color3(0.62, 0.6, 0.52) });

// Modèle invisible dont on ne montre que des instances
function model(name:string, size:[number, number, number], material:StandardMaterial):Mesh {
    const mesh = MeshBuilder.CreateBox(name, { width:size[0], height:size[1], depth:size[2] }, scene);
    mesh.material = material;
    return hide(mesh);
}
function hide(mesh:Mesh):Mesh {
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

/* MUR DE CONSIGNES : deux rangées de quinze casiers, tous numérotés, contre le mur de soutènement.
   La 42 est l'un d'eux, à la même taille ; elle seule s'ouvre (locker.ts). */
blue.diffuseTexture = lockerFace();
blue.diffuseColor   = new Color3(0.62, 0.68, 0.8);
const door   = model("terminus.door",   [0.56, 0.9, 0.34], blue);
const handle = model("terminus.handle", [0.05, 0.14, 0.04], steel);
const numbers:Plate[] = [];
for (let i = 0; i < 15; i++) {
    const z = 34.2 + i * 0.66;
    for (const [row, y] of [Y + 0.46, Y + 1.4].entries()) {
        const number = (row ? 31 : 46) + 14 - i; // De gauche à droite pour qui regarde le mur : 31 à 45 en haut, 46 à 60 en bas
        if( number === 42 ) continue;             // Construite à part (locker.ts), au même endroit et à la même taille
        const open = (i * 3 + row * 5) % 11 === 0 ? 0.12 : 0; // Quelques casiers forcés, de travers
        copy(door, X_MAX - 0.2, y, z, Math.PI / 2 + open);
        copy(handle, X_MAX - 0.4, y, z - 0.18, Math.PI / 2);
        numbers.push({ text:String(number), at:new Vector3(X_MAX - 0.375 + (open ? -0.02 : 0), y + 0.31, z), yaw:Math.PI / 2 + open });
    }
}
addToZones(createPlates("terminus.numbers", numbers, 0.15, 0.09), ["arrival"]);
// Bâti d'acier : socle, bandeau et montants, visibles entre les casiers (il laisse libre la place de la 42)
const casing = new Kit("terminus.casing", "arrival");
casing.box(steel, 0.4, 0.08, 10, X_MAX - 0.2, Y + 1.9, 38.82); casing.box(steel, 0.4, 0.05, 10, X_MAX - 0.2, Y + 0.93, 38.82);
for (let i = 0; i <= 15; i++) casing.box(steel, 0.38, 1.9, 0.07, X_MAX - 0.2, Y + 0.95, 34.2 + (i - 0.5) * 0.66);
casing.bake();
solid("terminus.lockers.solid", 0.45, 1.9, 10, X_MAX - 0.22, 38.8);

/* BAGAGES en tas, près du bord du quai et dans les angles */
const luggage = [suitcase("terminus.trunk", "#5f3222"), duffel("terminus.bag", "#33413a"), suitcase("terminus.case", "#2a3d52"), duffel("terminus.sack", "#5a4634")].map(hide);
for (const [cx, cz, n] of [[97.6, 27.4, 7], [104.2, 43.4, 8], [98, 41.8, 5]]) {
    for (let k = 0; k < n; k++) {
        // Les quatre premiers en rond au sol, les autres jetés par-dessus, un peu de travers
        const a = k * 1.57 + rand() * 0.5, r = k > 3 ? 0.14 : 0.46;
        copy(luggage[k % 4], cx + Math.cos(a) * r, Y + (k > 3 ? 0.3 + (k - 4) * 0.12 : 0), cz + Math.sin(a) * r, rand() * 3, k > 3 ? (rand() - 0.5) * 0.5 : 0);
    }
    solid(`terminus.pile.${cx}`, 1.4, 0.8, 1.2, cx, cz);
}

/* BRANCARDS des secours, restés là */
const stretcher = model("terminus.stretcher", [0.8, 0.12, 2], sheet);
const rail      = model("terminus.rail",      [0.05, 0.05, 2.1], steel);
const foot      = model("terminus.foot",      [0.07, 0.6, 0.07], steel);
// Couverture rejetée, froissée, et oreiller creusé : des lofts, pas des pavés
const soft = (name:string, material:StandardMaterial, draw:(kit:Kit) => void):Mesh => {
    const kit = new Kit(name, "arrival");
    draw(kit);
    const mesh = kit.fuse(name, material);
    return hide(mesh);
};
const blanket = soft("terminus.blanket", wool, kit => kit.loft(wool, [
    { at:[0, -0.16, 0.02], a:0.47, b:0.52, power:6, fold:0.03 }, { at:[0, -0.02, 0], a:0.455, b:0.53, power:5, fold:0.03 }, { at:[0, 0.03, 0], a:0.4, b:0.46, power:4, fold:0.06 },
    { at:[0.03, 0.06, 0.05], a:0.26, b:0.26, power:3, fold:0.12 }, { at:[0.05, 0.1, 0.1], a:0.12, b:0.13, power:2, fold:0.2 },
], "xz", 60, 11));
const pillow  = soft("terminus.pillow", linen, kit => kit.loft(linen, [
    { at:[0, -0.05, 0], a:0.2, b:0.11, power:4 }, { at:[0, 0, 0], a:0.27, b:0.175, power:4, fold:0.03 }, { at:[0, 0.05, 0], a:0.2, b:0.11, power:3, fold:0.05 }, { at:[0, 0.045, 0], a:0.08, b:0.05 },
], "xz", 36, 8));
const stain     = model("terminus.blood",     [0.45, 0.012, 0.6], blood);
for (const [x, z, yaw] of [[101, 41, 0.15], [103, 40.6, -0.1]]) {
    copy(stretcher, x, Y + 0.68, z, yaw);
    copy(stain, x, Y + 0.745, z + 0.25, yaw + 0.4);
    copy(blanket, x + 0.07, Y + 0.76, z - 0.42, yaw + 0.16, 0.05);
    copy(pillow, x, Y + 0.79, z + 0.76, yaw - 0.1);
    for (const s of [-0.42, 0.42]) {
        copy(rail, x + s, Y + 0.62, z, yaw);
        for (const e of [-0.8, 0.8]) copy(foot, x + s, Y + 0.3, z + e, yaw);
    }
    solid(`terminus.stretcher.${x}`, 0.9, 0.8, 2.1, x, z);
}

/* PAPIERS et traces au sol */
const scrap = hide(sheetOfPaper("terminus.scrap", 8));
for (let i = 0; i < 60; i++) copy(scrap, EDGE_X + 0.8 + rand() * 8.4, Y + 0.012 + i * 0.00005, Z_MIN + 1 + rand() * 20, rand() * 6);
const drop = model("terminus.drop", [0.14, 0.004, 0.2], blood);
for (let i = 0; i < 26; i++) copy(drop, 103 - i * 0.22 + (rand() - 0.5) * 0.3, Y + 0.011, 40 - i * 0.18, rand() * 6);

/* BOUGIES, FLEURS et avis de recherche au pied de la tête du tunnel */
const memorial = createMemorialSet("terminus.memorial", "arrival");
for (let i = 0; i < 18; i++) memorial.candle(new Vector3(99 + rand() * 3.6, Y, Z_MAX - 0.4 - rand() * 0.8), i % 3 !== 0, 0.9 + rand() * 0.4);
for (let i = 0; i < 7; i++) memorial.bouquet(new Vector3(99.1 + i * 0.56, Y, Z_MAX - 0.6 - rand() * 0.6), rand() * 6);
// Trois avis du 13 mars 2026. Sur le dernier, celui de la place 42, le visage a été arraché.
const notices = [
    { draw:missing("camille", "Camille Laurent, 26 ans", ["Train 8847, voiture 6.", "13 mars 2026. Sa valise est", "restée en gare de Valmont."], 5), damage:tear(71, [[1, 0.2, 0.16, 0.16], [2, 0.8, 0.2, 0.08]], [[0.05, 0.86, 0.3, 0.018, -0.1]]) },
    { draw:missing("theo", "Théo Marin, 22 ans", ["Train 8847, voiture 6.", "13 mars 2026, 23:47.", "Sa mère l'attend sur ce quai."], 9), damage:tear(73, [[3, 0.75, 0.2, 0.2], [0, 0.3, 0.16, 0.07]]) },
    { draw:missing("unknown", "Identité inconnue", ["Train 8847, voiture 6, place 42.", "13 mars 2026, 23:47.", "Qui l'attendait ?"], 14), damage:tear(79, [[1, 0.85, 0.2, 0.22]], [[0.14, 0.3, 0.52, 0.085, 0.12], [0.2, 0.45, 0.5, 0.09, -0.12], [0.24, 0.2, 0.42, 0.06, 0.35], [0.16, 0.56, 0.46, 0.05, 0.02]]) },
];
notices.forEach(({ draw, damage }, i) =>
    paste(`terminus.${i}`, "arrival", new Vector3(99.75 + i * 1.25, Y + 1.75, Z_MAX - 0.04), 0, draw, damage, 1.2, [0.03, -0.02, 0.05][i]));

/* HORLOGE de la halte, figée à 23:47, et peinture au-dessus de la tête du tunnel */
const clock = createSign("terminus.clock", {
    width:2, height:0.8, emissive:true, glow:1.4, background:"#05070b", border:"#334155",
    lines:[{ text:"23:47", size:0.72, weight:700, color:"#ff2a2a", align:"center", font:`"Consolas", monospace` }],
});
clock.position.set(101, Y + 3.05, Z_MIN + 0.36);
clock.rotation.y = Math.PI;
clock.isPickable = false;
sprayTag("terminus.tag", "arrival", "PERSONNE N'EST ARRIVÉ", 9, 1.6, "#b91c1c", new Vector3(94.4, 5.2, Z_MAX - 0.05), 0, { glow:0.16 });
