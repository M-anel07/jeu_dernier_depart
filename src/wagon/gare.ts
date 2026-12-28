// src/wagon/gare.ts
import { Color3, Mesh, MeshBuilder, Vector3, type StandardMaterial } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, STATION } from "./config.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { createSign } from "./signage.ts";
import { VM } from "./village_materials.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    Ce qui fait qu'on est dans une GARE et pas dans un hangar :
      - une marquise à consoles et lambrequin au-dessus du quai ;
      - les plaques du nom de la gare, les repères de quai A à H ;
      - les composteurs, les guichets fermés, le tableau des départs.
    Les éléments répétés sont des InstancedMesh ; aucune lumière n'est ajoutée.
*/

const { PLATFORM, HALL, CHALET } = STATION;
const H = PLATFORM.HEIGHT, E = PLATFORM.EDGE_X, B = PLATFORM.BACK_X;

const roofPaint  = createMaterial("gare.roof",   { color:new Color3(0.12, 0.2, 0.2),  emissive:new Color3(0.012, 0.022, 0.024) });
const iron       = createMaterial("gare.iron",   { color:new Color3(0.1, 0.24, 0.2),  emissive:new Color3(0.008, 0.02, 0.016), specular:0.3 });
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

/* PLAQUES DU NOM DE LA GARE (une seule texture) */
const station = createSign("gare.name", {
    width:2.5, height:0.52, emissive:true, glow:0.75, background:"#1e3a8a", border:PALETTE.HEX.BLANC,
    lines:[{ text:"VALMONT", size:0.62, weight:700, align:"center" }],
});
station.isPickable = false;
repeat(station, [
    // Entre deux consoles de la marquise (z = 3 + 6 k), au-dessus des portes, des volets et des tags
    ...[-24, -6.2, 0.2, 17.6].map((z):[number, number, number, number] => [B - 0.07, H + 3.12, z, Math.PI / 2]),
    // Mur de la cour : face au voyageur qui se retourne (rotation π : le plan regarde vers +Z)
    [18, H + 1.6, HALL.Z_START + 0.06, Math.PI],
]);

/* REPÈRES DE QUAI : plaques suspendues A à H, lisibles dans les deux sens */
const rodQuay = model("gare.mark.rod",      [[0.03, 0.6, 0.03, 0, 0, 0]], MATERIALS.steelPlain, ["quai"]);
// Devant le chalet, à ciel ouvert : les repères sont sur des poteaux
const rodHall = model("gare.mark.rod.hall", [[0.06, 2.8, 0.06, 0, 0, 0]], MATERIALS.steelPlain, ["hall"], true);
const quayMarks = [-21, -11, -1, 15, 27], hallMarks = [36, 44, 69];
repeat(rodQuay, quayMarks.map(z => [RIM - 0.12, H + 3.62, z]));
repeat(rodHall, hallMarks.map(z => [RIM - 0.62, H + 1.4, z]));
[...quayMarks, ...hallMarks].forEach((z, i) => {
    const mark = createSign(`gare.mark.${i}`, {
        width:0.55, height:0.55, emissive:true, glow:0.85, doubleSided:true, background:"#1e3a8a", border:PALETTE.HEX.BLANC,
        lines:[{ text:"ABCDEFGH"[i], size:0.68, weight:700, align:"center" }],
    });
    mark.position.set(RIM - (i < quayMarks.length ? 0.12 : 0.62), H + 3.05, z);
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

/* GUICHETS fermés, dans la salle d'attente du chalet : caisson, comptoir et rideau métallique baissé */
const booth = model("gare.booth.body", [
    [0.7, 2.5, 3.2, 0, 1.25, 0], [0.35, 0.09, 3.3, -0.48, 1.05, 0],
], navy, ["hall"], true);
const blind = model("gare.booth.blind", Array.from({ length:9 }, (_, i):Part => [0.05, 0.11, 2.6, -0.37, 1.2 + i * 0.13, 0]), shutter, ["hall"]);
const booths:[number, number, number][] = [54.2, 57.8].map(z => [CHALET.X1 - 0.52, H, z]);
repeat(booth, booths);
repeat(blind, booths);
// Bandeau de menuiserie posé sur les caissons : il porte l'enseigne
repeat(model("gare.booth.header", [[0.68, 0.5, 6.9, 0, 0, 0]], navy, ["hall"]), [[CHALET.X1 - 0.53, H + 2.76, CHALET.DOOR_Z]]);
const tickets = createSign("gare.booth.sign", {
    width:5.6, height:0.42, emissive:true, glow:0.8, background:"#1e3a8a", border:PALETTE.HEX.BLANC,
    lines:[{ text:"GUICHETS - BILLETS  ·  Fermés", size:0.56, weight:700, align:"center" }],
});
tickets.position   = new Vector3(CHALET.X1 - 0.9, H + 2.78, CHALET.DOOR_Z);
tickets.rotation.y = Math.PI / 2; // Face à l'entrée
tickets.isPickable = false;

/* TABLEAU DES DÉPARTS, entre deux poteaux à l'entrée de la cour (visible depuis le quai) */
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
board.position   = new Vector3(10.6, H + 3, 33);
board.isPickable = false;
// Poteaux de bois et petit toit de planches qui l'abrite
model("gare.departures.posts", [[0.16, 3.95, 0.16, 8.45, H + 1.97, 33.04], [0.16, 3.95, 0.16, 12.75, H + 1.97, 33.04], [4.9, 0.12, 0.7, 10.6, H + 4, 33.03]], VM.beam, ["hall"], true);
