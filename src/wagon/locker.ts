// src/wagon/locker.ts
import { Color3, Mesh, MeshBuilder, TransformNode, Vector3, type DynamicTexture } from "@babylonjs/core";
import { scene } from "./base.ts";
import { LOCKER } from "./config.ts";
import { createMaterial, makeTexture, MATERIALS, speckle, stains } from "./materials.ts";
import { wornPaperMaterial } from "./wear.ts";
import { createPlates } from "./signage.ts";
import { playCreak, playMetalHit } from "./audio.ts";
import { addToZones } from "./zones.ts";

/*
    Consigne n°42 du terminus. C'est un casier du mur (arrival_decor.ts), à la même taille et avec la même
    porte que ses vingt-neuf voisins : seul son numéro le distingue. Il est creux et sa porte tourne.
    Il contient le billet final. Le voyageur l'ouvre avec E, une fois en possession du billet, du reçu, de la
    clé et des pièces de l'atelier (inquiry.ts, interactions.ts).
*/

const { x, y, z } = LOCKER.POSITION;
const WIDTH = 0.56, HEIGHT = 0.9, DEPTH = 0.34;

/* FACE D'UN CASIER, commune aux trente portes : tôle laquée, ouïes, serrure à pièces, rayures et rouille */
let face:DynamicTexture | null = null;
export function lockerFace():DynamicTexture {
    return face ??= makeTexture("locker.face", 256, 4247, (ctx, size, rand) => {
        ctx.fillStyle = "#5d6b86"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 3500, 1.6, "#aebad0", "#141a26", 0.16);
        // Pli de la tôle : une arête claire et une ombre sur le pourtour
        ctx.strokeStyle = "rgba(10,14,22,0.7)"; ctx.lineWidth = 6; ctx.strokeRect(8, 8, size - 16, size - 16);
        ctx.strokeStyle = "rgba(205,215,235,0.35)"; ctx.lineWidth = 2; ctx.strokeRect(13, 13, size - 26, size - 26);
        for (let i = 0; i < 5; i++) { // Ouïes d'aération, en bas
            ctx.fillStyle = "#10141c"; ctx.fillRect(size * 0.26, size * (0.74 + i * 0.036), size * 0.48, 4);
            ctx.fillStyle = "rgba(215,225,240,0.4)"; ctx.fillRect(size * 0.26, size * (0.74 + i * 0.036) + 5, size * 0.48, 2);
        }
        ctx.fillStyle = "#2a2f38"; ctx.fillRect(size * 0.68, size * 0.4, size * 0.16, size * 0.17); // Monnayeur
        ctx.fillStyle = "#0a0c10"; ctx.fillRect(size * 0.74, size * 0.43, 4, size * 0.06);
        ctx.beginPath(); ctx.arc(size * 0.75, size * 0.53, 4, 0, 6.3); ctx.fill();
        stains(ctx, size, rand, 5, "rgba(98,52,24,0.45)");
        for (let i = 0; i < 26; i++) { ctx.fillStyle = `rgba(215,222,235,${0.1 + rand() * 0.25})`; ctx.fillRect(rand() * size, rand() * size, 6 + rand() * 46, 1); }
        for (let i = 0; i < 9; i++) { const px = rand() * size; ctx.fillStyle = "rgba(82,40,18,0.35)"; ctx.fillRect(px, size * (0.8 + rand() * 0.1), 1 + rand() * 3, size * 0.2); } // Coulures de rouille
    });
}

// Caisson : fond, côtés, dessus et dessous fusionnés en un seul mesh (ouvert vers -X)
function panel(name:string, size:[number, number, number], offset:[number, number, number]):Mesh {
    const box = MeshBuilder.CreateBox(name, { width:size[0], height:size[1], depth:size[2] }, scene);
    box.position.set(x + offset[0], y + offset[1], z + offset[2]);
    return box;
}
const cabinet = Mesh.MergeMeshes([
    panel("locker.back",   [0.03, HEIGHT, WIDTH], [DEPTH / 2, HEIGHT / 2, 0]),
    panel("locker.left",   [DEPTH, HEIGHT, 0.025], [0, HEIGHT / 2, -WIDTH / 2]),
    panel("locker.right",  [DEPTH, HEIGHT, 0.025], [0, HEIGHT / 2,  WIDTH / 2]),
    panel("locker.top",    [DEPTH, 0.03, WIDTH],  [0, HEIGHT, 0]),
    panel("locker.bottom", [DEPTH, 0.04, WIDTH],  [0, 0.02, 0]),
], true)!;
cabinet.name     = "locker.cabinet";
cabinet.material = MATERIALS.steelPlain;
addToZones(cabinet, ["arrival"]);

// Billet dressé contre le fond, un peu éclairé de lui-même pour attirer l'oeil. Papier jauni, jamais neuf
const paper = wornPaperMaterial("locker.paper", 31, "#ece3c8");
paper.emissiveColor = new Color3(0.32, 0.28, 0.19);
export const lockerTicket = MeshBuilder.CreateBox("locker.ticket", { width:0.17, height:0.012, depth:0.34 }, scene);
lockerTicket.position.set(x + 0.03, y + 0.12, z);
lockerTicket.rotation.set(0, 0.12, 0.85); // Penché : on le voit en entier, debout devant le casier
lockerTicket.material = paper;
addToZones(lockerTicket, ["arrival"]);

// Porte articulée : le pivot est sur la charnière, la porte s'étend le long de +Z
const hinge = new TransformNode("locker.hinge", scene);
hinge.position.set(x - DEPTH / 2 - 0.01, y + HEIGHT / 2, z - WIDTH / 2);
const doorMaterial = createMaterial("locker.door", { color:new Color3(0.62, 0.68, 0.8), specular:0.3, texture:lockerFace() });
const door = MeshBuilder.CreateBox("locker.doorPanel", { width:WIDTH, height:HEIGHT, depth:0.025 }, scene);
door.parent     = hinge;
door.position   = new Vector3(0, 0, WIDTH / 2);
door.rotation.y = Math.PI / 2; // Même sens de texture que les portes voisines
door.material   = doorMaterial;
addToZones(door, ["arrival"]);
const handle = MeshBuilder.CreateBox("locker.handle", { width:0.04, height:0.14, depth:0.05 }, scene);
handle.parent = hinge; handle.position.set(-0.03, 0, WIDTH / 2 - 0.18); handle.material = MATERIALS.steelPlain;
addToZones(handle, ["arrival"]);
const number = createPlates("locker.number", [{ text:"42", at:new Vector3(-0.016, 0.31, WIDTH / 2), yaw:Math.PI / 2 }], 0.15, 0.09);
number.parent = hinge;
addToZones(number, ["arrival"]);
/** Mis en surbrillance quand le voyageur vise le casier. */
export const lockerDoor = [door];

/* OUVERTURE : la porte tourne d'environ 110° vers le quai, avec départ et arrivée en douceur */
let opening = -1; // < 0 : fermée ; sinon avancement de 0 à 1
export function openLocker():void {
    if( opening >= 0 ) return;
    opening = 0;
    playMetalHit(0.35);
    playCreak();
}
scene.onBeforeRenderObservable.add(() => {
    if( opening < 0 || opening >= 1 ) return;
    opening = Math.min(1, opening + scene.getEngine().getDeltaTime() / 1000 / LOCKER.OPEN_DURATION);
    const k = opening * opening * (3 - 2 * opening);
    hinge.rotation.y = -1.95 * k; // Angle négatif : le bord libre part vers -X
});
