// src/wagon/signage.ts
import { Color3, DynamicTexture, Material, Mesh, MeshBuilder, StandardMaterial, Vector4 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { LIGHTS, PALETTE } from "./config.ts";

/*
    Signalétique : écrans d'information, plaques, affiches, graffitis.

    Chaque panneau est un plan (MeshBuilder.CreatePlane) dont la texture est un canvas 2D
    (DynamicTexture) sur lequel on écrit le texte. On garde ainsi un rendu net et une
    typographie proche de la signalétique ferroviaire, sans fichier image.
*/

// Une ligne de texte à dessiner sur le panneau
export interface SignLine {
    text   : string;
    size   : number;          // Taille de police, en FRACTION de la hauteur du panneau (0.2 = 20 %)
    color? : string;          // Couleur CSS (blanc par défaut)
    weight?: number;          // Graisse : 400 normal, 700 gras
    align? : "left" | "center" | "right";
    font?  : string;          // Famille de police
}
export interface SignOptions {
    width      : number;      // Largeur en mètres
    height     : number;      // Hauteur en mètres
    lines      : SignLine[];
    background?: string;      // Couleur de fond CSS ("transparent" pour un graffiti)
    border?    : string;      // Liseré (couleur CSS)
    emissive?  : boolean;     // true : écran rétroéclairé (ne dépend pas de l'éclairage)
    glow?      : number;      // Intensité de l'écran émissif (> 1 = bloom)
    doubleSided?: boolean;    // Lisible des deux côtés (écran suspendu)
    resolution?: number;      // Pixels par mètre
    padding?   : number;      // Marge intérieure (fraction de la hauteur)
    // Dessin libre ajouté après le texte (ratures, taches…) : reçoit le canvas et sa taille en pixels
    decorate?  : (ctx:CanvasRenderingContext2D, width:number, height:number) => void;
    cutout?    : boolean;     // true : les pixels effacés par decorate (trous, déchirures) sont transparents
}

const DEFAULT_FONT = `"Segoe UI", "Helvetica Neue", Arial, sans-serif`;

// Découpe un texte en plusieurs lignes pour qu'il tienne dans la largeur disponible
function wrapText(ctx:CanvasRenderingContext2D, text:string, maxWidth:number):string[] {
    const words = text.split(" ");
    const result:string[] = [];
    let current = "";
    for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if( ctx.measureText(test).width > maxWidth && current ) {
            result.push(current);
            current = word;
        } else current = test;
    }
    if( current ) result.push(current);
    return result;
}

/* CRÉATION D'UN PANNEAU */
export function createSign(name:string, options:SignOptions):Mesh {
    const res     = options.resolution ?? 256;
    // Taille du canvas en pixels (bornée à 4096, limite courante des cartes graphiques)
    const pxW     = Math.min(4096, Math.round(options.width * res));
    const pxH     = Math.min(4096, Math.round(options.height * res));
    const texture = new DynamicTexture(`${name}.texture`, { width:pxW, height:pxH }, scene, true);
    texture.hasAlpha = options.background === "transparent" || !!options.cutout;
    const ctx     = texture.getContext() as unknown as CanvasRenderingContext2D;

    // Fond
    ctx.clearRect(0, 0, pxW, pxH);
    if( options.background !== "transparent" ) {
        ctx.fillStyle = options.background ?? PALETTE.HEX.BLEU_NUIT;
        ctx.fillRect(0, 0, pxW, pxH);
    }
    // Liseré
    if( options.border ) {
        ctx.strokeStyle = options.border;
        ctx.lineWidth   = pxH * 0.03;
        ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, pxW - ctx.lineWidth, pxH - ctx.lineWidth);
    }

    // Texte : on calcule d'abord toutes les lignes (avec retour à la ligne automatique),
    // puis on les centre verticalement dans le panneau.
    const pad = (options.padding ?? 0.08) * pxH;
    const rendered:{ text:string, line:SignLine, px:number }[] = [];
    for (const line of options.lines) {
        const px = line.size * pxH;
        ctx.font = `${line.weight ?? 600} ${px}px ${line.font ?? DEFAULT_FONT}`;
        for (const part of wrapText(ctx, line.text, pxW - pad * 2)) rendered.push({ text:part, line, px });
    }
    const totalHeight = rendered.reduce((sum, r) => sum + r.px * 1.2, 0);
    let y = (pxH - totalHeight) / 2;
    ctx.textBaseline = "top";
    for (const r of rendered) {
        ctx.font      = `${r.line.weight ?? 600} ${r.px}px ${r.line.font ?? DEFAULT_FONT}`;
        ctx.fillStyle = r.line.color ?? PALETTE.HEX.BLANC;
        const align   = r.line.align ?? "left";
        ctx.textAlign = align;
        const x = align === "left" ? pad : align === "right" ? pxW - pad : pxW / 2;
        ctx.fillText(r.text, x, y + r.px * 0.1);
        y += r.px * 1.2;
    }
    options.decorate?.(ctx, pxW, pxH);
    texture.update();

    // Plan : par défaut, sa face visible regarde vers -Z.
    // En double face, la face arrière reçoit des UV inversées horizontalement (1,0 → 0,1)
    // pour que le texte ne soit pas lu « en miroir » de l'autre côté.
    const plane = MeshBuilder.CreatePlane(name, {
        width          : options.width,
        height         : options.height,
        sideOrientation: options.doubleSided ? Mesh.DOUBLESIDE : Mesh.FRONTSIDE,
        frontUVs       : new Vector4(0, 0, 1, 1),
        backUVs        : new Vector4(1, 0, 0, 1),
    }, scene);

    // Matériau : écran lumineux (émissif) ou affiche éclairée par la scène
    const material = new StandardMaterial(`${name}.material`, scene);
    material.maxSimultaneousLights = LIGHTS.MAX_PER_MATERIAL;
    material.specularColor = new Color3(0.05, 0.05, 0.05);
    if( options.emissive ) {
        // Dans StandardMaterial, la texture émissive s'AJOUTE à emissiveColor :
        // on laisse donc emissiveColor à noir et on règle la luminosité via texture.level.
        material.diffuseColor    = Color3.Black();
        material.emissiveColor   = Color3.Black();
        material.emissiveTexture = texture;
        texture.level            = options.glow ?? 1;
        material.disableLighting = true;
    } else {
        material.diffuseTexture = texture;
    }
    if( texture.hasAlpha ) {
        material.diffuseTexture  = texture;
        material.useAlphaFromDiffuseTexture = true;
    }
    if( options.cutout ) {
        // Découpe franche : un pixel est soit dessiné, soit absent (pas de tri de transparence).
        // Le test porte sur la transparence finale : elle doit donc être lue dans la texture.
        material.useAlphaFromDiffuseTexture = true;
        material.transparencyMode = Material.MATERIAL_ALPHATEST;
    }
    plane.material = material;
    return plane;
}
