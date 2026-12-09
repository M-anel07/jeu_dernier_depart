import { KeyboardEventTypes } from "@babylonjs/core";
import { scene } from "../base.ts";

export type Keys = Record<string, boolean>;

// Hooks sur les touches pressées
export const hooksKeyboard:Map<string, (keys:Keys, dt:number) => void> = new Map();
// Liste des clés en cours d'application
const keys:Keys = {};

// Interruption : une nouvelle touche est pressée
scene.onKeyboardObservable.add((kbInfo) => {
    keys[kbInfo.event.code] = kbInfo.type === KeyboardEventTypes.KEYDOWN;
});
// Calcul d'une frame : gestion des déclencheurs
scene.onBeforeRenderObservable.add(() => {
    const dt = scene.getEngine().getDeltaTime() / 1000;
    hooksKeyboard.forEach(hook => hook(keys, dt));
});