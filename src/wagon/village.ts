// src/wagon/village.ts
import { Color3, PointLight, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { Kit, type Opening } from "./build_kit.ts";
import { drawFace } from "./faces.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { seededRandom } from "./materials.ts";
import { createMemorialSet } from "./memorial.ts";
import { planeTrees } from "./nature.ts";
import { mood } from "./night.ts";
import { createSign, type SignOptions } from "./signage.ts";
import { heightAt, patch, weeds } from "./terrain.ts";
import { VM } from "./village_materials.ts";
import { restrictLightToZones } from "./zones.ts";

/*
    VALMONT, le village au-delà des voies. On y entre par le passage à niveau et on le visite dans
    l'ordre qu'on veut, ou pas du tout au-delà de ce que demande l'enquête (inquiry.ts) :

      - le CAFÉ DE LA GARE : le journal du 9 novembre 2024 est resté sur le présentoir ;
      - la MAISON aux volets bleus : une lettre sur la table de la cuisine ;
      - l'ÉCOLE : un dessin d'enfant sur un pupitre ;
      - la CHAPELLE : les bougies et les noms du 8 novembre 2024.

    Tout le bâti est fusionné par matière (build_kit.ts). Repère : la voie est à l'est (x = 0), la place
    vers x = -32, z = -14 ; rotation 0 : façade tournée vers le sud (−Z).
*/

const kit = new Kit("village", "village");
const rand = seededRandom(1347);
const WEST = Math.PI / 2, EAST = -Math.PI / 2, NORTH = Math.PI;

/* ===================== SOLS ===================== */
kit.box(VM.cobble, 24, 0.06, 26, -33, 0.0, -13);                 // Place pavée
kit.box(VM.asphalt, 14, 0.05, 7, -15.5, 0.0, -16);               // Rue de la Gare
kit.box(VM.asphalt, 6, 0.05, 22, -34, 0.0, 9);                    // Montée de la chapelle
kit.box(VM.asphalt, 5, 0.05, 18, -33, 0.0, -34);                  // Chemin du sud
for (const s of [-1, 1]) kit.box(VM.ashlar, 11, 0.14, 0.3, -14.5, 0.05, -16 + s * 3.6); // Bordures

/* ===================== MAISONS FERMÉES ===================== */
interface House { x:number; z:number; w:number; d:number; h:number; yaw:number; wall:"cream" | "ochre" | "pale" | "rose"; rise?:number; ruined?:boolean; y?:number; shop?:string }
let houses = 0;
// w : largeur de la façade ; d : profondeur ; yaw : orientation de la façade
function house({ x, z, w, d, h, yaw, wall, rise = 2.6, ruined = false, y = 0, shop }:House):void {
    const n = houses++, material = VM[wall], blue = n % 2 === 0;
    kit.at(x, y, z, yaw, () => {
        kit.box(material, w, h + 1.5, d, 0, h / 2 - 0.75, 0);
        kit.box(VM.stone, w + 0.14, 0.9, d + 0.14, 0, 0.4, 0);
        if( y === 0 ) kit.solid(w + 0.2, 6, d + 0.2, 0, 3, 0);
        kit.roof(w, d, h, rise, material, n % 3 ? VM.tiles : VM.slate, 0.5, ruined ? [1] : [-1, 1]); // Un pan effondré : on voit les chevrons
        for (const s of [-1, 1]) for (let k = 0; k < h / 0.42 - 0.5; k++)
            kit.box(VM.ashlar, k % 2 ? 0.34 : 0.54, 0.38, 0.07, s * (w / 2 - (k % 2 ? 0.17 : 0.27)), 0.2 + k * 0.42, -d / 2 - 0.02);
        kit.box(VM.stone, 0.8, 1.7, 0.6, w * 0.28, h + rise * 0.75, d * 0.1);
        const bays = Math.max(2, Math.round(w / 2.6)), door = n % bays, step = w / bays;
        for (let i = 0; i < bays; i++) {
            const bx = -w / 2 + step * (i + 0.5);
            if( shop && i !== door ) { // Devanture : vitrine et panneau de bois
                kit.box(VM.dark, step - 0.5, 1.5, 0.05, bx, 1.75, -d / 2 - 0.03);
                kit.box(VM.planks, step - 0.4, 0.7, 0.08, bx, 0.65, -d / 2 - 0.05);
                kit.box(VM.planks, step + 0.1, 0.24, 0.05, bx, 1.6, -d / 2 - 0.1, 0, 0, 0.12 - i * 0.1);
            } else if( i === door ) kit.door(bx, 0, -d / 2, 1.15, 2.35, n % 3 ? VM.oak : VM.planks);
            else kit.window(bx, 1, -d / 2, 0.95, 1.35, { shutters:blue ? VM.shutterBlue : VM.shutterGreen, open:rand() < 0.65 ? [0.02, 0.02] : [1.5, rand() < 0.4 ? -9 : 1.5], boarded:rand() < 0.2 });
            if( h > 4.6 ) kit.window(bx, 3.6, -d / 2, 0.9, 1.35, { shutters:blue ? VM.shutterBlue : VM.shutterGreen, open:rand() < 0.5 ? [0.02, 0.02] : [rand() * 1.5, 1.5] });
        }
        for (const s of [-1, 1]) if( w > 6 ) kit.at(s * w / 2, 0, 0, -s * WEST, () => kit.window(0, h > 4.6 ? 3.6 : 1.1, 0, 0.85, 1.2, { boarded:n % 2 === 0 }));
        if( n % 2 ) for (let k = 0; k < 2; k++) kit.card(VM.ivy, w * 0.45, h * 0.95, -w * 0.3, h * 0.48, -d / 2 - 0.12 - k * 0.14, 0, 0, k * 0.1);
        kit.box(VM.iron, 0.08, h, 0.08, w / 2 - 0.1, h / 2, -d / 2 - 0.1);  // Descente de gouttière
        kit.box(VM.iron, w + 0.8, 0.09, 0.12, 0, h + 0.0, -d / 2 - 0.5);
    });
    if( shop ) kit.at(x, y, z, yaw, () => kit.box(VM.beam, w * 0.7 + 0.12, 0.65, 0.1, 0, 2.85, -d / 2 - 0.08)); // Enseigne : planche de bois fixée au mur
    if( shop ) label(`shop.${n}`, x - Math.sin(yaw) * (d / 2 + 0.14), y + 2.85, z - Math.cos(yaw) * (d / 2 + 0.14), yaw, {
        width:w * 0.7, height:0.55, background:"#4a2f24", emissive:true, glow:0.42, lines:[{ text:shop, size:0.6, weight:700, color:"#d9c9a0", align:"center", font:"Georgia, serif" }] });
}
function label(name:string, x:number, y:number, z:number, yaw:number, options:SignOptions):void {
    const mesh = createSign(`village.${name}`, options);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.isPickable = false;
}
// Autour de la place et le long des rues (façade tournée vers le passage)
const list:House[] = [
    { x:-14.5, z:-25.5, w:9, d:7.5, h:5.8, yaw:NORTH, wall:"ochre", shop:"BOULANGERIE" },
    { x:-39.5, z:-32, w:9, d:9, h:6.2, yaw:NORTH, wall:"pale", ruined:true },
    { x:-49.8, z:-22, w:9, d:8, h:5.8, yaw:EAST, wall:"rose", shop:"QUINCAILLERIE" },
    { x:-14.6, z:6.5, w:8.5, d:8, h:5.6, yaw:NORTH, wall:"pale" },
    { x:-26, z:9, w:8.5, d:9, h:6, yaw:WEST, wall:"rose" },
    { x:-43.5, z:15.5, w:9, d:8, h:4, yaw:EAST, wall:"ochre", ruined:true },
    { x:-16, z:19, w:10, d:8, h:4.2, yaw:WEST, wall:"cream" },
    { x:-24, z:-38.5, w:9, d:6.5, h:4.2, yaw:WEST, wall:"cream", ruined:true },
];
list.forEach(house);
// Hameau sur les versants : les toits s'étagent dans la nuit (posés à la hauteur du terrain)
([[-70, 72, 2.4], [-52, 92, 2.9], [-34, 66, 3.1], [-22, 46, 1.6], [-44, 44, 1.2], [-62, 106, 2.6], [-24, -68, 0.2], [-44, -72, 0.4], [-8, -78, 0], [-64, -76, 0.6], [44, 20, 1.7], [48, -4, 1.5], [46, -30, 1.4], [52, 44, 1.8]] as const).forEach(([x, z, yaw], i) =>
    house({ x, z, w:8 + (i % 3), d:7.5, h:4 + (i % 2) * 1.8, yaw, wall:(["cream", "ochre", "pale", "rose"] as const)[i % 4], y:Math.max(0, heightAt(x, z)) + 0.2 }));

/* ===================== BÂTIMENTS OÙ L'ON ENTRE ===================== */
const DOOR_W = 1.7;
interface Hall { x0:number; x1:number; z0:number; z1:number; h:number; wall:"cream" | "ochre" | "pale" | "rose"; openings:Opening[]; rise:number; alongZ?:boolean; cover?:typeof VM.tiles }
function shell({ x0, x1, z0, z1, h, wall, openings, rise, alongZ = false, cover = VM.tiles }:Hall):void {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    kit.room(VM[wall], x0, x1, z0, z1, 0, h, openings);
    kit.box(VM.planks, w, 0.08, d, cx, 0.02, cz);
    kit.box(VM.planks, w, 0.12, d, cx, h - 0.06, cz);
    if( alongZ ) kit.at(cx, 0, cz, WEST, () => kit.roof(d, w, h, rise, VM[wall], cover));
    else kit.at(cx, 0, cz, 0, () => kit.roof(w, d, h, rise, VM[wall], cover));
    for (const o of openings) { // Encadrements de pierre à l'extérieur ; vitres pour les fenêtres
        const alongX = o.side === "south" || o.side === "north";
        const yaw = { south:0, north:NORTH, west:WEST, east:EAST }[o.side], fixed = { west:x0, east:x1, south:z0, north:z1 }[o.side];
        const out = o.side === "south" || o.side === "west" ? -0.16 : 0.16, bottom = o.bottom ?? 0;
        kit.at(alongX ? o.at : fixed + out, bottom, alongX ? fixed + out : o.at, yaw, () => {
            kit.archFrame(VM.ashlar, o.width, o.top - bottom, 0, 0, 0, 0.12, 0.24, 0.2);
            if( !bottom ) { kit.box(VM.ashlar, o.width + 0.6, 0.12, 0.5, 0, 0, -0.1); return; }
            for (const [w2, h2, y2] of [[0.05, o.top - bottom, 0], [o.width, 0.05, -0.2], [o.width, 0.05, 0.35]]) kit.box(VM.beam, w2, h2, 0.05, 0, (o.top - bottom) / 2 + y2, 0.1);
        });
    }
}
// Vantail entrouvert contre le mur, à côté de l'ouverture
const leaf = (x:number, z:number, yaw:number) => kit.box(VM.oak, 0.85, 2.3, 0.06, x, 1.18, z, 0, yaw);
function chair(x:number, z:number, yaw:number, fallen = false):void {
    kit.at(x, fallen ? 0.25 : 0.04, z, yaw, () => {
        kit.box(VM.beam, 0.42, 0.05, 0.42, 0, 0.45, 0);
        kit.box(VM.beam, 0.42, 0.3, 0.04, 0, 0.78, 0.2);
        for (const a of [-0.18, 0.18]) for (const b of [-0.18, 0.18]) kit.box(VM.beam, 0.04, b > 0 ? 0.92 : 0.45, 0.04, a, b > 0 ? 0.46 : 0.22, b);
    }, 0, fallen ? 1.5 : 0);
}
function table(x:number, z:number, w = 0.9, d = 0.9):void {
    kit.box(VM.oak, w, 0.06, d, x, 0.77, z);
    for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box(VM.beam, 0.06, 0.74, 0.06, x + a * (w / 2 - 0.07), 0.4, z + b * (d / 2 - 0.07));
    kit.solid(w, 0.85, d, x, 0.45, z);
}
const bottle = (x:number, y:number, z:number) => {
    const material = rand() < 0.5 ? VM.shutterGreen : VM.oak;
    kit.cylinder(material, 0.075, 0.08, 0.2, x, y + 0.1, z, 8);
    kit.cylinder(material, 0.03, 0.05, 0.1, x, y + 0.25, z, 8);
};

/* CAFÉ DE LA GARE (x -24 → -14, z -9.5 → -1.5), façade sur la rue */
shell({ x0:-24, x1:-14, z0:-9.5, z1:-1.5, h:3.3, wall:"cream", rise:2.6, openings:[
    { side:"south", at:-19, width:DOOR_W, top:2.45 }, { side:"south", at:-22, width:2, bottom:0.8, top:2.4 }, { side:"south", at:-16, width:2, bottom:0.8, top:2.4 }] });
leaf(-18.0, -9.2, 0.25);
kit.box(VM.oak, 5.6, 1.05, 0.6, -20.4, 0.55, -3.4); kit.box(VM.ashlar, 5.8, 0.06, 0.75, -20.4, 1.1, -3.4); kit.solid(5.8, 1.2, 0.75, -20.4, 0.6, -3.4); // Comptoir
for (let s = 0; s < 3; s++) { // Étagères et bouteilles
    kit.box(VM.beam, 5.2, 0.05, 0.28, -20.4, 1.35 + s * 0.45, -1.85);
    for (let x = -22.8; x < -18; x += 0.17 + rand() * 0.25) bottle(x, 1.38 + s * 0.45, -1.85);
}
for (const [x, z] of [[-22.4, -7.4], [-16, -7.2], [-15.4, -4]]) { table(x, z); chair(x - 0.85, z, WEST); chair(x + 0.7, z + 0.6, 2.4, rand() < 0.6); }
kit.box(VM.iron, 0.75, 1.1, 0.4, -17.6, 0.58, -5.6, 0, 0.3); kit.solid(0.8, 1.2, 0.5, -17.6, 0.6, -5.6, 0.3); // Présentoir à journaux
label("cafe.sign", -19, 3.02, -10.06, 0, { width:5, height:0.42, background:"#5a1f1c", border:"#d9c9a0", emissive:true, glow:0.6, lines:[{ text:"CAFÉ DE LA GARE", size:0.66, weight:700, color:"#ead9ae", align:"center", font:"Georgia, serif" }] });
for (let i = 0; i < 5; i++) kit.box(i % 2 ? VM.cloth : VM.cream, 1.95, 0.03, 1.5, -22.9 + i * 1.95, 2.5, -10.2, -0.42); // Store déchiré
kit.cylinder(VM.iron, 0.5, 0.5, 0.04, -12.6, 0.72, -11.2, 14); kit.cylinder(VM.iron, 0.05, 0.05, 0.7, -12.6, 0.36, -11.2);

/* MAISON AUX VOLETS BLEUS (x -28 → -19.5, z -31.5 → -23.5), porte sur la rue au nord */
shell({ x0:-28, x1:-19.5, z0:-31.5, z1:-23.5, h:3, wall:"rose", rise:3, openings:[
    { side:"north", at:-25.8, width:DOOR_W, top:2.4 }, { side:"north", at:-22, width:1.4, bottom:0.95, top:2.3 }, { side:"south", at:-22, width:1.2, bottom:0.95, top:2.2 }] });
leaf(-26.85, -24.1, 1.35);
for (const s of [-1, 1]) kit.box(VM.shutterBlue, 0.7, 1.4, 0.05, -22 + s * 1.15, 1.62, -23.3, 0, s * 0.12);
table(-22.4, -27.2, 1.6, 0.95); chair(-23.6, -27.2, WEST); chair(-22.2, -26.3, 0.2); chair(-21, -28.3, 1.1, true);
kit.box(VM.iron, 0.9, 0.9, 0.65, -20.1, 0.48, -30.9); kit.tube(VM.iron, [[-20.1, 0.9, -30.95], [-20.1, 2, -30.95], [-19.8, 2.5, -30.95], [-19.7, 3, -30.95]], 0.07); // Poêle
kit.solid(1, 1.2, 0.8, -20.1, 0.6, -30.9);
kit.box(VM.beam, 1.5, 0.3, 2.1, -27, 0.3, -30.2); kit.box(VM.cloth, 1.55, 0.18, 1.5, -27, 0.52, -29.95, 0, 0.04); kit.box(VM.paint, 0.9, 0.16, 0.4, -27, 0.55, -31.05); // Lit
kit.box(VM.beam, 1.6, 1.1, 0.08, -27, 0.7, -31.3); kit.solid(1.6, 0.8, 2.2, -27, 0.4, -30.2);
kit.box(VM.oak, 1.2, 2, 0.5, -24.2, 1.04, -31.05); kit.solid(1.2, 2, 0.5, -24.2, 1, -31.05); // Buffet
label("house.photo", -19.67, 1.75, -27.3, WEST, { width:1.05, height:0.85, background:"#c9bda0", border:"#3a2a1c", emissive:true, glow:0.95, lines:[{ text:"\u00a0", size:0.66 }, { text:"Été 2010", size:0.09, color:"#3a2a1c", align:"center" }],
    decorate:(ctx, w, h) => { // Photo passée : la mère de la lettre et son fils (le même visage que sur l'avis de la halte)
        drawFace(ctx, "mother", w * 0.09, h * 0.08, w * 0.41, h * 0.7, "faded");
        drawFace(ctx, "child", w * 0.5, h * 0.08, w * 0.41, h * 0.7, "faded");
    } });

/* ÉCOLE (x -52 → -43.5, z -13 → -3), porte sur la place à l'est */
shell({ x0:-52, x1:-43.5, z0:-13, z1:-3, h:3.4, wall:"ochre", rise:2.4, alongZ:true, cover:VM.slate, openings:[
    { side:"east", at:-10.8, width:DOOR_W, top:2.45 }, { side:"east", at:-7.4, width:1.6, bottom:1, top:2.7 }, { side:"east", at:-4.7, width:1.6, bottom:1, top:2.7 }] });
leaf(-44.1, -11.85, 0.2);
for (const x of [-49.2, -47.2, -45.2]) for (const z of [-9.6, -7.4, -5.2]) { // Pupitres en rangs, sauf un
    const skew = x === -47.2 && z === -7.4 ? 0.5 : (rand() - 0.5) * 0.12;
    kit.at(x, 0.04, z, WEST + skew, () => {
        kit.box(VM.oak, 1.1, 0.05, 0.5, 0, 0.72, 0, 0.12); kit.box(VM.oak, 1.1, 0.04, 0.28, 0, 0.42, 0.55);
        for (const s of [-0.5, 0.5]) { kit.box(VM.iron, 0.04, 0.72, 0.4, s, 0.36, 0); kit.box(VM.iron, 0.04, 0.42, 0.24, s, 0.21, 0.55); }
    });
    kit.solid(1, 0.8, 1.1, x + 0.3, 0.4, z);
}
label("school.board", -51.8, 1.85, -8, EAST, { width:4.4, height:1.5, background:"#17302a", border:"#5b4630", emissive:true, glow:0.5, lines:[
    { text:"Vendredi 8 novembre 2024", size:0.16, color:"#dfe8df", align:"center", font:`"Segoe Print", cursive` },
    { text:"Ce soir, on prend le train !", size:0.17, color:"#f2e2a4", align:"center", font:`"Segoe Print", cursive` },
    { text:"Retour dimanche.", size:0.13, color:"#dfe8df", align:"center", font:`"Segoe Print", cursive` }] });
label("school.sign", -42.95, 3.16, -10.8, EAST, { width:2.6, height:0.45, background:"#b9a986", emissive:true, glow:0.35, lines:[{ text:"ÉCOLE", size:0.68, weight:700, color:"#4a3b28", align:"center", font:"Georgia, serif" }] });
for (let i = 0; i < 12; i++) kit.box(VM.paint, 0.21, 0.006, 0.3, -50.5 + rand() * 6, 0.07 + i * 0.0004, -12 + rand() * 8, 0, rand() * 6);

/* CHAPELLE (x -38.5 → -29.5, z 20 → 28.5) et son clocher */
shell({ x0:-38.5, x1:-29.5, z0:18, z1:28, h:4.4, wall:"pale", rise:4.2, alongZ:true, cover:VM.slate, openings:[
    { side:"south", at:-34, width:2, top:2.9 }, { side:"west", at:23, width:1, bottom:1.4, top:3.4 }, { side:"east", at:23, width:1, bottom:1.4, top:3.4 }] });
kit.box(VM.rubble, 4.2, 6.5, 4.2, -27.2, 3.25, 26); kit.box(VM.pale, 3.8, 5, 3.8, -27.2, 8.6, 26); kit.solid(4.3, 8, 4.3, -27.2, 4, 26);
kit.box(VM.ashlar, 4.5, 0.35, 4.5, -27.2, 6.4, 26); kit.box(VM.ashlar, 4.2, 0.3, 4.2, -27.2, 11.1, 26);
for (const [yaw, dx, dz] of [[0, 0, -1.91], [WEST, -1.91, 0], [EAST, 1.91, 0], [NORTH, 0, 1.91]]) kit.at(-27.2 + dx, 7.6, 26 + dz, yaw, () => { kit.archPanel(VM.dark, 1.3, 2.4, 0, 0, -0.02, 0.6); kit.archFrame(VM.ashlar, 1.3, 2.4, 0, 0, -0.06, 0.6, 0.2, 0.16); });
kit.cylinder(VM.slate, 0.05, 5.7, 5.6, -27.2, 14, 26, 4, 0, 0, Math.PI / 4); // Flèche à quatre pans
kit.box(VM.iron, 0.08, 1.4, 0.08, -27.2, 17.3, 26); kit.box(VM.iron, 0.7, 0.08, 0.08, -27.2, 17.5, 26);
for (const s of [-1, 1]) for (let r = 0; r < 4; r++) { // Bancs
    const x = -34 + s * 2.4, z = 20.4 + r * 1.3;
    kit.box(VM.oak, 2.8, 0.06, 0.4, x, 0.48, z); kit.box(VM.oak, 2.8, 0.5, 0.05, x, 0.78, z - 0.2, -0.1);
    for (const e of [-1.35, 1.35]) kit.box(VM.beam, 0.06, 0.95, 0.45, x + e, 0.48, z);
    kit.solid(2.9, 0.9, 0.45, x, 0.45, z);
}
kit.box(VM.ashlar, 2.4, 1, 0.9, -34, 0.55, 26.8); kit.box(VM.ashlar, 2.7, 0.1, 1.1, -34, 1.08, 26.8); kit.solid(2.7, 1.2, 1.1, -34, 0.6, 26.8);
label("chapel.names", -34, 2.5, 27.82, 0, { width:3.4, height:1.7, background:"#a9a59a", border:"#5d584c", emissive:true, glow:0.55, lines:[
    { text:"8 NOVEMBRE 2024", size:0.15, weight:700, color:"#2a261f", align:"center", font:"Georgia, serif" },
    { text:"Aux voyageurs du 8847", size:0.12, color:"#2a261f", align:"center", font:"Georgia, serif" },
    { text:"Jeanne M.  ·  Paul R.  ·  Inès D.", size:0.09, color:"#2a261f", align:"center", font:"Georgia, serif" },
    { text:"Marc L.  ·  Louise B.  ·  Théo V.", size:0.09, color:"#2a261f", align:"center", font:"Georgia, serif" },
    { text:"Valmont ne prendra plus ce train.", size:0.1, color:"#5a1f1c", align:"center", font:"Georgia, serif" }] });
const candles = createMemorialSet("village.memorial", "village");
for (let i = 0; i < 22; i++) candles.candle(new Vector3(-35.1 + rand() * 2.2, 1.13, 26.45 + rand() * 0.6), i % 3 !== 1, 0.8 + rand() * 0.6);
for (let i = 0; i < 6; i++) candles.bouquet(new Vector3(-35.4 + i * 0.55, 0.06, 25.95 + rand() * 0.2), rand() * 6);

/* ===================== LA PLACE ===================== */
// Fontaine de pierre à deux vasques, eau noire
kit.cylinder(VM.ashlar, 4.2, 4.4, 0.6, -32.5, 0.32, -14, 8); kit.cylinder(VM.dark, 3.7, 3.7, 0.04, -32.5, 0.63, -14, 8);
kit.cylinder(VM.ashlar, 0.5, 0.75, 1.5, -32.5, 1.2, -14, 8); kit.cylinder(VM.ashlar, 1.7, 0.5, 0.35, -32.5, 2, -14, 12); kit.cylinder(VM.ashlar, 0.25, 0.4, 0.8, -32.5, 2.5, -14, 8);
kit.solid(3.9, 2.4, 3.9, -32.5, 1.2, -14); kit.solid(3.9, 2.4, 3.9, -32.5, 1.2, -14, Math.PI / 4);
// Panneaux indicateurs à l'entrée du village
kit.cylinder(VM.iron, 0.09, 0.09, 3.1, -25.2, 1.55, -19.4);
([["CHAPELLE", 2.75, -0.35], ["ÉCOLE", 2.4, 0.1], ["MAIRIE - fermée", 2.05, 0.3]] as const).forEach(([text, y, yaw], i) => label(`way.${i}`, -25.25, y, -19.47, yaw - 0.9, {
    width:1.7, height:0.3, background:"#e9e6da", border:"#22282b", emissive:true, glow:0.5, doubleSided:true, lines:[{ text, size:0.6, weight:700, color:"#22282b", align:"center" }] }));
label("name", -10.4, 1.5, -20.2, WEST, { width:2.1, height:0.62, background:"#e9e6da", border:"#b3261e", emissive:true, glow:0.6, doubleSided:true, lines:[{ text:"VALMONT", size:0.6, weight:700, color:"#17181a", align:"center" }] });
for (const s of [-0.8, 0.8]) kit.box(VM.iron, 0.07, 1.7, 0.07, -10.35, 0.85, -20.2 + s);

/* VOITURES ABANDONNÉES : carrosserie en loft (anneaux de super-ellipses le long de la voiture) */
function car(x:number, z:number, yaw:number, flat = 0):void {
    kit.at(x, 0.02, z, yaw, () => {
        const ring = (d:number, y:number, a:number, b:number, power = 5) => ({ at:[0, y, d] as [number, number, number], a, b, power });
        kit.loft(VM.paint, [ring(-2.02, 0.52, 0.68, 0.16, 3), ring(-1.9, 0.56, 0.8, 0.27), ring(-1.1, 0.62, 0.84, 0.33), ring(0.9, 0.63, 0.85, 0.34), ring(1.75, 0.58, 0.81, 0.28), ring(1.98, 0.52, 0.7, 0.17, 3)], "xy", 24);
        kit.loft(VM.dark, [ring(-1.75, 0.95, 0.66, 0.05), ring(-1.2, 1.13, 0.69, 0.27), ring(-0.3, 1.17, 0.7, 0.31), ring(0.35, 1.14, 0.69, 0.28), ring(1.15, 0.92, 0.66, 0.05)], "xy", 24);
        kit.box(VM.paint, 1.26, 0.05, 1.5, 0, 1.47, -0.45);
        for (const s of [-1, 1]) for (const d of [-1.55, -0.35, 0.62]) kit.box(VM.paint, 0.05, 0.6, 0.07, s * 0.67, 1.18, d, d > 0.5 ? -0.75 : d < -1 ? 0.55 : 0);
        for (const s of [-1, 1]) for (const d of [-1.25, 1.22]) {
            kit.cylinder(VM.rubber, 0.62, 0.62, 0.2, s * 0.76, 0.3, d, 18, 0, WEST);
            kit.cylinder(VM.rust, 0.34, 0.34, 0.21, s * 0.77, 0.3, d, 12, 0, WEST);
        }
        for (const s of [-0.56, 0.56]) { kit.cylinder(VM.slabs, 0.24, 0.24, 0.05, s, 0.62, 1.93, 12, WEST); kit.box(VM.cloth, 0.24, 0.14, 0.04, s, 0.65, -1.98); }
        kit.box(VM.iron, 1.5, 0.1, 0.08, 0, 0.36, 2); kit.box(VM.iron, 1.5, 0.1, 0.08, 0, 0.36, -2.02);
        kit.solid(1.75, 1.6, 4.1, 0, 0.8, 0);
    }, 0, flat);
}
car(-11.6, -11.9, 0.05); car(-28.5, -3.4, 1.35, 0.03); car(-41, -24.6, -1.25);

/* MURETS de pierre sèche et haie au fond : le village est fermé par la montagne, sans mur invisible */
const wall = (x0:number, z0:number, x1:number, z1:number) => {
    const length = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
    kit.at((x0 + x1) / 2, 0, (z0 + z1) / 2, yaw, () => {
        kit.box(VM.rubble, 0.5, 1.3, length, 0, 0.55, 0);
        for (let d = -length / 2 + 0.4; d < length / 2; d += 0.8) kit.box(VM.rubble, 0.62, 0.22, 0.74, 0, 1.28 + rand() * 0.05, d, 0, rand() * 0.2);
        kit.solid(0.6, 5, length, 0, 2.5, 0);
    });
};
wall(-56, -43.5, -8.9, -43.5); wall(-56, -43.5, -56, 29.8); wall(-56, 29.8, -8.9, 29.8);
planeTrees("village.plane", "village", [[-27, 0, -9.5, 1.15, 0.3], [-38.5, 0, -8.5, 1.25, 2.1], [-38, 0, -19.5, 1.2, 4], [-37.8, 0, 6, 1.1, 1.2], [-29.8, 0, 14.6, 1, 3.3]]);
for (const [x, z] of [[-27, -9.5], [-38.5, -8.5], [-38, -19.5], [-37.8, 6], [-29.8, 14.6]]) kit.solid(0.7, 3, 0.7, x, 1.5, z);

/* RÉVERBÈRES : quelques-uns tiennent encore */
for (const [x, z, on] of [[-24.6, -12.6, 1], [-40.6, -14.6, 1], [-30.6, 4.2, 1], [-11, -20.6, 0], [-36.2, -27, 0], [-37.4, 16.6, 1]]) {
    kit.cylinder(VM.iron, 0.09, 0.2, 4, x, 2, z, 10); kit.cylinder(VM.iron, 0.34, 0.4, 0.3, x, 0.15, z, 10);
    kit.cylinder(on ? VM.lit : VM.dark, 0.4, 0.24, 0.5, x, 4.25, z, 6); kit.cylinder(VM.iron, 0.05, 0.54, 0.25, x, 4.62, z, 6);
    kit.solid(0.3, 4, 0.3, x, 2, z);
}
kit.bake();
weeds("village.weeds", "village", [...patch(210, -55, -9.4, -43, 29.4), ...patch(90, -55, -9.4, -43, 29.4, 0, 0.7, 1.4)].filter(([x, , z]) => // Ni dans les maisons ni au milieu des rues
    !list.some(h => Math.abs(x - h.x) < 5 && Math.abs(z - h.z) < 5) && !(x > -24.3 && x < -13.7 && z > -9.8 && z < -1.2) && !(x > -28.3 && x < -19.2 && z > -31.8 && z < -23.2)
    && !(x < -43.2 && z > -13.3 && z < -2.7) && !(x > -38.8 && x < -25 && z > 17.7) && !(x > -45 && x < -21 && z > -25 && z < -1 && rand() < 0.85) && !(x > -23 && z > -19.4 && z < -12.6)));

/* ===================== LUMIÈRES (5, limitées à la zone du village : 8 au total par matière) ===================== */
const lamps = ([[-32, 4.6, -12, 1.5, 24], [-19, 2.7, -6, 1, 9.5], [-23.5, 2.5, -27.5, 0.95, 9], [-47.5, 2.8, -7.5, 0.95, 10], [-34, 3, 24, 1.15, 13]] as const).map(([x, y, z, intensity, range], i) => {
    const light = new PointLight(`village.light.${i}`, new Vector3(x, y, z), scene);
    light.diffuse  = i === 0 ? new Color3(1, 0.7, 0.36) : new Color3(1, 0.78, 0.5);
    light.specular = Color3.Black();
    light.range    = range;
    restrictLightToZones(light, ["village"]);
    return { light, intensity };
});
let clock = 0;
hooksRenderLoop.set("village.lamps", (dt:number) => {
    clock += dt;
    lamps.forEach(({ light, intensity }, i) => { light.intensity = intensity * mood.power * (0.93 + 0.07 * Math.sin(clock * (2.1 + i) + i)); });
});

/* POINTS D'INTÉRÊT (interactions.ts) */
export const VILLAGE_SPOTS = {
    newspaper: new Vector3(-17.6, 1.17, -5.62),  // Présentoir du café
    letter   : new Vector3(-22.4, 0.81, -27.1),  // Table de la cuisine
    drawing  : new Vector3(-47.2, 0.83, -7.4),   // Pupitre de travers
};
