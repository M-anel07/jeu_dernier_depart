// src/wagon/atmosphere.ts
import {
    Color4, DefaultRenderingPipeline, DirectionalLight, DynamicTexture,
    ImageProcessingConfiguration, Mesh, MeshBuilder, Scene, StandardMaterial
} from "@babylonjs/core";
import { scene, light, quietly } from "./base.ts";
import { ATMOSPHERE } from "./config.ts";
import { seededRandom } from "./materials.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { mood } from "./night.ts";

/*
    Ambiance de la gare, de nuit du début à la fin : ciel étoilé voilé par la ville, lune basse
    (en haut à gauche au départ), lumière ambiante généreuse, brouillard exponentiel léger et
    post-traitement « caméra de nuit » adouci : on doit lire la gare, pas deviner un écran noir.
*/

// Configurations
const {
    SKY_SIZE, SKY_COLORS, STAR_COUNT, SUN_DISTANCE, SUN_DIR, SUN_COLOR, SUN_INTENSITY, SUN_DISK_SIZE, SUN_DISK_GLOW,
    AMBIENT_SKY, AMBIENT_GROUND, AMBIENT_INTENSITY, FOG_COLOR, FOG_DENSITY,
    EXPOSURE, CONTRAST, BLOOM_THRESHOLD, BLOOM_WEIGHT, BLOOM_KERNEL, BLOOM_SCALE,
    VIGNETTE_WEIGHT, GRAIN_INTENSITY, ABERRATION,
} = ATMOSPHERE;

/* ========================================================================== */
/* CIEL                                                                        */
/* ========================================================================== */
// Texture du dôme en projection « latitude / longitude » : x = direction (0 → 360°),
// y = hauteur (haut de l'image = zénith, milieu = horizon, bas = sous l'horizon).
// 2048 px de large : une étoile d'un pixel reste fine à l'écran (au lieu d'une tache floue).
const SKY_W = 2048, SKY_H = 1024;
const skyTexture  = new DynamicTexture("atmosphere.skyTexture", { width:SKY_W, height:SKY_H }, scene, true);
const skyCtx      = skyTexture.getContext() as unknown as CanvasRenderingContext2D;
const skyGradient = skyCtx.createLinearGradient(0, 0, 0, SKY_H);
skyGradient.addColorStop(0,    SKY_COLORS[0]); // Zénith
skyGradient.addColorStop(0.2,  SKY_COLORS[1]);
skyGradient.addColorStop(0.35, SKY_COLORS[2]);
skyGradient.addColorStop(0.45, SKY_COLORS[3]);
skyGradient.addColorStop(0.5,  SKY_COLORS[4]); // Horizon (halo orangé-bleu de la ville)
skyGradient.addColorStop(0.5,  FOG_COLOR.toHexString()); // Sous l'horizon : couleur du brouillard
skyGradient.addColorStop(1,    FOG_COLOR.toHexString());
skyCtx.fillStyle = skyGradient;
skyCtx.fillRect(0, 0, SKY_W, SKY_H);

/* Étoiles : rares et pâles (pollution lumineuse urbaine).
   Hauteur angulaire e tirée pour une répartition régulière sur la voûte céleste :
   sin(e) uniforme → e = asin(u). L'exposant 0.7 sur u favorise un peu le zénith.
   Ligne de l'image : y = (0.5 − e / π) × SKY_H (e = 0 → horizon au milieu, e = π/2 → haut).
   Près de l'horizon, le halo de la ville les efface (opacité réduite progressivement). */
const rand = seededRandom(8847);
const DEG  = Math.PI / 180;
for (let i = 0; i < STAR_COUNT; i++) {
    const elevation = Math.asin(Math.pow(rand(), 0.7));
    if( elevation < 6 * DEG ) continue;                       // Noyées dans le halo urbain
    const y    = (0.5 - elevation / Math.PI) * SKY_H;
    const fade = Math.min(1, (elevation - 6 * DEG) / (20 * DEG)); // 0 à 6°, 1 au-delà de 26°
    skyCtx.globalAlpha = (0.18 + rand() * 0.5) * fade;
    skyCtx.fillStyle   = rand() < 0.15 ? "#c7d2fe" : "#f1f5f9"; // Quelques étoiles bleutées
    skyCtx.fillRect(rand() * SKY_W, y, rand() < 0.06 ? 2 : 1, 1);
}
/* Détails du ciel. Le bord gauche et le bord droit de l'image se rejoignent derrière le dôme :
   chaque tache est dessinée trois fois (x − largeur, x, x + largeur) pour éviter toute couture. */
function cloudSpot(x:number, y:number, rx:number, ry:number, rgb:string, alpha:number):void {
    for (const shift of [-SKY_W, 0, SKY_W]) {
        skyCtx.save();
        skyCtx.translate(x + shift, y);
        skyCtx.scale(rx, ry); // Un disque dégradé étiré devient une masse allongée
        const g = skyCtx.createRadialGradient(0, 0, 0, 0, 0, 1);
        g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        skyCtx.fillStyle = g;
        skyCtx.fillRect(-1, -1, 2, 2);
        skyCtx.restore();
    }
}
skyCtx.globalAlpha = 1;
// Voie lactée très pâle : une bande oblique de petites taches
for (let i = 0; i < 70; i++) {
    const x = rand() * SKY_W;
    const y = SKY_H * (0.17 + 0.09 * Math.sin((x / SKY_W) * Math.PI * 2)) + (rand() - 0.5) * 60;
    cloudSpot(x, y, 40 + rand() * 80, 12 + rand() * 24, "148, 170, 214", 0.05);
}
// Dernière lueur du crépuscule au ras des crêtes
for (let i = 0; i < 14; i++) {
    cloudSpot(rand() * SKY_W, SKY_H * 0.5, 120 + rand() * 200, 40 + rand() * 50, "150, 92, 150", 0.12 + rand() * 0.1);
}
// Nuages de nuit : longues bandes sombres, puis un liseré clair sur leur dessus (lune)
for (let i = 0; i < 46; i++) {
    const x = rand() * SKY_W, y = SKY_H * (0.27 + rand() * 0.18);
    const rx = 70 + rand() * 190, ry = 8 + rand() * 18;
    cloudSpot(x, y - ry * 0.5, rx * 0.8, ry * 0.6, "142, 128, 190", 0.2);
    cloudSpot(x, y, rx, ry, "24, 24, 52", 0.5);
}
// Quelques étoiles plus brillantes, avec un petit halo
for (let i = 0; i < 18; i++) {
    const x = rand() * SKY_W, y = SKY_H * (0.2 + rand() * 0.2); // Loin du zénith, qui les étirerait
    cloudSpot(x, y, 6, 6, "199, 210, 254", 0.35);
    skyCtx.fillStyle = "#f8fafc";
    skyCtx.fillRect(x, y, 2, 2);
}
// update(false) : on n'inverse PAS l'image. Sur la sphère de Babylon, le pôle haut a v = 0,
// qui correspond à la première ligne envoyée au GPU : le haut du canvas (zénith) arrive bien en haut.
// (Avec l'inversion par défaut, le ciel était à l'envers : le dégradé de l'horizon au zénith.)
skyTexture.update(false);

// Dôme : une grande sphère vue de l'intérieur, qui suit la caméra
export const skyMaterial = new StandardMaterial("atmosphere.skyMaterial", scene);
skyMaterial.backFaceCulling = false;      // On voit l'intérieur de la sphère
skyMaterial.disableLighting = true;       // Le ciel produit sa propre lumière
skyMaterial.emissiveTexture = skyTexture; // La texture du ciel est émissive
skyMaterial.fogEnabled      = false;      // Le brouillard ne doit pas effacer le ciel
const sky = MeshBuilder.CreateSphere("atmosphere.sky", { diameter:SKY_SIZE, segments:24 }, scene);
sky.material         = skyMaterial;
sky.infiniteDistance = true;               // Reste centré sur la caméra (inatteignable)
sky.isPickable       = false;

/* ========================================================================== */
/* LUNE                                                                        */
/* ========================================================================== */
// Lumière directionnelle froide (l'export garde le nom `sun` pour la compatibilité des autres modules)
export const sun = new DirectionalLight("atmosphere.moon", SUN_DIR, scene);
sun.diffuse   = SUN_COLOR.clone();
sun.specular  = SUN_COLOR.scale(0.5);
sun.intensity = SUN_INTENSITY;

/* Disque lunaire : un panneau carré toujours tourné vers la caméra (billboard), avec une
   texture dessinée en dégradé radial : disque pâle au bord adouci + halo très léger qui
   s'efface jusqu'au bord du panneau. Le contour n'est donc jamais net ni « baveux ». */
const MOON_PX   = 256;          // Résolution de la texture
const MOON_C    = MOON_PX / 2;  // Centre
const MOON_DISK = 0.25;         // Rayon du disque / demi-largeur du panneau (disque ≈ 1/4 du panneau)
const moonTexture = new DynamicTexture("atmosphere.moonTexture", { width:MOON_PX, height:MOON_PX }, scene, true);
moonTexture.hasAlpha = true;
const moonCtx = moonTexture.getContext() as unknown as CanvasRenderingContext2D;
moonCtx.clearRect(0, 0, MOON_PX, MOON_PX); // Fond transparent
// Dégradé radial du centre (0) au bord du panneau (1) : opacité forte dans le disque, puis halo
const moonGradient = moonCtx.createRadialGradient(MOON_C, MOON_C, 0, MOON_C, MOON_C, MOON_C);
moonGradient.addColorStop(0,                "rgba(238, 242, 255, 1)");
moonGradient.addColorStop(MOON_DISK * 0.86, "rgba(226, 233, 252, 1)");
moonGradient.addColorStop(MOON_DISK,        "rgba(190, 205, 240, 0.55)"); // Bord du disque (limbe adouci)
moonGradient.addColorStop(MOON_DISK * 1.25, "rgba(150, 172, 228, 0.16)");
moonGradient.addColorStop(0.6,              "rgba(120, 145, 215, 0.05)"); // Halo dans la brume
moonGradient.addColorStop(1,                "rgba(100, 125, 200, 0)");
moonCtx.fillStyle = moonGradient;
moonCtx.fillRect(0, 0, MOON_PX, MOON_PX);
// « Mers » lunaires : quelques taches grises dans le disque, pour qu'il ne soit pas un rond uni
const moonRand = seededRandom(42);
moonCtx.fillStyle = "rgba(150, 160, 185, 0.22)";
for (let i = 0; i < 6; i++) {
    const angle  = moonRand() * Math.PI * 2;
    const dist   = moonRand() * MOON_DISK * 0.55 * MOON_C;   // Reste à l'intérieur du disque
    const radius = (0.05 + moonRand() * 0.07) * MOON_C;
    moonCtx.beginPath();
    moonCtx.arc(MOON_C + Math.cos(angle) * dist, MOON_C + Math.sin(angle) * dist, radius, 0, Math.PI * 2);
    moonCtx.fill();
}
moonTexture.update(false);

const moonMaterial = new StandardMaterial("atmosphere.moonMaterial", scene);
moonMaterial.disableLighting = true;        // Aucun calcul d'éclairage : la lune brille seule
moonMaterial.emissiveTexture = moonTexture; // Couleur = texture…
moonMaterial.opacityTexture  = moonTexture; // …et transparence = canal alpha de la même texture
moonMaterial.fogEnabled      = false;       // Visible à travers le brouillard (elle est « au ciel »)
// Niveau d'émission : le cœur dépasse à peine le seuil du bloom → halo fin, pas de tache qui bave
moonTexture.level = SUN_DISK_GLOW;

// Le panneau est placé à l'opposé de la direction des rayons (−SUN_DIR × distance),
// c'est-à-dire là d'où vient la lumière : en haut à gauche de l'image au départ.
export const sunDisk = MeshBuilder.CreatePlane("atmosphere.moonDisk", { size:SUN_DISK_SIZE }, scene);
sunDisk.material         = moonMaterial;
sunDisk.position         = SUN_DIR.scale(-SUN_DISTANCE);
sunDisk.billboardMode    = Mesh.BILLBOARDMODE_ALL; // Toujours face à la caméra
sunDisk.infiniteDistance = true;                    // Toujours « à l'infini », comme le ciel
sunDisk.isPickable       = false;

/* ========================================================================== */
/* LUMIÈRE AMBIANTE                                                            */
/* ========================================================================== */
// Bleu froid venant du ciel, bleu-gris sombre venant du sol : toute la géométrie reste lisible
// dans l'ombre (murs, quai, sol), sans casser l'ambiance nocturne.
light.diffuse     = AMBIENT_SKY.clone();
light.groundColor = AMBIENT_GROUND.clone();
light.specular    = AMBIENT_GROUND;   // Quasiment pas de reflets dus à l'ambiance
light.intensity   = AMBIENT_INTENSITY;

/* ========================================================================== */
/* BROUILLARD                                                                  */
/* ========================================================================== */
// Mode EXP2 : visibilité = e^(−(densité × distance)²). Le proche reste net, la cour reste
// lisible depuis le quai, et seul le lointain se fond dans une brume bleu nuit (pas noire).
scene.fogMode    = Scene.FOGMODE_EXP2;
scene.fogColor   = FOG_COLOR;
scene.fogDensity = FOG_DENSITY;
scene.clearColor = new Color4(FOG_COLOR.r, FOG_COLOR.g, FOG_COLOR.b, 1); // Fond = brouillard

/* ========================================================================== */
/* POST-TRAITEMENT                                                             */
/* ========================================================================== */
// Pipeline HDR (true) appliqué à la caméra FPS créée dans player.ts
export const pipeline = new DefaultRenderingPipeline("atmosphere.pipeline", true, scene, scene.cameras);
pipeline.fxaaEnabled = true; // Anti-crénelage : lissage des contours

// Tone mapping ACES : ramène les valeurs lumineuses (> 1) dans l'écran avec une courbe « cinéma »
pipeline.imageProcessingEnabled = true;
pipeline.imageProcessing.toneMappingEnabled = true;
pipeline.imageProcessing.toneMappingType    = ImageProcessingConfiguration.TONEMAPPING_ACES;
pipeline.imageProcessing.exposure           = EXPOSURE;
pipeline.imageProcessing.contrast           = CONTRAST;
// Vignettage léger : assombrit un peu les bords de l'image, concentre le regard au centre
pipeline.imageProcessing.vignetteEnabled    = true;
pipeline.imageProcessing.vignetteWeight     = VIGNETTE_WEIGHT;
pipeline.imageProcessing.vignetteColor      = new Color4(0, 0, 0, 0);
pipeline.imageProcessing.vignetteBlendMode  = ImageProcessingConfiguration.VIGNETTEMODE_MULTIPLY;

// Bloom : halo autour des zones très lumineuses (néons, écrans, balise, lune).
// Seuil élevé + poids faible : seules les vraies sources lumineuses débordent, finement.
pipeline.bloomEnabled   = true;
pipeline.bloomThreshold = BLOOM_THRESHOLD;
pipeline.bloomWeight    = BLOOM_WEIGHT;
pipeline.bloomKernel    = BLOOM_KERNEL;
pipeline.bloomScale     = BLOOM_SCALE;

// Grain animé : texture de pellicule / caméra de surveillance, renforce le côté urbex
pipeline.grainEnabled         = true;
pipeline.grain.intensity      = GRAIN_INTENSITY;
pipeline.grain.animated       = true;
// Légère aberration chromatique sur les bords (optique bon marché)
pipeline.chromaticAberrationEnabled            = true;
pipeline.chromaticAberration.aberrationAmount  = ABERRATION;
pipeline.chromaticAberration.radialIntensity   = 0.8;

/* ========================================================================== */
/* COUPURE DE COURANT ET ÉCLAIR (néon qui claque, voir jumpscare.ts)           */
/* ========================================================================== */
hooksRenderLoop.set("atmosphere.mood", () => {
    // Deux modules qui réécrivent l'exposition à chaque image obligeraient Babylon à revérifier TOUTES les matières
    if( mood.staged ) return;
    sun.intensity = SUN_INTENSITY * mood.power;
    // Pendant une coupure, il reste 20 % d'ambiance : on n'est jamais complètement aveugle
    light.intensity = AMBIENT_INTENSITY * (0.2 + 0.8 * mood.power);
    if( pipeline.imageProcessing.exposure !== EXPOSURE * mood.flash ) quietly(() => { pipeline.imageProcessing.exposure = EXPOSURE * mood.flash; });
});
