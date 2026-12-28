// src/wagon/relief.ts
import { Constants, DynamicTexture, RawTexture, StandardMaterial, Texture, type BaseTexture } from "@babylonjs/core";
import { scene } from "./base.ts";
import { seededRandom, type Ctx } from "./materials.ts";

/*
    LE RELIEF DES MATIÈRES. Une texture de couleur seule donne un mur parfaitement lisse : la lumière y
    glisse sans rien accrocher. On ajoute donc, à toutes les matières éclairées, deux choses :

      1. une carte de NORMALES déduite de la texture de couleur. On lit sa luminosité comme une hauteur
         (joints et fissures sombres = creux, arêtes claires = bosses) et on en prend la pente :
             normale ≈ (hauteur à gauche − à droite, hauteur en bas − en haut, constante)
      2. un GRAIN fin commun (detailMap de Babylon), répété serré : rugosité du crépi, poussière, micro-rayures.
         Il reste visible quand on a le nez sur le mur, là où la texture de couleur devient floue.

    applyRelief() se rappelle sans risque : une matière déjà traitée est ignorée (les décors des souvenirs
    ne sont construits qu'au dernier moment).
*/

const bumps = new Map<BaseTexture, Texture>(); // Une carte par texture de couleur, partagée
const done  = new WeakSet<StandardMaterial>();

/** Carte de normales d'une texture dessinée dans un canvas. */
function bumpOf(texture:DynamicTexture, strength:number):Texture {
    const known = bumps.get(texture);
    if( known ) return known;
    const { width, height } = texture.getSize(), source = (texture.getContext() as unknown as Ctx).getImageData(0, 0, width, height).data;
    const level = new Float32Array(width * height);
    for (let i = 0; i < level.length; i++) level[i] = source[i * 4] * 0.3 + source[i * 4 + 1] * 0.59 + source[i * 4 + 2] * 0.11;
    const map = new DynamicTexture(`${texture.name}.bump`, { width, height }, scene, true), ctx = map.getContext() as unknown as Ctx;
    const image = ctx.createImageData(width, height), out = image.data;
    for (let y = 0; y < height; y++) {
        const row = y * width, above = ((y + height - 1) % height) * width, below = ((y + 1) % height) * width; // Bords repliés : la carte se répète aussi
        for (let x = 0; x < width; x++) {
            const left = (x + width - 1) % width, right = (x + 1) % width;
            const dx = (level[row + left] - level[row + right]) * strength, dy = (level[below + x] - level[above + x]) * strength;
            const n = 127 / Math.sqrt(dx * dx + dy * dy + 1), i = (row + x) * 4;
            out[i] = 128 + dx * n; out[i + 1] = 128 + dy * n; out[i + 2] = 128 + n; out[i + 3] = 255;
        }
    }
    ctx.putImageData(image, 0, 0);
    map.update();
    map.wrapU = texture.wrapU; map.wrapV = texture.wrapV;
    map.uScale = texture.uScale; map.vScale = texture.vScale; map.uOffset = texture.uOffset; map.vOffset = texture.vOffset;
    map.anisotropicFilteringLevel = 4;
    bumps.set(texture, map);
    return map;
}

/* GRAIN COMMUN : R = nuance, G et A = pente, B = rugosité (format attendu par detailMap) */
function grain():RawTexture {
    const N = 256, rand = seededRandom(4242), level = new Float32Array(N * N);
    // Bruit sur des grilles de plus en plus fines, repliées sur elles-mêmes
    for (const [cells, weight] of [[16, 0.5], [48, 0.7], [128, 0.8]]) {
        const lattice = Float32Array.from({ length:cells * cells }, rand);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const gx = x / N * cells, gy = y / N * cells, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
            const at = (i:number, j:number) => lattice[((y0 + j) % cells) * cells + (x0 + i) % cells];
            level[y * N + x] += weight * ((at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy);
        }
    }
    for (let i = 0; i < 90; i++) { // Micro-rayures et piqûres
        let x = rand() * N, y = rand() * N;
        const a = rand() * 6.29, length = 4 + rand() * 30, depth = 0.25 + rand() * 0.4;
        for (let k = 0; k < length; k++) { level[(Math.floor(y) & 255) * N + (Math.floor(x) & 255)] -= depth; x += Math.cos(a); y += Math.sin(a); }
    }
    const data = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const at = (i:number, j:number) => level[((y + j) & 255) * N + ((x + i) & 255)], o = (y * N + x) * 4;
        data[o]     = Math.max(0, Math.min(255, 128 + (at(0, 0) - 1) * 120));
        data[o + 1] = Math.max(0, Math.min(255, 128 + (at(0, -1) - at(0, 1)) * 190));
        data[o + 2] = 128;
        data[o + 3] = Math.max(0, Math.min(255, 128 + (at(-1, 0) - at(1, 0)) * 190));
    }
    const texture = RawTexture.CreateRGBATexture(data, N, N, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE, Constants.TEXTURETYPE_UNSIGNED_BYTE);
    texture.name  = "relief.grain";
    texture.wrapU = texture.wrapV = Texture.WRAP_ADDRESSMODE;
    texture.uScale = texture.vScale = 4;
    texture.anisotropicFilteringLevel = 4;
    return texture;
}
const GRAIN = grain();

// Matières qui doivent rester lisses (peau, verre, ciel) et force du relief selon la matière
const SMOOTH = /sky|mist|glass|pane|skin|face|eye|hand|halo|moon|ridge|shadow|figure|water|neon|lamp|spray/i;
const STRENGTH:[RegExp, number][] = [[/ashlar|stone|rubble|cobble|tiles|slate/i, 0.034], [/larch|planks|oak|beam|shutter/i, 0.03], [/velvet|curtain|cover|cloth/i, 0.02], [/livery|steel|metal|panel/i, 0.018]];

export function applyRelief():void {
    for (const material of scene.materials) {
        if( !(material instanceof StandardMaterial) || done.has(material) ) continue;
        done.add(material);
        const color = material.diffuseTexture;
        if( material.disableLighting || material.alpha < 1 || material.opacityTexture || color?.hasAlpha || SMOOTH.test(material.name) ) continue;
        if( color instanceof DynamicTexture && !material.bumpTexture && !material.name.endsWith(".material") && color.getSize().width >= 128 ) {
            material.bumpTexture = bumpOf(color, STRENGTH.find(([test]) => test.test(material.name))?.[1] ?? 0.024);
        }
        material.detailMap.texture           = GRAIN;
        material.detailMap.diffuseBlendLevel = 0.32;
        material.detailMap.bumpLevel         = 0.75;
        material.detailMap.isEnabled         = true;
    }
}
