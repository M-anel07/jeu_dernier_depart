// src/wagon/trail.ts
import { Color3, DynamicTexture, Mesh, MeshBuilder, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, STATION } from "./config.ts";
import { createMaterial, MATERIALS, seededRandom } from "./materials.ts";
import { createSign } from "./signage.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    Le parcours à pied, du début du quai jusqu'à la rame qui attend au fond de la halle.
    Les indices se découvrent dans cet ordre, du plus banal au plus troublant :

      1. un panneau qui envoie le voyageur vers la voiture 6, sous la verrière ;
      2. des empreintes qui vont toutes dans l'autre sens (la fuite) ;
      3. un journal resté sur son présentoir : l'accident du 8 novembre 2024 ;
      4. des bougies et des fleurs fanées sous l'avis de fermeture ;
      5. la procédure de départ affichée au mur : la cloche libère les portes ;
      6. dans la halle, une note aux agents datée de ce soir, 13 mars 2026.

    Le journal et la note se lisent au réticule (voir interactions.ts).
*/

const H = STATION.PLATFORM.HEIGHT;

/* 1. DIRECTION : sous l'écran des départs du quai */
const direction = createSign("trail.direction", {
    width:2.6, height:0.36, emissive:true, glow:1, doubleSided:true, border:PALETTE.HEX.BLANC,
    lines:[{ text:"Voiture 6 : sous la verrière", size:0.52, weight:700, align:"center" }],
});
direction.position.set(6.4, H + 2.14, -16);
direction.isPickable = false;

/* 2. EMPREINTES : une paire de semelles, instanciée le long du quai et de la halle.
   Elles pointent vers −Z : tout le monde s'éloignait de la rame. */
const printTexture = new DynamicTexture("trail.prints.texture", { width:128, height:256 }, scene, true);
const ctx  = printTexture.getContext() as unknown as CanvasRenderingContext2D;
const rand = seededRandom(1108);
ctx.clearRect(0, 0, 128, 256);
// Bas du dessin = sens de la marche : talon (rond) en haut, plante (large) en bas
for (const [x, y] of [[40, 40], [88, 150]]) {
    ctx.fillStyle = "rgba(28, 10, 8, 0.85)";
    for (const [dy, rx, ry] of [[0, 13, 15], [38, 18, 26]]) {
        ctx.beginPath();
        ctx.ellipse(x, y + dy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    for (let i = 0; i < 40; i++) ctx.clearRect(x - 18 + rand() * 36, y - 14 + rand() * 76, 3, 3); // Usure
}
printTexture.update();
printTexture.hasAlpha = true;
const printMaterial = createMaterial("trail.prints", { texture:printTexture, specular:0 });
printMaterial.useAlphaFromDiffuseTexture = true;
printMaterial.zOffset = -3;

// Un modèle par zone d'éclairage ; les traces sont ses instances
function printModel(zone:ZoneName):Mesh {
    const mesh = MeshBuilder.CreatePlane(`trail.print.${zone}`, { width:0.42, height:0.84 }, scene);
    mesh.material   = printMaterial;
    mesh.isVisible  = false;
    mesh.isPickable = false;
    addToZones(mesh, [zone]);
    return mesh;
}
const quayPrint = printModel("quai"), hallPrint = printModel("hall");
for (let z = 56, i = 0; z > -34; z -= 1.5, i++) {
    // Piste qui zigzague : x suit une sinusoïde, l'orientation suit sa pente
    const x = 4.6 + Math.sin(z * 0.17) * 0.9;
    const print = (z > STATION.HALL.Z_START ? hallPrint : quayPrint).createInstance(`trail.print.${i}`);
    print.position.set(x, H + 0.022, z);
    print.rotation.set(Math.PI / 2, Math.cos(z * 0.17) * 0.15 + (rand() - 0.5) * 0.2, 0);
    print.isPickable      = false;
    print.checkCollisions = false;
}

// Pavé de mobilier rangé dans une zone d'éclairage
function box(name:string, w:number, h:number, d:number, position:Vector3, zone:ZoneName, solid = true, material = MATERIALS.steelPlain):Mesh {
    const mesh = MeshBuilder.CreateBox(name, { width:w, height:h, depth:d }, scene);
    mesh.position        = position;
    mesh.material        = material;
    mesh.checkCollisions = solid;
    addToZones(mesh, [zone]);
    return mesh;
}

/* 3. PRÉSENTOIR À JOURNAUX (la une est tournée vers le début du quai) */
box("trail.press.stand", 0.7, 1.05, 0.4, new Vector3(7.9, H + 0.525, -6), "quai");
export const newspaper = createSign("trail.press.paper", {
    width:0.6, height:0.46, background:"#d8d2c2", emissive:true, glow:0.62, resolution:520, padding:0.05,
    lines:[
        { text:"LA VOIX DU RAIL",           size:0.13, color:"#111827", weight:700, align:"center" },
        { text:"9 novembre 2024",           size:0.08, color:"#475569", align:"center" },
        { text:"ACCIDENT : LA RAME 8847",   size:0.11, color:"#7f1d1d", weight:700, align:"center" },
        { text:"LA LIGNE FERME",            size:0.11, color:"#7f1d1d", weight:700, align:"center" },
    ],
});
export const newspaperPosition = new Vector3(7.9, H + 1.18, -6.22);
newspaper.position   = newspaperPosition;
newspaper.rotation.x = 0.55; // Incliné comme sur un pupitre
newspaper.isPickable = false;

/* 4. MÉMORIAL sous l'avis de fermeture : bougies éteintes et fleurs fanées (instances) */
const wax     = createMaterial("trail.wax",     { color:new Color3(0.72, 0.68, 0.58), emissive:new Color3(0.05, 0.045, 0.035) });
const petals  = createMaterial("trail.petals",  { color:new Color3(0.4, 0.04, 0.04), emissive:new Color3(0.05, 0, 0) });
const stems   = createMaterial("trail.stems",   { color:new Color3(0.13, 0.15, 0.06) });
const candle = MeshBuilder.CreateCylinder("trail.candle", { diameter:0.09, height:0.16, tessellation:8 }, scene);
const stem   = MeshBuilder.CreateBox("trail.stem",   { width:0.34, height:0.012, depth:0.012 }, scene);
const flower = MeshBuilder.CreateSphere("trail.flower", { diameter:0.09, segments:4 }, scene);
for (const [mesh, material] of [[candle, wax], [stem, stems], [flower, petals]] as const) {
    mesh.material   = material;
    mesh.isVisible  = false;
    mesh.isPickable = false;
    addToZones(mesh, ["quai"]);
}
for (let i = 0; i < 13; i++) {
    const z = 10.1 + rand() * 1.8, x = 9.85 + rand() * 0.5;
    const c = candle.createInstance(`trail.candle.${i}`);
    c.position.set(x, H + 0.03 + (i % 3) * 0.02, z);
    c.scaling.y = 0.5 + rand() * 0.9; // Plus ou moins consumées
    const s = stem.createInstance(`trail.stem.${i}`);
    s.position.set(x - 0.35 - rand() * 0.2, H + 0.025, z + rand() * 0.2);
    s.rotation.y = rand() * 3;
    const f = flower.createInstance(`trail.flower.${i}`);
    f.position.set(s.position.x + 0.15, H + 0.04, s.position.z);
    f.scaling.y = 0.5; // Fanée, aplatie
    for (const mesh of [c, s, f]) { mesh.isPickable = false; mesh.checkCollisions = false; }
}

/* 5. PROCÉDURE DE DÉPART : sur le mur du quai (rotation π/2 : face au quai) */
const procedure = createSign("trail.procedure", {
    width:2, height:1.15, background:"#e8e4d6", emissive:true, glow:0.7, border:"#800000", resolution:384,
    lines:[
        { text:"PROCÉDURE DE DÉPART",            size:0.14,  color:"#800000", weight:700, align:"center" },
        { text:"La cloche libère les portes.",   size:0.1,   color:"#111827", weight:700, align:"center" },
        { text:"L'arrêt d'urgence reste plombé", size:0.095, color:"#111827", align:"center" },
        { text:"tant que l'incident",            size:0.095, color:"#111827", align:"center" },
        { text:"n'est pas constaté.",            size:0.095, color:"#111827", align:"center" },
    ],
});
procedure.position.set(STATION.PLATFORM.BACK_X - 0.06, H + 1.65, 21.5);
procedure.rotation.y = Math.PI / 2;
procedure.isPickable = false;

/* 6. PUPITRE DES AGENTS dans la halle, et sa note datée de ce soir */
box("trail.desk", 1.3, 0.95, 0.65, new Vector3(10.6, H + 0.475, 50), "hall", true, MATERIALS.steelPlain);
export const memoPosition = new Vector3(10.6, H + 0.975, 49.9);
export const memo = createSign("trail.memo", {
    width:0.5, height:0.36, background:"#e6e1d0", emissive:true, glow:0.6, resolution:520,
    lines:[
        { text:"NOTE AUX AGENTS",     size:0.17, color:"#7f1d1d", weight:700, align:"center" },
        { text:"13 mars 2026",        size:0.14, color:"#111827", align:"center" },
        { text:"Rame 8847",           size:0.2,  color:"#111827", weight:700, align:"center" },
    ],
});
memo.position   = memoPosition;
memo.rotation.x = Math.PI / 2; // Posée à plat sur le pupitre
memo.isPickable = false;
