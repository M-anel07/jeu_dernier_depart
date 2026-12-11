// src/wagon/props.ts
import { Color3, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, STATION } from "./config.ts";
import { isPlaying } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { MATERIALS } from "./materials.ts";
import { loadModel, splitMesh, type Model } from "./models.ts";
import { createSign } from "./signage.ts";
import { playBell, playBrake } from "./audio.ts";
import { addToZones } from "./zones.ts";

/*
    Les trois modèles .glb de la gare, tous animés :
      - horloge.glb  : horloge suspendue qui se balance, aiguilles bloquées avant 23:47 ;
      - barriere.glb : barrage sur les rails devant la rame, feux alternés et panneau secoué ;
      - cloche.glb   : cloche de départ près de la voiture 6 ; la sonner libère ses portes.
*/

const H = STATION.PLATFORM.HEIGHT;

// « await » au niveau du module : les modules qui importent props.ts attendent les trois fichiers
const [clock, barrier, bell] = await Promise.all([
    loadModel("horloge",  ["quai"]),
    loadModel("barriere", ["hall"]),
    loadModel("cloche",   ["hall"]),
]);
function place(model:Model, x:number, y:number, z:number, rotationY:number, scale:number):void {
    model.holder.position.set(x, y, z);
    model.holder.rotation.y = rotationY;
    model.holder.scaling.setAll(scale);
}
// Range une pièce détachée dans la zone d'éclairage de son modèle
function zone(mesh:Mesh, name:"quai" | "hall"):Mesh {
    addToZones(mesh, [name]);
    mesh.isPickable = false;
    return mesh;
}

/* ========================================================================== */
/* HORLOGE : suspendue au mur du quai, cadrans visibles depuis les deux sens   */
/* ========================================================================== */
const CLOCK_SCALE = 0.0115;
place(clock, STATION.PLATFORM.BACK_X - 119 * CLOCK_SCALE, H + 3.1, -23, Math.PI / 2, CLOCK_SCALE);
// Les matrices sont recalculées des parents vers les enfants avant de mesurer quoi que ce soit
clock.holder.computeWorldMatrix(true);
for (const node of clock.holder.getDescendants()) node.computeWorldMatrix(true);

const clockRoot = clock.nodes.find(n => n.name === "RootNode")!;
// Positions des sommets d'un mesh exprimées dans le repère du nœud donné
function verticesIn(mesh:Mesh, space:TransformNode):Vector3[] {
    const matrix    = mesh.computeWorldMatrix(true).multiply(space.computeWorldMatrix(true).clone().invert());
    const positions = mesh.getVerticesData("position")!;
    return Array.from({ length:positions.length / 3 }, (_, i) => Vector3.TransformCoordinates(Vector3.FromArray(positions, i * 3), matrix));
}
// Cadran légèrement lumineux : lisible de nuit
const dial = clock.meshes.find(m => m.name.startsWith("Plano_reloj"))!.material as unknown as { emissiveColor:Color3 };
dial.emissiveColor = new Color3(0.3, 0.32, 0.18);

// Point d'accroche : le haut de l'anneau du boîtier
const ring   = verticesIn(clock.meshes.find(m => m.name.startsWith("Reloj_"))!, clockRoot);
const ringLo = ring.reduce((a, p) => Vector3.Minimize(a, p), ring[0]);
const ringHi = ring.reduce((a, p) => Vector3.Maximize(a, p), ring[0]);
const hook   = new Vector3((ringLo.x + ringHi.x) / 2, ringHi.y, (ringLo.z + ringHi.z) / 2);
// Tout ce qui pend (boîtier, cadrans, aiguilles) devient enfant d'un pivot placé sur le crochet
const clockPivot = new TransformNode("props.clock.pivot", scene);
clockPivot.parent   = clockRoot;
clockPivot.position = hook;
const hanging = ["Reloj", "Plano_reloj", "Aguja_reloj_grande", "Aguja_reloj_peque", "Aguja_reloj_grande001", "Aguja_reloj_peque001"];
for (const node of clock.nodes.filter(n => hanging.includes(n.name))) {
    node.parent = clockPivot;
    node.position.subtractInPlace(hook);
}
clockPivot.computeWorldMatrix(true);
for (const node of clockPivot.getDescendants()) node.computeWorldMatrix(true);

// Prépare une aiguille : on mesure son angle de départ, puis on pourra lui en imposer un
function createHand(name:string):(angle:number) => void {
    const node = clock.nodes.find(n => n.name === name)!;
    const side = name.endsWith("001") ? -1 : 1; // Les deux cadrans se tournent le dos
    // Pointe = sommet le plus éloigné de l'axe, dans le plan du cadran (Y vers le haut, Z de côté)
    let tip = Vector3.Zero(), best = 0;
    for (const mesh of node.getChildMeshes(false) as Mesh[]) {
        for (const p of verticesIn(mesh, clockPivot)) {
            const d = Math.hypot(p.y - node.position.y, p.z - node.position.z);
            if( d > best ) { best = d; tip = p.subtract(node.position); }
        }
    }
    const start    = Math.atan2(side * tip.z, tip.y);              // Angle horaire depuis « 12 »
    const original = node.rotationQuaternion?.clone() ?? Quaternion.Identity();
    return angle => {
        // Rotation autour de la normale du cadran (X), appliquée APRÈS l'orientation d'origine
        node.rotationQuaternion = Quaternion.RotationAxis(Vector3.Right(), side * (angle - start)).multiply(original);
    };
}
const minuteHands = ["Aguja_reloj_grande", "Aguja_reloj_grande001"].map(createHand);
const hourHands   = ["Aguja_reloj_peque", "Aguja_reloj_peque001"].map(createHand);
function showTime(minutes:number):void {
    const angle = minutes / 60 * Math.PI * 2;
    minuteHands.forEach(set => set(angle));
    hourHands.forEach(set => set((11 + minutes / 60) / 12 * Math.PI * 2));
}
let clockHold = 0; // > 0 : l'horloge affiche 23:47 (cloche, fin de partie)
export function showDeparture(seconds:number):void {
    clockHold = Math.max(clockHold, seconds);
}

/* ========================================================================== */
/* BARRIÈRE : sur les rails, elle ferme le passage vers la rame                 */
/* ========================================================================== */
const BARRIER_SCALE = 0.55;
// Son socle repose sur la tête des rails (8 cm). La face avant regarde le voyageur qui arrive,
// juste devant le portail gris (voir barricade.ts) ; le mur invisible est dans station.ts.
place(barrier, 0, 0.08, STATION.TRACK_BLOCK_Z - 2.3, -Math.PI / 2 - 0.12, BARRIER_SCALE);
const barrierMesh = barrier.meshes[0];
// Panneau central et ses deux fixations : il pivote autour de sa traverse haute
const panel = zone(splitMesh(barrierMesh, new Vector3(-0.264, 3.4, 0), (a, b) =>
    a.x > -0.33 && b.x < -0.2 && a.y > 1.9 && b.y < 3.5 && (b.z - a.z > 5 || (a.z > -0.1 && b.z < 0.1))), "hall");
// Feux : une lentille lumineuse devant chacun des deux phares du modèle
const lampMaterials = [-1, 1].map(side => {
    const material = new StandardMaterial(`props.barrier.lamp.${side}`, scene);
    material.disableLighting = true;
    const lens = MeshBuilder.CreateSphere(`props.barrier.lens.${side}`, { diameter:0.3, segments:10 }, scene);
    lens.parent     = barrierMesh.parent;
    lens.position.set(0.56, 3.956, side * 2.534);
    lens.scaling.x  = 0.3;
    lens.material   = material;
    lens.isPickable = false;
    return material;
});
// Plaque en français fixée sur le socle en béton
const plate = createSign("props.barrier.plate", {
    width:4.4, height:0.62, emissive:true, glow:0.8, background:PALETTE.HEX.BLEU_NUIT, border:PALETTE.HEX.ROUGE,
    lines:[{ text:"VOIE FERMÉE - RAME 8847", size:0.5, weight:700, align:"center" }],
});
plate.parent     = barrier.holder;
plate.position.set(-0.6, 0.75, 0);
plate.rotation.y = Math.PI / 2;
plate.isPickable = false;

/* ========================================================================== */
/* CLOCHE DE DÉPART : sur une potence, à côté de la rame                        */
/* ========================================================================== */
const BELL = new Vector3(5.4, H + 2.09, 55); // Dans la halle, quelques pas avant la voiture 6
for (const [name, size, position] of [
    ["post", [0.12, 2.95, 0.12], new Vector3(BELL.x + 0.85, H + 1.475, BELL.z)],
    ["arm",  [1.0, 0.1, 0.1],    new Vector3(BELL.x + 0.4, H + 2.9, BELL.z)],
] as const) {
    const box = MeshBuilder.CreateBox(`props.bell.${name}`, { width:size[0], height:size[1], depth:size[2] }, scene);
    box.position        = position;
    box.material        = MATERIALS.steelPlain;
    box.checkCollisions = name === "post";
    addToZones(box, ["hall"]);
}
place(bell, BELL.x, BELL.y, BELL.z, Math.PI / 2, 0.0017);
const bellMesh = bell.meshes[0];
// Battant puis cloche ; l'anneau et l'axe restent fixes sur la potence
const clapper  = zone(splitMesh(bellMesh, new Vector3(0, 2.25, 0), (a, b) => b.x - a.x < 0.4 && a.y < 1.3), "hall");
const bellBody = zone(splitMesh(bellMesh, new Vector3(0, 3.54, 0), (a, b) => b.y <= 3.3 || (b.y < 3.9 && a.y > 3.2 && b.x - a.x < 0.5)), "hall");
clapper.parent = bellBody;                          // Le battant suit la cloche…
clapper.position.set(0, 2.25 - 3.54, 0);            // …accroché à l'intérieur
export const bellMeshes = [bellMesh, bellBody, clapper];
export const bellPosition = new Vector3(BELL.x, BELL.y + 0.45, BELL.z);

// Petit voyant sous la potence : il ne s'allume que lorsque la cloche sonne
const call = createSign("props.bell.screen", {
    width:0.9, height:0.36, emissive:true, glow:1.1, doubleSided:true, border:PALETTE.HEX.AMBRE,
    lines:[{ text:"Train 8847. 23:47.", size:0.36, weight:700, align:"center", color:PALETTE.HEX.AMBRE }],
});
call.position.set(BELL.x + 0.25, H + 3.2, BELL.z);
call.isPickable = false;
call.setEnabled(false);
// Consigne affichée sur le poteau, face au voyageur qui arrive
const rule = createSign("props.bell.rule", {
    width:1.05, height:0.5, emissive:true, glow:0.9, background:PALETTE.HEX.BLEU_NUIT, border:PALETTE.HEX.AMBRE,
    lines:[
        { text:"CLOCHE DE DÉPART",    size:0.2,  weight:700, align:"center", color:PALETTE.HEX.AMBRE },
        { text:"Sonner pour libérer", size:0.18, align:"center" },
        { text:"les portes",          size:0.18, align:"center" },
    ],
});
rule.position.set(BELL.x + 0.85, H + 1.45, BELL.z - 0.08);
rule.isPickable = false;

let strike = 0;   // Amplitude de l'oscillation provoquée (s'amortit)
let since  = 0;   // Temps écoulé depuis le coup
let ringing = 0;  // Durée restante du voyant

/* Le joueur fait sonner la cloche : oscillation amortie, son, et la gare « répond » :
   le voyant annonce le 8847, les horloges sautent à 23:47, un freinage résonne au loin. */
export function ringBell():void {
    strike  = 0.75;
    since   = 0;
    ringing = 5;
    playBell();
    window.setTimeout(playBrake, 2600);
    showDeparture(5);
}

/* ========================================================================== */
/* ANIMATIONS                                                                   */
/* ========================================================================== */
let time = 0;
hooksRenderLoop.set("props.animate", (dt:number) => {
    if( !isPlaying() ) return;
    dt = Math.min(dt, 0.1);
    time += dt;

    // Horloge : balancement léger ; la grande aiguille tente d'atteindre 47 puis retombe
    clockPivot.rotation.x = Math.sin(time * 1.7) * 0.07 + Math.sin(time * 4.1) * 0.015;
    clockHold -= dt;
    const phase = time % 5;
    showTime(clockHold > 0 ? 47 : 46 + (phase > 4 ? Math.sin((phase - 4) * Math.PI) * 0.85 : 0));

    // Barrière : feux alternés, panneau secoué par à-coups
    const first = time % 1.1 < 0.55;
    lampMaterials.forEach((material, i) => material.emissiveColor.set(first === (i === 0) ? 1.6 : 0.12, 0.02, 0.01));
    const gust = Math.max(0, Math.sin(time * 0.55)) ** 3;
    panel.rotation.z = Math.sin(time * 5.5) * (0.012 + 0.06 * gust);

    // Cloche : petit balancement permanent + oscillation amortie après un coup
    since += dt;
    ringing -= dt;
    call.setEnabled(ringing > 0 && Math.floor(ringing * 4) % 2 === 0 || ringing > 3.5);
    const swing = Math.sin(time * 1.4) * 0.09 + strike * Math.exp(-since / 2.4) * Math.sin(since * 5.2);
    bellBody.rotation.x = swing;
    // Le battant, en retard sur la cloche, vient la frapper
    clapper.rotation.x  = strike * Math.exp(-since / 2.4) * Math.sin(since * 5.2 - 1.3) * 0.6 - swing * 0.2;
});
showTime(46);
