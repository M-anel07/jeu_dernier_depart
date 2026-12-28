// src/wagon/game/lever_controls.ts
import { LEVER } from "../config.ts";
import { hooksRenderLoop } from "../controls/refresh.ts";
import { leverHitbox, leverPulled, leverVisuals, openLeverGuard, pullLever } from "../lever.ts";
import { playerOnBoard } from "../player.ts";
import { hasClue, leverReady } from "../inquiry.ts";
import { think } from "../narrative.ts";
import { playGate, playLeverClunk, playMetalHit } from "../audio.ts";
import { departTrain } from "./wagon_onRails.ts";

/*
    Le levier d'arrêt d'urgence, vu comme un objet à actionner (touche E uniquement : aucun clic ne déclenche d'action).
    La visée est gérée avec les autres objets par interactions.ts.
    Il reste plombé tant que l'enquête est insuffisante. Le voyageur le sent (« il doit me manquer quelque chose »),
    sans liste à cocher : le détail est sur le plan (M).
*/

let warning = 0; // Durée restante de la remarque (s)
hooksRenderLoop.set("lever.state", (dt:number) => {
    warning -= dt;
    if( leverReady() ) openLeverGuard();
});

export const leverItem = {
    hitbox   : leverHitbox,
    visuals  : leverVisuals,
    reach    : LEVER.REACH,
    label    : () => leverReady() ? "E : actionner l'arrêt d'urgence"
        : warning > 0 ? "Plombé. Il doit me manquer quelque chose." : "Levier plombé - E : examiner",
    available: () => !leverPulled && playerOnBoard,
    use      : () => {
        if( !leverReady() ) {
            warning = 6;
            playMetalHit(0.35); // La cage résiste
            think(hasClue("recu") ? "sealed" : "needReceipt"); // Sans le reçu : on dit où aller
            return;
        }
        pullLever();
        playLeverClunk();
        playGate();
        departTrain();
    },
};
