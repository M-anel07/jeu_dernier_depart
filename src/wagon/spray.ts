// src/wagon/spray.ts
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { LIGHTS } from "./config.ts";
import { seededRandom, type Ctx } from "./materials.ts";
import { stickToWall } from "./signage.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    PEINTURE À LA BOMBE. Une police d'ordinateur, même « manuscrite », a des bords parfaits : sur un mur
    on voit tout de suite qu'elle est posée dessus. Ici chaque lettre est une suite de GESTES (des lignes
    brisées ou lissées), et la peinture est déposée le long du geste par petites touches floues :

      1. le nuage : gouttelettes projetées autour du trait ;
      2. le trait : des centaines de touches, dont la largeur et la charge en peinture varient ;
      3. les coulures : la peinture en trop descend, s'affine et finit en goutte ;
      4. les années : le mur s'est écaillé, la peinture est partie avec (on EFFACE des morceaux).

    Le résultat est éclairé par la scène comme le mur qui le porte ; un très léger éclat propre le garde
    lisible dans le noir. stickToWall() le plaque ensuite sur la paroi, même courbe.
*/

// Gestes d'une lettre : largeur, puis des traits "x,y x,y ..." (y : 0 = haut des capitales, 1 = ligne de base).
// Un trait qui commence par « ~ » est lissé (courbe), les autres gardent leurs angles.
const GLYPHS:Record<string, [width:number, ...strokes:string[]]> = {
    A:[.7, "0,1 .35,0 .7,1", ".13,.66 .57,.62"], B:[.6, "0,0 0,1", "~0,.02 .45,.05 .5,.25 .3,.46 0,.48", "~0,.48 .5,.5 .6,.75 .4,.98 0,1"],
    C:[.62, "~.6,.15 .35,0 .08,.2 0,.55 .15,.9 .4,1 .62,.82"], D:[.65, "0,0 0,1", "~0,0 .4,.05 .65,.45 .5,.88 0,1"],
    E:[.52, ".5,0 0,.02 0,1 .52,.98", "0,.5 .42,.47"], F:[.5, ".5,0 0,.02 0,1", "0,.5 .4,.47"],
    G:[.66, "~.62,.14 .35,0 .07,.2 0,.55 .15,.92 .42,1 .64,.8", ".64,1 .64,.56 .38,.56"], H:[.62, "0,0 0,1", ".62,0 .62,1", "0,.52 .62,.48"],
    I:[.08, ".04,0 .04,1"], J:[.45, "~.42,0 .43,.7 .3,.98 .1,.98 0,.78"], K:[.58, "0,0 0,1", ".55,0 .02,.56 .58,1"], L:[.48, "0,0 0,1 .48,.97"],
    M:[.78, "0,1 .06,0 .39,.62 .72,0 .78,1"], N:[.64, "0,1 0,0 .64,1 .64,0"], O:[.68, "~.34,0 .06,.2 0,.55 .14,.92 .36,1 .6,.85 .68,.48 .58,.12 .34,0"],
    P:[.55, "0,1 0,0", "~0,.02 .42,.04 .55,.25 .42,.5 0,.55"], Q:[.7, "~.34,0 .06,.2 0,.55 .14,.92 .36,1 .6,.85 .68,.48 .58,.12 .34,0", ".4,.72 .72,1.08"],
    R:[.58, "0,1 0,0", "~0,.02 .42,.04 .55,.25 .42,.5 0,.55", ".2,.54 .58,1"], S:[.55, "~.52,.12 .3,0 .05,.12 .08,.36 .35,.5 .53,.68 .46,.93 .22,1 0,.86"],
    T:[.62, "0,.03 .62,0", ".31,.02 .31,1"], U:[.62, "~0,0 .01,.65 .15,.97 .42,.98 .6,.7 .62,0"], V:[.64, "0,0 .32,1 .64,0"], W:[.9, "0,0 .22,1 .45,.3 .68,1 .9,0"],
    X:[.6, "0,0 .6,1", ".6,0 0,1"], Y:[.6, "0,0 .3,.5 .6,0", ".3,.5 .3,1"], Z:[.58, "0,.02 .58,0 0,1 .58,.98"],
    "É":[.52, ".5,0 0,.02 0,1 .52,.98", "0,.5 .42,.47", ".18,-.13 .4,-.3"], "È":[.52, ".5,0 0,.02 0,1 .52,.98", "0,.5 .42,.47", ".12,-.3 .34,-.13"],
    a:[.46, "~.42,.5 .22,.42 .02,.62 .06,.94 .28,.98 .42,.72", ".43,.46 .44,.98"], c:[.4, "~.4,.52 .2,.42 .01,.65 .08,.94 .26,1 .41,.88"],
    "ç":[.4, "~.4,.52 .2,.42 .01,.65 .08,.94 .26,1 .41,.88", "~.22,1.02 .3,1.12 .2,1.22 .1,1.18"], d:[.46, "~.42,.5 .22,.42 .02,.62 .06,.94 .28,.98 .42,.74", ".44,0 .43,1"],
    e:[.44, "~.03,.7 .42,.66 .36,.46 .18,.43 .01,.68 .1,.95 .28,1 .44,.88"], f:[.34, "~.36,.06 .2,.02 .14,.2 .14,1", "0,.44 .32,.42"],
    i:[.08, ".04,.44 .04,1", ".04,.2 .045,.22"], j:[.2, "~.16,.44 .17,1 .1,1.24 0,1.2", ".16,.2 .165,.22"], l:[.1, "~.04,0 .04,.86 .12,1"],
    m:[.66, ".02,.44 .02,1", "~.02,.62 .16,.44 .3,.52 .32,1", "~.32,.62 .46,.44 .62,.52 .64,1"], n:[.42, ".02,.44 .02,1", "~.02,.64 .2,.43 .38,.54 .4,1"],
    o:[.44, "~.22,.43 .02,.62 .06,.92 .24,1 .42,.82 .4,.52 .22,.43"], q:[.46, "~.42,.5 .22,.42 .02,.62 .06,.94 .28,.98 .42,.72", ".43,.46 .42,1.32"],
    r:[.3, ".02,.44 .02,1", "~.02,.68 .14,.46 .3,.47"], s:[.36, "~.35,.5 .18,.42 .03,.54 .16,.68 .34,.8 .24,.98 0,.92"], t:[.32, "~.13,.14 .12,.86 .2,1 .32,.95", "0,.42 .3,.4"],
    u:[.42, "~.01,.44 .03,.84 .18,1 .36,.86 .4,.6", ".4,.44 .41,1"], x:[.42, "0,.42 .4,1", ".4,.42 0,1"],
    0:[.56, "~.28,0 .04,.22 0,.6 .14,.95 .3,1 .5,.82 .56,.42 .46,.08 .28,0"], 1:[.24, "0,.24 .2,0 .2,1"], 2:[.55, "~.02,.2 .22,0 .48,.1 .46,.36 .2,.7 0,.98", "0,.98 .55,.96"],
    3:[.52, "~.02,.1 .3,0 .48,.18 .38,.42 .16,.47", "~.16,.47 .46,.52 .52,.78 .34,1 0,.92"], 4:[.6, ".42,1 .42,0 0,.66 .6,.64"], 5:[.52, ".5,0 .06,.02 .03,.44", "~.03,.44 .36,.38 .52,.66 .38,.96 0,.95"],
    6:[.52, "~.44,.02 .1,.35 0,.72 .2,1 .46,.9 .5,.64 .26,.5 .03,.68"], 7:[.52, "0,.02 .52,0 .18,1"], 8:[.52, "~.26,.46 .06,.3 .1,.06 .3,0 .46,.14 .42,.34 .26,.46 .03,.64 .04,.9 .26,1 .5,.88 .5,.64 .26,.46"],
    9:[.5, "~.46,.34 .22,.5 .02,.32 .1,.06 .34,.02 .47,.24 .42,.7 .24,1"],
    ".":[.06, ".02,.97 .04,.99"], ":":[.08, ".03,.36 .05,.38", ".03,.88 .05,.9"], "'":[.1, ".08,-.02 .02,.22"], "-":[.3, "0,.54 .3,.52"], " ":[.32],
};
const SPACE = 0.2;             // Blanc entre deux lettres (fraction de la hauteur des capitales)
const glyph = (c:string) => GLYPHS[c] ?? GLYPHS[c.toUpperCase()] ?? GLYPHS[" "];
const widthOf = (text:string) => [...text].reduce((sum, c) => sum + glyph(c)[0] + SPACE, -SPACE);

// Points d'un geste, tous les 2 % de la hauteur : ligne brisée, ou courbe de Catmull-Rom
function trace(stroke:string):[number, number][] {
    const smooth = stroke.startsWith("~");
    const p = stroke.replace("~", "").split(" ").map(s => s.split(",").map(Number) as [number, number]);
    const out:[number, number][] = [];
    for (let i = 0; i + 1 < p.length; i++) {
        const a = p[i], b = p[i + 1], before = p[i - 1] ?? a, after = p[i + 2] ?? b;
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.02));
        for (let k = 0; k < n; k++) {
            const t = k / n, axis = (c:0 | 1) => !smooth ? a[c] + (b[c] - a[c]) * t
                : 0.5 * (2 * a[c] + (b[c] - before[c]) * t + (2 * before[c] - 5 * a[c] + 4 * b[c] - after[c]) * t * t + (3 * a[c] - before[c] - 3 * b[c] + after[c]) * t * t * t);
            out.push([axis(0), axis(1)]);
        }
    }
    out.push(p[p.length - 1]);
    return out;
}

/** Dessine un tag dans un canvas transparent. lines : une ou plusieurs lignes. */
export function drawSpray(ctx:Ctx, w:number, h:number, lines:string[], color:string, seed:number, wear = 1):void {
    const rand = seededRandom(seed);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = "round";
    ctx.fillStyle = ctx.strokeStyle = color;
    // Taille des lettres : la plus grande qui tienne en largeur ET en hauteur, avec la place des coulures
    const size  = Math.min(w * 0.9 / Math.max(...lines.map(widthOf)), h * 0.86 / (lines.length * 1.45));
    const nib   = size * 0.062; // Demi-largeur du jet
    const drips:[number, number, number][] = [];
    const dab = (x:number, y:number, r:number, alpha:number) => { // Touche floue : trois disques emboîtés
        for (const [k, a] of [[1.35, 0.16], [1, 0.4], [0.7, 0.6]]) { ctx.globalAlpha = alpha * a; ctx.beginPath(); ctx.arc(x, y, r * k, 0, 6.29); ctx.fill(); }
    };
    lines.forEach((text, row) => {
        let x = (w - widthOf(text) * size) / 2;
        const top = (h - lines.length * size * 1.45) / 2 + row * size * 1.45 + size * 0.24;
        for (const c of text) {
            const [advance, ...strokes] = glyph(c);
            const lift = (rand() - 0.5) * 0.09, lean = (rand() - 0.5) * 0.16, k = 0.92 + rand() * 0.16; // Jamais deux lettres pareilles
            for (const stroke of strokes) {
                let load = 1; // Charge en peinture : elle varie avec la vitesse du bras
                const wobble = rand() * 9;
                trace(stroke).forEach(([px, py], i, all) => {
                    load += (rand() - 0.5) * 0.16; load = Math.min(1.25, Math.max(0.55, load));
                    const X = x + (px * k + (1 - py) * lean + Math.sin(i * 0.11 + wobble) * 0.012) * size, Y = top + (py * k + lift + Math.cos(i * 0.09 + wobble) * 0.012) * size;
                    const slow = i < 3 || i > all.length - 4 ? 1.14 : 1; // Le bras s'arrête : le trait s'épaissit
                    dab(X, Y, nib * slow * (0.86 + load * 0.16), 0.62 * load);
                    for (let n = 0; n < 2; n++) { // Nuage de gouttelettes
                        const a = rand() * 6.29, d = nib * (1.2 + rand() * rand() * 4.5);
                        ctx.globalAlpha = 0.12 + rand() * 0.3;
                        ctx.fillRect(X + Math.cos(a) * d, Y + Math.sin(a) * d, 1 + rand() * nib * 0.16, 1 + rand() * nib * 0.16);
                    }
                    if( rand() < (py > 0.8 ? 0.045 : 0.014) ) drips.push([X, Y, load]);
                });
            }
            x += (advance + SPACE) * size;
        }
    });
    // Coulures
    for (const [x, y, load] of drips) {
        const length = size * (0.1 + rand() * 0.55) * load, width = nib * (0.24 + rand() * 0.24);
        ctx.globalAlpha = 0.8;
        for (let k = 0; k < 1; k += 0.03) { ctx.beginPath(); ctx.arc(x + Math.sin(k * 7 + x) * width * 0.3, y + k * length, width * (1 - k * 0.45), 0, 6.29); ctx.fill(); }
        ctx.beginPath(); ctx.arc(x, y + length, width * 0.95, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Les années : on gomme des éclats, des traînées de pluie et un voile irrégulier
    ctx.globalCompositeOperation = "destination-out";
    const count = Math.round(w * h / 900 * wear);
    for (let i = 0; i < count; i++) { // Éclats : petits polygones, groupés par plaques
        const cx = rand() * w, cy = rand() * h, r = (0.4 + rand() * rand() * 5) * h / 220;
        if( Math.sin(cx / h * 5.1 + seed) + Math.sin(cy / h * 7.3 + cx / h * 2.2) < rand() * 1.9 - 0.9 ) continue;
        ctx.globalAlpha = 0.55 + rand() * 0.45;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) { const a = k / 6 * 6.29, d = r * (0.5 + rand() * 0.9); ctx.lineTo(cx + Math.cos(a) * d * 1.3, cy + Math.sin(a) * d); }
        ctx.fill();
    }
    for (let i = 0; i < w / 26 * wear; i++) { ctx.globalAlpha = 0.08 + rand() * 0.26; ctx.fillRect(rand() * w, rand() * h * 0.5, 1 + rand() * 3, h * (0.2 + rand() * 0.8)); }
    for (let i = 0; i < 9 * wear; i++) {
        const cx = rand() * w, cy = rand() * h, r = h * (0.12 + rand() * 0.3), g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, "rgba(0,0,0,0.6)"); g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.5 + rand() * 0.4; ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
}

/** Tag posé sur un mur. rotationY : 0 = lu depuis −Z ; π/2 = depuis −X ; −π/2 = depuis +X ; π = depuis +Z. */
let count = 0;
export function sprayTag(name:string, zone:ZoneName, text:string, width:number, height:number, color:string, position:Vector3, rotationY:number,
                         options:{ glow?:number, wear?:number, stick?:boolean, tilt?:number } = {}):Mesh {
    const res = Math.min(190, 2048 / width), w = Math.round(width * res), h = Math.round(height * res), seed = 700 + ++count * 31;
    const texture = new DynamicTexture(`${name}.texture`, { width:w, height:h }, scene, true);
    drawSpray(texture.getContext() as unknown as Ctx, w, h, text.split("\n"), color, seed, options.wear);
    texture.update();
    texture.hasAlpha = true;
    const material = new StandardMaterial(`${name}.spray`, scene);
    material.maxSimultaneousLights = LIGHTS.MAX_PER_MATERIAL;
    material.diffuseTexture  = texture;
    material.specularColor   = Color3.Black();
    material.useAlphaFromDiffuseTexture = true;
    material.zOffset         = -1; // Devant le mur, sans jamais scintiller avec lui
    // Lueur propre : la couleur de la peinture, très atténuée
    material.emissiveColor   = Color3.FromHexString(color).scale(options.glow ?? 0.1);
    const mesh = MeshBuilder.CreatePlane(name, { width, height }, scene);
    mesh.material   = material;
    mesh.position   = position;
    mesh.rotation.y = rotationY;
    mesh.rotation.z = options.tilt ?? Math.sin(count * 7.3) * 0.045;
    mesh.isPickable = false;
    addToZones(mesh, [zone]);
    if( options.stick !== false ) stickToWall(mesh);
    return mesh;
}
