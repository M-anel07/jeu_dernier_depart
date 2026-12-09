import { StandardMaterial, Color3 } from "@babylonjs/core";
import { scene } from "./init";
import { ground, base, boxX, boxY, boxZ } from "./base";
import { meshes } from "./meshes.ts";

// Sol
const M_Ground = new StandardMaterial("M_Ground", scene);
M_Ground.diffuseColor = new Color3(0.4, 0.5, 0.35);

// Axes
// centre
const M_center = new StandardMaterial("M_Center", scene);
M_center.diffuseColor = new Color3(0.2, 0.2, 0.2);
// X
const M_Axis_X = new StandardMaterial("M_Axis_X", scene);
M_Axis_X.diffuseColor = new Color3(1, 0, 0);
// Y
const M_Axis_Y = new StandardMaterial("M_Axis_Y", scene);
M_Axis_Y.diffuseColor = new Color3(0, 1, 0);
// Z
const M_Axis_Z = new StandardMaterial("M_Axis_Z", scene);
M_Axis_Z.diffuseColor = new Color3(0, 0, 1);

// APPLICATIONS
// Sol
ground.material = M_Ground;
// Axes
base.material = M_center;
boxX.material = M_Axis_X;
boxY.material = M_Axis_Y;
boxZ.material = M_Axis_Z;

// Dégradé magenta -> cyan pour les meshes
const magenta = new Color3(1, 0, 1);
const cyan    = new Color3(0, 1, 1);
meshes.forEach((mesh, i) => {
    const t          = meshes.length > 1 ? i / (meshes.length - 1) : 0;
    const mat        = new StandardMaterial(`M_Mesh_${i}`, scene);
    mat.diffuseColor = Color3.Lerp(magenta, cyan, t);
    mesh.material = mat;
});