// src/wagon/silhouette.ts
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial } from "@babylonjs/core";
import { scene } from "./base.ts";

/*
    Silhouette humaine : un plan vertical qui pivote vers la caméra (billboard), découpé par
    une texture d'opacité dessinée dans un canvas. Utilisée pour les ombres passantes et pour
    l'apparition du tunnel. La silhouette est masquée à sa création.
*/

const texture = new DynamicTexture("silhouette.texture", { width:128, height:256 }, scene, true);
texture.hasAlpha = true;
const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
ctx.clearRect(0, 0, 128, 256);
ctx.fillStyle   = "#ffffff";
ctx.shadowColor = "#ffffff";
ctx.shadowBlur  = 9; // Contours flous : une ombre, pas un découpage net
// Tête
ctx.beginPath();
ctx.ellipse(64, 40, 20, 24, 0, 0, Math.PI * 2);
ctx.fill();
// Épaules, bras le long du corps, manteau et jambes
ctx.beginPath();
const outline:[number, number][] = [
    [54, 62], [30, 76], [22, 150], [33, 152], [40, 100], [38, 170], [44, 244], [59, 244],
    [64, 176], [69, 244], [84, 244], [90, 170], [88, 100], [95, 152], [106, 150], [98, 76], [74, 62],
];
outline.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
ctx.closePath();
ctx.fill();
texture.update();

export function createSilhouette(name:string, color:Color3):Mesh {
    const material = new StandardMaterial(`${name}.material`, scene);
    material.disableLighting = true;  // Aucune lumière : couleur uniforme
    material.emissiveColor   = color;
    material.diffuseColor    = Color3.Black();
    material.opacityTexture  = texture;
    const plane = MeshBuilder.CreatePlane(name, { width:0.95, height:1.9, sideOrientation:Mesh.DOUBLESIDE }, scene);
    plane.material      = material;
    plane.billboardMode = Mesh.BILLBOARDMODE_Y; // Reste debout et face à la caméra
    plane.isPickable    = false;
    plane.setEnabled(false);
    return plane;
}
