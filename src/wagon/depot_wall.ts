// src/wagon/depot_wall.ts
import { MeshBuilder, Vector3 } from "@babylonjs/core";
import { STATION } from "./config.ts";
import { createSign } from "./signage.ts";
import { sprayTag } from "./spray.ts";
import { MATERIALS } from "./materials.ts";
import { scene } from "./base.ts";
import { addToZones } from "./zones.ts";
import { createMemorialSet } from "./memorial.ts";
import { drawFace, type FaceId } from "./faces.ts";
import { Kit } from "./build_kit.ts";
import { VM } from "./village_materials.ts";

/*
    Salle des machines (dépôt technique) : le mur de l'équipe et les mots du problème.

    - un grand panneau de liège porte les photos de l'équipe de maintenance. L'une d'elles est
      entourée au marqueur rouge, avec trois traits (les trois signalements) : c'est celle qui a
      prévenu. Deux autres sont rayées au feutre. Rien ne dit ce qui est arrivé aux autres : le
      voyageur ne doit pas comprendre avant la fin ;
    - sur le mur, des mots peints à la main : FREINS, SIGNALÉ x3, REPORTÉ, APRÈS LE WEEK-END.

    Les panneaux sont légèrement émissifs : lisibles de nuit sans ajouter de lumière (la zone
    « depot » garde donc le même nombre de lumières).
*/

const { PLATFORM, DEPOT } = STATION; // PLATFORM.HEIGHT : niveau du quai ; DEPOT.Z_MIN : mur sud
const HY   = PLATFORM.HEIGHT;
const HAND = `"Segoe Print", "Comic Sans MS", cursive`;
const WALL_Z = DEPOT.Z_MIN + 0.04; // Juste devant la face intérieure du mur sud (qui s'arrête à z = Z_MIN)

// Les huit agents du dépôt : nom et portrait (faces.ts)
const TEAM:[name:string, face:FaceId][] = [
    ["R. Garnier", "garnier"], ["S. Okafor", "okafor"], ["M. Lefèvre", "lefevre"], ["T. Haddad", "haddad"],
    ["A. Bernard", "bernard"], ["L. Moreau", "moreau"], ["J. Petit",   "petit"],   ["C. Roux",   "roux"],
];
const WHO_WARNED = 4; // A. Bernard : celle ou celui qui a prévenu (entourée en rouge)
const SCRATCHED  = [2, 6]; // Photos rayées au feutre

/**
 * Dessine le mur de photos dans un canvas de taille (w, h). Réutilisé pour le panneau du mur et
 * pour le document que le voyageur tient en main (hands.ts), d'où la taille en paramètre.
 */
export function drawTeamWall(ctx:CanvasRenderingContext2D, w:number, h:number):void {
    // Liège : fond brun avec un peu de grain
    ctx.fillStyle = "#6b5236";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
        ctx.fillStyle = i % 2 ? "rgba(40,28,16,0.22)" : "rgba(160,125,80,0.18)";
        ctx.fillRect((i * 97 % w), (i * 53 % h), 3, 2);
    }
    // Bandeau de titre
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, w, h * 0.13);
    ctx.fillStyle = "#F8FAFC";
    ctx.font      = `700 ${h * 0.075}px "Segoe UI", Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText("ÉQUIPE DE MAINTENANCE - DÉPÔT VALMONT", w / 2, h * 0.095, w * 0.94);

    // Grille de 4 colonnes sur 2 lignes de photos
    const cols = 4, cellW = w / cols, cellH = (h * 0.87) / 2;
    TEAM.forEach(([name, face], i) => {
        const cx = (i % cols) * cellW + cellW / 2;
        const top = h * 0.15 + Math.floor(i / cols) * cellH;
        const pw = cellW * 0.66, ph = cellH * 0.72;
        const y = top + cellH * 0.05;
        // Cadre blanc (tirage papier) légèrement penché
        ctx.save();
        ctx.translate(cx, y + ph / 2);
        ctx.rotate(((i * 37) % 7 - 3) * 0.012);
        ctx.fillStyle = "#e9e6dc";
        ctx.fillRect(-pw / 2 - 6, -ph / 2 - 6, pw + 12, ph + 34);
        drawFace(ctx, face, -pw / 2, -ph / 2, pw, ph, "faded"); // Portrait aux couleurs passées
        // Nom manuscrit sous la photo
        ctx.fillStyle = "#1f2937";
        ctx.font      = `600 ${ph * 0.12}px ${HAND}`;
        ctx.fillText(name, 0, ph / 2 + 22, pw);
        ctx.restore();
        // Visage rayé au feutre noir
        if( SCRATCHED.includes(i) ) {
            ctx.strokeStyle = "#0b0b0b";
            ctx.lineWidth   = Math.max(3, h * 0.012);
            for (let k = 0; k < 5; k++) {
                ctx.beginPath();
                ctx.moveTo(cx - pw * 0.25, y + ph * (0.2 + k * 0.1));
                ctx.lineTo(cx + pw * 0.25, y + ph * (0.3 + k * 0.1));
                ctx.stroke();
            }
        }
        // Celle ou celui qui a prévenu : cercle rouge, trois traits, mot manuscrit
        if( i === WHO_WARNED ) {
            ctx.strokeStyle = "#dc2626";
            ctx.lineWidth   = Math.max(3, h * 0.014);
            ctx.beginPath(); ctx.ellipse(cx, y + ph * 0.5, pw * 0.62, ph * 0.74, -0.06, 0, Math.PI * 2); ctx.stroke();
            for (let k = 0; k < 3; k++) {
                ctx.beginPath();
                ctx.moveTo(cx + pw * 0.58 + k * 11, y + ph * 0.05);
                ctx.lineTo(cx + pw * 0.58 + k * 11, y + ph * 0.3);
                ctx.stroke();
            }
            ctx.fillStyle = "#dc2626";
            ctx.font      = `700 ${ph * 0.15}px ${HAND}`;
            ctx.fillText("a prévenu", cx, y + ph + 54, pw * 1.2);
        }
    });
}

/* PANNEAU DU MUR : grand format sur le mur sud, face à la halte (le plan regarde vers -Z, π le retourne) */
const BOARD = new Vector3(49, HY + 2.3, WALL_Z); // Centré sur le petit quai de la halte (x 38 à 58)
const board = createSign("depotWall.photos", {
    width:6.4, height:2.6, background:"#6b5236", lines:[], emissive:true, glow:0.62, resolution:240,
    decorate:drawTeamWall,
});
board.position   = BOARD;
board.rotation.y = Math.PI;
board.isPickable = false;
// Cadre en bois fin autour du panneau (un pavé légèrement plus grand, derrière)
const frame = MeshBuilder.CreateBox("depotWall.frame", { width:6.6, height:2.8, depth:0.03 }, scene);
frame.position   = new Vector3(BOARD.x, BOARD.y, WALL_Z - 0.02); // Derrière le panneau
frame.material   = MATERIALS.steelPlain;
frame.isPickable = false;
addToZones(frame, ["depot"]);

// Pour interactions.ts : zone de visée du mur (examiner une photo)
export const teamWallPosition = new Vector3(BOARD.x, HY + 1.7, WALL_Z + 0.9);
export const teamWallMeshes   = [board];

/* MOTS PEINTS : le problème en quelques mots, de part et d'autre du panneau */
const WORDS:[text:string, x:number, y:number, width:number, height:number, color:string][] = [
    ["FREINS",             41.4, HY + 3.6, 3.4, 1.5,  "#e5383b"],
    ["SIGNALÉ x3",         41.6, HY + 2.0, 4.0, 1.3,  "#dbe4ee"],
    ["REPORTÉ",            55.4, HY + 3.7, 3.6, 1.4,  "#f59e0b"],
    ["APRÈS LE\nWEEK-END", 55.4, HY + 2.0, 3.4, 1.9,  "#dbe4ee"],
];
WORDS.forEach(([text, x, y, width, height, color], i) =>
    sprayTag(`depotWall.word.${i}`, "depot", text, width, height, color, new Vector3(x, y, WALL_Z), Math.PI, { glow:0.14 }));

/* ========================================================================== */
/* MUR DES VICTIMES DE L'ACCIDENT DU 8 NOVEMBRE 2024                           */
/* ========================================================================== */
/*
    À l'est du mur de l'équipe, un second panneau rend hommage aux voyageurs de la voiture 6 morts
    lors du premier accident de la rame 8847 : six portraits en noir et blanc, un ruban noir, des
    bougies et des bouquets au pied du mur. Ce sont les victimes de 2024, jamais le voyageur de ce
    soir : rien n'y dit ce qui l'attend (il doit comprendre seulement à la fin). Portraits de synthèse
    (faces.ts), légèrement émissif comme les autres panneaux.
*/
const VICTIMS:[name:string, face:FaceId][] = [
    ["É. Vasseur", "vasseur"], ["M. Dubois", "dubois"], ["N. Fontaine", "fontaine"],
    ["H. Marchand", "marchand"], ["Y. Perrin", "perrin"], ["C. Lemaire", "lemaire"],
];
function drawVictims(ctx:CanvasRenderingContext2D, w:number, h:number):void {
    ctx.fillStyle = "#101826";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#e5e7eb";
    ctx.textAlign = "center";
    ctx.font = `700 ${h * 0.085}px sans-serif`;
    ctx.fillText("EN MÉMOIRE", w / 2, h * 0.11);
    ctx.font = `500 ${h * 0.055}px sans-serif`;
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("Accident du 8 novembre 2024 - Rame 8847, voiture 6", w / 2, h * 0.18, w * 0.94);
    // Six portraits en noir et blanc, deux rangées de trois
    const cols = 3, cellW = w / cols, cellH = (h - h * 0.22) / 2;
    VICTIMS.forEach(([name, face], i) => {
        const x = (i % cols) * cellW + cellW / 2, y = h * 0.22 + Math.floor(i / cols) * cellH;
        const pw = cellW * 0.62, ph = cellH * 0.66;
        ctx.fillStyle = "#d4d4d4"; ctx.fillRect(x - pw / 2 - 4, y + 4, pw + 8, ph + 8);     // Cadre blanc de la photo
        drawFace(ctx, face, x - pw / 2, y + 8, pw, ph);                                      // Portrait en noir et blanc
        ctx.fillStyle = "#e5e7eb";
        ctx.font = `600 ${h * 0.052}px sans-serif`;
        ctx.fillText(name, x, y + ph + h * 0.075, cellW * 0.9);
    });
    // Ruban noir dans le coin supérieur gauche
    ctx.fillStyle = "#000";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w * 0.13, 0); ctx.lineTo(0, w * 0.13); ctx.fill();
}
const victimsBoard = createSign("depotWall.victims", {
    width:3.4, height:2.2, background:"#101826", lines:[], emissive:true, glow:0.6, resolution:260, decorate:drawVictims,
});
victimsBoard.position   = new Vector3(63.4, HY + 2.3, WALL_Z);
victimsBoard.rotation.y = Math.PI;
victimsBoard.isPickable = false;
// Cadre noir
const victimsFrame = MeshBuilder.CreateBox("depotWall.victims.frame", { width:3.6, height:2.4, depth:0.03 }, scene);
victimsFrame.position   = new Vector3(63.4, HY + 2.3, WALL_Z - 0.02);
victimsFrame.material   = MATERIALS.steelPlain;
victimsFrame.isPickable = false;
addToZones(victimsFrame, ["depot"]);
// Bougies et bouquets au pied du mur (un modèle par zone : celui du dépôt)
// Le sol est ici un mètre plus bas que le quai : une grande desserte d'atelier, couverte d'un drap, porte le tout
const altar = new Kit("depotWall.altar", "depot"), ALTAR = 0.9;
altar.box(VM.cloth, 4.6, 0.035, 1.2, 63.4, ALTAR - 0.018, WALL_Z + 0.68);
altar.box(VM.cloth, 4.6, 0.34, 0.02, 63.4, ALTAR - 0.2, WALL_Z + 1.28, -0.03);
for (const x of [61.2, 63.4, 65.6]) for (const z of [0.16, 1.18]) altar.box(VM.beam, 0.09, ALTAR - 0.04, 0.09, x, ALTAR / 2, WALL_Z + z);
altar.box(VM.planks, 4.5, 0.05, 1.1, 63.4, 0.3, WALL_Z + 0.67);
altar.solid(4.6, ALTAR, 1.2, 63.4, ALTAR / 2, WALL_Z + 0.68);
altar.bake();
const victimsMemorial = createMemorialSet("depotWall.memorial", "depot");
for (let i = 0; i < 9; i++) victimsMemorial.candle(new Vector3(61.6 + i * 0.42, ALTAR, WALL_Z + 0.3 + (i % 2) * 0.22), i % 2 === 0, 1);
for (const [x, yaw] of [[62.2, 0.2], [64.1, -0.3], [64.9, 0.1]] as const) victimsMemorial.bouquet(new Vector3(x, ALTAR, WALL_Z + 0.85), yaw);
