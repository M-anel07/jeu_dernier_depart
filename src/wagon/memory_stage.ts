// src/wagon/memory_stage.ts
import {
    Camera, Color3, Color4, Constants, DefaultRenderingPipeline, DepthOfFieldEffectBlurLevel, DynamicTexture, FresnelParameters, Matrix, Mesh, MeshBuilder,
    PointLight, Quaternion, ShadowGenerator, SpotLight, StandardMaterial, TransformNode, UniversalCamera, Vector3, VertexData,
} from "@babylonjs/core";
import { sun } from "./atmosphere.ts";
import { light as ambient, scene, quietly } from "./base.ts";
import { Kit } from "./build_kit.ts";
import { HEADLAMP, NOSE } from "./cab.ts";
import { WAGON } from "./config.ts";
import { CHARACTERS, type FaceId } from "./faces.ts";
import { createMaterial, seededRandom } from "./materials.ts";
import { cloth } from "./people.ts";
import { mood } from "./night.ts";
import { drawCar, drawPlates } from "./rame.ts";
import { createSign, type SignOptions } from "./signage.ts";
import { TILE_OF, VM } from "./village_materials.ts";
import { addToZones, restrictLightToZones } from "./zones.ts";

/*
    LE PLATEAU DE TOURNAGE DES SOUVENIRS.

    Parti pris : des INSTANTS ARRÊTÉS. Le temps s'est figé, la pluie, le verre, les papiers et les
    étincelles restent suspendus en l'air pendant que la caméra glisse lentement au milieu.

    Ce module fournit tout ce qui est commun aux scènes (memory_sets.ts) :
      - une caméra à part, avec son propre rendu : profondeur de champ (le sujet est net, l'avant et
        l'arrière-plan flous), halos, grain, couleurs réglées scène par scène ;
      - trois projecteurs (principal avec OMBRES PORTÉES, appoint, accent) et une ambiance propre ;
      - des outils : faisceaux de lumière, halos, nuées d'objets suspendus, voiture en coupe.
    Quand un souvenir se termine, leaveStage() rend à la gare ses réglages exacts.
*/

export const ORIGIN = new Vector3(0, -300, 0); // Loin sous la gare : jamais visible depuis le jeu
export const calm   = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const v      = (x:number, y:number, z:number) => new Vector3(x, y, z);
const hex = (color:string) => Color3.FromHexString(color);

/* ===================== DESCRIPTION D'UNE SCÈNE ===================== */
export interface Lamp { at:Vector3; color:string; power:number; to?:Vector3; angle?:number }
export interface MemorySet {
    root    : TransformNode;
    camera  : Vector3[];                // Trajet de la caméra (2 points ou plus, repère de la scène)
    look    : Vector3[];                // Point visé, le long du même trajet
    subject : Vector3 | ((k:number) => Vector3); // Ce qui doit être net
    fov?    : number;
    stop?   : number;                   // Ouverture : petit = fond très flou
    key     : Lamp; fill:Lamp; accent:Lamp;
    sky     : string; ground:string; ambient:number;           // Ambiance
    fog     : string; density:number;
    exposure: number; contrast?:number;                       // Étalonnage
    update? : (time:number, k:number, stage:Stage) => void;     // k : avancement 0 -> 1
}
export interface Stage { key:SpotLight; fill:PointLight; accent:PointLight; set:MemorySet; camera:UniversalCamera }

/* ===================== MATIÈRES ===================== */
const plain = (name:string, color:string, specular = 0.08, glow = 0) => {
    const material = createMaterial(`memory.${name}`, { color:hex(color), specular, emissive:hex(color).scale(glow) });
    TILE_OF.set(material, 1);
    return material;
};
function glowing(name:string, color:string, level:number):StandardMaterial { // Lampes, fenêtres, étincelles
    const material = new StandardMaterial(`memory.${name}`, scene);
    material.disableLighting = true;
    material.emissiveColor   = hex(color).scale(level);
    material.diffuseColor    = Color3.Black();
    TILE_OF.set(material, 1);
    return material;
}
export const M = {
    wall   : plain("wall", "#8d8a80", 0.12),
    panel  : plain("panel", "#5d6268", 0.2),
    steel  : plain("steel", "#6c7177", 0.35),
    dark   : plain("dark", "#141619", 0.25),
    night  : plain("night", "#04060b", 0.6),
    blue   : plain("blue", "#1b2f55", 0.4),
    red    : plain("red", "#8d1717", 0.35),
    white  : plain("white", "#d8d4c8", 0.12),
    pad    : plain("pad", "#121d18", 0.04),
    leather: plain("leather", "#5a3420", 0.3),
    wood   : VM.oak,
    lamp   : glowing("lamp", "#ffe6bd", 2.4),
    window : glowing("window", "#ffc677", 1.7),
    ember  : glowing("ember", "#ff9a3c", 3),
    alarm  : glowing("alarm", "#ff1d10", 2.6),
    tube   : glowing("tube", "#dfe9ff", 1.9),
    star   : glowing("star", "#cfe0ff", 1.2),
};
// Verre et gouttes : clairs, transparents, brillants
export const glass = createMaterial("memory.glass", { color:hex("#b9d2dc"), specular:0.9, roughness:90, alpha:0.42, twoSided:true, emissive:hex("#2b3a42") });
export const water = createMaterial("memory.water", { color:hex("#c4d6e6"), specular:1, roughness:110, alpha:0.5, emissive:hex("#33424f") });
TILE_OF.set(glass, 1); TILE_OF.set(water, 1);

const coats = new Map<string, StandardMaterial>();
/** Le manteau d'un personnage : le même que sur sa photo. */
export function coatOf(id:FaceId):StandardMaterial {
    let coat = coats.get(id);
    if( !coat ) coats.set(id, coat = cloth(`coat.${id}`, CHARACTERS[id].coat, 0.45));
    return coat;
}

/* ===================== OUTILS ===================== */
export function place(name:string):TransformNode {
    const root = new TransformNode(`memory.${name}`, scene);
    root.position.copyFrom(ORIGIN);
    return root;
}
export function node(name:string, parent:TransformNode, x = 0, y = 0, z = 0):TransformNode {
    const child = new TransformNode(`memory.${name}`, scene);
    child.parent = parent;
    child.position.set(x, y, z);
    return child;
}
export function sign(parent:TransformNode, x:number, y:number, z:number, yaw:number, options:SignOptions):Mesh {
    const mesh = createSign("memory.sign", options);
    mesh.parent = parent;
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    mesh.isPickable = false;
    addToZones(mesh, ["memory"]);
    return mesh;
}
/* NUÉE : un même petit objet répété des centaines de fois, suspendu en l'air (thin instances : un seul dessin) */
export function swarm(parent:TransformNode, data:VertexData, material:StandardMaterial, count:number, put:(i:number) => { at:Vector3, turn?:Vector3, size?:Vector3 }):Mesh {
    const mesh = new Mesh("memory.swarm", scene), matrices = new Float32Array(count * 16);
    data.applyToMesh(mesh);
    for (let i = 0; i < count; i++) {
        const { at, turn, size } = put(i);
        Matrix.Compose(size ?? Vector3.One(), turn ? Quaternion.RotationYawPitchRoll(turn.y, turn.x, turn.z) : Quaternion.Identity(), at).copyToArray(matrices, i * 16);
    }
    mesh.thinInstanceSetBuffer("matrix", matrices, 16, true);
    mesh.material = material;
    mesh.parent   = parent;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    addToZones(mesh, ["memory"]);
    return mesh;
}
/** Éclat de verre : un triangle épais, irrégulier. */
export const shard = ():VertexData => VertexData.CreateCylinder({ diameterTop:0.05, diameterBottom:0.06, height:0.004, tessellation:3 });
/** Rideau de pluie arrêté en plein vol. */
export function rain(parent:TransformNode, rand:() => number, count:number, w:number, h:number, z0:number, z1:number):void {
    swarm(parent, VertexData.CreateSphere({ diameter:1, segments:3 }), water, count, () => ({
        at:v((rand() - 0.5) * w, rand() * h, z0 + rand() * (z1 - z0)), turn:v(0.06, 0, 0.05), size:v(0.007, 0.05 + rand() * 0.09, 0.007),
    }));
}
// Dégradés peints une fois : tache ronde (halo) et fondu en longueur (faisceau)
function gradient(name:string, round:boolean):DynamicTexture {
    const texture = new DynamicTexture(`memory.${name}`, { width:128, height:128 }, scene, true);
    const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 128, 128);
    const g = round ? ctx.createRadialGradient(64, 64, 0, 64, 64, 64) : ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "#fff"); g.addColorStop(round ? 0.18 : 0.3, round ? "#8a8a8a" : "#777"); g.addColorStop(round ? 0.5 : 0.75, "#1c1c1c"); g.addColorStop(1, "#000");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    texture.update();
    return texture;
}
/** Toile de fond : ciel dégradé (haut, milieu, horizon), loin derrière le décor. low : hauteur de l'horizon. */
export function backdrop(parent:TransformNode, colors:[string, string, string], z:number, w:number, h:number, low:number):void {
    const texture = new DynamicTexture("memory.backdrop.tex", { width:8, height:256 }, scene, false);
    const ctx = texture.getContext() as unknown as CanvasRenderingContext2D, g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, colors[0]); g.addColorStop(0.55, colors[1]); g.addColorStop(1 - low / h, colors[2]); g.addColorStop(1, colors[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 256);
    texture.update();
    const material = new StandardMaterial("memory.backdrop", scene);
    material.disableLighting = true; material.fogEnabled = false; material.emissiveTexture = texture; material.backFaceCulling = false;
    const mesh = MeshBuilder.CreatePlane("memory.backdrop", { width:w, height:h }, scene);
    mesh.material = material; mesh.parent = parent; mesh.position.set(0, h / 2 - 2, z); mesh.isPickable = false;
}
/** Ligne de crêtes découpée sur le ciel, à la distance `far` ; along : "x" (devant ou derrière) ou "z" (vue par une vitre). */
export function ridge(parent:TransformNode, along:"x" | "z", far:number, low:number, height:number, color:string, width = 460):void {
    const layer = Math.abs(far), rand = seededRandom(Math.round(layer * 10)), steps = 110;
    const top = Array.from({ length:steps }, (_, i) => {
        const at = (i / (steps - 1) - 0.5) * width, y = low + height * (0.45 + 0.35 * Math.abs(Math.sin(i * 0.17 + layer)) + 0.12 * Math.abs(Math.sin(i * 0.53 + layer))) + rand() * height * 0.03;
        return along === "x" ? new Vector3(at, y, far) : new Vector3(far, y, at);
    });
    const mesh = MeshBuilder.CreateRibbon("memory.ridge", { pathArray:[top, top.map(p => new Vector3(p.x, low - 30, p.z))], sideOrientation:Mesh.DOUBLESIDE }, scene);
    const material = new StandardMaterial("memory.ridge", scene);
    material.disableLighting = true; material.fogEnabled = false; material.emissiveColor = Color3.FromHexString(color);
    mesh.material = material; mesh.parent = parent; mesh.isPickable = false;
}
let roundGlow:DynamicTexture | null = null, longGlow:DynamicTexture | null = null;
function additive(name:string, color:string, level:number, texture:DynamicTexture):StandardMaterial { // S'ajoute à l'image, ne cache rien
    const material = new StandardMaterial(`memory.${name}`, scene);
    material.disableLighting   = true;
    material.diffuseColor      = Color3.Black();
    material.alphaMode         = Constants.ALPHA_ADD;
    material.backFaceCulling   = false;
    material.disableDepthWrite = true;
    material.fogEnabled        = false;
    material.emissiveColor     = hex(color).scale(level);
    // La forme vient de la transparence : couleur unie x dégradé
    material.opacityTexture    = texture;
    texture.getAlphaFromRGB    = true;
    return material;
}
/** Halo autour d'une source de lumière, toujours tourné vers la caméra. */
export function halo(parent:TransformNode, at:Vector3, size:number, color:string, level = 0.8):Mesh {
    roundGlow ??= gradient("halo.tex", true);
    const mesh = MeshBuilder.CreatePlane("memory.halo", { size }, scene);
    mesh.material = additive("halo", color, level, roundGlow);
    mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
    mesh.parent = parent; mesh.position.copyFrom(at); mesh.isPickable = false;
    return mesh;
}
/** Faisceau visible dans l'air (poussière, brume) : cinq cônes emboîtés, du plus large au plus étroit. Leurs
    lumières s'ajoutent : dense au centre, presque rien au bord, donc aucune arête visible. */
export function beam(parent:TransformNode, from:Vector3, to:Vector3, start:number, end:number, color:string, level = 0.35):void {
    for (const k of [1, 0.82, 0.64, 0.46, 0.28]) cone(parent, from, to, start * k, end * k, color, level / 5);
}
function cone(parent:TransformNode, from:Vector3, to:Vector3, start:number, end:number, color:string, level:number):void {
    longGlow ??= gradient("beam.tex", false);
    const axis = to.subtract(from), length = axis.length();
    const mesh = MeshBuilder.CreateCylinder("memory.beam", { height:length, diameterTop:start * 2, diameterBottom:end * 2, tessellation:48, cap:Mesh.NO_CAP }, scene);
    const material = additive("beam", color, level, longGlow);
    material.opacityFresnelParameters = new FresnelParameters({ bias:0, power:1.6, leftColor:Color3.Black(), rightColor:Color3.White() });
    mesh.material = material;
    mesh.parent = parent; mesh.isPickable = false;
    mesh.position.copyFrom(from.add(axis.scale(0.5)));
    mesh.rotationQuaternion = new Quaternion();
    Quaternion.FromUnitVectorsToRef(Vector3.Down(), axis.normalize(), mesh.rotationQuaternion); // Le haut du cylindre est à la source
}

/* ===================== LA RAME 8847 : le dessin du jeu (rame.ts), plancher ramené à y = 0 ===================== */
/** Intérieur de la voiture 6, celle où le joueur est monté. */
export function carriage(kit:Kit, options:{ broken?:() => number, skip?:(row:number, side:number) => boolean, dark?:boolean } = {}):void {
    kit.at(0, -WAGON.FLOOR_Y, 0, 0, () => drawCar(kit, { interior:true, seats:true, doors:true, lamp:options.dark ? undefined : M.tube, broken:options.broken, skip:options.skip }));
}
export function carriagePlates(parent:TransformNode, screen:string, glow = 0.3, seats = true):void {
    drawPlates(node("plates", parent, 0, -WAGON.FLOOR_Y, 0), "memory", { screen, glow, seats });
}
/** Phares allumés, au nez de la cabine (repère de drawCar). */
export function headlamps(kit:Kit, sides = [-1, 1]):void {
    for (const s of sides) kit.cylinder(M.lamp, 0.2, 0.2, 0.02, s * HEADLAMP.x, HEADLAMP.y, HEADLAMP.z + 0.01, 24, Math.PI / 2);
}
/** Tôle froissée : tout ce qui dépasse `from` recule et se tord (choc frontal). */
export function crumple(meshes:Mesh[], from:number, depth:number):void {
    for (const mesh of meshes) {
        const p = mesh.getVerticesData("position")!, n = new Float32Array(p.length);
        for (let i = 0; i < p.length; i += 3) {
            const t = Math.max(0, p[i + 2] - from) / (NOSE - from);
            if( !t ) continue;
            // Plis réguliers + hasard propre à chaque endroit (deux sommets confondus restent confondus)
            const fold = Math.sin(p[i] * 7.1 + p[i + 1] * 5.3) * 0.5 + Math.sin(p[i + 1] * 11 + p[i + 2] * 3) * 0.3;
            p[i + 2] -= depth * t * t * (0.75 + 0.45 * fold + 0.25 * (p[i] / WAGON.HALF_WIDTH));
            p[i]     += t * (0.16 * fold + 0.14);
            p[i + 1] += t * (0.12 * Math.sin(p[i] * 4 + p[i + 2] * 5) - 0.1);
        }
        VertexData.ComputeNormals(p, mesh.getIndices()!, n);
        mesh.setVerticesData("position", p); mesh.setVerticesData("normal", n);
    }
}

/* ===================== CAMÉRA, PROJECTEURS ET RENDU ===================== */
let studio:{ camera:UniversalCamera, pipeline:DefaultRenderingPipeline, key:SpotLight, fill:PointLight, accent:PointLight, shadows:ShadowGenerator } | null = null;

// Créés au premier souvenir : le démarrage du jeu n'en paie pas le prix
function openStudio() {
    if( studio ) return studio;
    const camera = new UniversalCamera("memory.camera", ORIGIN.clone(), scene);
    camera.inputs.clear();
    camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
    camera.minZ = 0.05;
    camera.maxZ = 700;
    const key = new SpotLight("memory.key", ORIGIN.clone(), Vector3.Down(), 1.2, 1.2, scene);
    const fill = new PointLight("memory.fill", ORIGIN.clone(), scene), accent = new PointLight("memory.accent", ORIGIN.clone(), scene);
    fill.range = accent.range = 16;
    fill.specular = accent.specular = new Color3(0.25, 0.25, 0.25);
    for (const lamp of [key, fill, accent]) restrictLightToZones(lamp, ["memory"]);
    const shadows = new ShadowGenerator(1024, key);
    shadows.usePercentageCloserFiltering = true; // Bords d'ombre adoucis
    shadows.bias = 0.0006; shadows.normalBias = 0.012;
    key.shadowMinZ = 0.3; key.shadowMaxZ = 30;
    const pipeline = new DefaultRenderingPipeline("memory.pipeline", true, scene, [camera]);
    pipeline.fxaaEnabled = true;
    pipeline.imageProcessingEnabled = true;
    pipeline.bloomEnabled = true; pipeline.bloomThreshold = 0.62; pipeline.bloomWeight = 0.55; pipeline.bloomKernel = 72; pipeline.bloomScale = 0.5;
    pipeline.grainEnabled = true; pipeline.grain.intensity = 9; pipeline.grain.animated = !calm;
    pipeline.chromaticAberrationEnabled = true; pipeline.chromaticAberration.aberrationAmount = 22; pipeline.chromaticAberration.radialIntensity = 1;
    pipeline.depthOfFieldEnabled = true;
    pipeline.depthOfFieldBlurLevel = DepthOfFieldEffectBlurLevel.Medium;
    pipeline.depthOfField.focalLength = 60;
    scene.enableDepthRenderer(camera).useOnlyInActiveCamera = true; // Ne coûte rien pendant le jeu
    return studio = { camera, pipeline, key, fill, accent, shadows };
}

let saved:{ sky:Color3, ground:Color3, fog:Color3, density:number, clear:Color4, contrast:number, vignette:number, camera:Camera | null } | null = null;
let stage:Stage | null = null;

function aim(lamp:PointLight, source:Lamp):void {
    ORIGIN.addToRef(source.at, lamp.position);
    lamp.diffuse.copyFrom(hex(source.color));
    lamp.intensity = source.power;
}
/* Entrer dans une scène ou en sortir change plusieurs réglages d'image d'un coup : ils sont groupés (quietly,
   base.ts), puis signalés une seule fois à chaque objet. */
function grouped<T>(change:() => T):T {
    const image = scene.imageProcessingConfiguration, state = () => [image.contrast, image.vignetteWeight, image.applyByPostProcess].join(), before = state();
    const result = quietly(change);
    if( before !== state() ) for (const mesh of scene.meshes) for (const part of mesh.subMeshes ?? []) for (const wrapper of part._drawWrappers) {
        const defines = wrapper?.defines;
        if( defines && typeof defines !== "string" ) defines.markAsImageProcessingDirty();
    }
    return result;
}
export const enterStage = (set:MemorySet):Stage => grouped(() => open(set));
export const leaveStage = ():void => grouped(close);
function open(set:MemorySet):Stage {
    const s = openStudio(), image = scene.imageProcessingConfiguration;
    if( !saved ) saved = { sky:ambient.diffuse.clone(), ground:ambient.groundColor.clone(), fog:scene.fogColor.clone(), density:scene.fogDensity, clear:scene.clearColor.clone(), contrast:image.contrast, vignette:image.vignetteWeight, camera:scene.activeCamera };
    mood.staged = true;
    set.root.setEnabled(true);
    const to = set.key.to ?? Vector3.Zero();
    ORIGIN.addToRef(set.key.at, s.key.position);
    s.key.direction.copyFrom(to.subtract(set.key.at).normalize());
    s.key.angle = set.key.angle ?? 1.2; s.key.innerAngle = s.key.angle * 0.55; s.key.exponent = 1;
    s.key.diffuse.copyFrom(hex(set.key.color)); s.key.intensity = set.key.power;
    aim(s.fill, set.fill); aim(s.accent, set.accent);
    // Seuls les objets pleins de la scène portent une ombre
    s.shadows.getShadowMap()!.renderList = set.root.getChildMeshes().filter(m => m.isEnabled() && m.material && m.material.alpha === 1 && !(m.material as StandardMaterial).disableLighting);
    ambient.diffuse.copyFrom(hex(set.sky)); ambient.groundColor.copyFrom(hex(set.ground));
    scene.fogColor.copyFrom(hex(set.fog)); scene.fogDensity = set.density;
    scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
    image.contrast = set.contrast ?? 1.35;
    image.vignetteWeight = 3.4;
    s.camera.fov = set.fov ?? 1.05;
    s.pipeline.depthOfField.fStop = set.stop ?? 2;
    for (const lamp of [s.key, s.fill, s.accent]) lamp.setEnabled(true);
    scene.activeCamera = s.camera;
    return stage = { key:s.key, fill:s.fill, accent:s.accent, set, camera:s.camera };
}
/** La scène est-elle prête à être montrée (matières compilées) ? Le noir tient jusque-là. */
export function stageReady():boolean {
    return !!stage && stage.set.root.getChildMeshes().every(m => !m.isEnabled() || m.isReady(true));
}
const along = (points:Vector3[], k:number):Vector3 => { // Position le long d'un trajet, sans à-coup
    const last = points.length - 1, at = Math.min(last - 1e-6, k * last), i = Math.floor(at), t = at - i;
    return last < 1 ? points[0] : Vector3.CatmullRom(points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(last, i + 2)], t);
};
/** À appeler à chaque image, APRÈS les réglages de la gare (atmosphere.ts) qu'elle remplace. */
export function renderStage(time:number, k:number):void {
    if( !stage || !studio ) return;
    const { set, camera } = stage, ease = calm ? 0.5 : 0.12 * k + 0.88 * k * k * (3 - 2 * k);
    sun.intensity = 0;
    ambient.intensity = set.ambient;
    const image = scene.imageProcessingConfiguration;
    if( image.exposure !== set.exposure ) quietly(() => { image.exposure = set.exposure; });
    stage.key.intensity = set.key.power; stage.fill.intensity = set.fill.power; stage.accent.intensity = set.accent.power;
    set.update?.(time, k, stage);
    camera.position.copyFrom(along(set.camera, ease)).addInPlace(ORIGIN);
    if( !calm ) camera.position.addInPlaceFromFloats(Math.sin(time * 0.7) * 0.006, Math.sin(time * 1.1) * 0.005, 0); // Caméra portée, à peine
    camera.setTarget(along(set.look, ease).add(ORIGIN));
    const subject = (typeof set.subject === "function" ? set.subject(k) : set.subject).add(ORIGIN);
    studio.pipeline.depthOfField.focusDistance = Vector3.Distance(camera.position, subject) * 1000; // En millimètres
}
function close():void {
    if( stage ) stage.set.root.setEnabled(false);
    mood.staged = false;
    stage = null;
    if( !studio || !saved ) return;
    for (const lamp of [studio.key, studio.fill, studio.accent]) lamp.setEnabled(false);
    ambient.diffuse.copyFrom(saved.sky); ambient.groundColor.copyFrom(saved.ground);
    scene.fogColor.copyFrom(saved.fog); scene.fogDensity = saved.density; scene.clearColor.copyFrom(saved.clear);
    scene.imageProcessingConfiguration.contrast = saved.contrast;
    scene.imageProcessingConfiguration.vignetteWeight = saved.vignette;
    scene.activeCamera = saved.camera;
    saved = null;
}
