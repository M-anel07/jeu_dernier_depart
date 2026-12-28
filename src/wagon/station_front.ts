// src/wagon/station_front.ts
import { Vector3 } from "@babylonjs/core";
import { Kit } from "./build_kit.ts";
import { STATION } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { seededRandom } from "./materials.ts";
import { mood } from "./night.ts";
import { planeTrees } from "./nature.ts";
import { sprayTag } from "./spray.ts";
import { NOTCH } from "./station.ts";
import { patch, weeds } from "./terrain.ts";
import { VM } from "./village_materials.ts";

/*
    LA PETITE GARE DE VALMONT, d'après des photos de gares rurales : façade crème à portes cintrées,
    encadrements et soubassement de pierre, volets, toit d'ardoise, voie mangée par l'herbe, passage à
    niveau en dalles boulonnées, palissade verte taguée, signal à échelle, armoires grises, platanes
    étêtés et une lampe tombée sur la voie qui grésille en magenta.
*/

const H = STATION.PLATFORM.HEIGHT, B = STATION.PLATFORM.BACK_X;
const WEST = Math.PI / 2;  // Façade regardant vers −X (vers la voie) : x local → −z monde
const rand = seededRandom(6120);

/* ===================== FAÇADE DU QUAI ===================== */
const front = new Kit("front", "quai");
// Soubassement de pierre, interrompu par les deux passages (z -20 → -17 et 12 → 15)
for (const [z0, z1] of [[-40, -20], [-17, 12], [15, 30]]) {
    front.box(VM.stone, 0.09, 0.95, z1 - z0, B - 0.03, H + 0.47, (z0 + z1) / 2);
    front.box(VM.ashlar, 0.15, 0.1, z1 - z0, B - 0.04, H + 0.99, (z0 + z1) / 2);
}
const onQuay = (z:number, draw:() => void) => front.at(B, H, z, WEST, draw);
for (const z of [-31, -2, 24.6]) onQuay(z, () => front.door(0, 0, 0, 1.55, 2.7));
for (const z of [-34.6, -5.8, 19.6, 28.2]) onQuay(z, () =>
    front.window(0, 1.1, 0, 1.15, 1.55, { arched:true, shutters:z < 0 ? VM.shutterBlue : undefined, open:[1.5, z < -20 ? 1.2 : 1.5], boarded:z > 0 }));
// Portes ouvertes vers la salle d'attente et les objets trouvés : l'arc de pierre seulement
for (const z of [-18.5, 13.5]) onQuay(z, () => front.archFrame(VM.ashlar, 2.9, 2.75, 0, 0, -0.06, 0.12, 0.3, 0.24));

/* ÉTAGE et toits au-dessus de la marquise : le vrai bâtiment des voyageurs, puis la remise aux colis */
function upstairs(z0:number, z1:number, depth:number, height:number, rise:number, windows:number):void {
    const y = 5.12, w = z1 - z0;
    front.at(B + depth / 2, y, (z0 + z1) / 2, WEST, () => {
        front.box(VM.cream, w, height, depth, 0, height / 2, 0);
        front.roof(w, depth, height, rise, VM.cream, VM.slate);
        front.box(VM.ashlar, w + 0.2, 0.16, depth + 0.2, 0, 0.1, 0);              // Bandeau d'étage
        for (const s of [-1, 1]) for (let k = 0; k < height / 0.4 - 0.5; k++)     // Chaîne d'angle en pierres alternées
            front.box(VM.ashlar, k % 2 ? 0.42 : 0.62, 0.36, 0.08, s * (w / 2 - (k % 2 ? 0.21 : 0.31)), 0.3 + k * 0.4, -depth / 2 - 0.02);
        for (let i = 0; i < windows; i++) front.window(-w / 2 + w * (i + 0.5) / windows, 1, -depth / 2, 1.05, 1.7, {
            shutters:VM.shutterBlue, lit:i === 1 && windows > 4,                  // Une seule fenêtre éclairée
            open:i === 1 ? [1.5, 1.5] : i === 4 ? [1.55, -9] : rand() < 0.4 ? [0.02, 0.02] : [1.5, 0.35],
        });
        for (const x of [-w * 0.3, w * 0.28]) { // Cheminées
            front.box(VM.stone, 0.9, 1.9, 0.7, x, height + rise * 0.8, depth * 0.12);
            front.box(VM.ashlar, 1.05, 0.12, 0.85, x, height + rise * 0.8 + 0.98, depth * 0.12);
        }
    });
}
upstairs(-30, -3, 9.4, 3.9, 3.3, 7);
upstairs(4, 24, 7.5, 1.4, 2.2, 0);

// Lierre : grandes cartes de feuillage, plusieurs épaisseurs décalées
const ivy = (kit:Kit, x:number, y:number, z:number, yaw:number, w:number, h:number) => {
    for (let k = 0; k < 2; k++) kit.card(VM.ivy, w * (1 - k * 0.25), h * (1 - k * 0.2), x - Math.sin(yaw) * k * 0.14, y - k * 0.3, z - Math.cos(yaw) * k * 0.14, yaw, 0, (rand() - 0.5) * 0.12);
};
for (const [z, w, h] of [[-37.8, 4, 4], [-14.6, 2.4, 3.4], [7, 3, 3.6]]) ivy(front, B - 0.1, H + h / 2, z, WEST, w, h);
ivy(front, 6.5, H + 0.7, -39.9, 0, 6, 2.2);

/* ===================== VOIE ===================== */
// Passage à niveau : dalles de béton boulonnées, de l'escalier du quai jusqu'au village
const CZ = (NOTCH.Z0 + NOTCH.Z1) / 2, CW = NOTCH.Z1 - NOTCH.Z0 + 0.6;
for (const [x0, x1] of [[-9.4, -5.75], [-5.3, -4.3], [-3.85, -0.95], [-0.5, 0.5], [0.95, 2.2]])
    front.box(VM.slabs, x1 - x0, 0.12, CW, (x0 + x1) / 2, 0.05, CZ);
front.solid(11.6, 0.12, CW, -3.6, 0.05, CZ);
// Plan incliné aux deux longs côtés : on y monte sans buter
for (const s of [-1, 1]) front.solid(11.6, 0.1, 1, -3.6, 0.0, CZ + s * (CW / 2 + 0.4), 0, s * 0.11);
for (const s of [-1, 1]) front.box(VM.chevron, 11.6, 0.02, 0.28, -3.6, 0.115, CZ + s * (CW / 2 - 0.14));

// Palissade verte en tôle, le long de la voie ouest ; elle s'ouvre au passage à niveau
const FX = -8.9;
const fence = (z0:number, z1:number) => {
    front.box(VM.corrugated, 0.06, 2.3, z1 - z0, FX, 1.15, (z0 + z1) / 2);
    front.box(VM.iron, 0.12, 0.08, z1 - z0, FX, 2.32, (z0 + z1) / 2);
    for (let z = z0; z <= z1 + 0.1; z += 3) front.box(VM.iron, 0.12, 2.5, 0.12, FX + 0.08, 1.25, Math.min(z, z1));
    front.solid(0.3, 5, z1 - z0, FX, 2.5, (z0 + z1) / 2);
};
fence(-44, -19); fence(-13, 1.5); fence(4.2, 30);
front.solid(0.3, 5, 2.8, FX, 2.5, 2.85); // Panneau tombé : on voit au travers, on ne passe pas
front.box(VM.corrugated, 0.06, 2.3, 2.7, FX + 1.2, 0.12, 2.85, 0, 0.12, 1.45);
([["PERSONNE N'EST ARRIVÉ", -27.5, 8.5, "#e8eef2"], ["VOITURE 6", -7.2, 5.5, "#e8eef2"], ["8847", 9.5, 4.2, "#e8eef2"], ["23:47", 17, 4, "#f0b0d8"], ["ILS SAVAIENT", 22.6, 5.6, "#e8eef2"]] as const).forEach(([text, z, width, color], i) => sprayTag(`front.tag.${i}`, "quai", text, width, 1.7, color, new Vector3(FX + 0.06, 1.2, z), -WEST, { tilt:0.02 - i * 0.012 }));

// Armoires de voie grises, signal sur mât de béton avec échelle, traverses et rails déposés
for (const [x, z, h] of [[-7.9, -34, 1.5], [-7.9, -32.7, 1.2], [-7.9, 12, 1.6]]) {
    front.box(VM.paint, 0.55, h, 1.05, x, h / 2 + 0.1, z);
    front.box(VM.iron, 0.02, h - 0.15, 0.03, x + 0.285, h / 2 + 0.1, z);
    front.box(VM.slabs, 0.75, 0.15, 1.25, x, 0.07, z);
}
front.at(1.95, 0, -30, 0, () => {
    front.cylinder(VM.slabs, 0.26, 0.4, 6.2, 0, 3.1, 0, 8);
    front.box(VM.iron, 0.62, 1.7, 0.16, 0, 5.4, -0.24);
    for (const [y, material] of [[5.9, VM.dark], [5.4, VM.dark], [4.9, VM.lit]] as const) front.cylinder(material, 0.24, 0.24, 0.12, 0, y, -0.34, 14, Math.PI / 2);
    for (const s of [-0.2, 0.2]) front.box(VM.iron, 0.04, 5, 0.04, s, 2.6, 0.3);
    for (let y = 0.4; y < 5; y += 0.34) front.box(VM.iron, 0.4, 0.03, 0.03, 0, y, 0.3);
});
for (let i = 0; i < 9; i++) front.box(VM.planks, 2.4, 0.16, 0.24, -7.6 + rand() * 0.4, 0.1 + Math.floor(i / 4) * 0.17, 5 + (i % 4) * 0.34, 0, 0.1 * (rand() - 0.5));
// LAMPADAIRE TOMBÉ en travers de la voie voisine : son tube grésille encore, magenta
front.tube(VM.paint, [[-7.6, 0.25, -26.6], [-5, 0.32, -25.7], [-2.4, 0.35, -24.9]], 0.06);
front.box(VM.paint, 1.1, 0.14, 0.34, -1.9, 0.34, -24.7, 0, -0.33, 0.1);
front.box(VM.magenta, 0.95, 0.05, 0.22, -1.9, 0.44, -24.7, 0, -0.33, 0.1);
front.bake();
const MAGENTA = VM.magenta.emissiveColor.clone();
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let flicker = 0;
hooksRenderLoop.set("front.lamps", (dt:number) => {
    flicker += dt;
    // Somme de sinus incommensurables : le tube hésite sans jamais se répéter
    const k = calm ? 1 : Math.sin(flicker * 7.1) + Math.sin(flicker * 17.3) + Math.sin(flicker * 2.3) > 1.35 ? 0.25 : 1;
    MAGENTA.scaleToRef(k * mood.power, VM.magenta.emissiveColor);
    VM.lit.emissiveColor.set(1.05 * mood.power, 0.62 * mood.power, 0.24 * mood.power);
});

/* ===================== VÉGÉTATION ===================== */
const clear = (spots:[number, number, number, number][]) => spots.filter(([, , z]) => Math.abs(z - CZ) > CW / 2 + 0.2);
weeds("front.weeds.track", "quai", clear([...patch(300, -8.6, 2.1, -60, 29.5, 0, 0.4, 1), ...patch(170, -7, -5.9, -60, 29.5, 0, 0.6, 1.3), ...patch(110, 1.1, 2.1, -40, 46, 0, 0.6, 1.25)]));
weeds("front.weeds.dry", "quai", clear(patch(190, -8.5, 2, -60, 29.5, 0, 0.4, 0.95)), true);
weeds("front.weeds.quay", "quai", [...patch(46, 9.9, 10.35, -39, 11.5, H, 0.3, 0.7), ...patch(30, 3.1, 9.8, -39.8, -39, H, 0.5, 1)]);
weeds("front.weeds.yard", "exterieur", [...patch(420, -31, 28, 82, 136, 0, 0.5, 1.3), ...patch(120, -31, 28, 82, 136, 0, 0.4, 1.1)]);
planeTrees("front.plane", "quai", [[8.9, H, -11.6, 0.95, 0.4], [-7.9, 0, -39, 1.25, 2], [-7.9, 0, 27.4, 1.15, 4], [6.6, 0, -47, 1.3, 1], [2.5, 0, -53, 1.2, 3]]);
