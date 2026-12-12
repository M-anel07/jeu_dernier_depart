// src/wagon/memory_sets.ts
import { Color3, Mesh, MeshBuilder, PointLight, StandardMaterial, TransformNode, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { createMaterial, seededRandom } from "./materials.ts";
import { createSign, type SignOptions } from "./signage.ts";
import { createShadowFigure } from "./shadow_figure.ts";
import { createMemorialSet } from "./memorial.ts";
import { addToZones, restrictLightToZones } from "./zones.ts";

/*
    LES DÉCORS DES SOUVENIRS, en vraie 3D.

    Ils sont construits très loin SOUS la gare (y = −300), désactivés tant qu'on n'en a pas besoin ;
    flashback.ts les filme avec sa propre caméra. Tous sont rangés dans la zone « memory », éclairée
    par deux lumières seulement (une principale, une d'accent) dont chaque décor change la couleur :
    jamais plus de 8 lumières par matériau.
*/

export const ORIGIN = new Vector3(0, -300, 0);

export type SetId = "accident" | "freins" | "enfant" | "avertissement" | "place42" | "equipe" | "wreck" | "memorial";

export interface MemorySet {
    root   : TransformNode;
    camera : [from:Vector3, to:Vector3];   // Trajet de la caméra (repère du décor)
    look   : [from:Vector3, to:Vector3];   // Point regardé
    colors : [key:Color3, accent:Color3];
    keyAt  : Vector3;
    accentAt : Vector3;
    update : (time:number, k:number, key:PointLight, accent:PointLight) => void; // k : avancement 0 → 1
}

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const v = (x:number, y:number, z:number) => new Vector3(x, y, z);
const rand = seededRandom(881);

/* MATÉRIAUX (peu nombreux, réutilisés d'un décor à l'autre) */
const mat = (name:string, r:number, g:number, b:number, emissive = 0) =>
    createMaterial(`memory.${name}`, { color:new Color3(r, g, b), emissive:new Color3(r * emissive, g * emissive, b * emissive) });
const M = {
    floor : mat("floor", 0.14, 0.13, 0.13),
    wall  : mat("wall", 0.34, 0.35, 0.37),
    seat  : mat("seat", 0.1, 0.16, 0.34),
    body  : mat("body", 0.18, 0.23, 0.36),
    steel : mat("steel", 0.5, 0.52, 0.55),
    night : mat("night", 0.01, 0.015, 0.03),
    streak: mat("streak", 1, 0.85, 0.5, 1),
    red   : mat("red", 0.7, 0.05, 0.04, 0.4),
    white : mat("white", 0.85, 0.85, 0.8, 0.15),
    skin  : mat("skin", 0.66, 0.48, 0.38, 0.12),
    hair  : mat("hair", 0.08, 0.05, 0.03),
    coatA : mat("coatA", 0.32, 0.08, 0.09, 0.1),
    coatB : mat("coatB", 0.1, 0.22, 0.2, 0.1),
    coatC : mat("coatC", 0.16, 0.16, 0.2, 0.1),
    child : mat("child", 0.85, 0.55, 0.1, 0.25),
    vest  : mat("vest", 0.9, 0.55, 0.05, 0.3),
    wood  : mat("wood", 0.3, 0.19, 0.1),
    black : mat("black", 0.03, 0.03, 0.035),
};

/* OUTILS : tout est parenté à la racine du décor et rangé dans la zone « memory » */
let count = 0;
function own<T extends Mesh>(mesh:T, parent:TransformNode, material:StandardMaterial):T {
    mesh.parent     = parent;
    mesh.material   = material;
    mesh.isPickable = false;
    addToZones(mesh, ["memory"]);
    return mesh;
}
function box(parent:TransformNode, material:StandardMaterial, w:number, h:number, d:number, x:number, y:number, z:number):Mesh {
    const mesh = own(MeshBuilder.CreateBox(`memory.box.${count++}`, { width:w, height:h, depth:d }, scene), parent, material);
    mesh.position.set(x, y, z);
    return mesh;
}
function ball(parent:TransformNode, material:StandardMaterial, diameter:number, x:number, y:number, z:number):Mesh {
    const mesh = own(MeshBuilder.CreateSphere(`memory.ball.${count++}`, { diameter, segments:10 }, scene), parent, material);
    mesh.position.set(x, y, z);
    return mesh;
}
function limb(parent:TransformNode, material:StandardMaterial, radius:number, length:number, x:number, y:number, z:number):Mesh {
    const mesh = own(MeshBuilder.CreateCapsule(`memory.limb.${count++}`, { radius, height:length, tessellation:8 }, scene), parent, material);
    mesh.position.set(x, y, z);
    return mesh;
}
function sign(parent:TransformNode, x:number, y:number, z:number, yaw:number, options:SignOptions):Mesh {
    const mesh = createSign(`memory.sign.${count++}`, options);
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.isPickable = false;
    mesh.material!.fogEnabled = false;
    return mesh;
}
function group(name:string, parent:TransformNode | null, x = 0, y = 0, z = 0):TransformNode {
    const node = new TransformNode(`memory.${name}.${count++}`, scene);
    node.parent = parent;
    node.position.set(x, y, z);
    return node;
}

/* UN PERSONNAGE : torse, tête, cheveux, bras et jambes. Devant = +Z local. */
interface Person { root:TransformNode; head:TransformNode; arm:TransformNode }
function person(parent:TransformNode, coat:StandardMaterial, x:number, y:number, z:number, yaw = 0, scale = 1, seated = false):Person {
    const root = group("person", parent, x, y, z);
    root.rotation.y = yaw;
    root.scaling.setAll(scale);
    const hip = seated ? 0.55 : 0.9;
    for (const s of [-0.11, 0.11]) {
        if( seated ) { // Cuisses à l'horizontale, mollets verticaux
            limb(root, M.black, 0.08, 0.5, s, hip, 0.2).rotation.x = Math.PI / 2;
            limb(root, M.black, 0.07, 0.55, s, 0.28, 0.42);
        } else limb(root, M.black, 0.085, 0.95, s, 0.47, 0);
    }
    limb(root, coat, 0.2, 0.75, 0, hip + 0.35, 0);
    const head = group("head", root, 0, hip + 0.86, 0);
    ball(head, M.skin, 0.27, 0, 0, 0);
    ball(head, M.hair, 0.29, 0, 0.045, -0.04);
    for (const s of [-0.055, 0.055]) ball(head, M.black, 0.035, s, 0.01, 0.128);
    limb(root, coat, 0.06, 0.66, -0.26, hip + 0.32, 0.03).rotation.z = -0.12;
    const arm = group("arm", root, 0.24, hip + 0.58, 0); // Bras droit articulé à l'épaule
    limb(arm, coat, 0.06, 0.66, 0.03, -0.27, 0.03);
    ball(arm, M.skin, 0.11, 0.04, -0.62, 0.04);
    return { root, head, arm };
}

/* INTÉRIEUR DE VOITURE (freins, enfant, place 42, épave) : couloir le long de Z */
interface Interior { root:TransformNode; streaks:Mesh[]; seats:TransformNode[] }
function interior(name:string):Interior {
    const root = group(name, null);
    root.position.copyFrom(ORIGIN);
    box(root, M.floor, 3.6, 0.1, 13, 0, -0.05, 0);
    box(root, M.wall, 3.6, 0.1, 13, 0, 2.65, 0);
    const streaks:Mesh[] = [], seats:TransformNode[] = [];
    for (const s of [-1, 1]) {
        box(root, M.wall, 0.08, 0.95, 13, s * 1.8, 0.48, 0);
        box(root, M.wall, 0.08, 0.5, 13, s * 1.8, 2.4, 0);
        box(root, M.night, 0.04, 1.3, 13, s * 2.1, 1.55, 0); // La nuit derrière les vitres
        for (let z = -6.4; z <= 6.4; z += 1.6) box(root, M.wall, 0.1, 1.2, 0.14, s * 1.8, 1.55, z);
        for (let k = 0; k < 9; k++) { // Lueurs qui filent dehors
            const streak = box(root, M.streak, 0.02, 0.035, 0.5, s * 2.06, 1.15 + rand() * 0.85, -6 + rand() * 12);
            streaks.push(streak);
        }
        for (let z = -5; z <= 4.6; z += 1.4) {
            const seat = group("seat", root, s * 1.15, 0, z);
            box(seat, M.seat, 0.9, 0.16, 0.55, 0, 0.46, 0);
            box(seat, M.seat, 0.9, 0.85, 0.14, 0, 0.95, -0.3);
            box(seat, M.steel, 0.1, 0.46, 0.4, 0, 0.2, 0);
            seats.push(seat);
        }
    }
    for (let z = -5.5; z <= 5.5; z += 2.2) box(root, M.white, 0.5, 0.04, 0.9, 0, 2.58, z);
    box(root, M.wall, 3.6, 2.7, 0.1, 0, 1.3, 6.5);
    sign(root, 0, 2.2, 6.44, 0, {
        width:1.5, height:0.34, emissive:true, glow:1, background:"#05070b",
        lines:[{ text:"VOITURE 6 - 23:47", size:0.55, weight:700, color:"#ff5a3c", align:"center", font:`"Consolas", monospace` }],
    });
    return { root, streaks, seats };
}
function rush(streaks:Mesh[], time:number, speed:number):void {
    streaks.forEach((streak, i) => {
        streak.scaling.z  = calm ? 1 : 1 + speed * 0.12;
        streak.position.z = ((i * 1.7 - (calm ? 0 : time * speed)) % 12 + 12) % 12 - 6;
    });
}

/* ===== 8 NOVEMBRE 2024 : la rame contre le butoir, les gyrophares, ceux qui attendent ===== */
function accident():MemorySet {
    const root = group("accident", null);
    root.position.copyFrom(ORIGIN);
    box(root, M.floor, 30, 0.1, 30, 0, -0.05, 0);
    for (const x of [-0.72, 0.72]) box(root, M.steel, 0.08, 0.12, 24, x, 0.06, -2);
    for (let z = -13; z < 9; z += 0.8) box(root, M.wood, 2.2, 0.06, 0.25, 0, 0.03, z);
    // La voiture déraillée, de travers, le nez dans le butoir
    const car = group("car", root, 0.5, 0.15, 1);
    car.rotation.set(0.03, -0.22, 0.14);
    box(car, M.body, 3.2, 2.5, 9, 0, 1.75, 0);
    box(car, M.steel, 2.9, 0.25, 8.8, 0, 3.1, 0);
    for (let z = -3.4; z <= 3.4; z += 1.7) box(car, rand() < 0.4 ? M.streak : M.night, 0.06, 0.85, 1.2, -1.62, 2.1, z);
    box(car, M.night, 2.4, 1, 0.08, 0, 2.2, -4.52);
    sign(car, -1.67, 1.1, 0, Math.PI / 2, { width:1.8, height:0.5, emissive:true, glow:0.8, background:"#0F172A",
        lines:[{ text:"8847", size:0.75, weight:700, align:"center" }] });
    box(root, M.red, 2.4, 0.35, 0.3, 0.4, 0.9, 6.3).rotation.z = 0.25;
    for (const x of [-0.9, 1.4]) box(root, M.steel, 0.2, 1.1, 0.2, x, 0.5, 6.4).rotation.x = 0.4;
    for (let i = 0; i < 60; i++) { // Débris et éclats de vitres
        const shard = box(root, i % 3 ? M.white : M.steel, 0.05 + rand() * 0.2, 0.02, 0.05 + rand() * 0.25,
            -4 + rand() * 4, 0.03, -3 + rand() * 8);
        shard.rotation.y = rand() * 6;
    }
    [[-4.6, -1], [-5.3, 0.6], [-4.9, 2.4], [-6, 3.5], [-5.6, -2.6]].forEach(([x, z], i) =>
        person(root, [M.coatA, M.coatB, M.coatC][i % 3], x, 0, z, Math.PI / 2 - 0.2 + rand() * 0.4));
    return {
        root,
        camera:[v(-11, 3.6, -10), v(-7.4, 2.2, -4.4)], look:[v(0, 1.6, 0), v(0, 1.5, 2.5)],
        colors:[new Color3(0.2, 0.4, 1), new Color3(1, 0.12, 0.08)], keyAt:v(-4, 4.5, -2), accentAt:v(-3, 4, 4),
        update:(time, _k, key, accent) => { // Gyrophares alternés
            const beat = calm ? 0.5 : (Math.sin(time * 8) > 0 ? 1 : 0.1);
            key.intensity    = 0.4 + 2.2 * beat;
            accent.intensity = 0.4 + 2.2 * (1.1 - beat);
        },
    };
}

/* ===== LE FREINAGE : la femme debout prévient, les freins de la voiture 6 ne répondent pas ===== */
function freins():MemorySet {
    const { root, streaks, seats } = interior("freins");
    seats.forEach((seat, i) => { if( i % 3 !== 1 ) person(seat, [M.coatA, M.coatB, M.coatC][i % 3], 0, 0, -0.05, 0, 1, true); });
    const woman = person(root, M.coatA, -0.1, 0, 2.4, Math.PI);
    person(root, M.child, 0.45, 0, 2.6, Math.PI, 0.62);
    const sparks = Array.from({ length:30 }, (_, i) => box(root, M.streak, 0.03, 0.03, 0.03, (i % 2 ? 2 : -2), 0.9, 0));
    return {
        root,
        camera:[v(0.1, 1.75, -4.6), v(0.05, 1.6, -0.6)], look:[v(0, 1.4, 3), v(-0.1, 1.55, 2.4)],
        colors:[new Color3(1, 0.85, 0.65), new Color3(1, 0.05, 0.02)], keyAt:v(0, 2.3, -1), accentAt:v(0, 2.4, 4),
        update:(time, k, key, accent) => {
            rush(streaks, time, 9);
            woman.arm.rotation.x = -1.7 - (calm ? 0 : Math.sin(time * 6) * 0.25); // Elle alerte, le bras tendu
            key.intensity    = 0.9;
            accent.intensity = calm ? 1.2 : 0.3 + 2 * Math.abs(Math.sin(time * 5));
            const jolt = calm ? 0 : k * k * 0.05;
            root.position.set(ORIGIN.x + Math.sin(time * 41) * jolt, ORIGIN.y + Math.sin(time * 53) * jolt, ORIGIN.z);
            sparks.forEach((spark, i) => { // Gerbes au ras des roues, à mesure que la rame freine
                const phase = (time * 3 + i * 0.13) % 1;
                spark.position.set((i % 2 ? 1.95 : -1.95), 1 + Math.sin(phase * Math.PI) * 0.7, 5 - phase * 9 - (i % 5));
                spark.setEnabled(!calm && k > 0.35);
            });
        },
    };
}

/* ===== L'ENFANT : près de la vitre, son petit train à la main, il dit que ça va trop vite ===== */
function enfant():MemorySet {
    const { root, streaks, seats } = interior("enfant");
    const child  = person(seats[10], M.child, -0.18, 0.12, 0, -0.3, 0.68, true);
    const mother = person(seats[10], M.coatA, 0.28, 0, -0.02, -0.5, 1, true);
    const toy = group("toy", seats[10], -0.2, 0.82, 0.3);
    box(toy, M.red, 0.26, 0.09, 0.09, 0, 0, 0);
    box(toy, M.red, 0.09, 0.1, 0.09, 0.08, 0.08, 0);
    for (const x of [-0.08, 0.08]) for (const z of [-0.05, 0.05]) ball(toy, M.black, 0.05, x, -0.05, z);
    const clock = seats[10].position;
    return {
        root,
        camera:[v(-0.35, 1.55, clock.z + 2.6), v(0.25, 1.3, clock.z + 1.5)], look:[v(1.1, 1.05, clock.z), v(1.05, 1.15, clock.z)],
        colors:[new Color3(1, 0.82, 0.55), new Color3(0.5, 0.65, 1)], keyAt:v(-0.4, 2.3, clock.z + 1), accentAt:v(1.7, 1.8, clock.z - 0.5),
        update:(time, k, key, accent) => {
            rush(streaks, time, 6 + k * 12);
            child.head.rotation.y  = -0.5 + Math.sin(time * 0.9) * 0.5; // De la vitre vers sa mère
            mother.head.rotation.y = -0.4;
            key.intensity    = calm ? 1.2 : 1.2 - k * 0.3 * Math.abs(Math.sin(time * 9));
            accent.intensity = 0.8;
        },
    };
}

/* ===== LES APPELS SANS RÉPONSE : le bureau, le téléphone, le tampon « REPORTÉ » ===== */
function avertissement():MemorySet {
    const root = group("warning", null);
    root.position.copyFrom(ORIGIN);
    box(root, M.floor, 8, 0.1, 8, 0, -0.05, 0);
    box(root, M.wall, 8, 3.4, 0.2, 0, 1.7, 2.2);
    box(root, M.wood, 2.6, 0.1, 1.2, 0, 0.92, 0.5);
    for (const x of [-1.15, 1.15]) box(root, M.steel, 0.1, 0.9, 1, x, 0.45, 0.5);
    const agent = person(root, M.coatB, -1.05, 0, 1.25, Math.PI);
    agent.arm.rotation.set(-2.5, 0, -0.35); // Le combiné à l'oreille
    box(root, M.black, 0.3, 0.1, 0.22, 0.75, 1.02, 0.55);
    const light = ball(root, M.red, 0.09, 0.85, 1.11, 0.45);
    box(root, M.white, 0.55, 0.012, 0.75, 0.05, 0.98, 0.3).rotation.y = 0.1;
    const stamp = group("stamp", root, 0.05, 1.7, 0.3);
    box(stamp, M.red, 0.4, 0.09, 0.16, 0, 0, 0);
    box(stamp, M.wood, 0.1, 0.24, 0.1, 0, 0.16, 0);
    const mark = sign(root, 0.05, 0.99, 0.3, 0, { width:0.52, height:0.16, emissive:true, glow:0.9, background:"transparent",
        lines:[{ text:"REPORTÉ", size:0.75, weight:700, color:"#d01818", align:"center" }] });
    mark.rotation.x = Math.PI / 2;
    sign(root, 0.9, 2.2, 2.08, 0, { width:1.1, height:1.1, emissive:true, glow:0.6, background:"#e6e1d0",
        lines:[{ text:"MARS 2026", size:0.14, color:"#111827", weight:700, align:"center" },
               { text:"13", size:0.55, color:"#b91c1c", weight:700, align:"center" },
               { text:"vendredi", size:0.13, color:"#111827", align:"center" }] });
    sign(root, -1.5, 2.75, 2.08, 0, { width:2, height:0.8, emissive:true, glow:0.6, background:"#0F172A",
        lines:[{ text:"SIGNALEMENT N°3", size:0.25, weight:700, align:"center" },
               { text:"Freins - voiture 6", size:0.2, color:"#D97706", align:"center" }] });
    return {
        root,
        camera:[v(1.9, 2.2, -2.4), v(0.35, 1.75, -0.9)], look:[v(-0.2, 1.3, 0.8), v(0.05, 1, 0.3)],
        colors:[new Color3(1, 0.9, 0.6), new Color3(1, 0.1, 0.06)], keyAt:v(0.3, 2.3, -0.2), accentAt:v(1, 1.5, 0.2),
        update:(time, k, key, accent) => {
            const ring = !calm && k < 0.45 && Math.sin(time * 14) > 0;
            light.scaling.setAll(ring ? 1.6 : 1);
            accent.intensity = ring ? 1.6 : 0.3;
            key.intensity    = 1.1;
            // Le tampon tombe d'un coup à la moitié du souvenir, puis remonte
            const drop = k < 0.5 ? 0 : k < 0.56 ? (k - 0.5) / 0.06 : Math.max(0, 1 - (k - 0.62) / 0.1);
            stamp.position.y = 1.7 - 0.68 * Math.min(1, drop);
            mark.setEnabled(k > 0.56);
        },
    };
}

/* ===== PLACE 42 : assis, le billet en main, l'heure qui passe à 23:47 ===== */
function place42():MemorySet {
    const { root, streaks, seats } = interior("seat");
    seats.forEach((seat, i) => { if( i % 4 === 1 ) person(seat, [M.coatA, M.coatB, M.coatC][i % 3], 0, 0, -0.05, 0, 1, true); });
    const own42 = seats[10].position.z;
    sign(root, 1.15, 1.25, own42 + 1.0, 0, { width:0.5, height:0.24, emissive:true, glow:0.8, background:"#0F172A",
        lines:[{ text:"Place 42", size:0.55, weight:700, align:"center" }] });
    const ticket = box(root, M.white, 0.28, 0.008, 0.14, 1.0, 0.86, own42 + 0.5);
    ticket.rotation.set(-0.5, 0.2, 0);
    for (const x of [0.86, 1.16]) ball(root, M.skin, 0.12, x, 0.82, own42 + 0.46);
    return {
        root,
        camera:[v(1.0, 1.75, own42 - 0.12), v(0.9, 1.68, own42)], look:[v(1.02, 0.9, own42 + 0.65), v(1.5, 1.2, own42 + 1.1)],
        colors:[new Color3(1, 0.86, 0.66), new Color3(0.4, 0.55, 1)], keyAt:v(0.4, 2.2, own42), accentAt:v(1.9, 1.7, own42 + 1.5),
        update:(time, k, key, accent) => {
            rush(streaks, time, 7);
            key.intensity    = !calm && k > 0.82 ? 0.15 : 1.1; // La lumière lâche à la toute fin
            accent.intensity = 0.7;
        },
    };
}

/* ===== L'ÉQUIPE : un seul lève la main, les autres se détournent ===== */
function equipe():MemorySet {
    const root = group("team", null);
    root.position.copyFrom(ORIGIN);
    box(root, M.floor, 14, 0.1, 10, 0, -0.05, 0);
    box(root, M.wall, 14, 4, 0.2, 0, 2, 2.4);
    sign(root, 0, 2.9, 2.28, 0, { width:5.4, height:0.8, emissive:true, glow:0.8, background:"#1c1408",
        lines:[{ text:"MAINTENIR LE SERVICE VENDREDI", size:0.4, weight:700, color:"#f6b12d", align:"center" }] });
    const team = [-2.4, -1.2, 1.2, 2.4].map(x => person(root, M.vest, x, 0, 0.8, Math.PI));
    const warner = person(root, M.vest, 0, 0, 0.2, Math.PI);
    return {
        root,
        camera:[v(-2.2, 1.8, -5), v(0.3, 1.7, -2.6)], look:[v(0, 1.4, 0.5), v(0, 1.6, 0.2)],
        colors:[new Color3(1, 0.86, 0.6), new Color3(0.9, 0.1, 0.1)], keyAt:v(0, 3, -1.2), accentAt:v(3, 2.5, 1),
        update:(_time, k, key, accent) => {
            warner.arm.rotation.x = -2.6 * Math.min(1, k * 2.5);
            // Les autres tournent le dos, l'un après l'autre
            team.forEach((agent, i) => { agent.root.rotation.y = Math.PI * (1 - Math.min(1, Math.max(0, k * 2.4 - 0.5 - i * 0.25))); });
            key.intensity = 1.1; accent.intensity = 0.3 + k;
        },
    };
}

/* ===== LA VÉRITÉ (finale) : la voiture 6 après le choc. Au fond, celui de la place 42 ===== */
const figure = createShadowFigure("memory.figure");
function wreck():MemorySet {
    const { root, seats } = interior("wreck");
    seats.forEach((seat, i) => { // Sièges arrachés
        seat.rotation.set((rand() - 0.5) * 0.5, (rand() - 0.5) * 0.9, (rand() - 0.5) * 0.45);
        seat.position.x += (rand() - 0.5) * 0.35 + (i % 3 === 0 ? Math.sign(seat.position.x) * 0.2 : 0);
    });
    for (let i = 0; i < 80; i++) {
        const shard = box(root, i % 4 === 0 ? M.red : i % 2 ? M.white : M.steel, 0.04 + rand() * 0.2, 0.015, 0.04 + rand() * 0.2,
            (rand() - 0.5) * 3.2, 0.02, (rand() - 0.5) * 11);
        shard.rotation.set(0, rand() * 6, 0);
    }
    const panel = box(root, M.wall, 1.4, 0.05, 1.1, -0.9, 1.5, 0.4); // Un panneau de plafond pendant
    panel.rotation.z = 1;
    figure.root.parent = root;
    figure.root.position.set(0, 0, 3.2);
    figure.root.rotation.y = Math.PI; // Face à la caméra
    return {
        root,
        camera:[v(0.05, 1.65, -3.6), v(0, 1.68, 1.75)], look:[v(0, 1.5, 3.2), v(0, 1.66, 3.2)],
        colors:[new Color3(0.75, 0.8, 1), new Color3(1, 0.1, 0.06)], keyAt:v(0, 2.3, 1), accentAt:v(-0.8, 2, 4),
        update:(time, k, key, accent) => {
            figure.setEnabled(true);
            figure.setFade(1);
            figure.update(time, 0);
            figure.setReveal((k - 0.3) / 0.22); // L'ombre noire devient le voyageur
            key.intensity    = calm ? 1.2 : 1.2 - 0.5 * Math.max(0, Math.sin(time * 11)) * (k < 0.3 ? 1 : 0);
            accent.intensity = 0.9;
        },
    };
}

/* ===== LE MÉMORIAL (finale) : une photo sans visage, des bougies, des fleurs ===== */
function memorial():MemorySet {
    const root = group("memorial", null);
    root.position.copyFrom(ORIGIN);
    box(root, M.floor, 10, 0.1, 8, 0, -0.05, 0);
    box(root, M.night, 10, 5, 0.2, 0, 2.5, 1.6);
    sign(root, 0, 1.75, 1.44, 0, { width:1.5, height:1.9, emissive:true, glow:0.8, background:"#e6e1d0",
        lines:[{ text:" ", size:0.55 },
               { text:"Voiture 6", size:0.075, color:"#111827", weight:700, align:"center" },
               { text:"Place 42", size:0.075, color:"#111827", weight:700, align:"center" },
               { text:"13 mars 2026", size:0.065, color:"#111827", align:"center" },
               { text:"23:47", size:0.065, color:"#111827", align:"center" }],
        decorate:(ctx, w, h) => {
            ctx.fillStyle = "#2a3140";
            ctx.beginPath(); ctx.ellipse(w / 2, h * 0.28, w * 0.15, h * 0.14, 0, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.ellipse(w / 2, h * 0.64, w * 0.32, h * 0.2, 0, Math.PI, 0); ctx.fill();
        } });
    box(root, M.wood, 2.6, 0.5, 0.9, 0, 0.25, 0.9);
    const set = createMemorialSet("memory.candles", "memory", root); // Positions locales au décor
    for (let i = 0; i < 22; i++) {
        const x = -1.7 + rand() * 3.4, z = -0.3 + rand() * 0.9;
        set.candle(v(x, z > 0.45 && Math.abs(x) < 1.2 ? 0.5 : 0, z), true, 0.8 + rand() * 0.6);
    }
    for (let i = 0; i < 9; i++) set.bouquet(v(-1.8 + i * 0.45, 0, -0.5 - rand() * 0.3), rand() * 6);
    for (let i = 0; i < 6; i++) person(root, [M.coatC, M.coatB][i % 2], -3.4 + i * 1.36 + (i > 2 ? 0.6 : -0.6), 0, -1.2, 0.1 - i * 0.04);
    return {
        root,
        camera:[v(0, 1.5, -2.4), v(0, 2.6, -6.5)], look:[v(0, 1.6, 1.4), v(0, 1.1, 1)],
        colors:[new Color3(1, 0.62, 0.28), new Color3(0.4, 0.5, 0.9)], keyAt:v(0, 1.4, -0.4), accentAt:v(2, 3.5, -3),
        update:(time, _k, key, accent) => {
            key.intensity    = calm ? 1.3 : 1.3 + Math.sin(time * 7) * 0.12 + Math.sin(time * 13) * 0.08; // Lueur des bougies
            accent.intensity = 0.5;
        },
    };
}

/* CONSTRUCTION : tous les décors, puis les deux lumières de la zone « memory » */
export const SETS:Record<SetId, MemorySet> = {
    accident:accident(), freins:freins(), enfant:enfant(), avertissement:avertissement(),
    place42:place42(), equipe:equipe(), wreck:wreck(), memorial:memorial(),
};
function light(name:string):PointLight {
    const point = new PointLight(name, ORIGIN.clone(), scene);
    point.specular = Color3.Black();
    point.range    = 22;
    restrictLightToZones(point, ["memory"]);
    point.setEnabled(false);
    return point;
}
export const keyLight    = light("memory.key");
export const accentLight = light("memory.accent");
for (const set of Object.values(SETS)) set.root.setEnabled(false);
figure.setEnabled(false);
