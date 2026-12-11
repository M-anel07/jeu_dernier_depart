// src/wagon/lever.ts
import { Animation, AnimationEvent, Mesh, MeshBuilder, TransformNode, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { LEVER, PALETTE } from "./config.ts";
import { openDoor } from "./door.ts";
import { createMaterial } from "./materials.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { createSign } from "./signage.ts";
import { wagonRoot } from "./wagon.ts";
import { addToZones } from "./zones.ts";

/*
    Levier d'ARRÊT D'URGENCE de la voiture 6.
    Hiérarchie : wagonRoot → leverRoot (boîtier) → leverAnimated (pivot de la manette).
    Tourner leverAnimated autour de X abaisse la manette ; à mi-course, la LED passe au vert
    et la grille de sécurité s'ouvre.
*/

const { LOCAL_POS, ANGLE_IDLE, ANGLE_PULLED, LED_LIGHT_ON, LED_LIGHT_OFF } = LEVER;
const FRAMERATE = 24;

const red    = createMaterial("lever.red",   { color:PALETTE.ROUGE, emissive:PALETTE.ROUGE.scale(0.25) });
const metal  = createMaterial("lever.metal", { color:PALETTE.BETON, specular:0.7, roughness:80 });
const ledOn  = createMaterial("lever.ledOn",  { color:LED_LIGHT_ON,  emissive:LED_LIGHT_ON });
const ledOff = createMaterial("lever.ledOff", { color:LED_LIGHT_OFF, emissive:LED_LIGHT_OFF });

export const leverRoot = new TransformNode('lever.root', scene);
leverRoot.parent   = wagonRoot;
leverRoot.position = LOCAL_POS.clone();

// Boîtier rouge plaqué contre la cloison
const box = MeshBuilder.CreateBox('lever.base', { width:0.42, height:0.6, depth:0.08 }, scene);
box.parent   = leverRoot;
box.material = red;

// Partie animée : pivot, tige et poignée
const leverAnimated = new TransformNode('lever.animated', scene);
leverAnimated.parent     = leverRoot;
leverAnimated.position.z = -0.08;
leverAnimated.rotation.x = ANGLE_IDLE;
const handle = MeshBuilder.CreateCylinder('lever.handle', { diameter:0.06, height:0.34 }, scene);
handle.position.y = 0.17;
handle.parent     = leverAnimated;
handle.material   = metal;
const grip = MeshBuilder.CreateCylinder('lever.grip', { diameter:0.1, height:0.26 }, scene);
grip.rotation.z = Math.PI / 2;
grip.position.y = 0.34;
grip.parent     = leverAnimated;
grip.material   = red;

const led = MeshBuilder.CreateSphere('lever.led', { diameter:0.07 }, scene);
led.position.set(0.14, 0.24, -0.05);
led.parent   = leverRoot;
led.material = ledOff;

// Plaque réglementaire, sous le levier
const plaque = createSign('lever.plaque', {
    width:0.95, height:0.42, background:"#7f1d1d", border:PALETTE.HEX.BLANC, resolution:512,
    lines:[
        { text:"ARRÊT D'URGENCE.", size:0.24, weight:700, align:"center" },
        { text:"Ne pas actionner hors incident.", size:0.15, weight:500, align:"center" },
    ],
});
plaque.parent   = leverRoot;
plaque.position = new Vector3(0, -0.62, -0.01);

// Zone de clic : plus grande que le levier pour être facile à viser (invisible mais détectable)
export const leverHitbox = MeshBuilder.CreateBox('lever.hitbox', { width:0.9, height:1.1, depth:0.45 }, scene);
leverHitbox.parent     = leverRoot;
leverHitbox.position.z = -0.15;
leverHitbox.isVisible  = false;

/* PLOMBAGE : une cage jaune devant la manette. Elle se relève quand l'enquête est suffisante. */
const guardMaterial = createMaterial("lever.guard", { color:PALETTE.AMBRE, emissive:PALETTE.AMBRE.scale(0.35), specular:0.5 });
const guard = new TransformNode("lever.guard", scene);
guard.parent = leverRoot;
guard.position.set(0, 0.46, -0.06); // Charnière au-dessus du boîtier
const rod = MeshBuilder.CreateCylinder("lever.guard.rod", { diameter:0.035, height:1, tessellation:8 }, scene);
rod.material   = guardMaterial;
rod.isVisible  = false;
rod.isPickable = false;
addToZones(rod, ["wagon"]);
// Un barreau = une instance du cylindre unité, étirée à la bonne longueur
let bars = 0;
function guardBar(x:number, y:number, z:number, length:number, rx:number, rz:number):void {
    const bar = rod.createInstance(`lever.guard.bar.${bars++}`);
    bar.parent = guard;
    bar.position.set(x, y, z);
    bar.scaling.y = length;
    bar.rotation.set(rx, 0, rz);
    bar.isPickable = false;
}
for (const x of [-0.18, 0, 0.18]) guardBar(x, -0.24, -0.3, 0.48, 0, 0);     // Barreaux verticaux
for (const y of [0, -0.48]) guardBar(0, y, -0.3, 0.4, 0, Math.PI / 2);      // Traverses
for (const x of [-0.18, 0.18]) guardBar(x, 0, -0.17, 0.26, Math.PI / 2, 0); // Bras de charnière

const sealSign = createSign("lever.seal", {
    width:1.15, height:0.26, emissive:true, glow:0.9, background:PALETTE.HEX.BLEU_NUIT, border:PALETTE.HEX.AMBRE,
    lines:[
        { text:"PLOMBÉ",                            size:0.34, weight:700, align:"center", color:PALETTE.HEX.AMBRE },
        { text:"Constatez l'incident avant d'agir", size:0.26, align:"center" },
    ],
});
sealSign.parent     = leverRoot;
sealSign.position   = new Vector3(0, 0.66, -0.01);
sealSign.isPickable = false;

let guardOpen = false;
export function openLeverGuard():void {
    if( guardOpen ) return;
    guardOpen = true;
    sealSign.setEnabled(false);
}
hooksRenderLoop.set("lever.guard", (dt:number) => {
    // Rotation positive autour de la charnière : la cage part vers l'avant puis monte
    if( guardOpen ) guard.rotation.x = Math.min(2.1, guard.rotation.x + dt * 3);
});

export const leverVisuals = [box, handle, grip] as Mesh[];
for (const mesh of [box, handle, grip, led, plaque]) addToZones(mesh, ["wagon"]);

/* ANIMATION */
const pullAnimation = new Animation("lever.pull", "rotation.x", FRAMERATE, Animation.ANIMATIONTYPE_FLOAT, Animation.ANIMATIONLOOPMODE_CONSTANT);
pullAnimation.setKeys([
    { frame:0,         value:ANGLE_IDLE },
    { frame:FRAMERATE, value:ANGLE_PULLED },
]);
pullAnimation.addEvent(new AnimationEvent(FRAMERATE / 2, () => {
    led.material = ledOn;
    openDoor();
}, true));

export let leverPulled = false;
// Un arrêt d'urgence ne s'actionne qu'une fois
export function pullLever():void {
    if( leverPulled ) return;
    leverPulled = true;
    scene.beginDirectAnimation(leverAnimated, [pullAnimation], 0, FRAMERATE, false);
}
