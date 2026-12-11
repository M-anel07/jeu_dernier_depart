// src/wagon/train_doors.ts
import { Color3, Mesh, MeshBuilder, TransformNode } from "@babylonjs/core";
import { scene } from "./base.ts";
import { WAGON } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train } from "./game/wagon_onRails.ts";
import { createMaterial } from "./materials.ts";
import { wagonRoot } from "./wagon.ts";
import { addToZones } from "./zones.ts";
import { playGate } from "./audio.ts";

/*
    Portes coulissantes de la voiture 6. Elles sont verrouillées à l'arrivée : seule la cloche de
    départ les libère. Ensuite elles s'ouvrent à chaque arrêt et se ferment quand le train roule.
    Les deux portes sont des InstancedMesh des mêmes modèles, parentées au wagon.
*/

const { HALF_WIDTH, DOOR_Z, DOOR_HALF, FLOOR_Y, LENGTH } = WAGON;
const HEIGHT = 2.24;                 // Hauteur d'un vantail
const SLIDE  = DOOR_HALF * 2 + 0.04; // Course d'ouverture, vers l'avant

const paint = createMaterial("doors.paint", { color:new Color3(0.16, 0.2, 0.32), emissive:new Color3(0.02, 0.025, 0.045), specular:0.35 });
const glass = createMaterial("doors.glass", { color:new Color3(0.3, 0.42, 0.52), emissive:new Color3(0.05, 0.08, 0.11), alpha:0.35, twoSided:true });
const lampMaterial = createMaterial("doors.lamp", { color:Color3.Black() });
const LOCKED = new Color3(0.9, 0.08, 0.05), FREE = new Color3(0.1, 0.9, 0.35);
lampMaterial.emissiveColor.copyFrom(LOCKED); // Voyant rouge : verrouillé

// Pavé placé puis « cuit » dans ses sommets : son origine reste au pied du vantail
function box(name:string, width:number, height:number, depth:number, y:number, z:number):Mesh {
    const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
    mesh.position.set(0, y, z);
    mesh.bakeCurrentTransformIntoVertices();
    return mesh;
}
// Vantail ajouré : bas plein, bandeau haut et deux montants autour de la vitre
const frame = Mesh.MergeMeshes([
    box("doors.low",   0.05, 0.95, DOOR_HALF * 2, 0.475, 0),
    box("doors.high",  0.05, 0.24, DOOR_HALF * 2, HEIGHT - 0.12, 0),
    box("doors.left",  0.05, HEIGHT, 0.14, HEIGHT / 2, -DOOR_HALF + 0.07),
    box("doors.right", 0.05, HEIGHT, 0.14, HEIGHT / 2,  DOOR_HALF - 0.07),
], true)!;
const pane = box("doors.pane",  0.02, HEIGHT - 1.19, DOOR_HALF * 2 - 0.28, 0.95 + (HEIGHT - 1.19) / 2, 0);
const lamp = box("doors.light", 0.07, 0.09, 0.22, HEIGHT - 0.12, 0);
const models = [[frame, paint], [pane, glass], [lamp, lampMaterial]] as const;
for (const [mesh, material] of models) {
    mesh.material   = material;
    mesh.isVisible  = false;
    mesh.isPickable = false;
    addToZones(mesh, ["wagon"]);
}

// Un vantail de chaque côté
const leaves = [-1, 1].map(side => {
    const leaf = new TransformNode(`doors.leaf.${side}`, scene);
    leaf.parent = wagonRoot;
    leaf.position.set(side * (HALF_WIDTH + 0.04), FLOOR_Y, DOOR_Z);
    for (const [model] of models) {
        const copy = model.createInstance(`${model.name}.${side}`);
        copy.parent     = leaf;
        copy.isPickable = false;
    }
    return leaf;
});

// Caisse invisible : depuis la voie, on ne traverse pas la voiture
const hull = MeshBuilder.CreateBox("doors.hull", { width:HALF_WIDTH * 2, height:2.8, depth:LENGTH }, scene);
hull.parent          = wagonRoot;
hull.position.y      = 2;
hull.isVisible       = false;
hull.isPickable      = false;
hull.checkCollisions = true;

let unlocked = false;
let opening  = 0; // 0 = fermées, 1 = ouvertes
export function unlockDoors():void {
    if( unlocked ) return;
    unlocked = true;
    lampMaterial.emissiveColor.copyFrom(FREE);
    playGate();
}
export function doorsUnlocked():boolean {
    return unlocked;
}
export function doorsOpen():boolean {
    return opening > 0.9;
}

hooksRenderLoop.set("doors.slide", (dt:number) => {
    const stopped = train.state === "idle" || train.state === "halted" || train.state === "arrived";
    const goal = unlocked && stopped ? 1 : 0;
    // On rapproche l'ouverture de son but d'au plus dt / 0.9 par image (≈ 0,9 s de course)
    opening += Math.sign(goal - opening) * Math.min(Math.abs(goal - opening), dt / 0.9);
    for (const leaf of leaves) leaf.position.z = DOOR_Z + SLIDE * opening;
});
