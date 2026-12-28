// src/wagon/build_kit.ts
import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, Vector2, Vector3, VertexData, type StandardMaterial, type TransformNode } from "@babylonjs/core";
import { scene } from "./base.ts";
import { TILE_OF, VM } from "./village_materials.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    BOÎTE À OUTILS DE CONSTRUCTION (gare, village, halte, souvenirs).

    Un Kit collecte des morceaux (murs, arcs, toits, volets...) puis bake() les FUSIONNE en un seul mesh
    par matière : un village entier ne coûte qu'une douzaine d'appels de dessin. Les morceaux ne sont que
    des tableaux de sommets (VertexData), jamais envoyés un par un à la carte graphique : le démarrage
    reste rapide malgré des milliers de pièces. Les collisions
    sont des pavés invisibles séparés, bien plus légers à tester que le décor.

    Repère : on construit chaque façade face à −Z local, puis at() la place et la tourne dans le monde.
    Rotation utile : 0 regarde −Z ; π/2 regarde −X ; −π/2 regarde +X ; π regarde +Z.
*/

/* LOFT : surface tendue entre des anneaux (super-ellipses). C'est ce qui donne des formes rondes et
   continues (corps, sièges, voitures) au lieu d'empilements de cubes. */
export interface Ring { at:[x:number, y:number, z:number]; a:number; b:number; power?:number; fold?:number }
// flat = "xz" : anneaux horizontaux (corps debout) ; "xy" : anneaux verticaux (voiture, le long de Z)
export function loft(rings:Ring[], flat:"xz" | "xy" = "xz", segments = 20, folds = 0):VertexData {
    const cap = (ring:Ring):Ring => ({ ...ring, a:0.0001, b:0.0001 }); // Anneau réduit à un point : ferme l'extrémité
    const all = [cap(rings[0]), ...rings, cap(rings[rings.length - 1])];
    return tubeLike(all.map((ring, i) => Array.from({ length:segments + 1 }, (_, k) => {
        const t = (k % segments) / segments * Math.PI * 2, e = 2 / (ring.power ?? 2);
        // Super-ellipse : exposant 2 = ellipse, plus grand = rectangle aux coins arrondis
        const cos = Math.cos(t), sin = Math.sin(t);
        const ripple = 1 + (ring.fold ?? 0) * Math.cos(t * folds + i * 0.35); // Plis d'un tissu
        const u = Math.sign(cos) * Math.pow(Math.abs(cos), e) * ring.a * ripple;
        const w = Math.sign(sin) * Math.pow(Math.abs(sin), e) * ring.b * ripple;
        return flat === "xz" ? new Vector3(ring.at[0] + u, ring.at[1], ring.at[2] + w) : new Vector3(ring.at[0] + u, ring.at[1] + w, ring.at[2]);
    })));
}
// Peau tendue entre des anneaux fermés de même nombre de points (le dernier point répète le premier)
function tubeLike(paths:Vector3[][]):VertexData {
    const last = paths[0].length - 1;
    const uvs  = paths.flatMap((path, i) => path.map((_, k) => new Vector2(k / last, i / (paths.length - 1))));
    const data = VertexData.CreateRibbon({ pathArray:paths, uvs });
    const n = data.normals!;
    // Couture : le premier et le dernier point d'un anneau sont confondus, ils partagent leur normale
    for (let i = 0; i < paths.length; i++) {
        const a = i * (last + 1) * 3, b = a + last * 3;
        const x = n[a] + n[b], y = n[a + 1] + n[b + 1], z = n[a + 2] + n[b + 2], length = Math.hypot(x, y, z) || 1;
        for (const o of [a, b]) { n[o] = x / length; n[o + 1] = y / length; n[o + 2] = z / length; }
    }
    // Les faces doivent regarder vers l'extérieur : produit scalaire normale · (point − centre de l'anneau)
    const mid = Math.floor(paths.length / 2), ring = paths[mid], centre = ring.slice(0, last).reduce((sum, p) => sum.add(p), Vector3.Zero()).scale(1 / last);
    let facing = 0;
    ring.forEach((p, k) => { const o = (mid * (last + 1) + k) * 3; facing += n[o] * (p.x - centre.x) + n[o + 1] * (p.y - centre.y) + n[o + 2] * (p.z - centre.z); });
    if( facing < 0 ) {
        for (let k = 0; k < n.length; k++) n[k] = -n[k];
        const t = data.indices!;
        for (let k = 0; k < t.length; k += 3) { const swap = t[k]; t[k] = t[k + 1]; t[k + 1] = swap; }
    }
    return data;
}
// Profil fermé promené le long d'une ligne ; l'orientation suit la tangente, `up` donne la verticale du profil
function sweep(points:Vector3[], section:(k:number) => [number, number][], up:Vector3 | null):VertexData {
    let side = Vector3.Zero();
    const rings = points.map((p, i) => {
        const tangent = points[Math.min(i + 1, points.length - 1)].subtract(points[Math.max(i - 1, 0)]).normalize();
        const guide = up ?? (side.length() > 0.5 ? Vector3.Cross(tangent, side) : Math.abs(tangent.y) > 0.9 ? Vector3.Right() : Vector3.Up());
        side = Vector3.Cross(guide, tangent).normalize();            // Repère transporté de point en point : pas de torsion
        const over = Vector3.Cross(tangent, side);
        const ring = section(i / (points.length - 1)).map(([a, b]) => p.add(side.scale(a)).addInPlace(over.scale(b)));
        return [...ring, ring[0].clone()];
    });
    const close = (ring:Vector3[], p:Vector3) => ring.map(() => p.clone());
    return tubeLike([close(rings[0], points[0]), ...rings, close(rings[rings.length - 1], points[points.length - 1])]);
}

export interface Opening { side:"west" | "east" | "south" | "north"; at:number; width:number; bottom?:number; top:number }

// Pavé : six faces, chacune avec sa normale n, sa droite u et son haut v (vus de l'extérieur), UV en mètres
const FACES:[n:number[], u:number[], v:number[]][] = [
    [[0, 0, -1], [1, 0, 0], [0, 1, 0]], [[0, 0, 1], [-1, 0, 0], [0, 1, 0]],
    [[1, 0, 0], [0, 0, 1], [0, 1, 0]],  [[-1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, 1]],  [[0, -1, 0], [1, 0, 0], [0, 0, -1]],
];
export function boxData(w:number, h:number, d:number, tile:number):VertexData {
    const half = [w / 2, h / 2, d / 2], positions:number[] = [], normals:number[] = [], uvs:number[] = [], indices:number[] = [];
    for (const [n, u, v] of FACES) {
        const first = positions.length / 3;
        const across = Math.abs(u[0] * w + u[1] * h + u[2] * d) / tile, up = Math.abs(v[0] * w + v[1] * h + v[2] * d) / tile;
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            for (let k = 0; k < 3; k++) positions.push((n[k] + u[k] * a + v[k] * b) * half[k]);
            normals.push(...n);
            uvs.push((a + 1) / 2 * across, (b + 1) / 2 * up);
        }
        indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    return Object.assign(new VertexData(), { positions, normals, uvs, indices });
}
// Matrice « rotation puis translation »
function place(x:number, y:number, z:number, rx = 0, ry = 0, rz = 0):Matrix {
    return Matrix.RotationYawPitchRoll(ry, rx, rz).multiply(Matrix.Translation(x, y, z));
}

export class Kit {
    private readonly buckets = new Map<StandardMaterial, { data:VertexData, matrix:Matrix }[]>();
    private node = Matrix.Identity(); // Repère courant
    private count = 0;
    private readonly name:string;
    private readonly zone:ZoneName;
    private readonly parent:TransformNode | null;

    constructor(name:string, zone:ZoneName, parent:TransformNode | null = null) {
        this.name = name; this.zone = zone; this.parent = parent;
    }
    // Repère local : tout ce qui est ajouté pendant draw() est placé et tourné avec lui (imbriquable)
    at(x:number, y:number, z:number, yaw:number, draw:() => void, pitch = 0, roll = 0):void {
        const previous = this.node;
        this.node = place(x, y, z, pitch, yaw, roll).multiply(previous); // Repère local puis repère parent
        draw();
        this.node = previous;
    }
    // Même chose avec une matrice quelconque (main orientée par trois axes)
    within(matrix:Matrix, draw:() => void):void {
        const previous = this.node;
        this.node = matrix.multiply(previous);
        draw();
        this.node = previous;
    }
    // Même chose à une autre échelle (enfant, jouet)
    scaled(k:number, draw:() => void):void {
        const previous = this.node;
        this.node = Matrix.Scaling(k, k, k).multiply(previous);
        draw();
        this.node = previous;
    }
    add(data:VertexData, material:StandardMaterial, local?:Matrix):void {
        const list = this.buckets.get(material) ?? [];
        list.push({ data, matrix:local ? local.multiply(this.node) : this.node });
        this.buckets.set(material, list);
    }

    // Pavé centré en (x, y, z), UV calculées en mètres
    box(material:StandardMaterial, w:number, h:number, d:number, x:number, y:number, z:number, rx = 0, ry = 0, rz = 0):void {
        this.add(boxData(w, h, d, TILE_OF.get(material) ?? 1), material, place(x, y, z, rx, ry, rz));
    }
    cylinder(material:StandardMaterial, top:number, bottom:number, height:number, x:number, y:number, z:number, tessellation = 12, rx = 0, rz = 0, ry = 0):void {
        this.add(VertexData.CreateCylinder({ diameterTop:top, diameterBottom:bottom, height, tessellation }), material, place(x, y, z, rx, ry, rz));
    }
    // Tube le long de points ; radius constant ou calculé (branches, bras, rails tordus)
    tube(material:StandardMaterial, points:[number, number, number][], radius:number | ((k:number) => number), tessellation = 8):void {
        const circle = (r:number) => Array.from({ length:tessellation }, (_, k):[number, number] => {
            const a = k / tessellation * Math.PI * 2;
            return [Math.cos(a) * r, Math.sin(a) * r];
        });
        this.add(sweep(points.map(p => new Vector3(...p)), k => circle(typeof radius === "number" ? radius : radius(k)), null), material);
    }
    loft(material:StandardMaterial, rings:Ring[], flat:"xz" | "xy" = "xz", segments = 20, folds = 0):void {
        this.add(loft(rings, flat, segments, folds), material);
    }
    // Surface tendue le long de Z à partir d'un profil (x, y) : toit bombé, plafond arrondi
    sheet(material:StandardMaterial, profile:[number, number][], z0:number, z1:number):void {
        const tile = TILE_OF.get(material) ?? 1;
        let run = 0;
        const uvs = profile.flatMap(([x, y], i) => {
            if( i ) run += Math.hypot(x - profile[i - 1][0], y - profile[i - 1][1]); // Longueur parcourue sur le profil
            return [new Vector2(z0 / tile, run / tile), new Vector2(z1 / tile, run / tile)];
        });
        this.add(VertexData.CreateRibbon({ pathArray:profile.map(([x, y]) => [new Vector3(x, y, z0), new Vector3(x, y, z1)]), uvs, sideOrientation:Mesh.DOUBLESIDE }), material);
    }
    // Carte de feuillage : un simple plan, dressé contre un mur (yaw) ou couché
    card(material:StandardMaterial, w:number, h:number, x:number, y:number, z:number, yaw = 0, rx = 0, rz = 0):void {
        this.add(VertexData.CreatePlane({ width:w, height:h, sideOrientation:Mesh.DOUBLESIDE }), material, place(x, y, z, rx, yaw, rz));
    }

    /* ARC : piédroits puis arc surbaissé. rise = hauteur de l'arc (w / 2 : plein cintre) */
    private archLine(w:number, h:number, rise:number, steps = 12):[number, number][] {
        // Cercle qui passe par les deux naissances et la clé : R = (c² + f²) / 2f
        const c = w / 2, r = (c * c + rise * rise) / (2 * rise), cy = h - r;
        return Array.from({ length:steps + 1 }, (_, i) => {
            const x = -c + w * i / steps;
            return [x, cy + Math.sqrt(Math.max(0, r * r - x * x))];
        });
    }
    // Encadrement de pierre : un profil rectangulaire EXTRUDÉ le long de la ligne d'arc
    archFrame(material:StandardMaterial, w:number, h:number, x:number, y:number, z:number, rise = w * 0.18, thick = 0.2, depth = 0.16):void {
        const line = this.archLine(w + thick, h + thick / 2, rise);
        const path = [[-(w + thick) / 2, 0], ...line, [(w + thick) / 2, 0]].map(([px, py]) => new Vector3(px, py, 0));
        const t = thick / 2, e = depth / 2;
        // « up » = axe Z : la section garde sa profondeur face au mur tout le long de l'arc
        const data = sweep(path, () => [[-t, -e], [-t, e], [t, e], [t, -e]].map(([a, b]) => [b, a]), new Vector3(0, 0, 1));
        // UV en mètres (tour de la section x longueur de l'arc) : la pierre n'est pas étirée
        const tile = TILE_OF.get(material) ?? 1, around = (thick + depth) * 2 / tile, along = path.reduce((sum, p, i) => sum + (i ? Vector3.Distance(p, path[i - 1]) : 0), 0) / tile;
        data.uvs = Array.from(data.uvs!, (value, i) => value * (i % 2 ? along : around));
        this.add(data, material, place(x, y, z));
    }
    // Panneau plein de même forme (vantail, vitrage, mur bouché)
    archPanel(material:StandardMaterial, w:number, h:number, x:number, y:number, z:number, rise = w * 0.18):void {
        const line = this.archLine(w, h, rise), tile = TILE_OF.get(material) ?? 1;
        const top = line.map(([px, py]) => new Vector3(px, py, 0)), low = line.map(([px]) => new Vector3(px, 0, 0));
        const uvs = [...top, ...low].map(p => new Vector2(p.x / tile, p.y / tile));
        this.add(VertexData.CreateRibbon({ pathArray:[top, low], uvs, sideOrientation:Mesh.DOUBLESIDE }), material, place(x, y, z));
    }

    /* FENÊTRE sur une façade tournée vers −Z (z = nu du mur) : vitre en retrait, croisée, pierre, volets */
    window(x:number, y:number, z:number, w:number, h:number, options:{ lit?:boolean, shutters?:StandardMaterial, open?:[number, number], arched?:boolean, boarded?:boolean } = {}):void {
        const rise = options.arched ? w * 0.16 : 0.02;
        this.archPanel(options.lit ? VM.lit : VM.dark, w, h, x, y, z - 0.012, rise);
        this.archFrame(VM.ashlar, w, h, x, y, z - 0.05, rise, 0.17, 0.14);
        this.box(VM.ashlar, w + 0.5, 0.1, 0.26, x, y - 0.05, z - 0.1);                 // Appui
        for (const [bw, bh, bx, by] of [[0.05, h - 0.05, 0, h / 2], [w, 0.05, 0, h * 0.38], [w, 0.05, 0, h * 0.7]])
            this.box(VM.beam, bw, bh, 0.05, x + bx, y + by, z - 0.03);                  // Croisée
        if( options.boarded ) [0.25, 0.52, 0.78].forEach((k, i) => this.box(VM.planks, w + 0.35, 0.2, 0.04, x, y + h * k, z - 0.15, 0, 0, (i - 1) * 0.09));
        if( options.shutters ) {
            const [left, right] = options.open ?? [1.45, 1.45]; // 0 : fermé ; ≈ π/2 : grand ouvert contre le mur
            for (const [side, angle] of [[-1, left], [1, right]]) {
                if( angle < -5 ) continue;                      // Volet arraché
                // Charnière au bord de la baie ; le volet pivote de 0 (fermé) à 180° (plaqué au mur)
                this.at(x + side * w / 2, y + h * 0.48, z - 0.16, side * angle * 2, () =>
                    this.box(options.shutters!, w / 2, h * 0.98, 0.045, -side * w / 4, 0, 0, 0, 0, angle > 1.7 ? side * 0.08 : 0));
            }
        }
    }
    /* PORTE d'arc : vantaux de bois, imposte vitrée, encadrement de pierre et seuil */
    door(x:number, y:number, z:number, w:number, h:number, material = VM.oak, lit = false):void {
        this.archPanel(lit ? VM.lit : VM.dark, w, h, x, y, z - 0.012, w * 0.2);
        for (const s of [-1, 1]) {
            this.box(material, w / 2 - 0.03, h * 0.74, 0.07, x + s * w / 4, y + h * 0.37, z - 0.05);
            this.box(VM.beam, w / 2 - 0.22, h * 0.26, 0.03, x + s * w / 4, y + h * 0.54, z - 0.095);
            this.box(VM.beam, w / 2 - 0.22, h * 0.2, 0.03, x + s * w / 4, y + h * 0.18, z - 0.095);
        }
        this.box(VM.beam, w, 0.08, 0.09, x, y + h * 0.75, z - 0.05);
        this.archFrame(VM.ashlar, w, h, x, y, z - 0.06, w * 0.2, 0.26, 0.2);
        this.box(VM.ashlar, w + 0.6, 0.14, 0.4, x, y + 0.03, z - 0.18);
    }
    /* TOIT à deux pans (faîtage le long de X), centré sur (0, 0) du repère courant */
    roof(w:number, d:number, h:number, rise:number, gable:StandardMaterial | null, cover = VM.tiles, over = 0.45, sides:number[] = [-1, 1]):void {
        const half = d / 2 + over, angle = Math.atan2(rise, d / 2), length = half / Math.cos(angle);
        for (const s of sides) this.box(cover, w + over * 2, 0.14, length, 0, h + rise - Math.tan(angle) * half / 2 + 0.07, s * half / 2, s * angle);
        if( sides.length === 2 ) this.box(cover, w + over * 2, 0.16, 0.3, 0, h + rise + 0.1, 0);   // Faîtière
        for (let x = -w / 2; x <= w / 2 + 0.01; x += w / 6) // Chevrons (apparents quand un pan s'est effondré)
            for (const s of [-1, 1]) this.box(VM.beam, 0.1, 0.12, length - 0.1, x, h + rise - Math.tan(angle) * half / 2 - 0.06, s * half / 2, s * angle);
        if( !gable ) return;
        const tile = TILE_OF.get(gable) ?? 1;
        for (const s of [-1, 1]) { // Pignons triangulaires
            const uvs = [-d / 2, d / 2, 0, 0].map((z, i) => new Vector2(z / tile, (i < 2 ? 0 : rise) / tile));
            this.add(VertexData.CreateRibbon({ pathArray:[
                [new Vector3(s * w / 2, h, -d / 2), new Vector3(s * w / 2, h, d / 2)],
                [new Vector3(s * w / 2, h + rise, -0.001), new Vector3(s * w / 2, h + rise, 0.001)],
            ], uvs, sideOrientation:Mesh.DOUBLESIDE }), gable);
        }
    }
    /* PIÈCE où l'on entre : quatre murs percés d'ouvertures (coordonnées du monde), avec leurs collisions */
    room(material:StandardMaterial, x0:number, x1:number, z0:number, z1:number, y:number, h:number, openings:Opening[], t = 0.3):void {
        for (const side of ["west", "east", "south", "north"] as const) {
            const alongX = side === "south" || side === "north";
            const fixed  = { west:x0, east:x1, south:z0, north:z1 }[side], from = alongX ? x0 : z0, to = alongX ? x1 : z1;
            const piece = (a:number, b:number, low:number, high:number) => {
                if( b - a < 0.02 || high - low < 0.02 ) return;
                const w = alongX ? b - a : t, d = alongX ? t : b - a, x = alongX ? (a + b) / 2 : fixed, z = alongX ? fixed : (a + b) / 2;
                this.box(material, w, high - low, d, x, y + (low + high) / 2, z);
                this.solid(w, high - low, d, x, y + (low + high) / 2, z);
            };
            let start = from - (alongX ? t / 2 : -t / 2);
            for (const gap of openings.filter(o => o.side === side).sort((a, b) => a.at - b.at)) {
                piece(start, gap.at - gap.width / 2, 0, h);
                piece(gap.at - gap.width / 2, gap.at + gap.width / 2, 0, gap.bottom ?? 0);
                piece(gap.at - gap.width / 2, gap.at + gap.width / 2, gap.top, h);
                start = gap.at + gap.width / 2;
            }
            piece(start, to + (alongX ? t / 2 : -t / 2), 0, h);
        }
    }
    // Pavé de collision invisible (coordonnées du repère courant)
    solid(w:number, h:number, d:number, x:number, y:number, z:number, yaw = 0, pitch = 0, roll = 0):Mesh {
        const mesh = MeshBuilder.CreateBox(`${this.name}.solid.${this.count++}`, { width:w, height:h, depth:d }, scene);
        // Le repère courant (matrice) est décomposé en position + rotation du pavé
        mesh.rotationQuaternion = Quaternion.Identity();
        place(x, y, z, pitch, yaw, roll).multiply(this.node).decompose(undefined, mesh.rotationQuaternion, mesh.position);
        mesh.computeWorldMatrix(true);
        mesh.isVisible = mesh.isPickable = false;
        mesh.checkCollisions = true;
        mesh.freezeWorldMatrix();
        return mesh;
    }

    // Fusionne tout, matière par matière : un seul mesh par matière
    bake(freeze = true):Mesh[] {
        const result:Mesh[] = [];
        for (const [material, parts] of this.buckets) {
            const mesh = new Mesh(`${this.name}.${material.name}`, scene);
            this.merge(parts).applyToMesh(mesh);
            mesh.material   = material;
            mesh.isPickable = false;
            mesh.parent     = this.parent;
            addToZones(mesh, [this.zone]);
            if( freeze ) mesh.freezeWorldMatrix();
            result.push(mesh);
        }
        this.buckets.clear();
        return result;
    }
    // Fusionne TOUT en un seul mesh (modèle à instancier) : la couleur de chaque matière passe dans les sommets.
    // Le mesh n'appartient encore à aucune zone d'éclairage : c'est à l'appelant de le ranger (addToZones).
    fuse(name:string, material:StandardMaterial):Mesh {
        const parts = [...this.buckets].flatMap(([ink, list]) => list.map(part => ({ ...part, ink:ink === material ? Color3.White() : ink.diffuseColor })));
        const data = this.merge(parts), mesh = new Mesh(name, scene);
        data.colors = new Float32Array(parts.flatMap(({ data:{ positions }, ink }) => Array.from({ length:positions!.length / 3 }, () => [ink.r, ink.g, ink.b, 1]).flat()));
        data.applyToMesh(mesh);
        mesh.material = material;
        this.buckets.clear();
        return mesh;
    }
    private merge(parts:{ data:VertexData, matrix:Matrix }[]):VertexData {
        const vertices = parts.reduce((n, { data }) => n + data.positions!.length, 0), faces = parts.reduce((n, { data }) => n + data.indices!.length, 0);
        const positions = new Float32Array(vertices), normals = new Float32Array(vertices), uvs = new Float32Array(vertices / 3 * 2), indices = new Uint32Array(faces);
        let v = 0, f = 0; // Sommets et indices déjà écrits
        for (const { data, matrix } of parts) {
            const p = data.positions!, n = data.normals!, m = matrix.m;
            for (let k = 0; k < p.length; k += 3) {
                // Point : rotation + translation ; normale : rotation seule (aucune mise à l'échelle ici)
                for (let axis = 0; axis < 3; axis++) {
                    positions[v * 3 + k + axis] = p[k] * m[axis] + p[k + 1] * m[4 + axis] + p[k + 2] * m[8 + axis] + m[12 + axis];
                    normals[v * 3 + k + axis]   = n[k] * m[axis] + n[k + 1] * m[4 + axis] + n[k + 2] * m[8 + axis];
                }
            }
            uvs.set(data.uvs!, v * 2);
            for (let k = 0; k < data.indices!.length; k++) indices[f + k] = data.indices![k] + v;
            v += p.length / 3;
            f += data.indices!.length;
        }
        return Object.assign(new VertexData(), { positions, normals, uvs, indices });
    }
}
