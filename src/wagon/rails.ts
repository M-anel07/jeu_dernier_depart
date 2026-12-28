// src/wagon/rails.ts
import { Curve3, Mesh, MeshBuilder, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { DEBUG, RAILS, TRACK_PATH } from "./config.ts";
import { MATERIALS } from "./materials.ts";
import { VM } from "./village_materials.ts";
import { findTrackT, lateralOf, TRACK_LENGTH, TRACK_POINTS, trackPoint, trackTangent } from "./track.ts";

/*
    Rails extrudés le long du tracé lissé (spline de Catmull-Rom de track.ts) et traverses
    instanciées. Le wagon, le tunnel et les rails utilisent ainsi EXACTEMENT la même courbe.
*/

const { GAUGE, SLEEPER_SPACING } = RAILS;

if( DEBUG ) {
    TRACK_PATH.forEach((point, i) => {
        const marker = MeshBuilder.CreateSphere(`rails.debug.${i}`, { segments:1, diameter:.2 }, scene);
        marker.position = point;
    });
}

// Profil d'un rail (rectangle de 8 × 8 cm dans le plan perpendiculaire au chemin)
export const RAIL_SHAPE = [
    new Vector3(-0.04, 0, 0),
    new Vector3(0.04, 0, 0),
    new Vector3(0.04, 0.08, 0),
    new Vector3(-0.04, 0.08, 0),
    new Vector3(-0.04, 0, 0),
];

// Un rail de chaque côté : chaque point du tracé est décalé latéralement de ±GAUGE
const lastIndex = TRACK_POINTS.length - 1;
for (const side of [-1, 1]) {
    const path = TRACK_POINTS.map((point, i) => {
        // Direction locale = du point précédent au point suivant
        const tangent = TRACK_POINTS[Math.min(i + 1, lastIndex)].subtract(TRACK_POINTS[Math.max(i - 1, 0)]).normalize();
        return point.add(lateralOf(tangent).scale(side * GAUGE));
    });
    const rail = MeshBuilder.ExtrudeShape(`rails.rail.${side}`, { shape:RAIL_SHAPE, path, cap:Mesh.CAP_ALL }, scene);
    rail.material   = VM.rail;
    rail.isPickable = false;
}

// Traverses : un seul modèle, des centaines d'instances
export const sleeperModel = MeshBuilder.CreateBox("rails.sleeper", { width:GAUGE * 2 + 0.7, height:0.06, depth:0.2 }, scene);
sleeperModel.material  = MATERIALS.concreteDark;
sleeperModel.isVisible = false;
const sleeperCount = Math.floor(TRACK_LENGTH / SLEEPER_SPACING);
for (let i = 0; i <= sleeperCount; i++) {
    const t       = (i * SLEEPER_SPACING) / TRACK_LENGTH;
    const tangent = trackTangent(t);
    const sleeper = sleeperModel.createInstance(`rails.sleeper.${i}`);
    sleeper.position   = trackPoint(t);
    sleeper.position.y -= 0.02;
    sleeper.rotation.set(-Math.asin(tangent.y), Math.atan2(tangent.x, tangent.z), 0); // Suit virages et pente
    sleeper.isPickable = false;
    sleeper.freezeWorldMatrix();
}

/* ========================================================================== */
/* EMBRANCHEMENTS                                                              */
/* ========================================================================== */
/* Voies déviées partant de la voie principale. Chacune est une courbe de Hermite : on lui
   donne le point et la TANGENTE de départ (ceux de la voie principale, d'où un raccord sans
   cassure) puis le point et la tangente d'arrivée. Butoir au bout, levier d'aiguillage au départ. */
const switchBox  = MeshBuilder.CreateBox("rails.switch.box", { width:0.35, height:0.45, depth:0.6 }, scene);
switchBox.material = MATERIALS.steelPlain;
const switchLamp = MeshBuilder.CreateBox("rails.switch.lamp", { width:0.16, height:0.16, depth:0.16 }, scene);
switchLamp.material = MATERIALS.amberLamp;
const buffer     = MeshBuilder.CreateBox("rails.buffer", { width:GAUGE * 2 + 0.6, height:0.35, depth:0.3 }, scene);
buffer.material  = MATERIALS.amberLamp;
for (const source of [switchBox, switchLamp, buffer]) source.isVisible = false;

function branch(name:string, end:Vector3, endDirection:Vector3, startT:number, side:number):void {
    const start = trackPoint(startT);
    const reach = Vector3.Distance(start, end); // Longueur des tangentes : courbe régulière
    const points = Curve3.CreateHermiteSpline(start, trackTangent(startT).scale(reach), end, endDirection.scale(reach), 48).getPoints();
    // Direction locale de la voie au point i (du point précédent au suivant)
    const tangentAt = (i:number) => points[Math.min(i + 1, points.length - 1)].subtract(points[Math.max(i - 1, 0)]).normalize();
    for (const s of [-1, 1]) {
        const path = points.map((point, i) => point.add(lateralOf(tangentAt(i)).scale(s * GAUGE)));
        const rail = MeshBuilder.ExtrudeShape(`${name}.rail.${s}`, { shape:RAIL_SHAPE, path, cap:Mesh.CAP_ALL }, scene);
        rail.material   = VM.rail;
        rail.isPickable = false;
    }
    // Traverses, à partir du moment où la voie s'est écartée de la voie principale
    for (let i = 6; i < points.length; i += 2) {
        const tangent = tangentAt(i);
        const sleeper = sleeperModel.createInstance(`${name}.sleeper.${i}`);
        sleeper.position   = points[i].subtract(new Vector3(0, 0.03, 0));
        sleeper.rotation.y = Math.atan2(tangent.x, tangent.z);
        sleeper.isPickable = false;
    }
    // Levier d'aiguillage à côté du départ de la voie déviée
    const beside = start.add(lateralOf(trackTangent(startT)).scale(side * 2));
    const box = switchBox.createInstance(`${name}.switch`);
    box.position = beside.add(new Vector3(0, 0.22, 0));
    const lamp = switchLamp.createInstance(`${name}.lamp`);
    lamp.position = beside.add(new Vector3(0, 0.55, 0));
    // Butoir
    const stop = buffer.createInstance(`${name}.buffer`);
    stop.position   = end.add(new Vector3(0, 0.45, 0));
    stop.rotation.y = Math.atan2(endDirection.x, endDirection.z);
}

const tNorth = findTrackT(p => p.z >= 80); // Sortie de la gare
const tDepot = findTrackT(p => p.x >= 50); // Intérieur du dépôt
branch("rails.branch.dead",  new Vector3(0, 0, 140),       new Vector3(0, 0, 1), tNorth, 1);  // Voie en impasse
branch("rails.branch.yard",  new Vector3(-12, 0, 100),     new Vector3(0, 0, 1), tNorth, -1); // Vers le triage
branch("rails.branch.depot", new Vector3(64, 0.04, 125.5), new Vector3(1, 0, 0), tDepot, -1); // Voie d'atelier
