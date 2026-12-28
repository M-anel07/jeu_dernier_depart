// src/wagon/tension.ts
import { isPlaying, shieldPause } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train } from "./game/wagon_onRails.ts";
import { isHolding } from "./hands.ts";
import { flashbackActive } from "./flashback.ts";
import { isBagOpen } from "./inventory.ts";
import { playerOnBoard } from "./player.ts";
import { think } from "./narrative.ts";
import { playCreak, playMetalHit, playPresence } from "./audio.ts";
import { voiceBusy } from "./samples.ts";

/*
    TENSION PROGRESSIVE, par le SON seulement. Ce module ne fait jamais de jump scare (il n'y en a que
    deux, jumpscare.ts) et ne montre personne : la gare est vide, c'est ce qui inquiète.

      palier 0 : silence (premières minutes, rien ne se passe : le calme prépare la suite)
      palier 1 : bruits secs hors champ, de plus en plus rapprochés (grincement, choc lointain, souffle)
      palier 2 : après le deuxième bruit, la pensée « knock » (coup sec derrière moi)

    Aucun écran, aucune pause (shieldPause couvre chaque événement), aucun éclair ni tremblement.
*/

let wait   = 40;    // Silence initial (s) avant le premier signe
let events = 0;     // Nombre de bruits déjà joués : fait monter les paliers

hooksRenderLoop.set("tension", (dt:number) => {
    if( !isPlaying() ) return;
    // Les signes n'arrivent qu'à pied, jamais pendant une lecture, un souvenir ou une voix
    if( playerOnBoard || train.state !== "idle" || isHolding() || isBagOpen() || flashbackActive() || voiceBusy() ) return;
    wait -= Math.min(dt, 0.1);
    if( wait > 0 ) return;

    // Prochain signe : de plus en plus rapproché (de 38 s à 16 s)
    wait = Math.max(16, 38 - events * 4) + Math.random() * 8;
    events++;
    shieldPause(3);
    const pick = events % 3;
    if( pick === 1 ) playCreak();
    else if( pick === 2 ) playMetalHit(0.35);
    else playPresence();
    if( events === 2 ) think("knock");
});
