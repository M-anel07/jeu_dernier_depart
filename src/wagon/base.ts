import { ArcRotateCamera, Engine, HemisphericLight, HighlightLayer, Scene, Vector3 } from "@babylonjs/core";
import { AxesViewer } from "@babylonjs/core/Debug/axesViewer";
import "@babylonjs/core/Debug/debugLayer";
import "@babylonjs/inspector";
import { DEBUG } from "./config.ts";

// Zone de rendu
const canvas = document.querySelector<HTMLCanvasElement>('#renderCanvas');
// Moteur 3D
const engine = new Engine(canvas, true);
// Scene
export const scene  = new Scene(engine);
// Caméra
const camera = new ArcRotateCamera("camera", -Math.PI / 2, Math.PI / 2.5, 10, Vector3.Zero(), scene);
camera.setTarget(Vector3.Zero());
camera.attachControl(canvas);
camera.minZ = 0;
// Lumière
export const light = new HemisphericLight("light", new Vector3(0, 1, 0), scene);
light.intensity = 0.7;
// Highlight layer
export const highlightLayer = new HighlightLayer("highlight", scene);

if( DEBUG ) {
    new AxesViewer(scene, 1);
    scene.debugLayer.show({embedMode:true});
}

// Démarrage du rendu
engine.runRenderLoop(() => scene.render());
// Resize
window.addEventListener("resize", () => engine.resize());