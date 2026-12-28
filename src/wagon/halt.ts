// src/wagon/halt.ts
import { Curve3, Mesh, MeshBuilder, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { Kit } from "./build_kit.ts";
import { RAILS, STATION, TERMINUS } from "./config.ts";
import { MATERIALS, seededRandom } from "./materials.ts";
import { RAIL_SHAPE } from "./rails.ts";
import { createSign } from "./signage.ts";
import { heightAt, patch, weeds } from "./terrain.ts";
import { VM } from "./village_materials.ts";
import { addToZones } from "./zones.ts";

/*
    LA HALTE DU TERMINUS : le train sort de la montagne sur une corniche, en plein air. À droite, un
    petit quai, un abri de bois et la porte des archives. Devant, plus rien : le viaduc de Morvan s'est
    rompu. Ses rails se tordent au-dessus du vide ; de l'autre côté de la brèche, le tablier repart
    vers les lumières de la ville, que la rame n'atteindra jamais.
*/

const { ARRIVAL } = STATION;
const RAIL_Y = ARRIVAL.FLOOR_Y, Y = RAIL_Y + STATION.PLATFORM.HEIGHT, X = 94; // Axe de la voie
const rand = seededRandom(1888);
const kit = new Kit("halt", "arrival"), far = new Kit("viaduct", "exterieur");

/* ABRI : poteaux de bois, toit d'ardoise en appentis contre le mur, bardage ajouré */
const Z0 = 32.8, Z1 = 44.6, WALL = ARRIVAL.X_MAX;
for (let z = Z0; z <= Z1 + 0.1; z += (Z1 - Z0) / 3) {
    kit.box(VM.beam, 0.2, 3.1, 0.2, WALL - 3.2, Y + 1.55, z);
    kit.box(VM.beam, 3.5, 0.18, 0.18, WALL - 1.6, Y + 3.35, z, 0, 0, 0.13);
    kit.box(VM.beam, 1, 0.12, 0.12, WALL - 2.8, Y + 2.85, z, 0, 0, 0.75);
    kit.solid(0.25, 3, 0.25, WALL - 3.2, Y + 1.5, z);
}
kit.box(VM.beam, 0.2, 0.22, Z1 - Z0 + 0.6, WALL - 3.2, Y + 3.12, (Z0 + Z1) / 2);
for (let z = Z0 - 0.3; z < Z1 + 0.2; z += 1.02) // Toiture par bandes ; deux ont été arrachées par le vent
    if( Math.abs(z - 38.6) > 0.5 && Math.abs(z - 41.7) > 0.4 ) kit.box(VM.slate, 3.9, 0.09, 1, WALL - 1.75, Y + 3.52 + rand() * 0.03, z + 0.5, 0, 0, 0.13);
for (let y = 0.25; y < 3; y += 0.3) kit.box(VM.planks, 3, 0.2, 0.05, WALL - 1.6, Y + y, Z1 + 0.05, 0, 0, (rand() - 0.5) * 0.03);
// Encadrement cintré de la porte des archives (la porte elle-même est ouverte)
kit.at(WALL, Y, 29.5, Math.PI / 2, () => kit.archFrame(VM.ashlar, 2.9, 2.75, 0, 0, -0.08, 0.14, 0.34, 0.3));
// Tête de tunnel en pierre de taille, autour de l'ouverture
kit.at(X, RAIL_Y - 0.4, ARRIVAL.Z_MAX, 0, () => kit.archFrame(VM.ashlar, 6.9, 6.0, 0, 0, -0.18, 3.3, 0.75, 0.5));

/* GARDE-CORPS de fer au bout du quai et au bord de la corniche */
function railing(x0:number, z0:number, x1:number, z1:number, y:number):void {
    const length = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
    kit.at((x0 + x1) / 2, y, (z0 + z1) / 2, yaw, () => {
        for (const h of [1.05, 0.12]) kit.box(VM.iron, 0.06, 0.05, length, 0, h, 0);
        for (let d = -length / 2; d <= length / 2 + 0.01; d += 0.16) kit.box(VM.iron, 0.025, 0.95, 0.025, 0, 0.56, d);
        for (let d = -length / 2; d <= length / 2 + 0.01; d += length / Math.max(1, Math.round(length / 2.4))) kit.box(VM.iron, 0.08, 1.15, 0.08, 0, 0.57, d);
    });
}
railing(ARRIVAL.EDGE_X + 0.1, ARRIVAL.Z_MIN + 0.1, ARRIVAL.X_MAX - 0.1, ARRIVAL.Z_MIN + 0.1, Y);
for (let z = 24; z < 46; z += 5.5) if( z !== 35 ) railing(89.9, z, 89.9, Math.min(z + 5, 45.8), RAIL_Y - 0.35);

/* LAMPADAIRES du quai (émissifs, le halo vient du bloom) et panneau de la halte */
for (const z of [25.2, 31.6]) {
    kit.cylinder(VM.iron, 0.08, 0.16, 3.6, 97.4, Y + 1.8, z, 10);
    kit.tube(VM.iron, [[97.4, Y + 3.55, z], [97.5, Y + 3.95, z], [97.9, Y + 4.02, z], [98.2, Y + 3.85, z]], 0.035);
    kit.cylinder(VM.iron, 0.14, 0.52, 0.2, 98.2, Y + 3.72, z, 14);
    kit.cylinder(VM.lit, 0.24, 0.3, 0.1, 98.2, Y + 3.6, z, 12);
    kit.solid(0.2, 3, 0.2, 97.4, Y + 1.5, z);
}
for (const s of [-1.9, 1.9]) kit.box(VM.iron, 0.09, 2.7, 0.09, 101 + s, Y + 1.35, ARRIVAL.Z_MIN + 0.4);
const name = createSign("halt.name", { width:4.2, height:0.75, emissive:true, glow:0.85, doubleSided:true, background:"#1e3a8a", border:"#F8FAFC",
    lines:[{ text:TERMINUS.toUpperCase(), size:0.4, weight:700, align:"center" }] });
name.position.set(101, Y + 2.35, ARRIVAL.Z_MIN + 0.4);
name.rotation.y = Math.PI;
name.isPickable = false;
// Caisson et supports de l'écran de voie (ending.ts), posé sur la rive de l'abri
kit.box(VM.iron, 0.16, 1.6, 6.1, ARRIVAL.X_MAX - 3.26, ARRIVAL.FLOOR_Y + 5.35, 35.6);
for (const z of [33.4, 37.8]) kit.box(VM.iron, 0.1, 1.2, 0.1, ARRIVAL.X_MAX - 3.24, ARRIVAL.FLOOR_Y + 4.2, z);

/* ===================== LE VIADUC ROMPU ===================== */
const DECK = RAIL_Y - 0.35;
// Une travée : tablier, parapets, pile, et deux arcs de pierre extrudés sous le tablier
function pier(x:number, z:number, yaw:number, top:number):void {
    const foot = heightAt(x, z) - 2, height = top - foot;
    far.at(x, foot, z, yaw, () => {
        far.box(VM.rubble, 4.4, height * 0.62, 3.1, 0, height * 0.31, 0);
        far.box(VM.rubble, 4, height * 0.4, 2.5, 0, height * 0.8, 0);
        far.box(VM.ashlar, 4.7, 0.5, 3.4, 0, height * 0.62, 0);
        far.box(VM.ashlar, 4.5, 0.45, 3, 0, height - 0.2, 0);
    });
}
function span(z0:number, z1:number, x:number):void { // Du nord (z0) au sud (z1 < z0), voie droite
    const length = z0 - z1, mid = (z0 + z1) / 2;
    far.box(VM.rubble, 5, 1, length, x, DECK - 0.55, mid);
    for (const s of [-1, 1]) {
        far.box(VM.ashlar, 0.45, 0.7, length, x + s * 2.4, DECK + 0.3, mid);
        // Arc : même outil que les encadrements, tourné pour courir le long de la voie
        far.at(x + s * 1.9, DECK - 9.5, mid, Math.PI / 2, () => far.archFrame(VM.ashlar, length - 2.6, 8, 0, 0, 0, (length - 2.6) / 2.3, 0.9, 0.9));
    }
}
span(21.8, 9, X);
pier(X, 8.4, 0, DECK - 1);
// Moignon de tablier après la première pile : blocs arrachés, ferraille
for (let i = 0; i < 16; i++) {
    const s = 0.5 + rand() * 1.1;
    far.box(VM.rubble, s * 1.5, s, s * 1.2, X - 2 + rand() * 4, DECK - 0.7 - rand() * 0.8, 7.6 - rand() * 2.8, rand(), rand() * 3, rand());
}
for (let i = 0; i < 9; i++) { // Fers à béton tordus
    const x = X - 2 + i * 0.5, z = 6.6;
    far.tube(VM.rust, [[x, DECK - 0.5, z + 1], [x + 0.1, DECK - 0.5 - rand() * 0.3, z - 0.8], [x + rand() * 0.6 - 0.3, DECK - 1.2 - rand(), z - 2 - rand()]], 0.03, 5);
}
// Rails qui plongent dans la brèche, avec quelques traverses encore accrochées
for (const s of [-1, 1]) {
    const line = Curve3.CreateCatmullRomSpline([[0, 0, 27], [0, 0, 16], [0, 0, 8], [0.1 * s, -0.5, 3.4], [0.35 + 0.2 * s, -2.6, 0], [0.9 + 0.5 * s, -5.6, -1.4 - s]]
        .map(([dx, dy, z]) => new Vector3(X + s * RAILS.GAUGE + dx, RAIL_Y + dy, z)), 8, false).getPoints();
    const rail = MeshBuilder.ExtrudeShape(`halt.rail.${s}`, { shape:RAIL_SHAPE, path:line, cap:Mesh.CAP_ALL }, scene);
    rail.material   = MATERIALS.steelPlain;
    rail.isPickable = false;
    addToZones(rail, ["exterieur"]);
}
for (let z = 26.4; z > 8; z -= 0.66) far.box(VM.planks, 2.4, 0.14, 0.25, X, RAIL_Y - 0.12, z, 0, (rand() - 0.5) * 0.05);
[[3.6, -0.75, 0.2], [2.1, -1.5, 0.45], [0.7, -2.4, 0.7]].forEach(([z, dy, pitch]) => far.box(VM.planks, 2.4, 0.14, 0.25, X + 0.2, RAIL_Y + dy, z, -pitch, 0.1, 0.06));
// Pile décapitée au milieu du vide, puis le viaduc reprend et file vers la ville
pier(X + 0.5, -12, 0.06, DECK - 13);
for (let i = 0; i < 14; i++) {
    const x = X - 9 + rand() * 18, z = -20 + rand() * 24, s = 1 + rand() * 2;
    far.box(VM.rubble, s * 1.6, s, s * 1.3, x, heightAt(x, z) + s * 0.3, z, rand(), rand() * 3, rand());
}
for (let z = -33; z > -150; z -= 17) { span(z, z - 17, X); pier(X, z, 0, DECK - 1); }
for (const s of [-1, 1]) far.box(VM.rust, 0.08, 0.15, 118, X + s * RAILS.GAUGE, RAIL_Y - 0.05, -92);
kit.bake(); far.bake();

/* LA VILLE au loin : quelques fenêtres accrochées au versant, insensibles au brouillard */
const glow = VM.lit.clone("halt.lights");
glow.fogEnabled = false;
const town = new Kit("halt.town", "exterieur");
for (let i = 0; i < 46; i++) {
    const x = 62 + rand() * 74;
    town.box(glow, 0.9, 1.1 + rand(), 0.4, x, -24 + Math.abs(x - 97) * 0.35 + rand() * 15, -176 - rand() * 26);
}
town.bake();

/* HERBES entre les rails et au pied du mur */
weeds("halt.weeds", "arrival", [...patch(150, 90, 95.9, 22.5, 45.6, RAIL_Y - 0.35, 0.5, 1.2), ...patch(40, 105.2, 105.8, 24.4, 27.8, Y, 0.4, 0.9), ...patch(26, 97, 105.5, 24.3, 24.8, Y, 0.4, 0.9)]);
