// src/wagon/controls/refresh.ts
import { scene } from "../base.ts";

/*
    Boucle de mise à jour partagée : chaque module y enregistre une fonction (un « hook »)
    appelée avant le rendu de chaque image, avec le temps écoulé depuis l'image précédente.
*/

// Hooks sur les boucles de rendu (dt = temps écoulé en secondes)
export const hooksRenderLoop:Map<string, (dt:number) => void> = new Map();

// Pour chaque frame générée
scene.onBeforeRenderObservable.add(() => {
    // getDeltaTime() est en millisecondes ; on borne à 0.1 s pour éviter un « saut »
    // énorme quand l'onglet a été mis en arrière-plan
    const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.1);
    hooksRenderLoop.forEach(hook => hook(dt));
});
