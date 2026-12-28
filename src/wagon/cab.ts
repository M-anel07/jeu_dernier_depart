// src/wagon/cab.ts
import { Color3, Mesh, Vector2, Vector3, VertexData, type StandardMaterial } from "@babylonjs/core";
import type { Kit, Ring } from "./build_kit.ts";
import { WAGON } from "./config.ts";
import { createMaterial } from "./materials.ts";
import { cloth, person } from "./people.ts";
import { RAME, slab } from "./rame.ts";
import { TILE_OF } from "./village_materials.ts";

/*
    LA CABINE DE CONDUITE de la rame 8847, devant la voiture 6 : nez caréné, pare-brise incliné, pupitre,
    et un conducteur qui ne se retourne jamais. Depuis le couloir, on voit son dos par les deux vitres de
    la cloison avant ; depuis le quai, sa silhouette derrière le pare-brise.

    Même repère que drawCar() : la cabine prolonge la caisse de z = HL à z = NOSE.
    Le nez est un LOFT (anneaux de plus en plus petits), le toit un RUBAN tendu entre des arcs.
*/

const { LENGTH, HALF_WIDTH:HW, FLOOR_Y:F, ROOF_Y:R, CAB } = WAGON;
const HL = LENGTH / 2, SILL = 2.05, LINTEL = 3.15, T = 0.08;
export const NOSE = HL + CAB; // Bout du nez (repère de la voiture)
/** Optiques des phares, dans le repère de la voiture. */
export const HEADLAMP = { x:1.02, y:1.52, z:NOSE + 0.04 };

const dial = createMaterial("cab.dial", { color:Color3.Black(), emissive:new Color3(0.12, 0.42, 0.34) });  // Écrans du pupitre
const amber = createMaterial("cab.amber", { color:Color3.Black(), emissive:new Color3(1.1, 0.5, 0.1) });   // Voyants
TILE_OF.set(dial, 1); TILE_OF.set(amber, 1);

export interface CabOptions { livery?:StandardMaterial; pane?:StandardMaterial; driver?:boolean }

/** Pare-brise et vitres : `pane` opaque pour une rame garée ou lointaine, verre transparent par défaut. */
export function drawCab(kit:Kit, options:CabOptions = {}):void {
    const { livery = RAME.livery, pane = RAME.glass } = options;
    const { panel, floor, dark, stripe, under, inox, velvet } = RAME, hollow = pane === RAME.glass;

    // Nez sous le pare-brise : la caisse se resserre puis s'arrondit
    const nose = (extra:number, half:number, y:number, power:number):Ring[] =>
        ([[1.62, HW, 1], [2.05, HW - 0.05, 0.99], [2.4, HW - 0.2, 0.95], [2.6, HW - 0.42, 0.87], [2.68, HW - 0.62, 0.78], [CAB, HW - 0.8, 0.66]] as const)
            .map(([z, a, k]) => ({ at:[0, y, HL + z] as [number, number, number], a:a + extra, b:half * k, power }));
    kit.loft(livery, nose(0, 0.545, 1.505, 9), "xy", 48);
    kit.loft(stripe, nose(0.012, 0.06, 1.9, 9).slice(0, 4), "xy", 48);
    kit.loft(under, nose(-0.16, 0.24, 0.8, 7), "xy", 40);                                       // Bavette sous le nez
    for (const s of [-1, 1]) {
        const side = (a:number, b:number):[number, number] => s > 0 ? [HW - b, HW - a] : [-HW + a, -HW + b];
        slab(kit, livery, ...side(0, T / 2), F - 0.14, SILL, HL, HL + 1.7);
        slab(kit, livery, ...side(0, T / 2), LINTEL, R, HL, HL + 1.42);
        slab(kit, livery, ...side(0, T), SILL, LINTEL, HL, HL + 0.3);
        slab(kit, stripe, ...side(-0.01, 0), 1.84, 1.96, HL, HL + 1.66);
        slab(kit, under, ...side(0.12, 0.3), 0.72, F - 0.12, HL - 0.2, HL + 1.7);
        if( hollow ) { slab(kit, panel, ...side(T / 2, T), F, SILL, HL, HL + 1.7); slab(kit, panel, ...side(T / 2, T), LINTEL, R, HL, HL + 1.35); }
        // Porte de service : joint creux et poignée
        for (const z of [0.34, 1.06]) slab(kit, dark, ...side(-0.004, 0.004), F, SILL, HL + z, HL + z + 0.016);
        kit.tube(inox, [[s * (HW + 0.015), 1.45, HL + 0.42], [s * (HW + 0.05), 1.47, HL + 0.42], [s * (HW + 0.05), 1.95, HL + 0.42], [s * (HW + 0.015), 1.97, HL + 0.42]], 0.013, 8);
        // Glace latérale en trapèze : son bord avant suit la pente du pare-brise
        const x = s * (HW - 0.03), row = (y:number, z0:number, z1:number) => [new Vector3(x, y, HL + z0), new Vector3(x, y, HL + z1)];
        kit.add(VertexData.CreateRibbon({ pathArray:[row(SILL, 0.3, 2.16), row(LINTEL, 0.3, 1.48)], uvs:[0, 1, 2, 3].map(i => new Vector2(i % 2, i >> 1)), sideOrientation:Mesh.DOUBLESIDE }), pane);
        for (const y of [SILL + 0.02, LINTEL - 0.02]) slab(kit, dark, ...side(0, T), y - 0.022, y + 0.022, HL + 0.3, HL + (y < 2.5 ? 2.1 : 1.46));
        slab(kit, dark, ...side(-0.004, T), SILL, LINTEL, HL + 1.04, HL + 1.1);                     // Montant de la glace coulissante
        // Phare : couronne, optique (allumée par l'appelant), feu rouge éteint, tampon
        kit.cylinder(dark, 0.27, 0.31, 0.1, s * HEADLAMP.x, HEADLAMP.y, NOSE - 0.02, 28, Math.PI / 2);
        kit.cylinder(inox, 0.23, 0.23, 0.02, s * HEADLAMP.x, HEADLAMP.y, NOSE + 0.03, 28, Math.PI / 2);
        kit.cylinder(RAME.red, 0.1, 0.12, 0.05, s * HEADLAMP.x, HEADLAMP.y - 0.24, NOSE + 0.005, 18, Math.PI / 2);
        kit.cylinder(under, 0.12, 0.14, 0.3, s * 0.88, 0.93, NOSE + 0.02, 14, Math.PI / 2);
        kit.cylinder(inox, 0.36, 0.36, 0.04, s * 0.88, 0.93, NOSE + 0.19, 24, Math.PI / 2);
    }
    kit.box(dark, 0.16, 0.18, 0.4, 0, 0.88, NOSE + 0.02);                                        // Attelage
    kit.tube(under, [[-1.3, 0.62, NOSE - 0.25], [0, 0.56, NOSE + 0.1], [1.3, 0.62, NOSE - 0.25]], 0.05, 8); // Chasse-pierres
    slab(kit, floor, -HW + 0.04, HW - 0.04, F - 0.18, F, HL - 0.04, HL + 2.1);

    // Pare-brise incliné : tout est dessiné dans un repère penché en arrière (le haut recule)
    kit.at(0, 2.68, HL + 1.82, 0, () => {
        const W = HW - 0.1, H = 1.5;
        kit.box(pane, W * 2, H, 0.012, 0, 0, 0);
        for (const s of [-1, 1]) { kit.box(livery, 0.16, H + 0.1, 0.12, s * W, 0, -0.01); kit.box(dark, 0.05, H, 0.03, s * (W - 0.1), 0, 0.02); }
        kit.box(dark, 0.055, H, 0.035, 0, 0, 0.018);
        for (const y of [-H / 2 + 0.03, H / 2 - 0.03]) kit.box(dark, W * 2, 0.07, 0.04, 0, y, 0.015);
        for (const s of [-1, 1]) { kit.tube(dark, [[s * 0.75, -H / 2 + 0.02, 0.05], [s * 0.42, 0.06, 0.05]], 0.011, 6); kit.box(dark, 0.02, 0.62, 0.016, s * 0.4, -0.02, 0.045, 0, 0, s * 0.42); } // Essuie-glaces
    }, -0.54);

    // Toit et casquette : arcs reliés en ruban, de plus en plus bas vers l'avant
    const arc = (z:number, k:number, rise:number, drop:number) => Array.from({ length:19 }, (_, i) => { const t = i / 18 * Math.PI; return new Vector3(-Math.cos(t) * (HW + 0.015) * k, R - 0.02 - drop + Math.pow(Math.sin(t), 0.7) * rise, HL + z); });
    const roof = [arc(0, 1, 0.27, 0), arc(0.95, 1, 0.27, 0), arc(1.32, 0.99, 0.22, 0.05), arc(1.52, 0.965, 0.13, 0.16), arc(1.58, 0.94, 0.03, 0.33), arc(1.42, 0.93, 0, 0.4)];
    kit.add(VertexData.CreateRibbon({ pathArray:roof, uvs:roof.flatMap((path, j) => path.map((_, i) => new Vector2(i / 6, j / 4))), sideOrientation:Mesh.DOUBLESIDE }), livery);
    if( !hollow ) return;

    // Pupitre : capot, casquette, écrans, manipulateurs
    kit.loft(dark, [{ at:[0, F, HL + 1.92], a:1.5, b:0.2, power:7 }, { at:[0, 1.72, HL + 1.92], a:1.55, b:0.26, power:7 }, { at:[0, 1.8, HL + 1.95], a:1.55, b:0.22, power:7 }, { at:[0, 1.98, HL + 2.08], a:1.5, b:0.1, power:6 }], "xz", 36);
    for (const [x, m] of [[-1.15, dial], [-0.62, dial], [0.2, amber]] as const) kit.box(m, 0.34, 0.16, 0.012, x, 1.86, HL + 1.8, 0.62);
    for (let i = 0; i < 7; i++) kit.box(i % 3 ? amber : dial, 0.025, 0.018, 0.02, 0.55 + i * 0.09, 1.8, HL + 1.74, 0.6);
    for (const x of [-1.28, -0.42]) { kit.tube(inox, [[x, 1.74, HL + 1.72], [x, 1.9, HL + 1.62]], 0.012, 8); kit.cylinder(RAME.red, 0.05, 0.05, 0.05, x, 1.91, HL + 1.61, 14); }
    // Siège du conducteur, puis lui : casquette, dos droit, mains sur le pupitre
    kit.at(-0.85, F, HL + 1.12, 0, () => {
        kit.cylinder(under, 0.1, 0.34, 0.36, 0, 0.18, 0, 18);
        kit.loft(velvet, [{ at:[0, 0.36, 0], a:0.24, b:0.23, power:4 }, { at:[0, 0.47, 0], a:0.25, b:0.24, power:4 }, { at:[0, 0.5, 0], a:0.23, b:0.21, power:3.4 }], "xz", 24);
        kit.loft(velvet, [{ at:[0, 0.46, -0.26], a:0.24, b:0.05, power:4 }, { at:[0, 0.95, -0.3], a:0.23, b:0.05, power:3.6 }, { at:[0, 1.0, -0.3], a:0.2, b:0.03, power:3 }], "xz", 24);
        if( options.driver !== false ) person(kit, { face:"roux", coat:uniform(), cap:true }, { seat:0.56, lean:0.06, head:[0, 0.06, 0], curl:[0.7, 0.7],
            arms:[[[-0.27, 0.2, 0.14], [-0.38, 0.22, 0.42]], [[0.27, 0.2, 0.14], [0.36, 0.22, 0.42]]] });
    });
}
let blue:StandardMaterial | null = null;
const uniform = () => blue ??= cloth("driver", "#1d2740", 0.5); // Veste d'uniforme, liseré clair pour se détacher de la nuit
