// src/wagon/rame.ts
import { Color3, FresnelParameters, VertexData, Mesh, Vector3, type StandardMaterial, type TransformNode } from "@babylonjs/core";
import { Kit, loft, type Ring } from "./build_kit.ts";
import { LIGHTS, PALETTE, WAGON } from "./config.ts";
import { createMaterial, makeTexture, speckle, stains, type Ctx } from "./materials.ts";
import { createPlates, createSign, type SignOptions } from "./signage.ts";
import { TILE_OF } from "./village_materials.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    LE DESSIN UNIQUE DE LA RAME 8847.

    Une seule fonction, drawCar(), dessine la voiture : la voiture 6 du quai (wagon.ts), la voiture 5
    et les rames du viaduc (trains.ts), les rames garées (rames.ts), et la même voiture dans les
    souvenirs (memory_sets.ts). Le train du flash-back est donc forcément celui dans lequel on monte :
    même caisse, mêmes sièges, mêmes plaques, mêmes portes.

    Repère : origine au niveau du rail, au centre de la voiture, +Z = avant, plancher à FLOOR_Y.
*/

const { LENGTH, HALF_WIDTH:HW, FLOOR_Y:F, ROOF_Y:R, DOOR_Z, DOOR_HALF, BOGIE_OFFSET } = WAGON;
const HL = LENGTH / 2;            // Demi-longueur
const T  = 0.08;                  // Épaisseur des parois
const SILL = 2.05, LINTEL = 3.15; // Bas et haut des fenêtres
const RACK_END = DOOR_Z - DOOR_HALF - 0.65; // Les porte-bagages s'arrêtent avant la plateforme

/* Plan des places : 6 rangées de sièges doubles de part et d'autre du couloir */
export const SEAT_ROWS = [-4.6, -3.4, -2.2, -1.0, 0.2, 1.4];
export const SEAT_X    = 1.15;                        // Centre d'un siège double
export const COLUMNS   = [-1.425, -0.875, 0.875, 1.425]; // Centre de chaque place : fenêtre, couloir, couloir, fenêtre
export const SEAT_TOP  = 0.5;                         // Hauteur d'assise au-dessus du plancher
export const PLACE_42  = { row:3, column:3 };         // Côté droit, côté fenêtre
/** Numéro d'une place : quatre par rangée, de la gauche vers la droite, en comptant depuis l'arrière. */
export const placeNumber = (row:number, column:number) => 42 + (row - PLACE_42.row) * 4 + column - PLACE_42.column;

/* ===================== MATIÈRES ===================== */
type Draw = (ctx:Ctx, size:number, rand:() => number) => void;
function textured(name:string, tile:number, size:number, seed:number, specular:number, draw:Draw, color?:Color3):StandardMaterial {
    const material = createMaterial(`rame.${name}`, { texture:makeTexture(`rame.tex.${name}`, size, seed, draw), specular, roughness:48, color });
    TILE_OF.set(material, tile);
    return material;
}
function plain(name:string, color:Color3, specular = 0.1, emissive?:Color3):StandardMaterial {
    const material = createMaterial(`rame.${name}`, { color, specular, emissive });
    TILE_OF.set(material, 1);
    return material;
}
// Peinture de caisse : coulures de pluie, poussière de frein vers le bas, éraflures
export function paintwork(name:string, hex:string, seed:number):StandardMaterial {
    return textured(name, 2.6, 512, seed, 0.32, (ctx, size, rand) => {
        ctx.fillStyle = hex; ctx.fillRect(0, 0, size, size);
        for (let i = 0; i < 70; i++) { // Coulures
            const x = rand() * size, y = rand() * size, h = size * (0.1 + rand() * 0.5), g = ctx.createLinearGradient(0, y, 0, y + h);
            g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.3, `rgba(8,10,14,${0.08 + rand() * 0.16})`); g.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = g; ctx.fillRect(x, y, 2 + rand() * 9, h);
        }
        for (let i = 0; i < 26; i++) { ctx.fillStyle = `rgba(190,200,215,${0.05 + rand() * 0.1})`; ctx.fillRect(rand() * size, rand() * size, 14 + rand() * 90, 1); } // Éraflures
        stains(ctx, size, rand, 5, "rgba(70,52,38,0.28)");
        speckle(ctx, size, rand, 5000, 1.6, "#9fb0cc", "#05070c", 0.14);
    });
}
const NAVY = PALETTE.BLEU_NUIT.scale(1.8).toHexString();
export const RAME = {
    livery: paintwork("livery", NAVY, 8847),
    door  : createMaterial("rame.door", { color:new Color3(0.16, 0.2, 0.32), emissive:new Color3(0.02, 0.025, 0.045), specular:0.35 }),
    panel : textured("panel", 1.6, 256, 12, 0.12, (ctx, size, rand) => { // Panneaux intérieurs stratifiés, jaunis
        ctx.fillStyle = "#77766f"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 4000, 1.5, "#a3a197", "#4a4842", 0.22);
        stains(ctx, size, rand, 5, "rgba(84,66,40,0.2)");
        ctx.fillStyle = "rgba(20,20,20,0.5)"; ctx.fillRect(0, 0, 2, size);     // Joint entre deux panneaux
        ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.fillRect(2, 0, 1, size);
    }),
    floor : textured("floor", 1.2, 256, 5, 0.1, (ctx, size, rand) => {     // Linoléum moucheté
        ctx.fillStyle = "#322f30"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 9000, 2, "#6b6563", "#131213", 0.4);
        stains(ctx, size, rand, 5, "rgba(8,8,9,0.45)");
    }),
    velvet: textured("velvet", 0.5, 256, 77, 0.02, (ctx, size, rand) => {  // Velours rayé des sièges
        ctx.fillStyle = "#24375c"; ctx.fillRect(0, 0, size, size);
        for (let x = 0; x < size; x += 32) { ctx.fillStyle = "#b07d2a"; ctx.globalAlpha = 0.36; ctx.fillRect(x + 13, 0, 3, size); ctx.globalAlpha = 0.16; ctx.fillRect(x + 22, 0, 2, size); }
        ctx.globalAlpha = 1;
        speckle(ctx, size, rand, 9000, 1.4, "#ffffff", "#000000", 0.16);
        stains(ctx, size, rand, 4, "rgba(0,0,0,0.35)");
    }),
    cover : textured("cover", 0.4, 128, 21, 0.03, (ctx, size, rand) => {   // Têtières en tissu grisé
        ctx.fillStyle = "#8a8474"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 2600, 1.6, "#b8b09c", "#4d4940", 0.3);
        stains(ctx, size, rand, 3, "rgba(70,50,30,0.35)");
    }),
    curtain: textured("curtain", 0.5, 128, 33, 0.02, (ctx, size, rand) => {
        ctx.fillStyle = "#7d6a48"; ctx.fillRect(0, 0, size, size); // Toile ocre passée au soleil
        for (let i = 0; i < size; i += 2) { // Trame serrée du tissu : un fil sur deux, dans les deux sens
            ctx.fillStyle = `rgba(30,22,10,${0.05 + rand() * 0.07})`; ctx.fillRect(i, 0, 1, size);
            ctx.fillStyle = `rgba(220,200,150,${0.02 + rand() * 0.05})`; ctx.fillRect(0, i, size, 1);
        }
        stains(ctx, size, rand, 2, "rgba(50,36,18,0.16)");
    }),
    inox  : plain("inox", new Color3(0.4, 0.42, 0.45), 0.32),
    dark  : plain("dark", new Color3(0.075, 0.08, 0.09), 0.2),
    stripe: plain("stripe", PALETTE.AMBRE, 0.1, PALETTE.AMBRE.scale(0.15)),
    red   : plain("red", PALETTE.ROUGE.scale(0.7), 0.3),
    under : textured("under", 1.4, 256, 61, 0.12, (ctx, size, rand) => {   // Châssis : acier, rouille et graisse
        ctx.fillStyle = "#2c2b2c"; ctx.fillRect(0, 0, size, size);
        stains(ctx, size, rand, 12, "rgba(96,52,24,0.4)");
        speckle(ctx, size, rand, 5000, 2, "#6d5a48", "#0a0a0a", 0.3);
    }),
    pane  : plain("pane", new Color3(0.03, 0.04, 0.06), 0.55),             // Vitre aveugle : intérieur éteint
    lit   : plain("lit", Color3.Black(), 0.1, new Color3(0.85, 0.63, 0.32)), // Vitre éclairée de l'intérieur
    glass : createMaterial("rame.glass", { color:new Color3(0.05, 0.07, 0.09), alpha:0.12, specular:0.06, roughness:128, twoSided:true }),
};
RAME.velvet.emissiveFresnelParameters = new FresnelParameters({ bias:0.1, power:2.4, leftColor:new Color3(0.16, 0.13, 0.09), rightColor:Color3.Black() }); // Reflet du velours sur les arrondis
RAME.velvet.emissiveColor = Color3.White();
TILE_OF.set(RAME.door, 1); TILE_OF.set(RAME.glass, 1);
for (const material of Object.values(RAME)) material.maxSimultaneousLights = LIGHTS.MAX_PER_MATERIAL;

/* ===================== PIÈCES ===================== */
// Pavé donné par ses bornes (plus lisible pour une caisse)
export const slab = (kit:Kit, material:StandardMaterial, x0:number, x1:number, y0:number, y1:number, z0:number, z1:number) =>
    kit.box(material, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

// Coussin de velours : le tissu est posé à plat (les rayures suivent la longueur au lieu de converger au centre)
function velour(kit:Kit, rings:Ring[]):void {
    const data = loft(rings, "xz", 24), p = data.positions!, uvs:number[] = [];
    for (let i = 0; i < p.length; i += 3) uvs.push(p[i] / 0.5, (p[i + 1] + p[i + 2]) / 0.5);
    data.uvs = uvs;
    kit.add(data, RAME.velvet);
}
/** Siège double rembourré, tourné vers +Z, pied à l'origine. */
export function drawSeat(kit:Kit):void {
    const { cover, dark, under } = RAME;
    for (const x of [-0.275, 0.275]) kit.at(x, 0, 0, 0, () => {
        velour(kit, [{ at:[0, 0.36, 0.02], a:0.24, b:0.22, power:4 }, { at:[0, 0.4, 0.03], a:0.262, b:0.245, power:4.4 }, { at:[0, 0.47, 0.03], a:0.262, b:0.245, power:4.4 }, { at:[0, SEAT_TOP, 0.03], a:0.23, b:0.21, power:3.4 }]);
        kit.at(0, 0.46, -0.2, 0, () => {
            velour(kit, [{ at:[0, 0, 0], a:0.24, b:0.05, power:3.4 }, { at:[0, 0.08, 0], a:0.262, b:0.07, power:3.8 }, { at:[0, 0.3, 0.008], a:0.26, b:0.062, power:3.8 }, { at:[0, 0.52, 0], a:0.256, b:0.066, power:3.6 }, { at:[0, 0.64, 0.004], a:0.24, b:0.07, power:3.2 }, { at:[0, 0.74, 0.008], a:0.22, b:0.064, power:3 }, { at:[0, 0.81, 0], a:0.17, b:0.042, power:2.6 }]);
            kit.loft(cover, [{ at:[0, 0.6, 0.006], a:0.165, b:0.086, power:3.6 }, { at:[0, 0.7, 0.009], a:0.163, b:0.083, power:3.6 }, { at:[0, 0.8, 0.002], a:0.145, b:0.064, power:3.2 }], "xz", 24); // Têtière
            kit.box(dark, 0.4, 0.26, 0.02, 0, 0.42, -0.078);                                                                // Tablette repliée au dos
        }, -0.12);
    });
    for (const x of [-0.545, 0, 0.545]) kit.tube(dark, [[x, 0.42, -0.16], [x, 0.66, -0.15], [x, 0.69, 0.1], [x, 0.66, 0.22]], 0.02, 8); // Accoudoirs
    slab(kit, dark, -0.5, 0.5, 0.3, 0.37, -0.2, 0.24);
    for (const x of [-0.35, 0.35]) { slab(kit, under, x - 0.025, x + 0.025, 0.03, 0.32, -0.03, 0.03); slab(kit, under, x - 0.03, x + 0.03, 0, 0.03, -0.22, 0.22); }
}
/** Vantail coulissant (mêmes cotes que les portes animées de train_doors.ts), pied à l'origine. */
function drawLeaf(kit:Kit, pane:StandardMaterial, lamp:StandardMaterial):void {
    const H = 2.24, d = DOOR_HALF * 2;
    kit.box(RAME.door, 0.05, 0.95, d, 0, 0.475, 0); kit.box(RAME.door, 0.05, 0.24, d, 0, H - 0.12, 0);
    for (const s of [-1, 1]) kit.box(RAME.door, 0.05, H, 0.14, 0, H / 2, s * (DOOR_HALF - 0.07));
    kit.box(pane, 0.02, H - 1.19, d - 0.28, 0, 0.95 + (H - 1.19) / 2, 0);
    kit.box(lamp, 0.07, 0.09, 0.22, 0, H - 0.12, 0);
}
export interface CarOptions {
    livery?  : StandardMaterial;
    interior?: boolean;                               // Aménagée (on y entre) ; sinon vitres opaques
    seats?   : boolean;                               // Sièges fusionnés avec la caisse (souvenirs) ; la voiture 6 les instancie
    doors?   : boolean;                               // Vantaux fermés dessinés avec la caisse
    lamp?    : StandardMaterial;                      // Tubes du plafond
    lit?     : (side:number, i:number) => boolean;    // Fenêtres éclairées d'une voiture fermée
    broken?  : () => number;                          // Hasard : voiture accidentée (sièges arrachés, vitres brisées)
    skip?    : (row:number, side:number) => boolean;  // Sièges doubles absents
    cab?     : boolean;                               // Une cabine de conduite prolonge l'avant (cab.ts) : ni feux ni tampons sur cette face
}
/** LA voiture de la rame 8847. */
export function drawCar(kit:Kit, options:CarOptions = {}):void {
    const { livery = RAME.livery, interior = false, broken, lit } = options;
    const { panel, floor, inox, dark, stripe, under, glass, pane, curtain, cover } = RAME;
    // Intervalle [x0, x1] d'une paroi latérale, entre les profondeurs a et b (0 = face extérieure)
    const wall = (side:number, a:number, b:number):[number, number] => side > 0 ? [HW - b, HW - a] : [-HW + a, -HW + b];

    for (const side of [-1, 1]) {
        let index = 0;
        // La paroi est coupée en deux tronçons par la porte
        for (const [z0, z1] of [[-HL, DOOR_Z - DOOR_HALF], [DOOR_Z + DOOR_HALF, HL]]) {
            slab(kit, livery, ...wall(side, 0, T / 2), F - 0.14, SILL, z0, z1);
            slab(kit, livery, ...wall(side, 0, T / 2), LINTEL, R, z0, z1);
            slab(kit, stripe, ...wall(side, -0.01, 0), 1.84, 1.96, z0, z1);
            if( interior ) {
                slab(kit, panel, ...wall(side, T / 2, T), F, SILL, z0, z1);
                slab(kit, panel, ...wall(side, T / 2, T), LINTEL, R, z0, z1);
                slab(kit, panel, ...wall(side, T, T + 0.07), SILL - 0.03, SILL, z0, z1);          // Tablette de baie
                slab(kit, dark, ...wall(side, T, T + 0.05), F + 0.04, F + 0.17, z0 + 0.1, z1 - 0.1); // Chauffage au sol
            }
            for (let z = z0; z < z1 - 0.2; z += 1.5) { // Une baie : montants, joint de caoutchouc, vitre, rideaux
                const from = z + 0.12, to = Math.min(z + 1.5, z1 - 0.12), last = z + 1.5 >= z1 - 0.2;
                slab(kit, livery, ...wall(side, 0, T), SILL, LINTEL, z, from);
                if( last ) slab(kit, livery, ...wall(side, 0, T), SILL, LINTEL, z1 - 0.12, z1);
                for (const [a, b] of [[SILL, SILL + 0.045], [LINTEL - 0.045, LINTEL]]) slab(kit, dark, ...wall(side, 0.004, T - 0.004), a, b, from, to);
                for (const [a, b] of [[from, from + 0.04], [to - 0.04, to]]) slab(kit, dark, ...wall(side, 0.004, T - 0.004), SILL, LINTEL, a, b);
                if( !interior ) slab(kit, lit?.(side, index) ? RAME.lit : pane, ...wall(side, 0.035, 0.05), SILL, LINTEL, from, to);
                else {
                    if( !broken ) slab(kit, glass, ...wall(side, 0.035, 0.042), SILL, LINTEL, from, to);
                    const x = side * (HW - T - 0.045);
                    const waist = SILL + (LINTEL - SILL) * 0.36;                       // Hauteur de l'embrasse
                    for (const [edge, dir] of [[from, 1], [to, -1]]) {                 // Rideaux ouverts, serrés par une embrasse contre le montant
                        const at = (y:number, half:number, a:number, fold:number) => ({ at:[x, y, edge + dir * (half + 0.015)] as [number, number, number], a, b:half, fold });
                        kit.loft(curtain, [at(SILL + 0.03, 0.1, 0.03, 0.3), at(SILL + 0.2, 0.085, 0.03, 0.26), at(waist, 0.042, 0.024, 0.08), at(waist + 0.12, 0.08, 0.029, 0.2), at(waist + 0.34, 0.125, 0.032, 0.28), at(LINTEL + 0.03, 0.15, 0.03, 0.3)], "xz", 44, 9);
                        kit.box(cover, 0.062, 0.03, 0.1, x, waist, edge + dir * 0.057);  // Embrasse
                    }
                    kit.tube(inox, [[x, LINTEL + 0.02, from], [x, LINTEL + 0.02, to]], 0.008, 6); // Tringle
                }
                index++;
            }
        }
        slab(kit, livery, ...wall(side, 0, T), 3.35, R, DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF); // Linteau de porte
        slab(kit, inox, ...wall(side, -0.03, T + 0.04), F - 0.05, F + 0.004, DOOR_Z - DOOR_HALF, DOOR_Z + DOOR_HALF); // Seuil
        if( options.doors ) kit.at(side * (HW + (interior ? -0.03 : 0.0)), F, DOOR_Z, 0, () => drawLeaf(kit, interior ? glass : pane, RAME.red));
        if( interior ) {
            // Porte-bagages : claire-voie de tubes et consoles
            for (const x of [1.66, 1.6, 1.54, 1.48, 1.42, 1.36, 1.28]) kit.tube(inox, [[side * x, 3.2 + (1.66 - x) * 0.08, -HL + 0.1], [side * x, 3.2 + (1.66 - x) * 0.08, RACK_END]], 0.013, 6);
            for (let z = -HL + 0.6; z < RACK_END; z += 1.5) kit.tube(inox, [[side * 1.71, 3.34, z], [side * 1.5, 3.25, z], [side * 1.26, 3.24, z]], 0.013, 6);
        }
        // Bas de caisse : longeron, coffres, marchepied
        slab(kit, under, ...wall(side, 0.12, 0.3), 0.72, F - 0.12, -HL + 0.2, HL - 0.2);
        for (const z of [-1.9, 0.2, 1.7]) kit.box(under, 0.5, 0.5, 1.3, side * 1.25, 0.72, z);
        kit.box(inox, 0.22, 0.04, 1.2, side * (HW - 0.12), 0.66, DOOR_Z);
    }

    // Toit bombé, nervuré, avec ses blocs de ventilation
    const arc = (over:number):[number, number][] => Array.from({ length:15 }, (_, i) => { const t = i / 14 * Math.PI; return [-Math.cos(t) * (HW + 0.015), R - 0.02 + Math.pow(Math.sin(t), 0.7) * (0.27 + over)]; });
    kit.sheet(livery, arc(0), -HL, HL);
    for (let z = -HL + 0.75; z < HL; z += 1.5) kit.sheet(dark, arc(0.012), z - 0.03, z + 0.03);
    for (const z of [-HL, HL]) kit.add(VertexData.CreateRibbon({ pathArray:[arc(0).map(([x, y]) => new Vector3(x, y, z)), arc(0).map(([x]) => new Vector3(x, R - 0.06, z))], sideOrientation:Mesh.DOUBLESIDE }), livery);
    for (const z of [-3.6, 0, 3.6]) kit.loft(under, [{ at:[0, R + 0.2, z], a:0.6, b:0.75, power:7 }, { at:[0, R + 0.33, z], a:0.58, b:0.72, power:7 }, { at:[0, R + 0.36, z], a:0.5, b:0.64, power:7 }], "xz", 28);

    // Faces d'extrémité : allège, bandeau, montants, deux vitres, feux, tampons
    for (const end of [-1, 1]) {
        const skin = (material:StandardMaterial, a:number, b:number) => { // Plaque entre deux profondeurs depuis l'extérieur
            const z0 = end > 0 ? HL - b : -HL + a, z1 = end > 0 ? HL - a : -HL + b;
            slab(kit, material, -HW, HW, F - 0.14, SILL, z0, z1); slab(kit, material, -HW, HW, LINTEL, R, z0, z1);
            for (const [x0, x1] of [[-0.5, 0.5], [-HW, -HW + 0.25], [HW - 0.25, HW]]) slab(kit, material, x0, x1, SILL, LINTEL, z0, z1);
        };
        skin(livery, 0, T / 2);
        if( interior ) skin(panel, T / 2, T);
        for (const [x0, x1] of [[-HW + 0.25, -0.5], [0.5, HW - 0.25]]) {
            const z = end * (HL - 0.036);
            if( interior ) { if( !broken ) kit.box(glass, x1 - x0, LINTEL - SILL, 0.01, (x0 + x1) / 2, (SILL + LINTEL) / 2, z); }
            else kit.box(pane, x1 - x0, LINTEL - SILL, 0.02, (x0 + x1) / 2, (SILL + LINTEL) / 2, z);
            for (const y of [SILL + 0.022, LINTEL - 0.022]) kit.box(dark, x1 - x0, 0.045, T - 0.01, (x0 + x1) / 2, y, end * (HL - T / 2));
            for (const x of [x0 + 0.02, x1 - 0.02]) kit.box(dark, 0.04, LINTEL - SILL, T - 0.01, x, (SILL + LINTEL) / 2, end * (HL - T / 2));
        }
        if( options.cab && end > 0 ) continue;
        kit.box(stripe, HW * 2, 0.12, 0.012, 0, 1.9, end * (HL + 0.004));
        for (const s of [-1, 1]) {
            kit.cylinder(dark, 0.22, 0.24, 0.05, s * 1.1, 1.45, end * (HL + 0.02), 22, Math.PI / 2);       // Couronne du phare
            kit.cylinder(under, 0.12, 0.12, 0.26, s * 0.88, 0.93, end * (HL + 0.13), 14, Math.PI / 2);     // Tampon
            kit.cylinder(inox, 0.36, 0.36, 0.04, s * 0.88, 0.93, end * (HL + 0.28), 24, Math.PI / 2);
        }
        slab(kit, under, -1.55, 1.55, 0.78, F - 0.1, end > 0 ? HL - 0.12 : -HL - 0.04, end > 0 ? HL + 0.04 : -HL + 0.12); // Traverse
        kit.box(dark, 0.14, 0.16, 0.24, 0, 0.9, end * (HL + 0.13));                                             // Attelage
    }

    // Plancher, châssis, bogies et roues
    slab(kit, floor, -HW + 0.04, HW - 0.04, F - 0.18, F, -HL + 0.04, HL - 0.04);
    slab(kit, under, -1.1, 1.1, 0.5, 0.92, -2.4, 2.4);
    for (const bogie of [-BOGIE_OFFSET, BOGIE_OFFSET]) {
        slab(kit, under, -0.6, 0.6, 0.5, 0.88, bogie - 0.5, bogie + 0.5);
        for (const s of [-1, 1]) {
            kit.loft(under, [{ at:[s * 0.95, 0.5, bogie - 1.15], a:0.07, b:0.1, power:4 }, { at:[s * 0.95, 0.6, bogie - 0.4], a:0.07, b:0.15, power:4 }, { at:[s * 0.95, 0.6, bogie + 0.4], a:0.07, b:0.15, power:4 }, { at:[s * 0.95, 0.5, bogie + 1.15], a:0.07, b:0.1, power:4 }], "xy", 12);
            for (const dz of [-0.7, 0.7]) {
                kit.cylinder(under, 0.84, 0.84, 0.1, s * 0.72, 0.5, bogie + dz, 26, 0, Math.PI / 2);
                kit.cylinder(inox, 0.76, 0.76, 0.012, s * 0.776, 0.5, bogie + dz, 26, 0, Math.PI / 2);       // Bandage poli
                kit.cylinder(under, 0.26, 0.26, 0.1, s * 0.99, 0.5, bogie + dz, 14, 0, Math.PI / 2);         // Boîte d'essieu
            }
            for (const dz of [-0.14, 0.14]) kit.cylinder(dark, 0.17, 0.17, 0.24, s * 0.95, 0.83, bogie + dz, 12); // Ressorts
        }
    }
    if( !interior ) return;

    // Plafond arrondi, deux rampes lumineuses, barres de maintien
    kit.sheet(panel, [[-1.725, 3.3], [-1.66, 3.47], [-1.45, 3.58], [-0.9, 3.65], [0, 3.67], [0.9, 3.65], [1.45, 3.58], [1.66, 3.47], [1.725, 3.3]], -HL + T, HL - T);
    for (const x of [-0.8, 0.8]) {
        slab(kit, inox, x - 0.11, x + 0.11, 3.6, 3.66, -HL + 0.5, HL - 0.5);
        for (let z = -HL + 0.55; z < HL - 1; z += 1.38) slab(kit, options.lamp ?? pane, x - 0.07, x + 0.07, 3.585, 3.602, z, z + 1.3);
    }
    for (const [x, z] of [[-1.35, 2.35], [1.35, 2.35], [-1.35, 4.85], [1.35, 4.85], [0.55, -2.8], [-0.55, 0.8]]) kit.tube(inox, [[x, F, z], [x, 3.62, z]], 0.024, 10);
    // Porte d'intercirculation, au fond
    slab(kit, inox, -0.46, 0.46, F, 3.12, -HL + T, -HL + T + 0.03);
    slab(kit, pane, -0.26, 0.26, 2, 2.95, -HL + T + 0.03, -HL + T + 0.04);
    kit.tube(inox, [[0.34, 2, -HL + 0.12], [0.34, 2.02, -HL + 0.17], [0.34, 2.28, -HL + 0.17], [0.34, 2.3, -HL + 0.12]], 0.012, 8);

    if( options.seats ) for (const side of [-1, 1]) SEAT_ROWS.forEach((z, row) => {
        if( options.skip?.(row, side) ) return;
        if( !broken ) { kit.at(side * SEAT_X, F, z, 0, () => drawSeat(kit)); return; }
        // Voiture accidentée : sièges arrachés de leurs rails, couchés, jamais au milieu de l'allée
        kit.at(side * (SEAT_X + broken() * 0.12), F + broken() * 0.1, z + (broken() - 0.5) * 0.35, (broken() - 0.5) * 0.6, () => drawSeat(kit), (broken() - 0.4) * 0.55, -side * broken() * 0.3);
    });
}

/* ===================== PLAQUES : fil rouge 8847 · Voiture 6 · Place 42 ===================== */
/** Mêmes plaques, aux mêmes endroits, sur le quai et dans les souvenirs. */
export function drawPlates(parent:TransformNode, zone:ZoneName, options:{ car?:string, screen?:string, interior?:boolean, nose?:boolean, cab?:boolean, seats?:boolean, glow?:number } = {}):void {
    const { car = "VOITURE 6", interior = true, glow = 0 } = options;
    const plate = (name:string, x:number, y:number, z:number, yaw:number, sign:Partial<SignOptions> & Pick<SignOptions, "width" | "height" | "lines">) => {
        const mesh = createSign(`rame.${name}`, { background:PALETTE.HEX.BLEU_NUIT, border:PALETTE.HEX.BLANC, resolution:384, emissive:glow > 0, glow, ...sign });
        mesh.parent = parent; mesh.position.set(x, y, z); mesh.rotation.y = yaw; mesh.isPickable = false;
        addToZones(mesh, [zone]);
    };
    const line = (text:string, size:number, color?:string) => [{ text, size, weight:700, align:"center" as const, ...(color ? { color } : {}) }];
    for (const side of [-1, 1]) { // Un plan regarde vers -Z : une rotation de -+90° le tourne vers +-X
        plate("car",   side * (HW + 0.015), 1.5, DOOR_Z - 1.7, -side * Math.PI / 2, { width:1.5, height:0.4, lines:line(car, 0.55) });
        plate("train", side * (HW + 0.015), 1.5, -2, -side * Math.PI / 2, { width:2, height:0.4, lines:line("TRAIN 8847", 0.55) });
    }
    if( options.nose !== false ) for (const end of [-1, 1]) plate("nose", 0, end > 0 && options.cab ? 1.44 : 1.5, end * (HL + 0.012 + (end > 0 && options.cab ? WAGON.CAB : 0)), end > 0 ? Math.PI : 0, { width:1.1, height:0.42, lines:line("8847", 0.8) });
    if( !interior ) return;
    plate("front", 0, 3.4, HL - T - 0.01, 0, { width:1.2, height:0.32, lines:line("Voiture 6", 0.55) });
    // Écran à diodes au-dessus de la porte du fond
    plate("screen", 0, 3.33, -HL + T + 0.05, Math.PI, { width:1.5, height:0.24, resolution:512, emissive:true, glow:1.05, background:"#07080b", border:"#30343a", lines:[{ text:options.screen ?? "TRAIN 8847", size:0.62, weight:700, color:"#ff7a35", align:"center", font:`"Consolas", monospace` }] });
    if( options.seats === false ) return;
    // Numéros de place : une petite plaque sur le flanc de CHAQUE siège double, côté couloir. La 42 est l'une d'elles
    const numbers = createPlates("rame.seats", SEAT_ROWS.flatMap((z, row) => [-1, 1].map(side => {
        const first = placeNumber(row, side < 0 ? 0 : 2);
        return { text:`${first}  ${first + 1}`, at:new Vector3(side * (SEAT_X - 0.548), F + 0.98, z - 0.255), yaw:side * Math.PI / 2 };
    })), 0.135, 0.062);
    numbers.parent = parent;
    addToZones(numbers, [zone]);
}
