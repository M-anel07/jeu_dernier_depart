// src/wagon/ending.ts
import { Vector3 } from "@babylonjs/core";
import { STATION } from "./config.ts";
import { endGame } from "./controls/mouse.ts";
import { createSign } from "./signage.ts";
import { playChime } from "./audio.ts";
import { playerLock } from "./player.ts";

/*
    Fin de partie : après la lecture du billet trouvé dans la consigne, l'écran de la salle
    d'arrivée passe de « Retard » à « En partance », puis l'image se fige.
*/

const { ARRIVAL } = STATION;
// Écran de gare fixé au mur est, au-dessus de la consigne (le plan tourné de +90° regarde vers −X)
function stationScreen(name:string, state:string, color:string) {
    const screen = createSign(name, {
        width:6, height:1.5, emissive:true, glow:1.1, border:"#334155",
        lines:[
            { text:"Train 8847.", size:0.36, weight:700, align:"center" },
            { text:state,         size:0.28, weight:700, align:"center", color },
        ],
    });
    screen.position   = new Vector3(ARRIVAL.X_MAX - 0.15, ARRIVAL.FLOOR_Y + 4.4, 35); // Devant l'applique murale
    screen.rotation.y = Math.PI / 2;
    screen.isPickable = false;
    return screen;
}
const late    = stationScreen("ending.late", "Retard.", "#D97706");
const leaving = stationScreen("ending.leaving", "En partance.", "#4ade80");
leaving.setEnabled(false);

let triggered = false;
export function triggerEnding():void {
    if( triggered ) return;
    triggered = true;
    late.setEnabled(false);
    leaving.setEnabled(true);
    playerLock.frozen = true;
    playChime();
    // On laisse le temps de lire l'écran dans la gare avant de figer la partie
    window.setTimeout(() => {
        endGame();
        const overlay = document.getElementById("ending");
        if( overlay ) overlay.hidden = false;
        document.getElementById("crosshair")?.remove();
        document.getElementById("prompt")?.remove();
        const restart = document.getElementById("restart");
        restart?.addEventListener("click", () => window.location.reload());
        restart?.focus();
    }, 4500);
}
