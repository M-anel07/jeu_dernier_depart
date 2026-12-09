import {ImportMeshAsync} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import {scene} from "./base.ts";
import {CHEST} from "./config.ts";

// Configurations
const { INITIAL_POS, INITIAL_ROTATION, INITIAL_SCALE, OPEN_ANIMATION_START, OPEN_ANIMATION_STOP } = CHEST;

/* IMPORT */
const chest = await ImportMeshAsync("/chest.glb", scene);
console.log(chest)

/* AFFICHAGE */
// Lecture du root
export const chestRoot = chest.meshes[0];
// Arrêt des animations
chest.animationGroups.forEach(group => group.stop());
// Placement dans le monde
chestRoot.position = INITIAL_POS;
chestRoot.rotation = INITIAL_ROTATION;
chestRoot.scaling  = INITIAL_SCALE;

/* CONTRÔLES */
export function openChest() {
    chest.animationGroups
        .find(group => group.name === "Animation")
        ?.start(false, 1, OPEN_ANIMATION_START, OPEN_ANIMATION_STOP);
}