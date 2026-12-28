// src/wagon/posters.ts
import { Color3, type StandardMaterial, Vector3 } from "@babylonjs/core";
import { STATION } from "./config.ts";
import { drawFace, type FaceId } from "./faces.ts";
import { seededRandom } from "./materials.ts";
import { createSign } from "./signage.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    AFFICHES DÉCHIRÉES : avis de recherche avec portrait, fête du village, réclame de la ligne, avis de
    fermeture. Tout est dessiné dans un canvas, puis abîmé par tear() :

      1. salissures, coulures de pluie, plis (une ligne sombre doublée d'une ligne claire) ;
      2. languettes arrachées en surface : la fibre blanche du papier apparaît ;
      3. contour déchiré : on calcule un polygone irrégulier avec de grandes morsures, on souligne son
         bord d'une tranche de papier claire, puis on efface tout ce qui dépasse.

    Le matériau est éclairé par la zone et découpé par sa transparence (option cutout de signage.ts).
*/

type Ctx = CanvasRenderingContext2D;
type Rand = () => number;
type Draw = (ctx:Ctx, w:number, h:number) => void;
// Morsure dans le bord : côté (0 haut, 1 droite, 2 bas, 3 gauche), position, demi-largeur et profondeur (0 à 1)
type Bite = [side:0 | 1 | 2 | 3, at:number, width:number, depth:number];
// Languette arrachée en surface : départ (x, y), longueur, largeur, angle
type Strip = [x:number, y:number, length:number, width:number, angle:number];

const SERIF = "Georgia, 'Times New Roman', serif", SANS = `"Segoe UI", Arial, sans-serif`;

function text(ctx:Ctx, value:string, x:number, y:number, px:number, color:string, font = SANS, weight = 700, maxWidth?:number):void {
    ctx.font = `${weight} ${px}px ${font}`;
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(value, x, y, maxWidth);
}

// Languette arrachée : polygone effilé aux bords fibreux, avec l'ombre de l'épaisseur du papier
function peel(ctx:Ctx, rand:Rand, w:number, h:number, [x, y, length, width, angle]:Strip):void {
    ctx.save();
    ctx.translate(x * w, y * h);
    ctx.rotate(angle);
    const l = length * h, t = width * h, points:[number, number][] = [];
    for (let i = 0; i <= 22; i++) { const k = i / 22; points.push([k * l, -t * Math.pow(Math.sin(Math.PI * (0.08 + k * 0.92)), 0.7) * (0.75 + rand() * 0.4)]); }
    for (let i = 22; i >= 0; i--) { const k = i / 22; points.push([k * l, t * 0.8 * Math.pow(Math.sin(Math.PI * (0.08 + k * 0.92)), 0.7) * (0.75 + rand() * 0.4)]); }
    const shape = (grow:number) => { ctx.beginPath(); for (const [px, py] of points) ctx.lineTo(px, py * grow); ctx.closePath(); };
    shape(1.12); ctx.fillStyle = "rgba(30,24,16,0.4)"; ctx.fill();
    shape(1); ctx.fillStyle = "#d3cab4"; ctx.fill(); ctx.clip();
    for (let i = 0; i < 420; i++) { // Fibres du papier
        ctx.fillStyle = rand() < 0.5 ? "rgba(255,252,240,0.5)" : "rgba(120,104,78,0.28)";
        ctx.fillRect(rand() * l, (rand() - 0.5) * 2.4 * t, 4 + rand() * 16, 1.2);
    }
    ctx.restore();
}

export function tear(seed:number, bites:Bite[], strips:Strip[] = []):Draw {
    return (ctx, w, h) => {
        const rand = seededRandom(seed);
        ctx.save();
        // 1. Jaunissement vers les bords, poussière, coulures, plis
        const age = ctx.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, h * 0.7);
        age.addColorStop(0, "rgba(120,90,45,0)"); age.addColorStop(1, "rgba(82,58,26,0.5)");
        ctx.fillStyle = age; ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 1500; i++) {
            ctx.fillStyle = rand() < 0.65 ? `rgba(48,36,20,${rand() * 0.4})` : `rgba(255,250,235,${rand() * 0.35})`;
            const r = 0.6 + rand() * (rand() < 0.03 ? 5 : 1.6);
            ctx.fillRect(rand() * w, rand() * h, r, r);
        }
        for (let i = 0; i < 16; i++) {
            const y0 = rand() * h * 0.6, length = h * (0.15 + rand() * 0.5), g = ctx.createLinearGradient(0, y0, 0, y0 + length);
            g.addColorStop(0, "rgba(60,44,22,0)"); g.addColorStop(0.3, "rgba(60,44,22,0.22)"); g.addColorStop(1, "rgba(60,44,22,0)");
            ctx.fillStyle = g; ctx.fillRect(rand() * w, y0, 1 + rand() * 7, length);
        }
        for (const [x0, y0, x1, y1] of [[0, 0.5, 1, 0.485], [0.5, 0, 0.51, 1], [0, 0.2 + rand() * 0.1, 1, 0.3]]) for (const [shift, color] of [[0, "rgba(40,28,14,0.3)"], [2, "rgba(255,252,240,0.32)"]] as const) {
            ctx.strokeStyle = color; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.moveTo(x0 * w, y0 * h + shift); ctx.lineTo(x1 * w + shift, y1 * h + shift); ctx.stroke();
        }
        // 2. Languettes arrachées
        for (const strip of strips) peel(ctx, rand, w, h, strip);
        // 3. Contour : distance rentrée vers l'intérieur en chaque point du bord
        const outline:[number, number][] = [], n = 90;
        for (let side = 0 as 0 | 1 | 2 | 3; side < 4; side++) for (let i = 0; i < n; i++) {
            const u = i / n;
            let inward = 0.006 + rand() * 0.012 + Math.max(0, Math.sin(u * 23 + side * 2 + seed) - 0.7) * 0.03;
            for (const [s, at, width, depth] of bites) if( s === side ) {
                const d = Math.abs(u - at) / width;
                if( d < 1 ) inward = Math.max(inward, depth * (1 - d * d) * (0.82 + rand() * 0.24));
            }
            const p = side === 0 ? [u, inward] : side === 1 ? [1 - inward, u] : side === 2 ? [1 - u, 1 - inward] : [inward, 1 - u];
            outline.push([p[0] * w, p[1] * h]);
        }
        const trace = () => { ctx.beginPath(); for (const [px, py] of outline) ctx.lineTo(px, py); ctx.closePath(); };
        ctx.lineJoin = "round";
        for (const [width, color] of [[w * 0.05, "rgba(40,30,16,0.28)"], [w * 0.026, "#ddd5c1"]] as const) { trace(); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(); }
        ctx.globalCompositeOperation = "destination-in"; // Ne garde que l'intérieur du contour
        ctx.fillStyle = "#000"; trace(); ctx.fill();
        ctx.restore();
    };
}

/* ===================== MODÈLES D'AFFICHES ===================== */

// Avis de recherche : grand portrait, nom, dernières nouvelles, languettes de téléphone au pied
export function missing(face:FaceId, name:string, lines:string[], seed:number):Draw {
    return (ctx, w, h) => {
        ctx.fillStyle = "#e8e2d0"; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#8d1717"; ctx.fillRect(0, 0, w, h * 0.13);
        text(ctx, "AVIS DE RECHERCHE", w / 2, h * 0.068, h * 0.07, "#f4eedd", SANS, 800, w * 0.92);
        ctx.fillStyle = "#1b1b1d"; ctx.fillRect(w * 0.13, h * 0.16, w * 0.74, h * 0.46);
        drawFace(ctx, face, w * 0.14, h * 0.166, w * 0.72, h * 0.448);
        text(ctx, name, w / 2, h * 0.665, h * 0.06, "#17181b", SERIF, 700, w * 0.9);
        lines.forEach((line, i) => text(ctx, line, w / 2, h * (0.725 + i * 0.043), h * 0.033, "#2a2b30", SANS, 500, w * 0.9));
        const rand = seededRandom(seed); // Languettes à emporter : plusieurs ont déjà été arrachées
        ctx.strokeStyle = "rgba(20,20,20,0.6)"; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, h * 0.89); ctx.lineTo(w, h * 0.89); ctx.stroke();
        for (let i = 0; i < 9; i++) {
            const x = i * w / 9;
            if( rand() < 0.4 ) { ctx.clearRect(x, h * 0.893, w / 9 - 1, h * 0.2); continue; }
            ctx.beginPath(); ctx.moveTo(x, h * 0.89); ctx.lineTo(x, h); ctx.stroke();
            ctx.save(); ctx.translate(x + w / 18, h * 0.945); ctx.rotate(-Math.PI / 2);
            text(ctx, "04 00 88 47 42", 0, 0, h * 0.017, "#17181b", SANS, 600); ctx.restore();
        }
    };
}
// Chaîne de montagnes au trait : `base` hauteur moyenne, `amp` amplitude
function ridge(ctx:Ctx, w:number, h:number, base:number, amp:number, phase:number, color:string):void {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(0, h);
    for (let i = 0; i <= 40; i++) { const x = i / 40; ctx.lineTo(x * w, h * (base - amp * Math.abs(Math.sin(x * 5 + phase)) - amp * 0.4 * Math.abs(Math.sin(x * 13 + phase * 2)))); }
    ctx.lineTo(w, h); ctx.fill();
}
// Réclame ancienne : le viaduc, la rame, les montagnes
const travel:Draw = (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.7);
    sky.addColorStop(0, "#2f5f6d"); sky.addColorStop(0.6, "#d8a45c"); sky.addColorStop(1, "#e9cf96");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f3dfae"; ctx.beginPath(); ctx.arc(w * 0.7, h * 0.34, w * 0.11, 0, Math.PI * 2); ctx.fill();
    ridge(ctx, w, h, 0.56, 0.2, 0.6, "#5f7f86"); ridge(ctx, w, h, 0.66, 0.14, 2.1, "#33535a"); ridge(ctx, w, h, 0.82, 0.06, 4, "#1d3634");
    ctx.fillStyle = "#c9b38a"; ctx.fillRect(0, h * 0.6, w, h * 0.022); // Viaduc à arches
    for (let i = 0; i < 7; i++) { ctx.fillRect(w * (0.03 + i * 0.155), h * 0.6, w * 0.03, h * 0.2); }
    ctx.fillStyle = "#8d1f1f"; ctx.fillRect(w * 0.12, h * 0.556, w * 0.62, h * 0.044);
    ctx.fillStyle = "#f1e2b8"; for (let i = 0; i < 9; i++) ctx.fillRect(w * (0.15 + i * 0.064), h * 0.565, w * 0.04, h * 0.018);
    text(ctx, "VALMONT", w / 2, h * 0.1, h * 0.12, "#f6ebca", SERIF, 700, w * 0.92);
    text(ctx, "par le viaduc de Morvan", w / 2, h * 0.185, h * 0.04, "#f6ebca", SERIF, 400, w * 0.9);
    text(ctx, "L'air pur à deux heures de la ville", w / 2, h * 0.93, h * 0.038, "#f1e2b8", SANS, 600, w * 0.9);
};
const feast:Draw = (ctx, w, h) => {
    ctx.fillStyle = "#e2c878"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#a33222";
    for (let i = 0; i < 24; i++) { ctx.beginPath(); ctx.moveTo(w / 2, h * 0.42); ctx.arc(w / 2, h * 0.42, h, i / 24 * Math.PI * 2, (i + 0.5) / 24 * Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#f3e7c2"; ctx.beginPath(); ctx.arc(w / 2, h * 0.42, w * 0.4, 0, Math.PI * 2); ctx.fill();
    text(ctx, "FÊTE", w / 2, h * 0.32, h * 0.13, "#7d1f16", SERIF, 700);
    text(ctx, "DU VILLAGE", w / 2, h * 0.43, h * 0.06, "#24405a", SERIF, 700, w * 0.7);
    text(ctx, "bal - buvette - tombola", w / 2, h * 0.51, h * 0.032, "#24405a", SANS, 600, w * 0.7);
    ctx.fillStyle = "#24405a"; ctx.fillRect(0, h * 0.77, w, h * 0.17);
    text(ctx, "SAMEDI 9 NOVEMBRE 2024", w / 2, h * 0.83, h * 0.052, "#f3e7c2", SANS, 800, w * 0.92);
    text(ctx, "place de la Fontaine - annulée", w / 2, h * 0.893, h * 0.034, "#f3e7c2", SANS, 600, w * 0.9);
};
const save:Draw = (ctx, w, h) => {
    ctx.fillStyle = "#efe7d2"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#b3261e"; ctx.fillRect(0, h * 0.2, w, h * 0.4);
    text(ctx, "HABITANTS DE VALMONT", w / 2, h * 0.1, h * 0.052, "#17181b", SANS, 800, w * 0.92);
    text(ctx, "SAUVONS", w / 2, h * 0.31, h * 0.14, "#fbf3df", SANS, 900, w * 0.9);
    text(ctx, "NOTRE GARE", w / 2, h * 0.47, h * 0.12, "#fbf3df", SANS, 900, w * 0.9);
    ["Des freins contrôlés,", "pas une ligne supprimée.", "Réunion à l'école, 20 h 30"].forEach((line, i) => text(ctx, line, w / 2, h * (0.69 + i * 0.07), h * 0.046, "#17181b", SANS, i === 2 ? 800 : 600, w * 0.9));
};
const closed:Draw = (ctx, w, h) => {
    ctx.fillStyle = "#ddd9cc"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#14233f"; ctx.fillRect(0, 0, w, h * 0.16);
    text(ctx, "AVIS AUX VOYAGEURS", w / 2, h * 0.082, h * 0.062, "#f2efe4", SANS, 800, w * 0.92);
    ["À compter du 9 novembre 2024,", "la ligne Valmont est fermée.", "", "Cause : accident du 8 novembre,", "rame 8847, voiture 6.", "", "Aucun train ne circulera."].forEach((line, i) =>
        text(ctx, line, w / 2, h * (0.28 + i * 0.075), h * 0.045, "#1c1d22", SANS, i > 5 ? 800 : 500, w * 0.88));
    ctx.save(); ctx.translate(w * 0.72, h * 0.87); ctx.rotate(-0.24); ctx.strokeStyle = "rgba(160,28,24,0.75)"; ctx.lineWidth = h * 0.008;
    ctx.strokeRect(-w * 0.2, -h * 0.04, w * 0.4, h * 0.08); text(ctx, "DÉFINITIF", 0, 0, h * 0.05, "rgba(160,28,24,0.8)", SANS, 900); ctx.restore();
};

/* ===================== COLLAGE SUR UN MUR ===================== */

/** Colle une affiche : `draw` la dessine, `damage` la déchire. Le plan regarde −Z à yaw 0 (voir signage.ts). */
export function paste(name:string, zone:ZoneName, position:Vector3, yaw:number, draw:Draw, damage:Draw, width = 0.95, tilt = 0):void {
    const poster = createSign(`poster.${name}`, {
        width, height:width * 1.4, background:"#e8e2d0", lines:[], cutout:true, resolution:560 / width,
        decorate:(ctx, w, h) => { draw(ctx, w, h); damage(ctx, w, h); },
    });
    // Papier éclairé par la zone, avec une faible clarté propre : lisible la nuit, jamais lumineux
    (poster.material as StandardMaterial).emissiveColor = new Color3(0.26, 0.25, 0.24);
    (poster.material as StandardMaterial).specularColor = Color3.Black();
    poster.position.copyFrom(position);
    poster.rotation.set(0, yaw, tilt);
    poster.isPickable = false;
    addToZones(poster, [zone]);
}

const WEST = Math.PI / 2, EAST = -Math.PI / 2; // Côté VERS lequel l'affiche regarde
const wall = STATION.PLATFORM.BACK_X - 0.05, quay = STATION.PLATFORM.HEIGHT + 1.9;
const p = (x:number, y:number, z:number) => new Vector3(x, y, z);

const elise = missing("vasseur",  "Élise Vasseur, 71 ans", ["Montée dans le train 8847", "le 8 novembre 2024, voiture 6.", "Sa famille l'attend toujours."], 3);
const yann  = missing("perrin",   "Yann Perrin, 23 ans",   ["Vu pour la dernière fois à bord", "du 8847, le 8 novembre 2024.", "Voiture 6. Il devait appeler."], 7);
const nina  = missing("fontaine", "Nina Fontaine, 34 ans", ["Sans nouvelles depuis", "le 8 novembre 2024, 23:47.", "Merci d'appeler, même la nuit."], 12);

// Façade de la gare, le long du quai
paste("quai.elise",  "quai", p(wall, quay, -27.6),        WEST, elise,  tear(11, [[1, 0.1, 0.16, 0.3], [2, 0.2, 0.2, 0.09]], [[0.02, 0.8, 0.3, 0.02, -0.25]]), 0.92, 0.03);
paste("quai.travel", "quai", p(wall, quay + 0.05, -26.4), WEST, travel, tear(23, [[0, 0.85, 0.3, 0.24], [3, 0.5, 0.2, 0.3], [2, 0.6, 0.2, 0.12]], [[0.25, 0.36, 0.5, 0.045, 0.5]]), 1, -0.02);
paste("quai.closed", "quai", p(wall, quay, 1.4),          WEST, closed, tear(31, [[2, 0.85, 0.3, 0.26]], [[0.1, 0.6, 0.35, 0.03, 0.2]]), 0.92, 0.02);
paste("quai.nina",   "quai", p(wall, quay, 9.05),         WEST, nina,   tear(37, [[0, 0.1, 0.22, 0.18], [1, 0.75, 0.16, 0.22]], [[0.55, 0.72, 0.32, 0.022, 0.15]]), 0.9, -0.03);
// Palissade verte, face à la voie
paste("fence.save",  "quai", p(-8.84, 1.25, -21.95), EAST, save, tear(41, [[0, 0.2, 0.26, 0.2], [1, 0.55, 0.14, 0.34]], [[0.15, 0.55, 0.6, 0.04, -0.4]]), 0.95, 0.04);
paste("fence.yann",  "quai", p(-8.84, 1.2, -20.75),  EAST, yann, tear(43, [[2, 0.75, 0.26, 0.14], [3, 0.12, 0.16, 0.26]]), 0.9, -0.05);
paste("fence.feast", "quai", p(-8.84, 1.25, -11.6), EAST, feast, tear(47, [[1, 0.85, 0.24, 0.5], [0, 0.5, 0.12, 0.12]], [[0.05, 0.3, 0.42, 0.035, 0.7]]), 0.95, 0.03);
// Village : devanture du café, côté rue, et pignon de la boulangerie
paste("cafe.feast",  "village", p(-20.25, 1.7, -9.72), 0, feast, tear(53, [[2, 0.15, 0.2, 0.3], [1, 0.3, 0.12, 0.2]], [[0.4, 0.6, 0.4, 0.035, 0.9]]), 0.62, -0.03);
paste("cafe.elise",  "village", p(-17.7, 1.7, -9.72), 0, elise, tear(59, [[0, 0.9, 0.22, 0.2], [3, 0.8, 0.14, 0.24]]), 0.6, 0.05);
