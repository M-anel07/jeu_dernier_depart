// src/wagon/annex.ts
import { Color3, Curve3, Mesh, MeshBuilder, PointLight, Vector3, type StandardMaterial } from "@babylonjs/core";
import { scene } from "./base.ts";
import { STATION } from "./config.ts";
import { createMaterial, MATERIALS, seededRandom } from "./materials.ts";
import { createSign, type SignOptions } from "./signage.ts";
import { createMemorialSet } from "./memorial.ts";
import { addToZones, restrictLightToZones, type ZoneName } from "./zones.ts";

/*
    LES SALLES ET LES TUNNELS À PIED

    Deux parcours ajoutés à la gare, avec de VRAIES courbes (spline de Catmull-Rom) :

      1. Derrière le quai (zone « annex ») : porte sud du quai → tunnel courbe → SALLE D'ATTENTE →
         tunnel en S → BUREAU DES OBJETS TROUVÉS (le reçu de la consigne 42 y est) → tunnel courbe →
         porte nord, retour sur le quai. C'est une boucle : on ne peut pas se perdre.
      2. Au terminus (zone « archive ») : salle des consignes → galerie courbe → ARCHIVES, où se
         trouve la clé de la consigne n°42.

    Construction d'un tunnel : on échantillonne la courbe, on décale chaque point de ± largeur / 2
    le long du vecteur latéral (Cross(haut, tangente)), puis on tend deux rubans (les murs) et un
    ruban de plafond. Les collisions sont des pavés invisibles orientés le long de chaque segment.
*/

const H = STATION.PLATFORM.HEIGHT; // Niveau du sol des salles (celui du quai)
const ROOM_H = 3.4;                // Hauteur sous plafond

const wallPaint = createMaterial("annex.wall",    { color:new Color3(0.42, 0.45, 0.4), twoSided:true });
const wallLow   = createMaterial("annex.wainscot",{ color:new Color3(0.2, 0.28, 0.26), twoSided:true });
const ceiling   = createMaterial("annex.ceiling", { color:new Color3(0.22, 0.23, 0.25), twoSided:true });
const wood      = createMaterial("annex.wood",    { color:new Color3(0.32, 0.2, 0.11) });
const card      = createMaterial("annex.card",    { color:new Color3(0.45, 0.34, 0.22) });
const metal     = createMaterial("annex.metal",   { color:new Color3(0.3, 0.33, 0.37), specular:0.3 });
const lamp      = createMaterial("annex.lamp",    { color:Color3.Black(), emissive:new Color3(1, 0.86, 0.6) });
const leather   = ["#5b2b22", "#1f3a52", "#4a4a2a", "#2b2b30"].map((hex, i) =>
    createMaterial(`annex.leather.${i}`, { color:Color3.FromHexString(hex) }));

/* OUTILS */
function put<T extends Mesh>(mesh:T, zone:ZoneName, material:StandardMaterial):T {
    mesh.material       = material;
    mesh.receiveShadows = false;
    addToZones(mesh, [zone]);
    return mesh;
}
// Pavé défini par son centre ; collide : le voyageur ne le traverse pas
function box(name:string, zone:ZoneName, material:StandardMaterial, w:number, h:number, d:number,
             x:number, y:number, z:number, collide = false, yaw = 0):Mesh {
    const mesh = put(MeshBuilder.CreateBox(name, { width:w, height:h, depth:d }, scene), zone, material);
    mesh.position.set(x, y, z);
    mesh.rotation.y      = yaw;
    mesh.checkCollisions = collide;
    mesh.freezeWorldMatrix();
    return mesh;
}
// Écriteau : position, orientation (0 : lisible depuis −Z ; π/2 : depuis −X ; −π/2 : depuis +X ; π : depuis +Z)
function sign(name:string, x:number, y:number, z:number, yaw:number, options:SignOptions):Mesh {
    const mesh = createSign(name, options);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.isPickable = false;
    return mesh;
}
// Peinture à la main sur un mur (fond transparent)
function scrawl(name:string, text:string, x:number, y:number, z:number, yaw:number, color = "#b91c1c", width = 2.6):void {
    sign(name, x, y, z, yaw, {
        width, height:0.55, emissive:true, glow:0.55, background:"transparent",
        lines:[{ text, size:0.5, weight:700, color, align:"center", font:`"Segoe Print", "Comic Sans MS", cursive` }],
    });
}

/* TUNNEL COURBE : points = passage de l'axe (x, z) au sol ; y = hauteur du sol */
function tunnel(name:string, zone:ZoneName, y:number, width:number, points:[number, number][]):void {
    const curve = Curve3.CreateCatmullRomSpline(points.map(([x, z]) => new Vector3(x, y, z)), 7, false).getPoints();
    const sides:Vector3[][] = [[], []];
    curve.forEach((p, i) => {
        // Tangente par différence des voisins, puis latéral horizontal = Cross(haut, tangente)
        const tangent = curve[Math.min(i + 1, curve.length - 1)].subtract(curve[Math.max(i - 1, 0)]).normalize();
        const side    = Vector3.Cross(Vector3.Up(), tangent).normalize().scaleInPlace(width / 2);
        sides[0].push(p.subtract(side));
        sides[1].push(p.add(side));
    });
    const up = (path:Vector3[], h:number) => path.map(p => new Vector3(p.x, p.y + h, p.z));
    sides.forEach((path, s) => {
        put(MeshBuilder.CreateRibbon(`${name}.low.${s}`,  { pathArray:[path, up(path, 1.1)] }, scene), zone, wallLow);
        put(MeshBuilder.CreateRibbon(`${name}.wall.${s}`, { pathArray:[up(path, 1.1), up(path, 3)] }, scene), zone, wallPaint);
        // Collisions : un pavé invisible par segment, orienté comme lui (atan2(dx, dz) = lacet)
        for (let i = 0; i + 1 < path.length; i++) {
            const a = path[i], b = path[i + 1];
            const length = Vector3.Distance(a, b);
            if( length < 0.05 ) continue;
            const wall = box(`${name}.collide.${s}.${i}`, zone, wallPaint, 0.16, 3, length + 0.12,
                (a.x + b.x) / 2, y + 1.5, (a.z + b.z) / 2, true, Math.atan2(b.x - a.x, b.z - a.z));
            wall.isVisible  = false;
            wall.isPickable = false;
        }
    });
    put(MeshBuilder.CreateRibbon(`${name}.roof`, { pathArray:[up(sides[0], 3), up(curve, 3.45), up(sides[1], 3)] }, scene), zone, ceiling);
    // Réglettes lumineuses au plafond (émissives : aucune lumière de plus)
    for (let i = 4; i < curve.length - 2; i += 7) {
        const p = curve[i], q = curve[i + 1];
        box(`${name}.tube.${i}`, zone, lamp, 0.09, 0.05, 0.9, p.x, y + 3.36, p.z, false, Math.atan2(q.x - p.x, q.z - p.z));
    }
}

/* SALLE rectangulaire avec ses portes (côté, position du centre le long du mur, largeur) */
type Side = "west" | "east" | "south" | "north";
function room(name:string, zone:ZoneName, y:number, x0:number, x1:number, z0:number, z1:number,
              doors:{ side:Side, at:number, width:number }[]):void {
    const wall = (side:Side, from:number, to:number) => {
        // Le mur est découpé autour des portes, puis chaque tronçon devient un pavé
        const gaps = doors.filter(d => d.side === side).sort((a, b) => a.at - b.at);
        let start = from;
        const pieces:[number, number][] = [];
        for (const gap of gaps) {
            pieces.push([start, gap.at - gap.width / 2]);
            start = gap.at + gap.width / 2;
        }
        pieces.push([start, to]);
        const alongX = side === "south" || side === "north";
        const fixed  = side === "west" ? x0 : side === "east" ? x1 : side === "south" ? z0 : z1;
        pieces.filter(([a, b]) => b - a > 0.05).forEach(([a, b], i) => {
            const mid = (a + b) / 2, len = b - a;
            for (const [h0, h1, material, t] of [[0, 1.1, wallLow, 0.22], [1.1, ROOM_H, wallPaint, 0.2]] as const) {
                box(`${name}.${side}.${i}.${h0}`, zone, material, alongX ? len : t, h1 - h0, alongX ? t : len,
                    alongX ? mid : fixed, y + (h0 + h1) / 2, alongX ? fixed : mid, true);
            }
        });
        // Linteau au-dessus de chaque porte
        gaps.forEach((gap, i) => box(`${name}.${side}.lintel.${i}`, zone, wallPaint,
            alongX ? gap.width : 0.2, ROOM_H - 2.7, alongX ? 0.2 : gap.width,
            alongX ? gap.at : fixed, y + (2.7 + ROOM_H) / 2, alongX ? fixed : gap.at));
    };
    wall("west", z0, z1); wall("east", z0, z1); wall("south", x0, x1); wall("north", x0, x1);
    box(`${name}.ceiling`, zone, ceiling, x1 - x0, 0.2, z1 - z0, (x0 + x1) / 2, y + ROOM_H + 0.1, (z0 + z1) / 2);
}

/* ===================== 1. DERRIÈRE LE QUAI ===================== */
// Dalle commune des salles (le voyageur ne peut pas sortir des murs)
box("annex.floor", "annex", MATERIALS.tiles, 20, H, 58, 20.9, H / 2, -5, true);
tunnel("annex.t1", "annex", H, 3, [[10.9, -18.5], [13.5, -18.5], [17, -20.5], [18.2, -25], [20, -27], [22, -27]]);
room("annex.waiting", "annex", H, 22, 30, -32, -21, [{ side:"west", at:-27, width:3 }, { side:"north", at:26, width:3 }]);
tunnel("annex.t2", "annex", H, 3, [[26, -21], [26, -18.5], [23.5, -15], [19.5, -11], [20.5, -6], [24.5, -3], [25, 0]]);
room("annex.lost", "annex", H, 20, 30, 0, 11, [{ side:"south", at:25, width:3 }, { side:"west", at:6, width:3 }]);
tunnel("annex.t3", "annex", H, 3, [[20, 6], [18, 6.2], [15.5, 9], [14.5, 12.5], [13, 13.5], [10.9, 13.5]]);

/* Portes sur le quai : encadrements et panneaux indicateurs */
for (const [z, label] of [[-18.5, "SALLE D'ATTENTE"], [13.5, "OBJETS TROUVÉS"]] as const) {
    for (const s of [-1, 1]) box(`annex.door.post.${z}.${s}`, "quai", metal, 0.5, 2.8, 0.22, 10.55, H + 1.4, z + s * 1.55);
    sign(`annex.door.sign.${z}`, 10.3, H + 3.05, z, Math.PI / 2, {
        width:2.8, height:0.55, emissive:true, glow:1.1, background:"#0F172A", border:"#F8FAFC",
        lines:[{ text:`${label}  >`, size:0.46, weight:700, align:"center" }],
    });
}

/* Salle d'attente : bancs en rangées, tableau des départs, affiches, horloge arrêtée */
const benchSeat = put(MeshBuilder.CreateBox("annex.bench.seat", { width:2.2, height:0.09, depth:0.5 }, scene), "annex", wood);
const benchBack = put(MeshBuilder.CreateBox("annex.bench.back", { width:2.2, height:0.55, depth:0.07 }, scene), "annex", wood);
const benchLeg  = put(MeshBuilder.CreateBox("annex.bench.leg",  { width:0.08, height:0.45, depth:0.45 }, scene), "annex", metal);
[benchSeat, benchBack, benchLeg].forEach(m => { m.isVisible = false; });
[[24.6, -29.5, 0], [27.6, -29.5, 0.06], [24.6, -24.5, Math.PI], [28, -24.2, Math.PI - 0.5]].forEach(([x, z, yaw], i) => {
    const place = (model:Mesh, dx:number, y:number, dz:number, tilt = 0) => {
        const part = model.createInstance(`${model.name}.${i}.${dx}`);
        part.position.set(x + dx * Math.cos(yaw) + dz * Math.sin(yaw), H + y, z - dx * Math.sin(yaw) + dz * Math.cos(yaw));
        part.rotation.set(tilt, yaw, 0);
        part.isPickable = false;
    };
    place(benchSeat, 0, 0.46, 0);
    place(benchBack, 0, 0.82, -0.24, -0.1);
    for (const dx of [-0.95, 0.95]) place(benchLeg, dx, 0.22, 0);
    const solid = box(`annex.bench.solid.${i}`, "annex", wood, 2.2, 0.9, 0.55, x, H + 0.45, z, true, yaw);
    solid.isVisible = false;
});
sign("annex.departures", 29.85, H + 2.1, -27, Math.PI / 2, {
    width:4.4, height:2, emissive:true, glow:1, background:"#0b0f14", border:"#F6B12D",
    lines:[
        { text:"DÉPARTS - VOIE 6", size:0.13, weight:700, align:"center", color:"#F6B12D" },
        { text:"23:47  8847  Saint-Aubin-les-Forges   RETARD", size:0.1, align:"center" },
        { text:"23:52  8849  Clairmont                SUPPRIMÉ", size:0.1, align:"center", color:"#94a3b8" },
        { text:"00:05  8845  Pont-de-Vère            SUPPRIMÉ", size:0.1, align:"center", color:"#94a3b8" },
        { text:"Saint-Aubin par le viaduc de Morvan", size:0.085, align:"center", color:"#cbd5e1" },
    ],
});
sign("annex.poster", 24, H + 2, -31.86, Math.PI, {
    width:1.7, height:2.1, emissive:true, glow:0.6, background:"#e8d9b0",
    lines:[
        { text:"VISITEZ",                 size:0.1,  color:"#7f1d1d", weight:700, align:"center" },
        { text:"SAINT-AUBIN",             size:0.14, color:"#1e3a5f", weight:700, align:"center" },
        { text:"LES FORGES",              size:0.11, color:"#1e3a5f", weight:700, align:"center" },
        { text:"par le viaduc de Morvan", size:0.07, color:"#111827", align:"center" },
        { text:"Trains tous les soirs",   size:0.07, color:"#111827", align:"center" },
    ],
});
scrawl("annex.tag.a", "Elle attend son fils.", 28, H + 2, -31.86, Math.PI, "#e2e8f0");

/* Tunnels : mots laissés sur les murs, posés face au passage */
scrawl("annex.tag.b", "8847", 20.4, H + 1.8, -13.2, -0.9);
scrawl("annex.tag.c", "PAS CE SOIR", 16.6, H + 1.9, -22.4, -0.6, "#f6b12d", 2);

/* Objets trouvés : comptoir, étagères chargées de valises et de cartons */
box("annex.counter", "annex", wood, 3.4, 1, 0.8, 27.4, H + 0.5, 6.6, true);
box("annex.counter.top", "annex", metal, 3.6, 0.06, 0.95, 27.4, H + 1.03, 6.6);
sign("annex.lost.sign", 25, H + 2.75, 10.86, 0, {
    width:4, height:0.6, emissive:true, glow:0.9, background:"#0F172A", border:"#D97706",
    lines:[{ text:"BUREAU DES OBJETS TROUVÉS", size:0.45, weight:700, align:"center" }],
});
const rand = seededRandom(4217);
const cases = leather.map((material, i) => {
    const model = put(MeshBuilder.CreateBox(`annex.case.${i}`, { width:0.7, height:0.45, depth:0.3 }, scene), "annex", material);
    model.isVisible = false;
    return model;
});
const carton = put(MeshBuilder.CreateBox("annex.carton", { size:0.5 }, scene), "annex", card);
carton.isVisible = false;
let item = 0;
function stack(x:number, y:number, z:number, yaw:number):void {
    const source = rand() < 0.75 ? cases[Math.floor(rand() * cases.length)] : carton;
    const copy = source.createInstance(`annex.item.${item++}`);
    const scale = 0.7 + rand() * 0.45;
    copy.scaling.setAll(scale);
    copy.position.set(x, y + (source === carton ? 0.25 : 0.225) * scale, z);
    copy.rotation.y = yaw + (rand() - 0.5) * 0.5;
    copy.isPickable = false;
}
for (let shelf = 0; shelf < 3; shelf++) {
    const y = H + 0.35 + shelf * 0.85;
    box(`annex.shelf.east.${shelf}`, "annex", metal, 0.6, 0.05, 10, 29.55, y, 5.5);
    for (let z = 1; z < 10.4; z += 0.8) stack(29.55, y, z, Math.PI / 2);
    box(`annex.shelf.south.${shelf}`, "annex", metal, 2.6, 0.05, 0.6, 21.8, y, 0.45);
    for (let x = 20.9; x < 23; x += 0.75) stack(x, y, 0.45, 0);
}
box("annex.shelf.block", "annex", metal, 2.6, 2, 0.6, 21.8, H + 1, 0.45, true).isVisible = false;
// Un tas de bagages abandonnés au milieu de la salle
[[22.6, 8.8], [23.3, 9.4], [22.3, 9.8], [22.9, 9.1]].forEach(([x, z]) => stack(x, H, z, rand() * 3));
stack(22.8, H + 0.45, 9.3, 0.4);

/* Bougies et fleurs : quelqu'un est passé se recueillir */
const annexMemorial = createMemorialSet("annex.memorial", "annex");
[[22.5, -31.4], [22.9, -31.5], [23.3, -31.3], [23.8, -31.55]].forEach(([x, z], i) =>
    annexMemorial.candle(new Vector3(x, H, z), i % 2 === 0, 1));
annexMemorial.bouquet(new Vector3(23.1, H, -31.1), 0.6);

/* Points d'intérêt posés dans les salles (interactions.ts) */
export const ANNEX_SPOTS = {
    letter : new Vector3(27.6, H + 0.53, -29.45), // Sur un banc de la salle d'attente
    receipt: new Vector3(26.6, H + 1.08, 6.55),   // Sur le comptoir des objets trouvés
    drawing: new Vector3(28.3, H + 1.08, 6.65),
};

/* ===================== 2. AU TERMINUS : GALERIE ET ARCHIVES ===================== */
const { X_MAX, FLOOR_Y } = STATION.ARRIVAL;
const AH = FLOOR_Y + H; // Sol du quai d'arrivée
box("archive.floor", "archive", MATERIALS.concrete, 22, H, 28, X_MAX + 11.4, FLOOR_Y + H / 2, 37, true);
tunnel("archive.t", "archive", AH, 3, [[X_MAX + 0.4, 29.5], [110, 29.5], [114, 33], [113, 38], [115.5, 42], [118, 42]]);
room("archive.room", "archive", AH, 118, 127, 36, 49, [{ side:"west", at:42, width:3 }]);
sign("archive.sign", X_MAX - 0.05, AH + 3.05, 29.5, Math.PI / 2, {
    width:2.8, height:0.55, emissive:true, glow:1.1, background:"#0F172A", border:"#F8FAFC",
    lines:[{ text:"ARCHIVES  >", size:0.46, weight:700, align:"center" }],
});
// Classeurs métalliques, bureau et cartons d'archives
const cabinet = put(MeshBuilder.CreateBox("archive.cabinet", { width:0.55, height:1.5, depth:0.75 }, scene), "archive", metal);
cabinet.isVisible = false;
for (let i = 0; i < 12; i++) {
    const copy = cabinet.createInstance(`archive.cabinet.${i}`);
    copy.position.set(126.55, AH + 0.75, 37 + i * 0.95);
    copy.rotation.y = i === 4 ? -0.4 : 0;
    copy.isPickable = false;
}
box("archive.cabinet.block", "archive", metal, 0.6, 1.5, 11.6, 126.6, AH + 0.75, 42.2, true).isVisible = false;
box("archive.desk", "archive", wood, 1.1, 0.08, 2, 123, AH + 0.86, 44, true);
for (const [dx, dz] of [[-0.45, -0.9], [0.45, -0.9], [-0.45, 0.9], [0.45, 0.9]]) {
    box(`archive.desk.leg.${dx}.${dz}`, "archive", metal, 0.07, 0.82, 0.07, 123 + dx, AH + 0.41, 44 + dz);
}
scrawl("archive.tag", "CLASSÉ SANS SUITE", 122, AH + 2.3, 48.86, 0, "#b91c1c", 4);
sign("archive.board", 122, AH + 2, 36.14, Math.PI, {
    width:4, height:1.7, emissive:true, glow:0.8, background:"#d8d2c2",
    lines:[
        { text:"DOSSIER 8847",                                size:0.17, color:"#7f1d1d", weight:700, align:"center" },
        { text:"Signalement 1 : 2 février 2026 - classé",      size:0.1,  color:"#111827", align:"center" },
        { text:"Signalement 2 : 27 février 2026 - classé",     size:0.1,  color:"#111827", align:"center" },
        { text:"Signalement 3 : 11 mars 2026 - reporté",       size:0.1,  color:"#111827", align:"center" },
        { text:"Remise en service : 13 mars 2026",             size:0.1,  color:"#111827", weight:700, align:"center" },
    ],
});
export const ARCHIVE_SPOTS = { key:new Vector3(123, AH + 0.93, 43.6) };

/* ===================== LUMIÈRES (limitées à leur zone) ===================== */
function light(name:string, zone:ZoneName, position:Vector3, intensity:number, range:number):void {
    const point = new PointLight(name, position, scene);
    point.diffuse   = new Color3(1, 0.87, 0.66);
    point.specular  = Color3.Black();
    point.intensity = intensity;
    point.range     = range;
    restrictLightToZones(point, [zone]);
}
light("annex.light.door",    "annex",   new Vector3(15, H + 2.8, -20), 0.9, 12);
light("annex.light.waiting", "annex",   new Vector3(26, H + 3, -26.5), 1.1, 13);
light("annex.light.middle",  "annex",   new Vector3(21, H + 2.8, -8),  0.9, 13);
light("annex.light.lost",    "annex",   new Vector3(23, H + 3, 7),     1.2, 15);
light("archive.light.tunnel","archive", new Vector3(112, AH + 2.8, 33), 0.9, 13);
light("archive.light.room",  "archive", new Vector3(122, AH + 3, 43),   1.2, 13);
