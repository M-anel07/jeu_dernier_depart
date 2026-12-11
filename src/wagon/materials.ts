// src/wagon/materials.ts
import { Color3, DynamicTexture, StandardMaterial, Texture } from "@babylonjs/core";
import { scene } from "./base.ts";
import { LIGHTS, PALETTE } from "./config.ts";

/*
    Bibliothèque de matériaux de la gare.

    Toutes les textures sont PROCÉDURALES : dessinées au démarrage dans un canvas 2D
    (DynamicTexture). Aucun fichier image n'est nécessaire, le build reste léger et autonome.

    Les textures sont « répétables » (mode WRAP) : la densité réelle à l'écran est réglée
    par les coordonnées UV des meshes (voir tiledBox() dans station.ts), pas par le matériau.
    Un même matériau peut donc habiller des murs de tailles très différentes sans être étiré.
*/

/* ALÉATOIRE DÉTERMINISTE */
// Générateur pseudo-aléatoire « mulberry32 » : avec la même graine, on obtient toujours
// la même suite de nombres → les taches et fissures sont identiques à chaque partie.
export function seededRandom(seed:number):() => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296; // Nombre dans [0, 1[
    };
}

// Type du contexte 2D d'un canvas (Babylon expose une interface réduite, on utilise l'API DOM complète)
type Ctx = CanvasRenderingContext2D;

/* FABRIQUE DE TEXTURES */
// Crée une texture carrée, appelle la fonction de dessin, puis l'envoie à la carte graphique
function makeTexture(name:string, size:number, seed:number, draw:(ctx:Ctx, size:number, rand:() => number) => void):DynamicTexture {
    const texture = new DynamicTexture(name, { width:size, height:size }, scene, true); // true = mipmaps (évite le scintillement au loin)
    const ctx     = texture.getContext() as unknown as Ctx;
    draw(ctx, size, seededRandom(seed));
    texture.update();
    // Une DynamicTexture est en mode CLAMP par défaut : on la rend répétable
    texture.wrapU = Texture.WRAP_ADDRESSMODE;
    texture.wrapV = Texture.WRAP_ADDRESSMODE;
    texture.anisotropicFilteringLevel = 8; // Sols nets même vus en biais
    return texture;
}

// Saupoudre des milliers de petits points plus clairs/foncés : grain du béton ou du gravier
function speckle(ctx:Ctx, size:number, rand:() => number, count:number, maxRadius:number, light:string, dark:string, alpha:number):void {
    for (let i = 0; i < count; i++) {
        ctx.globalAlpha = rand() * alpha;
        ctx.fillStyle   = rand() < 0.5 ? light : dark;
        const r = 0.5 + rand() * maxRadius;
        ctx.fillRect(rand() * size, rand() * size, r, r);
    }
    ctx.globalAlpha = 1;
}

// Taches d'humidité : grands disques flous très transparents (effet urbex, gare abandonnée)
function stains(ctx:Ctx, size:number, rand:() => number, count:number, color:string):void {
    for (let i = 0; i < count; i++) {
        const x = rand() * size, y = rand() * size, r = size * (0.05 + rand() * 0.2);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, color);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.25 + rand() * 0.35;
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
}

// Fissures : lignes brisées sombres (le temps a passé, plus personne n'entretient)
function cracks(ctx:Ctx, size:number, rand:() => number, count:number):void {
    ctx.strokeStyle = "rgba(8,10,14,0.55)";
    ctx.lineWidth   = 1.5;
    for (let i = 0; i < count; i++) {
        let x = rand() * size, y = rand() * size, a = rand() * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let k = 0; k < 8; k++) {
            a += (rand() - 0.5) * 1.2;
            x += Math.cos(a) * size * 0.025;
            y += Math.sin(a) * size * 0.025;
            ctx.lineTo(x, y);
        }
        ctx.stroke();
    }
}

/* TEXTURES */
// Béton brut : base #64748B, grain, coulures verticales (eau de pluie) et taches
function concreteTexture(name:string, seed:number, base:string):DynamicTexture {
    return makeTexture(name, 512, seed, (ctx, size, rand) => {
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 11000, 2.5, "#9aa5b5", "#222a36", 0.45);
        stains(ctx, size, rand, 5, "rgba(16,20,28,1)"); // Peu de grandes taches : les décalcomanies (decay.ts) évitent la répétition
        stains(ctx, size, rand, 3, "rgba(70,52,32,1)"); // Auréoles d'infiltration
        cracks(ctx, size, rand, 4);
        // Coulures : fines bandes verticales plus sombres partant du haut
        for (let i = 0; i < 40; i++) {
            const x = rand() * size, w = 1 + rand() * 4, h = size * (0.2 + rand() * 0.8);
            const g = ctx.createLinearGradient(0, 0, 0, h);
            g.addColorStop(0, "rgba(15,18,25,0.45)");
            g.addColorStop(1, "rgba(15,18,25,0)");
            ctx.fillStyle = g;
            ctx.fillRect(x, 0, w, h);
        }
        // Joints de banche (coffrage) : deux lignes horizontales discrètes
        ctx.fillStyle = "rgba(10,12,18,0.35)";
        ctx.fillRect(0, size * 0.5, size, 2);
        ctx.fillRect(0, 0, size, 2);
    });
}
// Dalles de quai : carreaux de béton 2 × 2 avec joints et usure
function tilesTexture(name:string, seed:number):DynamicTexture {
    return makeTexture(name, 512, seed, (ctx, size, rand) => {
        ctx.fillStyle = "#4b5565";
        ctx.fillRect(0, 0, size, size);
        // Chaque dalle a une teinte très légèrement différente
        const n = 2, s = size / n;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
            const v = 70 + Math.floor(rand() * 18);
            ctx.fillStyle = `rgb(${v},${v + 6},${v + 16})`;
            ctx.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
        }
        speckle(ctx, size, rand, 11000, 2.5, "#a3acba", "#12161d", 0.45);
        cracks(ctx, size, rand, 2);
        // Peu de taches et très diffuses : sinon le motif se répète visiblement tous les 2 m
        ctx.globalAlpha = 0.5;
        stains(ctx, size, rand, 2, "rgba(10,12,16,0.6)");
        ctx.globalAlpha = 1;
    });
}
// Ballast : gravier sombre et irrégulier
function ballastTexture(name:string, seed:number):DynamicTexture {
    return makeTexture(name, 512, seed, (ctx, size, rand) => {
        ctx.fillStyle = "#1f232a";
        ctx.fillRect(0, 0, size, size);
        // Cailloux : petits polygones de gris variés
        for (let i = 0; i < 2600; i++) {
            const v = 35 + Math.floor(rand() * 55);
            ctx.fillStyle = `rgb(${v},${v},${v + 4})`;
            const x = rand() * size, y = rand() * size, r = 2 + rand() * 6;
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            for (let k = 1; k < 6; k++) {
                const a = (k / 6) * Math.PI * 2, rr = r * (0.6 + rand() * 0.5);
                ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
            }
            ctx.closePath();
            ctx.fill();
        }
        speckle(ctx, size, rand, 3000, 1.5, "#6b6f78", "#000000", 0.5);
    });
}
// Bande podotactile du bord de quai : plots en relief réguliers
function tactileTexture(name:string):DynamicTexture {
    return makeTexture(name, 128, 7, (ctx, size) => {
        ctx.fillStyle = "#cbd5e1";
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = "#94a3b8";
        const step = size / 4;
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
            ctx.beginPath();
            ctx.arc(i * step + step / 2, j * step + step / 2, step * 0.28, 0, Math.PI * 2);
            ctx.fill();
        }
    });
}
// Tôle d'acier sombre : nervures verticales et rouille légère
function steelTexture(name:string, seed:number):DynamicTexture {
    return makeTexture(name, 256, seed, (ctx, size, rand) => {
        ctx.fillStyle = PALETTE.HEX.ACIER;
        ctx.fillRect(0, 0, size, size);
        for (let x = 0; x < size; x += 32) {
            ctx.fillStyle = "rgba(0,0,0,0.35)";
            ctx.fillRect(x, 0, 3, size);
            ctx.fillStyle = "rgba(255,255,255,0.06)";
            ctx.fillRect(x + 3, 0, 2, size);
        }
        stains(ctx, size, rand, 11, "rgba(95,50,22,1)"); // Rouille
        stains(ctx, size, rand, 5, "rgba(8,10,14,1)");    // Noir de fumée et d'huile
        speckle(ctx, size, rand, 2500, 1.5, "#64748b", "#0b0f16", 0.4);
    });
}

/* FABRIQUE DE MATÉRIAUX */
interface MaterialOptions {
    texture?   : Texture;   // Texture de couleur (diffuse)
    color?     : Color3;    // Couleur unie (si pas de texture) ou teinte multipliée
    specular?  : number;    // Brillance des reflets (0 = mat)
    roughness? : number;    // Taille des reflets (specularPower)
    emissive?  : Color3;    // Lumière propre (écrans, néons)
    alpha?     : number;    // Transparence (1 = opaque)
    twoSided?  : boolean;   // Visible des deux côtés (coques de tunnel, voûtes)
    fog?       : boolean;   // false : n'est pas atténué par le brouillard (éléments lointains qui doivent rester visibles)
}
export function createMaterial(name:string, options:MaterialOptions):StandardMaterial {
    const material = new StandardMaterial(name, scene);
    if( options.texture ) material.diffuseTexture = options.texture;
    material.diffuseColor  = options.color ?? Color3.White();
    const spec = options.specular ?? 0.05;
    material.specularColor = new Color3(spec, spec, spec);
    material.specularPower = options.roughness ?? 32;
    if( options.emissive ) material.emissiveColor = options.emissive;
    if( options.alpha !== undefined && options.alpha < 1 ) material.alpha = options.alpha;
    if( options.twoSided ) {
        material.backFaceCulling   = false; // Les deux faces sont dessinées…
        material.twoSidedLighting  = true;  // …et la face arrière est éclairée avec une normale inversée
    }
    if( options.fog === false ) material.fogEnabled = false;
    // Toutes les lumières de la gare doivent pouvoir éclairer ce matériau (4 par défaut)
    material.maxSimultaneousLights = LIGHTS.MAX_PER_MATERIAL;
    return material;
}

/* MATÉRIAUX PARTAGÉS DE LA GARE */
// Tailles réelles (en mètres) couvertes par UNE répétition de chaque texture
export const TILE = {
    CONCRETE: 4,
    TILES   : 2,
    BALLAST : 3,
    TACTILE : 0.4,
    STEEL   : 2,
};
export const MATERIALS = {
    concrete    : createMaterial("mat.concrete",     { texture:concreteTexture("tex.concrete", 11, PALETTE.HEX.BETON) }),
    concreteDark: createMaterial("mat.concreteDark", { texture:concreteTexture("tex.concreteDark", 23, "#3f4a5a") }),
    // Coque du tunnel : visible de l'intérieur (ribbon), donc double face
    tunnel      : createMaterial("mat.tunnel",       { texture:concreteTexture("tex.tunnel", 37, "#454f5e"), twoSided:true }),
    tiles       : createMaterial("mat.tiles",        { texture:tilesTexture("tex.tiles", 5), specular:0.12, roughness:24 }),
    ballast     : createMaterial("mat.ballast",      { texture:ballastTexture("tex.ballast", 3) }),
    ballastTwo  : createMaterial("mat.ballastTwo",   { texture:ballastTexture("tex.ballastTwo", 4), twoSided:true }),
    tactile     : createMaterial("mat.tactile",      { texture:tactileTexture("tex.tactile"), specular:0.1 }),
    // Bordure de quai : peinture blanche usée. À 85 % de blanc, elle saturait sous les néons
    // et devenait la surface la plus lumineuse de l'image ; à 58 % elle reste blanche à l'œil.
    edgeWhite   : createMaterial("mat.edgeWhite",    { color:PALETTE.BLANC.scale(0.58), specular:0.08 }),
    steel       : createMaterial("mat.steel",        { texture:steelTexture("tex.steel", 9), specular:0.35, roughness:64 }),
    steelPlain  : createMaterial("mat.steelPlain",   { color:PALETTE.ACIER, specular:0.4, roughness:64 }),
    // Toiture de la halle (voûte) : tôle vue du dessous, double face
    roof        : createMaterial("mat.roof",         { texture:steelTexture("tex.roof", 13), color:new Color3(0.55, 0.6, 0.7), twoSided:true }),
    signNavy    : createMaterial("mat.signNavy",     { color:PALETTE.BLEU_NUIT, specular:0.2 }),
    // Fenêtres de la halle : verre dépoli à peine éclairé par la ville (émissif faible)
    window      : createMaterial("mat.window",       { color:Color3.Black(), specular:0 }),
    // Verrière : vitrage bleuté éclairé par la lune, NON atténué par le brouillard pour être vu de très loin
    glass       : createMaterial("mat.glass",        { color:new Color3(0.1, 0.14, 0.2), emissive:new Color3(0.16, 0.23, 0.36), alpha:0.55, twoSided:true, fog:false }),
    glassFrame  : createMaterial("mat.glassFrame",   { color:new Color3(0.02, 0.025, 0.035), emissive:new Color3(0.012, 0.016, 0.024), fog:false }),
    // Éléments lumineux (pas éclairés : ils produisent leur propre lumière)
    neonTube    : createMaterial("mat.neonTube",     { color:Color3.Black(), emissive:PALETTE.NEON.scale(LIGHTS.NEON.EMISSIVE_BOOST) }),
    exitGreen   : createMaterial("mat.exitGreen",    { color:Color3.Black(), emissive:new Color3(0.1, 0.9, 0.45) }),
    amberLamp   : createMaterial("mat.amberLamp",    { color:Color3.Black(), emissive:PALETTE.AMBRE.scale(2.2) }),
};
// Les matériaux lumineux ne doivent pas être assombris par l'éclairage de la scène
for (const m of [MATERIALS.neonTube, MATERIALS.exitGreen, MATERIALS.amberLamp]) m.disableLighting = true;

/* HAUTES FENÊTRES DE LA HALLE : huisserie claire, ciel de nuit et lumières de la ville derrière.
   (Un simple aplat sombre se lisait comme un grand rectangle noir posé sur le mur.) */
const windowTexture = makeTexture("tex.window", 512, 46, (ctx, size, rand) => {
    const sky = ctx.createLinearGradient(0, 0, 0, size);
    sky.addColorStop(0,    "#16294a");
    sky.addColorStop(0.65, "#2b456e");
    sky.addColorStop(1,    "#4a4256");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, size, size);
    // Toits de la ville en bas du vitrage, avec quelques fenêtres allumées
    for (let x = 0; x < size; x += 62) {
        const h = 60 + rand() * 150;
        ctx.fillStyle = "#0c1526";
        ctx.fillRect(x, size - h, 60, h);
        ctx.fillStyle = "#e9a52c";
        for (let k = 0; k < 5; k++) if( rand() < 0.5 ) ctx.fillRect(x + 8 + rand() * 40, size - h + 10 + rand() * (h - 25), 8, 7);
    }
    // Huisserie métallique : cadre, deux montants et quatre traverses
    ctx.fillStyle = "#8390a6";
    for (const x of [0, size / 3, size * 2 / 3, size - 18]) ctx.fillRect(x, 0, 18, size);
    for (let y = 0; y <= size - 12; y += (size - 12) / 5) ctx.fillRect(0, y, size, 12);
});
MATERIALS.window.emissiveTexture = windowTexture;
