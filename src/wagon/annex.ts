// src/wagon/annex.ts
import { Color3, Curve3, Mesh, MeshBuilder, PointLight, Vector2, Vector3, type StandardMaterial } from "@babylonjs/core";
import { boxData, Kit } from "./build_kit.ts";
import { scene } from "./base.ts";
import { STATION, TERMINUS } from "./config.ts";
import { carton as cartonModel, duffel, sheetOfPaper, suitcase } from "./luggage.ts";
import { cracks, createMaterial, makeTexture, seededRandom, speckle, stains, type Ctx } from "./materials.ts";
import { TILE_OF, VM } from "./village_materials.ts";
import { createSign, type SignOptions } from "./signage.ts";
import { sprayTag } from "./spray.ts";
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

// Matière peinte sur un canvas : tile = largeur en mètres d'un motif (les UV sont en mètres)
function painted(name:string, tile:number, seed:number, specular:number, draw:(ctx:Ctx, size:number, rand:() => number) => void):StandardMaterial {
    const material = createMaterial(`annex.${name}`, { texture:makeTexture(`annex.tex.${name}`, 512, seed, draw), specular, twoSided:true });
    TILE_OF.set(material, tile);
    return material;
}
// Peinture écaillée : la teinte, ses coulures, et des plaques tombées qui montrent le plâtre
function flaking(base:string, under:string, flakes:number) {
    return (ctx:Ctx, size:number, rand:() => number):void => {
        ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 9000, 2, "#d9dccb", "#22261f", 0.12);
        stains(ctx, size, rand, 7, "rgba(38,34,24,0.55)");
        for (let i = 0; i < flakes; i++) {
            const x = size * (0.12 + rand() * 0.76), y = size * (0.12 + rand() * 0.76), r = 6 + rand() * 30, points = 13;
            const edge = Array.from({ length:points }, (_, k) => { const a = k / points * Math.PI * 2, d = r * (0.55 + rand() * 0.6); return [x + Math.cos(a) * d, y + Math.sin(a) * d]; });
            for (const [color, shift] of [["rgba(0,0,0,0.45)", -2], ["rgba(255,255,240,0.25)", 2], [under, 0]] as const) { // Ombre, arête, plâtre
                ctx.fillStyle = color; ctx.beginPath();
                edge.forEach(([px, py]) => ctx.lineTo(px, py + shift));
                ctx.fill();
            }
        }
        cracks(ctx, size, rand, 5);
    };
}
const wallPaint = painted("wall",     3,   31, 0.04, flaking("#7b8071", "#a59c86", 16));
const wallLow   = painted("wainscot", 2.2, 32, 0.16, flaking("#3a4f47", "#7b8071", 20));
const ceiling   = painted("ceiling",  3,   33, 0.02, flaking("#55585a", "#3b3a37", 14));
const metal     = painted("metal",    1.4, 34, 0.25, (ctx, size, rand) => { // Tôle laquée grise, piquée de rouille
    ctx.fillStyle = "#59615f"; ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, rand, 4000, 1.6, "#8d9694", "#23211f", 0.2);
    stains(ctx, size, rand, 5, "rgba(92,50,24,0.4)");
    for (let i = 0; i < 40; i++) { ctx.fillStyle = "rgba(200,205,200,0.18)"; ctx.fillRect(rand() * size, rand() * size, 10 + rand() * 60, 1); }
});
const floor     = painted("floor",    2.4, 35, 0.14, (ctx, size, rand) => { // Carreaux de ciment en damier, usés
    const n = 8, s = size / n;
    for (let row = 0; row < n; row++) for (let col = 0; col < n; col++) {
        const k = 0.82 + rand() * 0.3, [r, g, b] = (row + col) % 2 ? [96, 92, 82] : [54, 40, 36];
        ctx.fillStyle = `rgb(${r * k}, ${g * k}, ${b * k})`; ctx.fillRect(col * s, row * s, s, s);
        ctx.fillStyle = "rgba(12,11,10,0.8)"; ctx.fillRect(col * s, row * s, s, 2); ctx.fillRect(col * s, row * s, 2, s);
    }
    speckle(ctx, size, rand, 9000, 2, "#b9b19e", "#0f0d0c", 0.28);
    stains(ctx, size, rand, 7, "rgba(10,10,9,0.6)");
    cracks(ctx, size, rand, 9);
});
const wood = VM.oak;
const lamp      = createMaterial("annex.lamp",    { color:Color3.Black(), emissive:new Color3(1, 0.86, 0.6) });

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
    const mesh = put(new Mesh(name, scene), zone, material);
    boxData(w, h, d, TILE_OF.get(material) ?? 1).applyToMesh(mesh); // UV en mètres : la matière ne s'étire pas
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
// Mots peints à la bombe sur un mur (spray.ts)
function scrawl(name:string, text:string, x:number, y:number, z:number, yaw:number, color = "#b91c1c", width = 2.6, height = 1.1):void {
    sprayTag(name, x > STATION.ARRIVAL.X_MAX ? "archive" : "annex", text, width, height, color, new Vector3(x, y, z), yaw);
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
    // Ruban aux UV en mètres : u = longueur parcourue le long du tunnel, v = largeur ou hauteur de la bande
    const along = curve.reduce<number[]>((list, p, i) => [...list, i ? list[i - 1] + Vector3.Distance(p, curve[i - 1]) : 0], []);
    const ribbon = (id:string, material:StandardMaterial, paths:Vector3[][], v:number[]) => {
        const tile = TILE_OF.get(material) ?? 1;
        const uvs = paths.flatMap((path, k) => path.map((_, i) => new Vector2(along[i] / tile, v[k] / tile)));
        put(MeshBuilder.CreateRibbon(`${name}.${id}`, { pathArray:paths, uvs }, scene), zone, material);
    };
    sides.forEach((path, s) => {
        ribbon(`low.${s}`,  wallLow,   [path, up(path, 1.1)], [0, 1.1]);
        ribbon(`wall.${s}`, wallPaint, [up(path, 1.1), up(path, 3)], [1.1, 3]);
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
    ribbon("roof", ceiling, [up(sides[0], 3), up(curve, 3.45), up(sides[1], 3)], [0, width / 2, width]);
    // Réglettes lumineuses au plafond (émissives : aucune lumière de plus)
    for (let i = 4; i < curve.length - 2; i += 7) {
        const p = curve[i], q = curve[i + 1];
        box(`${name}.tube.${i}`, zone, lamp, 0.09, 0.05, 0.9, p.x, y + 3.36, p.z, false, Math.atan2(q.x - p.x, q.z - p.z));
    }
}

/* FENÊTRES : de vraies ouvertures, qui donnent sur la montagne. Bâti, croisée, tablette, vitres sales
   (l'une est tombée), et une plaque de lune sur le sol de la pièce. */
const grimy = createMaterial("annex.pane", { color:new Color3(0.32, 0.38, 0.42), alpha:0.2, specular:0.7, roughness:100, twoSided:true });
TILE_OF.set(grimy, 1);
let panes = new Kit("annex.windows", "annex"), sashes = 0;
function sash(_zone:ZoneName, w:number, h:number):void {
    for (const s of [-1, 1]) panes.box(VM.beam, 0.09, h, 0.26, s * (w / 2 - 0.045), h / 2, 0);
    panes.box(VM.beam, w, 0.09, 0.26, 0, h - 0.045, 0); panes.box(VM.oak, w + 0.24, 0.05, 0.42, 0, 0.0, -0.08);
    const lost = sashes++ % 4; // Le carreau manquant change d'une fenêtre à l'autre
    panes.box(VM.beam, 0.06, h - 0.09, 0.05, 0, h / 2, 0); panes.box(VM.beam, w - 0.1, 0.05, 0.05, 0, h * 0.56, 0);
    [[-1, 0.29], [1, 0.29], [-1, 0.76], [1, 0.76]].forEach(([s, k], i) => { if( i !== lost ) panes.box(grimy, w / 2 - 0.09, h * (k < 0.5 ? 0.5 : 0.34), 0.008, s * (w / 4 - 0.01), h * k, 0); });
    for (const s of [-1, 1]) panes.loft(VM.cloth, [0, 0.35, 0.7, 1].map((k, i) => ({ at:[s * (w / 2 + 0.02 - (i === 2 ? 0.05 : 0)), h * k + 0.02, -0.17] as [number, number, number], a:0.16 - (i === 1 ? 0.05 : 0), b:0.03, fold:0.3 })), "xz", 40, 7); // Rideaux raides de poussière
    panes.tube(VM.iron, [[-w / 2 - 0.2, h + 0.08, -0.17], [w / 2 + 0.2, h + 0.08, -0.17]], 0.012, 6);
}

/* SALLE rectangulaire avec ses portes (côté, position du centre le long du mur, largeur) */
type Side = "west" | "east" | "south" | "north";
function room(name:string, zone:ZoneName, y:number, x0:number, x1:number, z0:number, z1:number,
              doors:{ side:Side, at:number, width:number }[], windows:{ side:Side, at:number, width:number, bottom:number, top:number }[] = []):void {
    const wall = (side:Side, from:number, to:number) => {
        const holes = windows.filter(o => o.side === side).sort((a, b) => a.at - b.at);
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
            const part = (material:StandardMaterial, t:number, from:number, to:number, h0:number, h1:number) => box(`${name}.${side}.${i}.${h0}.${from}`, zone, material,
                alongX ? to - from : t, h1 - h0, alongX ? t : to - from, alongX ? (from + to) / 2 : fixed, y + (h0 + h1) / 2, alongX ? fixed : (from + to) / 2, true);
            part(wallLow, 0.22, a, b, 0, 1.1);
            // Haut du mur : découpé autour de chaque fenêtre (allège, linteau), plein ailleurs
            let edge = a;
            for (const hole of holes.filter(o => o.at > a && o.at < b)) {
                const l = hole.at - hole.width / 2, r = hole.at + hole.width / 2;
                part(wallPaint, 0.2, edge, l, 1.1, ROOM_H); part(wallPaint, 0.2, l, r, 1.1, hole.bottom); part(wallPaint, 0.2, l, r, hole.top, ROOM_H);
                edge = r;
            }
            part(wallPaint, 0.2, edge, b, 1.1, ROOM_H);
        });
        // Menuiserie des fenêtres : façade vers l'intérieur de la salle
        for (const hole of holes) panes.at(alongX ? hole.at : fixed, y + hole.bottom, alongX ? fixed : hole.at, { south:Math.PI, north:0, west:-Math.PI / 2, east:Math.PI / 2 }[side], () => sash(zone, hole.width, hole.top - hole.bottom));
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
box("annex.floor", "annex", floor, 20, H, 58, 20.9, H / 2, -5, true);
tunnel("annex.t1", "annex", H, 3, [[10.9, -18.5], [13.5, -18.5], [17, -20.5], [18.2, -25], [20, -27], [22, -27]]);
room("annex.waiting", "annex", H, 22, 30, -32, -21, [{ side:"west", at:-27, width:3 }, { side:"north", at:26, width:3 }],
    [{ side:"east", at:-30.6, width:1.5, bottom:1.15, top:2.5 }, { side:"east", at:-23.2, width:1.5, bottom:1.15, top:2.5 }, { side:"south", at:26.2, width:1.4, bottom:1.15, top:2.5 }]);
tunnel("annex.t2", "annex", H, 3, [[26, -21], [26, -18.5], [23.5, -15], [19.5, -11], [20.5, -6], [24.5, -3], [25, 0]]);
room("annex.lost", "annex", H, 20, 30, 0, 11, [{ side:"south", at:25, width:3 }, { side:"west", at:6, width:3 }],
    [{ side:"north", at:21.7, width:1.6, bottom:1.15, top:2.45 }, { side:"north", at:28.3, width:1.5, bottom:1.15, top:2.45 }]);
panes.bake();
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
        { text:`23:47  8847  ${TERMINUS.padEnd(24)} RETARD`, size:0.1, align:"center" },
        { text:"23:52  8849  Clairmont                SUPPRIMÉ", size:0.1, align:"center", color:"#94a3b8" },
        { text:"00:05  8845  Pont-de-Vère            SUPPRIMÉ", size:0.1, align:"center", color:"#94a3b8" },
        { text:`${TERMINUS} par le viaduc de Morvan`, size:0.085, align:"center", color:"#cbd5e1" },
    ],
});
sign("annex.poster", 24, H + 2, -31.86, Math.PI, {
    width:1.7, height:2.1, emissive:true, glow:0.6, background:"#e8d9b0",
    lines:[
        { text:"VISITEZ",                 size:0.1,  color:"#7f1d1d", weight:700, align:"center" },
        { text:TERMINUS.toUpperCase(),    size:0.1,  color:"#1e3a5f", weight:700, align:"center" },
        { text:"SON VIADUC",              size:0.11, color:"#1e3a5f", weight:700, align:"center" },
        { text:"par le viaduc de Morvan", size:0.07, color:"#111827", align:"center" },
        { text:"Trains tous les soirs",   size:0.07, color:"#111827", align:"center" },
    ],
});
scrawl("annex.tag.a", "Elle attend son fils.", 28, H + 2, -31.86, Math.PI, "#1e293b");

/* Tunnels : mots laissés sur les murs, posés face au passage */
scrawl("annex.tag.b", "8847", 20.7, H + 1.8, -13.9, -2.36);
scrawl("annex.tag.c", "PAS CE SOIR", 16.4, H + 1.9, -23, -1.83, "#f6b12d", 2);

/* Objets trouvés : comptoir, étagères chargées de valises et de cartons */
box("annex.counter", "annex", wood, 3.4, 1, 0.8, 27.4, H + 0.5, 6.6, true);
box("annex.counter.top", "annex", metal, 3.6, 0.06, 0.95, 27.4, H + 1.03, 6.6);
sign("annex.lost.sign", 25, H + 2.75, 10.86, 0, {
    width:4, height:0.6, emissive:true, glow:0.9, background:"#0F172A", border:"#D97706",
    lines:[{ text:"BUREAU DES OBJETS TROUVÉS", size:0.45, weight:700, align:"center" }],
});
const rand = seededRandom(4217);
// Modèles cachés (luggage.ts) : trois valises, deux sacs, un carton ; on n'affiche que leurs instances
const cases = [
    ...["#6f3a27", "#2b4a5e", "#5a5a34"].map((hex, i) => suitcase(`annex.case.${i}`, hex)),
    ...["#3d4436", "#4c3a33"].map((hex, i) => duffel(`annex.duffel.${i}`, hex)), cartonModel("annex.carton"),
];
for (const model of cases) { model.isVisible = false; addToZones(model, ["annex"]); }
let item = 0;
function stack(x:number, y:number, z:number, yaw:number):void {
    const source = cases[Math.floor(rand() * cases.length)];
    const copy = source.createInstance(`annex.item.${item++}`);
    const scale = 0.78 + rand() * 0.3;
    copy.scaling.setAll(scale);
    copy.position.set(x, y + 0.025, z);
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
    receipt: new Vector3(26.6, H + 1.08, 6.55),   // Sur le comptoir des objets trouvés
};

/* ===================== 2. AU TERMINUS : GALERIE ET ARCHIVES ===================== */
const { X_MAX, FLOOR_Y } = STATION.ARRIVAL;
const AH = FLOOR_Y + H; // Sol du quai d'arrivée
box("archive.floor", "archive", floor, 22, H, 28, X_MAX + 11.4, FLOOR_Y + H / 2, 37, true);
tunnel("archive.t", "archive", AH, 3, [[X_MAX + 0.4, 29.5], [110, 29.5], [114, 33], [113, 38], [115.5, 42], [118, 42]]);
// Les archives sont sous terre : le jour (la lune, ici) y descend par des soupiraux, en haut des murs
const WELLS:[side:"south" | "north" | "west", at:number][] = [["south", 119.4], ["south", 125.2], ["north", 125.2], ["west", 46.6]];
panes = new Kit("archive.windows", "archive");
room("archive.room", "archive", AH, 118, 127, 36, 49, [{ side:"west", at:42, width:3 }], WELLS.map(([side, at]) => ({ side, at, width:1.3, bottom:2.45, top:3.15 })));
const moonWell = createMaterial("archive.moonwell", { color:Color3.Black(), texture:makeTexture("archive.tex.moonwell", 128, 9, (ctx, size) => { // Maçonnerie du puits, claire en haut
    const g = ctx.createLinearGradient(0, 0, 0, size); g.addColorStop(0, "#9fb4e0"); g.addColorStop(0.4, "#4c5f8c"); g.addColorStop(1, "#141b2e");
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size); ctx.fillStyle = "rgba(8,12,24,0.55)";
    for (let row = 0; row < 7; row++) { ctx.fillRect(0, row * size / 7, size, 3); for (let i = 0; i < 4; i++) ctx.fillRect((i + (row % 2) / 2) * size / 4, row * size / 7, 3, size / 7); }
}), twoSided:true });
moonWell.emissiveTexture = moonWell.diffuseTexture; moonWell.disableLighting = true; TILE_OF.set(moonWell, 1.4);
for (const [side, at] of WELLS) panes.at(side === "west" ? 118 : at, AH + 2.45, side === "south" ? 36 : side === "north" ? 49 : at, { south:Math.PI, north:0, west:-Math.PI / 2 }[side], () => {
    panes.box(moonWell, 1.5, 1.4, 0.05, 0, 0.55, 0.6);                                                             // Fond du puits
    for (const s of [-1, 1]) panes.box(VM.ashlar, 0.06, 1.4, 0.5, s * 0.7, 0.55, 0.36);
    panes.box(VM.ashlar, 1.5, 0.06, 0.5, 0, -0.03, 0.36); panes.box(VM.earth, 1.4, 0.1, 0.4, 0, 0.03, 0.38, 0.1);   // Terre et feuilles tombées
    for (let x = -0.52; x < 0.6; x += 0.13) panes.cylinder(VM.iron, 0.022, 0.022, 0.72, x, 0.35, 0.16, 8);         // Barreaux
});
panes.bake();
sign("archive.sign", X_MAX - 0.2, AH + 3.5, 29.5, Math.PI / 2, {
    width:2.8, height:0.55, emissive:true, glow:1.1, background:"#0F172A", border:"#F8FAFC",
    lines:[{ text:"ARCHIVES  >", size:0.46, weight:700, align:"center" }],
});
// Classeurs métalliques à quatre tiroirs contre le mur est, certains fouillés ; bureau, lampe, rayonnages
const archive = new Kit("archive.kit", "archive");
const folders = [VM.cream, VM.ochre, VM.rose];                     // Chemises cartonnées
function cabinet(x:number, z:number, yaw:number, pulled:number[]):void {
    archive.at(x, AH, z, yaw, () => {                               // Façade vers −Z local
        archive.box(metal, 0.62, 1.52, 0.6, 0, 0.76, 0.02);
        for (let k = 0; k < 4; k++) {
            const y = 0.2 + k * 0.365, out = pulled[k] ?? 0;        // out = tiroir tiré, en mètres
            archive.box(metal, 0.57, 0.335, 0.03, 0, y, -0.3 - out);
            archive.box(VM.paint, 0.15, 0.07, 0.012, 0, y + 0.07, -0.32 - out);     // Étiquette
            archive.tube(VM.iron, [[-0.08, y - 0.03, -0.315 - out], [-0.07, y - 0.035, -0.35 - out], [0.07, y - 0.035, -0.35 - out], [0.08, y - 0.03, -0.315 - out]], 0.009, 6);
            if( out < 0.05 ) continue;
            for (const s of [-1, 1]) archive.box(metal, 0.012, 0.26, out, s * 0.27, y - 0.03, -0.28 - out / 2);
            archive.box(metal, 0.54, 0.012, out, 0, y - 0.16, -0.28 - out / 2);
            for (let d = 0; d < out - 0.05; d += 0.035) archive.box(folders[Math.floor(rand() * 3)], 0.48, 0.25 + rand() * 0.05, 0.012, 0, y - 0.02, -0.29 - out + 0.05 + d, (rand() - 0.5) * 0.3);
        }
    });
}
for (let i = 0; i < 12; i++) cabinet(126.55, 37 + i * 0.95, Math.PI / 2 + (i === 4 ? -0.3 : 0), i % 3 === 1 ? [0, i % 2 ? 0.36 : 0, 0.24] : i === 8 ? [0.42, 0, 0, 0.3] : []);
box("archive.cabinet.block", "archive", metal, 0.6, 1.5, 11.6, 126.6, AH + 0.75, 42.2, true).isVisible = false;
// Rayonnage de boîtes d'archives, mur nord : le tag se lit au-dessus
archive.at(121.2, AH, 48.6, 0, () => {
    for (const x of [-1.9, 0, 1.9]) for (const z of [-0.2, 0.2]) archive.box(VM.iron, 0.04, 1.75, 0.04, x, 0.875, z);
    for (const y of [0.12, 0.66, 1.2, 1.74]) archive.box(VM.iron, 3.84, 0.03, 0.44, 0, y, 0);
    for (const y of [0.135, 0.675, 1.215]) for (let x = -1.76; x < 1.8; x += 0.13) {
        if( rand() < 0.2 || Math.abs(x) < 0.06 ) continue;          // Des trous : quelqu'un a déjà cherché
        archive.box(rand() < 0.5 ? VM.ochre : VM.beam, 0.105, 0.33, 0.27, x, y + 0.166, -0.03 - rand() * 0.05, 0, 0, rand() < 0.12 ? 0.16 : 0);
        archive.box(VM.paint, 0.06, 0.09, 0.004, x, y + 0.2, -0.185);
    }
});
box("archive.shelf.block", "archive", metal, 3.9, 1.8, 0.5, 121.2, AH + 0.9, 48.6, true).isVisible = false;
// Bureau de chêne : plateau, caisson à tiroirs, piètement, lampe et dossiers
box("archive.desk", "archive", wood, 1.1, 0.06, 2, 123, AH + 0.87, 44, true);
archive.at(123, AH, 44, Math.PI / 2, () => {                        // Côté lecteur vers −X : le caisson est à droite
    archive.box(wood, 0.5, 0.8, 0.95, 0.68, 0.44, 0.02);
    for (const y of [0.24, 0.48, 0.71]) { archive.box(VM.planks, 0.44, 0.2, 0.02, 0.68, y, -0.462); archive.cylinder(VM.iron, 0.03, 0.03, 0.03, 0.68, y, -0.48, 10, Math.PI / 2); }
    archive.box(wood, 0.05, 0.82, 0.95, -0.94, 0.43, 0.02);
    archive.box(wood, 1.4, 0.45, 0.03, -0.27, 0.6, 0.44);
    archive.cylinder(VM.iron, 0.17, 0.2, 0.025, -0.68, 0.912, 0.22, 20); // Lampe d'architecte
    archive.tube(VM.iron, [[-0.68, 0.92, 0.22], [-0.7, 1.16, 0.3], [-0.6, 1.33, 0.18], [-0.53, 1.31, 0.05]], 0.012, 8);
    archive.cylinder(VM.shutterGreen, 0.06, 0.24, 0.13, -0.52, 1.26, 0.03, 20, -0.3);
    archive.cylinder(lamp, 0.08, 0.08, 0.03, -0.515, 1.205, 0.018, 12, -0.3);
    for (let k = 0; k < 7; k++) archive.box(folders[k % 3], 0.24, 0.018, 0.32, 0.62 + (rand() - 0.5) * 0.04, 0.91 + k * 0.019, 0.12, 0, (rand() - 0.5) * 0.35);
});
// Chaise repoussée, tombée sur le dossier
archive.at(121.7, AH + 0.22, 45.6, 0.7, () => {
    archive.box(wood, 0.42, 0.04, 0.42, 0, 0.45, 0);
    for (const x of [-0.18, 0.18]) for (const z of [-0.18, 0.18]) archive.box(wood, 0.04, z > 0 ? 0.92 : 0.45, 0.04, x, z > 0 ? 0.46 : 0.225, z);
    for (const y of [0.62, 0.74, 0.86]) archive.box(wood, 0.36, 0.06, 0.02, 0, y, 0.18);
}, Math.PI / 2);
archive.bake();
// Dossiers éparpillés au sol
const loose = sheetOfPaper("archive.paper", 12);
loose.isVisible = false;
addToZones(loose, ["archive"]);
for (let i = 0; i < 34; i++) {
    const copy = loose.createInstance(`archive.paper.${i}`);
    copy.position.set(119.4 + rand() * 6.4, AH + 0.004 + i * 0.0006, 37 + rand() * 10.6);
    copy.rotation.y = rand() * 6.3;
    copy.isPickable = false;
}
scrawl("archive.tag", "CLASSÉ SANS SUITE", 122, AH + 2.45, 48.86, 0, "#b91c1c", 4);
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
