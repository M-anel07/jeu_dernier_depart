//src/wagon/levier.ts
// Modélisation du levier de commande du wagon

//Mots clés : GRIP = Poignet, HANDLE = Manche, BASE = Socle, PIVOT = Pivot, LED = Led, ZONE = Zone de collision

import { ActionManager, ExecuteCodeAction, Color3, MeshBuilder, StandardMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { LEVER } from "./config.ts";
import { openDoor, closeDoor, hooksDoorHalfway } from "./door.ts"; // [Ajout IA] hooksDoorHalfway : signal "porte à mi-chemin"
import { hooksRenderLoop } from "./controls/refresh.ts";
import { playerBody } from "./player.ts";
import { highlightLayer } from "./base.ts";


//Paramètres du levier (élément que on donnera une valeurs ensuite, on les défini d'abord ici comme existant)
const { INITIAL_POS, BASE_RADIUS, BASE_WIDTH, HANDLE_RADIUS, HANDLE_LENGTH, GRIP_RADIUS, GRIP_LENGTH, LED_RADIUS, LED_LIGHT_ON, LED_LIGHT_OFF, ZONE_RADIUS, ZONE_SEGMENTS } = LEVER;

// Un noeud de transformation c'est à dire un objet qui ne s'affiche pas mais qui permet de regrouper d'autres objets et on lui donne une position de départ
export const leverRoot = new TransformNode("lever.root", scene);
leverRoot.position = INITIAL_POS;

//Création du socle du levier avec un cylindre 
const leverBase = MeshBuilder.CreateCylinder("lever.base", { diameter: BASE_RADIUS * 2, height: BASE_WIDTH }, scene);
leverBase.parent = leverRoot; // lien entre levier et socle 
leverBase.position.y = BASE_WIDTH / 2; // on le positionne sur le sol
leverBase.rotation.x = Math.PI / 2;  // on le fait tourner pour qu'il soit horizontal

//Pivot pour faire droite gauche au levier
export const leverPivot = new TransformNode("lever.pivot", scene); // on crée un pivot pour le levier
leverPivot.parent = leverRoot;

//Manche du levier
const leverHandle = MeshBuilder.CreateCylinder("lever.handle", { diameter: HANDLE_RADIUS * 2, height: HANDLE_LENGTH }, scene);
leverHandle.parent = leverPivot;
leverHandle.position.y = HANDLE_LENGTH / 2; // on le positionne sur le pivot

//Poignet du levier
const leverGrip = MeshBuilder.CreateCylinder("lever.grip", { diameter: GRIP_RADIUS * 2, height: GRIP_LENGTH }, scene);
leverGrip.parent = leverPivot;
leverGrip.position.y = HANDLE_LENGTH + GRIP_LENGTH / 2; // on le positionne sur le manche
leverGrip.parent = leverPivot; // on le lie au pivot pour qu'il tourne avec lui

//LED du levier
const leverLed = MeshBuilder.CreateSphere("lever.led", { diameter: LED_RADIUS * 2 }, scene);
leverLed.parent = leverPivot;
leverLed.position.y = HANDLE_LENGTH + GRIP_LENGTH + LED_RADIUS;


// Led avec materieux  
const ledMaterial = new StandardMaterial("lever.ledMaterial", scene);
ledMaterial.emissiveColor   = LED_LIGHT_OFF;   // rouge : porte fermée
ledMaterial.disableLighting = true; // pour empecher les reflets de la lumière sur la led
leverLed.material = ledMaterial; // on applique le materieux à la led


//Zone de collision du levier

export const leverZone = MeshBuilder.CreateCylinder("lever.zone", { diameter: ZONE_RADIUS * 2, height: 4 }, scene);
leverZone.position.y = 1;
leverZone.isVisible = true;    // pour la voir pendant les tests (remettez false après)
leverZone.visibility = 0.15;   // 0 = invisible, 1 = opaque
leverZone.isPickable = false;
leverZone.parent = leverRoot;


//Déplacement du levier
let leverOn = false; // état du levier (activé ou désactivé)


// [Ajout IA] Changement de couleur de la LED à mi-chemin de l'animation de la porte.
// On s'abonne au signal "mi-chemin" envoyé par door.ts (hooksDoorHalfway) :
// verte si la porte s'ouvre, rouge si elle se ferme.
// Le test sur leverOn indique dans quel sens la porte est en train de bouger.
hooksDoorHalfway.set("lever.led", () => {
    ledMaterial.emissiveColor = leverOn ? LED_LIGHT_ON : LED_LIGHT_OFF;
});
const LEVER_ANGLE = Math.PI / 4; // angle de rotation du levier
leverPivot.rotation.z = LEVER_ANGLE; // position de départ à gauche



// Pièces du levier sur lesquelles on peut cliquer
const leverParts = [leverBase, leverHandle, leverGrip];

//joueur dans la zone ou pas 
let playerInZone = false; // état du joueur (dans la zone ou pas)

leverParts.forEach(mesh => {
    // Si la mesh n'a pas d'Action , on lui en rajoute.
    if (!mesh.actionManager) {
        mesh.actionManager = new ActionManager(scene);
    }
    // Action : clique
    mesh.actionManager.registerAction(new ExecuteCodeAction(ActionManager.OnPickTrigger, () => {
        if (!playerInZone) return; // hors zone : le levier ne réagit pas
        // On inverse l'état du levier
        leverOn = !leverOn;

        if (leverOn) {
            // Levier à droite : la porte s'ouvre
            leverPivot.rotation.z = -LEVER_ANGLE;
            openDoor();
        }
        else {
            // Levier à gauche : la porte se ferme
            leverPivot.rotation.z = LEVER_ANGLE;
            closeDoor();
        }
    }));
});

hooksRenderLoop.set("lever.zone", () => {
    // On vérifie si le joueur est dans la zone de collision du levier
    if (playerBody.intersectsMesh(leverZone, true)) {
        playerInZone = true;
        highlightLayer.addMesh(leverParts[0], Color3.Yellow()); // on met en surbrillance le socle du levier
        highlightLayer.addMesh(leverParts[1], Color3.Yellow());
        highlightLayer.addMesh(leverParts[2], Color3.Yellow());
    }
    else {
        playerInZone = false;
        highlightLayer.removeMesh(leverParts[0]);
        highlightLayer.removeMesh(leverParts[1]);
        highlightLayer.removeMesh(leverParts[2]);
    }
});



