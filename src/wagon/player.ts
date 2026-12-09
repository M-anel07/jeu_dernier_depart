import { scene } from "./base.ts";
import { MeshBuilder, Scalar, TransformNode, UniversalCamera, Vector3 } from "@babylonjs/core";
import { CONTROLS, PLAYER } from "./config.ts";
import { hooksMouseMove } from "./controls/mouse.ts";
import { hooksKeyboard, type Keys } from "./controls/keyboard.ts";
import { wagonHitbox, wagonRoot } from "./wagon.ts";

/* VARIABLES */
// Configurations
const { MOUSE_SENSITIVITY, PITCH_MIN, PITCH_MAX, MOVE_SPEED } = CONTROLS;
const { DIAMETER, HEIGHT, NOSE_POS, INITIAL_POS, CAM_DISTANCE, CAM_HEIGHT } = PLAYER;
// États
export let playerReady   = false;
export let playerOnBoard = false;

// Root
export const playerRoot = new TransformNode('player.root', scene);
playerRoot.position = INITIAL_POS;

/* GÉNÉRATION DU PERSONNAGE */
// Corps
export const playerBody      = MeshBuilder.CreateCapsule("player.body", { radius:DIAMETER/2, height:HEIGHT }, scene);
playerBody.position.y = HEIGHT / 2;
playerBody.parent     = playerRoot;
// Nez
const playerNose      = MeshBuilder.CreateSphere("player.nose", { diameter:DIAMETER/4, segments:8 }, scene);
playerNose.position.y = HEIGHT * NOSE_POS;
playerNose.position.z = DIAMETER / 2;
playerNose.parent     = playerRoot;

/* CAMÉRA */
// Point de pivot pour permettre de regarder en haut en bas
export const cameraPivot      = new TransformNode("player.cameraPivot", scene);
cameraPivot.parent     = playerRoot;
cameraPivot.position.y = CAM_HEIGHT;
cameraPivot.position.x = DIAMETER / 2;
// Création de placement de la caméra
const camera    = new UniversalCamera("player.camera", new Vector3(0, 0, -CAM_DISTANCE), scene);
camera.parent   = cameraPivot;
camera.setTarget(Vector3.Zero());
scene.activeCamera = camera;

/* VARIABLES */
// Mouvements du personnage
function movePlayer(keys:Keys, dt:number):void {
    if( playerOnBoard ) return;

    let move = 0;
    if (keys["KeyW"] || keys["ArrowUp"])   move += 1;
    if (keys["KeyS"] || keys["ArrowDown"]) move -= 1;
    if (keys["KeyA"] || keys["ArrowLeft"])  playerRoot.rotation.y -= MOVE_SPEED * dt;
    if (keys["KeyD"] || keys["ArrowRight"]) playerRoot.rotation.y += MOVE_SPEED * dt;
    if (move !== 0) {
        const forward = playerRoot.forward; // direction du regard, déjà tournée
        playerRoot.position.addInPlace(forward.scale(move * MOVE_SPEED * dt));
    }
}
// Mouvements de la caméra
function pivotCamera(event:PointerEvent):void {
    // Gauche / Droite
    playerRoot.rotation.y += event.movementX * MOUSE_SENSITIVITY;
    // Haut / Bas
    cameraPivot.rotation.x = Scalar.Clamp(
        cameraPivot.rotation.x + event.movementY * MOUSE_SENSITIVITY,
        PITCH_MIN,
        PITCH_MAX
    );
}
// Gestion des événements
hooksKeyboard.set('player.move', movePlayer);
hooksMouseMove.set('player.pivotCamera', pivotCamera);

/* CONTRÔLES */
export function setOnBoard() { // Le joueur est à bord du wagon
    playerOnBoard       = true; // On met à jour l'état du joueur pour indiquer qu'il est à bord du wagon
    playerRoot.position = wagonRoot.position; // On met à jour la position du joueur pour qu'il soit à la même position que le wagon
    wagonHitbox.dispose(); // On supprime la hitbox du wagon pour éviter les collisions avec le joueur
}
export function setOutBoard() { // Le joueur est hors du wagon
    playerRoot.position = Vector3.Zero().add(wagonRoot.position).add(new Vector3(1.5, 0, 0)); // On met à jour la position du joueur pour qu'il soit à côté du wagon
    playerOnBoard       = false; // On met à jour l'état du joueur pour indiquer qu'il est hors du wagon
}

// Le personnage est prêt à être utilisé
setTimeout(() => { // On attend 100ms pour que le joueur soit prêt à être utilisé
    playerReady = true; // On met à jour l'état du joueur pour indiquer qu'il est prêt à être utilisé
}, 100); // On attend 100ms pour que le joueur soit prêt à être utilisé
