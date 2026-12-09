// src/wagon/hud.ts
import { isPointerLocked, lockPointer } from "./controls/mouse.ts";

/*
    Interface minimale (HTML/CSS, déclarée dans index.html) :
    - écran d'accueil « Dernier départ », qui devient l'écran de pause ;
    - réticule central, visible uniquement en jeu.
    Le jeu démarre / reprend quand la souris est capturée (pointer lock), Échap met en pause.
*/

const intro     = document.getElementById("intro");
const crosshair = document.getElementById("crosshair");
const startText = intro?.querySelector<HTMLElement>(".intro-start");

// Un clic sur l'écran d'accueil capture la souris et lance la partie
intro?.addEventListener("click", lockPointer);

// Le navigateur signale chaque capture / libération de la souris
document.addEventListener("pointerlockchange", () => {
    const playing = isPointerLocked();
    intro?.classList.toggle("hidden", playing);
    if( crosshair ) crosshair.style.display = playing ? "block" : "none";
    // Après le premier lancement, l'écran d'accueil sert d'écran de pause
    if( !playing && startText ) startText.textContent = "Pause — cliquez pour reprendre";
});

// État initial : pas encore en jeu, réticule masqué
if( crosshair ) crosshair.style.display = "none";
