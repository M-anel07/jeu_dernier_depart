// src/wagon/tutorial.ts
import { hooksRenderLoop } from "./controls/refresh.ts";
import { hooksKeyboard, hooksKeyPress, type Keys } from "./controls/keyboard.ts";
import { hooksMouseMove, isPlaying } from "./controls/mouse.ts";
import { audioContext, audioOutput } from "./audio.ts";
import { playerLock, playerRoot } from "./player.ts";
import { hooksMap, isMapOpen } from "./map.ts";
import { isBagOpen } from "./inventory.ts";
import { isHolding } from "./hands.ts";

/*
    PREMIERS PAS : on apprend les touches EN JOUANT, sur le quai, au lieu de lire une page de commandes.

    Un petit titre de transport en bas à gauche montre un seul geste à la fois. Les touches dessinées
    s'allument quand on les presse ; le geste fait, le titre est COMPOSTÉ (un trou de plus) et passe au
    suivant. Rien n'est bloqué : on peut marcher, lire ou explorer dans n'importe quel ordre, et
    Entrée range le tutoriel. Toutes les commandes restent lisibles dans la pause (Échap).
*/

interface Step {
    keys  : [code:string, label:string][];   // Touches dessinées (code physique, lettre affichée)
    text  : string;
    done  : (dt:number) => boolean;          // Appelé à chaque image : le geste est-il fait ?
}

// Mesures du geste en cours, remises à zéro à chaque étape
let turned = 0, walked = 0, ran = 0, jumped = false, unfolded = false, taken = false;
let pressed:Keys = {};
const from = playerRoot.position.clone();
const moving = () => ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"].some(code => pressed[code]);

const STEPS:Step[] = [
    { keys:[["mouse", ""]], text:"Regardez autour de vous.", done:() => turned > 900 },
    { keys:[["KeyW", "Z"], ["KeyA", "Q"], ["KeyS", "S"], ["KeyD", "D"]], text:"Marchez vers le chalet.", done:() => walked > 3.5 },
    { keys:[["ShiftLeft", "Maj"], ["KeyW", "Z"]], text:"Gardez Maj en marchant pour courir.", done:dt => (ran += moving() && (pressed["ShiftLeft"] || pressed["ShiftRight"]) ? dt : 0) > 0.9 },
    { keys:[["Space", "Espace"]], text:"Sautez. Sur la voie, Espace vous remonte sur le quai.", done:() => jumped },
    { keys:[["KeyI", "I"]], text:"Ouvrez votre sac : votre billet y est déjà.", done:() => isBagOpen() || isHolding() },
    { keys:[["KeyE", "E"]], text:"E sert à tout : sortez le billet, puis rangez-le.", done:() => { if( isHolding() ) taken = true; return taken && !isHolding(); } },
    { keys:[["map", "M"]], text:"Dépliez le plan de la gare. La suite y est entourée.", done:() => unfolded && !isMapOpen() },
];

/* LE TITRE DE TRANSPORT */
const card = document.getElementById("tutorial"), keysBox = document.getElementById("tutorial-keys"), textBox = document.getElementById("tutorial-text"), holes = document.getElementById("tutorial-holes");
holes?.replaceChildren(...STEPS.map(() => document.createElement("i")));
const MOUSE = `<svg viewBox="0 0 90 64" aria-label="Souris"><rect x="31" y="6" width="28" height="48" rx="14" fill="none" stroke="currentColor" stroke-width="3"/><path d="M45 14v10M20 22l-9 9 9 9M70 22l9 9-9 9" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

let current = -1, pause = 1.2, over = false; // pause : souffle entre deux étapes (s)
const lit = new Map<string, HTMLElement>();
function show(index:number):void {
    current = index;
    turned = walked = ran = 0;
    jumped = unfolded = taken = false;
    from.copyFrom(playerRoot.position);
    const step = STEPS[index];
    if( !card || !keysBox || !textBox ) return;
    lit.clear();
    keysBox.replaceChildren(...step.keys.map(([code, label]) => {
        const key = document.createElement(code === "mouse" ? "span" : "kbd");
        if( code === "mouse" ) key.innerHTML = MOUSE; else key.textContent = label;
        lit.set(code, key);
        return key;
    }));
    keysBox.classList.toggle("wasd", step.keys.length === 4); // Z au-dessus de Q S D, comme sur le clavier
    textBox.textContent = step.text;
    card.hidden = false;
    void card.offsetWidth; // Force le calcul de style : la carte glisse à chaque nouvelle étape
    card.classList.remove("punched");
    card.classList.add("shown");
}
// Coup de composteur : deux petits chocs secs, synthétisés
function punch():void {
    const context = audioContext();
    if( !context ) return;
    for (const [at, frequency] of [[0, 1500], [0.07, 620]]) {
        const tone = context.createOscillator(), gain = context.createGain(), start = context.currentTime + at;
        tone.type = "square";
        tone.frequency.setValueAtTime(frequency, start);
        tone.frequency.exponentialRampToValueAtTime(frequency * 0.4, start + 0.04);
        gain.gain.setValueAtTime(0.05, start);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.05);
        tone.connect(gain).connect(audioOutput());
        tone.start(start);
        tone.stop(start + 0.06);
    }
}
function finish():void {
    over = true;
    card?.classList.remove("shown");
    window.setTimeout(() => { if( card ) card.hidden = true; }, 600);
    hooksRenderLoop.delete("tutorial");
    hooksKeyboard.delete("tutorial");
    hooksKeyPress.delete("tutorial");
    hooksMouseMove.delete("tutorial");
}

/* MESURE DES GESTES */
hooksMouseMove.set("tutorial", event => {
    if( isPlaying() && !playerLock.frozen ) turned += Math.abs(event.movementX) + Math.abs(event.movementY);
});
hooksKeyPress.set("tutorial", code => {
    if( !isPlaying() || current < 0 ) return;
    if( code === "Space" && !playerLock.frozen ) jumped = true;
    if( code === "Enter" ) finish();
});
hooksMap.push(open => { if( open ) unfolded = true; });
hooksKeyboard.set("tutorial", keys => {
    pressed = keys;
    // Les flèches allument les mêmes touches dessinées que Z Q S D
    const twin:Record<string, string> = { KeyW:"ArrowUp", KeyA:"ArrowLeft", KeyS:"ArrowDown", KeyD:"ArrowRight", ShiftLeft:"ShiftRight" };
    lit.forEach((key, code) => key.classList.toggle("lit", code === "mouse" ? turned > 60 : !!(keys[code] || keys[twin[code]])));
});
hooksRenderLoop.set("tutorial", (dt:number) => {
    if( over || !isPlaying() || (playerLock.frozen && current < 0) ) return; // Les yeux s'ouvrent d'abord (wake.ts)
    if( pause > 0 ) {
        pause -= dt;
        if( pause <= 0 ) { if( current + 1 >= STEPS.length ) finish(); else show(current + 1); }
        return;
    }
    walked = Math.max(walked, playerRoot.position.subtract(from).length());
    if( STEPS[current].done(Math.min(dt, 0.1)) ) {
        punch();
        holes?.children[current]?.classList.add("hole");
        card?.classList.add("punched");
        pause = 0.9;
    }
});
