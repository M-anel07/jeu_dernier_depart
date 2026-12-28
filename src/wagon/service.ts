// src/wagon/service.ts
import { Color3, PointLight, TransformNode, Vector3 } from "@babylonjs/core";
import { sun } from "./atmosphere.ts";
import { scene } from "./base.ts";
import { Kit } from "./build_kit.ts";
import { HALT, STATION } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { createMaterial, makeTexture, MATERIALS, seededRandom, speckle } from "./materials.ts";
import { beam, halo } from "./memory_stage.ts";
import { mood } from "./night.ts";
import { TUNNEL_START_DISTANCE } from "./night_decor.ts";
import { RAME } from "./rame.ts";
import { createSign } from "./signage.ts";
import { findTrackT, lateralOf, trackPoint, trackTangent, TRACK_LENGTH } from "./track.ts";
import { TILE_OF, VM } from "./village_materials.ts";
import { wagonRoot } from "./wagon.ts";
import { wavering } from "./wavering.ts";
import { addToZones, meshesOnlyIn, restrictLightToZones } from "./zones.ts";

/*
    LE DÉPÔT ET LE TUNNEL, une fois la gare quittée.

    Dépôt : un vieil atelier de montagne en brique. Pilastres et fermes d'acier, verrières hautes où passe
    la lune, pont roulant et son crochet, suspensions, établis, bogie sur chandelles, essieux alignés.
    Tunnel : une voûte de pierre noircie, des anneaux de renfort, des niches de refuge, des câbles qui
    suivent la paroi, des veilleuses. Les fenêtres du train éclairent la pierre au passage.

    Presque tout est fusionné matière par matière (Kit) : une vingtaine d'appels de dessin en plus.
    Lumières : deux suspensions limitées à la zone « atelier », une lueur portée par le train dans la
    zone « tunnel ». La lune, elle, n'entre plus dans ces deux lieux fermés.
*/

const { DEPOT, TUNNEL } = STATION, H = STATION.PLATFORM.HEIGHT, rand = seededRandom(8847);
const QUAY = HALT.PLATFORM, S = DEPOT.Z_MIN, N = DEPOT.Z_MAX;
const around = (spread:number) => (rand() - 0.5) * 2 * spread;

/* ========================================================================== */
/* DÉPÔT                                                                       */
/* ========================================================================== */
// Verrière d'atelier : petits carreaux sales, certains cassés ; elle luit de la clarté de la lune
const glazing = createMaterial("service.glazing", { color:Color3.Black(), specular:0.5, roughness:70 });
glazing.emissiveTexture = makeTexture("service.glazing.tex", 512, 64, (ctx, size, r) => {
    const n = 6, c = size / n;
    ctx.fillStyle = "#07080a"; ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const broken = r() < 0.16, k = 0.45 + r() * 0.5, px = x * c + 5, py = y * c + 5, w = c - 10;
        if( broken ) { // Éclat resté dans le mastic
            ctx.fillStyle = `rgba(92,112,158,${k})`; ctx.beginPath(); ctx.moveTo(px, py + w); ctx.lineTo(px + w * (0.3 + r() * 0.5), py + w); ctx.lineTo(px, py + w * r()); ctx.fill();
            continue;
        }
        const g = ctx.createLinearGradient(px, py, px + w * 0.4, py + w);
        g.addColorStop(0, `rgb(${118 * k}, ${142 * k}, ${196 * k})`); g.addColorStop(1, `rgb(${58 * k}, ${72 * k}, ${108 * k})`);
        ctx.fillStyle = g; ctx.fillRect(px, py, w, w);
        ctx.fillStyle = `rgba(8,9,12,${0.25 + r() * 0.4})`; ctx.fillRect(px, py + w * (0.7 + r() * 0.2), w, w * 0.3); // Crasse au bas du carreau
    }
    speckle(ctx, size, r, 5000, 2, "#9fb4dc", "#000000", 0.2);
});
glazing.emissiveTexture.level = 0.75;
TILE_OF.set(glazing, 2.4);

const depot = new Kit("service.depot", "depot"), lampRoot = new TransformNode("service.lamps", scene);
// Pilastres et fermes sont dans le même plan ; leurs abscisses évitent les panneaux du mur (depot_wall.ts)
const FRAMES = [30, 38.4, 44.7, 52.95, 59.9, 67.1];
for (const x of FRAMES) {
    for (const [z, s] of [[S, 1], [N, -1]]) {
        depot.box(VM.brick, 0.66, 8.2, 0.34, x, 4.1, z + s * 0.17);
        depot.box(VM.ashlar, 0.84, 0.26, 0.46, x, 8.2, z + s * 0.23);
        depot.box(VM.ashlar, 0.8, 0.5, 0.44, x, 0.25, z + s * 0.22);
    }
    // Ferme : membrures, montants et diagonales alternées
    for (const y of [8.42, 9.82]) for (const e of [-0.07, 0.07]) depot.box(VM.mast, 0.05, 0.16, N - S, x + e, y, (S + N) / 2);
    for (let z = S + 0.3, i = 0; z < N - 1; z += 2.92, i++) {
        depot.box(VM.mast, 0.09, 1.3, 0.09, x, 9.12, z);
        depot.box(VM.iron, 0.05, Math.hypot(1.36, 2.92), 0.08, x, 9.12, z + 1.46, (i % 2 ? 1 : -1) * Math.atan2(2.92, 1.36));
    }
}
for (let z = S + 1.6; z < N; z += 2.7) depot.box(VM.beam, 40, 0.16, 0.1, 48, 9.94, z); // Pannes de bois sous le toit
// Verrières hautes, entre les pilastres
for (let i = 0; i < FRAMES.length - 1; i++) {
    const x = (FRAMES[i] + FRAMES[i + 1]) / 2, w = FRAMES[i + 1] - FRAMES[i] - 1.9;
    for (const [z, yaw] of [[S, Math.PI], [N, 0]]) depot.at(x, 5.5, z, yaw, () => {
        depot.archPanel(glazing, w, 2.5, 0, 0, -0.02, w * 0.13);
        depot.archFrame(VM.ashlar, w, 2.5, 0, 0, -0.06, w * 0.13, 0.24, 0.2);
        depot.box(VM.ashlar, w + 0.7, 0.14, 0.34, 0, -0.06, -0.12);
        for (let k = 1; k < 4; k++) depot.box(VM.iron, 0.06, 2.3, 0.07, -w / 2 + w * k / 4, 1.15, -0.05); // Meneaux
        depot.box(VM.iron, w, 0.06, 0.07, 0, 1.25, -0.05);
    });
}
// Portails : jambages zébrés, linteau d'acier, grands vantaux de bois ouverts contre le mur
for (const [x, s] of [[DEPOT.X_MIN, 1], [DEPOT.X_MAX, -1]]) {
    const z = trackPoint(findTrackT(p => p.x >= x)).z, half = DEPOT.OPENING_W / 2;
    for (const e of [-1, 1]) {
        depot.box(VM.chevron, 0.14, 3, 0.36, x + s * 0.07, 1.5, z + e * (half + 0.18));
        depot.box(VM.ashlar, 0.2, DEPOT.OPENING_H - 3, 0.4, x + s * 0.1, (DEPOT.OPENING_H + 3) / 2, z + e * (half + 0.2));
        // Vantail coulissant : planches, cadre, écharpe
        const c = z + e * (half + 2.25), w = 3.6;
        if( c - w / 2 < S + 0.4 || c + w / 2 > N - 0.4 ) continue;
        depot.box(VM.larch, 0.08, 5.7, w, x + s * 0.24, 2.95, c);
        for (const y of [0.3, 2.95, 5.6]) depot.box(VM.beam, 0.06, 0.22, w, x + s * 0.31, y, c);
        for (const [y, t] of [[1.62, 1], [4.28, -1]]) depot.box(VM.beam, 0.05, Math.hypot(2.4, w) - 0.2, 0.2, x + s * 0.31, y, c, t * Math.atan2(w, 2.4));
    }
    depot.box(VM.mast, 0.3, 0.5, DEPOT.OPENING_W + 1.4, x + s * 0.12, DEPOT.OPENING_H + 0.25, z);
    depot.tube(VM.iron, [[x + s * 0.3, DEPOT.OPENING_H - 0.05, Math.max(S + 0.4, z - half - 4)], [x + s * 0.3, DEPOT.OPENING_H - 0.05, Math.min(N - 0.4, z + half + 4)]], 0.045, 8); // Rail des vantaux
}
// Pont roulant : chemins de roulement sur les pilastres, poutres jumelles, chariot, câble et crochet
for (const z of [S + 0.62, N - 0.62]) { depot.box(VM.mast, 39.4, 0.3, 0.16, 48, 7.35, z); depot.box(VM.rail, 39.4, 0.08, 0.08, 48, 7.54, z); }
for (const x of FRAMES) for (const [z, s] of [[S, 1], [N, -1]]) depot.box(VM.mast, 0.3, 0.3, 0.6, x, 7.05, z + s * 0.5);
const CRANE = 57.2;
for (const e of [-0.55, 0.55]) { depot.box(VM.shutterRed, 0.26, 0.56, N - S - 1.2, CRANE + e, 7.86, (S + N) / 2); }
for (const z of [S + 0.62, N - 0.62]) depot.box(VM.iron, 1.9, 0.3, 0.3, CRANE, 7.66, z);
depot.box(VM.iron, 1.3, 0.4, 0.9, CRANE, 8.2, 123.4); depot.cylinder(VM.rust, 0.4, 0.4, 0.8, CRANE, 8.5, 123.4, 20, Math.PI / 2);
for (const e of [-0.1, 0.1]) depot.tube(VM.iron, [[CRANE + e, 8, 123.4], [CRANE + e, 4.5, 123.4]], 0.014, 6);
depot.box(VM.chevron, 0.34, 0.5, 0.2, CRANE, 4.3, 123.4);
depot.tube(VM.iron, [[CRANE, 4.05, 123.4], [CRANE, 3.86, 123.4], [CRANE + 0.13, 3.7, 123.4], [CRANE + 0.06, 3.52, 123.4], [CRANE - 0.1, 3.56, 123.4], [CRANE - 0.12, 3.66, 123.4]], k => 0.045 - k * 0.018, 12);
// Tuyauterie et chemin de câbles le long du mur sud
for (const [y, radius, m] of [[5.02, 0.07, VM.shutterRed], [4.84, 0.045, VM.mast]] as const) depot.tube(m, [[28.3, y, S + 0.44], [67.7, y, S + 0.44]], radius, 12);
for (let x = 31; x < 67; x += 6) depot.cylinder(VM.iron, 0.2, 0.2, 0.07, x, 5.02, S + 0.44, 18, 0, Math.PI / 2);

/* OUTILLAGE */
function bench(x:number, z:number, yaw:number, y:number, w:number):void { // Établi : plateau, tiroirs, étau, outils
    depot.at(x, y, z, yaw, () => {
        depot.box(VM.oak, w, 0.08, 0.8, 0, 0.88, 0);
        for (const s of [-1, 1]) for (const d of [-0.32, 0.32]) depot.box(VM.beam, 0.1, 0.84, 0.1, s * (w / 2 - 0.12), 0.42, d);
        depot.box(VM.planks, w - 0.2, 0.05, 0.7, 0, 0.24, 0);
        depot.box(VM.iron, 0.6, 0.34, 0.6, -w / 2 + 0.6, 0.66, 0);
        depot.loft(VM.shutterGreen, [{ at:[w / 2 - 0.4, 0.92, -0.2], a:0.1, b:0.12, power:4 }, { at:[w / 2 - 0.4, 1.06, -0.2], a:0.07, b:0.14, power:4 }, { at:[w / 2 - 0.4, 1.12, -0.2], a:0.07, b:0.16, power:4 }], "xz", 20); // Étau
        depot.cylinder(VM.mast, 0.02, 0.02, 0.3, w / 2 - 0.4, 1.02, -0.42, 8, 0, Math.PI / 2);
        for (let i = 0; i < 6; i++) depot.at(-w / 2 + 1.1 + i * 0.2, 0.935, around(0.2), around(1.4), () => { // Clés
            depot.box(VM.mast, 0.025, 0.012, 0.2 + rand() * 0.14, 0, 0, 0); depot.cylinder(VM.mast, 0.06, 0.06, 0.014, 0, 0, 0.14, 10);
        });
        depot.loft(VM.rust, [{ at:[-w / 2 + 0.4, 0.92, 0.12], a:0.1, b:0.1 }, { at:[-w / 2 + 0.4, 1.12, 0.12], a:0.1, b:0.1 }], "xz", 18);
        depot.box(VM.cloth, 0.36, 0.02, 0.26, 0.15, 0.93, 0.18, 0, 0.5);
        for (let i = 0; i < 3; i++) depot.box([VM.planks, VM.rust, VM.shutterBlue][i], 0.42, 0.24, 0.34, -w / 2 + 0.7 + i * 0.7, 0.39, 0, 0, around(0.2));
    });
    depot.solid(w, 1, 0.8, x, y + 0.5, z, yaw);
}
bench(41.4, S + 0.62, Math.PI, H, 3);
bench(55.3, S + 0.62, Math.PI, H, 3.2);
bench(63.4, N - 0.75, 0, 0.04, 4);
// Rayonnages de pièces, contre le mur de la remise (visibles à l'arrivée du train)
for (const x of [31.6, 34.2, 36.6]) depot.at(x, 0.04, S + 0.75, Math.PI, () => {
    for (const a of [-1.05, 1.05]) for (const d of [-0.3, 0.3]) depot.box(VM.iron, 0.06, 3, 0.06, a, 1.5, d);
    for (const y of [0.3, 1.15, 2, 2.85]) {
        depot.box(VM.mast, 2.16, 0.04, 0.66, 0, y, 0);
        for (let i = 0; i < 4; i++) if( rand() > 0.16 && y < 2.8 ) {
            const px = -0.78 + i * 0.52;
            if( rand() < 0.5 ) depot.box([VM.planks, VM.rust, VM.shutterBlue, VM.shutterGreen][Math.floor(rand() * 4)], 0.42, 0.22 + rand() * 0.24, 0.46, px, y + 0.2, 0, 0, around(0.14));
            else depot.cylinder(rand() < 0.5 ? VM.mast : VM.rust, 0.34, 0.34, 0.1 + rand() * 0.3, px, y + 0.18, 0, 22);
        }
    }
});
depot.solid(8, 3, 0.9, 34, 1.5, S + 0.75);
// Essieu : axe, deux roues à boudin
const axle = (x:number, z:number, yaw:number, y = 0.46) => depot.at(x, y, z, yaw, () => {
    depot.cylinder(VM.mast, 0.16, 0.16, 1.9, 0, 0, 0, 16, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
        depot.cylinder(VM.rust, 0.84, 0.84, 0.12, s * 0.72, 0, 0, 34, 0, Math.PI / 2); depot.cylinder(VM.rail, 0.92, 0.92, 0.03, s * 0.655, 0, 0, 34, 0, Math.PI / 2);
        depot.cylinder(VM.mast, 0.78, 0.78, 0.014, s * 0.786, 0, 0, 34, 0, Math.PI / 2); depot.cylinder(VM.iron, 0.3, 0.3, 0.2, s * 0.82, 0, 0, 18, 0, Math.PI / 2);
    }
});
for (const s of [-1, 1]) depot.box(VM.rail, 8, 0.1, 0.07, 63, 0.07, 123 + s * 0.7); // Voie de stockage
for (const x of [60, 61.2, 62.5, 64.6]) axle(x, 123, Math.PI / 2 + around(0.04), 0.56);
// Bogie démonté, posé sur des chandelles : ses freins ont été ouverts
depot.at(33.2, 0, 110.2, 0.35, () => {
    for (const s of [-1, 1]) {
        depot.loft(VM.iron, [{ at:[s * 0.95, 0.95, -1.5], a:0.08, b:0.12, power:4 }, { at:[s * 0.95, 1.1, -0.5], a:0.08, b:0.19, power:4 }, { at:[s * 0.95, 1.1, 0.5], a:0.08, b:0.19, power:4 }, { at:[s * 0.95, 0.95, 1.5], a:0.08, b:0.12, power:4 }], "xy", 16);
        for (const z of [-1.25, 1.25]) { depot.cylinder(VM.shutterRed, 0.12, 0.4, 0.84, s * 0.95, 0.42, z, 4); }
        for (const z of [-0.2, 0.2]) depot.tube(VM.rust, Array.from({ length:40 }, (_, i) => [s * 0.95 + Math.cos(i * 0.9) * 0.09, 1.25 + i * 0.008, z + Math.sin(i * 0.9) * 0.09]), 0.016, 6); // Ressorts
    }
    for (const z of [-0.32, 0.32]) depot.box(VM.iron, 1.9, 0.22, 0.2, 0, 1.08, z);
    depot.loft(VM.shutterRed, [{ at:[0.3, 0.6, 0.9], a:0.16, b:0.07, power:3 }, { at:[0.3, 0.9, 0.95], a:0.12, b:0.07, power:3 }], "xz", 16); // Sabot de frein déposé
});
axle(35.4, 112.3, 0.5); axle(36.3, 110.6, 0.62);
depot.solid(3, 1.4, 3.6, 33.2, 0.7, 110.2, 0.35);
// Échelle contre la rame garée, palettes, bidons, chaînes, dévidoir
depot.at(56, 0.04, 127.6, -0.2, () => { for (const s of [-1, 1]) depot.tube(VM.planks, [[s * 0.22, 0, 0], [s * 0.18, 4.2, 1.15]], 0.032, 8); for (let i = 1; i < 12; i++) depot.tube(VM.planks, [[-0.22, i * 0.35, i * 0.096], [0.22, i * 0.35, i * 0.096]], 0.018, 6); });
for (let i = 0; i < 6; i++) depot.at(66.2, 0.1 + i * 0.13, 120.8, around(0.08), () => { for (let k = 0; k < 5; k++) depot.box(VM.planks, 0.16, 0.025, 1.1, -0.44 + k * 0.22, 0.05, 0); for (const z of [-0.45, 0, 0.45]) depot.box(VM.planks, 1.05, 0.08, 0.1, 0, 0, z); });
for (const [x, z, m] of [[60.4, 128.9, VM.shutterBlue], [59.6, 129.1, VM.rust], [60, 128.2, VM.shutterGreen], [38.7, S + 0.7, VM.rust]] as const) {
    const y = x < 40 ? H : 0.04;
    depot.loft(m, [{ at:[x, y, z], a:0.29, b:0.29 }, { at:[x, y + 0.28, z], a:0.29, b:0.29 }, { at:[x, y + 0.3, z], a:0.305, b:0.305 }, { at:[x, y + 0.32, z], a:0.29, b:0.29 }, { at:[x, y + 0.88, z], a:0.29, b:0.29 }], "xz", 26);
}
for (const x of [57.35, 57.75]) depot.loft(x < 57.5 ? VM.shutterBlue : VM.mast, [{ at:[x, H, S + 0.5], a:0.13, b:0.13 }, { at:[x, H + 1.2, S + 0.5], a:0.13, b:0.13 }, { at:[x, H + 1.35, S + 0.5], a:0.05, b:0.05 }, { at:[x, H + 1.45, S + 0.5], a:0.04, b:0.04 }], "xz", 22); // Bouteilles de gaz
for (const [x, l] of [[50.2, 2.6], [36.9, 3.2], [65.4, 2.2]]) for (let i = 0; i < l / 0.09; i++) depot.at(x, 8.3 - i * 0.09, 116.6, i % 2 ? Math.PI / 2 : 0, () => depot.tube(VM.iron, [[-0.02, 0.05, 0], [-0.02, -0.05, 0], [0.02, -0.05, 0], [0.02, 0.05, 0], [-0.02, 0.05, 0]], 0.008, 5)); // Chaînes
// Marquage au sol usé, caniveau
for (const z of [114.2, 119.9]) for (let x = 29; x < 67; x += 2.1) if( (z > 118 || x < QUAY.X_MIN - 1 || x > QUAY.X_MAX) && rand() > 0.2 ) depot.box(RAME.stripe, 1.2 + rand() * 0.6, 0.004, 0.09, x, 0.044, z + around(0.01));
// SUSPENSIONS d'atelier : réflecteur émaillé, ampoule, cône de lumière dans la poussière
const lampGlow = createMaterial("service.lamp", { color:Color3.Black(), emissive:new Color3(1.5, 1.15, 0.72) });
TILE_OF.set(lampGlow, 1);
for (const [x, z, y] of [[39.6, 111.6, 5.4], [53.2, 112.2, 5.4], [61.8, 110.2, 5.2], [33, 118, 6.4], [62.6, 124.6, 5.8]]) {
    depot.loft(VM.shutterGreen, [{ at:[x, y + 0.34, z], a:0.05, b:0.05 }, { at:[x, y + 0.22, z], a:0.13, b:0.13 }, { at:[x, y, z], a:0.4, b:0.4 }], "xz", 30);
    depot.loft(lampGlow, [{ at:[x, y - 0.01, z], a:0.24, b:0.24 }, { at:[x, y + 0.05, z], a:0.27, b:0.27 }], "xz", 24);
    depot.tube(VM.iron, [[x, y + 0.3, z], [x, 9.9, z]], 0.012, 6);
    beam(lampRoot, new Vector3(x, y, z), new Vector3(x, x > QUAY.X_MIN && x < QUAY.X_MAX && z < QUAY.EDGE_Z ? H : 0, z), 0.32, 2.1, "#ffd9a0", 0.16);
    halo(lampRoot, new Vector3(x, y - 0.04, z), 1.5, "#ffd9a0", 0.55);
}
// La lune entre par les verrières du nord
for (const x of [41.5, 48.8, 63.4]) beam(lampRoot, new Vector3(x, 7.4, N - 0.3), new Vector3(x - 2.4, 0.1, N - 9), 0.9, 1.9, "#8fa9e6", 0.11);
for (const mesh of depot.bake()) addToZones(mesh, ["atelier"]);
const height = createSign("service.height", { width:1.9, height:0.46, emissive:true, glow:0.5, background:"#c9a227", border:"#17181b", lines:[{ text:"HAUTEUR 4,30 m", size:0.5, weight:800, color:"#17181b", align:"center" }] });
height.position.set(DEPOT.X_MAX - 0.3, DEPOT.OPENING_H + 0.27, 118); height.rotation.y = Math.PI / 2; height.isPickable = false;

const hanging = [[39.6, 5, 111.6, 1.15], [61, 5, 112.6, 1.05]].map(([x, y, z, power], i) => {
    const light = new PointLight(`service.light.${i}`, new Vector3(x, y, z), scene);
    light.diffuse  = Color3.FromHexString("#ffcf94");
    light.specular = light.diffuse.scale(0.35);
    light.range    = 19;
    restrictLightToZones(light, ["atelier"]);
    return { light, power, sway:i ? wavering(4, 10) : () => 1 };
});

/* ========================================================================== */
/* TUNNEL                                                                      */
/* ========================================================================== */
const START = TUNNEL_START_DISTANCE, END = findTrackT(p => p.z <= TUNNEL.END_Z, START / TRACK_LENGTH) * TRACK_LENGTH, SPAN = END - START;
const HALF = TUNNEL.WIDTH / 2, vault = new Kit("service.tunnel", "tunnel"), tunnelRoot = new TransformNode("service.tunnel.lamps", scene);
// Repère d'une section : origine au sol du tunnel, +Z = sens de marche, +X = droite
function section(d:number, draw:() => void):void {
    const t = (START + d) / TRACK_LENGTH, p = trackPoint(t), dir = trackTangent(t);
    vault.at(p.x, p.y + TUNNEL.FLOOR_Y, p.z, Math.atan2(dir.x, dir.z), draw);
}
function point(d:number, x:number, y:number):[number, number, number] { // Même repère, en coordonnées du monde
    const t = (START + d) / TRACK_LENGTH, p = trackPoint(t).add(lateralOf(trackTangent(t)).scale(x));
    return [p.x, p.y + TUNNEL.FLOOR_Y + y, p.z];
}
// Emplacements déjà pris par les inscriptions et les piliers (night_decor.ts) : rien ne doit les couper
const TAKEN = [[10, 2.7], [32, 3.1], [SPAN - 9, 3], [48, 0.8], [56, 0.8], [64, 0.8]];
const free = (d:number, half:number) => TAKEN.every(([at, w]) => Math.abs(d - at) > w + half);
// Anneaux de renfort en pierre de taille
for (let d = 1.4; d < SPAN - 0.6; d += 6.4) if( free(d, 0.35) ) section(d, () => {
    vault.archFrame(VM.ashlar, 6.46, 5.58, 0, 0, 0, 3.23, 0.34, 0.6);
    for (const s of [-1, 1]) vault.box(VM.ashlar, 0.42, 0.5, 0.78, s * 3.33, 0.25, 0); // Socles
});
// Niches de refuge, un côté puis l'autre
for (let d = 5, i = 0; d < SPAN - 4; d += 12.8, i++) if( free(d, 0.9) ) for (const s of [i % 2 ? 1 : -1]) section(d, () => vault.at(s * (HALF - 0.01), 0.2, 0, s * Math.PI / 2, () => {
    vault.archPanel(VM.dark, 1.1, 2.05, 0, 0, -0.02, 0.5);
    vault.archFrame(VM.ashlar, 1.1, 2.05, 0, 0, -0.08, 0.5, 0.22, 0.2);
    vault.box(VM.ashlar, 1.6, 0.2, 0.36, 0, -0.1, -0.12);
}));
// Câbles et conduite : ils suivent la courbe, tenus par des consoles
const line = (x:number, y:number, sag = 0) => Array.from({ length:Math.floor(SPAN / 1.1) }, (_, i) => point(i * 1.1 + 0.3, x, y - sag * Math.abs(Math.sin(i * 1.1 * Math.PI / 3.3))));
for (let i = 0; i < 3; i++) vault.tube(VM.rubber, line(HALF - 0.32, 3.5 + i * 0.14, 0.05 + i * 0.02), 0.026, 7);
vault.tube(VM.rust, line(-HALF + 0.36, 3.45), 0.075, 10);
for (let d = 0.3; d < SPAN - 0.5; d += 3.3) section(d, () => { vault.box(VM.iron, 0.3, 0.42, 0.05, HALF - 0.2, 3.62, 0); vault.box(VM.iron, 0.34, 0.05, 0.05, -HALF + 0.26, 3.36, 0); });
// Au sol : caniveaux noirs, éboulis, traverses jetées
for (const s of [-1, 1]) vault.tube(VM.dark, line(s * (HALF - 0.42), 0.03), 0.07, 6);
for (const [d, s, n] of [[21, 1, 16], [41, -1, 24], [72, -1, 18], [SPAN - 20, 1, 14]]) section(d, () => {
    for (let i = 0; i < n; i++) { const k = 0.12 + rand() * 0.34; vault.loft(rand() < 0.6 ? VM.rubble : VM.slate, [{ at:[s * (HALF - 0.35 - rand() * rand() * 0.95), k * 0.05, around(1.3)], a:k * 0.55, b:k * 0.5, power:3 + rand() * 2 }, { at:[s * (HALF - 0.35 - rand() * 0.5), k * 0.7, around(1.1)], a:k * 0.35, b:k * 0.32, power:3 }], "xz", 8); }
});
for (const [d, s] of [[26, -1], [52, -1], [77, 1]]) section(d, () => { for (let i = 0; i < 3; i++) vault.box(VM.planks, 0.22, 0.14, 2.1, s * (2.5 + i * 0.12), 0.1 + i * 0.13, around(0.3), 0, around(0.12)); });
// Chariot d'entretien laissé là, casque et lampe posés dessus
section(24, () => vault.at(-2.6, 0, 0, 0.12, () => {
    vault.box(VM.planks, 0.9, 0.08, 1.5, 0, 0.42, 0); for (const x of [-0.36, 0.36]) for (const z of [-0.5, 0.5]) vault.cylinder(VM.rust, 0.34, 0.34, 0.07, x, 0.2, z, 20, 0, Math.PI / 2);
    vault.tube(VM.iron, [[-0.38, 0.45, -0.72], [-0.36, 1.15, -0.86], [0.36, 1.15, -0.86], [0.38, 0.45, -0.72]], 0.02, 8);
    vault.loft(RAME.stripe, [{ at:[0.1, 0.46, 0.2], a:0.15, b:0.17 }, { at:[0.1, 0.5, 0.2], a:0.12, b:0.14 }, { at:[0.1, 0.58, 0.2], a:0.09, b:0.1 }, { at:[0.1, 0.61, 0.2], a:0.03, b:0.03 }], "xz", 20);
    vault.box(VM.shutterRed, 0.5, 0.2, 0.26, -0.12, 0.56, -0.3, 0, 0.2);
}));
// Concrétions qui pendent de la voûte
for (let i = 0; i < 46; i++) section(rand() * SPAN, () => { const x = around(1.6), y = 2.35 + Math.sqrt(HALF * HALF - x * x) - 0.02, l = 0.12 + rand() * 0.4; vault.loft(VM.slate, [{ at:[x, y, 0], a:0.035, b:0.035 }, { at:[x + around(0.01), y - l * 0.6, 0], a:0.014, b:0.014 }, { at:[x, y - l, 0], a:0.003, b:0.003 }], "xz", 7); });
vault.bake();
// Veilleuses : hublot grillagé et lueur ; quelques tubes fatigués à la voûte
for (let d = 6; d < SPAN - 2; d += TUNNEL.BEACON_STEP) if( Math.abs(d - 32) > 3.3 ) halo(tunnelRoot, new Vector3(...point(d, HALF - 0.16, 2.55)), 1.7, "#ffab45", 0.42);
const tubes = new Kit("service.tubes", "tunnel");
for (let d = 17; d < SPAN - 6; d += 23) { const [x, y, z] = point(d, 0.9, 5.52), t = trackTangent((START + d) / TRACK_LENGTH); tubes.at(x, y, z, Math.atan2(t.x, t.z), () => { tubes.box(VM.mast, 0.2, 0.06, 1.35, 0, 0.05, 0); tubes.cylinder(MATERIALS.neonTube, 0.05, 0.05, 1.2, 0, 0, 0, 10, Math.PI / 2); }); halo(tunnelRoot, new Vector3(x, y - 0.1, z), 2.4, "#c9d8f4", 0.4); }
tubes.bake();

// La lueur des fenêtres du train court sur la pierre
const passing = new PointLight("service.passing", new Vector3(0, 2.5, 1), scene);
passing.parent   = wagonRoot;
passing.diffuse  = Color3.FromHexString("#ffd7a3");
passing.specular = passing.diffuse.scale(0.4);
passing.range    = 15;
restrictLightToZones(passing, ["tunnel"]);

hooksRenderLoop.set("service.lights", (dt:number) => {
    for (const { light, power, sway } of hanging) light.intensity = power * mood.power * sway(dt);
    passing.intensity = 1.1 * mood.power;
});
/** La lune ne traverse ni le toit du dépôt ni la montagne (appelé une fois toute la gare construite). */
export function shutMoonOut():void {
    sun.excludedMeshes = [...sun.excludedMeshes, ...meshesOnlyIn("depot", "atelier", "tunnel")];
}
