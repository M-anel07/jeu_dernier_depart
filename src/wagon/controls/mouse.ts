import { PointerEventTypes } from "@babylonjs/core";
import { scene } from "../base.ts";

// Hooks sur les mouvements de la souris
export const hooksMouseMove:Map<string, (event:PointerEvent) => void> = new Map();
// Hooks sur les clics de la souris
export const hooksMouseClick:Map<string, () => void> = new Map();

// Chargement du canvas
const canvas = scene.getEngine().getRenderingCanvas()!;
// Interruption : un clic est détecté
canvas.addEventListener("click", () => canvas.requestPointerLock());

// Interruptions de la souris
scene.onPointerObservable.add((pointerInfo) => {
    // Mouvement
    if(pointerInfo.type === PointerEventTypes.POINTERMOVE && document.pointerLockElement === canvas) {
        const event = pointerInfo.event as PointerEvent;
        hooksMouseMove.forEach(hook => hook(event));
    }
    // Clique
    else if( pointerInfo.type === PointerEventTypes.POINTERDOWN ) {
        hooksMouseClick.forEach(hook => hook());
    }
});