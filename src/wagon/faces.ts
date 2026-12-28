// src/wagon/faces.ts
import { Matrix, VertexData } from "@babylonjs/core";
import { loft, type Ring } from "./build_kit.ts";
import { seededRandom } from "./materials.ts";

/*
    LES VISAGES DU JEU, modelés en 3D (aucune photo, aucune image externe).

    Chaque personnage est une fiche de CHARACTERS : teint, cheveux, barbe, âge, lunettes, manteau...
    headParts() en fait une tête en volume :
      - un crâne tendu entre des anneaux (loft), dont les sommets sont poussés ou creusés pour sculpter
        le nez, les arcades, les orbites, les pommettes, les lèvres et le menton ;
      - de vrais yeux (globe, iris, pupille) sous des paupières, des sourcils, des oreilles ;
      - des cheveux et une barbe obtenus en gonflant la peau du crâne à partir de leur ligne de
        naissance : ils épousent la tête au lieu d'être posés dessus.

    Ces têtes servent partout, pour que tout soit raccord :
      - dans les souvenirs, sur le corps des personnages (people.ts) ;
      - sur les affiches, les avis et le mur de l'équipe : portrait() les PHOTOGRAPHIE avec un petit
        moteur de rendu écrit ici (triangles, tampon de profondeur, éclairage), sans attendre la carte
        graphique. drawFace() colle ce portrait dans un canvas, vieilli comme un tirage papier.
    La peau est celle des mains du joueur (même teinte, même grain).

    Repère : centre du visage à l'origine, regard vers +Z, mètres.
*/

type Ctx = CanvasRenderingContext2D;
type RGB = [r:number, g:number, b:number];
export type HairStyle = "short" | "long" | "bun" | "bald" | "fringe";

export interface Character {
    skin:string; hair:string; style:HairStyle; coat:string;
    eyes?:string; beard?:number; moustache?:boolean; age?:number; glasses?:boolean; cap?:boolean;
    wide?:number; jaw?:number; nose?:number; size?:number; yaw?:number; tilt?:number; lips?:string; smile?:number;
}

export const CHARACTERS = {
    // Équipe du dépôt (gilets et vestes de travail)
    garnier :{ skin:"#b98a70", hair:"#8b8882", style:"short", coat:"#39465a", moustache:true, age:0.8, wide:0.08, jaw:1.12, yaw:0.16 },
    okafor  :{ skin:"#5d3b2a", hair:"#15100e", style:"bun",   coat:"#7a4a1c", eyes:"#2a1810", yaw:-0.12, lips:"#5a2f28", smile:0.6 },
    lefevre :{ skin:"#c09478", hair:"#4a3222", style:"short", coat:"#39465a", glasses:true, age:0.35, jaw:0.95, yaw:0.1 },
    haddad  :{ skin:"#9a6d4e", hair:"#17120f", style:"short", coat:"#7a4a1c", beard:1, eyes:"#2b1a10", age:0.3, jaw:1.06, yaw:-0.18 },
    bernard :{ skin:"#c79a80", hair:"#7a3b20", style:"bun",   coat:"#7d1f1c", eyes:"#4d6a52", age:0.35, jaw:0.9, yaw:0.12 },
    moreau  :{ skin:"#cfa285", hair:"#b08d54", style:"long",  coat:"#39465a", eyes:"#4c6a86", jaw:0.9, yaw:-0.1, smile:0.4 },
    petit   :{ skin:"#c39a7e", hair:"#6d4e30", style:"fringe", coat:"#7a4a1c", jaw:0.98, yaw:0.2, tilt:0.05, smile:0.7 },
    roux    :{ skin:"#cc9c82", hair:"#9c4a1c", style:"short", coat:"#39465a", beard:0.6, eyes:"#4c6a86", wide:0.06, jaw:1.08, yaw:-0.14 },
    guard   :{ skin:"#bf9076", hair:"#6e6a64", style:"short", coat:"#1f2b45", moustache:true, cap:true, age:0.65, wide:0.05, jaw:1.05, eyes:"#3f5468", yaw:0.1 }, // Le contrôleur, à bord ce soir-là
    // Voyageurs du 8 novembre 2024
    vasseur :{ skin:"#c39c86", hair:"#b4b0a8", style:"bun",   coat:"#4a3a4e", glasses:true, age:1, jaw:0.92, yaw:0.1 },
    dubois  :{ skin:"#bd8d72", hair:"#5b4a3c", style:"bald",  coat:"#3b3a36", moustache:true, age:0.7, wide:0.1, jaw:1.1, yaw:-0.12 },
    fontaine:{ skin:"#b98c70", hair:"#241812", style:"long",  coat:"#6b3a34", eyes:"#3b2415", jaw:0.88, yaw:0.16, smile:0.8 },
    marchand:{ skin:"#c49a84", hair:"#cfcbc2", style:"bald",  coat:"#3f4a3c", beard:0.5, age:1, yaw:-0.08 },
    perrin  :{ skin:"#b5876a", hair:"#1c1512", style:"fringe", coat:"#2f4a5a", eyes:"#3b2415", jaw:0.98, yaw:0.14, smile:0.5 },
    lemaire :{ skin:"#d0a68c", hair:"#c09a5c", style:"bun",   coat:"#5a4a2c", eyes:"#55708a", age:0.4, jaw:0.9, yaw:-0.16 },
    // Avis de recherche de 2026 et village
    camille :{ skin:"#c4967a", hair:"#50301e", style:"long",  coat:"#8a3a2c", eyes:"#5a6b3c", jaw:0.88, yaw:-0.12, tilt:0.06, smile:0.9 },
    theo    :{ skin:"#c79a80", hair:"#5a3a22", style:"fringe", coat:"#8a4f1c", eyes:"#4a3018", jaw:0.94, yaw:0.1, tilt:-0.05, smile:0.6 },
    child   :{ skin:"#cfa288", hair:"#5a3a22", style:"fringe", coat:"#b0641c", eyes:"#4a3018", jaw:0.86, wide:0.09, nose:0.65, size:0.86, yaw:0.1, tilt:-0.06, smile:1 },
    unknown :{ skin:"#a07359", hair:"#2a1d15", style:"short", coat:"#6b3314", eyes:"#3b2415", lips:"#6b3a30", age:0.2, yaw:0 }, // Le voyageur : peau et manche du joueur (hands.ts)
    mother  :{ skin:"#c49a80", hair:"#5a3a22", style:"bun",   coat:"#4f5f4a", eyes:"#4a3018", age:0.3, jaw:0.9, yaw:-0.14, tilt:0.05, smile:0.7 },
    mayor   :{ skin:"#c0907a", hair:"#a8a49a", style:"bald",  coat:"#23262e", moustache:true, glasses:true, age:0.9, wide:0.14, jaw:1.14, yaw:0.08 },
    baker   :{ skin:"#c8987c", hair:"#6b4a30", style:"short", coat:"#cfc6b2", beard:0.7, age:0.5, wide:0.16, jaw:1.16, yaw:-0.1, smile:0.8 },
} satisfies Record<string, Character>;
export type FaceId = keyof typeof CHARACTERS;

/* ===================== GÉOMÉTRIE ===================== */
const smooth = (a:number, b:number, x:number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bump   = (x:number, y:number, cx:number, cy:number, rx:number, ry:number) => Math.exp(-((x - cx) ** 2 / (rx * rx) + (y - cy) ** 2 / (ry * ry)));
const both   = (x:number, y:number, cx:number, cy:number, rx:number, ry:number) => bump(Math.abs(x), y, cx, cy, rx, ry); // Des deux côtés

// Profil du crâne : hauteur, demi-largeur, demi-profondeur, avancée
const PROFILE:[y:number, a:number, b:number, z:number][] = [
    [-0.13, 0.024, 0.026, 0.05], [-0.122, 0.042, 0.046, 0.038], [-0.104, 0.054, 0.066, 0.024], [-0.076, 0.063, 0.082, 0.01], [-0.045, 0.069, 0.09, 0.003],
    [-0.012, 0.073, 0.095, 0], [0.02, 0.0752, 0.099, -0.004], [0.052, 0.0762, 0.101, -0.008], [0.082, 0.0738, 0.096, -0.012], [0.106, 0.064, 0.084, -0.016], [0.124, 0.046, 0.061, -0.018], [0.134, 0.022, 0.03, -0.018],
];
const EYE_X = 0.031, EYE_Y = 0.012, MOUTH_Y = -0.068;

function profileAt(y:number, c:Character):[a:number, b:number, z:number] {
    let i = 0;
    while( i < PROFILE.length - 2 && PROFILE[i + 1][0] < y ) i++;
    const p0 = PROFILE[Math.max(0, i - 1)], p1 = PROFILE[i], p2 = PROFILE[i + 1], p3 = PROFILE[Math.min(PROFILE.length - 1, i + 2)];
    const t = Math.min(1, Math.max(0, (y - p1[0]) / (p2[0] - p1[0])));
    // Catmull-Rom entre deux anneaux : aucun pli horizontal
    const mix = (n:number) => 0.5 * (2 * p1[n] + (p2[n] - p0[n]) * t + (2 * p0[n] - 5 * p1[n] + 4 * p2[n] - p3[n]) * t * t + (3 * p1[n] - p0[n] - 3 * p2[n] + p3[n]) * t * t * t);
    const low = 1 - smooth(-0.09, 0.03, y);
    return [mix(1) * (1 + (c.wide ?? 0) * (0.4 + low)) * (1 + ((c.jaw ?? 1) - 1) * low), mix(2), mix(3)];
}
// Relief du visage : de combien la peau avance ou recule au point (x, y)
function relief(x:number, y:number, c:Character):number {
    const nose = c.nose ?? 1, age = c.age ?? 0;
    return 0.021 * nose * bump(x, y, 0, -0.03, 0.0105, 0.013) + 0.012 * nose * bump(x, y, 0, -0.004, 0.0085, 0.024) + 0.008 * nose * both(x, y, 0.0115, -0.034, 0.006, 0.007) // Nez, ailes
        + 0.006 * both(x, y, 0.028, 0.036, 0.022, 0.009)                                      // Arcades
        - 0.0125 * both(x, y, EYE_X, EYE_Y, 0.017, 0.0125)                                    // Orbites
        + (0.005 + age * 0.002) * both(x, y, 0.043, -0.022, 0.018, 0.016)                     // Pommettes
        - age * 0.005 * both(x, y, 0.04, -0.062, 0.014, 0.02)                                 // Joues creusées par l'âge
        - age * 0.0028 * both(x, y + (Math.abs(x) - 0.026) * 1.6, 0.026, -0.052, 0.005, 0.02) // Sillons autour de la bouche
        + 0.004 * bump(x, y, 0, MOUTH_Y, 0.026, 0.014)                                        // Lèvres
        + 0.0075 * bump(x, y, 0, -0.106, 0.019, 0.013) - 0.003 * bump(x, y, 0, -0.087, 0.02, 0.005); // Menton
}
// Profondeur de la peau de face au point (x, y) : sert à poser yeux, sourcils, bouche et lunettes
function skinZ(x:number, y:number, c:Character):number {
    const [a, b, z] = profileAt(y, c), front = b * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(x) / a), 2.15)), 1 / 2.15) + z;
    return front + Math.max(0, front) / 0.09 * relief(x, y, c);
}

const ROWS = 60, TURNS = 72;
/* Peau tendue autour de la tête. grow(x, y, z, azimut) : épaisseur ajoutée (0 pour le crâne lui-même). */
function shell(c:Character, grow?:(x:number, y:number, z:number, around:number) => number):VertexData {
    const rings:Ring[] = [];
    for (let i = 0; i <= ROWS; i++) { const y = -0.13 + 0.264 * i / ROWS, [a, b, z] = profileAt(y, c); rings.push({ at:[0, y, z], a, b, power:2.15 }); }
    const data = loft(rings, "xz", TURNS), p = data.positions!, uvs = data.uvs!;
    for (let i = 0; i < p.length; i += 3) if( p[i + 2] > 0 ) p[i + 2] += p[i + 2] / 0.09 * relief(p[i], p[i + 1], c);
    if( grow ) {
        const n = data.normals!;
        VertexData.ComputeNormals(p, data.indices!, n);
        for (let i = 0; i < p.length; i += 3) {
            const x = p[i], y = p[i + 1], z = p[i + 2], t = grow(x, y, z, Math.atan2(Math.abs(x), z + 0.01));
            // Direction depuis le centre du crâne : plus stable que la normale autour du nez et des yeux
            const d = Math.hypot(x, y - 0.01, z) || 1;
            p[i] += x / d * t; p[i + 1] += (y - 0.01) / d * t; p[i + 2] += z / d * t;
        }
    }
    VertexData.ComputeNormals(p, data.indices!, data.normals!);
    const n = data.normals!; // Couture arrière : le premier et le dernier sommet de chaque anneau partagent leur normale
    for (let r = 0; r * (TURNS + 1) * 3 < p.length; r++) {
        const s = r * (TURNS + 1) * 3, e = s + TURNS * 3;
        for (let k = 0; k < 3; k++) n[s + k] = n[e + k] = (n[s + k] + n[e + k]) / 2;
    }
    for (let i = 0; i < p.length; i += 3) { uvs[i / 3 * 2] = 0.5 - p[i] / 0.22; uvs[i / 3 * 2 + 1] = 0.5 + p[i + 1] / 0.28; } // Peinture projetée de face
    return data;
}
// Naissance des cheveux selon l'azimut (0 : front, π/2 : oreille, π : nuque)
function hairline(around:number, style:HairStyle):number {
    const line = style === "bald" ? [[0, 0.15], [0.9, 0.14], [1.25, 0.05], [1.5, 0.004], [2, -0.05], [Math.PI, -0.08]]
        : style === "fringe" ? [[0, 0.056], [0.5, 0.05], [0.95, 0.036], [1.25, -0.004], [1.45, -0.02], [1.85, -0.05], [2.4, -0.085], [Math.PI, -0.092]]
        : [[0, 0.084], [0.45, 0.081], [0.8, 0.062], [1.08, 0.03], [1.28, -0.008], [1.45, -0.016], [1.85, -0.05], [2.4, -0.085], [Math.PI, -0.092]];
    for (let i = 0; i < line.length - 1; i++) if( around <= line[i + 1][0] ) return line[i][1] + (line[i + 1][1] - line[i][1]) * smooth(line[i][0], line[i + 1][0], around);
    return line[line.length - 1][1];
}

export type Role = "face" | "skin" | "hair" | "white" | "iris" | "pupil" | "void" | "lips" | "frame" | "cap" | "coat";
export interface Part { data:VertexData; role:Role; matrix?:Matrix }
const known = new Map<string, Part[]>();

/** Pièces d'une tête (réutilisées par les corps des souvenirs et par les portraits). */
export function headParts(id:FaceId, options:{ cap?:boolean, scream?:boolean } = {}):Part[] {
    const key = `${id}.${options.cap}.${options.scream}`, ready = known.get(key);
    if( ready ) return ready;
    const c:Character = CHARACTERS[id], parts:Part[] = [], cap = options.cap ?? c.cap;
    const ball = (r:number, x:number, y:number, z:number, role:Role) => parts.push({ data:VertexData.CreateSphere({ diameter:r * 2, segments:10 }), role, matrix:Matrix.Translation(x, y, z) });
    // Trait courbe et effilé, posé sur la peau : sourcils, lèvres, moustache, lunettes
    const stroke = (points:[number, number, number][], radius:(k:number) => number, role:Role) => {
        const rings = points.map((at, i) => ({ at, r:Math.max(0.0004, radius(i / (points.length - 1))) }));
        parts.push({ data:ribbonAlong(rings), role });
    };
    const scream = !!options.scream, open = (y:number) => scream ? 0.034 * smooth(MOUTH_Y + 0.004, MOUTH_Y - 0.022, y) : 0; // Mâchoire décrochée
    const skull = shell(c);
    if( scream ) { const p = skull.positions!; for (let i = 1; i < p.length; i += 3) p[i] -= open(p[i]); VertexData.ComputeNormals(p, skull.indices!, skull.normals!); }
    parts.push({ data:skull, role:"face" });
    for (const s of [-1, 1]) {
        // Œil : le globe affleure dans l'orbite, l'iris et la pupille dépassent à peine
        const big = c.size ? 1.14 : 1, z = skinZ(s * EYE_X, EYE_Y, c) - 0.0062;
        ball(0.0125 * big, s * EYE_X, EYE_Y, z, "white");
        if( !scream || c.size ) ball(0.0072 * big, s * EYE_X, EYE_Y, z + 0.0062 * big, "iris");
        ball(scream && !c.size ? 0.0022 : 0.0038 * big, s * EYE_X, EYE_Y, z + (scream && !c.size ? 0.0112 : 0.01 * big), "pupil"); // En hurlant : une tête d'épingle, dans le blanc
        // Paupières : deux calottes de peau, inclinées ; celle du haut tombe un peu avec l'âge
        const lid = (tilt:number, flip:number) => parts.push({
            data:VertexData.CreateSphere({ diameter:0.0278 * big, segments:12, slice:0.5 }), role:"skin",
            matrix:Matrix.RotationX(flip + tilt).multiply(Matrix.Translation(s * EYE_X, EYE_Y, z)),
        });
        lid(-0.2 + (c.age ?? 0) * 0.1 - (c.size ? 0.12 : 0) - (scream ? 0.34 : 0), 0);
        lid(scream ? 0.62 : 0.42, Math.PI);
        // Sourcil : arc épais près du nez, fin vers la tempe
        const brow:[number, number, number][] = [0, 1, 2, 3, 4, 5].map(i => {
            const k = i / 5, x = s * (0.013 + k * 0.036), y = 0.0355 + Math.sin(k * 2.4) * 0.0052 - (c.age ?? 0) * 0.002 + (scream ? 0.008 * (1 - k * 1.5) : 0); // Relevé au milieu : la peur
            return [x, y, skinZ(x, y, c) + 0.0008];
        });
        stroke(brow, k => (c.style === "bun" || c.style === "long" ? 0.0021 : 0.0034) * (1.05 - k * 0.75), "hair");
        // Oreille : pavillon ourlé
        const ex = profileAt(0, c)[0] * 0.985;
        parts.push({ data:loft([{ at:[0, -0.03, 0.004], a:0.004, b:0.006 }, { at:[0.002, -0.02, 0.002], a:0.008, b:0.011 }, { at:[0.005, 0, 0], a:0.0105, b:0.017 }, { at:[0.007, 0.018, -0.002], a:0.01, b:0.018 }, { at:[0.005, 0.03, -0.002], a:0.006, b:0.011 }], "xz", 14),
            role:"skin", matrix:Matrix.RotationY(s * 0.4 + (s < 0 ? Math.PI : 0)).multiply(Matrix.Translation(s * ex, -0.006, -0.012)) });
    }
    // Bouche : lèvre du haut en arc, lèvre du bas plus pleine ; le sourire relève les coins
    const smile = (c.smile ?? 0.1) * 0.0042;
    const lip = (rise:number, thick:number, dip:number) => stroke([-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map(i => {
        const k = i / 5, x = k * (0.0225 + smile), y = MOUTH_Y + rise * (1 - k * k) + dip * bump(k, 0, 0, 0, 0.18, 1) + smile * k * k;
        return [x, y, skinZ(x, y, c) - thick * 0.35];
    }), k => thick * Math.pow(Math.max(0, 1 - (k * 2 - 1) ** 2), 0.6), "lips");
    if( !scream ) { lip(0.0032, 0.0034, -0.0014); lip(-0.0036, 0.0046, 0); }
    else { // Bouche béante : un trou noir bordé par les lèvres, les dents du haut
        const cy = MOUTH_Y - 0.0165, rx = 0.0185, ry = 0.0235, front = (y:number) => skinZ(0, Math.max(-0.1, y > cy ? y : (y + MOUTH_Y) / 2), c);
        const z = front(cy) - 0.004;
        parts.push({ data:VertexData.CreateSphere({ diameter:2, segments:14 }), role:"void", matrix:Matrix.Scaling(rx, ry, 0.0085).multiply(Matrix.Translation(0, cy, z)) });
        stroke(Array.from({ length:33 }, (_, i) => { const a = i / 32 * Math.PI * 2, x = Math.cos(a) * rx, y = cy + Math.sin(a) * ry; return [x, y, Math.max(skinZ(x, Math.max(y, -0.1), c), z + 0.004) - 0.0005]; }), () => 0.0032, "lips");
        for (let i = 0; i < 6; i++) { const x = (i - 2.5) * 0.0046; parts.push({ data:VertexData.CreateSphere({ diameter:1, segments:6 }), role:"white", matrix:Matrix.Scaling(0.0044, 0.0075, 0.004).multiply(Matrix.Translation(x, cy + ry * 0.76 - Math.abs(x) * 0.12, z + 0.0065 - Math.abs(x) * 0.1)) }); }
    }
    // Cheveux : la peau du crâne gonflée au-dessus de la ligne de naissance, rentrée en dessous
    const volume = { short:0.014, fringe:0.017, long:0.016, bun:0.011, bald:0.007 }[c.style], top = { short:1.1, fringe:0.7, long:0.7, bun:0.8, bald:0 }[c.style];
    if( !cap || c.style !== "bald" ) parts.push({ role:"hair", data:shell(c, (x, y, _z, around) => {
        const d = y - hairline(around, c.style), wave = Math.sin(around * 17 + x * 120 + Math.sin(y * 70) * 1.4) * 0.0011;
        const sweep = 1 + (c.style === "short" || c.style === "fringe" ? 0.35 * Math.sin(x * 38 + 0.8) * smooth(0.04, 0.12, y) : 0); // Mèche rejetée d'un côté
        const lift = 1 + top * smooth(0.055, 0.125, y) * (0.75 + 0.25 * Math.sin(x * 60 + around * 5));  // Du volume sur le dessus
        return d < 0 ? Math.max(-0.006, d * 0.4 - 0.001) : (volume * sweep * lift * smooth(0, 0.026, d) + wave * 1.7 * smooth(0, 0.02, d)) * (cap && y > 0.05 ? 0.2 : 1) + 0.0008;
    }) });
    if( c.style === "bun" ) parts.push({ role:"hair", data:loft([-1, -0.8, -0.4, 0, 0.4, 0.8, 1].map(k => ({ at:[0, 0.142 + k * 0.036, -0.062 - (1 - k * k) * 0.004] as [number, number, number], a:0.041 * Math.sqrt(1.04 - k * k), b:0.036 * Math.sqrt(1.04 - k * k), fold:0.045 })), "xz", 28, 7) });
    if( c.style === "long" ) { // Longueurs : une nappe ouverte devant, qui tombe sur les épaules
        const rings:Ring[] = [];
        for (let i = 0; i <= 18; i++) { const k = i / 18, y = 0.05 - k * 0.27; rings.push({ at:[0, y, -0.022 - k * 0.012], a:0.0865 + Math.sin(k * 3) * 0.006 - k * 0.012, b:0.093 - k * 0.026, power:2.2, fold:0.018 + k * 0.03 }); }
        const data = loft(rings, "xz", 60, 13), p = data.positions!, t = data.indices!, kept:number[] = [];
        for (let i = 0; i < t.length; i += 3) {
            const z = (p[t[i] * 3 + 2] + p[t[i + 1] * 3 + 2] + p[t[i + 2] * 3 + 2]) / 3, y = p[t[i] * 3 + 1];
            if( z < 0.012 + Math.max(0, -y - 0.09) * 0.35 && Math.abs(y + 0.085) < 0.1349 ) kept.push(t[i], t[i + 1], t[i + 2]);
        }
        data.indices = kept;
        parts.push({ data, role:"hair" });
    }
    if( c.beard ) parts.push({ role:"hair", data:shell(c, (x, y, z, around) => {
        const top = -0.083 + 0.037 * smooth(0.28, 0.62, around) + 0.04 * smooth(0.7, 1.35, around), d = top - y; // Sous la lèvre, puis le long des joues
        const inside = d > 0 && around < 1.42 && z > -0.012;
        return inside ? c.beard! * 0.0095 * smooth(0, 0.022, d) + Math.sin(x * 420 + y * 260) * 0.0007 : -0.004;
    }) });
    if( c.moustache || c.beard ) for (const s of [-1, 1])
        stroke([0, 1, 2, 3, 4].map(i => { const k = i / 4, x = s * (0.001 + k * 0.031), y = -0.056 - k * k * 0.017; return [x, y, skinZ(x, y, c) + 0.0012]; }), k => (c.moustache ? 0.0078 : 0.0056) * (1.08 - k * 0.8), "hair");
    if( c.glasses ) {
        const gz = skinZ(0.013, 0.02, c) + 0.004;
        for (const s of [-1, 1]) {
            stroke(Array.from({ length:25 }, (_, i) => { const a = i / 24 * Math.PI * 2; return [s * EYE_X + Math.cos(a) * 0.0205, EYE_Y - 0.001 + Math.sin(a) * 0.0165, gz - Math.abs(Math.cos(a) * s + 1) * 0.0022]; }), () => 0.0012, "frame");
            stroke([[s * 0.051, 0.014, gz - 0.004], [s * 0.068, 0.013, 0.05], [s * 0.077, 0.008, -0.006]], () => 0.0013, "frame");
        }
        stroke([[-0.0105, 0.014, gz - 0.001], [0, 0.018, gz + 0.002], [0.0105, 0.014, gz - 0.001]], () => 0.0013, "frame");
    }
    if( cap ) { // Casquette d'agent : bandeau, calotte et visière
        parts.push({ role:"cap", data:loft([{ at:[0, 0.066, -0.008], a:0.088, b:0.112 }, { at:[0, 0.088, -0.01], a:0.089, b:0.113 }, { at:[0, 0.094, -0.01], a:0.1, b:0.124 }, { at:[0, 0.122, -0.016], a:0.098, b:0.12 }, { at:[0, 0.142, -0.02], a:0.07, b:0.085 }], "xz", 40) });
        parts.push({ role:"cap", data:loft([{ at:[0, 0.064, 0.09], a:0.074, b:0.004, power:3 }, { at:[0, 0.06, 0.12], a:0.07, b:0.003, power:3 }, { at:[0, 0.052, 0.152], a:0.044, b:0.002, power:3 }], "xy", 24) });
    }
    known.set(key, parts);
    return parts;
}
// Petit tube d'épaisseur variable le long de points presque frontaux (section ronde dans le plan ⟂ à la tangente)
function ribbonAlong(rings:{ at:[number, number, number]; r:number }[]):VertexData {
    const n = 8, positions:number[] = [], indices:number[] = [], uvs:number[] = [];
    rings.forEach(({ at, r }, i) => {
        const a = rings[Math.max(0, i - 1)].at, b = rings[Math.min(rings.length - 1, i + 1)].at, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
        const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l];
        // u = t × Z (dans le plan du visage), v = t × u
        let u = [t[1], -t[0], 0]; const ul = Math.hypot(u[0], u[1]); u = ul > 0.01 ? u.map(k => k / ul) : [0, 1, 0];
        const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
        for (let k = 0; k <= n; k++) { const s = Math.sin(k / n * Math.PI * 2) * r, o = Math.cos(k / n * Math.PI * 2) * r; positions.push(...[0, 1, 2].map(j => at[j] + u[j] * o + v[j] * s)); uvs.push(k / n, i / rings.length); }
        if( i ) for (let k = 0; k < n; k++) { const q = i * (n + 1) + k, w = q - n - 1; indices.push(w, q, w + 1, w + 1, q, q + 1); }
    });
    const normals:number[] = [];
    VertexData.ComputeNormals(positions, indices, normals);
    // Normales vers l'extérieur : sinon on retourne tout
    const c0 = rings[1].at, o = (n + 1) * 3; let facing = 0;
    for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) facing += normals[o + k * 3 + j] * (positions[o + k * 3 + j] - c0[j]);
    if( facing < 0 ) { normals.forEach((v, i) => normals[i] = -v); indices.reverse(); }
    return Object.assign(new VertexData(), { positions, indices, normals, uvs });
}

/* ===================== PEINTURE DE LA PEAU ===================== */
const rgb = (hex:string):RGB => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const css = (c:RGB, k:number, alpha = 1) => `rgba(${c.map(v => Math.min(255, Math.round(v * k))).join(",")},${alpha})`;

/** Peau peinte (projetée de face) : teint, joues, cernes, rides, barbe naissante, poussière ; blessures si `blood`. */
export function paintFace(ctx:Ctx, w:number, h:number, id:FaceId, blood = false):void {
    const c:Character = CHARACTERS[id], base = rgb(c.skin), rand = seededRandom(id.length * 97 + id.charCodeAt(0) * 13), age = c.age ?? 0;
    const X = (x:number) => (0.5 - x / 0.22) * w, Y = (y:number) => (0.5 - y / 0.28) * h, U = w / 0.22;
    ctx.fillStyle = c.skin; ctx.fillRect(0, 0, w, h);
    const glow = (x:number, y:number, r:number, color:string, ry = 1) => {
        ctx.save(); ctx.translate(X(x), Y(y)); ctx.scale(1, ry);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * U);
        g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
        ctx.fillStyle = g; ctx.fillRect(-r * U, -r * U, r * U * 2, r * U * 2); ctx.restore();
    };
    for (const s of [-1, 1]) {
        glow(s * 0.044, -0.026, 0.03, "rgba(170,62,44,0.24)", 0.9);                 // Joues
        glow(s * EYE_X, EYE_Y - 0.006, 0.026, css(base, 0.42, 0.42 + age * 0.12), 0.75);   // Cernes
        glow(s * 0.066, -0.05, 0.04, css(base, 0.5, 0.35), 1.6);                     // Ombre des tempes et de la mâchoire
    }
    glow(0, -0.034, 0.018, "rgba(168,58,42,0.24)");
    glow(0, 0.07, 0.05, css(base, 1.25, 0.3), 0.6);
    glow(0, -0.054, 0.02, css(base, 0.55, 0.3), 0.5);
    if( c.style !== "long" && c.style !== "bun" && !c.size ) { // Ombre de barbe
        glow(0, -0.098, 0.055, css(rgb(c.hair), 0.6, 0.34), 0.8);
        for (const s of [-1, 1]) glow(s * 0.045, -0.075, 0.036, css(rgb(c.hair), 0.6, 0.26));
    }
    ctx.lineCap = "round";
    for (let i = 0; i < Math.round(age * 4); i++) { // Rides du front et pattes d'oie
        ctx.strokeStyle = css(base, 0.6, 0.35); ctx.lineWidth = 0.0011 * U;
        ctx.beginPath(); ctx.moveTo(X(-0.036), Y(0.055 + i * 0.0085)); ctx.quadraticCurveTo(X(0), Y(0.06 + i * 0.0085), X(0.036), Y(0.055 + i * 0.0085)); ctx.stroke();
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(X(s * 0.05), Y(0.012)); ctx.lineTo(X(s * 0.062), Y(0.022 - i * 0.008)); ctx.stroke(); }
    }
    for (let i = 0; i < 900; i++) { // Même grain que les mains du joueur
        ctx.fillStyle = rand() < 0.5 ? css(base, 1.3, rand() * 0.22) : css(base, 0.5, rand() * 0.24);
        const r = (0.0004 + rand() * 0.0007) * U; ctx.fillRect(rand() * w, rand() * h, r, r);
    }
    if( !blood ) return;
    for (const [x, y, r] of [[0.024, 0.062, 0.013], [-0.05, 0.03, 0.009], [0.012, -0.05, 0.007]]) { // Plaies
        glow(x, y, r * 2.6, "rgba(74,16,26,0.75)");
        ctx.fillStyle = "#4a0608"; ctx.beginPath(); ctx.ellipse(X(x), Y(y), r * U, r * U * 0.55, 0.5, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 4; i++) { // Coulures qui s'amincissent
            const dx = x + (rand() - 0.5) * r * 1.5, length = 0.03 + rand() * 0.07;
            const g = ctx.createLinearGradient(0, Y(y), 0, Y(y - length)); g.addColorStop(0, "rgba(96,8,10,0.95)"); g.addColorStop(1, "rgba(96,8,10,0.25)");
            ctx.strokeStyle = g; ctx.lineWidth = (0.0014 + rand() * 0.003) * U;
            ctx.beginPath(); ctx.moveTo(X(dx), Y(y)); ctx.bezierCurveTo(X(dx + 0.004), Y(y - length * 0.4), X(dx - 0.003), Y(y - length * 0.7), X(dx + 0.002), Y(y - length)); ctx.stroke();
        }
    }
}
export const FACE_SIZE:[number, number] = [440, 560];

/* ===================== PORTRAITS : petit moteur de rendu ===================== */
const PW = 260, PH = 325, SS = 2; // Taille du portrait ; SS : suréchantillonnage (bords lisses)
const portraits = new Map<FaceId, HTMLCanvasElement>();

function portrait(id:FaceId):HTMLCanvasElement {
    const ready = portraits.get(id);
    if( ready ) return ready;
    const c:Character = CHARACTERS[id], W = PW * SS, H = PH * SS;
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    // Peau peinte, lue directement par le moteur de rendu
    const [tw, th] = FACE_SIZE, paint = document.createElement("canvas"); paint.width = tw; paint.height = th;
    const pctx = paint.getContext("2d", { willReadFrequently:true })!;
    paintFace(pctx, tw, th, id);
    const skin = pctx.getImageData(0, 0, tw, th).data;
    // Fond de studio : dégradé gris-bleu
    const back = ctx.createRadialGradient(W * 0.42, H * 0.36, W * 0.08, W / 2, H / 2, W * 0.95);
    back.addColorStop(0, "#9ba3a6"); back.addColorStop(1, "#3d454c");
    ctx.fillStyle = back; ctx.fillRect(0, 0, W, H);
    const image = ctx.getImageData(0, 0, W, H), out = image.data, depth = new Float32Array(W * H).fill(-1e9);
    const colors:Record<Role, RGB> = {
        face:rgb(c.skin), skin:rgb(c.skin), hair:rgb(c.hair), white:[214, 208, 198], iris:rgb(c.eyes ?? "#4a3018"), pupil:[10, 9, 10], void:[10, 2, 3],
        lips:rgb(c.lips ?? "#94503f"), frame:[24, 22, 24], cap:rgb("#1c2536"), coat:rgb(c.coat),
    };
    const size = c.size ?? 1, headAt = Matrix.Scaling(size, size, size).multiply(Matrix.RotationYawPitchRoll(c.yaw ?? 0, 0.02, c.tilt ?? 0));
    const bust:Part[] = [ // Cou et épaules
        { role:"skin", data:loft([{ at:[0, -0.24, -0.03], a:0.07, b:0.064 }, { at:[0, -0.16, -0.02], a:0.054, b:0.056 }, { at:[0, -0.08, -0.012], a:0.054, b:0.058 }], "xz", 32) },
        { role:"coat", data:loft([{ at:[0, -0.5, -0.03], a:0.23, b:0.13, power:2.5, fold:0.02 }, { at:[0, -0.33, -0.03], a:0.222, b:0.115, power:2.4, fold:0.015 }, { at:[0, -0.262, -0.032], a:0.19, b:0.1, power:2.2 }, { at:[0, -0.215, -0.034], a:0.125, b:0.086 }, { at:[0, -0.182, -0.03], a:0.076, b:0.076 }, { at:[0, -0.158, -0.03], a:0.071, b:0.073 }], "xz", 56, 9) },
    ];
    const FAR = 1.25, ZOOM = W * 3.3;
    const draw = ({ data, role, matrix }:Part, world:Matrix, under = false) => {
        const m = (matrix ? matrix.multiply(world) : world).m, p = data.positions!, n = data.normals!, uv = data.uvs!, t = data.indices!, count = p.length / 3;
        const s = new Float32Array(count * 3), q = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], a = n[i * 3], b = n[i * 3 + 1], e = n[i * 3 + 2];
            const wx = x * m[0] + y * m[4] + z * m[8] + m[12], wy = x * m[1] + y * m[5] + z * m[9] + m[13], wz = x * m[2] + y * m[6] + z * m[10] + m[14];
            const k = ZOOM / (FAR - wz); // Perspective d'un appareil placé devant le visage
            s[i * 3] = W / 2 - wx * k; s[i * 3 + 1] = H * 0.45 - (wy + 0.02) * k; s[i * 3 + 2] = wz;
            const nx = a * m[0] + b * m[4] + e * m[8], ny = a * m[1] + b * m[5] + e * m[9], nz = a * m[2] + b * m[6] + e * m[10], l = Math.hypot(nx, ny, nz) || 1;
            q[i * 3] = nx / l; q[i * 3 + 1] = ny / l; q[i * 3 + 2] = nz / l;
        }
        const color = colors[role], painted = role === "face", glossy = role === "iris" || role === "pupil" || role === "white" ? 1.4 : role === "hair" ? 0.2 : role === "lips" ? 0.24 : role === "coat" ? 0 : 0.1;
        for (let f = 0; f < t.length; f += 3) {
            const A = t[f] * 3, B = t[f + 1] * 3, C = t[f + 2] * 3;
            const x0 = s[A], y0 = s[A + 1], x1 = s[B], y1 = s[B + 1], x2 = s[C], y2 = s[C + 1], area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
            if( Math.abs(area) < 1e-4 ) continue;
            const left = Math.max(0, Math.ceil(Math.min(x0, x1, x2))), right = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2)));
            const top = Math.max(0, Math.ceil(Math.min(y0, y1, y2))), low = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2)));
            for (let py = top; py <= low; py++) for (let px = left; px <= right; px++) {
                // Coordonnées barycentriques du pixel dans le triangle
                const b1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / area, b2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / area, b0 = 1 - b1 - b2;
                if( b0 < 0 || b1 < 0 || b2 < 0 ) continue;
                const z = s[A + 2] * b0 + s[B + 2] * b1 + s[C + 2] * b2, at = py * W + px;
                if( z <= depth[at] ) continue;
                depth[at] = z;
                let nx = q[A] * b0 + q[B] * b1 + q[C] * b2, ny = q[A + 1] * b0 + q[B + 1] * b1 + q[C + 1] * b2, nz = q[A + 2] * b0 + q[B + 2] * b1 + q[C + 2] * b2;
                const l = Math.hypot(nx, ny, nz) || 1, side = nz < 0 ? -1 / l : 1 / l; nx *= side; ny *= side; nz *= side;
                let r = color[0], g = color[1], b = color[2];
                if( painted ) {
                    const u = uv[t[f] * 2] * b0 + uv[t[f + 1] * 2] * b1 + uv[t[f + 2] * 2] * b2, v = uv[t[f] * 2 + 1] * b0 + uv[t[f + 1] * 2 + 1] * b1 + uv[t[f + 2] * 2 + 1] * b2;
                    const k = (Math.min(th - 1, Math.max(0, Math.floor((1 - v) * th))) * tw + Math.min(tw - 1, Math.max(0, Math.floor(u * tw)))) * 4;
                    r = skin[k]; g = skin[k + 1]; b = skin[k + 2];
                }
                // Une lampe principale à gauche, une d'appoint à droite, un liseré par-derrière
                const key = Math.max(0, nx * 0.52 + ny * 0.5 + nz * 0.69), fill = Math.max(0, -nx * 0.8 + ny * 0.1 + nz * 0.55);
                const shine = Math.pow(Math.max(0, nx * 0.28 + ny * 0.27 + nz * 0.92), glossy > 1 ? 90 : 26) * glossy, rim = Math.pow(1 - nz, 3) * 0.3;
                const neck = under ? 0.6 : 1; // Ombre du menton sur le cou
                const lit = (0.3 + key * 0.86 + fill * 0.2) * neck;
                out[at * 4] = r * lit + shine * 150 + rim * 90; out[at * 4 + 1] = g * lit + shine * 146 + rim * 96; out[at * 4 + 2] = b * lit * 0.98 + shine * 140 + rim * 106;
            }
        }
    };
    for (const part of bust) draw(part, Matrix.Identity(), part.role === "skin");
    for (const part of headParts(id)) draw(part, headAt);
    ctx.putImageData(image, 0, 0);
    const final = document.createElement("canvas"); final.width = PW; final.height = PH;
    const f = final.getContext("2d")!; f.imageSmoothingQuality = "high"; f.drawImage(canvas, 0, 0, PW, PH);
    portraits.set(id, final);
    return final;
}

export type FaceLook = "bw" | "faded";
/** Colle un portrait dans le rectangle (x, y, w, h) du canvas, recadré sans être étiré et vieilli comme un tirage. */
export function drawFace(ctx:Ctx, id:FaceId, x:number, y:number, w:number, h:number, look:FaceLook = "bw"):void {
    const source = portrait(id), ratio = w / h, own = PW / PH;
    const sw = ratio < own ? PH * ratio : PW, sh = ratio < own ? PH : PW / ratio;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.drawImage(source, (PW - sw) / 2, (PH - sh) * 0.3, sw, sh, x, y, w, h);
    // Couleurs retirées (en partie ou totalement) : le mode « saturation » garde la lumière de l'image
    ctx.globalCompositeOperation = "saturation";
    ctx.globalAlpha = look === "bw" ? 1 : 0.35;
    ctx.fillStyle = "#808080"; ctx.fillRect(x, y, w, h);
    // Encre passée : les noirs remontent vers le brun, les blancs jaunissent
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "lighten";
    ctx.fillStyle = "#2a241f"; ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = look === "bw" ? "#ded6c6" : "#ecdcbc"; ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = "source-over";
    const rand = seededRandom(id.length * 97 + id.charCodeAt(1)); // Grain du tirage
    for (let i = 0; i < w * h / 55; i++) {
        ctx.fillStyle = rand() < 0.5 ? "rgba(20,16,12,0.14)" : "rgba(255,250,235,0.12)";
        ctx.fillRect(x + rand() * w, y + rand() * h, 1.6, 1.6);
    }
    ctx.restore();
}
