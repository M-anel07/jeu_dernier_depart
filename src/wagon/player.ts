// src/wagon/player.ts
import { Camera, Mesh, MeshBuilder, Scalar, TransformNode, UniversalCamera, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { CONTROLS, PLAYER } from "./config.ts";
import { hooksMouseMove, isPlaying } from "./controls/mouse.ts";
import { hooksKeyboard, hooksKeyPress, type Keys } from "./controls/keyboard.ts";
import { isWalkable, wagonRoot } from "./wagon.ts";
import { STATION, WAGON } from "./config.ts";
import { setPrompt } from "./hud.ts";
import { settings } from "./settings.ts";
import { setFootsteps } from "./samples.ts";

/*
    Le voyageur de la place 42, vu en première personne (FPS) EN PERMANENCE : marche,
    exploration, wagon, tunnel et frayeurs (aucun changement de vue ne doit les annoncer).

    Hiérarchie (parenting) :
        playerRoot (Mesh vide, aux pieds)  ← tourne autour de Y (regard gauche/droite)
          ├─ playerBody (capsule invisible)  ← utilisée pour les tests de contact
          └─ cameraPivot (à hauteur des yeux) ← tourne autour de X (regard haut/bas)
               └─ playerCamera
    Séparer les deux rotations évite l'effet de « roulis » : la tête ne penche jamais sur le côté.
*/

/* VARIABLES */
// Configurations
const { MOUSE_SENSITIVITY, PITCH_MIN, PITCH_MAX, MOVE_SPEED, RUN_MULTIPLIER, ACCELERATION, GRAVITY, JUMP_SPEED, CLIMB_TIME } = CONTROLS;
const { DIAMETER, HEIGHT, EYE_HEIGHT, SEATED_EYE, INITIAL_POS, INITIAL_YAW, INITIAL_PITCH, FOV, NEAR_CLIP, BOB_FREQUENCY, BOB_AMPLITUDE } = PLAYER;
// États
// frozen : le joueur examine un objet ; bag : le sac est ouvert. Dans les deux cas il ne marche pas.
// suspended : fin du jeu (collapse.ts), le décor s'effondre ; plus de gravité, le voyageur reste en l'air
export const playerLock = { frozen:false, bag:false, suspended:false };
export let playerSeated  = false; // Assis dans la voiture 6
export let playerReady   = false;
export let playerOnBoard = false;

/* ROOT (collisions) */
// Un Mesh sans géométrie : invisible, mais il possède moveWithCollisions().
// Babylon représente le joueur par un ELLIPSOÏDE de collision (demi-axes ci-dessous),
// décalé vers le haut pour que playerRoot.position corresponde aux pieds.
export const playerRoot = new Mesh("player.root", scene);
playerRoot.position        = INITIAL_POS.clone(); // clone : on ne modifie jamais la constante de config
playerRoot.rotation.y      = INITIAL_YAW;
playerRoot.isPickable      = false;
playerRoot.ellipsoid       = new Vector3(DIAMETER / 2, HEIGHT / 2, DIAMETER / 2);
playerRoot.ellipsoidOffset = new Vector3(0, HEIGHT / 2, 0);

/* CORPS */
// Capsule invisible (on ne voit pas son propre corps en FPS), gardée pour les détections de contact
export const playerBody = MeshBuilder.CreateCapsule("player.body", { radius:DIAMETER / 2, height:HEIGHT }, scene);
playerBody.position.y = HEIGHT / 2;
playerBody.parent     = playerRoot;
playerBody.isVisible  = false;
playerBody.isPickable = false; // Le rayon du réticule ne doit pas toucher le joueur lui-même

/* CAMÉRA FPS */
// Pivot à hauteur des yeux : il porte l'inclinaison verticale (pitch)
export const cameraPivot = new TransformNode("player.cameraPivot", scene);
cameraPivot.parent     = playerRoot;
cameraPivot.position.y = EYE_HEIGHT;
cameraPivot.rotation.x = INITIAL_PITCH; // Inclinaison de départ (rotation.x > 0 : le regard descend)
// Caméra placée exactement au pivot ; sans rotation propre, elle regarde vers +Z local
export const playerCamera = new UniversalCamera("player.camera", Vector3.Zero(), scene);
playerCamera.parent = cameraPivot;
playerCamera.inputs.clear();       // Les entrées par défaut sont remplacées par nos propres contrôles
// Champ de vision fixé à l'HORIZONTALE : Babylon en déduit l'angle vertical selon la forme
// de la fenêtre. Le cadrage latéral (quai, voie, mur du fond) est donc le même sur tous les écrans,
// et sur un écran large le haut de l'image n'est plus « rogné » (néon coupé).
playerCamera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
playerCamera.fov     = FOV;
playerCamera.minZ    = NEAR_CLIP;
scene.activeCamera = playerCamera;

/* DÉPLACEMENTS */
const velocity    = Vector3.Zero(); // Vitesse horizontale courante (m/s)
const targetVel   = Vector3.Zero(); // Vitesse visée d'après le clavier
const step        = Vector3.Zero(); // Déplacement de l'image (réutilisé pour éviter les allocations)
let verticalSpeed = 0;              // Vitesse verticale (chute)
let bobPhase      = 0;              // Phase du balancement de tête
let groundedFor   = 0;              // Marge après le dernier contact avec le sol (autorise le saut)

/* REMONTER DE LA VOIE : le quai (1,10 m) est trop haut pour un saut, on s'y hisse avec Espace */
const { HEIGHT:QUAY_Y, EDGE_X, Z_START } = STATION.PLATFORM;
const climbFrom = Vector3.Zero(), climbTo = Vector3.Zero();
let climbing = -1; // Avancement de 0 à 1 (−1 : on ne grimpe pas)
// Sur la voie, au pied du bord du quai ?
function canClimb():boolean {
    const p = playerRoot.position;
    return !playerOnBoard && p.y < QUAY_Y - 0.3 && p.x > EDGE_X - 1.2 && p.x < EDGE_X
        && p.z > Z_START && p.z < STATION.TRACK_BLOCK_Z;
}

function movePlayer(keys:Keys, dt:number):void {
    dt = Math.min(dt, 0.1);       // Protection contre un énorme dt (onglet en arrière-plan)

    // Fin du jeu : le sol disparaît, mais le voyageur ne tombe pas (et n'est pas replacé au début du quai)
    if( playerLock.suspended ) {
        velocity.setAll(0);
        verticalSpeed = 0;
        setFootsteps(null, 0);
        return;
    }
    setPrompt("climb", climbing < 0 && canClimb() ? "Espace : remonter sur le quai" : "");
    if( climbing >= 0 ) {
        // Deux temps : on monte à la hauteur du quai, puis on bascule dessus
        climbing = Math.min(1, climbing + dt / CLIMB_TIME);
        const up = Math.min(1, climbing / 0.6), over = Math.max(0, (climbing - 0.6) / 0.4);
        playerRoot.position.set(
            climbFrom.x + (climbTo.x - climbFrom.x) * over,
            climbFrom.y + (climbTo.y - climbFrom.y) * up,
            climbFrom.z,
        );
        if( climbing === 1 ) { climbing = -1; stopMotion(); }
        setFootsteps(null, 0); // Pendant l'escalade, le joueur ne marche pas
        return;
    }

    // 1. Lecture du clavier (codes physiques : ZQSD en AZERTY = WASD en QWERTY, voir keyboard.ts)
    let forward = 0, strafe = 0;
    if( isPlaying() && !playerLock.frozen && !playerLock.bag ) { // Immobile en pause, en lisant ou sac ouvert
        if (keys["KeyW"] || keys["ArrowUp"])    forward += 1;
        if (keys["KeyS"] || keys["ArrowDown"])  forward -= 1;
        if (keys["KeyD"] || keys["ArrowRight"]) strafe  += 1;
        if (keys["KeyA"] || keys["ArrowLeft"])  strafe  -= 1;
    }
    // En diagonale, on normalise pour ne pas aller √2 fois plus vite
    const len = Math.hypot(forward, strafe);
    if( len > 0 ) { forward /= len; strafe /= len; }
    const running = keys["ShiftLeft"] || keys["ShiftRight"];
    const speed   = MOVE_SPEED * (running ? RUN_MULTIPLIER : 1);

    // 2. Directions dans le monde à partir de l'angle de lacet (yaw) θ du joueur.
    //    Une rotation de θ autour de Y envoie l'avant local (0,0,1) sur (sin θ, 0, cos θ)
    //    et la droite locale (1,0,0) sur (cos θ, 0, −sin θ).
    const yaw = playerRoot.rotation.y;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    targetVel.set(
        (sin * forward + cos * strafe) * speed,
        0,
        (cos * forward - sin * strafe) * speed
    );

    // 3. Inertie : la vitesse rejoint la vitesse visée de façon exponentielle.
    //    k = 1 − e^(−a·dt) donne le même ressenti quel que soit le nombre d'images par seconde.
    const k = 1 - Math.exp(-ACCELERATION * dt);
    velocity.addInPlace(targetVel.subtract(velocity).scaleInPlace(k));

    // À bord : playerRoot est ENFANT du wagon, sa position et ses vitesses sont donc LOCALES.
    // On avance axe par axe pour pouvoir glisser le long des sièges.
    if( playerOnBoard ) {
        setFootsteps(null, 0); // À bord : pas de bruit de pas sur les dalles ni le ballast
        // La hauteur des yeux rejoint en douceur la position assise ou debout
        const eye = playerSeated ? SEATED_EYE : EYE_HEIGHT;
        cameraPivot.position.y += (eye - cameraPivot.position.y) * (1 - Math.exp(-8 * dt));
        if( playerSeated ) { stopMotion(); return; } // Assis : on regarde autour de soi, sans marcher
        const x = playerRoot.position.x + velocity.x * dt;
        const z = playerRoot.position.z + velocity.z * dt;
        if( isWalkable(x, playerRoot.position.z) ) playerRoot.position.x = x;
        if( isWalkable(playerRoot.position.x, z) ) playerRoot.position.z = z;
        // Saut à bord : même gravité, le plancher du wagon sert de sol
        verticalSpeed -= GRAVITY * dt;
        playerRoot.position.y = Math.max(WAGON.FLOOR_Y, playerRoot.position.y + verticalSpeed * dt);
        if( playerRoot.position.y === WAGON.FLOOR_Y ) { verticalSpeed = 0; groundedFor = 0.12; }
        else groundedFor -= dt;
        return;
    }

    // 4. Déplacement horizontal avec collisions : Babylon fait glisser l'ellipsoïde le long des murs
    playerRoot.computeWorldMatrix(true);
    velocity.scaleToRef(dt, step);
    playerRoot.moveWithCollisions(step);

    // 5. Gravité, appliquée séparément (évite de « freiner » la marche contre le sol).
    //    Si le sol nous a arrêtés plus tôt que prévu, on est posé : la vitesse de chute repart de zéro.
    //    En montée (saut), un arrêt prématuré signifie qu'on a heurté un plafond.
    verticalSpeed -= GRAVITY * dt;
    const expectedY = playerRoot.position.y + verticalSpeed * dt;
    step.set(0, verticalSpeed * dt, 0);
    playerRoot.computeWorldMatrix(true);
    playerRoot.moveWithCollisions(step);
    groundedFor -= dt;
    if( verticalSpeed <= 0 && playerRoot.position.y > expectedY + 0.0002 ) {
        verticalSpeed = 0;
        groundedFor   = 0.12; // Au sol (la marge absorbe les images sans contact détecté)
    } else if( verticalSpeed > 0 && playerRoot.position.y < expectedY - 0.01 ) verticalSpeed = 0;

    // 6. Filet de sécurité (pas de mort ni d'échec) : si le joueur passe sous le décor,
    //    il est replacé discrètement au début du quai.
    if( playerRoot.position.y < -30 ) {
        playerRoot.position.copyFrom(INITIAL_POS);
        verticalSpeed = 0;
        velocity.setAll(0);
    }

    // 7. Balancement de la tête : sinusoïde dont la phase avance avec la distance parcourue.
    //    L'amplitude est proportionnelle à la vitesse → elle s'éteint en douceur à l'arrêt.
    const horizontalSpeed = Math.hypot(velocity.x, velocity.z);
    if( groundedFor > 0 ) bobPhase += horizontalSpeed * dt * BOB_FREQUENCY * Math.PI; // Pas de balancement en l'air
    const bobAmount = Math.min(horizontalSpeed / MOVE_SPEED, 1.5) * BOB_AMPLITUDE;
    cameraPivot.position.y = EYE_HEIGHT + Math.sin(bobPhase) * bobAmount;

    // 8. Bruit des pas (fichiers pas_quai / pas_rails de samples.ts) : seulement au sol, à pied.
    //    Sur la voie (plus bas que le quai) c'est le ballast ; sinon, les dalles du quai.
    // Dans le village (x < -9), on marche sur des pavés : le même son que le quai.
    const surface = groundedFor > 0 ? (playerRoot.position.y < QUAY_Y - 0.3 && playerRoot.position.x > -9 ? "rails" : "quai") : null;
    setFootsteps(surface, horizontalSpeed / MOVE_SPEED);
}

/* REGARD (souris) */
function pivotCamera(event:PointerEvent):void {
    // Document en main (hands.ts), sac ouvert ou souvenir : la vue est BLOQUÉE, on lit sans que le
    // regard dérive (le document est collé à la caméra et rien ne doit le recouvrir)
    if( playerLock.frozen || playerLock.bag || !isPlaying() ) return;
    // Certains navigateurs envoient parfois un saut énorme en mode pointer lock : on le borne
    const dx = Scalar.Clamp(event.movementX, -200, 200);
    const dy = Scalar.Clamp(event.movementY, -200, 200);
    // Gauche / Droite : rotation du corps entier autour de Y
    playerRoot.rotation.y += dx * MOUSE_SENSITIVITY * settings.sensitivity;
    // Haut / Bas : rotation du pivot autour de X, bornée pour ne pas se « casser la nuque »
    cameraPivot.rotation.x = Scalar.Clamp(cameraPivot.rotation.x + dy * MOUSE_SENSITIVITY * settings.sensitivity, PITCH_MIN, PITCH_MAX);
}

/* SAUT (Espace), ou rétablissement sur le quai depuis la voie */
hooksKeyPress.set("player.jump", (code:string) => {
    if( code !== "Space" || !isPlaying() || playerLock.frozen || playerLock.bag || playerSeated || climbing >= 0 ) return;
    if( canClimb() ) {
        climbFrom.copyFrom(playerRoot.position);
        climbTo.set(EDGE_X + 0.6, QUAY_Y + 0.02, playerRoot.position.z);
        climbing = 0;
    } else if( groundedFor > 0 ) {
        verticalSpeed = JUMP_SPEED;
        groundedFor   = 0;
    }
});

// Gestion des événements
hooksKeyboard.set('player.move', movePlayer);
hooksMouseMove.set('player.pivotCamera', pivotCamera);

/* MONTÉE / DESCENTE DU WAGON */
// Remise à zéro de l'inertie lors d'un changement de repère
function stopMotion():void {
    verticalSpeed = 0;
    velocity.setAll(0);
}
/* S'ASSEOIR / SE LEVER (à bord) : position locale au wagon, la vue reste en première personne */
// seat : centre du siège dans le repère du wagon
export function sitDown(seat:Vector3):void {
    if( !playerOnBoard ) return;
    playerSeated = true;
    // Côté fenêtre (la place 42), dos au dossier, le regard un peu tourné vers la vitre
    playerRoot.position.set(Math.sign(seat.x) * 1.4, WAGON.FLOOR_Y, seat.z + 0.1);
    playerRoot.rotation.y = Math.sign(seat.x) * 0.35;
    cameraPivot.rotation.x = 0.02;
    stopMotion();
}
export function standUp():void {
    if( !playerSeated ) return;
    playerSeated = false;
    playerRoot.position.x = Math.sign(playerRoot.position.x) * 0.4; // De retour dans le couloir
}
// Monter : le joueur devient ENFANT du wagon. Ses coordonnées passent en repère local :
// on soustrait le lacet du wagon pour que le regard et le corps ne « sautent » pas.
export function setOnBoard():void {
    const side = Vector3.TransformCoordinates(playerRoot.position, wagonRoot.getWorldMatrix().clone().invert()).x;
    playerRoot.parent = wagonRoot;
    playerRoot.position.set(Math.sign(side || 1) * 0.9, WAGON.FLOOR_Y, WAGON.DOOR_Z); // Juste après la porte
    playerRoot.rotation.y = 0; // Face à l'avant : le levier est visible
    playerOnBoard = true;
    stopMotion();
}
// Descendre : on repasse en repère monde, du côté du quai (side : +1 droite, −1 gauche du wagon)
export function setOutBoard(side:number, lookAt?:Vector3):void {
    const world = wagonRoot.computeWorldMatrix(true);
    const door  = new Vector3(side * (WAGON.HALF_WIDTH + 1), WAGON.FLOOR_Y, WAGON.DOOR_Z);
    playerRoot.parent = null;
    Vector3.TransformCoordinatesToRef(door, world, playerRoot.position);
    playerRoot.position.y += 0.05;
    // Face au point demandé, sinon dans le sens de la rame
    const yaw = lookAt
        ? Math.atan2(lookAt.x - playerRoot.position.x, lookAt.z - playerRoot.position.z)
        : wagonRoot.rotation.y;
    playerRoot.rotation.y = yaw;
    playerOnBoard = false;
    playerSeated  = false;
    stopMotion();
}

// Le personnage est prêt à être utilisé
setTimeout(() => { // On attend 100ms pour que le joueur soit prêt à être utilisé
    playerReady = true; // On met à jour l'état du joueur pour indiquer qu'il est prêt à être utilisé
}, 100); // On attend 100ms pour que le joueur soit prêt à être utilisé
