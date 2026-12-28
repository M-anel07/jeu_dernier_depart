// src/wagon/village_materials.ts
import { Color3, Constants, DynamicTexture, Material, StandardMaterial } from "@babylonjs/core";
import { cracks, createMaterial, makeTexture, speckle, stains, type Ctx } from "./materials.ts";
import { scene } from "./base.ts";

/*
    MATIÈRES DU VILLAGE DE MONTAGNE (inspirées de vraies photos de petites gares) : enduit crème qui
    s'écaille, pierre de taille, tuiles, volets, palissade verte, bandes jaunes et noires, herbe,
    lierre. Tout est dessiné au démarrage dans des canvas : aucune image externe.

    TILE_OF donne, pour chaque matière, la taille réelle (m) couverte par une répétition : les outils
    de build_kit.ts en déduisent les UV, donc rien n'est jamais étiré.
*/

export const TILE_OF = new Map<Material, number>();
type Draw = (ctx:Ctx, size:number, rand:() => number) => void;
interface Look { specular?:number; twoSided?:boolean; emissive?:Color3; color?:Color3 }

function textured(name:string, tile:number, size:number, seed:number, draw:Draw, look:Look = {}):StandardMaterial {
    const material = createMaterial(`village.${name}`, { texture:makeTexture(`village.tex.${name}`, size, seed, draw), ...look });
    TILE_OF.set(material, tile);
    return material;
}
function plain(name:string, hex:string, look:Look & { roughness?:number } = {}):StandardMaterial {
    const material = createMaterial(`village.${name}`, { color:Color3.FromHexString(hex), ...look });
    TILE_OF.set(material, 1);
    return material;
}

/* BRUIT RÉPÉTABLE : valeurs aléatoires posées sur une grille puis lissées, en plusieurs finesses.
   La grille se referme sur elle-même, donc l'image se répète sans couture. Résultat entre 0 et 1. */
const N = 512;
function tileNoise(cells:number, octaves:number, seedValue:number):Float32Array {
    const out = new Float32Array(N * N);
    let state = seedValue, amplitude = 1, total = 0;
    const random = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
    for (let o = 0; o < octaves; o++, cells *= 2, amplitude *= 0.5) {
        const grid = Float32Array.from({ length:cells * cells }, random);
        total += amplitude;
        for (let y = 0; y < N; y++) {
            const gy = y / N * cells, y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
            const top = y0 * cells, low = ((y0 + 1) % cells) * cells;
            for (let x = 0; x < N; x++) {
                const gx = x / N * cells, x0 = Math.floor(gx), x1 = (x0 + 1) % cells, fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
                const u = grid[top + x0] + (grid[top + x1] - grid[top + x0]) * sx, v = grid[low + x0] + (grid[low + x1] - grid[low + x0]) * sx;
                out[y * N + x] += (u + (v - u) * sy) * amplitude;
            }
        }
    }
    return out.map(value => value / total);
}
const BROAD = tileNoise(4, 6, 4711), FINE = tileNoise(32, 4, 977); // Grandes nuances ; grain serré
const at = (field:Float32Array, x:number, y:number) => field[((y % N + N) % N) * N + (x % N + N) % N];
const smooth = (low:number, high:number, v:number) => { const t = Math.min(1, Math.max(0, (v - low) / (high - low))); return t * t * (3 - 2 * t); };
const rgb = (hex:string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

/* ENDUIT : teinte nuagée, coulures, humidité, et plaques arrachées qui laissent voir la pierre.
   La plaque a une épaisseur : ombre sous son bord haut, arête claire sur son bord bas. */
function plaster(base:string, patch:string):Draw {
    const wall = rgb(base), under = rgb(patch);
    return (ctx, size, rand) => {
        const image = ctx.createImageData(size, size), ox = Math.floor(rand() * N), oy = Math.floor(rand() * N);
        const torn = (x:number, y:number) => at(BROAD, x + ox + 190, y + oy + 77) * 0.82 + at(FINE, x + oy, y + ox) * 0.18;
        const bare = (x:number, y:number) => smooth(0.59, 0.622, torn(x, y)); // 0 : enduit, 1 : pierre à nu, bord adouci
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const cloud = at(BROAD, x + ox, y + oy), grain = at(FINE, x + ox, y + oy);
            // Coulures : même colonne, étirées en hauteur
            const streak = smooth(0.52, 0.75, at(FINE, x + ox, Math.floor(y / 14) + oy)) * smooth(0.45, 0.7, at(BROAD, x + oy, Math.floor(y / 3) + ox));
            const damp = smooth(0.52, 0.72, at(BROAD, x + ox + 300, y + oy + 260));
            const open = bare(x, y);
            const lit = 0.72 + cloud * 0.42 + (grain - 0.5) * 0.24;
            let k = (0.6 + grain * 0.7) * open + lit * (1 - streak * 0.3) * (1 - damp * 0.32) * (1 - open);
            k *= 1 - 0.6 * open * (1 - bare(x, y - 5));           // Ombre portée par l'épaisseur de l'enduit
            k *= 1 + 0.24 * (1 - open) * bare(x, y - 3);          // Arête éclairée
            const tone = wall.map((c, n) => c + (under[n] - c) * open), i = (y * size + x) * 4;
            image.data[i]     = tone[0] * k * (1 - damp * 0.1);
            image.data[i + 1] = tone[1] * k;
            image.data[i + 2] = tone[2] * k * (1 - damp * 0.08);
            image.data[i + 3] = 255;
        }
        ctx.putImageData(image, 0, 0);
        cracks(ctx, size, rand, 3);
    };
}
/* PIERRE : assises irrégulières ; `rows` rangées, joints sombres, arête claire en haut de chaque bloc */
function masonry(rows:number, tone:[number, number, number], joint:string, moss:number):Draw {
    return (ctx, size, rand) => {
        ctx.fillStyle = joint;
        ctx.fillRect(0, 0, size, size);
        const h = size / rows;
        for (let row = 0; row < rows; row++) {
            let x = 0;
            while (x < size - 1) {
                const w = Math.min(size - x, h * (0.9 + rand() * 1.5)), k = 0.72 + rand() * 0.42;
                const last = size - x - w < h * 0.6 ? size - x : w; // Le dernier bloc rejoint le bord : la texture se répète
                ctx.fillStyle = `rgb(${tone[0] * k}, ${tone[1] * k}, ${tone[2] * k})`;
                ctx.beginPath();
                ctx.roundRect(x + 2, row * h + 2, last - 4, h - 4, h * 0.12);
                ctx.fill();
                ctx.fillStyle = "rgba(255,248,226,0.13)";
                ctx.fillRect(x + 5, row * h + 3, last - 10, 2);
                ctx.fillStyle = "rgba(0,0,0,0.22)";
                ctx.fillRect(x + 5, row * h + h - 6, last - 10, 3);
                x += last;
            }
        }
        speckle(ctx, size, rand, 9000, 2, "#d8cfba", "#15130f", 0.28);
        stains(ctx, size, rand, moss, "rgba(46,60,32,1)");
    };
}
/* TUILES : rangs décalés, chacun avec son ombre portée ; quelques manques */
const tiles:Draw = (ctx, size, rand) => {
    ctx.fillStyle = "#1d1512";
    ctx.fillRect(0, 0, size, size);
    const n = 12, s = size / n;
    for (let row = 0; row < n; row++) for (let col = -1; col <= n; col++) {
        if( rand() < 0.03 ) continue;
        const k = 0.65 + rand() * 0.5, x = col * s + (row % 2) * s / 2;
        ctx.fillStyle = `rgb(${104 * k}, ${62 * k}, ${46 * k})`;
        ctx.beginPath();
        ctx.roundRect(x + 1, row * s, s - 2, s * 0.96, [0, 0, s * 0.4, s * 0.4]);
        ctx.fill();
        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.fillRect(x + 1, row * s, s - 2, s * 0.2);
    }
    stains(ctx, size, rand, 10, "rgba(48,60,34,1)"); // Mousse
    speckle(ctx, size, rand, 4000, 2, "#a08a78", "#0c0806", 0.3);
};
/* PLANCHES verticales (portes, planchers) */
function boards(base:[number, number, number], count:number):Draw {
    return (ctx, size, rand) => {
        const w = size / count;
        for (let i = 0; i < count; i++) {
            const k = 0.7 + rand() * 0.5;
            ctx.fillStyle = `rgb(${base[0] * k}, ${base[1] * k}, ${base[2] * k})`;
            ctx.fillRect(i * w, 0, w, size);
            for (let g = 0; g < 22; g++) { // Veines du bois
                ctx.fillStyle = `rgba(${rand() < 0.5 ? "0,0,0" : "255,235,200"}, ${0.04 + rand() * 0.1})`;
                ctx.fillRect(i * w + rand() * w, rand() * size * 0.4, 1 + rand() * 2, size * (0.3 + rand() * 0.7));
            }
            ctx.fillStyle = "rgba(0,0,0,0.6)";
            ctx.fillRect(i * w, 0, 3, size);
        }
        stains(ctx, size, rand, 5, "rgba(20,16,12,1)");
    };
}
/* VOLETS à lames horizontales, peinture passée */
function louvres(base:[number, number, number]):Draw {
    return (ctx, size, rand) => {
        const n = 16, s = size / n;
        for (let i = 0; i < n; i++) {
            const g = ctx.createLinearGradient(0, i * s, 0, (i + 1) * s);
            g.addColorStop(0, `rgb(${base.map(c => c * 1.15).join(",")})`);
            g.addColorStop(0.75, `rgb(${base.map(c => c * 0.75).join(",")})`);
            g.addColorStop(1, "rgb(12,12,12)");
            ctx.fillStyle = g;
            ctx.fillRect(0, i * s, size, s);
        }
        ctx.fillStyle = `rgb(${base.join(",")})`; // Cadre
        for (const [x, y, w, h] of [[0, 0, 0.12, 1], [0.88, 0, 0.12, 1], [0, 0, 1, 0.06], [0, 0.94, 1, 0.06], [0, 0.48, 1, 0.05]]) ctx.fillRect(x * size, y * size, w * size, h * size);
        for (let i = 0; i < 60; i++) { // Peinture écaillée
            ctx.fillStyle = "rgba(128,108,82,0.75)";
            ctx.fillRect(rand() * size, rand() * size, 2 + rand() * 9, 2 + rand() * 5);
        }
    };
}

/* FEUILLAGES découpés : le fond reste transparent, seul le dessin est affiché (alpha test) */
function foliage(name:string, width:number, height:number, draw:(ctx:Ctx, w:number, h:number) => void, glow:number):StandardMaterial {
    const texture = new DynamicTexture(`village.tex.${name}`, { width, height }, scene, true);
    const ctx = texture.getContext() as unknown as Ctx;
    ctx.clearRect(0, 0, width, height);
    draw(ctx, width, height);
    texture.update();
    texture.hasAlpha = true;
    const material = createMaterial(`village.${name}`, { texture, specular:0, twoSided:true });
    material.emissiveColor    = new Color3(glow * 0.7, glow, glow * 0.5); // Légère clarté propre : lisible sous la lune
    material.transparencyMode = Material.MATERIAL_ALPHATEST;
    material.alphaCutOff      = 0.35;
    material.useAlphaFromDiffuseTexture = true; // Sans cela, Babylon teste l'alpha du matériau et non celui de l'image (carrés noirs)
    TILE_OF.set(material, 1);
    return material;
}
let seed = 77;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

function blades(ctx:Ctx, w:number, h:number, dry:number):void {
    for (let i = 0; i < 58; i++) {
        const x = w * (0.12 + rnd() * 0.76), top = h * (0.04 + rnd() * 0.55), lean = (rnd() - 0.5) * w * 0.42;
        const old = rnd() < dry, k = 0.55 + rnd() * 0.6;
        ctx.fillStyle = old ? `rgb(${150 * k}, ${128 * k}, ${72 * k})` : `rgb(${74 * k}, ${112 * k}, ${46 * k})`;
        const b = w * (0.008 + rnd() * 0.011);
        ctx.beginPath(); // Un brin : large au pied, pointu, courbé
        ctx.moveTo(x - b, h);
        ctx.quadraticCurveTo(x - b, (h + top) / 2, x + lean, top);
        ctx.quadraticCurveTo(x + b * 1.4, (h + top) / 2, x + b, h);
        ctx.fill();
    }
}
function leaf(ctx:Ctx, x:number, y:number, r:number, a:number, color:string):void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = color;
    ctx.beginPath(); // Feuille à trois pointes (lierre, platane)
    ctx.moveTo(0, -r);
    for (const [px, py] of [[0.35, -0.3], [1, -0.25], [0.5, 0.2], [0.55, 0.8], [0, 0.5], [-0.55, 0.8], [-0.5, 0.2], [-1, -0.25], [-0.35, -0.3]]) ctx.lineTo(px * r, py * r);
    ctx.fill();
    ctx.restore();
}

export const VM = {
    cream    : textured("cream",   5, 512, 501, plaster("#b9a986", "#7d705a")),
    ochre    : textured("ochre",   5, 512, 502, plaster("#a5835c", "#75634c")),
    pale     : textured("pale",    5, 512, 503, plaster("#a7a698", "#6f6a5f")),
    rose     : textured("rose",    5, 512, 504, plaster("#a0776a", "#6d5a50")),
    stone    : textured("stone",   2.4, 512, 511, masonry(8, [142, 132, 114], "#2c2820", 4)),
    rubble   : textured("rubble",  3,   512, 512, masonry(13, [112, 110, 104], "#1e1d1a", 9)),
    ashlar   : textured("ashlar",  1.6, 256, 513, masonry(3, [156, 146, 126], "#4b4436", 2), { specular:0.08 }),
    brick    : textured("brick",   1.5, 512, 515, (ctx, size, rand) => { // Brique d'atelier : appareil régulier, joints creux, suie
        const rows = 18, h = size / rows, w = size / 6;
        ctx.fillStyle = "#2b2622"; ctx.fillRect(0, 0, size, size);
        for (let row = 0; row < rows; row++) for (let col = -1; col < 7; col++) {
            const k = 0.62 + rand() * 0.45, burnt = rand() < 0.12 ? 0.6 : 1;
            for (const wrap of [0, size]) { // La brique coupée par le bord droit se retrouve à gauche
                ctx.fillStyle = `rgb(${126 * k * burnt}, ${70 * k * burnt}, ${52 * k * burnt})`;
                const x = col * w + (row % 2) * w / 2;
                if( col === 6 && wrap ) continue;
                ctx.fillRect(x + 1.5, row * h + 1.5, w - 3.5, h - 3.5);
            }
            ctx.fillStyle = "rgba(255,226,200,0.10)"; ctx.fillRect(col * w + (row % 2) * w / 2 + 3, row * h + 2, w - 7, 2);
        }
        speckle(ctx, size, rand, 12000, 2, "#c9a58c", "#120c09", 0.3);
        stains(ctx, size, rand, 9, "rgba(18,14,12,0.9)");
        for (let i = 0; i < 16; i++) { const x = rand() * size, y = rand() * size, g = ctx.createLinearGradient(0, y, 0, y + 150); g.addColorStop(0, "rgba(214,206,190,0.22)"); g.addColorStop(1, "rgba(214,206,190,0)"); ctx.fillStyle = g; ctx.fillRect(x, y, 3 + rand() * 10, 150); } // Salpêtre
    }),
    vault    : textured("vault",   3.2, 512, 516, (ctx, size, rand) => { // Voûte du tunnel : pierre noircie par la suie, coulures de calcaire
        masonry(9, [104, 97, 86], "#14120f", 5)(ctx, size, rand);
        for (let i = 0; i < 26; i++) { ctx.fillStyle = `rgba(6,6,7,${0.1 + rand() * 0.16})`; ctx.beginPath(); ctx.ellipse(rand() * size, rand() * size, 30 + rand() * 90, 14 + rand() * 40, 0, 0, 6.3); ctx.fill(); }
        for (let i = 0; i < 12; i++) { const y = rand() * size, x = rand() * size, l = 60 + rand() * 200, g = ctx.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, "rgba(226,220,204,0)"); g.addColorStop(0.25, "rgba(226,220,204,0.34)"); g.addColorStop(1, "rgba(226,220,204,0)"); ctx.fillStyle = g; ctx.fillRect(x, y, 2 + rand() * 9, l); }
        cracks(ctx, size, rand, 5);
    }, { twoSided:true, specular:0.12 }),
    cement   : textured("cement",  4.5, 512, 517, (ctx, size, rand) => { // Sol d'atelier : ciment lissé, joints, huile, poussière
        ctx.fillStyle = "#6f6a62"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 16000, 2, "#a29b8e", "#2a2723", 0.26);
        stains(ctx, size, rand, 10, "rgba(26,21,17,0.85)");
        stains(ctx, size, rand, 5, "rgba(120,92,58,0.5)");
        cracks(ctx, size, rand, 5);
        ctx.strokeStyle = "rgba(14,12,10,0.7)"; ctx.lineWidth = 4;
        for (const at of [size * 0.25, size * 0.75]) { ctx.beginPath(); ctx.moveTo(at, 0); ctx.lineTo(at, size); ctx.moveTo(0, at); ctx.lineTo(size, at); ctx.stroke(); }
    }, { specular:0.16 }),
    cobble   : textured("cobble",  2,   512, 514, masonry(14, [92, 92, 96], "#191a1a", 6), { specular:0.18 }),
    tiles    : textured("tiles",   2.6, 512, 521, tiles),
    slate    : textured("slate",   2.6, 512, 522, (ctx, size, rand) => {
        tiles(ctx, size, rand);
        ctx.globalCompositeOperation = "saturation"; ctx.fillStyle = "#777"; ctx.fillRect(0, 0, size, size);
        ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = "rgba(52,64,84,0.35)"; ctx.fillRect(0, 0, size, size);
    }, { specular:0.2 }),
    planks   : textured("planks",  1.6, 512, 531, boards([92, 70, 48], 8)),
    larch    : textured("larch",   1.8, 512, 534, boards([112, 74, 44], 9)),   // Mélèze des chalets, bruni par le soleil
    snow     : textured("snow",    3,   256, 535, (ctx, size, rand) => {        // Vieille neige : bleutée, un peu sale
        ctx.fillStyle = "#b9c4d6"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 5000, 3, "#e6edf8", "#7f8ba2", 0.3);
        stains(ctx, size, rand, 4, "rgba(96,104,122,1)");
    }, { specular:0.12 }),
    oak      : textured("oak",     1.2, 256, 532, boards([74, 40, 26], 6), { specular:0.12 }),
    beam     : textured("beam",    1,   256, 533, boards([64, 50, 38], 2)),
    shutterBlue : textured("shutterBlue",  1, 256, 541, louvres([86, 104, 116])),
    shutterRed  : textured("shutterRed",   1, 256, 543, louvres([122, 44, 34])),
    shutterGreen: textured("shutterGreen", 1, 256, 542, louvres([58, 80, 62])),
    asphalt  : textured("asphalt", 3.4, 512, 551, (ctx, size, rand) => {
        ctx.fillStyle = "#3e4146"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 16000, 2, "#8d9097", "#121316", 0.42);
        stains(ctx, size, rand, 5, "rgba(14,16,20,1)");
        cracks(ctx, size, rand, 9);
        stains(ctx, size, rand, 3, "rgba(56,68,36,1)");
    }, { specular:0.1 }),
    earth    : textured("earth", 5, 512, 552, (ctx, size, rand) => { // Pré : terre, herbe couchée, feuilles mortes
        ctx.fillStyle = "#2b3220"; ctx.fillRect(0, 0, size, size);
        stains(ctx, size, rand, 12, "rgba(52,44,30,1)");
        for (let i = 0; i < 11000; i++) {
            const x = rand() * size, y = rand() * size, g = 44 + rand() * 62;
            ctx.strokeStyle = rand() < 0.18 ? `rgba(${g * 1.35}, ${g * 1.1}, ${g * 0.6}, 0.7)` : `rgba(${g * 0.66}, ${g}, ${g * 0.42}, 0.75)`;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rand() - 0.5) * 9, y - 3 - rand() * 9); ctx.stroke();
        }
        for (let i = 0; i < 90; i++) leaf(ctx, rand() * size, rand() * size, 3 + rand() * 5, rand() * 6, `rgba(${118 + rand() * 60}, ${74 + rand() * 30}, 34, 0.85)`);
    }),
    corrugated: textured("corrugated", 1.2, 256, 561, (ctx, size, rand) => { // Palissade de tôle verte
        for (let x = 0; x < size; x++) {
            const k = 0.62 + 0.38 * Math.sin(x / size * Math.PI * 2 * 8);
            ctx.fillStyle = `rgb(${34 * k + 10}, ${72 * k + 14}, ${54 * k + 12})`;
            ctx.fillRect(x, 0, 1, size);
        }
        stains(ctx, size, rand, 4, "rgba(84,50,24,1)");
        speckle(ctx, size, rand, 1500, 2, "#5f8a74", "#08120d", 0.3);
    }, { specular:0.16 }),
    chevron  : textured("chevron", 1.6, 256, 562, (ctx, size, rand) => { // Bandes jaunes et noires du bord de quai
        ctx.fillStyle = "#26251f"; ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = "#c08a26";
        for (let k = -1; k < 2; k++) { // Diagonale raccordée aux quatre bords
            ctx.beginPath();
            for (const [x, y] of [[k, 0], [k + 0.5, 0], [k + 1.5, 1], [k + 1, 1]]) ctx.lineTo(x * size, y * size);
            ctx.fill();
        }
        speckle(ctx, size, rand, 5000, 3.5, "#8a867a", "#1a1916", 0.65);
        cracks(ctx, size, rand, 6);
    }),
    slabs    : textured("slabs", 2.4, 512, 563, (ctx, size, rand) => { // Dalles du passage à niveau, boulonnées
        ctx.fillStyle = "#77746b"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 14000, 2.2, "#b7b3a6", "#2b2a26", 0.42);
        cracks(ctx, size, rand, 9);
        ctx.fillStyle = "#1b1c1a";
        ctx.fillRect(0, 0, size, 7); ctx.fillRect(size / 2, 0, 5, size);
        for (const x of [0.08, 0.42, 0.58, 0.92]) for (const y of [0.2, 0.8]) {
            ctx.beginPath(); ctx.arc(x * size, y * size, 10, 0, Math.PI * 2); ctx.fill();
        }
    }),
    iron     : plain("iron", "#22282b", { specular:0.35 }),
    rust     : plain("rust", "#5a3622", { specular:0.12 }),
    rail     : plain("rail", "#6b4a38", { specular:0.4, roughness:48 }), // Acier rouillé des rails abandonnés
    mast     : plain("mast", "#6d7072", { specular:0.2 }),               // Acier galvanisé des poteaux
    dark     : plain("dark", "#08090c", { specular:0.5, roughness:90 }),
    lit      : plain("lit", "#000000", { emissive:new Color3(1.05, 0.62, 0.24) }),
    paint    : plain("paint", "#a9a99f", { specular:0.4, roughness:70 }), // Carrosserie blanche poussiéreuse
    rubber   : plain("rubber", "#0d0d0e"),
    cloth    : plain("cloth", "#7d2f2a"),
    magenta  : plain("magenta", "#000000", { emissive:new Color3(1.7, 0.25, 1.5) }),
    grass    : foliage("grass", 256, 256, (ctx, w, h) => blades(ctx, w, h, 0.24), 0.05),
    grassDry : foliage("grassDry", 256, 256, (ctx, w, h) => blades(ctx, w, h, 0.8), 0.05),
    ivy      : foliage("ivy", 512, 512, (ctx, w, h) => {
        for (let i = 0; i < 1500; i++) { // Dense au milieu et en bas, en franges sur les bords
            const x = rnd(), y = rnd();
            if( rnd() > 1.35 - Math.abs(x - 0.5) * 2.1 - (1 - y) * 0.75 ) continue;
            const k = 0.45 + rnd() * 0.75;
            leaf(ctx, x * w, y * h, 7 + rnd() * 8, rnd() * 6.3, `rgb(${42 * k}, ${84 * k}, ${38 * k})`);
        }
    }, 0.035),
    leaves   : foliage("leaves", 512, 512, (ctx, w, h) => { // Rameaux de platane en automne
        for (let i = 0; i < 300; i++) {
            const a = rnd() * 6.3, d = Math.sqrt(rnd()) * 0.47, k = 0.55 + rnd() * 0.6;
            leaf(ctx, w * (0.5 + Math.cos(a) * d), h * (0.5 + Math.sin(a) * d), 9 + rnd() * 11, rnd() * 6.3, `rgb(${152 * k}, ${88 * k}, ${42 * k})`);
        }
    }, 0.04),
    needles  : foliage("needles", 512, 512, (ctx, w, h) => { // Sapin vu de face : branches tombantes
        ctx.fillStyle = "#1d1711"; ctx.fillRect(w * 0.485, h * 0.1, w * 0.03, h * 0.9);
        for (let i = 0; i < 1900; i++) {
            const y = Math.pow(rnd(), 0.8), half = 0.03 + y * 0.42 * (0.72 + 0.28 * Math.sin(y * 46)), x = (rnd() * 2 - 1) * half, k = 0.35 + rnd() * 0.75;
            ctx.strokeStyle = `rgb(${40 * k}, ${76 * k}, ${54 * k})`;
            ctx.lineWidth   = 2 + rnd() * 3;
            const px = w * (0.5 + x), py = h * (0.03 + y * 0.88);
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.sign(x) * (8 + rnd() * 16), py + 6 + rnd() * 15); ctx.stroke();
        }
    }, 0.02),
};
VM.lit.disableLighting = VM.magenta.disableLighting = true;

/* BRUME : nappes douces au fond de la vallée et au ras des prés (transparence réelle, sans écriture de profondeur) */
export function mistMaterial(name:string, hex:string, alpha:number):StandardMaterial {
    const texture = new DynamicTexture(`${name}.tex`, { width:512, height:512 }, scene, true);
    const ctx = texture.getContext() as unknown as Ctx;
    ctx.clearRect(0, 0, 512, 512);
    for (let i = 0; i < 60; i++) {
        const a = rnd() * 6.3, d = Math.sqrt(rnd()) * 150, r = 40 + rnd() * 90, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, "rgba(255,255,255,0.11)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    texture.update();
    texture.hasAlpha = true;
    const material = new StandardMaterial(name, scene);
    material.disableLighting   = true;
    material.emissiveColor     = Color3.FromHexString(hex);
    material.opacityTexture    = texture;
    material.alpha             = alpha;
    material.backFaceCulling   = false;
    material.disableDepthWrite = true;
    material.fogEnabled        = false;
    material.alphaMode         = Constants.ALPHA_COMBINE;
    return material;
}
