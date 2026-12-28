// src/wagon/ending.ts
import { Vector3 } from "@babylonjs/core";
import { STATION } from "./config.ts";
import { endGame } from "./controls/mouse.ts";
import { createSign } from "./signage.ts";
import { stampText } from "./real_time.ts";
import { playHorror } from "./samples.ts";
import { playerLock } from "./player.ts";
import { startFinale } from "./finale.ts";

/*
    Fin de partie : le billet rangé, l'écran du terminus passe de « Retard » à « En partance » et la
    séquence finale commence (finale.ts). L'écran final garde deux mots, l'heure réelle du joueur, et un
    dernier souffle ; la partie se fige ensuite et le bouton apparaît.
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
    screen.position   = new Vector3(ARRIVAL.X_MAX - 3.35, ARRIVAL.FLOOR_Y + 5.35, 35.6); // Sur la rive de l'abri, face à la voie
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
    startFinale(() => {
        const overlay = document.getElementById("ending"), stamp = document.getElementById("ending-stamp");
        if( stamp ) stamp.textContent = `Composté le ${stampText()}`;
        if( overlay ) overlay.hidden = false;
        document.getElementById("crosshair")?.remove();
        document.getElementById("prompt")?.remove();
        // Un dernier souffle, puis la partie se fige (la souris est rendue, le son s'arrête)
        window.setTimeout(() => {
            const length = playHorror("fin_descendu", 0, 0.75);
            window.setTimeout(() => {
                endGame();
                overlay?.classList.add("ready");
                const restart = document.getElementById("restart");
                restart?.addEventListener("click", () => window.location.reload());
                restart?.focus();
            }, Math.max(1500, length * 1000));
        }, 1600);
    });
}
