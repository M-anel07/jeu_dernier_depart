// src/wagon/door.ts
import { Animation, AnimationEvent, Mesh, MeshBuilder, TransformNode } from "@babylonjs/core";
import { scene } from "./base.ts";
import { DOOR } from "./config.ts";
import { MATERIALS } from "./materials.ts";
import { createSign } from "./signage.ts";
import { addToZones } from "./zones.ts";

/*
    Grille de sécurité en travers de la voie. Elle bloque le départ tant que le levier
    d'arrêt d'urgence n'a pas été actionné, puis remonte entre ses deux piliers.
*/

const { DOOR_WIDTH, DOOR_HEIGHT, DOOR_DEPTH, PILLAR_WIDTH, PILLAR_EXCEDENT, INITIAL_POS } = DOOR;

export const doorRoot = new TransformNode('door.root', scene);
doorRoot.position = INITIAL_POS;

/* GRILLE : barreaux verticaux + trois traverses, fusionnés en un seul mesh centré sur son milieu */
const bars:Mesh[] = [];
function bar(width:number, height:number, x:number, y:number):void {
    const mesh = MeshBuilder.CreateBox(`door.bar.${bars.length}`, { width, height, depth:DOOR_DEPTH }, scene);
    mesh.position.set(x, y, 0);
    bars.push(mesh);
}
for (let x = -DOOR_WIDTH / 2 + 0.05; x <= DOOR_WIDTH / 2; x += 0.3) bar(0.07, DOOR_HEIGHT, x, 0);
for (const y of [-DOOR_HEIGHT / 2 + 0.2, 0, DOOR_HEIGHT / 2 - 0.1]) bar(DOOR_WIDTH, 0.14, 0, y);
export const door = Mesh.MergeMeshes(bars, true)!;
door.name       = 'door.door';
door.material   = MATERIALS.steelPlain;
door.position.y = DOOR_HEIGHT / 2;
door.parent     = doorRoot;
addToZones(door, ["hall"]); // La grille est au fond de la halle : éclairée comme elle

// Panneau d'avertissement fixé sur la grille (il monte avec elle)
const warning = createSign('door.sign', {
    width:2.4, height:0.5, background:"#7f1d1d", border:"#F8FAFC",
    lines:[{ text:"VOIE 6 - ACCÈS INTERDIT", size:0.42, weight:700, align:"center" }],
});
warning.parent     = door;
warning.position.z = -DOOR_DEPTH / 2 - 0.02;

/* PILIERS ET LINTEAU */
const side = PILLAR_WIDTH + PILLAR_EXCEDENT * 2;
for (const s of [-1, 1]) {
    const pillar = MeshBuilder.CreateBox(`door.pillar.${s}`, { width:side, height:DOOR_HEIGHT + 0.4, depth:side }, scene);
    pillar.position.set(s * (DOOR_WIDTH + PILLAR_WIDTH) / 2, (DOOR_HEIGHT + 0.4) / 2, 0);
    pillar.parent   = doorRoot;
    pillar.material = MATERIALS.concreteDark;
    addToZones(pillar, ["hall"]);
}
const lintel = MeshBuilder.CreateBox('door.top', { width:DOOR_WIDTH + side * 2, height:0.25, depth:side }, scene);
lintel.position.y = DOOR_HEIGHT + 0.5;
lintel.parent     = doorRoot;
lintel.material   = MATERIALS.concreteDark;
addToZones(lintel, ["hall"]);

/* ANIMATIONS */
const DOOR_FRAMERATE = 48;
const DOOR_CLOSED_Y  = DOOR_HEIGHT / 2;
const DOOR_OPEN_Y    = DOOR_CLOSED_Y + DOOR_HEIGHT;
const DOOR_TRANSLATE_ANIMATION = new Animation("door.slide", "position.y", DOOR_FRAMERATE, Animation.ANIMATIONTYPE_FLOAT, Animation.ANIMATIONLOOPMODE_CONSTANT);

// Signal « mi-chemin » : d'autres modules peuvent s'abonner sans que door.ts les connaisse
export const hooksDoorHalfway:Map<string, () => void> = new Map();
DOOR_TRANSLATE_ANIMATION.addEvent(new AnimationEvent(DOOR_FRAMERATE / 2, () => {
    hooksDoorHalfway.forEach(hook => hook());
}));

/* CONTRÔLES */
function slideTo(target:number):void {
    scene.stopAnimation(door);
    DOOR_TRANSLATE_ANIMATION.setKeys([
        { frame:0,              value:door.position.y },
        { frame:DOOR_FRAMERATE * 2.5, value:target },
    ]);
    scene.beginDirectAnimation(door, [DOOR_TRANSLATE_ANIMATION], 0, DOOR_FRAMERATE * 2.5, false);
}
export function openDoor():void {
    slideTo(DOOR_OPEN_Y);
}
export function closeDoor():void {
    slideTo(DOOR_CLOSED_Y);
}
