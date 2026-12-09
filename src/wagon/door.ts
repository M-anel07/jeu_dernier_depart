import { Animation } from "@babylonjs/core/Animations/animation";
import { AnimationEvent } from "@babylonjs/core/Animations/animationEvent"; // [Ajout IA] pour déclencher du code à une image précise de l'animation
import { MeshBuilder, TransformNode } from "@babylonjs/core";
import { DOOR } from "./config.ts";
import { scene } from "./base.ts";


// Configurations
const { DOOR_WIDTH, DOOR_HEIGHT, DOOR_DEPTH, PILLAR_WIDTH, PILLAR_EXCEDENT, INITIAL_POS } = DOOR;
const PILLAR_SIZE = {
    width : PILLAR_WIDTH + PILLAR_EXCEDENT * 2,
    height: DOOR_HEIGHT,
    depth : DOOR_DEPTH + PILLAR_EXCEDENT * 2
};
const PILLAR_TRANSFORM_X = ( DOOR_WIDTH + PILLAR_SIZE.width ) / 2;
const PILLAR_TRANSFORM_Y = PILLAR_SIZE.height / 2;

// Groupe
export const doorRoot = new TransformNode('door.root', scene);
doorRoot.position = INITIAL_POS;

/* GÉNÉRATION DE LA PORTE */
// Porte
export const door      = MeshBuilder.CreateBox('door.door', { width:DOOR_WIDTH, height:DOOR_HEIGHT, depth:DOOR_DEPTH }, scene);
door.position.y = DOOR_HEIGHT / 2;
door.parent     = doorRoot;
// Pilier gauche
const leftPillar = MeshBuilder.CreateBox('door.left', PILLAR_SIZE, scene);
leftPillar.position.x = -PILLAR_TRANSFORM_X;
leftPillar.position.y = PILLAR_TRANSFORM_Y;
leftPillar.parent     = doorRoot;
// Pilier droite
const rightPillar = MeshBuilder.CreateBox('door.right', PILLAR_SIZE, scene);
rightPillar.position.x = PILLAR_TRANSFORM_X;
rightPillar.position.y = PILLAR_TRANSFORM_Y;
rightPillar.parent     = doorRoot;
// Pilier supérieur
const topPillar = MeshBuilder.CreateBox('door.top', {
    width : PILLAR_SIZE.height + PILLAR_EXCEDENT * 4,
    height: PILLAR_SIZE.width,
    depth : PILLAR_SIZE.depth
}, scene);
topPillar.position.y = DOOR_HEIGHT + PILLAR_SIZE.width / 2;
topPillar.parent     = doorRoot;

/* ANIMATIONS */
// Constantes
const DOOR_FRAMERATE = 48;
const DOOR_CLOSED_Y  = DOOR.DOOR_HEIGHT / 2;
const DOOR_OPEN_Y    = DOOR_CLOSED_Y + DOOR.DOOR_HEIGHT;
// Animations
const DOOR_TRANSLATE_ANIMATION = new Animation("door.slide", "position.y", DOOR_FRAMERATE, Animation.ANIMATIONTYPE_FLOAT, Animation.ANIMATIONLOOPMODE_CONSTANT);

// [Ajout IA] Signal "mi-chemin" : permet à d'autres fichiers (ex. le levier) d'être prévenus
// quand la porte est à la moitié de son animation, sans que door.ts ait à les connaître.
// Chaque fichier intéressé ajoute sa fonction dans cette liste avec hooksDoorHalfway.set(nom, fonction).
export const hooksDoorHalfway:Map<string, () => void> = new Map();
// [Ajout IA] Événement d'animation : se déclenche quand l'animation passe par la moitié (frame 24 sur 48)
// et appelle toutes les fonctions enregistrées ci-dessus.
DOOR_TRANSLATE_ANIMATION.addEvent(new AnimationEvent(DOOR_FRAMERATE / 2, () => {
    hooksDoorHalfway.forEach(hook => hook());
}));

/* CONTRÔLES */
export function openDoor():void {
    scene.stopAnimation(door);
    DOOR_TRANSLATE_ANIMATION.setKeys([
        { frame:0,         value:door.position.y   },
        { frame:DOOR_FRAMERATE, value:DOOR_OPEN_Y }
    ]);
    scene.beginDirectAnimation(door, [DOOR_TRANSLATE_ANIMATION], 0, DOOR_FRAMERATE, false);
}
export function closeDoor():void {
    scene.stopAnimation(door);
    DOOR_TRANSLATE_ANIMATION.setKeys([
        { frame:0,                    value:door.position.y },
        { frame:DOOR_FRAMERATE, value:DOOR_CLOSED_Y        }
    ]);
    scene.beginDirectAnimation(door, [DOOR_TRANSLATE_ANIMATION], 0, DOOR_FRAMERATE, false);
}
