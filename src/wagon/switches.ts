// src/wagon/switches.ts
import { Color3, Mesh, MeshBuilder, TransformNode, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { HALT, STATION } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { createSign } from "./signage.ts";
import { addToZones } from "./zones.ts";
import { route, setRoute } from "./game/wagon_onRails.ts";
import { playGate, playMetalHit } from "./audio.ts";

/*
    Levier d'aiguillage du dépôt technique : il donne un rôle concret aux rails.

    Au dépôt, la voie de l'atelier (embranchement de rails.ts) quitte la voie principale. Le
    train ne peut repartir vers le tunnel que si le levier est basculé sur « tunnel » : le joueur
    descend, tire le levier avec E, remonte, et le train repart. Le levier est sur le petit quai
    de la halte, à quelques pas de la porte : aucun échec possible.

    Le levier est un pivot (TransformNode) qui tourne de -35° à +35° avec départ et arrivée en
    douceur ; son voyant passe de l'ambre (atelier) au vert (tunnel).
*/

const HY = STATION.PLATFORM.HEIGHT;
const HQ = HALT.PLATFORM;

// Position du levier sur le quai de la halte, côté voie (le joueur y arrive en descendant)
export const switchPosition = new Vector3(HQ.X_MAX - 3.2, HY, HQ.EDGE_Z - 2.6);

// Socle en acier, tige et poignée : un mesh par rôle, rangés dans la zone « depot »
const base = MeshBuilder.CreateBox("switch.base", { width:0.5, height:0.7, depth:0.4 }, scene);
base.position.copyFrom(switchPosition).addInPlaceFromFloats(0, 0.35, 0);
base.material        = MATERIALS.steel;
base.checkCollisions = true;
addToZones(base, ["depot"]);

// Pivot : l'axe de rotation est en haut du socle ; la tige monte depuis ce point
const pivot = new TransformNode("switch.pivot", scene);
pivot.position.copyFrom(switchPosition).addInPlaceFromFloats(0, 0.72, 0);
const stem = MeshBuilder.CreateCylinder("switch.stem", { diameter:0.07, height:0.9, tessellation:10 }, scene);
stem.parent   = pivot;
stem.position = new Vector3(0, 0.45, 0);
stem.material = MATERIALS.steelPlain;
addToZones(stem, ["depot"]);
const grip = MeshBuilder.CreateSphere("switch.grip", { diameter:0.16, segments:8 }, scene);
grip.parent   = pivot;
grip.position = new Vector3(0, 0.95, 0);
grip.material = createMaterial("switch.grip.mat", { color:new Color3(0.75, 0.1, 0.08), specular:0.3 });
addToZones(grip, ["depot"]);

// Voyant : ambre tant que l'aiguillage est sur l'atelier, vert une fois réglé sur le tunnel
const lampOff = MATERIALS.amberLamp;
const lampOn  = createMaterial("switch.lamp.green", { color:new Color3(0.1, 0.5, 0.2), emissive:new Color3(0.15, 0.85, 0.35) });
const lamp = MeshBuilder.CreateBox("switch.lamp", { width:0.14, height:0.14, depth:0.1 }, scene);
lamp.position.copyFrom(switchPosition).addInPlaceFromFloats(0, 0.88, -0.22);
lamp.material = lampOff;
addToZones(lamp, ["depot"]);

// Plaque tournée vers la voie (+Z) : le plan regarde vers -Z, rotationY = π le retourne
const plate = createSign("switch.plate", {
    width:0.9, height:0.3, emissive:true, glow:0.8, background:"#0F172A", border:"#F8FAFC",
    lines:[{ text:"AIGUILLAGE  ATELIER / TUNNEL", size:0.3, weight:700, align:"center" }],
});
plate.position.copyFrom(switchPosition).addInPlaceFromFloats(0, 1.45, 0.05);
plate.rotation.y = Math.PI;
plate.isPickable = false;

// Poteau et dos métallique : la plaque ne flotte pas
for (const [w, h, d, y, z] of [[0.05, 1.6, 0.05, 0.8, -0.03], [0.94, 0.34, 0.03, 1.45, 0.025]]) {
    const post = MeshBuilder.CreateBox("switch.post", { width:w, height:h, depth:d }, scene);
    post.position.copyFrom(switchPosition).addInPlaceFromFloats(0, y, z);
    post.material = MATERIALS.steelPlain;
    addToZones(post, ["depot"]);
}

// Pour interactions.ts : zone de visée et meshes mis en surbrillance
export const switchVisuals:Mesh[] = [base, stem, grip];

/* MANŒUVRE : animation du levier après le E du joueur */
const REST = -0.6, THROWN = 0.6; // Angles (rad) de la tige
let progress = -1;               // < 0 : au repos ; sinon avancement de 0 à 1
pivot.rotation.z = REST;

export function throwSwitch():void {
    if( route.set ) return;
    setRoute();
    progress = 0;
    playMetalHit(0.3); // Choc de la tige en fin de course, puis cliquetis de la voie qui se cale
    playGate();
}
hooksRenderLoop.set("switch.animate", (dt:number) => {
    if( progress < 0 || progress >= 1 ) return;
    progress = Math.min(1, progress + dt / 0.9);
    const k = progress * progress * (3 - 2 * progress); // Départ et arrivée en douceur (smoothstep)
    pivot.rotation.z = REST + (THROWN - REST) * k;
    if( progress >= 1 ) lamp.material = lampOn;
});
