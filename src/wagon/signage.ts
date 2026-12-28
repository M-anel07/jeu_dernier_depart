// src/wagon/signage.ts
import { Color3, DynamicTexture, Material, Mesh, MeshBuilder, Ray, StandardMaterial, Vector2, Vector3, Vector4, VertexData } from "@babylonjs/core";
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

/* DESSIN D'UN PANNEAU dans un canvas (texture 3D ou simple image : aperçus du sac) */
export type Drawing = Pick<SignOptions, "lines" | "background" | "border" | "padding" | "decorate">;
export function drawSign(ctx:CanvasRenderingContext2D, pxW:number, pxH:number, options:Drawing):void {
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
}

/* CRÉATION D'UN PANNEAU */
export function createSign(name:string, options:SignOptions):Mesh {
    const res     = options.resolution ?? 256;
    // Taille du canvas en pixels (bornée à 4096, limite courante des cartes graphiques)
    const pxW     = Math.min(4096, Math.round(options.width * res));
    const pxH     = Math.min(4096, Math.round(options.height * res));
    const texture = new DynamicTexture(`${name}.texture`, { width:pxW, height:pxH }, scene, true);
    texture.hasAlpha = options.background === "transparent" || !!options.cutout;
    drawSign(texture.getContext() as unknown as CanvasRenderingContext2D, pxW, pxH, options);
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


/* NUMÉROS EN SÉRIE (sièges, consignes) : toutes les petites plaques d'un lot tiennent dans UN mesh et UNE
   texture. Chaque plaque est un rectangle dont les UV visent sa case dans la grille dessinée. */
export interface Plate { text:string; at:Vector3; yaw:number }
export function createPlates(name:string, plates:Plate[], width:number, height:number, look:{ background?:string, color?:string, glow?:number } = {}):Mesh {
    const cols = Math.ceil(Math.sqrt(plates.length)), rows = Math.ceil(plates.length / cols), cw = 160, ch = Math.round(160 * height / width);
    const texture = new DynamicTexture(`${name}.texture`, { width:cols * cw, height:rows * ch }, scene, true);
    const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
    const positions:number[] = [], normals:number[] = [], uvs:number[] = [], indices:number[] = [];
    plates.forEach(({ text, at, yaw }, i) => {
        const col = i % cols, row = Math.floor(i / cols), x = col * cw, y = row * ch;
        // Émail : fond, liseré, chiffres, puis des rayures et de la crasse propres à chaque plaque
        ctx.fillStyle = look.background ?? "#d8d2bd"; ctx.fillRect(x, y, cw, ch);
        ctx.strokeStyle = look.color ?? "#1d232c"; ctx.lineWidth = 4; ctx.strokeRect(x + 7, y + 7, cw - 14, ch - 14);
        ctx.fillStyle = look.color ?? "#1d232c"; ctx.font = `700 ${ch * 0.62}px ${DEFAULT_FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(text, x + cw / 2, y + ch * 0.54, cw - 28);
        for (let k = 0; k < 22; k++) {
            const a = Math.sin(i * 12.9 + k * 78.2) * 43758.5, u = a - Math.floor(a), b = Math.sin(i * 39.3 + k * 11.1) * 24634.6, t = b - Math.floor(b);
            ctx.fillStyle = k % 3 ? `rgba(60,46,30,${0.1 + u * 0.22})` : "rgba(235,230,215,0.3)";
            ctx.fillRect(x + u * cw * 0.9, y + t * ch * 0.94, k % 3 ? 3 + t * 9 : 14 * u + 4, k % 3 ? 2 + u * 7 : 1);
        }
        // Rectangle qui regarde -Z, tourné de `yaw` autour de la verticale
        const cos = Math.cos(yaw), sin = Math.sin(yaw), first = i * 4;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            const lx = a * width / 2;
            positions.push(at.x + lx * cos, at.y + b * height / 2, at.z - lx * sin);
            normals.push(-sin, 0, -cos);
            uvs.push((col + (a + 1) / 2) / cols, 1 - (row + (1 - b) / 2) / rows);
        }
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    });
    texture.update();
    const mesh = new Mesh(name, scene), material = new StandardMaterial(`${name}.plates`, scene);
    Object.assign(new VertexData(), { positions, normals, uvs, indices }).applyToMesh(mesh);
    material.maxSimultaneousLights = LIGHTS.MAX_PER_MATERIAL;
    material.diffuseTexture  = texture;
    material.specularColor   = new Color3(0.08, 0.08, 0.08);
    material.emissiveColor   = Color3.FromHexString(look.background ?? "#d8d2bd").scale(look.glow ?? 0.12); // Lueur propre : lisible de nuit
    material.backFaceCulling = true;
    mesh.material   = material;
    mesh.isPickable = false;
    return mesh;
}

/* PEINTURE COLLÉE AU MUR
   Un graffiti est un plan : sur un mur courbe (tunnels), il flotterait devant. On le remplace par une
   bande souple dont chaque sommet est PROJETÉ sur la paroi par un rayon (raycasting), 1,5 cm devant.
   L'enregistrement se fait à la création ; glueGraffiti() est appelé une fois tout le décor construit. */
const graffiti:Mesh[] = [];
export function stickToWall(mesh:Mesh):void {
    graffiti.push(mesh);
}
export function glueGraffiti():void {
    const COLS = 20, ROWS = 4, REACH = 1.6;
    for (const mesh of graffiti.splice(0)) {
        const world = mesh.computeWorldMatrix(true), half = mesh.getBoundingInfo().boundingBox.maximum;
        const back = Vector3.TransformNormal(new Vector3(0, 0, 1), world).normalize(), centre = mesh.getAbsolutePosition();
        // Seuls les murs proches sont testés : le calcul reste instantané
        const reach = half.length() + REACH;
        const near = scene.meshes.filter(m => {
            if( m === mesh || !m.isEnabled() || !m.isVisible || m.getTotalVertices() <= 8 || /mist|halo|cone|glow|sky|pool|dust/i.test(m.name) ) return false;
            const { minimumWorld:lo, maximumWorld:hi } = (m.computeWorldMatrix(true), m.getBoundingInfo().boundingBox);
            const gap = Vector3.Clamp(centre, lo, hi).subtract(centre).length(); // Distance du tag à la boîte du mesh
            return gap < reach;
        });
        const paths:Vector3[][] = [];
        let last = 0.02;
        for (let r = 0; r <= ROWS; r++) {
            const path:Vector3[] = [];
            for (let c = 0; c <= COLS; c++) {
                const local = new Vector3((c / COLS * 2 - 1) * half.x, (r / ROWS * 2 - 1) * half.y, 0);
                const start = Vector3.TransformCoordinates(local, world).subtract(back.scale(0.8)), ray = new Ray(start, back, 0.8 + REACH);
                let depth = Infinity;
                for (const wall of near) { const hit = ray.intersectsMesh(wall); if( hit.hit && hit.distance > 0.05 ) depth = Math.min(depth, hit.distance); }
                if( depth < Infinity ) last = depth - 0.8 - 0.015; // Sans mur derrière, on garde la profondeur voisine
                path.push(local.add(new Vector3(0, 0, last)));
            }
            paths.push(path);
        }
        const uvs = paths.flatMap((path, r) => path.map((_, c) => new Vector2(c / COLS, r / ROWS)));
        VertexData.CreateRibbon({ pathArray:paths, uvs, sideOrientation:Mesh.DOUBLESIDE }).applyToMesh(mesh);
        mesh.refreshBoundingInfo();
    }
}
