import { TransformNode, MeshBuilder, Mesh } from "@babylonjs/core";
import { WAGON } from "./config.ts";
import { scene } from "./base.ts";

// Configurations
const { WIDTH, HEIGHT, DEPTH, THICKNESS, INITIAL_POS } = WAGON;

/* ROOT */
export const wagonRoot = new TransformNode("wagon.root", scene);
wagonRoot.position = INITIAL_POS;

/* GÉNÉRATION DU WAGON */
// Sol
const wagonGround = MeshBuilder.CreateBox("wagon.ground", { width:WIDTH, height:THICKNESS, depth:DEPTH }, scene);
wagonGround.position.y += THICKNESS / 2;
// Avant
const wagonFront = MeshBuilder.CreateBox("wagon.front", { width:WIDTH, height:HEIGHT, depth:THICKNESS }, scene);
wagonFront.position.z += -DEPTH / 2 + THICKNESS/2;
wagonFront.position.y += HEIGHT / 2;
// Arrière
const wagonBack = MeshBuilder.CreateBox("wagon.back", { width:WIDTH, height:HEIGHT, depth:THICKNESS }, scene);
wagonBack.position.z += DEPTH / 2 - THICKNESS/2;
wagonBack.position.y += HEIGHT / 2;
// Gauche
const wagonLeft = MeshBuilder.CreateBox("wagon.left", { width:THICKNESS, height:HEIGHT, depth:DEPTH }, scene);
wagonLeft.position.x += -WIDTH / 2 + THICKNESS/2;
wagonLeft.position.y += HEIGHT / 2;
// Droite
const wagonRight = MeshBuilder.CreateBox("wagon.right", { width:THICKNESS, height:HEIGHT, depth:DEPTH }, scene);
wagonRight.position.x += WIDTH / 2 - THICKNESS/2;
wagonRight.position.y += HEIGHT / 2;
// Fusion en une seule mesh (les anciennes sont supprimées) pour les performances
const wagon  = Mesh.MergeMeshes([wagonGround, wagonFront, wagonLeft, wagonBack, wagonRight], true)!;
wagon.name   = "wagon";
// Ajout du parent
wagon.parent = wagonRoot;

/* HITBOX */
// Zone de collision
export const wagonHitbox      = MeshBuilder.CreateBox("wagon.hitbox", { width:WIDTH, height:HEIGHT, depth:DEPTH }, scene);
wagonHitbox.position.y = HEIGHT / 2;
wagonHitbox.isVisible  = false;
wagonHitbox.parent     = wagonRoot;