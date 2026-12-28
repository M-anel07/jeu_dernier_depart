// src/wagon/memory_sets.ts
import { Color3, Mesh, MeshBuilder, MirrorTexture, Plane, VertexData, type StandardMaterial, type TransformNode } from "@babylonjs/core";
import { scene } from "./base.ts";
import { Kit } from "./build_kit.ts";
import { drawCab } from "./cab.ts";
import { drawTeamWall } from "./depot_wall.ts";
import type { FaceId } from "./faces.ts";
import { createMaterial, makeTexture, seededRandom, speckle, stains } from "./materials.ts";
import {
    backdrop, beam, calm, carriage, carriagePlates, coatOf, crumple, glass, halo, headlamps, M, node, ORIGIN, place, rain, ridge, shard, sign, swarm, v, water, type MemorySet,
} from "./memory_stage.ts";
import { hand, person, skinOf, TROUSERS } from "./people.ts";
import type { Pose } from "./people_pose.ts";
import { COLUMNS, drawCar, drawPlates, PLACE_42, RAME, SEAT_ROWS as ROWS, SEAT_TOP } from "./rame.ts";
import { applyRelief } from "./relief.ts";
import { mistMaterial, VM } from "./village_materials.ts";
import { addToZones } from "./zones.ts";

/*
    LES SCÈNES DES SOUVENIRS : des instants arrêtés, filmés par memory_stage.ts.

    accident      : 8 novembre 2024, la rame contre le butoir, sous la pluie figée ;
    freins        : voiture 6, A. Bernard prévient au moment où tout le monde est projeté en avant ;
    enfant        : l'enfant à la vitre, son petit train, les lumières qui filent ;
    avertissement : A. Bernard au téléphone, le rapport sous la lampe, le tampon qui tombe ;
    place42       : le billet dans les mains du voyageur, la nuit derrière la vitre ;
    equipe        : l'atelier, une seule main levée.
    Les plans de la fin sont dans finale_sets.ts.

    Les personnages sont ceux des affiches et du mur de l'équipe (faces.ts). Chaque scène n'est construite
    qu'à son premier passage, derrière le fondu noir : le jeu démarre aussi vite qu'avant.
*/

export type SetId = "accident" | "freins" | "enfant" | "avertissement" | "place42" | "equipe";
const WEST = Math.PI / 2;

/* PERSONNAGES : visage, manteau de l'affiche, attitude */
export function put(kit:Kit, id:FaceId, x:number, y:number, z:number, yaw:number, pose:Pose = {}, more:{ longCoat?:boolean, cap?:boolean, scream?:boolean, blood?:boolean, legs?:StandardMaterial } = {}):void {
    kit.at(x, y, z, yaw, () => person(kit, { face:id, coat:coatOf(id), ...more }, pose));
}
export const sheetOfPaper = ():VertexData => VertexData.CreatePlane({ width:0.21, height:0.297, sideOrientation:Mesh.DOUBLESIDE });
let paperMaterial:StandardMaterial | null = null; // Feuille couverte de lignes : rapports envolés
export function paper():StandardMaterial {
    return paperMaterial ??= createMaterial("memory.paper", { twoSided:true, emissive:new Color3(0.05, 0.05, 0.045), texture:makeTexture("memory.paper.tex", 256, 31, (ctx, size, rand) => {
        ctx.fillStyle = "#c9c2ae"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 900, 1.6, "#e8e2d0", "#8f866e", 0.2);
        ctx.fillStyle = "rgba(28,32,44,0.8)"; ctx.fillRect(26, 22, 120, 11);
        ctx.fillStyle = "rgba(28,32,44,0.5)"; for (let y = 52; y < 226; y += 12) if( rand() > 0.14 ) ctx.fillRect(26, y, 120 + rand() * 84, 3);
    }) });
}
// Sol mouillé : la scène s'y reflète (miroir plan), assombri et troublé par le béton
function wetFloor(root:TransformNode, size:number, level:number):void {
    const floor = MeshBuilder.CreateGround("memory.wet", { width:size, height:size }, scene);
    const texture = makeTexture("memory.wet.tex", 512, 63, (ctx, s, rand) => {
        ctx.fillStyle = "#4a4c50"; ctx.fillRect(0, 0, s, s);
        speckle(ctx, s, rand, 14000, 2.2, "#8a8c90", "#0c0d10", 0.35);
        stains(ctx, s, rand, 16, "rgba(6,8,12,0.75)");
    });
    texture.uScale = texture.vScale = size / 5;
    const material = createMaterial("memory.wet", { texture, specular:0.5, roughness:60 });
    const mirror = new MirrorTexture("memory.mirror", 768, scene, true);
    mirror.mirrorPlane = new Plane(0, -1, 0, ORIGIN.y);
    mirror.level = level;
    mirror.adaptiveBlurKernel = 18;
    floor.parent = root; floor.material = material; floor.receiveShadows = true; floor.isPickable = false;
    addToZones(floor, ["memory"]);
    mirror.renderList = root.getChildMeshes().filter(m => m !== floor);
    material.reflectionTexture = mirror;
}
export function finish(root:TransformNode, ...kits:Kit[]):void { // Fusionne, puis tout reçoit les ombres
    for (const kit of kits) kit.bake(false);
    for (const mesh of root.getChildMeshes()) if( mesh instanceof Mesh && mesh.material && mesh.material.alpha === 1 ) mesh.receiveShadows = true;
}
export const mist = (kit:Kit, material:StandardMaterial, list:[x:number, y:number, z:number, w:number, h:number][]) => { for (const [x, y, z, w, h] of list) kit.card(material, w, h, x, y, z); };

/* ===== 8 NOVEMBRE 2024 : la rame contre le butoir. La pluie s'est arrêtée en l'air. ===== */
function accident():MemorySet {
    const root = place("accident"), rand = seededRandom(1108), kit = new Kit("memory.accident", "memory", root);
    // La rame 8847, la même que celle du quai (rame.ts) : son nez s'est froissé, elle a quitté les rails
    const front = node("accident.car", root, 0.35, 0.12, -5.1), car = new Kit("memory.accident.car", "memory", front);
    front.rotation.set(0, 0.11, 0.1);
    drawCar(car, { doors:true, cab:true, lit:(_side, i) => i % 3 !== 1 });
    drawCab(car, { driver:false });
    headlamps(car, [-1]); // Un seul phare a tenu
    crumple(car.bake(false), 5.4, 1.5);
    drawPlates(front, "memory", { interior:false, nose:false, glow:0.55 });
    kit.at(-0.5, 0, -17.9, -0.05, () => drawCar(kit, { doors:true, lit:(_side, i) => i % 2 === 0 }));
    // Voie : rails rouillés, tordus sous la caisse, traverses
    for (const s of [-1, 1]) kit.tube(M.steel, [[s * 0.72, 0.1, -20], [s * 0.72, 0.1, -1], [s * 0.72 + 0.1, 0.16, 2], [s * 0.72 + 0.5, 0.5, 4], [s * 0.72 + 0.75, 0.95, 5.1]], 0.05, 8);
    for (let z = -18; z < 5; z += 0.75) kit.box(VM.planks, 2.3, 0.1, 0.26, (rand() - 0.5) * 0.08, 0.03, z, 0, (rand() - 0.5) * (z > 1 ? 0.7 : 0.05));
    // Butoir enfoncé
    for (const s of [-1, 1]) { kit.tube(M.red, [[s * 0.8, 0, 4.6], [s * 0.78, 0.7, 4.2 + s * 0.2], [s * 0.72, 1.15, 3.7 + s * 0.25]], 0.09, 10); kit.tube(M.red, [[s * 0.8, 0, 5.8], [s * 0.76, 0.6, 4.9], [s * 0.72, 1.1, 3.8 + s * 0.25]], 0.07, 10); }
    kit.box(M.red, 2.5, 0.34, 0.2, 0.1, 1.12, 3.72, 0.2, 0.18, 0.12);
    for (let i = -2; i < 3; i++) kit.box(M.white, 0.22, 0.35, 0.21, 0.1 + i * 0.48, 1.12 + i * 0.06, 3.71 - i * 0.09, 0.2, 0.18, 0.5);
    // Quai à gauche, mur de la gare et lampadaires dans le flou
    kit.box(VM.asphalt, 7, 0.55, 40, -6.6, 0.27, -6);
    kit.box(VM.ashlar, 0.3, 0.6, 40, -3.05, 0.3, -6);
    kit.box(VM.cream, 0.4, 6, 30, -10.2, 3, -8);
    for (const z of [-14, -8, -2]) kit.at(-10, 0.55, z, -WEST, () => kit.window(0, 1, 0, 1.2, 2, { arched:true, lit:z === -8 }));
    for (const [x, z] of [[-7.5, -11], [6.5, -7], [7.5, 4]]) { kit.cylinder(M.dark, 0.09, 0.14, 4.4, x, 2.2, z); kit.loft(M.lamp, [{ at:[x, 4.3, z], a:0.08, b:0.08 }, { at:[x, 4.5, z], a:0.15, b:0.15 }, { at:[x, 4.65, z], a:0.1, b:0.1 }], "xz", 14); halo(root, v(x, 4.48, z), 3.4, "#ffcf8f", 0.75); }
    // Ceux qui regardent, de dos : l'équipe de la nuit et les premiers proches
    put(kit, "moreau", -2.7, 0.55, 6.1, 2.72, { head:[0.1, 0.12, 0.05], arms:[[[-0.22, 0.2, 0.16], [0.06, 0.34, 0.2]], [[0.23, 0.22, 0.16], [-0.04, 0.4, 0.2]]] }, { longCoat:true });
    put(kit, "haddad", -3.75, 0.55, 6.6, 2.55, { head:[-0.2, 0.05, 0], arms:[undefined, [[0.3, 0.2, 0.05], [0.16, 0.62, 0.1]]] }, { cap:true });
    put(kit, "mother", -4.9, 0.55, 5.4, 2.2, { lean:0.1, head:[0.15, 0.25, 0], arms:[[[-0.24, 0.2, 0.14], [0, 0.42, 0.17]], [[0.24, 0.2, 0.14], [0.02, 0.45, 0.19]]] }, { longCoat:true });
    put(kit, "baker", -5.7, 0.55, 3.2, 2, { arms:[[[-0.3, 0.14, 0.02], [-0.2, 0.02, 0.2]], [[0.3, 0.14, 0.02], [0.2, 0.02, 0.2]]] });
    put(kit, "garnier", 3.6, 0, 6.2, -2.5, { lean:0.12, arms:[undefined, [[0.3, 0.3, 0.2], [0.2, 0.36, 0.48]]] }, { cap:true });
    // Bagages sur la voie
    for (const [x, z, y] of [[-1.9, 4.9, 0.4], [1.8, 5.4, -0.7], [2.6, 3.5, 1.2]]) kit.at(x, 0.13, z, y, () => { kit.box(M.leather, 0.62, 0.24, 0.42, 0, 0, 0); kit.tube(M.dark, [[-0.09, 0, 0.21], [-0.07, 0.01, 0.27], [0.07, 0.01, 0.27], [0.09, 0, 0.21]], 0.012, 6); });
    const smoke = mistMaterial("memory.smoke", "#5a626e", 0.5);
    mist(kit, smoke, [[1.4, 4.9, 1, 7, 5], [2.4, 6, -2, 9, 6], [0, 1.2, -9.3, 16, 5]]);
    backdrop(root, ["#0b1222", "#1b2740", "#3b3a4c"], -34, 90, 34, 6);
    finish(root, kit);
    // Le verre et les étincelles du choc, suspendus autour du nez
    swarm(root, shard(), glass, 210, () => { const a = rand() * 6.3, d = 0.6 + rand() * rand() * 4.2; return { at:v(0.3 + Math.cos(a) * d, 0.3 + rand() * 2.9, 3.2 + Math.abs(Math.sin(a)) * d * 0.9), turn:v(rand() * 6, rand() * 6, rand() * 6), size:v(0.3 + rand() * 1.1, 1, 0.3 + rand() * 1.1) }; });
    swarm(root, VertexData.CreateSphere({ diameter:1, segments:3 }), M.ember, 150, () => { const a = rand() * Math.PI, d = 0.3 + rand() * 2.6; return { at:v(0.8 + Math.cos(a) * d, 0.25 + Math.sin(a) * d * 0.7, 3.4 + rand() * 1.2), turn:v(0, 0, a - WEST), size:v(0.012, 0.05 + rand() * 0.1, 0.012) }; });
    rain(root, rand, 2600, 20, 7, -9, 11);
    beam(root, v(-0.14, 1.46, 2.7), v(-2.6, 1, 10.5), 0.08, 1.5, "#ffe2b0", 0.3);
    halo(root, v(-0.15, 1.46, 2.78), 2.2, "#ffe2b0", 1);
    const beacon = halo(root, v(5.2, 1.7, 1.8), 3.2, "#ff7a1e", 1);
    wetFloor(root, 44, 0.42);
    return {
        root, camera:[v(-4.6, 2.35, 11.4), v(-3.5, 2.2, 9.6), v(-1.3, 1.75, 8.3)], look:[v(-1.6, 1.7, 3), v(-0.6, 1.7, 2.6), v(0.4, 1.55, 2.6)],
        subject:v(0, 1.5, 3), fov:1.0, stop:1.8,
        key:{ at:v(5.5, 7.5, -3.5), to:v(-1.6, 0.4, 4.6), color:"#a9c4ff", power:3, angle:1.35 }, fill:{ at:v(-2.2, 2.6, 7.6), color:"#ffca8a", power:0.9 }, accent:{ at:v(4.6, 1.8, 2.6), color:"#ff6a18", power:1.3 },
        sky:"#7286ab", ground:"#262c3c", ambient:0.75, fog:"#141c2c", density:0.028, exposure:1.5, contrast:1.5,
        update:(time, _k, s) => { // Gyrophare : la seule chose qui bouge encore
            const turn = calm ? 0.6 : 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(time * 3.2), 3);
            s.accent.intensity = 1.9 * turn; beacon.scaling.setAll(0.5 + turn * 0.7);
        },
    };
}

/* ===== LE SIGNALEMENT : tout le monde est projeté en avant ; A. Bernard, debout, l'avait dit ===== */
function freins():MemorySet {
    const root = place("freins"), rand = seededRandom(2347), kit = new Kit("memory.freins", "memory", root);
    carriage(kit);
    const thrown = (lean:number, reach:number, yaw = 0):Pose => ({ seat:SEAT_TOP + 0.06, lean, head:[yaw, -0.25, yaw * 0.4], curl:[0.1, 0.1],
        arms:[[[-0.27, 0.42, 0.26], [-0.2, 0.44 + reach, 0.56]], [[0.27, 0.4, 0.28], [0.22, 0.5 + reach, 0.58]]] });
    const riders:[FaceId, number, number, number, number, number][] = [ // qui, colonne, rangée, bascule, bras, regard
        ["vasseur", 0, 5, 0.42, 0, 0.2], ["dubois", 2, 5, 0.55, 0.12, -0.3], ["fontaine", 1, 4, 0.5, 0.1, -0.2], ["marchand", 3, 4, 0.36, -0.04, 0.25],
        ["perrin", 0, 3, 0.6, 0.16, 0.3], ["lemaire", 2, 2, 0.45, 0.06, -0.15],
    ];
    for (const [id, c, r, lean, reach, yaw] of riders) put(kit, id, COLUMNS[c], 0, ROWS[r] + 0.06, 0, thrown(lean, reach, yaw));
    // Le contrôleur, debout dans l'allée, tourné vers nous, une main au dossier, l'autre tendue
    put(kit, "guard", 0.04, 0, 2.3, 0.08, { lean:0.16, twist:-0.12, head:[0.1, -0.08, 0.06], curl:[0.15, 0.8], arms:[[[-0.32, 0.34, 0.2], [-0.24, 0.5, 0.5]], [[0.3, 0.2, 0.02], [0.42, 0.1, 0.2]]], legs:[[[-0.11, 0.49, 0.09], [-0.13, 0.09, 0.14]], [[0.11, 0.5, 0], [0.13, 0.1, -0.16]]] }, { longCoat:true });
    // Bagages en plein vol
    const flying:[number, number, number, number, number, number][] = [[-0.85, 1.8, 3.1, 0.5, 0.4, 0.5], [1.0, 1.72, 1.9, -0.4, 0.9, -0.6], [0.35, 2.05, -0.2, 0.7, -0.5, 0.3]];
    flying.forEach(([x, y, z, a, b, c], i) => kit.at(x, y, z, a, () => {
        kit.loft([M.leather, M.red, M.panel][i], [{ at:[0, -0.14, 0], a:0.25, b:0.08, power:5 }, { at:[0, -0.1, 0], a:0.28, b:0.1, power:5 }, { at:[0, 0.1, 0], a:0.28, b:0.1, power:5 }, { at:[0, 0.14, 0], a:0.25, b:0.08, power:5 }], "xz", 32);
        kit.tube(M.dark, [[-0.08, 0.14, 0], [-0.07, 0.19, 0], [0.07, 0.19, 0], [0.08, 0.14, 0]], 0.011, 8);
    }, b, c));
    // Gobelet et son café, suspendus
    kit.at(-0.42, 1.2, 3.75, 0, () => { kit.loft(M.white, [{ at:[0, 0, 0], a:0.028, b:0.028 }, { at:[0, 0.1, 0], a:0.038, b:0.038 }], "xz", 18); kit.loft(M.leather, [{ at:[0, 0.11, 0], a:0.03, b:0.03, fold:0.2 }, { at:[0.02, 0.17, 0], a:0.022, b:0.018, fold:0.3 }, { at:[0.05, 0.24, 0.01], a:0.012, b:0.01 }], "xz", 18, 5); }, 0.9, -0.5);
    kit.box(M.dark, 0.075, 0.15, 0.01, 0.5, 1.4, 3.5, 0.6, 0.5, 0.9); // Téléphone
    finish(root, kit);
    carriagePlates(root, "TRAIN 8847");
    swarm(root, sheetOfPaper(), paper(), 24, () => ({ at:v((rand() - 0.5) * 2.6, 1 + rand() * 1.3, -2.8 + rand() * 6.6), turn:v(rand() * 6, rand() * 6, rand() * 6) }));
    swarm(root, shard(), glass, 130, () => ({ at:v((rand() < 0.5 ? -1 : 1) * (0.45 + rand() * 1.1), 0.4 + rand() * 1.8, -4 + rand() * 8), turn:v(rand() * 6, rand() * 6, rand() * 6), size:v(0.2 + rand() * 0.5, 1, 0.2 + rand() * 0.5) }));
    // Gerbes d'étincelles figées derrière les vitres
    for (const s of [-1, 1]) { swarm(root, VertexData.CreateSphere({ diameter:1, segments:3 }), M.ember, 240, () => ({ at:v(s * (1.95 + rand() * 0.9), 0.85 + rand() * rand() * 1.3, -5 + rand() * 10), turn:v(WEST - 0.25, 0, 0), size:v(0.012, 0.12 + rand() * 0.4, 0.012) })); }
    for (let i = 0; i < 5; i++) halo(root, v(i % 2 ? 2.8 : -2.8, 1.3, -4 + i * 1.9), 1.7, "#ff8a30", 0.5);
    const alarm = halo(root, v(0, 2.44, -5.75), 1.3, "#ff2412", 0.8);
    return {
        root, camera:[v(0.3, 1.64, 5.55), v(0.14, 1.57, 4.6), v(-0.12, 1.53, 3.75)], look:[v(0, 1.35, 1.4), v(0, 1.4, 1.6), v(0.06, 1.52, 1.9)],
        subject:v(0.05, 1.5, 2.36), fov:1.15, stop:1.6,
        key:{ at:v(0.6, 2.42, 5), to:v(-0.1, 0.9, 1), color:"#ffe6c6", power:1.25, angle:2 }, fill:{ at:v(-2.6, 1.6, 2.4), color:"#ff8a3a", power:0.6 }, accent:{ at:v(0, 2.2, -4.2), color:"#ff1c0c", power:1.1 },
        sky:"#6d7488", ground:"#2a2426", ambient:0.5, fog:"#160c0c", density:0.05, exposure:1.25, contrast:1.45,
        update:(time, _k, s) => {
            const pulse = calm ? 0.7 : 0.5 + 0.5 * Math.sin(time * 4);
            s.accent.intensity = 0.5 + 1.0 * pulse; alarm.scaling.setAll(0.6 + pulse * 0.6);
            if( !calm && time < 1.2 ) root.position.set(ORIGIN.x + Math.sin(time * 61) * 0.012 * (1.2 - time), ORIGIN.y + Math.sin(time * 47) * 0.012 * (1.2 - time), 0); // Le choc, puis plus rien
        },
    };
}

/* ===== L'ENFANT : à genoux sur son siège, le nez à la vitre. Dehors, les lumières vont trop vite ===== */
function enfant():MemorySet {
    const root = place("enfant"), rand = seededRandom(77), kit = new Kit("memory.enfant", "memory", root);
    const z = ROWS[2]; // Cette rangée tombe au milieu d'une baie
    carriage(kit, { skip:(row, side) => row === 3 && side > 0 }); // La caméra passe là
    kit.at(1.25, SEAT_TOP, z + 0.02, WEST - 0.12, () => kit.scaled(0.68, () => person(kit, { face:"child", coat:coatOf("child") }, {
        hip:0.42, lean:0.1, head:[0.42, -0.06, 0.08], curl:[0.05, 0.3],
        arms:[[[-0.3, 0.3, 0.16], [-0.2, 0.52, 0.36]], [[0.28, 0.12, 0.2], [0.14, 0.2, 0.42]]],
        legs:[[[-0.12, 0.06, 0.14], [-0.12, 0.06, -0.32]], [[0.12, 0.06, 0.14], [0.12, 0.06, -0.32]]],
    })));
    // La mère, au siège voisin, tourne la tête vers lui
    put(kit, "mother", COLUMNS[2] - 0.02, 0, z + 0.02, 0, { seat:SEAT_TOP + 0.06, head:[0.75, 0.05, -0.05], arms:[undefined, [[0.27, 0.2, 0.18], [0.3, 0.2, 0.42]]], curl:[0.4, 0.2] });
    put(kit, "marchand", COLUMNS[0], 0, ROWS[1] + 0.02, 0, { seat:SEAT_TOP + 0.06, lean:-0.06, head:[0.2, 0.3, 0.2] });
    put(kit, "lemaire", COLUMNS[1], 0, ROWS[3] + 0.02, 0, { seat:SEAT_TOP + 0.06, head:[-0.4, 0.2, 0] });
    // Le petit train rouge, sur la tablette de la baie
    kit.at(1.69, 0.955, z + 0.32, 0.06, () => kit.scaled(1, () => {
        kit.loft(M.red, [{ at:[0, 0.035, -0.1], a:0.02, b:0.026, power:4 }, { at:[0, 0.036, -0.09], a:0.026, b:0.03, power:4 }, { at:[0, 0.036, 0.06], a:0.026, b:0.03, power:4 }, { at:[0, 0.03, 0.1], a:0.018, b:0.02, power:3 }], "xy", 24);
        for (const w of [-0.07, 0, 0.06]) for (const s of [-1, 1]) kit.cylinder(M.dark, 0.022, 0.022, 0.008, s * 0.025, 0.01, w, 14, 0, WEST);
        for (const w of [-0.07, -0.035, 0, 0.035]) kit.box(M.window, 0.054, 0.016, 0.022, 0, 0.044, w);
    }));
    finish(root, kit);
    carriagePlates(root, "TRAIN 8847", 0.3);
    // Gouttes sur la vitre
    swarm(root, VertexData.CreateSphere({ diameter:1, segments:5 }), water, 420, () => { const d = 0.004 + rand() * rand() * 0.012; return { at:v(1.752, 1 + rand() * 1.02, z - 0.62 + rand() * 1.25), size:v(d * 0.5, d * (1 + rand() * 1.6), d) }; });
    // Dehors : traînées de lumière qui défilent
    const lights = Array.from({ length:13 }, (_, i) => halo(root, v(2.9 + rand() * 5, 0.9 + rand() * 1.5, 0), 0.5 + rand() * 1.3, ["#ffc070", "#ffd9a0", "#9fc4ff", "#ff7040"][i % 4], 1));
    const phase = lights.map(() => rand() * 16);
    return {
        root, camera:[v(-0.3, 1.6, z + 2.3), v(0.2, 1.45, z + 1.65), v(0.62, 1.3, z + 1.12)], look:[v(1.25, 1.1, z), v(1.35, 1.12, z + 0.04), v(1.45, 1.12, z + 0.06)],
        subject:v(1.38, 1.1, z + 0.05), fov:0.92, stop:1.4,
        key:{ at:v(-0.2, 2.42, z + 1.1), to:v(1.35, 0.85, z), color:"#ffe2ba", power:1.35, angle:1.5 }, fill:{ at:v(2.3, 1.45, z + 0.55), color:"#ffc68a", power:0.9 }, accent:{ at:v(2.2, 1.7, z - 1), color:"#7fa8ff", power:0.6 },
        sky:"#5f6b86", ground:"#2c2622", ambient:0.42, fog:"#0a0d16", density:0.03, exposure:1.3, contrast:1.4,
        update:(time, k, s) => {
            const speed = calm ? 0 : 7 + k * 26; // Trop vite
            let glow = 0;
            lights.forEach((lamp, i) => {
                const at = 8 - ((phase[i] + time * speed) % 16);
                lamp.position.z = at; lamp.scaling.set(1, 1, 1); lamp.scaling.x = 1 + speed * 0.07;
                glow = Math.max(glow, 1 - Math.abs(at - z - 0.4) / 1.6);
            });
            s.fill.intensity = 0.35 + 1.5 * glow;                                             // Elles balaient son visage
            if( !calm && k > 0.72 ) s.key.intensity *= Math.sin(time * 34) > -0.3 ? 1 : 0.25; // Les lampes lâchent
        },
    };
}

/* ===== LES APPELS SANS RÉPONSE : A. Bernard au téléphone, le rapport, le tampon ===== */
function avertissement():MemorySet {
    const root = place("avertissement"), rand = seededRandom(313), kit = new Kit("memory.office", "memory", root);
    kit.box(VM.planks, 7, 0.1, 7, 0, -0.05, 0);
    for (const z of [2.6, -3.6]) kit.box(M.panel, 7, 3.2, 0.2, 0, 1.6, z); for (const x of [-3, 3]) kit.box(M.panel, 0.2, 3.2, 7, x, 1.6, 0);
    // Plafond de lattes, poutres, plinthe et soubassement sur les côtés
    kit.box(VM.larch, 7, 0.08, 7, 0, 3.06, 0); for (const z of [-2, -0.4, 1.2]) kit.box(VM.beam, 6, 0.18, 0.16, 0, 2.94, z);
    for (const s of [-1, 1]) kit.box(VM.beam, 0.05, 0.9, 7, s * 2.88, 0.45, 0);
    // À droite : armoire de classeurs pleine à craquer. À gauche : porte, patère et manteau
    for (const y of [0.05, 0.62, 1.19, 1.76, 2.3]) kit.box(VM.oak, 0.34, 0.04, 2.5, 2.72, y, 0.5);
    for (const z of [-0.73, 0.5, 1.73]) kit.box(VM.oak, 0.34, 2.3, 0.04, 2.72, 1.15, z);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 26; i++) { const h = 0.3 + rand() * 0.14; if( rand() > 0.1 ) kit.box([M.leather, M.blue, M.red, VM.cream, M.panel, VM.shutterGreen][Math.floor(rand() * 6)], 0.24, h, 0.055 + rand() * 0.025, 2.7, 0.08 + row * 0.57 + h / 2, -0.66 + i * 0.092, (rand() - 0.5) * 0.12); }
    kit.at(-2.89, 0, -0.5, -WEST, () => { kit.box(VM.oak, 0.95, 2.1, 0.06, 0, 1.05, 0); for (const y of [0.55, 1.5]) kit.box(VM.beam, 0.66, 0.7, 0.03, 0, y, -0.04); for (const s of [-1, 1]) kit.box(VM.beam, 0.1, 2.2, 0.1, s * 0.52, 1.1, 0); kit.box(VM.beam, 1.14, 0.1, 0.1, 0, 2.16, 0); kit.cylinder(M.steel, 0.05, 0.05, 0.05, 0.38, 1.02, -0.05, 14, WEST); });
    kit.box(VM.beam, 0.04, 0.1, 1.1, -2.87, 1.75, 1.1); for (const z of [0.75, 1.1, 1.45]) kit.tube(M.steel, [[-2.86, 1.76, z], [-2.78, 1.74, z], [-2.76, 1.8, z]], 0.01, 6);
    kit.loft(coatOf("bernard"), [{ at:[-2.74, 1.74, 1.1], a:0.05, b:0.06 }, { at:[-2.72, 1.6, 1.1], a:0.08, b:0.2, fold:0.05 }, { at:[-2.72, 1.15, 1.1], a:0.1, b:0.23, fold:0.12 }, { at:[-2.72, 0.72, 1.1], a:0.12, b:0.27, fold:0.18 }], "xz", 30, 7);
    // Radiateur sous la fenêtre
    for (let i = 0; i < 12; i++) kit.loft(M.white, [{ at:[-2.2 + i * 0.1, 0.14, 2.36], a:0.035, b:0.07, power:4 }, { at:[-2.2 + i * 0.1, 0.78, 2.36], a:0.035, b:0.07, power:4 }], "xz", 12);
    kit.box(VM.beam, 7, 0.9, 0.05, 0, 0.45, 2.48);                                             // Soubassement
    // Bureau de bois, tiroirs, sous-main
    kit.box(VM.oak, 2.2, 0.06, 0.95, 0, 0.77, 0.55);
    for (const s of [-1, 1]) { kit.box(VM.oak, 0.5, 0.74, 0.85, s * 0.8, 0.37, 0.55); for (let i = 0; i < 3; i++) { kit.box(VM.beam, 0.44, 0.2, 0.02, s * 0.8, 0.14 + i * 0.23, 0.115); kit.box(M.steel, 0.1, 0.02, 0.03, s * 0.8, 0.16 + i * 0.23, 0.095); } }
    kit.box(M.pad, 0.72, 0.006, 0.5, 0, 0.803, 0.42);
    // Lampe d'architecte allumée au-dessus du rapport
    kit.cylinder(M.dark, 0.17, 0.2, 0.03, -0.72, 0.815, 0.72, 24);
    kit.tube(M.dark, [[-0.72, 0.82, 0.72], [-0.78, 1.12, 0.78], [-0.66, 1.38, 0.72], [-0.4, 1.42, 0.56]], 0.011, 8);
    kit.at(-0.34, 1.38, 0.52, 0.6, () => { kit.loft(M.red, [{ at:[0, 0.09, 0], a:0.025, b:0.025 }, { at:[0, 0.06, 0], a:0.05, b:0.05 }, { at:[0, 0, 0], a:0.1, b:0.1 }], "xz", 26); kit.loft(M.lamp, [{ at:[0, -0.005, 0], a:0.075, b:0.075 }, { at:[0, 0.012, 0], a:0.06, b:0.06 }], "xz", 20); }, 0.25, 0.35);
    // Téléphone, cordon en spirale
    kit.loft(M.dark, [{ at:[0.62, 0.8, 0.62], a:0.12, b:0.1, power:4 }, { at:[0.62, 0.84, 0.63], a:0.11, b:0.085, power:4 }, { at:[0.62, 0.87, 0.66], a:0.08, b:0.04, power:4 }], "xz", 26);
    kit.cylinder(M.steel, 0.1, 0.1, 0.01, 0.62, 0.872, 0.6, 24, -0.25);
    // Elle appelle, penchée sur le bureau, l'autre main à plat sur le rapport. Le combiné est contre son oreille, dans sa main
    put(kit, "bernard", 0.02, 0, 1.28, Math.PI, { seat:0.52, lean:0.24, head:[0.12, 0.14, 0.14], curl:[0.1, 0.95], arms:[[[-0.3, 0.2, 0.14], [-0.16, 0.18, 0.46]], [[0.36, 0.33, 0.12], [0.2, 0.585, 0.07]]] });
    const EAR:[number, number, number] = [-0.118, 1.25, 1.1], MOUTH:[number, number, number] = [-0.1, 1.09, 0.985];
    const between = (k:number, out = 0):[number, number, number] => [EAR[0] + (MOUTH[0] - EAR[0]) * k - out, EAR[1] + (MOUTH[1] - EAR[1]) * k, EAR[2] + (MOUTH[2] - EAR[2]) * k];
    kit.tube(M.dark, Array.from({ length:17 }, (_, i) => between(i / 16, Math.sin(i / 16 * Math.PI) * 0.028)), k => k < 0.2 || k > 0.8 ? 0.027 : 0.0165, 16);
    for (const [x, y, z] of [EAR, MOUTH]) kit.at(x + 0.02, y, z, WEST, () => kit.cylinder(M.dark, 0.06, 0.052, 0.034, 0, 0, 0, 22, WEST)); // Écouteur et micro, tournés vers le visage
    // Cordon en spirale : du micro au poste, il pend entre les deux
    kit.tube(M.dark, Array.from({ length:260 }, (_, i) => { const t = i / 259, a = t * 170, end = [0.54, 0.845, 0.66]; return [MOUTH[0] + (end[0] - MOUTH[0]) * t + Math.cos(a) * 0.012, MOUTH[1] - 0.03 + (end[1] - MOUTH[1] + 0.03) * t - Math.sin(t * Math.PI) * 0.13 + Math.sin(a) * 0.012, MOUTH[2] + (end[2] - MOUTH[2]) * t]; }), 0.0042, 5);
    // Dossiers, tasse, corbeille « à traiter »
    for (let i = 0; i < 13; i++) kit.box([M.leather, VM.cream, M.panel, VM.cloth][i % 4], 0.32, 0.018, 0.24, 0.86 + (rand() - 0.5) * 0.04, 0.81 + i * 0.019, 0.42, 0, (rand() - 0.5) * 0.3);
    kit.loft(M.white, [{ at:[-0.95, 0.8, 0.4], a:0.035, b:0.035 }, { at:[-0.95, 0.89, 0.4], a:0.04, b:0.04 }], "xz", 20); kit.cylinder(M.dark, 0.07, 0.07, 0.002, -0.95, 0.892, 0.4, 18);
    // Fenêtre à lames : la nuit bleue du dépôt
    for (let i = 0; i < 15; i++) kit.box(VM.beam, 1.5, 0.05, 0.012, -1.65, 1.2 + i * 0.09, 2.44, 0.7);
    kit.box(M.star, 1.45, 1.35, 0.02, -1.65, 1.83, 2.49);
    kit.box(VM.iron, 0.6, 1.9, 0.5, 2.5, 0.95, 2.2); for (let i = 0; i < 4; i++) kit.box(M.steel, 0.16, 0.03, 0.03, 2.5, 0.35 + i * 0.45, 1.94);
    finish(root, kit);
    // Au mur : l'équipe (la même photo qu'au dépôt), le calendrier, l'horloge
    sign(root, 0.35, 1.98, 2.47, 0, { width:1.5, height:0.95, emissive:true, glow:0.42, background:"#6b5236", lines:[], resolution:420, decorate:drawTeamWall });
    sign(root, 1.55, 2, 2.47, 0, { width:0.46, height:0.62, emissive:true, glow:0.45, background:"#d8d0ba", lines:[{ text:"MARS 2026", size:0.12, color:"#8d1717", weight:700, align:"center" }, { text:"11", size:0.5, color:"#17181b", weight:700, align:"center" }, { text:"mercredi", size:0.1, color:"#17181b", align:"center" }] });
    const report = sign(root, 0, 0.812, 0.4, 0, { width:0.32, height:0.44, emissive:true, glow:0.5, background:"#d9d2be", resolution:1400, padding:0.05, lines:[
        { text:"RAPPORT DE MAINTENANCE", size:0.05, color:"#17181b", weight:700, align:"center" }, { text:"Rame 8847 - Signalement n°3", size:0.042, color:"#17181b" }, { text:"Défaut de freinage, voiture 6.", size:0.042, color:"#17181b" },
        { text:"Signalé le 2 février.", size:0.038, color:"#33353c" }, { text:"Signalé le 27 février.", size:0.038, color:"#33353c" }, { text:"Signalé le 11 mars.", size:0.038, color:"#33353c" }, { text:"\u00a0", size:0.2 }, { text:"A. Bernard", size:0.055, color:"#1f3a7a", font:`"Segoe Print", cursive` }] });
    report.rotation.set(WEST, 0, 0.08);
    const mark = sign(root, 0.02, 0.8135, 0.36, 0, { width:0.3, height:0.1, emissive:true, glow:0.85, background:"transparent", resolution:1400, lines:[{ text:"REPORTÉ", size:0.56, weight:800, color:"#c01414", align:"center" }],
        decorate:(ctx, w, h) => { ctx.strokeStyle = "#c01414"; ctx.lineWidth = h * 0.06; ctx.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88); ctx.globalCompositeOperation = "destination-out"; for (let i = 0; i < 260; i++) { ctx.fillStyle = `rgba(0,0,0,${rand() * 0.7})`; ctx.fillRect(rand() * w, rand() * h, 3, 3); } } });
    mark.rotation.set(WEST, 0, 0.26);
    // Le tampon, tenu par une main dont on ne verra jamais le visage
    const stamp = node("stamp", root, 0.02, 0.82, 0.36), press = new Kit("memory.stamp", "memory", stamp);
    press.box(VM.oak, 0.3, 0.03, 0.1, 0, 0.015, 0, 0, 0.26);
    press.loft(VM.oak, [{ at:[0, 0.03, 0], a:0.02, b:0.02 }, { at:[0, 0.07, 0], a:0.013, b:0.013 }, { at:[0, 0.12, 0], a:0.026, b:0.026 }, { at:[0, 0.145, 0], a:0.015, b:0.015 }], "xz", 20);
    hand(press, v(0.02, 0.19, -0.1), v(0, -0.35, 1).normalize(), 1, 0.75, skinOf("mayor"));
    press.tube(M.white, [[0.02, 0.19, -0.1], [0.04, 0.23, -0.2]], 0.036, 14);
    press.tube(coatOf("mayor"), [[0.035, 0.22, -0.16], [0.08, 0.34, -0.42], [0.16, 0.6, -0.8]], k => 0.046 + k * 0.02, 14);
    finish(root, press);
    beam(root, v(-0.33, 1.36, 0.51), v(-0.08, 0.8, 0.4), 0.07, 0.34, "#ffdf9f", 0.26);
    halo(root, v(-0.33, 1.36, 0.51), 0.7, "#ffdf9f", 0.9);
    swarm(root, VertexData.CreateSphere({ diameter:0.004, segments:3 }), M.lamp, 90, () => ({ at:v(-0.55 + rand() * 0.9, 0.85 + rand() * 0.6, 0.1 + rand() * 0.7) }));
    const ring = halo(root, v(0.72, 0.89, 0.55), 0.22, "#ff2010", 1);
    return {
        root, camera:[v(1.05, 1.62, -0.95), v(0.62, 1.55, -0.5), v(0.22, 1.42, -0.12)], look:[v(-0.05, 1.12, 1), v(-0.02, 1.08, 0.9), v(0, 0.86, 0.45)],
        subject:k => k < 0.5 ? v(0, 1.2, 1) : v(0.02, 0.82, 0.38), fov:0.95, stop:1.8,
        key:{ at:v(-0.42, 1.62, 0.3), to:v(0, 0.86, 0.72), color:"#ffd08a", power:1.7, angle:2.3 }, fill:{ at:v(-0.3, 1.15, 0.1), color:"#ffca85", power:0.6 }, accent:{ at:v(-1.4, 2.2, 1.9), color:"#6f94e0", power:0.8 },
        sky:"#5a658a", ground:"#3a2e24", ambient:0.62, fog:"#0b0d14", density:0.02, exposure:1.25, contrast:1.4,
        update:(time, k, s) => {
            const on = !calm && k < 0.45 && Math.sin(time * 9) > 0 && Math.sin(time * 1.6) > -0.3; // Ça sonne, personne ne décroche
            ring.scaling.setAll(on ? 1 : 0.3); if( on ) s.accent.intensity *= 1.25;
            const fall = k < 0.52 ? 0 : Math.min(1, (k - 0.52) / 0.035), lift = Math.max(0, Math.min(1, (k - 0.66) / 0.14));
            stamp.position.y = 0.82 + 0.75 * (1 - fall * fall) + 0.5 * lift * lift; stamp.position.z = 0.36 - 0.25 * (1 - fall) - 0.3 * lift;
            stamp.setEnabled(k > 0.42 && lift < 1);
            mark.setEnabled(k > 0.555);
        },
    };
}

/* ===== PLACE 42 : ses mains, son billet, la nuit qui passe derrière la vitre ===== */
function place42():MemorySet {
    const root = place("place42"), rand = seededRandom(42), kit = new Kit("memory.seat42", "memory", root), z = ROWS[PLACE_42.row];
    carriage(kit);
    put(kit, "camille", COLUMNS[1], 0, ROWS[5] + 0.02, 0, { seat:SEAT_TOP + 0.06, head:[-0.5, 0.15, 0.1] });
    put(kit, "theo", COLUMNS[2], 0, ROWS[5] + 0.02, 0, { seat:SEAT_TOP + 0.06, head:[0.3, 0.1, 0] });
    // Les genoux et les bras du voyageur : même peau et même manche que les mains du joueur
    const X = COLUMNS[PLACE_42.column];
    for (const s of [-1, 1]) kit.tube(TROUSERS, [[X + s * 0.1, 0.6, z], [X + s * 0.12, 0.62, z + 0.42], [X + s * 0.12, 0.3, z + 0.52], [X + s * 0.12, 0.05, z + 0.5]], k => 0.088 - k * 0.026, 18);
    for (const s of [-1, 1]) {
        // Repère du billet incliné : up monte le long du papier, face regarde le voyageur. Doigts derrière, pouce devant
        const up = v(0, Math.cos(0.72), Math.sin(0.72)), face = v(0, Math.sin(0.72), -Math.cos(0.72));
        const wrist = v(X + s * 0.172, 1, z + 0.44).addInPlace(up.scale(-0.075)).addInPlace(face.scale(-0.022));
        kit.tube(coatOf("unknown"), [[X + s * 0.3, 1.02, z - 0.1], [X + s * 0.33, 0.84, z + 0.12], [wrist.x + s * 0.045, wrist.y - 0.03, wrist.z - 0.03], [wrist.x + s * 0.008, wrist.y - 0.005, wrist.z - 0.004]], k => 0.062 - k * 0.026, 16);
        hand(kit, wrist, v(-s * 0.86, 0, 0).addInPlace(up.scale(0.51)), -s, 0.02, skinOf("unknown"), face, 0.036);
    }
    finish(root, kit);
    carriagePlates(root, "TRAIN 8847");
    const ticket = sign(root, X, 1.0, z + 0.44, 0, { width:0.25, height:0.115, emissive:true, glow:0.55, background:"#d9cfb4", resolution:2200, padding:0.09, lines:[
        { text:"TRAIN 8847", size:0.2, color:"#17181b", weight:800 }, { text:"Vendredi 13 mars 2026 - 23:47", size:0.1, color:"#17181b", weight:600 }, { text:"Voiture 6 - Place 42", size:0.145, color:"#8d1717", weight:800 }],
        decorate:(ctx, w, h) => { ctx.fillStyle = "#17181b"; for (let i = 0; i < 34; i++) ctx.fillRect(w * 0.79 + i * w * 0.0052, h * 0.16, (0.5 + rand()) * w * 0.0024, h * 0.68); ctx.setLineDash([h * 0.05, h * 0.05]); ctx.strokeStyle = "#7d7460"; ctx.lineWidth = h * 0.014; ctx.beginPath(); ctx.moveTo(w * 0.75, 0); ctx.lineTo(w * 0.75, h); ctx.stroke(); } });
    ticket.rotation.x = 0.72;
    swarm(root, VertexData.CreateSphere({ diameter:1, segments:5 }), water, 520, () => { const d = 0.004 + rand() * rand() * 0.013; return { at:v(1.752, 1 + rand() * 1.02, z - 0.35 + rand() * 1.3), size:v(d * 0.5, d * (1 + rand() * 2), d) }; });
    // Dehors : la lune sur la montagne, les sapins du talus et les poteaux qui filent
    ridge(root, "z", 70, -12, 30, "#33456e"); ridge(root, "z", 42, -12, 17, "#1c2843"); halo(root, v(66, 27, 46), 30, "#b9cbf2", 0.45); halo(root, v(66, 27, 46), 6, "#f3f6ff", 1.2);
    const outside = node("seat42.outside", root), trees = new Kit("memory.seat42.trees", "memory", outside);
    for (let i = 0; i < 26; i++) { const x = 9 + rand() * 11, at = i * 3 - 38 + rand() * 2, h = 3 + rand() * 4, y = -2.4; for (let k = 0; k < 4; k++) trees.cylinder(M.dark, 0.04, h * 0.24 * (1 - k * 0.2), h * 0.38, x, y + h * (0.3 + k * 0.2), at, 9); }
    for (let i = 0; i < 6; i++) trees.cylinder(M.dark, 0.12, 0.16, 7, 4.6, 0.6, i * 13 - 36, 8);
    finish(outside, trees);
    const lights = Array.from({ length:9 }, (_, i) => halo(root, v(3.2 + rand() * 6, 1 + rand() * 1.4, 0), 0.7 + rand() * 1.5, i % 3 ? "#ffb765" : "#a8c8ff", 0.9)), phase = lights.map(() => rand() * 14);
    return {
        root, camera:[v(X - 0.02, 1.44, z - 0.06), v(X - 0.03, 1.42, z - 0.02), v(X - 0.1, 1.38, z)], look:[v(X, 0.98, z + 0.46), v(X + 0.03, 1.02, z + 0.5), v(X + 0.55, 1.2, z + 0.62)],
        subject:k => k < 0.62 ? v(X, 1, z + 0.44) : v(1.75, 1.25, z + 0.6), fov:1.12, stop:1.5,
        key:{ at:v(0.4, 2.42, z - 0.2), to:v(X, 0.9, z + 0.4), color:"#ffe6c2", power:1.5, angle:1.4 }, fill:{ at:v(2.3, 1.4, z + 0.7), color:"#ffc07a", power:0.6 }, accent:{ at:v(-1, 1.9, 2.4), color:"#8fb0ff", power:0.5 },
        sky:"#5f6b86", ground:"#2c2622", ambient:0.4, fog:"#0a0d16", density:0.03, exposure:1.25, contrast:1.35,
        update:(time, k, s) => {
            const speed = calm ? 0 : 2 + k * 9;
            let glow = 0;
            outside.position.z = 6 - ((time * speed * 0.8) % 13);
            lights.forEach((lamp, i) => { const at = 8 - ((phase[i] + time * speed) % 14); lamp.position.z = at; lamp.scaling.x = 1 + speed * 0.05; glow = Math.max(glow, 1 - Math.abs(at - z - 0.5) / 1.8); });
            s.fill.intensity = 0.3 + 0.9 * glow;
            if( !calm && k > 0.9 ) { s.key.intensity = 0.05; s.set.ambient = 0.1; } else s.set.ambient = 0.4; // Noir : 23:47
        },
    };
}

/* ===== L'ÉQUIPE : une main levée. Les autres se détournent. ===== */
function equipe():MemorySet {
    const root = place("equipe"), rand = seededRandom(8), kit = new Kit("memory.team", "memory", root);
    // L'atelier : dalles, tôle, poutres, grande porte ouverte sur le petit jour
    kit.box(VM.asphalt, 20, 0.1, 16, 0, -0.05, 0);
    kit.box(VM.rubble, 7.3, 6, 0.3, -5.05, 3, 6); kit.box(VM.rubble, 3, 6, 0.3, 7.2, 3, 6); kit.box(VM.rubble, 7.1, 1.4, 0.3, 2.15, 5.3, 6); // La grande porte est ouverte
    for (const s of [-1, 1]) { kit.box(VM.corrugated, 0.1, 6, 16, s * 8.5, 3, 0); kit.box(M.dark, 0.25, 4.6, 0.3, 2.15 + s * 3.45, 2.3, 5.9); }
    backdrop(root, ["#16213a", "#33425f", "#8a6f5c"], 17, 60, 22, 7); // Le petit jour
    for (let z = -5; z < 6; z += 2.6) { kit.box(M.dark, 17, 0.34, 0.2, 0, 5.7, z); for (const s of [-1, 1]) kit.box(M.dark, 0.18, 0.18, 0.18, s * 8.3, 5.4, z); }
    // Fosse, rails, et le nez de la rame qui les regarde
    for (const x of [2.68, 4.12]) kit.tube(M.steel, [[x, 0.05, -6], [x, 0.05, 16]], 0.045, 8);
    const parked = node("team.car", root, 3.4, 0.05, 11.2), car = new Kit("memory.team.car", "memory", parked);
    parked.rotation.y = Math.PI;
    drawCar(car, { doors:true, cab:true }); drawCab(car, { pane:RAME.pane });
    drawPlates(parked, "memory", { interior:false, cab:true, glow:0.35 });
    finish(parked, car);
    // Établi, étau, outils au mur
    kit.box(VM.oak, 3.2, 0.09, 0.8, -6.4, 0.92, 3.4); for (const [x, z] of [[-7.8, 3.1], [-5, 3.1], [-7.8, 3.7], [-5, 3.7]]) kit.box(VM.beam, 0.1, 0.9, 0.1, x, 0.45, z);
    kit.box(M.steel, 0.2, 0.18, 0.3, -5.4, 1.05, 3.2); for (let i = 0; i < 9; i++) kit.tube(M.steel, [[-7.7 + i * 0.32, 1.75, 5.8], [-7.7 + i * 0.32, 1.4 - rand() * 0.2, 5.78]], 0.02, 6);
    for (const [x, z] of [[-3.9, 4.9], [-3.4, 5.2], [6.9, 3]]) kit.loft(VM.rust, [{ at:[x, 0, z], a:0.29, b:0.29 }, { at:[x, 0.3, z], a:0.29, b:0.29 }, { at:[x, 0.32, z], a:0.305, b:0.305 }, { at:[x, 0.34, z], a:0.29, b:0.29 }, { at:[x, 0.86, z], a:0.29, b:0.29 }], "xz", 26);
    // Celle qui a prévenu : au centre, la main levée
    put(kit, "bernard", -0.1, 0, 0.3, Math.PI - 0.1, { head:[0, -0.05, 0.02], curl:[0.35, 0.05], arms:[undefined, [[0.27, 0.72, 0.04], [0.21, 1.02, 0.1]]] });
    finish(root, kit);
    sign(root, 0, 5.28, 5.83, 0, { width:5.6, height:0.75, emissive:true, glow:0.5, background:"#2a2013", border:"#c98a24", lines:[{ text:"MAINTENIR LE SERVICE VENDREDI", size:0.46, weight:800, color:"#f0b23c", align:"center" }] });
    // Les sept autres : chacun sur son pivot, pour se détourner l'un après l'autre
    const crossed:Pose = { arms:[[[-0.29, 0.2, 0.08], [0.08, 0.28, 0.2]], [[0.29, 0.22, 0.08], [-0.06, 0.24, 0.23]]], head:[0.1, 0.05, 0] };
    const pocket:Pose = { arms:[[[-0.3, 0.16, -0.05], [-0.2, -0.04, 0.09]], [[0.3, 0.16, -0.05], [0.2, -0.04, 0.09]]], head:[-0.15, 0.1, 0.04] };
    const crew:[FaceId, number, number, number, Pose, boolean][] = [
        ["garnier", -2.5, 1.5, Math.PI + 0.5, crossed, true], ["okafor", -1.3, 1.9, Math.PI + 0.25, pocket, false], ["lefevre", -3.3, 0.2, Math.PI + 0.9, pocket, false],
        ["haddad", 1.15, 1.8, Math.PI - 0.25, crossed, true], ["moreau", 2.05, 1.1, Math.PI - 0.55, pocket, false], ["petit", 2.5, -0.35, Math.PI - 1, crossed, false], ["roux", 0.25, 2.7, Math.PI, pocket, true],
    ];
    const pivots = crew.map(([id, x, z, yaw, pose, cap]) => { const pivot = node(`crew.${id}`, root, x, 0, z), own = new Kit(`memory.crew.${id}`, "memory", pivot); put(own, id, 0, 0, 0, 0, pose, { cap }); finish(pivot, own); pivot.rotation.y = yaw; return { pivot, yaw, turn:x < 0 ? -1 : 1 }; });
    beam(root, v(-0.1, 5.5, 0.25), v(-0.1, 0, 0.3), 0.24, 1.6, "#ffdca0", 0.34);
    kitLamp(root, -0.1, 5.5, 0.25);
    swarm(root, VertexData.CreateSphere({ diameter:0.009, segments:3 }), M.star, 260, () => ({ at:v((rand() - 0.5) * 9, 0.3 + rand() * 4.6, -4 + rand() * 9) }));
    return {
        root, camera:[v(-2.3, 1.95, -4.9), v(-1.1, 1.8, -3.7), v(-0.35, 1.7, -2.35)], look:[v(0, 1.5, 1), v(-0.05, 1.62, 0.6), v(-0.12, 1.72, 0.3)],
        subject:v(-0.1, 1.6, 0.35), fov:1.0, stop:1.7,
        key:{ at:v(-0.5, 5.4, -0.9), to:v(-0.1, 0.8, 0.5), color:"#ffdfae", power:2.1, angle:1.25 }, fill:{ at:v(-2.4, 2.2, -2.6), color:"#ffc98c", power:0.55 }, accent:{ at:v(0.4, 3.4, 5), color:"#9db9f0", power:1.5 },
        sky:"#5a6680", ground:"#2a2620", ambient:0.46, fog:"#3a4760", density:0.03, exposure:1.25, contrast:1.4,
        update:(_time, k) => {
            pivots.forEach(({ pivot, yaw, turn }, i) => { const t = Math.min(1, Math.max(0, k * 2.3 - 0.45 - i * 0.14)); pivot.rotation.y = yaw + turn * 1.9 * t * t * (3 - 2 * t); });
        },
    };
}
function kitLamp(root:TransformNode, x:number, y:number, z:number):void { // Suspension d'atelier
    const kit = new Kit("memory.lamp", "memory", root);
    kit.loft(VM.iron, [{ at:[x, y + 0.22, z], a:0.05, b:0.05 }, { at:[x, y + 0.14, z], a:0.12, b:0.12 }, { at:[x, y, z], a:0.34, b:0.34 }], "xz", 30);
    kit.loft(M.lamp, [{ at:[x, y - 0.02, z], a:0.2, b:0.2 }, { at:[x, y + 0.03, z], a:0.24, b:0.24 }], "xz", 24);
    kit.tube(M.dark, [[x, y + 0.2, z], [x, y + 1.2, z]], 0.012, 6);
    kit.bake(false);
    halo(root, v(x, y, z), 2, "#ffdca0", 0.9);
}

/* Construites au premier passage, derrière le fondu noir, puis gardées */
const BUILD:Record<SetId, () => MemorySet> = { accident, freins, enfant, avertissement, place42, equipe };
const built = new Map<SetId, MemorySet>();
export function getSet(id:SetId):MemorySet {
    let set = built.get(id);
    if( !set ) { set = BUILD[id](); set.root.setEnabled(false); built.set(id, set); applyRelief(); } // Les matières de la scène reçoivent leur relief (relief.ts)
    return set;
}
