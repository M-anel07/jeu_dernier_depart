// src/wagon/luggage.ts
import { Color3, VertexBuffer, type Mesh, type StandardMaterial } from "@babylonjs/core";
import { Kit, type Ring } from "./build_kit.ts";
import { createMaterial, makeTexture, seededRandom, speckle, stains } from "./materials.ts";
import { TILE_OF } from "./village_materials.ts";

/*
    AFFAIRES ABANDONNÉES : valises, sacs de voyage, cartons, manteaux et papiers froissés.

    Chaque fonction rend UN SEUL mesh, pour pouvoir l'instancier (createInstance) autant de fois que
    voulu. Les couleurs (cuir, sangles, laiton) sont écrites dans les sommets : une seule matière
    suffit donc pour tout l'objet. L'origine est au centre du dessous : poser l'objet, c'est donner
    la hauteur du sol.
*/

// Matière commune : grain clair multiplié par la couleur des sommets
const grain = createMaterial("luggage.grain", { specular:0.1, texture:makeTexture("luggage.tex", 256, 6601, (ctx, size, rand) => {
    ctx.fillStyle = "#cfcac2"; ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, rand, 5000, 2, "#ffffff", "#5f5850", 0.35);
    stains(ctx, size, rand, 5, "rgba(60,50,40,0.5)");
    for (let i = 0; i < 26; i++) { ctx.fillStyle = `rgba(255,250,240,${0.1 + rand() * 0.2})`; ctx.fillRect(rand() * size, rand() * size, 8 + rand() * 46, 1); } // Éraflures
}) });
// Encres : elles ne sont jamais affichées, elles donnent seulement la couleur des sommets
const inks = new Map<string, StandardMaterial>();
function ink(hex:string):StandardMaterial {
    if( !inks.has(hex) ) {
        const material = createMaterial(`luggage.ink.${hex}`, { color:Color3.FromHexString(hex) });
        TILE_OF.set(material, 0.6);
        inks.set(hex, material);
    }
    return inks.get(hex)!;
}
const BRASS = "#a8843e", STRAP = "#2a1a12", DARK = "#15110f";
// Une couleur plus sombre de la même teinte (coins renforcés, dessous)
const darker = (hex:string, k:number) => Color3.FromHexString(hex).scale(k).toHexString();

/* VALISE de cuir : coque aux coins arrondis, jonc, deux sangles à boucle, serrures, poignée. 0,75 × 0,58 × 0,27 */
export function suitcase(name:string, hex:string):Mesh {
    const kit = new Kit(name, "hall"), skin = ink(hex), corner = ink(darker(hex, 0.55)), strap = ink(STRAP), brass = ink(BRASS);
    const W = 0.375, H = 0.26, D = 0.135;
    const shell = (z:number, inset:number):Ring => ({ at:[0, H, z], a:W - inset, b:H - inset, power:9 });
    kit.loft(skin, [shell(-D, 0.03), shell(-D + 0.008, 0.012), shell(-D + 0.026, 0), shell(D - 0.026, 0), shell(D - 0.008, 0.012), shell(D, 0.03)], "xy", 44);
    kit.loft(corner, [shell(-0.012, -0.002), shell(-0.006, -0.007), shell(0.006, -0.007), shell(0.012, -0.002)], "xy", 44); // Jonc à la jointure des deux coques
    for (const sx of [-1, 1]) for (const sy of [-1, 1])   // Coins renforcés
        kit.loft(corner, [-D - 0.004, -D + 0.02, D - 0.02, D + 0.004].map((z, i):Ring => ({ at:[sx * (W - 0.036), H + sy * (H - 0.036), z], a:i % 3 ? 0.042 : 0.03, b:i % 3 ? 0.042 : 0.03, power:4 })), "xy", 14);
    for (const x of [-0.2, 0.2]) {                        // Sangles et boucles
        kit.box(strap, 0.045, H * 2 + 0.012, D * 2 + 0.014, x, H, 0);
        kit.box(brass, 0.062, 0.05, 0.012, x, H * 1.35, -D - 0.01);
        kit.box(strap, 0.034, 0.028, 0.016, x, H * 1.35, -D - 0.011);
    }
    for (const x of [-0.105, 0.105]) kit.box(brass, 0.05, 0.034, 0.02, x, H * 2 - 0.035, -D - 0.002); // Serrures
    for (const x of [-0.085, 0.085]) kit.box(brass, 0.026, 0.02, 0.034, x, H * 2 + 0.006, 0);
    kit.tube(strap, [[-0.085, H * 2 + 0.008, 0], [-0.082, H * 2 + 0.04, 0], [-0.05, H * 2 + 0.058, 0], [0.05, H * 2 + 0.058, 0], [0.082, H * 2 + 0.04, 0], [0.085, H * 2 + 0.008, 0]], 0.012, 8);
    return kit.fuse(name, grain);
}

/* SAC DE VOYAGE en toile, affaissé, avec ses anses et sa fermeture. 0,62 × 0,36 × 0,3 */
export function duffel(name:string, hex:string):Mesh {
    const kit = new Kit(name, "hall"), cloth = ink(hex), strap = ink(STRAP);
    kit.loft(cloth, [
        { at:[0, 0, 0], a:0.27, b:0.12, power:4 }, { at:[0, 0.03, 0], a:0.31, b:0.15, power:4, fold:0.02 }, { at:[0, 0.15, 0], a:0.32, b:0.155, power:3.2, fold:0.035 },
        { at:[0.01, 0.25, 0.01], a:0.29, b:0.115, power:2.8, fold:0.04 }, { at:[0.015, 0.3, 0.012], a:0.24, b:0.05, power:2.6, fold:0.03 },
    ], "xz", 40, 9);
    kit.box(ink(DARK), 0.42, 0.012, 0.018, 0.015, 0.306, 0.012);                         // Fermeture
    for (const s of [-1, 1]) {                                                          // Anses tombées de chaque côté
        kit.tube(strap, [[-0.13, 0.05, s * 0.158], [-0.13, 0.2, s * 0.15], [-0.1, 0.31, s * 0.1], [0, 0.36, s * 0.09], [0.1, 0.31, s * 0.1], [0.13, 0.2, s * 0.15], [0.13, 0.05, s * 0.158]], 0.013, 6);
    }
    return kit.fuse(name, grain);
}

/* CARTON : adhésif, un rabat relevé. 0,5 × 0,4 × 0,42 */
export function carton(name:string):Mesh {
    const kit = new Kit(name, "hall"), board = ink("#8a6a43"), inner = ink("#5d452a"), tape = ink("#b59a68");
    kit.box(board, 0.5, 0.39, 0.42, 0, 0.195, 0);
    kit.box(inner, 0.46, 0.004, 0.38, 0, 0.3925, 0);
    kit.box(board, 0.5, 0.012, 0.2, 0, 0.42, 0.17, -0.35);                               // Rabat arrière entrouvert
    kit.box(board, 0.5, 0.012, 0.21, 0, 0.4, -0.105, 0.03);
    kit.box(tape, 0.07, 0.15, 0.425, 0, 0.325, 0);
    kit.box(ink("#c9c2ae"), 0.16, 0.1, 0.004, 0.12, 0.17, -0.212);                      // Étiquette
    return kit.fuse(name, grain);
}

/* MANTEAU tombé à plat : corps froissé, deux manches, col, doublure */
export function garment(name:string, hex:string, lining = "#6e5230"):Mesh {
    const kit = new Kit(name, "hall"), wool = ink(hex), inside = ink(lining);
    kit.loft(wool, [
        { at:[0, 0, 0], a:0.25, b:0.36, power:3, fold:0.05 }, { at:[0.01, 0.022, 0], a:0.245, b:0.355, power:3, fold:0.06 },
        { at:[0.02, 0.045, -0.01], a:0.19, b:0.29, power:2.6, fold:0.1 }, { at:[0.03, 0.055, -0.02], a:0.1, b:0.18, power:2.4, fold:0.14 },
    ], "xz", 48, 7);
    // Manches : tubes couchés, plus épais à l'épaule, l'une repliée
    kit.tube(wool, [[-0.17, 0.035, 0.24], [-0.32, 0.04, 0.2], [-0.42, 0.034, 0.05], [-0.36, 0.03, -0.12]], k => 0.066 - k * 0.022, 10);
    kit.tube(wool, [[0.17, 0.035, 0.25], [0.33, 0.045, 0.3], [0.47, 0.036, 0.22], [0.56, 0.03, 0.06]], k => 0.066 - k * 0.022, 10);
    kit.tube(inside, [[-0.1, 0.055, 0.31], [-0.04, 0.078, 0.35], [0.05, 0.078, 0.35], [0.11, 0.055, 0.31]], 0.03, 8);   // Col retourné
    kit.box(inside, 0.05, 0.012, 0.42, 0.02, 0.058, -0.02, 0, 0.12);                                                  // Pan ouvert sur la doublure
    for (let i = 0; i < 4; i++) kit.cylinder(ink(DARK), 0.022, 0.022, 0.012, -0.035 - i * 0.004, 0.064, 0.13 - i * 0.1, 8); // Boutons
    return kit.fuse(name, grain);
}

/* PAPIER : feuille gondolée, écrite, au bord corné ; twoSided pour la voir aussi soulevée par le vent */
export const paper = createMaterial("luggage.paper", { twoSided:true, specular:0.02, texture:makeTexture("luggage.paper.tex", 256, 77, (ctx, size, rand) => {
    ctx.fillStyle = "#a9a290"; ctx.fillRect(0, 0, size, size);
    stains(ctx, size, rand, 5, "rgba(84,62,34,0.7)");
    speckle(ctx, size, rand, 1500, 1.4, "#d6d0be", "#3a3226", 0.35);
    ctx.fillStyle = "rgba(32,34,44,0.72)";
    ctx.fillRect(size * 0.12, size * 0.1, size * 0.46, 9);                               // Titre
    for (let y = 0.22; y < 0.86; y += 0.055) for (let x = 0.12; x < 0.84;) {            // Lignes de mots, illisibles
        const w = 0.03 + rand() * 0.09;
        if( rand() < 0.93 ) ctx.fillRect(x * size, y * size, w * size, 4);
        x += w + 0.018;
    }
}) });
export function sheetOfPaper(name:string, seed = 1):Mesh {
    const kit = new Kit(name, "hall"), rand = seededRandom(seed), bend = 0.008 + rand() * 0.02, W = 0.21;
    const wave = Array.from({ length:7 }, (_, i):[number, number] => [-W / 2 + W * i / 6, 0.004 + Math.sin(i / 6 * Math.PI) * bend + (i === 6 ? 0.012 : 0)]);
    kit.sheet(paper, wave, -0.148, 0.148);
    const mesh = kit.fuse(name, paper);
    // La feuille porte le texte une seule fois : ses UV vont de 0 à 1 sur toute la page
    const p = mesh.getVerticesData(VertexBuffer.PositionKind)!, uv = mesh.getVerticesData(VertexBuffer.UVKind)!;
    for (let i = 0; i < p.length / 3; i++) { uv[i * 2] = p[i * 3] / W + 0.5; uv[i * 2 + 1] = p[i * 3 + 2] / 0.296 + 0.5; }
    mesh.setVerticesData(VertexBuffer.UVKind, uv);
    return mesh;
}
