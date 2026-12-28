// src/wagon/barricade.ts
import { Mesh, MeshBuilder, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { STATION, WAGON } from "./config.ts";
import { MATERIALS } from "./materials.ts";
import { createSign } from "./signage.ts";
import { addToZones } from "./zones.ts";

/*
    Fermeture de la zone de la rame : on n'y accède pas à pied par les voies.

    - un grand portail gris barre la voie au sud de la rame (barriere.glb, devant lui, est placée
      par props.ts) ;
    - un garde-corps ferme le bord du quai à partir de là, pour qu'on ne contourne pas le portail
      en redescendant plus loin. La rame se rejoint par le quai, par sa porte.

    Les collisions correspondantes (murs invisibles, plus hauts qu'un saut) sont dans station.ts.
*/

const { HEIGHT:H, EDGE_X } = STATION.PLATFORM;
const Z = STATION.TRACK_BLOCK_Z;

// Pavé fusionnable, placé dans le repère de son modèle
function box(name:string, width:number, height:number, depth:number, x:number, y:number, z = 0):Mesh {
    const mesh = MeshBuilder.CreateBox(name, { width, height, depth }, scene);
    mesh.position.set(x, y, z);
    return mesh;
}
// Fusionne des pavés en un seul mesh, éclairé comme la cour du chalet
function merged(name:string, parts:Mesh[], material = MATERIALS.steelPlain):Mesh {
    const mesh = Mesh.MergeMeshes(parts, true)!;
    mesh.name       = name;
    mesh.material   = material;
    mesh.isPickable = false;
    addToZones(mesh, ["hall"]);
    return mesh;
}

/* PORTAIL : barreaux verticaux, trois traverses et deux piliers, du ballast jusqu'à 4,4 m */
const WIDTH = EDGE_X * 2, HEIGHT = 4.4;
const bars:Mesh[] = [];
for (let x = -WIDTH / 2 + 0.2; x <= WIDTH / 2 - 0.2; x += 0.3) bars.push(box(`barricade.bar.${bars.length}`, 0.08, HEIGHT, 0.1, x, HEIGHT / 2));
for (const y of [0.25, 2.3, HEIGHT - 0.1]) bars.push(box(`barricade.rail.${y}`, WIDTH, 0.16, 0.14, 0, y));
merged("barricade.gate", bars).position.z = Z;
merged("barricade.pillars", [-1, 1].map(side =>
    box(`barricade.pillar.${side}`, 0.3, HEIGHT + 0.5, 0.3, side * (WIDTH / 2 - 0.1), (HEIGHT + 0.5) / 2)), MATERIALS.concreteDark).position.z = Z;

// Panneau tourné vers le voyageur qui arrive (le plan regarde vers −Z)
const warning = createSign("barricade.sign", {
    width:3, height:0.85, emissive:true, glow:0.85, background:"#7f1d1d", border:"#F8FAFC",
    lines:[
        { text:"ACCÈS AUX VOIES INTERDIT",        size:0.3,  weight:700, align:"center" },
        { text:"Voiture 6 : montée par le quai",  size:0.2,  weight:600, align:"center" },
    ],
});
warning.position   = new Vector3(0, H + 1.45, Z - 0.12);
warning.isPickable = false;

/* GARDE-CORPS du bord du quai : un module (potelet + deux lisses), instancié */
const STEP = 1.55;
const guard = merged("barricade.guard", [
    box("barricade.guard.post", 0.07, 1.05, 0.07, 0, 0.525, 0),
    box("barricade.guard.top",  0.05, 0.05, STEP, 0, 1.04,  STEP / 2),
    box("barricade.guard.mid",  0.04, 0.04, STEP, 0, 0.55,  STEP / 2),
]);
guard.isVisible = false; // Modèle caché : seules les instances sont dessinées
// Devant la rame, le bord reste dégagé : c'est la caisse du wagon qui le ferme
const trainRear  = 62 - WAGON.LENGTH / 2, trainFront = 62 + WAGON.LENGTH / 2 + WAGON.CAB;
let count = 0;
for (const [from, to] of [[Z, trainRear], [trainFront, STATION.HALL.Z_END - 0.4]]) {
    const modules = Math.floor((to - from) / STEP);
    for (let i = 0; i < modules; i++) {
        const copy = guard.createInstance(`barricade.guard.${count++}`);
        copy.position.set(EDGE_X + 0.06, H, from + i * STEP);
        copy.isPickable = false;
    }
}
