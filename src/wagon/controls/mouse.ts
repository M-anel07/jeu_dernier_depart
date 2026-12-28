// src/wagon/controls/mouse.ts
import { PointerEventTypes } from "@babylonjs/core";
import { scene } from "../base.ts";

/*
    Gestion de la souris en mode FPS.

    Le « pointer lock » capture le curseur : il disparaît et le navigateur nous transmet
    uniquement les déplacements relatifs (movementX / movementY), ce qui permet de tourner
    la tête à l'infini sans buter sur le bord de l'écran.
*/

// Hooks sur les mouvements de la souris
export const hooksMouseMove:Map<string, (event:PointerEvent) => void> = new Map();
// Hooks sur les clics de la souris
export const hooksMouseClick:Map<string, () => void> = new Map();

/* PAUSE
   La partie n'est en pause que si la souris est libérée EN DEHORS d'un jump scare. Si le joueur
   perd la capture pendant ou juste après une frayeur (Échap par réflexe…), aucun écran
   n'apparaît et le jeu continue en direct : un simple clic reprend la souris. */
let paused      = true; // true tant que la partie n'a pas commencé
let ended       = false; // true : la fin est atteinte, plus rien ne bouge
let shieldUntil = 0;    // Instant (ms) jusqu'auquel la pause est interdite

export function shieldPause(seconds:number):void {
    shieldUntil = Math.max(shieldUntil, performance.now() + seconds * 1000);
}
/* DÉPART : entre le clic sur « Départ » et les yeux ouverts du voyageur, la caméra vole jusqu'à lui
   (title.ts). La souris est déjà capturée (le navigateur l'exige pendant le clic) mais rien ne joue encore. */
let departing = false;
export function holdStart():void {
    departing = true;
}
export function isDeparting():boolean {
    return departing;
}
// Le voyageur ouvre les yeux : on rejoue l'événement de capture, que tous les modules écoutent déjà
export function releaseStart():void {
    departing = false;
    document.dispatchEvent(new Event("pointerlockchange"));
}
// La partie est-elle en cours (à utiliser à la place de isPointerLocked pour le jeu) ?
export function isPlaying():boolean {
    return !paused && !ended;
}
export function isEnded():boolean {
    return ended;
}
// Fige la partie et libère la souris (sans afficher l'écran de pause)
export function endGame():void {
    ended = true;
    document.exitPointerLock();
}
// Ce gestionnaire est le premier enregistré : le HUD et l'audio lisent l'état à jour
document.addEventListener("pointerlockchange", () => {
    if( isPointerLocked() ) paused = departing;
    else if( performance.now() > shieldUntil ) paused = true;
});

// Chargement du canvas
const canvas = scene.getEngine().getRenderingCanvas()!;

// Indique si la souris est actuellement capturée (= le jeu est actif, pas en pause)
export function isPointerLocked():boolean {
    return document.pointerLockElement === canvas;
}
// Demande la capture de la souris (appelé par un clic sur le canvas ou sur l'écran d'accueil)
export function lockPointer():void {
    if( isPointerLocked() || ended ) return;
    // Selon le navigateur, requestPointerLock() renvoie une promesse ou rien. Si le joueur vient
    // d'appuyer sur Échap, le navigateur refuse la capture pendant ~1 s : on ignore ce refus.
    Promise.resolve(canvas.requestPointerLock()).catch(() => {});
}

// Interruption : un clic sur la scène capture la souris
canvas.addEventListener("click", lockPointer);

// Interruptions de la souris
scene.onPointerObservable.add((pointerInfo) => {
    // Mouvement : uniquement quand la souris est capturée
    if(pointerInfo.type === PointerEventTypes.POINTERMOVE && isPointerLocked()) {
        const event = pointerInfo.event as PointerEvent;
        hooksMouseMove.forEach(hook => hook(event));
    }
    // Clic : uniquement en jeu (le premier clic sert seulement à capturer la souris)
    else if( pointerInfo.type === PointerEventTypes.POINTERDOWN && isPointerLocked() ) {
        hooksMouseClick.forEach(hook => hook());
    }
});
