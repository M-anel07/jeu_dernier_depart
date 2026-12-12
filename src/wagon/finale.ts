// src/wagon/finale.ts
import { shieldPause } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { playerLock } from "./player.ts";
import { playShots, type Shot } from "./flashback.ts";
import { pendingThoughts } from "./narrative.ts";
import { voiceBusy } from "./samples.ts";
import { playBrake, playBreath, playDoorSlam, playHeartbeat, playMetalHit, playPresence } from "./audio.ts";

/*
    LA FIN. Après le billet « Arrivée : jamais. », plus de décor qui s'écroule : tout ce que le
    voyageur a vu lui revient d'un coup, puis il comprend.

      1. les souvenirs rejoués ensemble, de plus en plus courts ;
      2. la voiture 6 après le choc : la silhouette au fond devient lui (visage, puis jambes) ;
      3. le mémorial : une photo sans visage, « Voiture 6 - Place 42 » ;
      4. blanc, puis l'écran final (ending.ts).
*/

const MONTAGE:Shot[] = [
    { set:"accident",      seconds:5,   line:"finTout",     sound:() => { playBrake(); playHeartbeat(0.6); } },
    { set:"equipe",        seconds:3.4, title:"Ils savaient",   sound:() => playHeartbeat(0.65) },
    { set:"avertissement", seconds:3.2, title:"Trois fois",     sound:() => playHeartbeat(0.7) },
    { set:"freins",        seconds:3,   title:"Les freins",     sound:() => { playBrake(); playHeartbeat(0.75); } },
    { set:"enfant",        seconds:2.8, title:"Trop vite",      sound:() => playHeartbeat(0.85) },
    { set:"place42",       seconds:2.6, title:"23:47",          sound:() => { playDoorSlam(0.8); playMetalHit(0.6); } },
    { set:"wreck",         seconds:15,  line:"finRealise",      sound:() => playBreath(0.6) },
    { set:"memorial",      seconds:11,  line:"finAdieu",        sound:() => playPresence() },
];

const flash = document.createElement("div"); // Blanc final
flash.id = "finale";
flash.setAttribute("aria-hidden", "true");
document.body.appendChild(flash);

let waiting:(() => void) | null = null;
let started = false;

// done est appelé à la toute fin (affichage de l'écran final)
export function startFinale(done:() => void):void {
    if( started ) return;
    started = true;
    waiting = done;
    playerLock.frozen = true;
    document.body.classList.add("finale");
    shieldPause(120); // Aucun écran de pause pendant la séquence
}

hooksRenderLoop.set("finale", () => {
    // On laisse finir la phrase dite en lisant le billet avant de commencer
    if( !waiting || voiceBusy() || pendingThoughts() ) return;
    const done = waiting;
    waiting = null;
    playShots(MONTAGE, () => {
        const veil = document.getElementById("memory-veil");
        flash.style.opacity = "1"; // Fondu CSS vers le blanc
        window.setTimeout(() => {
            if( veil ) veil.style.opacity = "0";
            done();
            flash.style.transition = "opacity 1.6s";
            flash.style.opacity = "0";
        }, 2200);
    });
});
