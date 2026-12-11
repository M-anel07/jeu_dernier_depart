// src/wagon/hud.ts
import { isEnded, isPlaying, isPointerLocked, lockPointer } from "./controls/mouse.ts";

/*
    Interface minimale (HTML/CSS, déclarée dans index.html) :
    - écran d'accueil « Dernier départ » (texte à gauche, voiture 6 à droite), qui devient l'écran de pause ;
    - rappel des touches pendant les premières secondes sur le quai ;
    - réticule central et compteur du sac, visibles uniquement en jeu.
    Le jeu démarre / reprend quand la souris est capturée (pointer lock), Échap met en pause.
*/

const intro     = document.getElementById("intro");
const crosshair = document.getElementById("crosshair");
const canvas    = document.getElementById("renderCanvas");
const startButton = document.getElementById("start");
const status    = document.getElementById("intro-status");

// Rappel des touches : affiché à la première entrée en jeu, effacé après quelques secondes
const keysHint = document.getElementById("keys-hint");
const HINT_DURATION = 18000; // ms
let hintShown = false;
function showKeysHint():void {
    if( hintShown ) return;
    hintShown = true;
    keysHint?.classList.remove("gone");
    window.setTimeout(() => keysHint?.classList.add("gone"), HINT_DURATION);
}

// Un clic sur l'écran d'accueil (ou Entrée sur son bouton) capture la souris et lance la partie
intro?.addEventListener("click", lockPointer);

// Le navigateur signale chaque capture / libération de la souris
document.addEventListener("pointerlockchange", () => {
    const playing = isPlaying(); // Reste vrai si la souris est perdue pendant un jump scare
    // Souris libérée mais jeu en cours : simple indication discrète, sans écran
    setPrompt("mouse", playing && !isPointerLocked() ? "Cliquez pour reprendre la souris" : "");
    intro?.classList.toggle("hidden", playing || isEnded()); // Rien par-dessus l'écran de fin
    document.body.classList.toggle("playing", playing); // Affiche le compteur du sac
    // Le clavier de Babylon est lu sur le canvas : on lui rend le focus dès la reprise
    if( playing ) {
        canvas?.focus();
        showKeysHint();
    }
    if( crosshair ) crosshair.style.display = playing ? "block" : "none";
    // Après le premier lancement, l'écran d'accueil sert d'écran de pause
    if( !playing ) {
        if( startButton ) startButton.textContent = "Reprendre";
        if( status ) status.textContent = "Partie en pause";
    }
});

// État initial : pas encore en jeu, réticule masqué
if( crosshair ) crosshair.style.display = "none";

/* INDICATIONS D'ACTION (« E : monter », « E : actionner »…) */
const prompt  = document.getElementById("prompt");
const prompts = new Map<string, string>(); // Un message par module émetteur
export function setPrompt(source:string, text:string):void {
    if( prompts.get(source) === text ) return; // On ne touche au DOM que si le texte change
    prompts.set(source, text);
    if( !prompt ) return;
    prompt.textContent = [...prompts.values()].filter(Boolean).join("  ·  ");
}
