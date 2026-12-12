// src/wagon/flashback.ts
import { hooksRenderLoop } from "./controls/refresh.ts";
import { isPlaying } from "./controls/mouse.ts";
import { isHolding } from "./hands.ts";
import { playBrake, playBreath, playHeartbeat, playMetalHit, playPresence } from "./audio.ts";

/*
    Flash-backs : de très courts souvenirs en première personne, déclenchés quand le voyageur lit
    une preuve clé (journal de 2024, rapport, post-it, billet de la place 42, photo de l'équipe).

    Ce n'est PAS un changement de caméra : la vue reste celle du joueur. Un calque (canvas 2D, dessiné
    en basse résolution puis agrandi, donc flou et granuleux comme un souvenir) se fond par-dessus
    l'image pendant quelques secondes, puis disparaît. Aucun texte important n'y figure, aucun
    écran d'accueil ou de pause n'apparaît, le jeu continue en direct et rien n'est bloqué.

    Le souvenir n'apparaît qu'une fois le document RANGÉ (hands.ts) : jamais deux calques superposés.

    Avec « réduire les animations » (prefers-reduced-motion), le souvenir est une image fixe qui
    apparaît et s'éteint en douceur : pas de clignotement.
*/

export type FlashbackId = "accident" | "freins" | "avertissement" | "place42" | "equipe";

const WIDTH = 384, HEIGHT = 216;       // Basse résolution volontaire : l'image est un souvenir flou
const DURATION = 3.4;                  // Durée totale d'un souvenir (s)
const FADE_IN = 0.4, FADE_OUT = 0.9;   // Entrée et sortie en fondu (s)
const MAX_OPACITY = 0.82;              // Le décor reste devinable derrière le souvenir
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Le calque est créé ici et inséré juste après le canvas 3D : tout le HUD reste au-dessus
const layer = document.createElement("canvas");
layer.id     = "flashback";
layer.width  = WIDTH;
layer.height = HEIGHT;
layer.setAttribute("aria-hidden", "true");
document.getElementById("renderCanvas")?.after(layer);
const ctx = layer.getContext("2d")!;

const seen = new Set<FlashbackId>(); // Chaque souvenir n'est montré qu'une fois
let current:FlashbackId | null = null;
let time = 0; // Temps écoulé depuis le début du souvenir en cours (s)

// Un souvenir est-il à l'écran ? (les frayeurs et l'ombre s'écartent pendant ce temps)
export function flashbackActive():boolean {
    return current !== null;
}

/* ===== DESSINS : un par souvenir, en aplats et en dégradés (aucune image externe) ===== */

// Fond commun : bleu nuit très sombre
function backdrop(color:string):void {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
}
// Halo coloré (gyrophare, lampe) : dégradé radial
function glow(x:number, y:number, radius:number, color:string, alpha:number):void {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, "rgba(0,0,0,0)");
    ctx.globalAlpha = alpha;
    ctx.fillStyle   = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
}
// Silhouette de voyageur debout (tête ovale + corps trapézoïdal)
function person(x:number, base:number, scale:number, color:string):void {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, base - 46 * scale, 6 * scale, 7 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 9 * scale, base - 36 * scale);
    ctx.lineTo(x + 9 * scale, base - 36 * scale);
    ctx.lineTo(x + 12 * scale, base);
    ctx.lineTo(x - 12 * scale, base);
    ctx.closePath();
    ctx.fill();
}

// 8 novembre 2024 : le quai, les gyrophares qui balaient la rame, des silhouettes immobiles
function drawAccident(t:number):void {
    backdrop("#050b14");
    const pulse = calm ? 0.5 : (Math.sin(t * 9) > 0 ? 1 : 0.25);
    glow(70, 60, 190, "#1d4ed8", 0.55 * pulse);
    glow(320, 70, 190, "#dc2626", 0.55 * (1.25 - pulse));
    // Rame : bande de vitres éclairées en haut de l'image
    ctx.fillStyle = "#101a28";
    ctx.fillRect(0, 20, WIDTH, 70);
    for (let x = 8; x < WIDTH; x += 46) {
        ctx.fillStyle = "#e8d9a8";
        ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 3 + x);
        ctx.fillRect(x, 34, 30, 34);
        ctx.globalAlpha = 1;
    }
    // Quai et silhouettes de ceux qui regardent
    ctx.fillStyle = "#0a111c";
    ctx.fillRect(0, 150, WIDTH, 66);
    [40, 92, 150, 214, 262, 330].forEach((x, i) => person(x, 196 + (i % 2) * 8, 1.1 + (i % 3) * 0.12, "#02060c"));
}
// Freinage : le couloir de la voiture 6, la lumière d'urgence rouge, les lueurs qui défilent
function drawBrake(t:number):void {
    backdrop("#080a10");
    const cx = WIDTH / 2, cy = HEIGHT * 0.46;
    // Perspective : plafond, plancher et deux rangées de sièges convergent vers le fond
    ctx.fillStyle = "#12161f";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(WIDTH, 0); ctx.lineTo(cx + 40, cy - 20); ctx.lineTo(cx - 40, cy - 20); ctx.fill();
    ctx.fillStyle = "#0b0d13";
    ctx.beginPath(); ctx.moveTo(0, HEIGHT); ctx.lineTo(WIDTH, HEIGHT); ctx.lineTo(cx + 40, cy + 26); ctx.lineTo(cx - 40, cy + 26); ctx.fill();
    for (const side of [-1, 1]) {
        ctx.fillStyle = "#1a2030";
        for (let k = 0; k < 5; k++) {
            const depth = 1 - k * 0.18;
            const w = 56 * depth, h = 90 * depth;
            ctx.fillRect(cx + side * (60 + 120 * depth) - w / 2, cy + 24 - h * 0.35, w, h);
        }
        // Vitres : traînées de lumière qui s'étirent (la vitesse)
        for (let k = 0; k < 6; k++) {
            const streak = ((t * (calm ? 0 : 160) + k * 70) % 260);
            ctx.fillStyle = "rgba(255,230,160,0.35)";
            ctx.fillRect(cx + side * (70 + streak * 0.9), cy - 52 + k * 5, 8 + streak * 0.25, 2);
        }
    }
    // Lumière d'urgence rouge qui pulse
    glow(cx, 6, 230, "#ef4444", calm ? 0.4 : 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 7)));
}
// Appels restés sans réponse : lampe d'atelier, téléphone, trois ondes, tampon « REPORTÉ »
function drawWarning(t:number):void {
    backdrop("#07090d");
    glow(120, 60, 200, "#f2d95c", 0.5);
    // Établi
    ctx.fillStyle = "#171c25";
    ctx.fillRect(0, 150, WIDTH, 66);
    // Téléphone et trois ondes (trois signalements)
    ctx.fillStyle = "#222a38";
    ctx.fillRect(70, 118, 60, 34);
    for (let k = 1; k <= 3; k++) {
        const appear = calm ? 1 : Math.min(1, Math.max(0, t * 1.2 - k * 0.35));
        ctx.strokeStyle = `rgba(242,217,92,${0.8 * appear})`;
        ctx.lineWidth   = 2;
        ctx.beginPath();
        ctx.arc(100, 118, 10 + k * 12, Math.PI * 1.2, Math.PI * 1.8);
        ctx.stroke();
    }
    // Feuille et tampon rouge
    ctx.fillStyle = "#c9c3b0";
    ctx.fillRect(210, 112, 120, 80);
    ctx.save();
    ctx.translate(270, 150);
    ctx.rotate(-0.18);
    ctx.strokeStyle = "#b91c1c";
    ctx.lineWidth   = 3;
    ctx.strokeRect(-48, -14, 96, 28);
    ctx.fillStyle    = "#b91c1c";
    ctx.font         = "700 18px sans-serif";
    ctx.textAlign    = "center";
    ctx.fillText("REPORTÉ", 0, 7);
    ctx.restore();
}
// Place 42 : le haut du siège, la vitre noire, l'heure qui ne bouge plus
function drawSeat(t:number):void {
    backdrop("#05070b");
    // Vitre : ciel noir et lueurs lointaines de la ville
    ctx.fillStyle = "#0b1320";
    ctx.fillRect(40, 20, 304, 100);
    for (let k = 0; k < 14; k++) {
        ctx.fillStyle = "rgba(255,214,140,0.6)";
        ctx.fillRect(48 + k * 21 + ((t * (calm ? 0 : 30)) % 21), 92 - (k * 7) % 22, 3, 3);
    }
    // Dossier du siège devant le regard
    ctx.fillStyle = "#1b2a44";
    ctx.beginPath();
    ctx.moveTo(60, HEIGHT); ctx.lineTo(80, 116); ctx.lineTo(304, 116); ctx.lineTo(324, HEIGHT); ctx.fill();
    ctx.fillStyle = "#e5e7eb";
    ctx.font      = "700 34px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("42", WIDTH / 2, 170);
    // Heure figée en bas à droite
    ctx.fillStyle = "#ef4444";
    ctx.font      = "700 18px monospace";
    ctx.textAlign = "right";
    if( calm || Math.sin(t * 5) > -0.6 ) ctx.fillText("23:47", WIDTH - 14, HEIGHT - 12);
}
// Visages de l'équipe : ovales pâles qui s'allument l'un après l'autre, le dernier détourné
function drawTeam(t:number):void {
    backdrop("#06080d");
    for (let k = 0; k < 4; k++) {
        const x = 62 + k * 86;
        const on = calm ? 1 : Math.min(1, Math.max(0, t * 1.6 - k * 0.5));
        ctx.globalAlpha = 0.85 * on;
        ctx.fillStyle = "#cdd5de";
        ctx.beginPath(); ctx.ellipse(x, 100, 26, 34, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#05070b";
        ctx.beginPath(); ctx.ellipse(x - 9, 94, 3.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x + 9, 94, 3.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
        // Épaules
        ctx.fillStyle = "#6b7788";
        ctx.fillRect(x - 38, 146, 76, 70);
        ctx.globalAlpha = 1;
    }
    glow(WIDTH / 2, 100, 260, "#dc2626", calm ? 0.12 : 0.1 + 0.08 * Math.sin(t * 4));
}
const DRAWINGS:Record<FlashbackId, (t:number) => void> = {
    accident: drawAccident, freins: drawBrake, avertissement: drawWarning, place42: drawSeat, equipe: drawTeam,
};
// Son du souvenir : bref et étouffé, toujours en Web Audio (voir audio.ts)
function sound(id:FlashbackId):void {
    if( id === "accident" )      { playBrake(); playHeartbeat(0.5); }
    else if( id === "freins" )   { playBrake(); playMetalHit(0.25); }
    else if( id === "place42" )  { playBreath(0.3); playHeartbeat(0.45); }
    else if( id === "equipe" )   playPresence();
    else                         playHeartbeat(0.5);
}

/**
 * Lance un souvenir (une seule fois par identifiant). Ignoré si un autre est déjà à l'écran.
 */
export function playFlashback(id:FlashbackId):void {
    if( seen.has(id) ) return;
    seen.add(id);
    // Un souvenir ne recouvre JAMAIS un document tenu en main : s'il y en a un (ou un autre souvenir), il attend son tour
    waiting.push(id);
}
// Souvenirs en attente (document en main ou souvenir déjà à l'écran)
const waiting:FlashbackId[] = [];
function startNext():void {
    if( current || isHolding() || !waiting.length ) return;
    current = waiting.shift()!;
    time    = 0;
    sound(current);
}

// Dessin et fondu à chaque image
hooksRenderLoop.set("flashback", (dt:number) => {
    if( isPlaying() ) startNext();
    if( !current ) return;
    if( !isPlaying() ) return; // Le souvenir attend si la partie est en pause
    time += Math.min(dt, 0.1);
    if( time >= DURATION ) {
        current = null;
        layer.style.opacity = "0";
        return;
    }
    DRAWINGS[current](time);
    // Grain léger (désactivé avec « réduire les animations »)
    if( !calm ) {
        ctx.fillStyle = "rgba(255,255,255,0.05)";
        for (let k = 0; k < 40; k++) ctx.fillRect(Math.random() * WIDTH, Math.random() * HEIGHT, 2, 1);
    }
    // Enveloppe : montée, plateau, descente (smoothstep sur les deux bords)
    const rise = Math.min(1, time / FADE_IN);
    const fall = Math.min(1, (DURATION - time) / FADE_OUT);
    const envelope = Math.min(rise * rise * (3 - 2 * rise), fall * fall * (3 - 2 * fall));
    layer.style.opacity = (MAX_OPACITY * envelope).toFixed(3);
});
