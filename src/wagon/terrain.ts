// src/wagon/terrain.ts
import { DynamicTexture, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, Texture, Vector3, VertexData } from "@babylonjs/core";
import { scene } from "./base.ts";
import { STATION } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { createMaterial, makeTexture, seededRandom, speckle, stains } from "./materials.ts";
import { mood } from "./night.ts";
import { mistMaterial, VM } from "./village_materials.ts";
import { addToZones } from "./zones.ts";

/*
    LA MONTAGNE. Valmont est un village au creux d'un cirque ; la voie perce la montagne en tunnel et
    ressort de l'autre côté, sur une corniche au-dessus de la vallée.

    Le relief est UNE seule grille de triangles dont chaque sommet reçoit la hauteur heightAt(x, z) :
      - un fond plat (gare, village, triage) de hauteur 0 ;
      - des versants qui montent avec la distance au fond plat, plus un bruit fractal ;
      - à l'est, la vallée profonde (y ≈ -38) sous la corniche et le viaduc ;
      - des falaises : là où le relief saute d'un coup, deux lignes de la grille sont presque confondues.
    Les tunnels et les archives passent SOUS la montagne : la hauteur y est maintenue au-dessus d'eux.
*/

/* BRUIT : valeurs aléatoires sur une grille, interpolées en douceur, puis 4 octaves superposées */
const SIZE = 256;
const lattice = (() => {
    const rand = seededRandom(1126);
    return Float32Array.from({ length:SIZE * SIZE }, () => rand());
})();
const smooth = (t:number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const mix    = (a:number, b:number, t:number) => a + (b - a) * t;
function noise(x:number, z:number):number {
    const xi = Math.floor(x), zi = Math.floor(z), u = smooth(x - xi), v = smooth(z - zi);
    const at = (i:number, j:number) => lattice[((zi + j) & 255) * SIZE + ((xi + i) & 255)];
    return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v);
}
export function fbm(x:number, z:number):number { // Entre -1 et 1 environ
    let sum = 0, amplitude = 1, total = 0;
    for (let octave = 0; octave < 4; octave++) {
        sum += (noise(x + octave * 37, z - octave * 19) * 2 - 1) * amplitude;
        total += amplitude;
        amplitude *= 0.5; x *= 2.05; z *= 2.05;
    }
    return sum / total;
}

/* HAUTEUR DU TERRAIN */
const VALLEY_Y = -38;
export const LEDGE_Y = STATION.ARRIVAL.FLOOR_Y - 0.7; // Roche sous le ballast de la halte
// Distance (m) d'un point à un rectangle ; 0 à l'intérieur
const outside = (x:number, z:number, x0:number, x1:number, z0:number, z1:number) =>
    Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));

export function heightAt(x:number, z:number):number {
    // 1. Fond plat : la gare et le village, puis le triage et le dépôt
    const d = Math.min(outside(x, z, -86, 33, -56, 84), outside(x, z, -42, 74.4, 84, 143));
    const relief = d === 0 ? 0
        : 58 * smooth(d / 150) + d * 0.42 + fbm(x * 0.022, z * 0.022) * 20 * smooth(d / 55) + fbm(x * 0.09, z * 0.09) * 4 * smooth(d / 14);
    let h = Math.max(relief, d > 0 ? d * 0.12 : 0);
    // Petit torrent à sec sous le viaduc, à l'ouest du village
    if( d === 0 && x < -58 ) h = -2.6 * smooth((-58 - x) / 7) * smooth((x + 86) / 7);

    // 2. La montagne couvre le tunnel (x > 74, z > 46) et la galerie des archives
    if( x > 74.4 && z > 46.15 ) h = Math.max(h, 8 + (x - 74.4) * 0.3 + fbm(x * 0.06, z * 0.06) * 3);

    // 3. La vallée : versant ouest, corniche et versant est
    const band = mix(20, 0.25, smooth((x - 68) / 12)); // Falaise nette au-dessus de la halte, pente ailleurs
    const west = smooth((x - 50) / 28), north = 1 - smooth((z - 46.1) / band);
    const south = z < 22.3;
    const east  = 1 - (south ? smooth((x - 108) / 46) : smooth((x - 106.12) / 0.2));
    const carve = west * north * east;
    if( carve > 0 ) h = mix(h, VALLEY_Y + fbm(x * 0.03, z * 0.03) * 7, carve);
    if( x > 106.2 && x < 131 && z >= 22.3 && z < 53 ) h = Math.max(h, 5 + (x - 106) * 0.35 + fbm(x * 0.1, z * 0.1) * 2);
    // Corniche de la halte : plate, puis elle tombe en quelques mètres vers la vallée
    if( z < 46.15 && x < 106.2 ) {
        const drop = outside(x, z, 89.6, 106.2, 21.5, 46.2);
        if( drop < 12 ) h = mix(LEDGE_Y, h, smooth(drop / 12) * (drop === 0 ? 0 : 1));
    }
    return h;
}

/* GRILLE : lignes serrées près du joueur et au droit des falaises, larges au loin */
function lines(from:number, to:number, near:[number, number][], sharp:number[]):number[] {
    const values = new Set<number>(sharp);
    for (let v = from; v <= to;) {
        values.add(Math.round(v * 100) / 100);
        const close = near.some(([a, b]) => v >= a && v < b);
        v += close ? 3 : 9;
    }
    const sorted = [...values].sort((a, b) => a - b);
    return sorted.filter((v, i) => sharp.includes(v) || i === 0 || v - sorted[i - 1] > 0.6 || i === sorted.length - 1);
}
const xs = lines(-240, 260, [[-90, -54], [30, 135]], [-86, 33, 74.35, 74.9, 89.6, 106.1, 106.35, 131]);
const zs = lines(-250, 290, [[-62, 60], [80, 150]], [-56, 21.5, 22.2, 22.5, 46.1, 46.4, 84, 143]);

const positions:number[] = [], uvs:number[] = [], colors:number[] = [], indices:number[] = [], normals:number[] = [];
const GRASS = [0.42, 0.5, 0.3], DRY = [0.62, 0.52, 0.34], ROCK = [0.5, 0.52, 0.58], SNOW = [1.15, 1.2, 1.35];
for (const z of zs) for (const x of xs) {
    const h = heightAt(x, z);
    positions.push(x, h - 0.04, z);
    // UV : la hauteur entre dans le calcul, la texture n'est donc pas étirée sur les falaises
    uvs.push((x + h * 0.6) / 9, (z + h * 0.8) / 9);
    // Couleur selon la pente et l'altitude : pré, herbe sèche, roche, puis neige
    const slope = Math.hypot(heightAt(x + 1, z) - heightAt(x - 1, z), heightAt(x, z + 1) - heightAt(x, z - 1)) / 2;
    const rock  = smooth((slope - 0.6) / 0.7), snow = smooth((h - 44 + fbm(x * 0.05, z * 0.05) * 14) / 14) * (1 - rock * 0.55);
    const dry   = smooth(0.5 + fbm(x * 0.05 + 9, z * 0.05) * 1.4);
    const shade = 0.78 + fbm(x * 0.14, z * 0.14) * 0.3;
    for (let c = 0; c < 3; c++) colors.push(mix(mix(mix(GRASS[c], DRY[c], dry), ROCK[c], rock), SNOW[c], snow) * shade);
    colors.push(1);
}
/*
    PERCÉES : une falaise est un rideau de triangles presque vertical. Là où la voie ou une porte la
    traverse, ce rideau boucherait l'ouverture. Dans ces cases, on remonte donc le bas du rideau à la
    hauteur « top » (juste au-dessus de l'ouverture) ; le reste est caché derrière le mur de pierre.
      side "x" : la falaise suit x = at, l'ouverture va de from à to le long de z ; "z" : l'inverse.
*/
const OPENINGS = [
    { side:"x", at:74.35, from:112, to:124, top:7.2 }, // Entrée du tunnel
    { side:"z", at:46.1,  from:88,  to:100, top:3.6 }, // Sortie du tunnel, au terminus
    { side:"x", at:106.1, from:27,  to:32,  top:0.3 }, // Porte des archives
];
// Copie du sommet « low » remontée jusqu'à la hauteur top, le long du segment qui le relie à « high »
function raised(low:number, high:number, top:number):number {
    const y0 = positions[low * 3 + 1], y1 = positions[high * 3 + 1];
    const t  = Math.min(1, Math.max(0, (top - y0) / (y1 - y0 || 1)));
    for (const [list, step] of [[positions, 3], [uvs, 2], [colors, 4]] as const) {
        for (let c = 0; c < step; c++) list.push(mix(list[low * step + c], list[high * step + c], t));
    }
    return positions.length / 3 - 1;
}
for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < xs.length; i++) {
    let a = j * xs.length + i, b = a + 1, c = a + xs.length;
    const e = c + 1;
    for (const { side, at, from, to, top } of OPENINGS) {
        if( side === "x" && xs[i] === at && zs[j] < to && zs[j + 1] > from ) { a = raised(a, b, top); c = raised(c, e, top); }
        if( side === "z" && zs[j] === at && xs[i] < to && xs[i + 1] > from ) { a = raised(a, c, top); b = raised(b, e, top); }
    }
    indices.push(a, b, c, b, e, c);
}
VertexData.ComputeNormals(positions, indices, normals);
if( normals[1] < 0 ) { // Triangles tournés vers le bas : on inverse l'ordre des sommets
    for (let i = 0; i < indices.length; i += 3) [indices[i], indices[i + 1]] = [indices[i + 1], indices[i]];
    VertexData.ComputeNormals(positions, indices, normals);
}
const land = new Mesh("terrain.land", scene);
const data = new VertexData();
Object.assign(data, { positions, indices, normals, uvs, colors });
data.applyToMesh(land);
land.material = createMaterial("terrain.material", {
    specular:0,
    texture:makeTexture("terrain.tex", 512, 88, (ctx, size, rand) => { // Détail neutre : la couleur vient des sommets
        ctx.fillStyle = "#8d8d88"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 14000, 3, "#ffffff", "#1c1d18", 0.35);
        stains(ctx, size, rand, 10, "rgba(20,22,16,1)");
        for (let i = 0; i < 5000; i++) {
            const x = rand() * size, y = rand() * size;
            ctx.strokeStyle = rand() < 0.5 ? "rgba(235,235,215,0.3)" : "rgba(10,12,8,0.4)";
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (rand() - 0.5) * 12, y - 4 - rand() * 10); ctx.stroke();
        }
    }),
});
land.isPickable = false;
land.freezeWorldMatrix();
addToZones(land, ["exterieur"]);
// Sol invisible du village : le terrain dessiné n'a pas de collision, ce pavé suffit
const floor = MeshBuilder.CreateBox("terrain.floor", { width:56, height:1, depth:84 }, scene);
floor.position.set(-36, -0.5, -8);
floor.isVisible = floor.isPickable = false;
floor.checkCollisions = true;

/* FORÊT : sapins faits de deux plans croisés, posés par « thin instances » (un seul appel de dessin) */
const rand = seededRandom(5150);
function crossed(name:string, material:StandardMaterial, w:number, h:number, planes = 2):Mesh {
    const cards = Array.from({ length:planes }, (_, i) => {
        const card = MeshBuilder.CreatePlane(`${name}.${i}`, { width:w, height:h, sideOrientation:Mesh.DOUBLESIDE }, scene);
        card.position.y = h / 2;
        card.rotation.y = i * Math.PI / planes;
        return card;
    });
    const mesh = Mesh.MergeMeshes(cards, true)!;
    // Normales vers le haut : un feuillage s'éclaire comme le sol, sans face brutalement noire
    const count = mesh.getTotalVertices();
    mesh.setVerticesData("normal", Array.from({ length:count * 3 }, (_, i) => i % 3 === 1 ? 1 : 0));
    mesh.name       = name;
    mesh.material   = material;
    mesh.isPickable = false;
    return mesh;
}
function scatter(mesh:Mesh, spots:[x:number, y:number, z:number, scale:number, yaw:number][]):void {
    const buffer = new Float32Array(spots.length * 16);
    spots.forEach(([x, y, z, scale, yaw], i) =>
        Matrix.Compose(new Vector3(scale, scale, scale), Quaternion.RotationAxis(Vector3.Up(), yaw), new Vector3(x, y, z)).copyToArray(buffer, i * 16));
    mesh.thinInstanceSetBuffer("matrix", buffer, 16, true);
}
const pine = crossed("terrain.pine", VM.needles, 5.2, 10.5);
addToZones(pine, ["exterieur"]);
const pines:[number, number, number, number, number][] = [];
for (let tries = 0; tries < 9000 && pines.length < 1500; tries++) {
    const x = -200 + rand() * 400, z = -190 + rand() * 430, h = heightAt(x, z);
    if( h < 1.2 && h > -20 ) continue;                     // Ni dans le village ni sur la gare
    if( h > 52 ) continue;                                 // Au-dessus : la neige et la roche
    const slope = Math.hypot(heightAt(x + 1, z) - h, heightAt(x, z + 1) - h);
    if( slope > 1.25 || fbm(x * 0.03 + 5, z * 0.03) < -0.22 ) continue; // Falaises et clairières
    if( x > 86 && x < 104 && z < 48 && z > -150 && h > -30 ) continue;  // Dégagement du viaduc
    pines.push([x, h - 0.4, z, 0.65 + rand() * 0.85, rand() * 3]);
}
scatter(pine, pines);

// Sapins plantés à la main, près de la gare
export function firs(name:string, spots:[x:number, y:number, z:number, scale:number][]):void {
    const mesh = crossed(name, VM.needles, 5.2, 10.5);
    addToZones(mesh, ["exterieur"]);
    scatter(mesh, spots.map(([x, y, z, scale]) => [x, y, z, scale, rand() * 3]));
}

/* HERBES FOLLES : le long des voies, au pied des murs, dans le village et sur la halte */
export function weeds(name:string, zone:"quai" | "hall" | "exterieur" | "village" | "arrival", spots:[x:number, y:number, z:number, scale:number][], dry = false):void {
    const mesh = crossed(name, dry ? VM.grassDry : VM.grass, 0.95, 0.75);
    addToZones(mesh, [zone]);
    scatter(mesh, spots.map(([x, y, z, scale]) => [x, y, z, scale, rand() * 3]));
}
// n touffes dans un rectangle, à la hauteur y
export function patch(n:number, x0:number, x1:number, z0:number, z1:number, y = 0, low = 0.45, high = 1.1):[number, number, number, number][] {
    return Array.from({ length:n }, () => [x0 + rand() * (x1 - x0), y - 0.02, z0 + rand() * (z1 - z0), low + rand() * (high - low)]);
}

/* LIGNES DE CRÊTE au loin : deux cylindres peints, le plus lointain est le plus pâle (perspective aérienne) */
function ridge(name:string, radius:number, base:number, peak:number, color:string, seed:number, snowy:boolean):StandardMaterial {
    const W = 2048, HGT = 512;
    const texture = new DynamicTexture(`${name}.tex`, { width:W, height:HGT }, scene, true);
    const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
    ctx.clearRect(0, 0, W, HGT);
    // Profil : le bruit est lu sur un cercle, donc les deux bords de l'image se raccordent
    const line = Array.from({ length:W + 1 }, (_, x) => {
        const a = x / W * Math.PI * 2;
        const broad = fbm(seed + Math.cos(a) * 1.6, seed + Math.sin(a) * 1.6), fine = fbm(seed + Math.cos(a) * 9, Math.sin(a) * 9);
        return HGT * (0.52 - broad * 0.55 - Math.abs(fine) * 0.16);
    });
    const outline = () => { ctx.beginPath(); ctx.moveTo(0, HGT); line.forEach((y, x) => ctx.lineTo(x, y)); ctx.lineTo(W, HGT); ctx.closePath(); };
    outline();
    const fill = ctx.createLinearGradient(0, 0, 0, HGT);
    fill.addColorStop(0, color);
    fill.addColorStop(1, "#262a44");
    ctx.fillStyle = fill;
    ctx.fill();
    if( snowy ) { // Neige : couloirs clairs sous la crête, découpés dans la silhouette
        ctx.save(); outline(); ctx.clip();
        for (let x = 0; x < W; x += 3) {
            const depth = Math.max(0, (HGT * 0.44 - line[x]) * (0.35 + Math.abs(fbm(x * 0.05, seed)) * 1.5));
            const g = ctx.createLinearGradient(0, line[x], 0, line[x] + depth + 1);
            g.addColorStop(0, "rgba(176,184,224,0.75)");
            g.addColorStop(1, "rgba(176,184,224,0)");
            ctx.fillStyle = g;
            ctx.fillRect(x, line[x], 3, depth);
        }
        ctx.restore();
    }
    texture.update();
    texture.hasAlpha = true;
    texture.wrapU = Texture.WRAP_ADDRESSMODE;
    texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    const material = new StandardMaterial(name, scene);
    material.disableLighting = true;
    material.backFaceCulling = false;
    material.fogEnabled      = false;
    material.emissiveTexture = texture;
    material.opacityTexture  = texture;
    const cylinder = MeshBuilder.CreateCylinder(name, { diameter:radius * 2, height:peak - base, tessellation:72, cap:Mesh.NO_CAP }, scene);
    cylinder.position.set(20, (peak + base) / 2, 30);
    cylinder.material   = material;
    cylinder.isPickable = false;
    cylinder.alphaIndex = radius > 420 ? 1 : 2; // Le plus lointain d'abord
    return material;
}
const ridges = [ridge("terrain.ridge.far", 440, -70, 230, "#4a4d78", 7.3, true), ridge("terrain.ridge.near", 380, -80, 150, "#33375a", 21.7, false)];

/* BRUME au fond de la vallée : de grandes nappes horizontales qui dérivent */
const mist = mistMaterial("terrain.mist", "#59608f", 0.75);
const banks = ([[84, -30, -60, 120], [98, -26, -20, 90], [78, -24, 12, 70], [104, -28, -110, 150]] as const).map(([x, y, z, size], i) => {
    const plane = MeshBuilder.CreatePlane(`terrain.mist.${i}`, { size }, scene);
    plane.rotation.x = Math.PI / 2;
    plane.position.set(x, y, z);
    plane.material   = mist;
    plane.isPickable = false;
    return { plane, x };
});
let clock = 0;
hooksRenderLoop.set("terrain.sky", (dt:number) => {
    clock += dt;
    banks.forEach(({ plane, x }, i) => { plane.position.x = x + Math.sin(clock * 0.05 + i * 2) * 9; });
    const level = 0.35 + 0.65 * mood.power; // Une coupure de courant assombrit un peu l'horizon
    ridges.forEach(material => { material.emissiveTexture!.level = level; });
});
