import { MeshBuilder, Vector3 } from "@babylonjs/core";
import { scene } from "./init.ts";

const radius = 3;

export const meshes = [
    MeshBuilder.CreateBox("ex.box", { size: 1 }, scene),
    MeshBuilder.CreateSphere("ex.sphere", { diameter: 1 }, scene),
    MeshBuilder.CreateIcoSphere("ex.icoSphere", { radius: 0.5 }, scene),
    MeshBuilder.CreateCylinder("ex.cylinder", { height: 1, diameter: 1 }, scene),
    MeshBuilder.CreateCapsule("ex.capsule", { radius: 0.3, height: 1 }, scene),
    MeshBuilder.CreateTorus("ex.torus", { diameter: 1, thickness: 0.3 }, scene),
    MeshBuilder.CreateTorusKnot("ex.torusKnot", { radius: 0.4, tube: 0.15 }, scene),
    MeshBuilder.CreatePlane("ex.plane", { size: 1 }, scene),
    MeshBuilder.CreateDisc("ex.disc", { radius: 0.5 }, scene),
    MeshBuilder.CreateGround("ex.ground", { width: 1, height: 1 }, scene),
    MeshBuilder.CreateLines("ex.lines", { points: [new Vector3(-0.5, 0, 0), new Vector3(0.5, 0, 0), new Vector3(0, 1, 0), new Vector3(-0.5, 0, 0)] }, scene),
    MeshBuilder.CreateDashedLines("ex.dashedLines", { points: [new Vector3(-0.5, 0, 0), new Vector3(0.5, 0, 0), new Vector3(0, 1, 0), new Vector3(-0.5, 0, 0)], dashSize: 3, gapSize: 1 }, scene),
    MeshBuilder.CreateRibbon("ex.ribbon", { pathArray: [[new Vector3(-0.5, 0, 0), new Vector3(0.5, 0, 0)], [new Vector3(-0.5, 0, 1), new Vector3(0.5, 0, 1)]] }, scene),
    MeshBuilder.CreateTube("ex.tube", { path: [new Vector3(0, 0, 0), new Vector3(0, 1, 0)], radius: 0.2 }, scene),
    MeshBuilder.CreatePolyhedron("ex.polyhedron", { type: 2, size: 0.5 }, scene),
    MeshBuilder.CreateLathe("ex.lathe", { shape: [new Vector3(0, 0, 0), new Vector3(0.5, 0.2, 0), new Vector3(0.3, 0.6, 0), new Vector3(0, 1, 0)] }, scene),
];

const count = meshes.length;
meshes.forEach((mesh, i) => {
    const angle = (i / count) * Math.PI * 2;
    mesh.position = new Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
});