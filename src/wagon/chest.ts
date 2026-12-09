// src/wagon/chest.ts
import {ImportMeshAsync} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import {scene} from "./base.ts";
import {CHEST} from "./config.ts";

// Configurations
const { INITIAL_POS, INITIAL_ROTATION, INITIAL_SCALE, OPEN_ANIMATION_START, OPEN_ANIMATION_STOP } = CHEST;

/* IMPORT */
// Chemin RELATIF (./) : public/chest.glb est copié à la racine de build/, il est donc
// trouvé aussi bien en développement que dans le build autonome.
// « await » au niveau du module : les modules qui importent chest.ts attendent la fin du chargement.
const chest = await ImportMeshAsync("./chest.glb", scene);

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