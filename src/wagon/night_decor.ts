// src/wagon/night_decor.ts
import { Color3, MeshBuilder, Vector3, type Mesh } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, STATION } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { MATERIALS } from "./materials.ts";
import { createSign, type SignLine } from "./signage.ts";
import { createSilhouette } from "./silhouette.ts";
import { findTrackT, lateralOf, TRACK_LENGTH, trackPoint, trackTangent } from "./track.ts";
import { playCreak, playDoorSlam, playMetalHit } from "./audio.ts";
import { playerRoot } from "./player.ts";
import { addToZones } from "./zones.ts";

/*
    Ce qui hante la gare la nuit :
    - tags et inscriptions du fil rouge (quai, rame garée, parois et piliers du tunnel) ;
    - ombres qui passent au loin ;
    - grincements métalliques lointains.
*/

const { PLATFORM, TUNNEL } = STATION;
const RED = "#e5383b", CHALK = "#dbe4ee", AMBER = "#f59e0b";
const HAND = `"Segoe Print", "Comic Sans MS", cursive`; // Écriture « à la main »

const tags:Mesh[] = [];

// Peinture : fond transparent, légèrement émissive pour rester lisible dans le noir sans lumière.
// Un plan regarde vers −Z : rotationY = atan2(n.x, n.z) le plaque sur un mur dont n est la
// direction « de la salle vers le mur ».
function tag(text:string, width:number, height:number, color:string, position:Vector3, rotationY:number, size = 0.6):void {
    const line:SignLine = { text, size, color, weight:700, align:"center", font:HAND };
    const mesh = createSign(`night.tag.${tags.length}`, { width, height, lines:[line], background:"transparent", emissive:true, glow:0.8, resolution:200 });
    mesh.position   = position;
    mesh.rotation.y = rotationY;
    mesh.rotation.z = (Math.sin(tags.length * 7.3)) * 0.05; // Légèrement de travers
    mesh.isPickable = false;
    tags.push(mesh);
}

/* QUAI : mur du fond (x = BACK_X) */
const wallX = PLATFORM.BACK_X - 0.03, y = PLATFORM.HEIGHT + 1.7, east = Math.PI / 2;
tag("8847",                          3.2, 1.4,  RED,   new Vector3(wallX, y,       -26), east, 0.75);
tag("VOITURE 6",                     3.6, 0.9,  CHALK, new Vector3(wallX, y - 0.3,  -9), east);
tag("Ils ont dit que ça tiendrait.", 6,   0.75, RED,   new Vector3(wallX, y + 0.2,   4), east, 0.55);
tag("23:47",                         2.4, 1,    AMBER, new Vector3(wallX, y,         17), east, 0.7);
// Flanc de la rame garée, face au quai
tag("23:47",     2.6, 0.8, RED,   new Vector3(-2.94, 1.9, 4),  -Math.PI / 2, 0.8);
tag("8847 8847", 4.5, 0.8, CHALK, new Vector3(-2.94, 1.5, 17), -Math.PI / 2, 0.65);

// HALLE : peinture au sol près de la rame (à plat : +90° autour de X)
tag("VOITURE 6", 3.2, 0.8, CHALK, new Vector3(6.4, PLATFORM.HEIGHT + 0.026, 60), 0);
tags[tags.length - 1].rotation.set(Math.PI / 2, 0, 0.08);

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
function tunnelTag(text:string, width:number, color:string, d:number, side:number, size = 0.55):void {
    const { position, rotationY } = inTunnel(d, side, TUNNEL.WIDTH / 2 - 0.18, 2.25);
    tag(text, width, 0.85, color, position, rotationY, size);
}
tunnelTag("VOITURE 6",                     3.4, CHALK, 10, -1, 0.7); // Gravure
tunnelTag("Ils ont dit que ça tiendrait.", 5.2, RED,   32,  1, 0.5); // Peinture
tunnelTag("Je ne suis jamais descendu.",   5,   CHALK, tunnelLength - 9, -1, 0.5); // Près de la sortie

// Piliers répétés (un modèle, des instances), chacun portant « 23:47 »
const pillarModel = MeshBuilder.CreateBox("night.pillar", { width:0.7, height:2.6, depth:0.4 }, scene);
pillarModel.material  = MATERIALS.concrete;
pillarModel.isVisible = false;
addToZones(pillarModel, ["tunnel"]);
[48, 56, 64].forEach((d, i) => {
    const { position, rotationY } = inTunnel(d, 1, TUNNEL.WIDTH / 2 - 0.35, 1);
    const pillar = pillarModel.createInstance(`night.pillar.${i}`);
    pillar.position   = position;
    pillar.rotation.y = rotationY;
    const face = inTunnel(d, 1, TUNNEL.WIDTH / 2 - 0.58, 1.8);
    tag("23:47.", 0.7, 0.45, RED, face.position, face.rotationY, 0.55);
});

/* OMBRES PASSANTES */
// Trajets lointains [départ, arrivée] à hauteur d'homme
const paths:[Vector3, Vector3][] = [
    [new Vector3(-5.2, 2.05, 38), new Vector3(-5.2, 2.05, 68)], // Quai d'en face, voie 8
    [new Vector3(22,   2.05, 74), new Vector3(4,    2.05, 74)], // Fond de la halle, sous la verrière
    [new Vector3(9.8,  2.05, 29), new Vector3(3.4,  2.05, 29)], // Bout du quai
    [new Vector3(18,   2.05, 40), new Vector3(18,   2.05, 66)], // Hall des pas perdus
    [new Vector3(36,   0.99, 121.6), new Vector3(60, 0.99, 121.6)], // Dépôt, derrière la voie
];
const shadow = createSilhouette("night.shadow", new Color3(0.005, 0.008, 0.015));
let wait = 4;                                  // Temps avant la prochaine ombre (s)
let walk = 0;                                  // Avancement du passage en cours (0 → 1)
let current:[Vector3, Vector3] | null = null;
let creakWait = 6;

hooksRenderLoop.set("night.decor", (dt:number) => {
    creakWait -= dt;
    if( creakWait <= 0 ) {
        creakWait = 6 + Math.random() * 9;
        // Le plus souvent un grincement ; parfois une porte ou un choc, étouffés par la distance
        const r = Math.random();
        if( r < 0.2 ) playDoorSlam(0.25);
        else if( r < 0.4 ) playMetalHit(0.3);
        else playCreak();
    }

    if( !current ) {
        wait -= dt;
        if( wait > 0 ) return;
        // Uniquement des trajets « au loin » par rapport au joueur (entre 14 et 70 m)
        const here = playerRoot.getAbsolutePosition();
        const far  = paths.filter(([a, b]) => {
            const distance = Vector3.Distance(here, Vector3.Center(a, b));
            return distance > 14 && distance < 70;
        });
        wait = 2;
        if( !far.length ) return;
        current = far[Math.floor(Math.random() * far.length)];
        walk = 0;
        shadow.setEnabled(true);
    }
    const [from, to] = current;
    walk += (dt * 3) / Vector3.Distance(from, to); // 3 m/s : un pas pressé
    Vector3.LerpToRef(from, to, Math.min(walk, 1), shadow.position);
    shadow.visibility = Math.sin(Math.PI * Math.min(walk, 1)) * 0.85; // Apparaît puis s'efface
    if( walk >= 1 ) {
        current = null;
        shadow.setEnabled(false);
        wait = 6 + Math.random() * 8;
    }
});

// Couleur de référence exportée pour la silhouette du tunnel (plus claire que l'obscurité)
export const GHOST_COLOR = PALETTE.BETON.scale(0.75);
