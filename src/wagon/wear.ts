// src/wagon/wear.ts
import { Color3, DynamicTexture, type StandardMaterial } from "@babylonjs/core";
import { scene } from "./base.ts";
import { createMaterial, seededRandom } from "./materials.ts";

/*
    Usure dessinée directement dans le canvas d'un document : jaunissement, poussière,
    auréoles, pliures, sang séché, trous et bords déchirés.

    Les trous et les déchirures effacent réellement des pixels (mode « destination-out ») :
    le panneau doit être créé avec l'option cutout pour qu'ils soient transparents.
    Les dégâts sont placés dans les marges et les coins : le texte reste lisible.
*/

type Ctx = CanvasRenderingContext2D;

// Tache irrégulière : un polygone dont le rayon varie d'un sommet à l'autre
function blob(ctx:Ctx, rand:() => number, x:number, y:number, radius:number, points = 14, jitter = 0.45):void {
    ctx.beginPath();
    for (let i = 0; i < points; i++) {
        const a = (i / points) * Math.PI * 2;
        const r = radius * (1 - jitter / 2 + rand() * jitter);
        ctx[i ? "lineTo" : "moveTo"](x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
}

// Éclaboussure de sang séché : une flaque, des gouttes projetées de plus en plus petites, une coulure
function blood(ctx:Ctx, rand:() => number, x:number, y:number, size:number, drip:boolean):void {
    ctx.fillStyle = "rgba(128, 12, 10, 0.9)";
    blob(ctx, rand, x, y, size, 18, 0.7);
    ctx.fillStyle = "rgba(70, 4, 6, 0.65)";           // Cœur plus sombre
    blob(ctx, rand, x, y, size * 0.55);
    ctx.fillStyle = "rgba(135, 16, 12, 0.85)";
    for (let i = 0; i < 28; i++) {
        const a = rand() * Math.PI * 2, d = size * (1.1 + rand() * 2.6);
        blob(ctx, rand, x + Math.cos(a) * d, y + Math.sin(a) * d, size * (0.03 + rand() * 0.14) * (1.2 - d / (size * 4)), 8);
    }
    if( drip ) {
        ctx.fillRect(x - size * 0.12, y, size * 0.2, size * 2.4);
        blob(ctx, rand, x - size * 0.02, y + size * 2.4, size * 0.2, 10, 0.2);
    }
}

// Bords rongés : on découpe un liseré en dents de scie sur les quatre côtés, plus deux accrocs
function tornEdges(ctx:Ctx, rand:() => number, w:number, h:number, notches = true):void {
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    const depth = h * 0.028, step = h * 0.04;
    // at(d, i) : point situé à la distance d le long du côté et i vers l'intérieur
    const side = (length:number, at:(along:number, inward:number) => [number, number]) => {
        ctx.beginPath();
        ctx.moveTo(...at(0, -depth));
        for (let d = 0; d <= length + step; d += step) ctx.lineTo(...at(d, rand() * depth * (rand() < 0.1 ? 2.2 : 1)));
        ctx.lineTo(...at(length, -depth));
        ctx.closePath();
        ctx.fill();
    };
    side(w, (a, i) => [a, i]);
    side(w, (a, i) => [a, h - i]);
    side(h, (a, i) => [i, a]);
    side(h, (a, i) => [w - i, a]);
    // Accrocs : deux triangles profonds (coordonnées en fraction du document). Sans eux (notches = false) quand le texte va jusqu'au bord
    for (const [x0, y0, x1, y1, x2, y2] of notches ? [[0.7, 0, 0.745, 0.13, 0.775, 0], [1, 0.4, 0.935, 0.47, 1, 0.52]] : []) {
        ctx.beginPath();
        ctx.moveTo(x0 * w, y0 * h);
        ctx.lineTo(x1 * w, y1 * h);
        ctx.lineTo(x2 * w, y2 * h);
        ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
}

/* Billet abîmé trouvé dans la consigne */
export function wornTicket(ctx:Ctx, w:number, h:number):void {
    const rand = seededRandom(2347); // Mêmes dégâts à chaque lecture
    ctx.save();
    // 1. Papier jauni et assombri vers les bords
    const age = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.62);
    age.addColorStop(0, "rgba(120, 90, 40, 0)");
    age.addColorStop(1, "rgba(95, 62, 25, 0.38)");
    ctx.fillStyle = age;
    ctx.fillRect(0, 0, w, h);
    // 2. Poussière et salissures
    for (let i = 0; i < 2600; i++) {
        ctx.fillStyle = rand() < 0.7 ? `rgba(60, 45, 25, ${rand() * 0.45})` : `rgba(255, 250, 235, ${rand() * 0.4})`;
        const r = 0.6 + rand() * (rand() < 0.02 ? 7 : 2);
        ctx.fillRect(rand() * w, rand() * h, r, r);
    }
    // 3. Auréoles d'humidité
    ctx.strokeStyle = "rgba(110, 75, 30, 0.28)";
    ctx.fillStyle   = "rgba(130, 90, 40, 0.1)";
    ctx.lineWidth   = h * 0.01;
    for (const [x, y, r] of [[0.18, 0.28, 0.2], [0.83, 0.82, 0.26]]) {
        blob(ctx, rand, x * w, y * h, r * h, 26, 0.18);
        ctx.stroke();
    }
    // 4. Pliures : un trait sombre doublé d'un trait clair
    for (const [x0, y0, x1, y1] of [[0.36, 0, 0.33, 1], [0, 0.69, 1, 0.64]]) {
        for (const [offset, color] of [[0, "rgba(70, 50, 25, 0.25)"], [3, "rgba(255, 252, 240, 0.35)"]] as const) {
            ctx.strokeStyle = color;
            ctx.lineWidth   = 2;
            ctx.beginPath();
            ctx.moveTo(x0 * w + offset, y0 * h + offset);
            ctx.lineTo(x1 * w + offset, y1 * h + offset);
            ctx.stroke();
        }
    }
    // 5. Sang foncé dans les coins, et quelques gouttes isolées translucides
    blood(ctx, rand, w * 0.945, h * 0.09, h * 0.1, true);
    blood(ctx, rand, w * 0.055, h * 0.8, h * 0.085, false);
    blood(ctx, rand, w * 0.24, h * 0.04, h * 0.035, false);
    ctx.fillStyle = "rgba(125, 10, 10, 0.55)";
    for (const [x, y, r] of [[0.17, 0.4, 0.016], [0.86, 0.33, 0.022], [0.6, 0.93, 0.025], [0.9, 0.72, 0.012]]) blob(ctx, rand, x * w, y * h, r * h, 10, 0.3);
    // 6. Trous : un bord roussi, puis on perce
    for (const [x, y, r] of [[0.085, 0.12, 0.045], [0.915, 0.9, 0.055], [0.52, 0.06, 0.022], [0.045, 0.45, 0.025]]) {
        ctx.fillStyle = "rgba(55, 32, 12, 0.85)";
        blob(ctx, rand, x * w, y * h, r * h * 1.4, 16, 0.35);
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "#000";
        blob(ctx, rand, x * w, y * h, r * h, 12, 0.6);
        ctx.globalCompositeOperation = "source-over";
    }
    // 7. Bords abîmés
    tornEdges(ctx, rand, w, h);
    ctx.restore();
}

/* Affiche abîmée du hall : salissures, lambeaux arrachés, bords déchirés */
export function wornPoster(ctx:Ctx, w:number, h:number):void {
    const rand = seededRandom(2350);
    ctx.save();
    for (let i = 0; i < 1500; i++) {
        ctx.fillStyle = `rgba(40, 30, 20, ${rand() * 0.4})`;
        ctx.fillRect(rand() * w, rand() * h, 2 + rand() * 3, 2 + rand() * 3);
    }
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    blob(ctx, rand, w * 0.98, h * 0.05, h * 0.14, 11, 0.9);
    blob(ctx, rand, w * 0.03, h * 0.93, h * 0.12, 11, 0.9);
    ctx.globalCompositeOperation = "source-over";
    tornEdges(ctx, rand, w, h);
    ctx.restore();
}

/* Billet de la place 42 : vieilli, poussiéreux, légèrement déchiré (dégâts plus discrets) */
export function agedTicket(ctx:Ctx, w:number, h:number):void {
    const rand = seededRandom(4206);
    ctx.save();
    for (let i = 0; i < 1500; i++) {
        ctx.fillStyle = `rgba(70, 52, 30, ${rand() * 0.35})`;
        const r = 0.6 + rand() * 2;
        ctx.fillRect(rand() * w, rand() * h, r, r);
    }
    // Traces sombres discrètes dans les marges
    ctx.fillStyle = "rgba(75, 12, 10, 0.6)";
    for (const [x, y, r] of [[0.94, 0.86, 0.06], [0.9, 0.92, 0.025], [0.06, 0.2, 0.03], [0.1, 0.9, 0.018]]) blob(ctx, rand, x * w, y * h, r * h, 14, 0.6);
    ctx.fillStyle = "rgba(95, 70, 35, 0.2)";
    blob(ctx, rand, w * 0.12, h * 0.75, h * 0.2, 22, 0.25);
    // Deux petits trous
    ctx.globalCompositeOperation = "destination-out";
    ctx.fillStyle = "#000";
    blob(ctx, rand, w * 0.06, h * 0.09, h * 0.03, 10, 0.6);
    blob(ctx, rand, w * 0.95, h * 0.55, h * 0.022, 10, 0.6);
    ctx.globalCompositeOperation = "source-over";
    tornEdges(ctx, rand, w, h);
    ctx.restore();
}

/* Texture des mains et des manches : couleur de base, poussière, salissures et éraflures */
export function grime(ctx:Ctx, size:number, base:string, seed:number, scratches:number):void {
    const rand = seededRandom(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    // Salissures larges et diffuses
    for (let i = 0; i < 26; i++) {
        ctx.fillStyle = `rgba(60, 45, 35, ${0.08 + rand() * 0.18})`;
        blob(ctx, rand, rand() * size, rand() * size, size * (0.02 + rand() * 0.08), 16, 0.7);
    }
    // Poussière claire (béton) et grains sombres
    for (let i = 0; i < 3200; i++) {
        ctx.fillStyle = rand() < 0.55 ? `rgba(215, 205, 190, ${rand() * 0.7})` : `rgba(35, 25, 20, ${rand() * 0.55})`;
        const r = 0.5 + rand() * 1.8;
        ctx.fillRect(rand() * size, rand() * size, r, r);
    }
    // Éraflures : courts traits rouge sombre, doublés d'un liseré clair
    ctx.lineCap = "round";
    for (let i = 0; i < scratches; i++) {
        const x = rand() * size, y = rand() * size, a = rand() * Math.PI, length = size * (0.03 + rand() * 0.09);
        for (const [offset, color, width] of [[0, "rgba(115, 25, 20, 0.75)", 1.8], [2, "rgba(235, 190, 170, 0.35)", 1]] as const) {
            ctx.strokeStyle = color;
            ctx.lineWidth   = width;
            ctx.beginPath();
            ctx.moveTo(x, y + offset);
            ctx.lineTo(x + Math.cos(a) * length, y + Math.sin(a) * length + offset);
            ctx.stroke();
        }
    }
}


/*
    Papier usé : jaunissement, poussière, auréoles de moisissure, pliures, coins mangés et bords rongés.
    Sert à TOUS les documents et papiers posés dans le décor (journal, note, rapport, post-it, billets,
    reçu de consigne) : rien n'y est jamais neuf. Les dégâts restent dans les marges, le texte se lit.
    `seed` rend chaque papier différent ; `stained` ajoute une trace sombre (café, eau, sang séché).
*/
export function agedPaper(ctx:Ctx, w:number, h:number, seed = 77, stained = true, notches = true):void {
    const rand = seededRandom(seed);
    ctx.save();
    // 1. Jaunissement général, plus marqué sur les bords (dégradé radial inversé)
    const yellow = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, h * 0.95);
    yellow.addColorStop(0, "rgba(120, 90, 40, 0)");
    yellow.addColorStop(1, "rgba(120, 90, 40, 0.38)");
    ctx.fillStyle = yellow;
    ctx.fillRect(0, 0, w, h);
    // 2. Poussière et grains de saleté
    for (let i = 0; i < 1100; i++) {
        ctx.fillStyle = `rgba(70, 52, 30, ${rand() * 0.3})`;
        const r = 0.5 + rand() * 1.8;
        ctx.fillRect(rand() * w, rand() * h, r, r);
    }
    // 3. Auréoles d'humidité sur les bords (jamais au centre : le texte reste net)
    ctx.fillStyle = "rgba(95, 70, 35, 0.16)";
    blob(ctx, rand, w * 0.1, h * 0.82, h * 0.2, 22, 0.35);
    blob(ctx, rand, w * 0.92, h * 0.14, h * 0.14, 20, 0.35);
    // 4. Trace sombre dans un coin (café, eau sale ou sang séché)
    if( stained ) {
        ctx.fillStyle = "rgba(75, 16, 12, 0.5)";
        blob(ctx, rand, w * 0.93, h * 0.9, h * 0.05, 14, 0.6);
    }
    // 5. Pliures : une verticale et une horizontale, claires puis sombres
    for (const [x0, y0, x1, y1] of [[0.5, 0, 0.51, 1], [0, 0.5, 1, 0.49]]) {
        ctx.strokeStyle = "rgba(255, 250, 235, 0.22)";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x0 * w, y0 * h); ctx.lineTo(x1 * w, y1 * h); ctx.stroke();
        ctx.strokeStyle = "rgba(60, 45, 25, 0.22)";
        ctx.beginPath(); ctx.moveTo(x0 * w + 2, y0 * h + 2); ctx.lineTo(x1 * w + 2, y1 * h + 2); ctx.stroke();
    }
    ctx.restore();
    tornEdges(ctx, rand, w, h, notches); // Bords rongés : le panneau doit être créé avec cutout
}

/*
    Matériau d'un papier posé dans le décor (billet sur le siège, rapport sur l'établi, billet de la
    consigne) : une texture de papier usé (agedPaper) au lieu d'une couleur unie et neuve. La
    texture a un canal alpha : les bords rongés et les coins mangés sont réellement transparents.
*/
export function wornPaperMaterial(name:string, seed:number, base = "#e6dcc3"):StandardMaterial {
    const texture = new DynamicTexture(`${name}.texture`, { width:384, height:256 }, scene, true);
    const ctx = texture.getContext() as unknown as Ctx;
    ctx.clearRect(0, 0, 384, 256);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 384, 256);
    agedPaper(ctx, 384, 256, seed);
    texture.update();
    texture.hasAlpha = true;
    const material = createMaterial(name, { texture, color:Color3.White(), emissive:new Color3(0.2, 0.18, 0.13) });
    material.useAlphaFromDiffuseTexture = true;
    return material;
}
