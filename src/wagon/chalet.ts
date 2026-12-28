// src/wagon/chalet.ts
import { Kit, type Ring } from "./build_kit.ts";
import { PALETTE, STATION } from "./config.ts";
import { seededRandom } from "./materials.ts";
import { createSign } from "./signage.ts";
import { firs, patch, weeds } from "./terrain.ts";
import { VM } from "./village_materials.ts";

/*
    LE CHALET-GARE de Valmont : une petite gare de montagne, en bois sur un pied de pierre, au bout du quai.

      - un seul volume : rez-de-chaussée en pierre, étage en planches, grand toit d'ardoise très débordant
        où la neige tient encore, balcon sur le pignon et cheminée ;
      - un AUVENT de bois le long du quai : c'est sous lui que se fait la montée en voiture 6 ;
      - une salle d'attente où l'on entre par le quai (guichets fermés, poêle, écran) ;
      - une cour de gare close par des murets de pierre et des barrières de bois, au milieu des sapins ;
      - un portique au-dessus de la voie, qui porte le panneau rouge « 8847 - VOIE FERMÉE » (environment.ts).

    Repère : la voie est à l'ouest (x = 0), le faîtage du chalet court le long de Z ; le pignon au balcon
    regarde le voyageur qui arrive du sud (−Z).
*/

const { HALL, CHALET, PLATFORM } = STATION;
const H = PLATFORM.HEIGHT, { X0, X1, Z0, Z1, WALL_H, STONE_H, RISE, OVER, DOOR_Z } = CHALET;
const W = X1 - X0, D = Z1 - Z0, CX = (X0 + X1) / 2, CZ = (Z0 + Z1) / 2;
const WEST = Math.PI / 2;   // Repère d'une façade tournée vers la voie : x local → −z monde, z local → +x monde
const T = 0.3;              // Épaisseur des murs
const rand = seededRandom(1480);
const kit = new Kit("chalet", "hall");

/* ===================== MURS : pierre en bas, planches au-dessus ===================== */
kit.room(VM.rubble, X0, X1, Z0, Z1, H, STONE_H, [{ side:"west", at:DOOR_Z, width:2.4, top:2.5 }], T);
kit.room(VM.larch, X0, X1, Z0, Z1, H + STONE_H, WALL_H - STONE_H, [], T - 0.06);
// Sablière : la grosse poutre qui sépare la pierre du bois, sur les quatre côtés
for (const z of [Z0, Z1]) kit.box(VM.beam, W + 0.5, 0.26, 0.42, CX, H + STONE_H, z);
for (const x of [X0, X1]) kit.box(VM.beam, 0.42, 0.26, D + 0.5, x, H + STONE_H, CZ);
// Poteaux d'angle de l'étage
for (const x of [X0, X1]) for (const z of [Z0, Z1]) kit.box(VM.beam, 0.36, WALL_H - STONE_H, 0.36, x, H + (WALL_H + STONE_H) / 2, z);
kit.box(VM.planks, W - T, 0.02, D - T, CX, H + 0.012, CZ);           // Plancher de la salle d'attente
kit.box(VM.ashlar, 0.7, 0.05, 2.5, X0 - 0.1, H + 0.02, DOOR_Z);      // Seuil

/* ===================== TOIT : deux pans, faîtage le long de Z ===================== */
const slope = Math.atan2(RISE, W / 2), run = (W / 2 + OVER) / Math.cos(slope); // Angle et longueur d'un pan
/* Pièce posée sur un pan : s = −1 côté voie, +1 côté cour ; a → b le long du faîtage, from → to le long de la
   pente depuis le faîte, lift = hauteur au-dessus du plan du pan. */
function onRoof(material:typeof VM.slate, s:number, a:number, b:number, from:number, to:number, thick:number, lift:number):void {
    const t = (from + to) / 2;
    kit.box(material, b - a, thick, to - from, (a + b) / 2,
        WALL_H + RISE - t * Math.sin(slope) + lift * Math.cos(slope), s * (t * Math.cos(slope) + lift * Math.sin(slope)), s * slope);
}
kit.at(CX, H, CZ, WEST, () => {
    kit.roof(D, W, WALL_H, RISE, VM.larch, VM.slate, OVER);
    for (const s of [-1, 1]) {
        onRoof(VM.larch, s, -D / 2 - OVER, D / 2 + OVER, 0, run - 0.05, 0.05, -0.05);      // Volige, vue d'en dessous
        for (const x of [-D / 2 - OVER, D / 2 + OVER]) onRoof(VM.beam, s, x - 0.04, x + 0.04, 0, run + 0.12, 0.36, -0.06); // Planche de rive
        // Pannes : elles dépassent des pignons et portent le débord
        for (const t of [run * 0.44, run * 0.8]) kit.box(VM.beam, D + OVER * 1.7, 0.24, 0.2, 0, WALL_H + RISE - t * Math.sin(slope) - 0.24, s * t * Math.cos(slope));
        /* Neige restée sur le toit : une nappe dont le bord ondule (somme de sinus), découpée en fines bandes
           jointives ; plus épaisse au faîte. Un bourrelet tient encore au-dessus de la gouttière. */
        for (let x = -D / 2 - OVER + 0.06; x < D / 2 + OVER - 0.1; x += 0.24) {
            const wave = Math.sin(x * 0.55 + s) * 0.5 + Math.sin(x * 1.37 + 2 * s) * 0.3 + Math.sin(x * 3.9) * 0.12;
            const edge = run * Math.min(1, (s > 0 ? 0.8 : 0.5) + wave * 0.26), crest = 0.16 + wave * 0.03, w = 0.25;
            onRoof(VM.snow, s, x, x + w, 0.02, edge * 0.7, crest, 0.16);
            onRoof(VM.snow, s, x, x + w, edge * 0.7, edge - 0.18, crest * 0.75, 0.13);
            onRoof(VM.snow, s, x, x + w, edge - 0.18, edge, crest * 0.35, 0.1);
            const lip = 0.5 + Math.sin(x * 0.8 + 4 + s) * 0.55 + Math.sin(x * 2.3) * 0.2;
            if( lip > 0.12 && edge < run * 0.86 ) onRoof(VM.snow, s, x, x + w, run - lip * 0.8, run + 0.04, 0.06 + lip * 0.09, 0.12);
        }
    }
    kit.box(VM.beam, D + OVER * 1.8, 0.3, 0.24, 0, WALL_H + RISE - 0.28, 0);                 // Panne faîtière
    // Cheminée de pierre, coiffée de deux dalles
    kit.box(VM.rubble, 0.95, 2.6, 0.85, -4.6, WALL_H + RISE - 0.35, 1.5);
    for (const [y, w] of [[0.98, 1.2], [1.42, 1.3]]) kit.box(VM.ashlar, w, 0.1, w - 0.1, -4.6, WALL_H + RISE + y, 1.5);
    for (const s of [-1, 1]) kit.box(VM.rubble, 0.14, 0.4, 0.75, -4.6 + s * 0.38, WALL_H + RISE + 1.2, 1.5);
});

/* ===================== PIGNON SUD : porte, balcon, fenêtre éclairée ===================== */
const FLOOR = STONE_H + 0.12, BALCONY = 1.25;   // Plancher et profondeur du balcon
function gable(front:boolean):void {
    kit.door(front ? -0.2 : 3, 0, 0, 1.25, 2.3);
    if( !front ) kit.window(0, WALL_H + 0.35, 0.03, 1, 1.1, { shutters:VM.shutterRed, open:[1.5, 0.05] });
    for (const x of front ? [-3.7, 3.4] : [-3.4]) kit.window(x, 1, 0, 1.15, 1.3, { shutters:VM.shutterRed, open:[1.5, rand() < 0.5 ? 1.5 : 0.4], boarded:x < 0 });
    if( !front ) return;
    // Porte-fenêtre et fenêtres de l'étage : une seule lampe est restée allumée
    kit.window(0, FLOOR + 0.05, 0.03, 1.15, 2.05, { shutters:VM.shutterRed, open:[1.5, 1.5] });
    kit.window(-3.1, FLOOR + 0.55, 0.03, 1.05, 1.25, { shutters:VM.shutterRed, open:[1.5, 1.5], lit:true });
    kit.window(3.1, FLOOR + 0.55, 0.03, 1.05, 1.25, { shutters:VM.shutterRed, open:[1.55, 0.05] });
    // Plancher du balcon, solives, consoles
    kit.box(VM.planks, W + 0.5, 0.07, BALCONY, 0, FLOOR, -BALCONY / 2);
    for (let x = -5.4; x <= 5.5; x += 1.8) {
        kit.box(VM.beam, 0.14, 0.18, BALCONY + 0.1, x, FLOOR - 0.12, -BALCONY / 2);
        kit.box(VM.beam, 0.12, 1.25, 0.12, x, FLOOR - 0.62, -0.42, -0.72);
    }
    // Garde-corps : planches découpées, main courante et poteaux montant jusqu'au toit
    for (let x = -5.75, i = 0; x <= 5.8; x += 0.29, i++) {
        if( i === 27 || i === 28 ) continue;                                   // Deux planches manquent
        kit.box(VM.larch, 0.21, 0.82, 0.035, x, FLOOR + 0.52, -BALCONY + 0.05, 0, 0, i === 26 ? 0.2 : 0);
        kit.box(VM.larch, 0.11, 0.16, 0.035, x, FLOOR + 0.99, -BALCONY + 0.05);
    }
    for (const y of [0.16, 1.08]) kit.box(VM.beam, W + 0.5, 0.1, 0.12, 0, FLOOR + y, -BALCONY + 0.04);
    for (const s of [-1, 1]) {
        kit.box(VM.beam, 0.17, 2, 0.17, s * 5.85, FLOOR + 0.98, -BALCONY + 0.05);
        kit.box(VM.beam, 0.1, 1.05, 0.05, s * 5.85, FLOOR + 0.55, -BALCONY / 2);
        for (let k = 0; k < 4; k++) kit.box(VM.larch, 0.035, 0.82, 0.21, s * 5.85, FLOOR + 0.52, -0.2 - k * 0.27);
        // Jardinières : les géraniums ont séché sur pied
        kit.box(VM.oak, 1.5, 0.2, 0.22, s * 3.1, FLOOR + 0.9, -BALCONY - 0.13);
        for (const dx of [-0.45, 0, 0.45]) kit.card(VM.grassDry, 0.6, 0.45, s * 3.1 + dx, FLOOR + 1.2, -BALCONY - 0.13, dx);
    }
    // Pointe du pignon : trois rangs de planches croisées
    kit.box(VM.beam, 5.4, 0.14, 0.1, 0, WALL_H + RISE * 0.42, -0.02);
}
kit.at(CX, H, Z0 - T / 2, 0, () => gable(true));
kit.at(CX, H, Z1 + T / 2, Math.PI, () => gable(false));
// Nom de la gare et altitude, sur la rambarde du balcon
const plaque = createSign("chalet.name", {
    width:3.1, height:0.62, emissive:true, glow:0.8, background:"#1e3a8a", border:PALETTE.HEX.BLANC,
    lines:[{ text:"VALMONT", size:0.5, weight:700, align:"center" }, { text:"alt. 1 480 m", size:0.24, align:"center" }],
});
plaque.position.set(CX, H + FLOOR + 0.55, Z0 - T / 2 - BALCONY - 0.03);
plaque.isPickable = false;

/* ===================== FAÇADE DU QUAI et AUVENT ===================== */
kit.at(X0 - T / 2, H, 0, WEST, () => { // Dans ce repère, x local = −z monde
    for (const z of [Z0 + 2.4, Z0 + 5.6, Z1 - 5.4, Z1 - 2.2])
        kit.window(-z, 1, 0, 1.25, 1.35, { shutters:VM.shutterRed, open:[1.5, 1.5], boarded:z > CZ + 5 });
    // Encadrement de bois de l'entrée ; un vantail est resté ouvert contre le mur, l'autre est tombé
    for (const s of [-1, 1]) kit.box(VM.beam, 0.2, 2.6, 0.42, -DOOR_Z + s * 1.24, 1.3, 0.12);
    kit.box(VM.beam, 2.9, 0.24, 0.46, -DOOR_Z, 2.6, 0.12);
    kit.box(VM.oak, 1.15, 2.4, 0.06, -DOOR_Z + 1.95, 1.22, -0.06);
    kit.box(VM.oak, 1.15, 2.4, 0.06, -DOOR_Z - 2.6, 0.05, 1.4, Math.PI / 2, 0.5);
});
const { X:AX, Z0:AZ0, Z1:AZ1, LOW, HIGH } = CHALET.AWNING, reach = X0 - T / 2 - AX, tilt = Math.atan2(HIGH - LOW, reach), length = Math.hypot(reach, HIGH - LOW);
const AZ = (AZ0 + AZ1) / 2, AL = AZ1 - AZ0, MX = AX + reach / 2, MY = H + (LOW + HIGH) / 2;
kit.box(VM.slate, length + 0.3, 0.09, AL, MX - 0.12, MY + 0.12, AZ, 0, 0, tilt);
kit.box(VM.larch, length, 0.04, AL - 0.1, MX, MY + 0.05, AZ, 0, 0, tilt);
for (let z = AZ0 + 0.2; z <= AZ1; z += 1.32) kit.box(VM.beam, length + 0.25, 0.14, 0.1, MX - 0.1, MY - 0.04, z, 0, 0, tilt);
kit.box(VM.beam, 0.2, 0.24, AL, AX + 0.35, H + LOW - 0.16, AZ);
for (let z = AZ0; z < AZ1 - 0.2; z += 0.26) // Lambrequin de bois : planchettes à bout pointu, quelques manques
    if( rand() > 0.07 ) kit.box(VM.larch, 0.03, 0.26 + 0.08 * (Math.round(z / 0.26) % 2), 0.2, AX - 0.13, H + LOW - 0.04, z + 0.13);
for (let k = 0; k < 4; k++) {
    const z = AZ0 + 0.7 + k * (AL - 1.4) / 3;
    kit.box(VM.beam, 0.2, LOW - 0.25, 0.2, AX + 0.35, H + (LOW - 0.25) / 2, z);
    kit.box(VM.ashlar, 0.42, 0.3, 0.42, AX + 0.35, H + 0.15, z);
    for (const s of [-1, 1]) if( (k > 0 || s > 0) && (k < 3 || s < 0) ) kit.box(VM.beam, 0.12, 1.25, 0.12, AX + 0.35, H + LOW - 0.72, z + s * 0.42, s * 0.8);
    kit.box(VM.beam, 1.2, 0.12, 0.12, AX + 0.78, H + LOW - 0.62, z, 0, 0, 0.8);
    kit.solid(0.3, 3, 0.3, AX + 0.35, H + 1.5, z);
}
for (let z = AZ0 + 0.13; z < AZ1; z += 0.24) { // Neige sur l'auvent, tombée du grand toit : même bord ondulé
    const cover = 0.52 + Math.sin(z * 0.62) * 0.2 + Math.sin(z * 1.7) * 0.1 + Math.sin(z * 4.1) * 0.03;
    for (const [k, thick] of [[cover, 0.1], [cover * 0.8, 0.2]]) // Deux épaisseurs : le bord s'amincit
        kit.box(VM.snow, length * k, thick, 0.25, MX + length * (1 - k) / 2, MY + 0.16 + thick / 2 + Math.sin(tilt) * length * (1 - k) / 2, z, 0, 0, tilt);
}

/* ===================== SALLE D'ATTENTE ===================== */
// Poêle à bois et son tuyau, bancs contre les murs, porte-skis ; les guichets et l'écran : gare.ts et station.ts
const [px, pz] = [X0 + 2.2, Z1 - 2.2];
kit.box(VM.ashlar, 1.5, 0.08, 1.5, px, H + 0.05, pz);
kit.cylinder(VM.iron, 0.62, 0.7, 1.05, px, H + 0.72, pz, 14);
kit.cylinder(VM.rust, 0.78, 0.78, 0.07, px, H + 1.28, pz, 14);
kit.cylinder(VM.iron, 0.17, 0.17, 5.4, px, H + 3.9, pz, 10);
kit.box(VM.dark, 0.3, 0.26, 0.06, px, H + 0.7, pz - 0.35);
kit.solid(0.9, 1.6, 0.9, px, H + 0.8, pz);
for (const [x, z, yaw] of [[CX, Z0 + 0.45, 0], [CX - 3.4, Z0 + 0.45, 0], [CX + 1.4, Z1 - 0.45, 0]]) kit.at(x, H, z, yaw, () => {
    kit.box(VM.oak, 2.6, 0.07, 0.42, 0, 0.45, 0);
    for (const s of [-1.1, 0, 1.1]) kit.box(VM.beam, 0.08, 0.44, 0.36, s, 0.22, 0);
    kit.solid(2.6, 0.9, 0.42, 0, 0.45, 0);
});
for (const x of [CX - 3.6, CX + 3.6]) for (const s of [-1, 1]) // Contrefiches de la charpente apparente
    kit.box(VM.beam, 0.16, 0.16, 2.4, x, H + WALL_H - 0.1, CZ + s * 4);
for (const z of [CZ - 4.5, CZ + 4.5]) { // Fermes : entrait et poinçon
    kit.box(VM.beam, W, 0.24, 0.2, CX, H + WALL_H - 0.06, z);
    kit.box(VM.beam, 0.2, RISE - 0.3, 0.2, CX, H + WALL_H + RISE / 2 - 0.2, z);
    for (const s of [-1, 1]) kit.box(VM.beam, 2.4, 0.14, 0.14, CX + s * 1.1, H + WALL_H + 1.05, z, 0, 0, s * 0.72);
}

/* ===================== AU PIED DU CHALET ===================== */
// Tas de bûches, sous le balcon : des rondins vus par le bout
kit.at(X0 + 1.9, H, Z0 - 0.55, 0, () => {
    for (let row = 0; row < 6; row++) for (let i = 0; i < 13 - (row % 2); i++) {
        if( row > 3 && rand() < 0.3 ) continue;
        const d = 0.18 + rand() * 0.05;
        kit.cylinder(rand() < 0.25 ? VM.oak : VM.beam, d, d, 0.62 + rand() * 0.1, -1.35 + (i + (row % 2) / 2) * 0.21, 0.11 + row * 0.185, 0, 7, Math.PI / 2);
    }
    for (const s of [-1, 1]) kit.box(VM.beam, 0.09, 1.3, 0.09, s * 1.52, 0.65, 0);
    kit.solid(3.1, 1.3, 0.75, 0, 0.65, 0);
});
// Une paire de skis et une luge, oubliées contre le mur du quai
for (const [dz, lean] of [[0, 0.1], [0.16, 0.13]]) kit.box(VM.shutterRed, 0.03, 1.9, 0.09, X0 - 0.32, H + 0.94, Z1 - 0.7 + dz, lean * 0.4, 0, -lean);
for (const s of [-1, 1]) kit.box(VM.oak, 0.05, 1.15, 0.05, X0 - 0.42, H + 0.56, Z0 + 0.7 + s * 0.2, 0, 0, -0.24);
for (let k = 0; k < 5; k++) kit.box(VM.planks, 0.04, 0.09, 0.5, X0 - 0.5 + k * 0.045, H + 0.22 + k * 0.19, Z0 + 0.7, 0, 0, -0.24);

/* ===================== COUR DE LA GARE ===================== */
/* Clôture de montagne : poteaux fendus et trois lisses, sur un muret de pierre (base = hauteur du muret).
   Chaque tronçon a sa collision, plus haute qu'un saut : on ne quitte la cour que par le quai. */
function fence(x0:number, z0:number, x1:number, z1:number, y:number, base:number):void {
    const long = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0);
    kit.at((x0 + x1) / 2, y, (z0 + z1) / 2, yaw, () => {
        kit.box(VM.rubble, long, base, 0.42, 0, base / 2, 0);
        kit.box(VM.ashlar, long, 0.09, 0.54, 0, base + 0.04, 0);
        const n = Math.round(long / 2.2);
        for (let i = 0; i <= n; i++) kit.box(VM.beam, 0.15, 1.15 + rand() * 0.15, 0.13, -long / 2 + long * i / n, base + 0.55, 0, 0, rand() * 0.3, (rand() - 0.5) * 0.08);
        for (let i = 0; i < n; i++) for (const h of [0.3, 0.62, 0.94]) {
            if( rand() < 0.1 ) continue;                                       // Lisse arrachée
            kit.box(VM.larch, long / n + 0.2, 0.11, 0.05, -long / 2 + long * (i + 0.5) / n, base + h, -0.09, 0, 0, (rand() - 0.5) * 0.05);
        }
        for (let i = 0; i < n; i++) if( rand() < 0.45 ) kit.box(VM.snow, 0.7 + rand() * 1.1, 0.09, 0.36, -long / 2 + long * (i + 0.5) / n, base + 0.12, 0.04);
        kit.solid(long, 5, 0.4, 0, 2.5, 0);
    });
}
const GATE = HALL.TRACK_OPENING_W / 2;
fence(HALL.X_MAX, HALL.Z_START, HALL.X_MAX, HALL.Z_END, H, 0.75);
fence(GATE + 0.6, HALL.Z_END, HALL.X_MAX, HALL.Z_END, H, 0.3);
fence(HALL.X_MIN, HALL.Z_START, HALL.X_MIN, HALL.Z_END, H, 0.3);
fence(HALL.X_MIN, HALL.Z_END, -GATE - 0.6, HALL.Z_END, H, 0.3);
// Mur du fond, dans le prolongement du bâtiment du quai : plein, c'est lui qui retient le talus
kit.box(VM.rubble, HALL.X_MAX - PLATFORM.BACK_X + 0.4, 2.3, 0.45, (PLATFORM.BACK_X + HALL.X_MAX) / 2, H + 1.15, HALL.Z_START - 0.2);
kit.box(VM.ashlar, HALL.X_MAX - PLATFORM.BACK_X + 0.5, 0.12, 0.62, (PLATFORM.BACK_X + HALL.X_MAX) / 2, H + 2.35, HALL.Z_START - 0.2);
kit.solid(HALL.X_MAX - PLATFORM.BACK_X + 0.4, 6, 0.45, (PLATFORM.BACK_X + HALL.X_MAX) / 2, H + 3, HALL.Z_START - 0.2);

// ABRI de la voie 8, sur le quai d'en face : trois parois de planches et un toit à un pan
kit.at(-7, H, 57, -WEST, () => { // Ouvert vers la voie (+X)
    kit.box(VM.larch, 5, 2.3, 0.08, 0, 1.15, 0.7);
    for (const s of [-1, 1]) { kit.box(VM.larch, 0.08, 2.3, 1.4, s * 2.46, 1.15, 0); kit.box(VM.beam, 0.14, 2.6, 0.14, s * 2.42, 1.3, -0.72); }
    kit.box(VM.slate, 5.7, 0.1, 2.3, 0, 2.55, -0.05, -0.14);
    kit.box(VM.snow, 5.2, 0.14, 1.5, 0, 2.62, 0.3, -0.14);
    kit.box(VM.oak, 4.2, 0.07, 0.42, 0, 0.45, 0.4);
    for (const s of [-1.7, 0, 1.7]) kit.box(VM.beam, 0.08, 0.44, 0.36, s, 0.22, 0.4);
});

// CONGÈRES : vieille neige tassée à l'ombre des murs et au pied des toits (sans collision, on marche dedans)
const drift = (x:number, y:number, z:number, a:number, b:number, h:number) => kit.loft(VM.snow, ([
   
    { at:[x, y - 0.05, z], a, b }, { at:[x + 0.05, y + h * 0.45, z], a:a * 0.86, b:b * 0.82 }, { at:[x, y + h * 0.82, z + 0.05], a:a * 0.55, b:b * 0.5 }, { at:[x, y + h, z], a:a * 0.15, b:b * 0.15 },
] as Ring[]).map((ring, i) => ({ ...ring, fold:0.16 - i * 0.03 })), "xz", 26, 5);
for (const [x, z, a, b, h] of [[25, 50, 0.8, 3.4, 0.55], [25.1, 60.5, 0.7, 4, 0.7], [17, 66.6, 3.6, 0.9, 0.5], [23, 78.6, 2.8, 1.1, 0.5], [12, 79, 2.4, 0.7, 0.35], [24.6, 32.4, 1.9, 1.5, 0.5], [12.5, 30.9, 1.6, 0.6, 0.32], [22.6, 46, 1.1, 0.6, 0.3]])
    drift(x, H, z, a, b, h);
for (const [z, b] of [[33.5, 1.6], [44, 2.4], [51.5, 1.8], [64, 2.6], [73.5, 3]]) drift(-7.3, H, z, 0.6, b, 0.34);

/* ===================== PORTIQUE au-dessus de la voie ===================== */
/* Deux pylônes en treillis et une poutre : il porte le panneau rouge et la balise, visibles de tout le quai. */
const GX = CHALET.GANTRY.HALF, GY = CHALET.GANTRY.Y, GZ = HALL.Z_END + 0.25;
for (const s of [-1, 1]) kit.at(s * GX, 0, GZ, 0, () => {
    for (const dx of [-0.22, 0.22]) kit.box(VM.iron, 0.1, GY + 0.9, 0.1, dx, (GY + 0.9) / 2, 0);
    for (let y = 1.3, k = 0; y < GY; y += 0.62, k++) kit.box(VM.iron, 0.05, 0.76, 0.05, 0, y + 0.3, 0, 0, 0, k % 2 ? 0.62 : -0.62);
    kit.box(VM.slabs, 0.95, H + 0.35, 0.8, 0, (H + 0.35) / 2, 0);
});
for (const y of [GY - 0.75, GY + 0.75]) kit.box(VM.iron, GX * 2 + 0.6, 0.12, 0.12, 0, y, GZ);
for (let x = -GX + 0.4, k = 0; x < GX - 0.2; x += 0.95, k++) kit.box(VM.iron, 0.05, 1.75, 0.05, x + 0.35, GY, GZ, 0, 0, k % 2 ? 0.55 : -0.55);

/* ===================== LAMPADAIRE de la cour (sa lumière : lights.ts) ===================== */
const { LAMP } = CHALET;
kit.cylinder(VM.beam, 0.17, 0.24, LAMP.Y - H + 0.5, LAMP.X + 0.75, H + (LAMP.Y - H + 0.5) / 2, LAMP.Z, 9);
kit.box(VM.beam, 1.05, 0.11, 0.11, LAMP.X + 0.3, LAMP.Y + 0.42, LAMP.Z);
kit.box(VM.beam, 0.75, 0.09, 0.09, LAMP.X + 0.48, LAMP.Y + 0.12, LAMP.Z, 0, 0, -0.75);
kit.solid(0.26, 3, 0.26, LAMP.X + 0.75, H + 1.5, LAMP.Z);
kit.bake();

/* ===================== VÉGÉTATION ===================== */
weeds("chalet.weeds", "hall", [
    ...patch(70, 24.6, 25.6, 31, 79, H, 0.4, 1.1), ...patch(60, 4, 25, 77, 79.4, H, 0.4, 1.1), ...patch(90, -2, 2, 47, 79, 0, 0.4, 0.9),
    ...patch(70, 11, 25, 31, 44.5, H, 0.25, 0.65), ...patch(50, 11, 25, 67, 77, H, 0.25, 0.65), ...patch(40, -7.7, -6.6, 31, 79, H, 0.35, 0.9),
]);
// Sapins : le chalet est à la lisière de la forêt, derrière la cour et derrière le quai d'en face
firs("chalet.firs", [
    ...Array.from({ length:44 }, ():[number, number, number, number] => [28 + rand() * 13, -0.3, 27 + rand() * 60, 0.7 + rand() * 0.8]),
    ...Array.from({ length:30 }, ():[number, number, number, number] => [-11 - rand() * 14, -0.3, 34 + rand() * 46, 0.65 + rand() * 0.7]),
]);
