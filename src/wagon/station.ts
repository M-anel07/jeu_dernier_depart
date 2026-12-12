// src/wagon/station.ts
import { type AbstractMesh, Mesh, MeshBuilder, StandardMaterial, TransformNode, Vector2, Vector3, Vector4 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { HALT, PALETTE, PLAYER, STATION } from "./config.ts";
import { MATERIALS, TILE } from "./materials.ts";
import { createSign, type SignOptions } from "./signage.ts";
import { TRACK_LENGTH, findTrackT, lateralOf, trackPoint, trackTangent } from "./track.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    Construction de la gare fermée : quai de départ, halle voyageurs (voûte + verrière),
    dépôt technique, massif + tunnel de service, salle des consignes souterraine.

    Principe : la géométrie est faite de « pavés » (boîtes alignées sur les axes) décrits
    par leurs deux coins opposés, plus deux surfaces courbes calculées (voûte de la halle
    et coque du tunnel) construites avec MeshBuilder.CreateRibbon.
*/

const { GROUND, PLATFORM, HALL, DEPOT, TUNNEL, ARRIVAL } = STATION;
const UP = Vector3.Up();

// Liste de tous les meshes statiques de la gare (servira pour les ombres et le raycasting)
export const stationMeshes:Mesh[] = [];

/* ZONES D'ÉCLAIRAGE (voir zones.ts) */
// Zone(s) en cours de construction : on l'indique avec setZone() avant chaque partie de la gare,
// et chaque mesh créé ensuite est rangé dedans avec register().
// Ainsi les néons n'éclairent que le quai, le spot d'atelier que le dépôt, etc.
let currentZones:readonly ZoneName[] = ["exterieur"];
function setZone(...zones:ZoneName[]):void {
    currentZones = zones;
}
function register<T extends AbstractMesh>(mesh:T):T {
    addToZones(mesh, currentZones);
    return mesh;
}

/* ========================================================================== */
/* OUTILS DE CONSTRUCTION                                                      */
/* ========================================================================== */

// Raccourci de lecture
const v3 = (x:number, y:number, z:number) => new Vector3(x, y, z);

/**
 * Pavé texturé défini par ses coins min et max.
 * Les UV de chaque face sont calculées à partir de la taille réelle de la face :
 * une face de 12 m × 4 m reçoit 3 × 1 répétitions d'une texture prévue pour 4 m.
 * La texture garde donc la même échelle partout, quelle que soit la taille du pavé.
 *
 * Option `wrap: true` de CreateBox : les 4 faces latérales ont leur V orienté vers le haut
 * (sinon les faces ±X ont la texture couchée à 90°, ce qui rend les coulures horizontales).
 * Ordre des faces : 0 = +Z, 1 = −Z, 2 = +X, 3 = −X, 4 = dessus, 5 = dessous.
 */
function tiledBox(name:string, min:Vector3, max:Vector3, material:StandardMaterial, tile:number, collide = true, parent?:TransformNode):Mesh {
    const w = max.x - min.x, h = max.y - min.y, d = max.z - min.z;
    const uv = (a:number, b:number) => new Vector4(0, 0, a / tile, b / tile);
    const box = MeshBuilder.CreateBox(name, {
        width : w, height: h, depth: d,
        wrap  : true,
        faceUV: [uv(w, h), uv(w, h), uv(d, h), uv(d, h), uv(w, d), uv(w, d)],
    }, scene);
    // Le centre du pavé est le milieu des deux coins
    box.position.set((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
    if( parent ) box.parent = parent;
    box.material        = material;
    box.checkCollisions = collide;  // Le joueur ne traverse pas ce pavé
    box.receiveShadows  = true;     // Reçoit l'ombre portée par les phares du train
    box.freezeWorldMatrix();        // Objet immobile : Babylon ne recalcule plus sa matrice à chaque image
    stationMeshes.push(box);
    return register(box);           // Éclairé par les lumières de la zone en cours
}

// Mur invisible : bloque le joueur sans être dessiné (bord de quai, extrémités)
function barrier(name:string, min:Vector3, max:Vector3):Mesh {
    const box = MeshBuilder.CreateBox(name, { width:max.x - min.x, height:max.y - min.y, depth:max.z - min.z }, scene);
    box.position.set((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
    box.isVisible       = false;
    box.isPickable      = false;
    box.checkCollisions = true;
    box.freezeWorldMatrix();
    return box;
}

/**
 * Mur percé d'une ouverture rectangulaire (passage du train).
 * axis = "x" : le mur est un plan x = constante (épaisseur fixedMin..fixedMax), il s'étend le long de Z.
 * axis = "z" : le mur est un plan z = constante, il s'étend le long de X.
 * On construit jusqu'à 4 pavés autour du trou : avant, après, au-dessus et en dessous.
 */
function wallWithHole(name:string, axis:"x" | "z", fixedMin:number, fixedMax:number,
                      spanMin:number, spanMax:number, yMin:number, yMax:number,
                      holeMin:number, holeMax:number, holeYMin:number, holeYMax:number,
                      material:StandardMaterial, tile:number):void {
    // Convertit (position le long du mur, hauteur, épaisseur) en coordonnées monde
    const at = (span:number, y:number, fixed:number) => axis === "x" ? v3(fixed, y, span) : v3(span, y, fixed);
    const parts:[number, number, number, number][] = [
        [spanMin, holeMin, yMin, yMax],      // Partie avant le trou
        [holeMax, spanMax, yMin, yMax],      // Partie après le trou
        [holeMin, holeMax, holeYMax, yMax],  // Linteau au-dessus du trou
        [holeMin, holeMax, yMin, holeYMin],  // Allège sous le trou
    ];
    parts.forEach(([s0, s1, y0, y1], i) => {
        if( s1 - s0 > 0.01 && y1 - y0 > 0.01 ) {
            tiledBox(`${name}.${i}`, at(s0, y0, fixedMin), at(s1, y1, fixedMax), material, tile);
        }
    });
}

// Écran ou plaque fixé sur un cadre : panneau avant + (option) panneau arrière + boîtier
function framedSign(name:string, options:SignOptions, position:Vector3, rotationY:number, doubleSided = false):TransformNode {
    const root = new TransformNode(name, scene);
    root.position   = position;
    root.rotation.y = rotationY;
    // Boîtier bleu nuit légèrement plus grand que l'écran
    const frame = MeshBuilder.CreateBox(`${name}.frame`, { width:options.width + 0.12, height:options.height + 0.12, depth:0.1 }, scene);
    frame.material = MATERIALS.signNavy;
    frame.parent   = root;
    register(frame); // Le boîtier est éclairé ; l'écran, lui, est émissif (il ne dépend d'aucune lumière)
    // Face avant : le plan regarde vers −Z local, on le place juste devant le boîtier
    const front = createSign(`${name}.front`, options);
    front.parent     = root;
    front.position.z = -0.055;
    // Face arrière : même panneau tourné d'un demi-tour
    if( doubleSided ) {
        const back = createSign(`${name}.back`, options);
        back.parent     = root;
        back.position.z = 0.055;
        back.rotation.y = Math.PI;
    }
    return root;
}

/* ========================================================================== */
/* 1. SOL EXTÉRIEUR (BALLAST)                                                  */
/* ========================================================================== */
// Le ballast est découpé par zone : la partie du quai reçoit les néons, la partie sous la
// halle reçoit l'éclairage de la halle, le reste (abords) seulement la lune et l'ambiance.
// Découpage en 5 pavés : [quai] au sud, [hall] au centre, [ouest | est | nord] autour du hall.
const HALL_X0 = HALL.X_MIN - 0.4, HALL_X1 = HALL.X_MAX + 0.4, HALL_Z1 = HALL.Z_END + 0.4;
setZone("quai");
tiledBox("ground.quai",  v3(GROUND.X_MIN, -0.5, GROUND.Z_MIN), v3(GROUND.X_MAX, 0, HALL.Z_START), MATERIALS.ballast, TILE.BALLAST);
setZone("hall");
tiledBox("ground.hall",  v3(HALL_X0, -0.5, HALL.Z_START), v3(HALL_X1, 0, HALL_Z1), MATERIALS.ballast, TILE.BALLAST);
setZone("exterieur");
tiledBox("ground.west",  v3(GROUND.X_MIN, -0.5, HALL.Z_START), v3(HALL_X0, 0, HALL_Z1), MATERIALS.ballast, TILE.BALLAST);
tiledBox("ground.east",  v3(HALL_X1, -0.5, HALL.Z_START), v3(GROUND.X_MAX, 0, HALL_Z1), MATERIALS.ballast, TILE.BALLAST);
tiledBox("ground.north", v3(GROUND.X_MIN, -0.5, HALL_Z1), v3(GROUND.X_MAX, 0, GROUND.Z_MAX), MATERIALS.ballast, TILE.BALLAST);

/* ========================================================================== */
/* 2. QUAI DE DÉPART (VOIE 6)                                                  */
/* ========================================================================== */
setZone("quai");
const H = PLATFORM.HEIGHT;   // Niveau du quai
const E = PLATFORM.EDGE_X;   // Bord du quai
const B = PLATFORM.BACK_X;   // Mur du fond

// Dalle du quai (partie à ciel ouvert). Le sol de la halle, au même niveau, est construit en 3.
tiledBox("quai.body", v3(E, 0, PLATFORM.Z_START), v3(B, H, HALL.Z_START), MATERIALS.concrete, TILE.CONCRETE);

// Revêtements de surface (1 cm d'épaisseur, sans collision : le joueur marche sur la dalle) :
// bordure blanche, bande podotactile d'éveil de vigilance, puis dalles.
// Bordure et bande sont coupées à l'entrée de la halle (une partie par zone d'éclairage).
function platformStrips(prefix:string, z0:number, z1:number):void {
    tiledBox(`${prefix}.edge`,    v3(E, H, z0),        v3(E + 0.45, H + 0.012, z1), MATERIALS.edgeWhite, 1, false);
    tiledBox(`${prefix}.tactile`, v3(E + 0.45, H, z0), v3(E + 0.85, H + 0.012, z1), MATERIALS.tactile, TILE.TACTILE, false);
}
platformStrips("quai", PLATFORM.Z_START, HALL.Z_START);
tiledBox("quai.tiles", v3(E + 0.85, H, PLATFORM.Z_START), v3(B, H + 0.008, HALL.Z_START), MATERIALS.tiles, TILE.TILES, false);

// Mur du fond du quai et muret à l'extrémité sud
// Deux portes (annex.ts) : au sud vers la salle d'attente, au nord vers les objets trouvés
[[PLATFORM.Z_START - 0.4, -20], [-17, 12], [15, HALL.Z_START]].forEach(([z0, z1], i) =>
    tiledBox(`quai.backWall.${i}`, v3(B, 0, z0), v3(B + 0.4, H + PLATFORM.BACK_WALL_H, z1), MATERIALS.concrete, TILE.CONCRETE));
for (const z of [-18.5, 13.5]) {
    tiledBox(`quai.backWall.lintel.${z}`, v3(B, H + 2.8, z - 1.5), v3(B + 0.4, H + PLATFORM.BACK_WALL_H, z + 1.5), MATERIALS.concrete, TILE.CONCRETE);
}
tiledBox("quai.endWall",  v3(E, H, PLATFORM.Z_START - 0.4), v3(B, H + 1.1, PLATFORM.Z_START), MATERIALS.concreteDark, TILE.CONCRETE);
// Mur de soutènement de l'autre côté des voies (ferme la perspective à gauche)
tiledBox("quai.westWall", v3(-7.4, 0, PLATFORM.Z_START - 10), v3(-7, 3, HALL.Z_START), MATERIALS.concreteDark, TILE.CONCRETE);

/*
    BLOCAGES DU PARCOURS (murs invisibles, plus hauts qu'un saut, jamais dessinés).
    Trois zones précises, nommées "spawn.zone1", "spawn.zone2" et "rails.zone3", plus les bornes
    naturelles de la voie. Le bord du quai reste LIBRE entre la zone 2 et la zone 3 : on peut y
    descendre sur les voies pour les explorer, et se hisser sur le quai avec Espace.
*/
const BLOCK = STATION.TRACK_BLOCK_Z;
const SPAWN = PLAYER.INITIAL_POS; // Point d'apparition du joueur (x = 4,2 ; z = -37)

// ZONE 1 - derrière le spawn : un mur ferme le quai à 1,5 m derrière le joueur, sur toute la largeur
barrier("spawn.zone1", v3(E, H, SPAWN.z - 1.7), v3(B, H + 3, SPAWN.z - 1.5));
// ZONE 2 - à côté du spawn : le bord du quai est fermé sur ~10 m autour du point d'apparition,
// pour ne pas tomber sur la voie ni couper le parcours dès le départ (côté mur du fond : déjà plein)
barrier("spawn.zone2", v3(E - 0.1, H, SPAWN.z - 1.5), v3(E + 0.05, H + 3, SPAWN.z + 8));
// Bornes de la voie, au sud (butoir) et à l'ouest (fin de la voie voisine)
barrier("track.barrier.south", v3(-7, -0.5, PLATFORM.Z_START - 0.4), v3(E, H + 3, PLATFORM.Z_START));
barrier("track.barrier.west",  v3(HALL.X_MIN, -0.5, HALL.Z_START - 0.3), v3(-E, H + 3, HALL.Z_START));
// Rame garée sur la voie voisine : on la contourne par le sud, on ne la traverse pas
barrier("track.barrier.cars",  v3(-6.6, -0.5, -10), v3(-3, H + 3, 27.2));
// ZONE 3 - accès aux rails au niveau de la rame : portail en travers de la voie (portail gris de
// barricade.ts et barriere.glb), puis bord du quai fermé jusqu'au pignon nord
barrier("rails.zone3.gate", v3(-E, -0.5, BLOCK - 0.15), v3(E, H + 3, BLOCK + 0.15));
barrier("rails.zone3.edge", v3(E - 0.1, 0, BLOCK - 0.15), v3(E, H + 3, HALL.Z_END));
// Passage du train dans le pignon nord : on ne sort pas de la halle à pied
barrier("quai.barrier.north", v3(E, H, HALL.Z_END - 0.3), v3(HALL.TRACK_OPENING_W / 2 + 0.1, H + 3, HALL.Z_END));

// Écran d'information du quai, suspendu à une potence
const screenZ = -16;
const post = register(MeshBuilder.CreateCylinder("quai.screen.post", { diameter:0.14, height:H + 3.5, tessellation:12 }, scene));
post.position.set(8.3, (H + 3.5) / 2, screenZ);
post.material        = MATERIALS.steelPlain;
post.checkCollisions = true;
const arm = register(MeshBuilder.CreateBox("quai.screen.arm", { width:3.4, height:0.1, depth:0.1 }, scene));
arm.position.set(6.6, H + 3.45, screenZ);
arm.material = MATERIALS.steelPlain;
framedSign("quai.screen", {
    width:2.6, height:0.95, emissive:true, glow:1.3,
    lines:[
        { text:"Train 8847.",   size:0.3,  weight:700 },
        { text:"Départ 23:47.", size:0.21, weight:500 },
        { text:"Retard.",       size:0.21, weight:700, color:PALETTE.HEX.AMBRE },
    ],
}, v3(6.4, H + 2.85, screenZ), 0, true);

/* ========================================================================== */
/* 3. HALLE VOYAGEURS                                                          */
/* ========================================================================== */
setZone("hall");
// Sol du hall des pas perdus : même niveau que le quai, plus large, puis ses revêtements
tiledBox("hall.floor", v3(E, 0, HALL.Z_START), v3(HALL.X_MAX, H, HALL.Z_END), MATERIALS.concrete, TILE.CONCRETE);
platformStrips("hall", HALL.Z_START, HALL.Z_END);
tiledBox("hall.tiles", v3(E + 0.85, H, HALL.Z_START), v3(HALL.X_MAX, H + 0.008, HALL.Z_END), MATERIALS.tiles, TILE.TILES, false);

// Rayon et centre de la voûte en plein cintre posée sur les deux murs
const R  = (HALL.X_MAX - HALL.X_MIN) / 2;   // 17 m
const CX = (HALL.X_MAX + HALL.X_MIN) / 2;   // Axe de la voûte (x = 9)
const CY = HALL.WALL_H;                     // Naissance de la voûte (y = 8)

// Murs latéraux
tiledBox("hall.wall.west", v3(HALL.X_MIN - 0.4, 0, HALL.Z_START), v3(HALL.X_MIN, HALL.WALL_H, HALL.Z_END), MATERIALS.concrete, TILE.CONCRETE);
tiledBox("hall.wall.east", v3(HALL.X_MAX, 0, HALL.Z_START), v3(HALL.X_MAX + 0.4, HALL.WALL_H, HALL.Z_END), MATERIALS.concrete, TILE.CONCRETE);
// Mur sud du hall des pas perdus (entre le mur du quai et le mur est)
tiledBox("hall.wall.south", v3(B, 0, HALL.Z_START - 0.4), v3(HALL.X_MAX + 0.4, HALL.WALL_H, HALL.Z_START), MATERIALS.concrete, TILE.CONCRETE);
// Quai opposé (voie 8, inaccessible), de l'autre côté de la voie
tiledBox("hall.quaiWest", v3(HALL.X_MIN, 0, HALL.Z_START), v3(-E, H, HALL.Z_END), MATERIALS.concrete, TILE.CONCRETE);
tiledBox("hall.quaiWest.edge", v3(-E - 0.45, H, HALL.Z_START), v3(-E, H + 0.012, HALL.Z_END), MATERIALS.edgeWhite, 1, false);

// Mur nord : percé d'un passage pour le train (sous la verrière)
wallWithHole("hall.wall.north", "z", HALL.Z_END, HALL.Z_END + 0.4,
    HALL.X_MIN - 0.4, HALL.X_MAX + 0.4, 0, HALL.WALL_H,
    -HALL.TRACK_OPENING_W / 2, HALL.TRACK_OPENING_W / 2, 0, HALL.TRACK_OPENING_H,
    MATERIALS.concrete, TILE.CONCRETE);

// Fenêtres hautes du mur est (verre sombre à peine éclairé par la ville)
const windowModel = register(MeshBuilder.CreatePlane("hall.window", { width:2.6, height:4.6 }, scene));
windowModel.material   = MATERIALS.window;
windowModel.rotation.y = Math.PI / 2;  // Le plan regarde vers −X (vers l'intérieur de la halle)
windowModel.position.set(HALL.X_MAX - 0.02, H + 3.4, 37);
[45, 65, 73].forEach((z, i) => {
    const w = windowModel.createInstance(`hall.window.${i}`);
    w.position.set(HALL.X_MAX - 0.02, H + 3.4, z);
});

/* Voûte : surface réglée (ribbon) entre deux demi-cercles identiques, au sud et au nord.
   Un point du demi-cercle à l'angle a : (CX + R·cos a, CY + R·sin a), a allant de π (ouest) à 0 (est).
   Les UV sont calculées en mètres (longueur d'arc, distance en z) pour que la tôle ne soit pas étirée. */
const VAULT_STEPS = 40;
const vaultPaths:Vector3[][] = [];
const vaultUVs:Vector2[]     = [];
for (const z of [HALL.Z_START, HALL.Z_END]) {
    const path:Vector3[] = [];
    for (let k = 0; k <= VAULT_STEPS; k++) {
        const a = Math.PI - Math.PI * k / VAULT_STEPS;
        path.push(v3(CX + R * Math.cos(a), CY + R * Math.sin(a), z));
        vaultUVs.push(new Vector2((Math.PI * R * k / VAULT_STEPS) / TILE.STEEL, z / TILE.STEEL));
    }
    vaultPaths.push(path);
}
const vault = register(MeshBuilder.CreateRibbon("hall.vault", { pathArray:vaultPaths, uvs:vaultUVs }, scene));
vault.material   = MATERIALS.roof;
vault.isPickable = false;
vault.freezeWorldMatrix();

/* Arcs métalliques de la charpente : un tube qui suit un demi-cercle (un peu sous la voûte),
   créé une seule fois puis INSTANCIÉ tous les ARCH_STEP mètres (une seule géométrie en mémoire). */
const archPath:Vector3[] = [];
for (let k = 0; k <= 32; k++) {
    const a = Math.PI * k / 32;
    archPath.push(v3(CX + (R - 0.2) * Math.cos(a), CY + (R - 0.2) * Math.sin(a), 0));
}
// (Les instances utilisent l'éclairage de leur modèle : enregistrer le modèle suffit.)
const archModel = register(MeshBuilder.CreateTube("hall.arch", { path:archPath, radius:0.16, tessellation:8, cap:Mesh.CAP_ALL }, scene));
archModel.material   = MATERIALS.steelPlain;
archModel.isPickable = false;
archModel.position.z = HALL.Z_START;
for (let z = HALL.Z_START + HALL.ARCH_STEP, i = 0; z <= HALL.Z_END; z += HALL.ARCH_STEP, i++) {
    const arch = archModel.createInstance(`hall.arch.${i}`);
    arch.position.z = z;
}
// Pannes : poutres longitudinales qui relient les arcs (instances d'un même pavé)
const purlinModel = register(MeshBuilder.CreateBox("hall.purlin", { width:0.18, height:0.25, depth:HALL.Z_END - HALL.Z_START }, scene));
purlinModel.material  = MATERIALS.steelPlain;
purlinModel.isVisible = false; // Le modèle sert uniquement de source aux instances
[20, 45, 70, 90, 110, 135, 160].forEach((deg, i) => {
    const a = deg * Math.PI / 180;
    const purlin = purlinModel.createInstance(`hall.purlin.${i}`);
    purlin.position.set(CX + (R - 0.35) * Math.cos(a), CY + (R - 0.35) * Math.sin(a), (HALL.Z_START + HALL.Z_END) / 2);
    purlin.rotation.z = a; // La poutre s'incline comme la voûte à cet endroit
});

/* Verrière du pignon nord : demi-disque de verre + montants et traverses.
   Ses matériaux ignorent le brouillard : on la voit luire au bout de la perspective dès le quai.
   (Les vitres brisées et le panneau « 8847 - VOIE FERMÉE » sont ajoutés par environment.ts.) */
export const verriereRoot = new TransformNode("hall.verriere", scene);
verriereRoot.position.set(CX, CY, HALL.Z_END + 0.2);
// CreateDisc avec arc = 0.5 : angles de 0 à π → demi-disque supérieur
const glass = register(MeshBuilder.CreateDisc("hall.verriere.glass", { radius:R, arc:0.5, tessellation:64, sideOrientation:Mesh.DOUBLESIDE }, scene));
glass.material   = MATERIALS.glass;
glass.parent     = verriereRoot;
glass.isPickable = false;
// Profilés : un cube unité instancié puis étiré (scaling) à la bonne longueur
const mullionModel = register(MeshBuilder.CreateBox("hall.verriere.mullion", { size:1 }, scene));
mullionModel.material  = MATERIALS.glassFrame;
mullionModel.isVisible = false;
let mullionIndex = 0;
function addMullion(x:number, y:number, sx:number, sy:number):void {
    const m = mullionModel.createInstance(`hall.verriere.mullion.${mullionIndex++}`);
    m.parent = verriereRoot;
    m.position.set(x, y, 0);
    m.scaling.set(sx, sy, 0.25);
}
const MULLION_STEP = 2.9;
for (let k = -5; k <= 5; k++) {
    // Montant vertical : sa hauteur suit le cercle (théorème de Pythagore : h = √(R² − dx²))
    const dx = k * MULLION_STEP;
    const h  = Math.sqrt(R * R - dx * dx);
    addMullion(dx, h / 2, 0.14, h);
}
for (let j = 0; j <= 5; j++) {
    // Traverse horizontale : sa largeur suit le cercle (w = 2·√(R² − dy²))
    const dy = j * MULLION_STEP;
    addMullion(0, dy, 2 * Math.sqrt(R * R - dy * dy), 0.14);
}
// Cadre extérieur en arc (même tube que la charpente)
const verriereArch = archModel.createInstance("hall.verriere.arch");
verriereArch.position.z = HALL.Z_END + 0.2;

// Grand écran du hall, fixé sur le mur est (rotation π/2 → l'écran regarde vers −X, vers l'intérieur)
framedSign("hall.mainScreen", {
    width:9, height:3.4, emissive:true, glow:1.2, border:PALETTE.HEX.ACIER,
    lines:[
        { text:"Vendredi 13 mars. 23:47.", size:0.17, weight:500 },
        { text:"Train 8847.",              size:0.26, weight:700 },
        { text:"Retard.",                  size:0.17, weight:700, color:PALETTE.HEX.AMBRE },
    ],
}, v3(HALL.X_MAX - 0.08, H + 4.8, 55), Math.PI / 2);

/* ========================================================================== */
/* 4. DÉPÔT TECHNIQUE                                                          */
/* ========================================================================== */
setZone("depot");
// Où la voie traverse-t-elle les murs ouest et est ? On cherche sur la courbe le premier
// point qui dépasse l'abscisse du mur : les portails sont centrés dessus.
const tDepotIn  = findTrackT(p => p.x >= DEPOT.X_MIN);
const tDepotOut = findTrackT(p => p.x >= DEPOT.X_MAX, tDepotIn);
const depotInZ  = trackPoint(tDepotIn).z;
const depotOutZ = trackPoint(tDepotOut).z;

tiledBox("depot.floor", v3(DEPOT.X_MIN, 0, DEPOT.Z_MIN), v3(DEPOT.X_MAX, 0.04, DEPOT.Z_MAX), MATERIALS.concreteDark, TILE.CONCRETE);
tiledBox("depot.wall.south", v3(DEPOT.X_MIN - 0.4, 0, DEPOT.Z_MIN - 0.4), v3(DEPOT.X_MAX + 0.4, DEPOT.HEIGHT, DEPOT.Z_MIN), MATERIALS.steel, TILE.STEEL);
tiledBox("depot.wall.north", v3(DEPOT.X_MIN - 0.4, 0, DEPOT.Z_MAX), v3(DEPOT.X_MAX + 0.4, DEPOT.HEIGHT, DEPOT.Z_MAX + 0.4), MATERIALS.steel, TILE.STEEL);
wallWithHole("depot.wall.west", "x", DEPOT.X_MIN - 0.4, DEPOT.X_MIN, DEPOT.Z_MIN, DEPOT.Z_MAX, 0, DEPOT.HEIGHT,
    depotInZ - DEPOT.OPENING_W / 2, depotInZ + DEPOT.OPENING_W / 2, 0, DEPOT.OPENING_H, MATERIALS.steel, TILE.STEEL);
wallWithHole("depot.wall.east", "x", DEPOT.X_MAX, DEPOT.X_MAX + 0.4, DEPOT.Z_MIN, DEPOT.Z_MAX, 0, DEPOT.HEIGHT,
    depotOutZ - DEPOT.OPENING_W / 2, depotOutZ + DEPOT.OPENING_W / 2, 0, DEPOT.OPENING_H, MATERIALS.steel, TILE.STEEL);
tiledBox("depot.roof", v3(DEPOT.X_MIN - 0.4, DEPOT.HEIGHT, DEPOT.Z_MIN - 0.4), v3(DEPOT.X_MAX + 0.4, DEPOT.HEIGHT + 0.3, DEPOT.Z_MAX + 0.4), MATERIALS.steel, TILE.STEEL);

// Petit quai de la halte, au sud de la voie, à la hauteur du plancher du wagon
const HQ = HALT.PLATFORM;
const HY = PLATFORM.HEIGHT;
tiledBox("depot.quai", v3(HQ.X_MIN, 0, DEPOT.Z_MIN), v3(HQ.X_MAX, HY, HQ.EDGE_Z), MATERIALS.concrete, TILE.CONCRETE);
tiledBox("depot.quai.edge", v3(HQ.X_MIN, HY, HQ.EDGE_Z - 0.45), v3(HQ.X_MAX, HY + 0.012, HQ.EDGE_Z), MATERIALS.edgeWhite, 1, false);
// Barrières invisibles sur les trois côtés ouverts
barrier("depot.barrier.edge", v3(HQ.X_MIN, HY, HQ.EDGE_Z - 0.1), v3(HQ.X_MAX, HY + 3, HQ.EDGE_Z));
barrier("depot.barrier.west", v3(HQ.X_MIN - 0.1, HY, DEPOT.Z_MIN), v3(HQ.X_MIN, HY + 3, HQ.EDGE_Z));
barrier("depot.barrier.east", v3(HQ.X_MAX, HY, DEPOT.Z_MIN), v3(HQ.X_MAX + 0.1, HY + 3, HQ.EDGE_Z));

/* ========================================================================== */
/* 5. TUNNEL DE SERVICE (coque extrudée le long du tracé)                      */
/* ========================================================================== */
setZone("tunnel");
// Profil de la section du tunnel, dans le repère local (latéral, vertical) :
// deux piédroits verticaux surmontés d'une voûte en demi-cercle de rayon WIDTH / 2.
const HALF     = TUNNEL.WIDTH / 2;
const WALL_TOP = TUNNEL.HEIGHT - HALF;               // Hauteur où commence la voûte
const profile:Vector2[] = [new Vector2(-HALF, TUNNEL.FLOOR_Y)];
for (let k = 0; k <= TUNNEL.ARC_STEPS; k++) {
    const a = Math.PI - Math.PI * k / TUNNEL.ARC_STEPS; // De π (gauche) à 0 (droite)
    profile.push(new Vector2(HALF * Math.cos(a), WALL_TOP + HALF * Math.sin(a)));
}
profile.push(new Vector2(HALF, TUNNEL.FLOOR_Y));

// Longueur cumulée le long du profil (pour des UV en mètres)
const profileLength:number[] = [0];
for (let i = 1; i < profile.length; i++) profileLength.push(profileLength[i - 1] + Vector2.Distance(profile[i - 1], profile[i]));

// Portion du tracé couverte : du portail du massif jusqu'à la salle des consignes
const tTunnelStart = findTrackT(p => p.x >= TUNNEL.PORTAL_X);
const tTunnelEnd   = findTrackT(p => p.z <= TUNNEL.END_Z, tTunnelStart);

// Repère d'une section : point du rail, vecteur latéral (droite) et haut du monde.
// Un point (lx, ly) du profil devient : point + latéral·lx + haut·ly
interface Section { point:Vector3, tangent:Vector3, lateral:Vector3 }
function sectionAt(t:number):Section {
    const point   = trackPoint(t);
    const tangent = trackTangent(t); // Tangente lissée → coque sans facettes
    return { point, tangent, lateral:lateralOf(tangent) };
}
function toWorld(s:Section, local:Vector2):Vector3 {
    return s.point.add(s.lateral.scale(local.x)).addInPlace(UP.scale(local.y));
}

// Calcul de toutes les sections : chaque section devient un « chemin » du ribbon
const shellPaths:Vector3[][] = [];
const shellUVs:Vector2[]     = [];
const floorPaths:Vector3[][] = [];
const floorUVs:Vector2[]     = [];
for (let i = 0; i <= TUNNEL.SAMPLES; i++) {
    const t     = tTunnelStart + (tTunnelEnd - tTunnelStart) * i / TUNNEL.SAMPLES;
    const s     = sectionAt(t);
    const along = (t - tTunnelStart) * TRACK_LENGTH;  // Distance parcourue depuis le portail (m)
    shellPaths.push(profile.map(p => toWorld(s, p)));
    profile.forEach((_, k) => shellUVs.push(new Vector2(profileLength[k] / TILE.CONCRETE, along / TILE.CONCRETE)));
    // Sol : une simple bande entre les deux piédroits
    floorPaths.push([toWorld(s, new Vector2(-HALF, TUNNEL.FLOOR_Y)), toWorld(s, new Vector2(HALF, TUNNEL.FLOOR_Y))]);
    floorUVs.push(new Vector2(0, along / TILE.BALLAST), new Vector2(TUNNEL.WIDTH / TILE.BALLAST, along / TILE.BALLAST));
}
// CreateRibbon relie chaque chemin au suivant par des triangles : on obtient la coque complète
const tunnelShell = register(MeshBuilder.CreateRibbon("tunnel.shell", { pathArray:shellPaths, uvs:shellUVs }, scene));
tunnelShell.material       = MATERIALS.tunnel;
tunnelShell.receiveShadows = true;
tunnelShell.isPickable     = false;
tunnelShell.freezeWorldMatrix();
const tunnelFloor = register(MeshBuilder.CreateRibbon("tunnel.floor", { pathArray:floorPaths, uvs:floorUVs }, scene));
tunnelFloor.material       = MATERIALS.ballastTwo;
tunnelFloor.receiveShadows = true;
tunnelFloor.isPickable     = false;
tunnelFloor.freezeWorldMatrix();

/* Plaque d'about : comble l'espace entre la voûte (arrondie) et l'ouverture (rectangulaire)
   du mur, aux deux extrémités du tunnel. Chaque point du profil est projeté depuis le centre
   de la voûte jusqu'au bord du rectangle ; un ribbon relie le profil et sa projection. */
const FRAME_W   = HALF + TUNNEL.FRAME;          // Demi-largeur du cadre
const FRAME_TOP = TUNNEL.HEIGHT + TUNNEL.FRAME;  // Haut du cadre (au-dessus du rail)
function projectOnFrame(p:Vector2):Vector2 {
    const c = new Vector2(0, WALL_TOP);         // Centre de projection
    const d = p.subtract(c);
    // Facteur s tel que c + d·s touche le premier bord du rectangle rencontré
    const candidates:number[] = [];
    if( d.x > 0 ) candidates.push(FRAME_W / d.x);
    if( d.x < 0 ) candidates.push(-FRAME_W / d.x);
    if( d.y > 0 ) candidates.push((FRAME_TOP - WALL_TOP) / d.y);
    if( d.y < 0 ) candidates.push((TUNNEL.FLOOR_Y - WALL_TOP) / d.y);
    return c.add(d.scale(Math.min(...candidates)));
}
function endPlate(name:string, t:number, push:number):void {
    const s = sectionAt(t);
    // On décale légèrement la plaque vers l'extérieur du tunnel pour qu'elle passe devant le mur
    s.point.addInPlace(s.tangent.scale(push));
    const inner = profile.map(p => toWorld(s, p));
    const outer = profile.map(p => toWorld(s, projectOnFrame(p)));
    const plate = register(MeshBuilder.CreateRibbon(name, { pathArray:[inner, outer] }, scene));
    plate.material   = MATERIALS.tunnel;
    plate.isPickable = false;
    plate.freezeWorldMatrix();
}
endPlate("tunnel.plate.portal", tTunnelStart, -0.08);
endPlate("tunnel.plate.arrival", tTunnelEnd, 0.08);

// Balisage lumineux le long des parois : blocs « issue de secours » verts à gauche,
// veilleuses ambrées à droite. Ce sont des instances émissives (aucune lumière réelle : économique).
const exitModel  = MeshBuilder.CreateBox("tunnel.exitSign", { width:0.06, height:0.14, depth:0.34 }, scene);
exitModel.material  = MATERIALS.exitGreen;
exitModel.isVisible = false;
const lampModel  = MeshBuilder.CreateBox("tunnel.lamp", { width:0.06, height:0.1, depth:0.1 }, scene);
lampModel.material  = MATERIALS.amberLamp;
lampModel.isVisible = false;
const tunnelLength = (tTunnelEnd - tTunnelStart) * TRACK_LENGTH;
for (let d = 6, i = 0; d < tunnelLength - 2; d += TUNNEL.BEACON_STEP, i++) {
    const s   = sectionAt(tTunnelStart + d / TRACK_LENGTH);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z); // Orientation de la voie (angle autour de Y)
    const exit = exitModel.createInstance(`tunnel.exitSign.${i}`);
    exit.position   = toWorld(s, new Vector2(-HALF + 0.04, 1.1));
    exit.rotation.y = yaw;
    const lamp = lampModel.createInstance(`tunnel.lamp.${i}`);
    lamp.position   = toWorld(s, new Vector2(HALF - 0.04, 2.2));
    lamp.rotation.y = yaw;
}

/* ========================================================================== */
/* 6. MASSIF DE TERRE (dans lequel s'enfonce le tunnel)                        */
/* ========================================================================== */
setZone("exterieur");
const portal  = trackPoint(tTunnelStart);  // Point du rail au portail
const MT      = TUNNEL.MASSIF_TOP;
const M       = TUNNEL.MASSIF;
// Façade percée : l'ouverture est un peu plus petite que la plaque d'about (qui la recouvre)
wallWithHole("massif.facade", "x", TUNNEL.PORTAL_X, TUNNEL.PORTAL_X + TUNNEL.PORTAL_T,
    M.Z_MIN, M.Z_MAX, -6, MT,
    portal.z - FRAME_W + 0.5, portal.z + FRAME_W - 0.5,
    portal.y + TUNNEL.FLOOR_Y, portal.y + FRAME_TOP - 0.5,
    MATERIALS.concreteDark, TILE.CONCRETE);
tiledBox("massif.top",   v3(TUNNEL.PORTAL_X, MT - 0.5, M.Z_MIN), v3(M.X_MAX, MT, M.Z_MAX), MATERIALS.ballast, TILE.BALLAST);
tiledBox("massif.south", v3(TUNNEL.PORTAL_X, -8, M.Z_MIN - 0.4), v3(M.X_MAX, MT, M.Z_MIN), MATERIALS.concreteDark, TILE.CONCRETE);
tiledBox("massif.north", v3(TUNNEL.PORTAL_X, -8, M.Z_MAX), v3(M.X_MAX, MT, M.Z_MAX + 0.4), MATERIALS.concreteDark, TILE.CONCRETE);
tiledBox("massif.east",  v3(M.X_MAX, -8, M.Z_MIN), v3(M.X_MAX + 0.4, MT, M.Z_MAX), MATERIALS.concreteDark, TILE.CONCRETE);

/* ========================================================================== */
/* 7. SALLE DES CONSIGNES SOUTERRAINE (arrivée)                                */
/* ========================================================================== */
setZone("arrival");
const AY   = ARRIVAL.FLOOR_Y;          // Niveau du rail à l'arrivée
const aEnd = trackPoint(tTunnelEnd);
// Sol de la voie (ballast) puis quai d'arrivée à droite de la voie
tiledBox("arrival.trackbed", v3(ARRIVAL.X_MIN, AY - 0.8, ARRIVAL.Z_MIN), v3(ARRIVAL.X_MAX, AY + TUNNEL.FLOOR_Y, ARRIVAL.Z_MAX), MATERIALS.ballast, TILE.BALLAST);
tiledBox("arrival.quai", v3(ARRIVAL.EDGE_X, AY + TUNNEL.FLOOR_Y, ARRIVAL.Z_MIN), v3(ARRIVAL.X_MAX, AY + H, ARRIVAL.Z_MAX), MATERIALS.concrete, TILE.CONCRETE);
tiledBox("arrival.quai.edge", v3(ARRIVAL.EDGE_X, AY + H, ARRIVAL.Z_MIN), v3(ARRIVAL.EDGE_X + 0.45, AY + H + 0.012, ARRIVAL.Z_MAX), MATERIALS.edgeWhite, 1, false);
// Barrière invisible au bord du quai d'arrivée (on ne descend pas sur la voie)
barrier("arrival.barrier.edge", v3(ARRIVAL.EDGE_X - 0.1, AY + H, ARRIVAL.Z_MIN), v3(ARRIVAL.EDGE_X, AY + H + 3, ARRIVAL.Z_MAX));
// Murs, mur nord percé pour le tunnel, plafond
const aTop = AY + ARRIVAL.HEIGHT;
tiledBox("arrival.wall.west",  v3(ARRIVAL.X_MIN - 0.4, AY - 0.8, ARRIVAL.Z_MIN), v3(ARRIVAL.X_MIN, aTop, ARRIVAL.Z_MAX), MATERIALS.concreteDark, TILE.CONCRETE);
wallWithHole("arrival.wall.east", "x", ARRIVAL.X_MAX, ARRIVAL.X_MAX + 0.4, ARRIVAL.Z_MIN, ARRIVAL.Z_MAX, AY - 0.8, aTop,
    28, 31, AY + H, AY + H + 2.8, MATERIALS.concreteDark, TILE.CONCRETE);
tiledBox("arrival.wall.south", v3(ARRIVAL.X_MIN - 0.4, AY - 0.8, ARRIVAL.Z_MIN - 0.4), v3(ARRIVAL.X_MAX + 0.4, aTop, ARRIVAL.Z_MIN), MATERIALS.concreteDark, TILE.CONCRETE);
wallWithHole("arrival.wall.north", "z", ARRIVAL.Z_MAX, ARRIVAL.Z_MAX + 0.4,
    ARRIVAL.X_MIN - 0.4, ARRIVAL.X_MAX + 0.4, AY - 0.8, aTop,
    aEnd.x - FRAME_W + 0.5, aEnd.x + FRAME_W - 0.5,
    aEnd.y + TUNNEL.FLOOR_Y, aEnd.y + FRAME_TOP - 0.5,
    MATERIALS.concreteDark, TILE.CONCRETE);
tiledBox("arrival.ceiling", v3(ARRIVAL.X_MIN - 0.4, aTop, ARRIVAL.Z_MIN - 0.4), v3(ARRIVAL.X_MAX + 0.4, aTop + 0.4, ARRIVAL.Z_MAX + 0.4), MATERIALS.concreteDark, TILE.CONCRETE);
