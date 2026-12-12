// src/wagon/hud.ts
import { isEnded, isPlaying, isPointerLocked, lockPointer } from "./controls/mouse.ts";

/*
    Interface minimale (HTML/CSS, déclarée dans index.html) :
    - écran d'accueil « Dernier départ » (scène animée d'un train qui traverse l'écran), suivi de
      l'écran des contrôles ; le même panneau, en vue « pause », sert d'écran de pause (Échap) ;
    - rappel des touches pendant les premières secondes sur le quai ;
    - réticule central et compteur du sac, visibles uniquement en jeu.
    Le jeu démarre / reprend quand la souris est capturée (pointer lock), Échap met en pause.
*/

const intro     = document.getElementById("intro");
const crosshair = document.getElementById("crosshair");
const canvas    = document.getElementById("renderCanvas");
const toControls  = document.getElementById("to-controls"); // Accueil -> contrôles
const backButton  = document.getElementById("back");         // Contrôles -> accueil
const startButton = document.getElementById("start");        // Lance la partie (capture la souris)
const resumeButton = document.getElementById("resume");      // Reprend après une pause

/*
    Trois vues dans le même panneau #intro, choisies par l'attribut data-view :
    "cover" (accueil), "controls" (contrôles avant la partie), "pause" (après Échap).
    Après la première partie lancée, on ne revient plus qu'à la pause : jamais à l'accueil.
*/
type View = "cover" | "controls" | "pause";
function setView(view:View, focus?:HTMLElement | null):void {
    if( intro ) intro.dataset.view = view;
    // Le bouton de la vue reçoit le focus : Entrée ou Espace suffisent à avancer
    window.setTimeout(() => focus?.focus({ preventScroll:true }), 60);
}
toControls?.addEventListener("click", () => setView("controls", startButton));
backButton?.addEventListener("click", () => setView("cover", toControls));
// Démarrer ou reprendre : capture de la souris ; la partie commence quand le navigateur la confirme
startButton?.addEventListener("click", lockPointer);
resumeButton?.addEventListener("click", lockPointer);
// En pause, un clic n'importe où reprend la partie (comme avant) ; l'accueil et les contrôles
// n'avancent que par leurs boutons
intro?.addEventListener("click", () => { if( intro.dataset.view === "pause" ) lockPointer(); });
setView("cover", toControls);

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
    // Après le premier lancement, le panneau ne sert plus que d'écran de pause (sobre : Reprendre)
    if( !playing && !isEnded() ) setView("pause", resumeButton);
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
