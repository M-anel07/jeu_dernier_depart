import { ArcRotateCamera, Engine, HemisphericLight, MeshBuilder, Scene, Vector3 } from "@babylonjs/core";

// Zone de rendu
const canvas = document.querySelector<HTMLCanvasElement>('#renderCanvas');
// Moteur 3D
const engine = new Engine(canvas, true);
// Scene
const scene  = new Scene(engine);
// Caméra
const camera = new ArcRotateCamera("camera", -Math.PI / 2, Math.PI / 2.5, 10, Vector3.Zero(), scene);
camera.setTarget(Vector3.Zero());
camera.attachControl(canvas);
// Lumière
const light = new HemisphericLight("light", new Vector3(0, 1, 0), scene);
light.intensity = 0.7;
// Sol
MeshBuilder.CreateGround("ground", {width: 6, height: 6}, scene);
// Sphère
const sphere = MeshBuilder.CreateSphere("sphere", {diameter: 2, segments: 32}, scene);
sphere.position.y = 1;

// Démarrage du rendu
engine.runRenderLoop(() => scene.render());
// Resize
window.addEventListener("resize", () => engine.resize());