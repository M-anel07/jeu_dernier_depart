import { MeshBuilder, Vector3 } from "@babylonjs/core";
import { scene } from "./init";

// Cube central
export const base = MeshBuilder.CreateBox("box", { size:1 }, scene);

// Sol
export const ground = MeshBuilder.CreateGround("ground", { width:10, height:16 }, scene);
ground.position = new Vector3(0, -2, 0);

// Repère X
export const boxX = MeshBuilder.CreateBox("box-x", { size:.2 }, scene);
boxX.position = new Vector3(1, 0, 0);
// Repère Y
export const boxY = MeshBuilder.CreateBox("box-y", { size:.2 }, scene);
boxY.position = new Vector3(0, 1, 0);
// Repère Z
export const boxZ = MeshBuilder.CreateBox("box-z", { size:.2 }, scene);
boxZ.position = new Vector3(0, 0, 1);
