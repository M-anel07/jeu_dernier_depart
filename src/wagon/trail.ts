// src/wagon/trail.ts
import { DynamicTexture, Mesh, MeshBuilder, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, STATION } from "./config.ts";
import { createMaterial, MATERIALS, seededRandom } from "./materials.ts";
import { createSign } from "./signage.ts";
import { VM } from "./village_materials.ts";
import { addToZones, type ZoneName } from "./zones.ts";
import { createMemorialSet } from "./memorial.ts";
import { NOTCH } from "./station.ts";
import { VILLAGE_SPOTS } from "./village.ts";

/*
    Le parcours à pied, du début du quai jusqu'à la rame qui attend devant le chalet.
    Le quai et la cour du chalet se parcourent du sud au nord ; le village, lui, se visite quand on veut :

      1. un panneau qui envoie le voyageur vers la voiture 6, devant le chalet ;
      2. des empreintes qui vont toutes dans l'autre sens (la fuite) ;
      3. un journal resté sur le présentoir du café, dans le village : l'accident du 8 novembre 2024 ;
      4. des bougies et des fleurs fanées sous l'avis de fermeture ;
      5. la procédure de départ affichée au mur : la cloche libère les portes ;
      6. sous l'auvent, une note aux agents datée de ce soir, 13 mars 2026.

    Le journal et la note se lisent au réticule (voir interactions.ts).
*/

const H = STATION.PLATFORM.HEIGHT;

/* 1. DIRECTION : sous l'écran des départs du quai */
const direction = createSign("trail.direction", {
    width:2.6, height:0.36, emissive:true, glow:1, doubleSided:true, border:PALETTE.HEX.BLANC,
    lines:[{ text:"Voiture 6 : devant le chalet", size:0.52, weight:700, align:"center" }],
});
direction.position.set(6.4, H + 2.14, -16);
direction.isPickable = false;

/* 2. EMPREINTES : une paire de semelles, instanciée le long du quai et de la cour.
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
    if( z > NOTCH.Z0 - 0.5 && z < NOTCH.Z1 + 0.5 ) continue; // Pas d'empreintes au-dessus de l'escalier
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

/* 3. JOURNAL, sur le présentoir du café de la gare (village.ts) */
export const newspaper = createSign("trail.press.paper", {
    width:0.6, height:0.46, background:"#d8d2c2", emissive:true, glow:0.62, resolution:520, padding:0.05,
    lines:[
        { text:"LA VOIX DU RAIL",           size:0.13, color:"#111827", weight:700, align:"center" },
        { text:"9 novembre 2024",           size:0.08, color:"#475569", align:"center" },
        { text:"ACCIDENT : LA RAME 8847",   size:0.11, color:"#7f1d1d", weight:700, align:"center" },
        { text:"LA LIGNE FERME",            size:0.11, color:"#7f1d1d", weight:700, align:"center" },
    ],
});
export const newspaperPosition = VILLAGE_SPOTS.newspaper;
newspaper.position   = newspaperPosition;
newspaper.rotation.x = 0.55; // Incliné comme sur un pupitre
newspaper.isPickable = false;

/* 4. MÉMORIAL sous l'avis de fermeture : bougies en godets rouges (certaines encore allumées, sans
   aucune lumière ajoutée) et bouquets fanés couchés au pied du mur (memorial.ts, instances) */
const memorial = createMemorialSet("trail.memorial", "quai");
for (let i = 0; i < 13; i++) {
    const z = 10.0 + rand() * 2.0, x = 9.7 + rand() * 0.6;
    memorial.candle(new Vector3(x, H + 0.01, z), i % 3 === 0, 0.9 + rand() * 0.4);
}
for (let i = 0; i < 5; i++) memorial.bouquet(new Vector3(9.25 + rand() * 0.2, H + 0.02, 9.9 + i * 0.5 + rand() * 0.2), Math.PI / 2 + (rand() - 0.5) * 0.9);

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

/* 6. PUPITRE DES AGENTS sous l'auvent du chalet, et sa note datée de ce soir */
box("trail.desk", 1.3, 0.95, 0.65, new Vector3(10.6, H + 0.475, 50), "hall", true, VM.oak);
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
