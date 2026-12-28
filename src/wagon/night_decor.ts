// src/wagon/night_decor.ts
import { MeshBuilder, Vector3, type Mesh } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, STATION } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { sprayTag } from "./spray.ts";
import { findTrackT, lateralOf, TRACK_LENGTH, trackPoint, trackTangent } from "./track.ts";
import { playCreak, playDoorSlam, playMetalHit } from "./audio.ts";
import { VM } from "./village_materials.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    Ce qui hante la gare la nuit :
    - tags et inscriptions du fil rouge (quai, rame garée, parois et piliers du tunnel) ;
    - ombres qui passent au loin ;
    - grincements métalliques lointains.
*/

const { PLATFORM, TUNNEL } = STATION;
const RED = "#e5383b", CHALK = "#dbe4ee", AMBER = "#f59e0b";

// Chaque tag est peint à la bombe (spray.ts), éclairé par sa zone et plaqué sur la paroi qui est derrière lui.
// rotationY = atan2(n.x, n.z), où n est la direction « de la salle vers le mur ».
let count = 0;
function tag(zone:ZoneName, text:string, width:number, height:number, color:string, position:Vector3, rotationY:number, glow = 0.08):Mesh {
    return sprayTag(`night.tag.${count++}`, zone, text, width, height, color, position, rotationY, { glow });
}

/* QUAI : mur du fond (x = BACK_X) */
const wallX = PLATFORM.BACK_X - 0.03, y = PLATFORM.HEIGHT + 1.7, east = Math.PI / 2;
tag("quai", "8847",                           2.6, 1.45, RED,  new Vector3(wallX, y, -24.3), east);
tag("quai", "VOITURE 6",                      2.8, 0.95, CHALK, new Vector3(wallX, y + 0.4, -9.2), east);
tag("quai", "Ils ont dit\nque ça tiendrait.", 4.6, 2.0, RED,   new Vector3(wallX, y + 0.35,  4.2),  east);
tag("quai", "23:47",                          2.4, 1.3, AMBER, new Vector3(wallX, y + 0.35, 16.6),  east);
// Flanc de la rame garée, face au quai
tag("quai", "23:47",     2.8, 1.2, RED,   new Vector3(-2.94, 1.75, 4),  -Math.PI / 2);
tag("quai", "8847 8847", 4.6, 1.2, CHALK, new Vector3(-2.94, 1.75, 17), -Math.PI / 2);

// COUR : peinture au sol près de la rame (à plat : +90° autour de X)
const ground = sprayTag("night.ground", "hall", "VOITURE 6", 3.4, 1.1, CHALK, new Vector3(6.4, PLATFORM.HEIGHT + 0.026, 60), 0, { stick:false, wear:1.5 });
ground.rotation.set(Math.PI / 2, 0, 0.08);

/* TUNNEL : parois et piliers, placés le long de la courbe */
const tIn  = findTrackT(p => p.x >= TUNNEL.PORTAL_X);
const tOut = findTrackT(p => p.z <= TUNNEL.END_Z, tIn);
const tunnelLength = (tOut - tIn) * TRACK_LENGTH;
export const TUNNEL_START_DISTANCE = tIn * TRACK_LENGTH;

// Point à `d` mètres du portail, décalé de `offset` vers la paroi `side` (−1 gauche, +1 droite)
function inTunnel(d:number, side:number, offset:number, height:number):{ position:Vector3, rotationY:number } {
    const t       = tIn + d / TRACK_LENGTH;
    const lateral = lateralOf(trackTangent(t)).scale(side);
    const position = trackPoint(t).add(lateral.scale(offset));
    position.y += height;
    return { position, rotationY:Math.atan2(lateral.x, lateral.z) };
}
function tunnelTag(text:string, width:number, height:number, color:string, d:number, side:number):void {
    const { position, rotationY } = inTunnel(d, side, TUNNEL.WIDTH / 2 - 0.18, 1.75);
    tag("tunnel", text, width, height, color, position, rotationY, 0.2); // Paroi noire : un peu plus d'éclat propre
}
tunnelTag("VOITURE 6",                      4.2, 1.4, CHALK, 10, -1); // Gravure
tunnelTag("Ils ont dit\nque ça tiendrait.", 5,   2.2, RED,   32,  1); // Peinture
tunnelTag("Je ne suis\njamais descendu.",   4.8, 2.2, CHALK, tunnelLength - 9, -1); // Près de la sortie

// Piliers répétés (un modèle, des instances), chacun portant « 23:47 »
const pillarModel = MeshBuilder.CreateBox("night.pillar", { width:0.7, height:2.6, depth:0.4 }, scene);
pillarModel.material  = VM.ashlar;
pillarModel.isVisible = false;
addToZones(pillarModel, ["tunnel"]);
[48, 56, 64].forEach((d, i) => {
    const { position, rotationY } = inTunnel(d, 1, TUNNEL.WIDTH / 2 - 0.35, 1);
    const pillar = pillarModel.createInstance(`night.pillar.${i}`);
    pillar.position   = position;
    pillar.rotation.y = rotationY;
    const face = inTunnel(d, 1, TUNNEL.WIDTH / 2 - 0.58, 1.8);
    tag("tunnel", "23:47.", 0.68, 0.42, RED, face.position, face.rotationY, 0.2);
});

/* BRUITS DE LA NUIT : bois, tôles et portes au loin (aucune silhouette ne se promène dans la gare) */
let creakWait = 6;
hooksRenderLoop.set("night.decor", (dt:number) => {
    creakWait -= dt;
    if( creakWait > 0 ) return;
    creakWait = 6 + Math.random() * 9;
    // Le plus souvent un grincement ; parfois une porte ou un choc, étouffés par la distance
    const r = Math.random();
    if( r < 0.2 ) playDoorSlam(0.25);
    else if( r < 0.4 ) playMetalHit(0.3);
    else playCreak();
});

// Couleur de référence exportée pour la silhouette du tunnel (plus claire que l'obscurité)
export const GHOST_COLOR = PALETTE.BETON.scale(0.75);
