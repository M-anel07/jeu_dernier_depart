// src/wagon/controls/keyboard.ts
import { KeyboardEventTypes } from "@babylonjs/core";
import { scene } from "../base.ts";

/*
    Gestion du clavier.

    On utilise `event.code` (position PHYSIQUE de la touche) et non `event.key` (caractère tapé) :
    la touche en haut à gauche des lettres s'appelle toujours "KeyW", qu'elle porte un W (QWERTY)
    ou un Z (AZERTY). Ainsi ZQSD (AZERTY) et WASD (QWERTY) fonctionnent sans aucun réglage.
*/

// Dictionnaire « code de touche → enfoncée ou non »
export type Keys = Record<string, boolean>;

// Hooks appelés à CHAQUE IMAGE avec l'état du clavier (déplacements continus)
export const hooksKeyboard:Map<string, (keys:Keys, dt:number) => void> = new Map();
// Hooks appelés UNE SEULE FOIS au moment où une touche est enfoncée (actions : monter, interagir…)
// code : position physique ; key : caractère tapé (utile pour M, qui change de place entre AZERTY et QWERTY)
export const hooksKeyPress:Map<string, (code:string, key:string) => void> = new Map();

// État courant des touches
const keys:Keys = {};

// Interruption : une touche est enfoncée ou relâchée
scene.onKeyboardObservable.add((kbInfo) => {
    const code   = kbInfo.event.code;
    const isDown = kbInfo.type === KeyboardEventTypes.KEYDOWN;
    // Front montant : la touche n'était pas enfoncée et vient de l'être (on ignore la répétition automatique)
    if( isDown && !keys[code] ) hooksKeyPress.forEach(hook => hook(code, kbInfo.event.key));
    keys[code] = isDown;
});

// Si la fenêtre perd le focus (Alt+Tab…), le navigateur n'envoie pas les « keyup » :
// on relâche toutes les touches pour éviter un personnage qui avance tout seul.
window.addEventListener("blur", () => {
    for (const code in keys) keys[code] = false;
});

// Calcul d'une frame : on transmet l'état du clavier et le temps écoulé (en secondes)
scene.onBeforeRenderObservable.add(() => {
    const dt = scene.getEngine().getDeltaTime() / 1000;
    hooksKeyboard.forEach(hook => hook(keys, dt));
});
