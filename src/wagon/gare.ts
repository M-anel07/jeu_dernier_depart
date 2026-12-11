// src/wagon/gare.ts
import { Color3, Mesh, MeshBuilder, Vector3, type StandardMaterial } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, STATION } from "./config.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { createSign } from "./signage.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    Ce qui fait qu'on est dans une GARE et pas dans un hangar :
      - une marquise à consoles et lambrequin au-dessus du quai ;
      - un soubassement peint le long des murs ;
      - les plaques du nom de la gare, les repères de quai A à H, la ligne de sécurité ;
      - les composteurs, les guichets fermés, les colonnes de fonte, le tableau des départs.
    Les éléments répétés sont des InstancedMesh ; aucune lumière n'est ajoutée.
*/

const { PLATFORM, HALL } = STATION;
const H = PLATFORM.HEIGHT, E = PLATFORM.EDGE_X, B = PLATFORM.BACK_X;

const roofPaint  = createMaterial("gare.roof",   { color:new Color3(0.12, 0.2, 0.2),  emissive:new Color3(0.012, 0.022, 0.024) });
const iron       = createMaterial("gare.iron",   { color:new Color3(0.1, 0.24, 0.2),  emissive:new Color3(0.008, 0.02, 0.016), specular:0.3 });
const cream      = createMaterial("gare.cream",  { color:new Color3(0.7, 0.64, 0.48), emissive:new Color3(0.06, 0.054, 0.038) });
const navy       = createMaterial("gare.navy",   { color:new Color3(0.07, 0.12, 0.24), emissive:new Color3(0.008, 0.014, 0.03) });
const yellow     = createMaterial("gare.yellow", { color:new Color3(0.86, 0.66, 0.08), emissive:new Color3(0.1, 0.075, 0.008) });
const shutter    = createMaterial("gare.shutter",{ color:new Color3(0.28, 0.3, 0.33), specular:0.3 });

/* OUTILS */
type Part = [w:number, h:number, d:number, x:number, y:number, z:number];
// Modèle fait de pavés fusionnés, rangé dans sa zone d'éclairage
function model(name:string, parts:Part[], material:StandardMaterial, zones:ZoneName[], solid = false):Mesh {
    const boxes = parts.map(([w, h, d, x, y, z], i) => {
        const box = MeshBuilder.CreateBox(`${name}.${i}`, { width:w, height:h, depth:d }, scene);
        box.position.set(x, y, z);
        return box;
    });
    const mesh = Mesh.MergeMeshes(boxes, true)!;
    mesh.name            = name;
    mesh.material        = material;
    mesh.isPickable      = false;
    mesh.checkCollisions = solid;
    addToZones(mesh, zones);
    return mesh;
}
let count = 0;
// Cache le modèle et pose ses instances aux positions données
function repeat(source:Mesh, positions:[x:number, y:number, z:number, rotationY?:number][]):void {
    source.isVisible = false;
    for (const [x, y, z, rotationY = 0] of positions) {
        const copy = source.createInstance(`${source.name}.${count++}`);
        copy.position.set(x, y, z);
        copy.rotation.y      = rotationY;
        copy.isPickable      = false;
        copy.checkCollisions = source.checkCollisions;
    }
}

/* MARQUISE : un module de 6 m (couverture inclinée, panne de rive, console contre le mur) */
const MODULE = 6, TOP = H + 3.95, RIM = B - 3.1; // Rive à 3,1 m du mur : la vue reste ouverte sur la voie
const MODULES = Array.from({ length:11 }, (_, i) => PLATFORM.Z_START + MODULE / 2 + 1 + i * MODULE);
const cover = MeshBuilder.CreateBox("gare.marquise.cover", { width:3.2, height:0.07, depth:MODULE - 0.04 }, scene);
cover.material   = roofPaint;
cover.isPickable = false;
cover.rotation.z = 0.07; // Pente vers le mur
cover.bakeCurrentTransformIntoVertices();
addToZones(cover, ["quai"]);
repeat(cover, MODULES.map(z => [B - 1.55, TOP + 0.02, z]));
const frame = model("gare.marquise.frame", [
    [0.1, 0.16, MODULE, RIM, TOP - 0.17, 0],           // Panne de rive
    [3.1, 0.09, 0.09, B - 1.55, TOP - 0.1, -MODULE / 2], // Poutre transversale
    [0.12, 1.15, 0.12, B - 0.06, TOP - 0.65, -MODULE / 2], // Platine murale
], iron, ["quai"]);
repeat(frame, MODULES.map(z => [0, 0, z]));
// Console oblique : du pied de la platine vers la poutre
const brace = MeshBuilder.CreateBox("gare.marquise.brace", { width:2.1, height:0.07, depth:0.07 }, scene);
brace.material   = iron;
brace.isPickable = false;
brace.rotation.z = -0.5;
brace.bakeCurrentTransformIntoVertices();
addToZones(brace, ["quai"]);
repeat(brace, MODULES.map(z => [B - 0.99, TOP - 0.62, z - MODULE / 2]));
// Lambrequin : la frise festonnée des quais, découpée dans sa texture
const valance = createSign("gare.marquise.valance", {
    width:MODULE, height:0.34, background:"#cbbf9a", cutout:true, emissive:true, glow:0.42, doubleSided:true, resolution:200, lines:[],
    decorate:(ctx, w, h) => {
        const teeth = 24, step = w / teeth;
        ctx.globalCompositeOperation = "destination-out"; // On découpe entre les festons
        for (let i = 0; i <= teeth; i++) {
            ctx.beginPath();
            ctx.moveTo(i * step - step * 0.5, h);
            ctx.lineTo(i * step, h * 0.45);
            ctx.lineTo(i * step + step * 0.5, h);
            ctx.fill();
        }
        ctx.globalCompositeOperation = "source-over";
        ctx.fillStyle = "#14532d";
        ctx.fillRect(0, h * 0.14, w, h * 0.07);
    },
});
valance.isPickable = false;
repeat(valance, MODULES.map(z => [RIM, TOP - 0.42, z, Math.PI / 2]));

/* SOUBASSEMENT PEINT et filet crème le long des murs */
function dado(name:string, x:number, z0:number, z1:number, zone:ZoneName):void {
    model(`${name}.base`,   [[0.03, 0.92, z1 - z0, x, H + 0.46, (z0 + z1) / 2]], navy, [zone]);
    model(`${name}.stripe`, [[0.04, 0.09, z1 - z0, x, H + 0.97, (z0 + z1) / 2]], cream, [zone]);
}
dado("gare.dado.quai", B - 0.015, PLATFORM.Z_START, HALL.Z_START, "quai");
dado("gare.dado.hall", HALL.X_MAX - 0.015, HALL.Z_START, HALL.Z_END, "hall");

/* LIGNE DE SÉCURITÉ JAUNE le long du bord */
model("gare.line.quai", [[0.1, 0.006, HALL.Z_START - PLATFORM.Z_START, E + 1.02, H + 0.013, (HALL.Z_START + PLATFORM.Z_START) / 2]], yellow, ["quai"]);
model("gare.line.hall", [[0.1, 0.006, HALL.Z_END - HALL.Z_START, E + 1.02, H + 0.013, (HALL.Z_END + HALL.Z_START) / 2]], yellow, ["hall"]);

/* PLAQUES DU NOM DE LA GARE (une seule texture) */
const station = createSign("gare.name", {
    width:2.5, height:0.52, emissive:true, glow:0.75, background:"#1e3a8a", border:PALETTE.HEX.BLANC,
    lines:[{ text:"VALMONT", size:0.62, weight:700, align:"center" }],
});
station.isPickable = false;
repeat(station, [
    ...[-33, -14, 14, 25].map((z):[number, number, number, number] => [B - 0.07, H + 2.75, z, Math.PI / 2]),
    // Mur sud de la halle : face au voyageur qui se retourne (rotation π : le plan regarde vers +Z)
    [15, H + 3, HALL.Z_START + 0.05, Math.PI], [21, H + 3, HALL.Z_START + 0.05, Math.PI],
]);

/* REPÈRES DE QUAI : plaques suspendues A à H, lisibles dans les deux sens */
const rodQuay = model("gare.mark.rod",      [[0.03, 0.6, 0.03, 0, 0, 0]], MATERIALS.steelPlain, ["quai"]);
// Dans la halle, trop haute pour suspendre : les repères sont sur des poteaux
const rodHall = model("gare.mark.rod.hall", [[0.06, 2.8, 0.06, 0, 0, 0]], MATERIALS.steelPlain, ["hall"], true);
const quayMarks = [-21, -17, -1, 15, 27], hallMarks = [39, 53, 69];
repeat(rodQuay, quayMarks.map(z => [RIM - 0.12, H + 3.62, z]));
repeat(rodHall, hallMarks.map(z => [RIM - 0.12, H + 1.4, z]));
[...quayMarks, ...hallMarks].forEach((z, i) => {
    const mark = createSign(`gare.mark.${i}`, {
        width:0.55, height:0.55, emissive:true, glow:0.85, doubleSided:true, background:"#1e3a8a", border:PALETTE.HEX.BLANC,
        lines:[{ text:"ABCDEFGH"[i], size:0.68, weight:700, align:"center" }],
    });
    mark.position.set(RIM - 0.12, H + 3.05, z);
    mark.isPickable = false;
});
// Repère peint au sol devant la porte de la voiture 6
const stop = createSign("gare.stop", {
    width:1.5, height:0.5, emissive:true, glow:0.7, background:"#1e3a8a", border:PALETTE.HEX.BLANC,
    lines:[{ text:"VOITURE 6", size:0.55, weight:700, align:"center" }],
});
stop.position.set(E + 1.75, H + 0.03, 65.6);
stop.rotation.set(Math.PI / 2, Math.PI / 2, 0); // À plat, lisible depuis la rame
stop.isPickable = false;

/* COMPOSTEURS jaunes */
const stamperPost = model("gare.stamper.post", [[0.1, 0.95, 0.1, 0, 0.47, 0]], MATERIALS.steelPlain, ["quai"], true);
const stamperHead = model("gare.stamper.head", [[0.3, 0.42, 0.22, 0, 1.15, 0], [0.18, 0.03, 0.05, 0, 1.22, -0.12]], yellow, ["quai"]);
for (const part of [stamperPost, stamperHead]) repeat(part, [[8.5, H, -34.5], [8.5, H, 26.5]]);
const hallPost = model("gare.stamper.post.hall", [[0.1, 0.95, 0.1, 0, 0.47, 0]], MATERIALS.steelPlain, ["hall"], true);
const hallHead = model("gare.stamper.head.hall", [[0.3, 0.42, 0.22, 0, 1.15, 0], [0.18, 0.03, 0.05, 0, 1.22, -0.12]], yellow, ["hall"]);
for (const part of [hallPost, hallHead]) repeat(part, [[7.8, H, 33.5], [8.8, H, 33.5]]);

/* GUICHETS fermés sur le mur est : caisson, comptoir et rideau métallique baissé */
const booth = model("gare.booth.body", [
    [0.7, 2.5, 3.2, 0, 1.25, 0], [0.35, 0.09, 3.3, -0.48, 1.05, 0],
], navy, ["hall"], true);
const blind = model("gare.booth.blind", Array.from({ length:9 }, (_, i):Part => [0.05, 0.11, 2.6, -0.37, 1.2 + i * 0.13, 0]), shutter, ["hall"]);
const booths:[number, number, number][] = [51, 55, 59].map(z => [HALL.X_MAX - 0.38, H, z]);
repeat(booth, booths);
repeat(blind, booths);
const tickets = createSign("gare.booth.sign", {
    width:9, height:0.5, emissive:true, glow:0.8, background:"#1e3a8a", border:PALETTE.HEX.BLANC,
    lines:[{ text:"GUICHETS - BILLETS  ·  Fermés", size:0.6, weight:700, align:"center" }],
});
tickets.position   = new Vector3(HALL.X_MAX - 0.76, H + 2.78, 55);
tickets.rotation.y = Math.PI / 2; // Face à la halle
tickets.isPickable = false;

/* COLONNES DE FONTE de la halle */
const column = MeshBuilder.CreateCylinder("gare.column.shaft", { diameter:0.28, height:6.8, tessellation:14 }, scene);
column.position.y = 3.4;
column.bakeCurrentTransformIntoVertices();
column.material        = iron;
column.isPickable      = false;
column.checkCollisions = true;
addToZones(column, ["hall"]);
const capital = model("gare.column.capital", [
    [0.52, 0.5, 0.52, 0, 0.25, 0], [0.4, 0.1, 0.4, 0, 0.58, 0], [0.62, 0.14, 0.62, 0, 6.85, 0], [2.4, 0.16, 0.12, 0, 6.65, 0],
], iron, ["hall"]);
const columns:[number, number, number][] = [36, 46, 58, 68].map(z => [16, H, z]);
repeat(column, columns);
repeat(capital, columns);
// Les colonnes portent une galerie métallique reliée au mur est
model("gare.gallery.beam", [[0.2, 0.3, 36, 16, H + 7.05, 52]], iron, ["hall"]);
const joist = model("gare.gallery.joist", [[HALL.X_MAX - 16, 0.16, 0.16, 0, 0, 0]], iron, ["hall"]);
repeat(joist, columns.map(([, , z]) => [(16 + HALL.X_MAX) / 2, H + 7.12, z]));

/* TABLEAU DES DÉPARTS, suspendu à l'entrée de la halle (visible depuis le quai) */
const board = createSign("gare.departures", {
    width:4, height:1.7, emissive:true, glow:1, background:"#0b1220", border:"#334155", doubleSided:true,
    lines:[
        { text:"DÉPARTS",                          size:0.17,  weight:700, align:"center", color:PALETTE.HEX.AMBRE },
        { text:"22:58   Dijon     supprimé",       size:0.13,  weight:500, align:"center", color:"#94A3B8", font:`"Consolas", monospace` },
        { text:"23:15   Mâcon     supprimé",       size:0.13,  weight:500, align:"center", color:"#94A3B8", font:`"Consolas", monospace` },
        { text:"23:47   8847      voie 6",         size:0.145, weight:700, align:"center", font:`"Consolas", monospace` },
        { text:"RETARD",                           size:0.13,  weight:700, align:"center", color:PALETTE.HEX.ROUGE },
    ],
});
board.position   = new Vector3(10.2, H + 4.3, 33);
board.isPickable = false;
for (const x of [8.6, 11.8]) {
    const hanger = model(`gare.departures.rod.${x}`, [[0.05, 3.4, 0.05, 0, 0, 0]], MATERIALS.steelPlain, ["hall"]);
    hanger.position.set(x, H + 6.85, 33.03);
}
