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

// Chargement du canvas
const canvas = scene.getEngine().getRenderingCanvas()!;

// Indique si la souris est actuellement capturée (= le jeu est actif, pas en pause)
export function isPointerLocked():boolean {
    return document.pointerLockElement === canvas;
}
// Demande la capture de la souris (appelé par un clic sur le canvas ou sur l'écran d'accueil)
export function lockPointer():void {
    if( isPointerLocked() ) return;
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
