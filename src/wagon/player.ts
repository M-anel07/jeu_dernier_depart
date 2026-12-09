// src/wagon/player.ts
import { Camera, Mesh, MeshBuilder, Scalar, TransformNode, UniversalCamera, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { CONTROLS, PLAYER } from "./config.ts";
import { hooksMouseMove, isPointerLocked } from "./controls/mouse.ts";
import { hooksKeyboard, type Keys } from "./controls/keyboard.ts";
import { wagonHitbox, wagonRoot } from "./wagon.ts";

/*
    Le voyageur de la place 42, en vue à la première personne (FPS).

    Hiérarchie (parenting) :
        playerRoot (Mesh vide, aux pieds)  ← tourne autour de Y (regard gauche/droite)
          ├─ playerBody (capsule invisible)  ← utilisée pour les tests de contact (wagon, porte)
          └─ cameraPivot (à hauteur des yeux) ← tourne autour de X (regard haut/bas)
               └─ playerCamera
    Séparer les deux rotations évite l'effet de « roulis » : la tête ne penche jamais sur le côté.
*/

/* VARIABLES */
// Configurations
const { MOUSE_SENSITIVITY, PITCH_MIN, PITCH_MAX, MOVE_SPEED, RUN_MULTIPLIER, ACCELERATION, GRAVITY } = CONTROLS;
const { DIAMETER, HEIGHT, EYE_HEIGHT, INITIAL_POS, INITIAL_YAW, INITIAL_PITCH, FOV, NEAR_CLIP, BOB_FREQUENCY, BOB_AMPLITUDE } = PLAYER;
// États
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

function movePlayer(keys:Keys, dt:number):void {
    if( playerOnBoard ) return;   // À bord, c'est le wagon qui transporte le joueur
    dt = Math.min(dt, 0.1);       // Protection contre un énorme dt (onglet en arrière-plan)

    // 1. Lecture du clavier (codes physiques : ZQSD en AZERTY = WASD en QWERTY, voir keyboard.ts)
    let forward = 0, strafe = 0;
    if( isPointerLocked() ) {     // En pause (souris libérée), le personnage ne bouge pas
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

    // 4. Déplacement horizontal avec collisions : Babylon fait glisser l'ellipsoïde le long des murs
    playerRoot.computeWorldMatrix(true);
    velocity.scaleToRef(dt, step);
    playerRoot.moveWithCollisions(step);

    // 5. Gravité, appliquée séparément (évite de « freiner » la marche contre le sol).
    //    Si le sol nous a arrêtés plus tôt que prévu, on est posé : la vitesse de chute repart de zéro.
    verticalSpeed -= GRAVITY * dt;
    const expectedY = playerRoot.position.y + verticalSpeed * dt;
    step.set(0, verticalSpeed * dt, 0);
    playerRoot.computeWorldMatrix(true);
    playerRoot.moveWithCollisions(step);
    if( playerRoot.position.y > expectedY + 0.001 ) verticalSpeed = 0;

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
    bobPhase += horizontalSpeed * dt * BOB_FREQUENCY * Math.PI;
    const bobAmount = Math.min(horizontalSpeed / MOVE_SPEED, 1.5) * BOB_AMPLITUDE;
    cameraPivot.position.y = EYE_HEIGHT + Math.sin(bobPhase) * bobAmount;
}

/* REGARD (souris) */
function pivotCamera(event:PointerEvent):void {
    // Certains navigateurs envoient parfois un saut énorme en mode pointer lock : on le borne
    const dx = Scalar.Clamp(event.movementX, -200, 200);
    const dy = Scalar.Clamp(event.movementY, -200, 200);
    // Gauche / Droite : rotation du corps entier autour de Y
    playerRoot.rotation.y += dx * MOUSE_SENSITIVITY;
    // Haut / Bas : rotation du pivot autour de X, bornée pour ne pas se « casser la nuque »
    cameraPivot.rotation.x = Scalar.Clamp(cameraPivot.rotation.x + dy * MOUSE_SENSITIVITY, PITCH_MIN, PITCH_MAX);
}

// Gestion des événements
hooksKeyboard.set('player.move', movePlayer);
hooksMouseMove.set('player.pivotCamera', pivotCamera);

/* CONTRÔLES (montée / descente du wagon — seront réécrits à l'étape 3 avec un vrai parenting) */
export function setOnBoard() { // Le joueur est à bord du wagon
    playerOnBoard       = true; // On met à jour l'état du joueur pour indiquer qu'il est à bord du wagon
    playerRoot.position = wagonRoot.position; // Même objet Vector3 que le wagon : le joueur suit le wagon
    wagonHitbox.dispose(); // On supprime la hitbox du wagon pour éviter les collisions avec le joueur
}
export function setOutBoard() { // Le joueur est hors du wagon
    playerRoot.position = Vector3.Zero().add(wagonRoot.position).add(new Vector3(1.5, 0, 0)); // Copie indépendante, à côté du wagon
    playerOnBoard       = false; // On met à jour l'état du joueur pour indiquer qu'il est hors du wagon
    verticalSpeed       = 0;
    velocity.setAll(0);
}

// Le personnage est prêt à être utilisé
setTimeout(() => { // On attend 100ms pour que le joueur soit prêt à être utilisé
    playerReady = true; // On met à jour l'état du joueur pour indiquer qu'il est prêt à être utilisé
}, 100); // On attend 100ms pour que le joueur soit prêt à être utilisé
