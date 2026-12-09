import { scene } from "../base.ts";

// Hooks sur les boucles de rendu
export const hooksRenderLoop:Map<string, (td:number) => void> = new Map();

// Pour chaque frame générée
scene.onBeforeRenderObservable.add(() => {
    const dt = scene.getEngine().getDeltaTime() / 1000;
    hooksRenderLoop.forEach(hook => hook(dt));
});