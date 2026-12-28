// src/wagon/wagon.ts
import { TransformNode } from "@babylonjs/core";
import { scene } from "./base.ts";
import { Kit } from "./build_kit.ts";
import { drawCab } from "./cab.ts";
import { WAGON } from "./config.ts";
import { MATERIALS } from "./materials.ts";
import { drawCar, drawPlates, drawSeat, SEAT_ROWS, SEAT_X } from "./rame.ts";
import { TRACK_LENGTH, trackPoint } from "./track.ts";

/*
    Voiture 6 de la rame 8847.

    Tout est construit dans le repère LOCAL de wagonRoot (origine au niveau du rail, au centre
    de la voiture, +Z = avant) : déplacer wagonRoot déplace la voiture, et tout ce qui lui est
    parenté (levier, phares, passager) suit automatiquement.
    Son dessin est dans rame.ts : c'est le MÊME que celui des souvenirs. Les pièces d'une même matière
    sont fusionnées (un seul appel de dessin) et les sièges sont des InstancedMesh.
*/

const { FLOOR_Y, BOGIE_OFFSET, START_DISTANCE } = WAGON;

export const wagonRoot = new TransformNode("wagon.root", scene);

/* CAISSE, AMÉNAGEMENT ET PLAQUES (zone « wagon » : éclairés par le plafonnier) */
const car = new Kit("wagon", "wagon", wagonRoot);
drawCar(car, { interior:true, cab:true, lamp:MATERIALS.neonTube }); // Les portes, animées, sont dans train_doors.ts
drawCab(car); // La cabine et son conducteur (cab.ts)
for (const mesh of car.bake(false)) mesh.receiveShadows = true;
drawPlates(wagonRoot, "wagon", { cab:true });

/* SIÈGES : un siège double modelé une fois, puis instancié */
const seatKit = new Kit("wagon.seat", "wagon");
drawSeat(seatKit);
for (const model of seatKit.bake(false)) {
    model.isVisible = false; // Modèle caché : seules les instances sont dessinées
    for (const side of [-1, 1]) SEAT_ROWS.forEach((z, row) => {
        const seat = model.createInstance(`${model.name}.${side}.${row}`);
        seat.parent     = wagonRoot;
        seat.isPickable = false;
        seat.position.set(side * SEAT_X, FLOOR_Y, z);
    });
}

/* ESPACE DE MARCHE À BORD (repère local) */
// Le wagon bouge : plutôt que des collisions physiques, on autorise deux rectangles au sol.
export function isWalkable(x:number, z:number):boolean {
    const aisle     = Math.abs(x) <= 0.5  && z >= -5.5 && z <= 5.4; // Couloir central
    const vestibule = Math.abs(x) <= 1.35 && z >= 2.35 && z <= 5.4; // Plateforme des portes
    return aisle || vestibule;
}

/* POSITION SUR LA VOIE */
// La voiture repose sur deux bogies : on prend les deux points du rail correspondants ;
// leur milieu donne la position, leur différence la direction (virages ET pente).
export function placeWagon(distance:number):void {
    const front = trackPoint((distance + BOGIE_OFFSET) / TRACK_LENGTH);
    const rear  = trackPoint((distance - BOGIE_OFFSET) / TRACK_LENGTH);
    front.addToRef(rear, wagonRoot.position);
    wagonRoot.position.scaleInPlace(0.5);
    const dir = front.subtract(rear).normalize();
    // Lacet = atan2(x, z) ; tangage : une rotation X positive pique du nez, d'où le signe −
    wagonRoot.rotation.set(-Math.asin(dir.y), Math.atan2(dir.x, dir.z), 0);
    wagonRoot.computeWorldMatrix(true);
}
placeWagon(START_DISTANCE);
