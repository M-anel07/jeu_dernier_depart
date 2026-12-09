import { ArcRotateCamera, Engine, HemisphericLight, Scene, Vector3 } from "@babylonjs/core";

// Zone de rendu
const canvas = document.querySelector<HTMLCanvasElement>('#renderCanvas');
// Moteur 3D
const engine = new Engine(canvas, true);
// Scene
const scene  = new Scene(engine);
// Caméra
const camera = new ArcRotateCamera("camera", -Math.PI / 2, Math.PI / 2.5, 5, Vector3.Zero(), scene);
camera.attachControl(canvas);
// Lumière
export const light = new HemisphericLight("light", new Vector3(0, 1, 0), scene);
light.intensity = 0.7;

// Démarrage du rendu
engine.runRenderLoop(() => scene.render());
// Resize
window.addEventListener("resize", () => engine.resize());

// Export
export { scene };