import {
    MeshBuilder,
    StandardMaterial,
    TransformNode,
    Vector3,
Animation,
    AnimationEvent,
    Color3,
} from "@babylonjs/core";
import { LEVER } from "./config.ts";
import { scene } from "./base.ts";
import { closeDoor, openDoor } from "./door.ts";

// Configurations
const {
    INITIAL_POS,
    BASE_RADIUS, BASE_WIDTH,
    HANDLE_RADIUS, HANDLE_LENGTH,
    GRIP_LENGTH, GRIP_RADIUS,
    LED_RADIUS, LED_LIGHT_ON, LED_LIGHT_OFF,
    ZONE_RADIUS, ZONE_SEGMENTS
} = LEVER;
const LEVER_FRAMERATE   = 12;
const LEVER_DEACTIVATED = -Math.PI / 6;
const LEVER_ACTIVATED   = Math.PI / 6;
let activated = false;

// MATÉRIAUX
// LED allumée
const M_Led_On = new StandardMaterial('M_Lever_Led_On', scene);
M_Led_On.diffuseColor = LED_LIGHT_ON;
// LED éteinte
const M_Led_Off = new StandardMaterial('M_Lever_Led_Off', scene);
M_Led_Off.diffuseColor = LED_LIGHT_OFF;

// Groupe
export const leverRoot = new TransformNode('lever.root', scene);
leverRoot.position = INITIAL_POS;

// VISUEL
// Base
const leverBase    = MeshBuilder.CreateCylinder('lever.base', {diameter:BASE_RADIUS*2, height:BASE_WIDTH}, scene);
leverBase.rotation = new Vector3(Math.PI/2, 0, 0);
leverBase.parent   = leverRoot;
// Partie animée
const leverAnimated = new TransformNode('lever.animated', scene);
leverAnimated.parent = leverRoot;
// Manche
const leverHandle      = MeshBuilder.CreateCylinder('lever.handle', {diameter:HANDLE_RADIUS, height:HANDLE_LENGTH}, scene);
leverHandle.position.y = BASE_RADIUS / 2 + HANDLE_LENGTH / 2;
leverHandle.parent     = leverAnimated;
// Poignet
const leverGrip      = MeshBuilder.CreateCylinder('lever.grip', {diameter:GRIP_RADIUS, height:GRIP_LENGTH}, scene);
leverGrip.position.y = BASE_RADIUS / 2 + HANDLE_LENGTH - GRIP_LENGTH / 2 ;
leverGrip.parent     = leverAnimated;
// LED
const leverLed      = MeshBuilder.CreateSphere('lever.led', {diameter:LED_RADIUS*2});
leverLed.position.y = BASE_RADIUS / 2 + HANDLE_LENGTH ;
leverLed.parent     = leverAnimated;

// INTERACTIONS
// Zone de collision
const zonePoints: Vector3[] = [];
for (let i = 0; i <= ZONE_SEGMENTS; i++) {
    const angle = (i / ZONE_SEGMENTS) * Math.PI * 2;
    zonePoints.push(new Vector3(Math.cos(angle) * ZONE_RADIUS, 0.02, Math.sin(angle) * ZONE_RADIUS));
}
const leverZone = MeshBuilder.CreateDashedLines("lever.zone", { points: zonePoints, dashNb: 40 }, scene);
leverZone.color      = new Color3(1, 1, 0);
leverZone.parent     = leverRoot;
leverZone.isPickable = false;

// État par défaut
leverAnimated.rotation.z = LEVER_DEACTIVATED
leverLed.material        = M_Led_Off;

// ANIMATIONS
// Animations
function createAnimation(name:string, onHalf:() => void):Animation {
    const animation = new Animation(name, "rotation.z", LEVER_FRAMERATE, Animation.ANIMATIONTYPE_FLOAT, Animation.ANIMATIONLOOPMODE_CONSTANT);
    animation.addEvent(new AnimationEvent(LEVER_FRAMERATE/2, onHalf, true));
    return animation;
}
function playAnimation(animation:Animation, targetRotation:number):void {
    scene.stopAnimation(leverAnimated);
    animation.setKeys([
        { frame:0,               value:leverAnimated.rotation.z },
        { frame:LEVER_FRAMERATE, value:targetRotation           }
    ]);
    console.log(leverAnimated, [animation], 0, LEVER_FRAMERATE, false);
    scene.beginDirectAnimation(leverAnimated, [animation], 0, LEVER_FRAMERATE, false);
}
const LEVER_ACTIVATE_ANIMATION   = createAnimation("lever.on", () => {
    leverLed.material = M_Led_On;
    openDoor();
});
const LEVER_DEACTIVATE_ANIMATION = createAnimation("lever.off", () => {
    leverLed.material = M_Led_Off;
    closeDoor();
});

// ACTIONS
export function toggleLever():void {
    if( !activated ) activateLever();
    else deactivateLever();

    activated = !activated;
}
function activateLever():void {
    playAnimation(LEVER_ACTIVATE_ANIMATION, LEVER_ACTIVATED);
}
export function deactivateLever():void {
    playAnimation(LEVER_DEACTIVATE_ANIMATION, LEVER_DEACTIVATED);
}