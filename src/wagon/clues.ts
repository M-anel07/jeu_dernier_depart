// src/wagon/clues.ts
import { MeshBuilder, Vector3, type Mesh } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, STATION } from "./config.ts";
import { MATERIALS } from "./materials.ts";
import { createSign, type SignOptions } from "./signage.ts";
import { wornPoster } from "./wear.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    Textes du scénario posés dans le décor : annonce et affiche du hall, tableau d'atelier et
    post-it du dépôt technique. Les panneaux sont légèrement émissifs : lisibles de nuit sans
    ajouter de lumière.
*/

const H = STATION.PLATFORM.HEIGHT;
const HAND = `"Segoe Print", "Comic Sans MS", cursive`;

// Pavé de mobilier (pied, cadre, machine…), rangé dans sa zone d'éclairage
function box(name:string, size:{ width:number, height:number, depth:number }, position:Vector3, zone:ZoneName, material = MATERIALS.steelPlain):Mesh {
    const mesh = MeshBuilder.CreateBox(name, size, scene);
    mesh.position        = position;
    mesh.material        = material;
    mesh.checkCollisions = true;
    addToZones(mesh, [zone]);
    return mesh;
}
// Panneau : le plan regarde vers −Z ; rotationY = π le tourne vers +Z
function sign(name:string, options:SignOptions, position:Vector3, rotationY = 0):Mesh {
    const mesh = createSign(name, { emissive:true, glow:0.78, ...options });
    mesh.position   = position;
    mesh.rotation.y = rotationY;
    mesh.isPickable = false;
    return mesh;
}

/* HALL : annonce de retard sur son pied */
box("clues.announce.post", { width:0.12, height:1.2, depth:0.12 }, new Vector3(6, H + 0.6, 40), "hall");
box("clues.announce.frame", { width:2.72, height:1.42, depth:0.08 }, new Vector3(6, H + 1.9, 40), "hall", MATERIALS.signNavy);
sign("clues.announce", {
    width:2.6, height:1.3, border:PALETTE.HEX.AMBRE,
    lines:[
        { text:"ANNONCE", size:0.13, weight:700, color:PALETTE.HEX.AMBRE, align:"center" },
        { text:"En raison d'un incident voyageur, le train 8847 est retardé. Nous vous prions de nous excuser.", size:0.11, weight:500, align:"center" },
        { text:"Avis du 8 novembre 2024 non retiré : ligne fermée après l'accident du 8847.", size:0.075, weight:500, color:"#94A3B8", align:"center" },
    ],
}, new Vector3(6, H + 1.9, 39.95));

/* HALL : affiche abîmée sur un panneau d'affichage */
box("clues.poster.stand", { width:1.5, height:2.5, depth:0.1 }, new Vector3(12.5, H + 1.25, 43), "hall", MATERIALS.concreteDark);
sign("clues.poster", {
    width:1.3, height:1.8, background:"#cfc4a8", cutout:true, decorate:wornPoster, glow:0.6, padding:0.06,
    lines:[
        { text:"Gare ouverte",   size:0.11, color:"#1f2937", weight:700, align:"center" },
        { text:"jusqu'à 23h50.", size:0.11, color:"#7f1d1d", weight:700, align:"center" },
        { text:"\u00a0", size:0.07 },
        { text:"FERMETURE DE LA LIGNE", size:0.065, color:"#111827", weight:700, align:"center" },
        { text:"le 8 novembre 2024",    size:0.065, color:"#111827", align:"center" },
    ],
}, new Vector3(12.5, H + 1.45, 42.93));

/* Dos des deux panneaux du hall : habillés, pour qu'ils ne se lisent pas comme des rectangles
   noirs quand on les contourne (rotation π : le plan regarde vers +Z) */
sign("clues.announce.back", {
    width:2.6, height:1.3, border:PALETTE.HEX.AMBRE,
    lines:[
        { text:"VOIE 6", size:0.3, weight:700, align:"center" },
        { text:"Train 8847 - Voiture 6", size:0.14, align:"center", color:PALETTE.HEX.AMBRE },
    ],
}, new Vector3(6, H + 1.9, 40.05), Math.PI);
sign("clues.poster.back", {
    width:1.3, height:1.8, background:"#b9b6a6", cutout:true, decorate:wornPoster, glow:0.55, padding:0.06,
    lines:[
        { text:"Voyageurs",            size:0.11, color:"#1f2937", weight:700, align:"center" },
        { text:"ne laissez aucun",     size:0.08, color:"#1f2937", align:"center" },
        { text:"bagage sans surveillance.", size:0.08, color:"#1f2937", align:"center" },
    ],
}, new Vector3(12.5, H + 1.45, 43.07), Math.PI);

/* DÉPÔT : tableau d'atelier (la consigne barrée, puis « OK service » ajouté à la main) */
function workshopBoard(ctx:CanvasRenderingContext2D, w:number, h:number):void {
    ctx.save();
    ctx.textAlign    = "center";
    ctx.textBaseline = "middle";
    ctx.font         = `700 ${h * 0.13}px ${HAND}`;
    ctx.fillStyle    = "#1f2937";
    ctx.fillText("Rame 8847. NE PAS ENGAGER.", w / 2, h * 0.34, w * 0.9);
    // Rature rageuse en deux traits
    const half = Math.min(ctx.measureText("Rame 8847. NE PAS ENGAGER.").width, w * 0.9) / 2;
    ctx.strokeStyle = "rgba(185, 28, 28, 0.85)"; // Assez fine pour que la consigne reste lisible
    ctx.lineWidth   = h * 0.011;
    for (const [dy0, dy1] of [[-0.02, 0.025], [0.02, -0.015]]) {
        ctx.beginPath();
        ctx.moveTo(w / 2 - half - 10, h * (0.34 + dy0));
        ctx.lineTo(w / 2 + half + 10, h * (0.34 + dy1));
        ctx.stroke();
    }
    ctx.translate(w * 0.56, h * 0.68);
    ctx.rotate(-0.07);
    ctx.font      = `700 ${h * 0.2}px ${HAND}`;
    ctx.fillStyle = "#166534";
    ctx.fillText("OK service", 0, 0);
    ctx.restore();
    // La mention d'origine, jamais effacée
    ctx.save();
    ctx.textAlign = "center";
    ctx.font      = `600 ${h * 0.085}px ${HAND}`;
    ctx.fillStyle = "#7f1d1d";
    ctx.fillText("Immobilisée depuis le 8 novembre 2024", w / 2, h * 0.92, w * 0.9);
    ctx.restore();
}
for (const x of [52.1, 53.9]) box(`clues.board.leg.${x}`, { width:0.07, height:1.1, depth:0.07 }, new Vector3(x, H + 0.55, 110.95), "depot");
box("clues.board.frame", { width:2.3, height:1.3, depth:0.06 }, new Vector3(53, H + 1.65, 110.95), "depot");
sign("clues.board", { width:2.18, height:1.18, background:"#e8eaed", lines:[], decorate:workshopBoard, glow:0.65 }, new Vector3(53, H + 1.65, 111), Math.PI);

/* DÉPÔT : machine d'atelier et son post-it */
box("clues.machine", { width:1.3, height:1.8, depth:0.8 }, new Vector3(43.5, H + 0.9, 110.6), "depot", MATERIALS.steel);
box("clues.machine.head", { width:0.7, height:0.35, depth:0.6 }, new Vector3(43.3, H + 1.97, 110.6), "depot");
export const postItPosition = new Vector3(43.35, H + 1.45, 111.01);
export const postIt = sign("clues.postit", {
    width:0.42, height:0.4, background:"#f2d95c", glow:0.7, padding:0.07,
    lines:[
        { text:"J'ai prévenu trois fois. Personne n'a répondu.", size:0.12, color:"#1f2937", font:HAND, align:"center" },
        { text:"8/11/2024 : déjà.", size:0.1, color:"#7f1d1d", font:HAND, align:"center" },
    ],
}, postItPosition, Math.PI);
postIt.rotation.z = 0.06;
