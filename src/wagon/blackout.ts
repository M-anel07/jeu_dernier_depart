// src/wagon/blackout.ts
import { playBreath, playDoorSlam, playElectricCrack, playHeartbeat, playMetalHit, playNeonSnap, playPresence } from "./audio.ts";
import { WAGON } from "./config.ts";
import { isPlaying, shieldPause } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { flashbackActive, flashbackWaiting } from "./flashback.ts";
import { train } from "./game/wagon_onRails.ts";
import { isHolding } from "./hands.ts";
import { isBagOpen } from "./inventory.ts";
import { pendingThoughts, think } from "./narrative.ts";
import { mood } from "./night.ts";
import { TUNNEL_START_DISTANCE } from "./night_decor.ts";
import { playerRoot, playerSeated } from "./player.ts";
import { cutVoices, voice, voiceBusy } from "./samples.ts";
import { createShadowFigure } from "./shadow_figure.ts";
import { wagonRoot } from "./wagon.ts";

/*
    LA COUPURE, à bord, une seule fois par partie. Le train roule, le voyageur est assis ; le courant lâche.
    À chaque sursaut des tubes, quelqu'un se tient dans l'allée, plus près. La lumière revient : personne.

    Rien n'est bloqué : le train continue, aucun écran n'apparaît. Avec « réduire les animations », un seul
    sursaut long remplace les clignotements.
*/

const CALM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const figure = createShadowFigure("blackout.figure");
figure.root.parent = wagonRoot;

// Sursauts de lumière : début, durée, distance devant le siège (null : personne)
const FLICKERS:[at:number, seconds:number, distance:number | null][] = CALM
    ? [[1.6, 1.4, 3]]
    : [[1.0, 0.07, null], [1.5, 0.24, 99], [2.7, 0.08, null], [2.95, 0.26, 2.7], [4.35, 0.34, 1.15]];
const END = CALM ? 4 : 5.5;
let time = -1, over = false, shown = -1;

function ready():boolean {
    const d = train.distance;
    // Première étape (l'annonce de bord est coupée net) ; si un document était en main, plus loin dans le tunnel
    const first = d > WAGON.START_DISTANCE + 34 && d < WAGON.START_DISTANCE + 50, later = d > TUNNEL_START_DISTANCE + 58 && !voiceBusy() && !pendingThoughts() && !voice.announcing;
    return (first || later) && train.state === "moving" && playerSeated && !isHolding() && !isBagOpen() && !flashbackActive() && !flashbackWaiting();
}
hooksRenderLoop.set("blackout", (dt:number) => {
    if( over || !isPlaying() ) return;
    if( time < 0 ) {
        if( !ready() ) return;
        time = 0;
        cutVoices();
        shieldPause(END + 5);
        document.body.classList.add("dark"); // Aucun rappel de touche dans le noir
        playElectricCrack(); playDoorSlam(0.55);
    }
    time += dt;
    const i = FLICKERS.findIndex(([at, seconds]) => time >= at && time < at + seconds);
    mood.power = time < 0.1 ? 0.4 : i >= 0 ? (CALM ? 0.4 : 0.85) : 0;
    if( i !== shown ) { // Un sursaut commence ou finit
        shown = i;
        const distance = i >= 0 ? FLICKERS[i][2] : null;
        figure.setEnabled(distance !== null);
        if( i >= 0 ) playNeonSnap();
        if( distance !== null ) {
            // Au fond de l'allée d'abord (devant la cloison), puis de plus en plus près du siège
            const near = distance < 2, yaw = Math.max(-0.55, Math.min(0.3, playerRoot.rotation.y)), p = playerRoot.position;
            figure.root.position.set(near ? p.x + Math.sin(yaw) * distance : 0, WAGON.FLOOR_Y, Math.min(5.2, p.z + distance * (near ? Math.cos(yaw) : 1)));
            figure.root.rotation.y = Math.atan2(p.x - figure.root.position.x, p.z - figure.root.position.z); // Elle le regarde
            playPresence(); playHeartbeat(1);
            if( near ) { playBreath(1); playMetalHit(0.8); }
        }
    }
    if( figure.isEnabled() ) figure.update(time, 0.015);
    if( time < END ) return;
    over = true; // Tout est revenu, l'allée est vide
    figure.setEnabled(false);
    document.body.classList.remove("dark");
    mood.power = 1;
    playNeonSnap();
    think("dark");
});
