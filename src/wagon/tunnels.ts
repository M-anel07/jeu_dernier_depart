// src/wagon/tunnels.ts
import { Color3, Mesh, MeshBuilder, TransformNode, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { createSign } from "./signage.ts";
import { VM } from "./village_materials.ts";
import { addToZones } from "./zones.ts";

/*
    Autres tunnels du réseau : au bout des deux embranchements de rails.ts (voie en impasse et voie du
    triage), un portail de tunnel de service, condamné par une grille. Ils donnent au parcours des
    VOIES MULTIPLES et des tunnels qu'on voit sans pouvoir y entrer (la grille est pleine et ses
    collisions sont actives) ; le tunnel du jeu, lui, est celui du tracé principal (station.ts).

    Chaque portail est construit par EXTRUSION : le cadre est un profil rectangulaire extrudé
    (MeshBuilder.ExtrudeShape) le long d'un chemin en « fer à cheval » (deux piédroits et une voûte
    en demi-cercle). Derrière, un fond noir et un massif de terre ferment l'ouverture.
*/

const HALF_W   = 3.2;   // Demi-largeur de l'ouverture (m)
const WALL_H   = 2.4;   // Hauteur des piédroits avant la voûte (m)
const ARC_STEPS = 16;   // Segments de la voûte

// Profil du cadre : rectangle de 0,6 x 0,5 m, extrudé le long du fer à cheval
const FRAME_SHAPE = [
    new Vector3(-0.3, -0.25, 0), new Vector3(0.3, -0.25, 0), new Vector3(0.3, 0.25, 0), new Vector3(-0.3, 0.25, 0), new Vector3(-0.3, -0.25, 0),
];
// Chemin du fer à cheval dans le plan (x latéral, y vertical)
function horseshoe():Vector3[] {
    const path = [new Vector3(-HALF_W, 0, 0), new Vector3(-HALF_W, WALL_H, 0)];
    for (let k = 1; k < ARC_STEPS; k++) {
        const a = Math.PI - Math.PI * k / ARC_STEPS;
        path.push(new Vector3(HALF_W * Math.cos(a), WALL_H + HALF_W * Math.sin(a), 0));
    }
    path.push(new Vector3(HALF_W, WALL_H, 0), new Vector3(HALF_W, 0, 0));
    return path;
}

const voidMaterial = createMaterial("tunnels.void", { color:Color3.Black(), specular:0 });
const barModel = MeshBuilder.CreateBox("tunnels.bar", { width:0.07, height:WALL_H + HALF_W, depth:0.07 }, scene);
barModel.material  = MATERIALS.steelPlain;
barModel.isVisible = false;
addToZones(barModel, ["exterieur"]);

function portal(name:string, position:Vector3, yaw:number, label:string):void {
    const root = new TransformNode(`${name}.root`, scene);
    root.position.copyFrom(position);
    root.rotation.y = yaw;

    // Cadre extrudé en béton
    const frame = MeshBuilder.ExtrudeShape(`${name}.frame`, { shape:FRAME_SHAPE, path:horseshoe(), cap:Mesh.CAP_ALL }, scene);
    frame.parent     = root;
    frame.material   = VM.ashlar;
    frame.isPickable = false;
    addToZones(frame, ["exterieur"]);
    // Fond noir (le tunnel dans le noir) et massif de terre derrière
    const dark = MeshBuilder.CreatePlane(`${name}.void`, { width:HALF_W * 2, height:WALL_H + HALF_W }, scene);
    dark.parent = root;
    dark.position.set(0, (WALL_H + HALF_W) / 2, 0.45);
    dark.material = voidMaterial;
    dark.isPickable = false;
    addToZones(dark, ["exterieur"]);
    const mass = MeshBuilder.CreateBox(`${name}.mass`, { width:HALF_W * 2 + 8, height:WALL_H + HALF_W + 3, depth:6 }, scene);
    mass.parent = root;
    mass.position.set(0, (WALL_H + HALF_W + 3) / 2, 3.5);
    mass.material = VM.rubble;
    mass.isPickable = false;
    addToZones(mass, ["exterieur"]);
    // Grille de condamnation : barreaux instanciés, bande basse et haute, collisions pleines
    for (let x = -HALF_W + 0.2, i = 0; x <= HALF_W - 0.2; x += 0.3, i++) {
        const bar = barModel.createInstance(`${name}.bar.${i}`);
        bar.parent = root;
        bar.position.set(x, (WALL_H + HALF_W) / 2 - 0.2, 0.15);
        bar.scaling.y = Math.max(0.35, Math.sqrt(Math.max(0, 1 - (x / HALF_W) ** 2)) * 0.5 + 0.55);
        bar.isPickable = false;
    }
    const wall = MeshBuilder.CreateBox(`${name}.collider`, { width:HALF_W * 2, height:WALL_H + HALF_W, depth:0.3 }, scene);
    wall.parent = root;
    wall.position.set(0, (WALL_H + HALF_W) / 2, 0.15);
    wall.isVisible = false;
    wall.checkCollisions = true;
    // Plaque (le plan regarde vers -Z, donc vers la voie qui arrive)
    const sign = createSign(`${name}.sign`, {
        width:3.6, height:0.7, emissive:true, glow:0.8, background:"#7f1d1d", border:"#F8FAFC",
        lines:[{ text:label, size:0.3, weight:700, align:"center" }],
    });
    sign.parent = root;
    sign.position.set(0, 3.3, 0.1); // Vissée sur les barreaux
    sign.isPickable = false;
}

// Voie en impasse (z = 140) : tunnel n°2, condamné
portal("tunnels.dead", new Vector3(0, 0, 142), 0, "TUNNEL N°2 - CONDAMNÉ");
// Voie du triage : tunnel de la voie 12, fermé
portal("tunnels.yard", new Vector3(-12, 0, 141), 0, "TRIAGE - VOIE 12 - FERMÉE");
