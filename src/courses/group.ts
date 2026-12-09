import { TransformNode, Vector3 } from "@babylonjs/core";
import { scene } from "./init";
import { meshes } from "./meshes.ts";

export const group = new TransformNode("ex.group", scene);
meshes.forEach(mesh => mesh.parent = group);
group.position = new Vector3(0.5, 1, 0);


import { Color3 } from "@babylonjs/core";
const color = new Color3(0.5, 0.5, 0.5);
color.r = 0.7;
color.g = 0.7;
color.b = 0.7;