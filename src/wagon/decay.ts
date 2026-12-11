// src/wagon/decay.ts
import { DynamicTexture, Mesh, MeshBuilder, type StandardMaterial, type TransformNode } from "@babylonjs/core";
import { scene } from "./base.ts";
import { STATION, WAGON } from "./config.ts";
import { createMaterial, seededRandom } from "./materials.ts";
import { wagonRoot } from "./wagon.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    L'abandon : crasse, poussière, moisissures et fissures posées sur les sols, les murs et
    les rames, comme des décalcomanies (plans transparents à quelques millimètres de la surface).

    Deux dessins seulement (un pour les sols, un pour les murs). Chaque zone d'éclairage a son
    modèle caché, et toutes les taches sont des InstancedMesh de ce modèle : une centaine de
    salissures ne coûte presque rien et reste sous la limite de 8 lumières.
    Aucune collision, aucun clic : rien ne gêne la marche.
*/

const H  = STATION.PLATFORM.HEIGHT;
const SIZE = 512; // Résolution des deux dessins (pixels)

/* DESSINS */
type Ctx = CanvasRenderingContext2D;
const rand = seededRandom(1303);

// Tache floue : opaque au centre, transparente au bord
function blot(ctx:Ctx, x:number, y:number, r:number, rgb:string, alpha:number):void {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0,    `rgba(${rgb}, ${alpha})`);
    g.addColorStop(0.55, `rgba(${rgb}, ${alpha * 0.6})`);
    g.addColorStop(1,    `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
}
// Fissure : ligne brisée qui avance dans une direction en hésitant
function crack(ctx:Ctx, x:number, y:number, angle:number, steps:number):void {
    ctx.strokeStyle = "rgba(5, 6, 8, 0.75)";
    ctx.lineWidth   = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 0; i < steps; i++) {
        angle += (rand() - 0.5) * 1.1;
        x += Math.cos(angle) * 17;
        y += Math.sin(angle) * 17;
        ctx.lineTo(x, y);
    }
    ctx.stroke();
}
// Canvas transparent, dessiné une fois puis utilisé comme texture
function material(name:string, draw:(ctx:Ctx) => void):StandardMaterial {
    const texture = new DynamicTexture(`${name}.texture`, { width:SIZE, height:SIZE }, scene, true);
    const ctx     = texture.getContext() as unknown as Ctx;
    ctx.clearRect(0, 0, SIZE, SIZE);
    draw(ctx);
    texture.update();
    texture.hasAlpha = true;
    const result = createMaterial(name, { texture, specular:0 });
    result.useAlphaFromDiffuseTexture = true;
    result.zOffset = -2; // Toujours dessinée devant la surface qu'elle salit (pas de scintillement)
    return result;
}
// Position aléatoire autour du centre (les bords du carré restent vides : on ne voit pas sa forme)
const near = (spread:number) => SIZE / 2 + (rand() - 0.5) * SIZE * spread;

// SOL : boue séchée, poussière claire, éclats, traces de pas et traînées
const floorDirt = material("decay.floor", ctx => {
    for (let i = 0; i < 14; i++) blot(ctx, near(0.55), near(0.55), 40 + rand() * 70, "14, 11, 8", 0.55);
    for (let i = 0; i < 7; i++)  blot(ctx, near(0.55), near(0.55), 30 + rand() * 60, "150, 140, 120", 0.22);
    for (let i = 0; i < 650; i++) {
        ctx.fillStyle = rand() < 0.7 ? "rgba(8, 8, 8, 0.7)" : "rgba(180, 170, 150, 0.55)";
        const s = 1 + rand() * 4;
        ctx.fillRect(near(0.8), near(0.8), s, s * (0.4 + rand()));
    }
    // Empreintes de semelles qui s'éloignent toutes dans le même sens (la fuite)
    ctx.fillStyle = "rgba(10, 9, 8, 0.5)";
    for (let i = 0; i < 5; i++) {
        const x = 170 + i * 42 + (i % 2) * 8, y = 330 - i * 40 + (i % 2) * 34;
        for (const [dx, dy, r] of [[0, 0, 15], [17, -16, 11]]) {
            ctx.beginPath();
            ctx.ellipse(x + dx, y + dy, r * 1.25, r * 0.7, -0.75, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    crack(ctx, near(0.3), near(0.3), rand() * 6, 9);
});
// MUR : moisissures, coulures et fissures
const wallDirt = material("decay.wall", ctx => {
    for (let i = 0; i < 12; i++) blot(ctx, near(0.55), near(0.55), 35 + rand() * 75, "10, 14, 12", 0.65);
    for (let i = 0; i < 5; i++)  blot(ctx, near(0.5),  near(0.5),  30 + rand() * 50, "70, 45, 25", 0.45);
    for (let i = 0; i < 22; i++) {
        const x = near(0.7), y = near(0.45), length = 60 + rand() * 170;
        const g = ctx.createLinearGradient(0, y, 0, y + length);
        g.addColorStop(0, "rgba(8, 10, 14, 0.6)");
        g.addColorStop(1, "rgba(8, 10, 14, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(x, y, 2 + rand() * 6, length);
    }
    for (let i = 0; i < 400; i++) {
        ctx.fillStyle = "rgba(6, 8, 8, 0.65)";
        ctx.fillRect(near(0.65), near(0.65), 1 + rand() * 4, 1 + rand() * 4);
    }
    crack(ctx, SIZE * 0.45, SIZE * 0.2, 1.4, 14);
    crack(ctx, near(0.3), near(0.3), rand() * 6, 7);
});

/* MODÈLES ET POSE */
// Un modèle caché par dessin et par zone d'éclairage (les instances héritent de ses lumières)
const models = new Map<string, Mesh>();
function source(kind:"floor" | "wall", zones:ZoneName[]):Mesh {
    const key = `${kind}.${zones.join("-")}`;
    let mesh = models.get(key);
    if( !mesh ) {
        mesh = MeshBuilder.CreatePlane(`decay.${key}`, { size:1 }, scene);
        mesh.material   = kind === "floor" ? floorDirt : wallDirt;
        mesh.isVisible  = false;
        mesh.isPickable = false;
        addToZones(mesh, zones);
        models.set(key, mesh);
    }
    return mesh;
}
let count = 0;
function stamp(model:Mesh, x:number, y:number, z:number, rx:number, ry:number, width:number, height:number, parent:TransformNode | null = null):void {
    const instance = model.createInstance(`decay.${count++}`);
    instance.parent = parent;
    instance.position.set(x, y, z);
    instance.rotation.set(rx, ry, 0);
    instance.scaling.set(width, height, 1);
    instance.isPickable      = false;
    instance.checkCollisions = false;
}

// Sème `n` taches sur un rectangle de sol (rotation.x = +90° : le plan regarde vers le haut)
function floor(zone:ZoneName, n:number, x0:number, x1:number, y:number, z0:number, z1:number, parent:TransformNode | null = null, scale = 1):void {
    const model = source("floor", [zone]);
    for (let i = 0; i < n; i++) {
        const size = (1.6 + rand() * 2.4) * scale;
        // Réparties le long de Z (une par tranche) pour éviter les paquets ; hauteur à peine décalée
        const z = z0 + (z1 - z0) * (i + rand()) / n;
        stamp(model, x0 + rand() * (x1 - x0), y + (i % 5) * 0.0006, z, Math.PI / 2, rand() * Math.PI * 2, size, size, parent);
    }
}
/* Sème `n` taches le long d'un mur. Le plan regarde vers −Z : `facing` le tourne
   (+90° : vers −X, −90° : vers +X, 180° : vers +Z, 0 : vers −Z).
   `at` donne la position sur le mur à partir de l'avancement u (0 → 1). */
function wall(zones:ZoneName[], n:number, facing:number, at:(u:number) => [x:number, z:number], y0:number, y1:number, size:number, parent:TransformNode | null = null):void {
    const model = source("wall", zones);
    for (let i = 0; i < n; i++) {
        const [x, z] = at((i + 0.2 + rand() * 0.6) / n);
        const w = size * (0.7 + rand() * 0.7);
        stamp(model, x, y0 + rand() * (y1 - y0), z, 0, facing, w, w * (0.8 + rand() * 0.5), parent);
    }
}
const RIGHT = Math.PI / 2, LEFT = -Math.PI / 2, SOUTH = Math.PI, NORTH = 0;
const between = (a:number, b:number, u:number) => a + (b - a) * u;
const { PLATFORM, HALL, DEPOT, ARRIVAL } = STATION;

/* SOLS (au-dessus des revêtements de quai, épais de 12 mm) */
floor("quai", 34, 2.8, 9.6, H + 0.017, PLATFORM.Z_START + 1, HALL.Z_START - 1);
floor("hall", 46, 3, HALL.X_MAX - 2, H + 0.017, HALL.Z_START + 1, HALL.Z_END - 2, null, 1.5);
floor("depot", 18, 39, 57, H + 0.017, 107, 114.6);                    // Quai de la halte
floor("depot", 16, 30, 66, 0.06, 121, 128.5, null, 1.5);              // Atelier, au-delà de la voie
floor("arrival", 14, 97.5, 104.5, ARRIVAL.FLOOR_Y + H + 0.017, 26, 44);

/* MURS (6 mm devant la paroi : les textes, tags et écrans restent par-dessus) */
// Quai : mur du fond et mur de soutènement d'en face
wall(["quai"], 22, RIGHT, u => [PLATFORM.BACK_X - 0.006, between(-39, 28, u)], H + 0.7, H + 2.9, 2.2);
wall(["quai"], 14, LEFT,  u => [-6.994, between(-39, 28, u)], 1.1, 2.1, 1.8);
// Halle : mur est, pignon sud et pignon nord (de part et d'autre du passage du train)
wall(["hall"], 18, RIGHT, u => [HALL.X_MAX - 0.006, between(32, 78, u)], H + 0.8, 6, 3);
wall(["hall"], 6,  SOUTH, u => [between(12, 24, u), HALL.Z_START + 0.006], H + 1, 5.5, 3);
wall(["hall"], 7,  NORTH, u => [between(5, 25, u), HALL.Z_END - 0.006], H + 0.8, 5.8, 3);
// Dépôt : les deux grands murs
wall(["depot"], 14, SOUTH, u => [between(30, 66, u), DEPOT.Z_MIN + 0.006], 1.8, 5.5, 3.2);
wall(["depot"], 10, NORTH, u => [between(30, 66, u), DEPOT.Z_MAX - 0.006], 2.5, 6, 3.2);
// Salle des consignes
wall(["arrival"], 7, RIGHT, u => [ARRIVAL.X_MAX - 0.006, between(25, 45, u)], -1.6, 1.4, 2.4);
wall(["arrival"], 7, LEFT,  u => [ARRIVAL.X_MIN + 0.006, between(25, 45, u)], -2.4, 1.4, 2.8);

/* RAMES GARÉES : flancs encrassés (mêmes zones que les caisses ; les tags restent devant) */
const RAME:ZoneName[] = ["quai", "exterieur", "depot"];
wall(RAME, 12, LEFT,  u => [-4.8 + 1.84, between(-9, 26, u)], 1.5, 2.2, 1.7);   // Voie voisine
wall(RAME, 8,  NORTH, u => [between(31, 54, u), 125.5 - 1.84], 1.5, 2.2, 1.7);  // Rame du dépôt

/* VOITURE 6 : enfants du wagon, ils partent avec lui */
const { HALF_WIDTH:HW, FLOOR_Y:F, LENGTH } = WAGON;
for (const side of [-1, 1]) {
    // Bas de caisse à l'extérieur (3 mm sous les plaques « VOITURE 6 » et « TRAIN 8847 »)
    wall(["wagon"], 6, side > 0 ? RIGHT : LEFT, u => [side * (HW + 0.012), between(-LENGTH / 2 + 0.6, 2.2, u)], 1.5, 1.6, 0.8, wagonRoot);
    // Parois intérieures sous les vitres (la paroi regarde vers l'allée)
    wall(["wagon"], 5, side > 0 ? RIGHT : LEFT, u => [side * (HW - 0.085), between(-5.4, 2.2, u)], F + 0.4, F + 0.55, 0.8, wagonRoot);
}
floor("wagon", 9, -0.35, 0.35, F + 0.006, -5, 5, wagonRoot, 0.4); // Allée centrale
