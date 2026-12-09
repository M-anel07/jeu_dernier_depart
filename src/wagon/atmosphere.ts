import {
    Color3, Color4, DefaultRenderingPipeline, DirectionalLight, DynamicTexture,
    ImageProcessingConfiguration, MeshBuilder, Scene, StandardMaterial
} from "@babylonjs/core";
import { scene, light } from "./base.ts";
import { ATMOSPHERE } from "./config.ts";

// Configurations
const {
    SKY_SIZE, SKY_COLORS, SUN_DISTANCE, SUN_DIR, SUN_COLOR, SUN_INTENSITY, SUN_DISK_SIZE, SUN_DISK_GLOW,
    AMBIENT_SKY, AMBIENT_GROUND, AMBIENT_INTENSITY, FOG_COLOR, FOG_DENSITY,
    EXPOSURE, CONTRAST, BLOOM_THRESHOLD, BLOOM_WEIGHT, BLOOM_KERNEL, BLOOM_SCALE
} = ATMOSPHERE;

/* CIEL */
// Texture : un dégradé vertical dessiné dans un canvas (comme pour les particules)
const skyTexture = new DynamicTexture("atmosphere.skyTexture", { width: 4, height: 512 }, scene); // Création d'une texture dynamique
const skyCtx     = skyTexture.getContext(); // Récupération du contexte 2D pour dessiner dans la texture
const skyGradient = skyCtx.createLinearGradient(0, 0, 0, 512); // Dégradé vertical

// Le haut de l'image est le zénith. La moitié basse est le sol, qui reste caché par le décor
skyGradient.addColorStop(0, SKY_COLORS[0]); // Le ciel est bleu au zénith
skyGradient.addColorStop(0.15, SKY_COLORS[1]); // Le ciel devient violet vers l'horizon
skyGradient.addColorStop(0.3, SKY_COLORS[2]);
skyGradient.addColorStop(0.42, SKY_COLORS[3]);
skyGradient.addColorStop(0.5, SKY_COLORS[4]);
skyGradient.addColorStop(0.5, FOG_COLOR.toHexString()); //ajout du brouillard à l'horizon
skyGradient.addColorStop(1, FOG_COLOR.toHexString()); // Le sol est de la couleur du brouillard
skyCtx.fillStyle = skyGradient; // Définition du dégradé comme style de remplissage
skyCtx.fillRect(0, 0, 4, 512); // Remplissage du canvas avec le dégradé
skyTexture.update(); // Mise à jour de la texture dynamique pour qu'elle soit visible dans la scène

// Dôme : une grande sphère vue de l'intérieur, qui suit la caméra
export const skyMaterial = new StandardMaterial("atmosphere.skyMaterial", scene); // Matériau du ciel
skyMaterial.backFaceCulling   = false; // On voit l'intérieur de la sphère
skyMaterial.disableLighting   = true;       // Le ciel produit sa propre lumière
skyMaterial.emissiveTexture   = skyTexture; // La texture du ciel est émissive
skyMaterial.fogEnabled        = false;      // Le brouillard ne doit pas effacer le ciel
const sky = MeshBuilder.CreateSphere("atmosphere.sky", { diameter: SKY_SIZE, segments: 16 }, scene); 
sky.material         = skyMaterial;
sky.infiniteDistance = true;                // Reste centré sur la caméra
sky.isPickable       = false;

/* SOLEIL */
// Lumière directionnelle : rasante et chaude
export const sun = new DirectionalLight("atmosphere.sun", SUN_DIR, scene); // Direction des rayons du soleil
sun.diffuse   = SUN_COLOR; // Couleur du soleil
sun.specular  = SUN_COLOR; // Couleur des reflets du soleil
sun.intensity = SUN_INTENSITY; // Intensité lumineuse du soleil

// Disque visible dans le ciel, dans la direction opposée aux rayons
const sunMaterial = new StandardMaterial("atmosphere.sunMaterial", scene); // Matériau du disque du soleil
sunMaterial.disableLighting = true; // Le disque produit sa propre lumière
sunMaterial.emissiveColor   = SUN_DISK_GLOW; // Couleur du disque du soleil
sunMaterial.fogEnabled      = false; // Le brouillard ne doit pas effacer le disque du soleil
export const sunDisk = MeshBuilder.CreateSphere("atmosphere.sunDisk", { diameter: SUN_DISK_SIZE }, scene); // Disque du soleil
sunDisk.material   = sunMaterial;
sunDisk.position   = SUN_DIR.scale(-SUN_DISTANCE);
sunDisk.isPickable = false;

/* LUMIÈRE AMBIANTE */
// La lumière du ciel (bleu-violet) vient du haut, celle du sol renvoie l'orange
light.diffuse     = AMBIENT_SKY; // Couleur de la lumière ambiante du ciel
light.groundColor = AMBIENT_GROUND; // Couleur de la lumière ambiante du sol
light.specular    = Color3.Black(); // light.specular veut dire que les reflets des objets sont noirs, donc pas de reflets
light.intensity   = AMBIENT_INTENSITY; // Intensité de la lumière ambiante

/* BROUILLARD */
// Estompe le lointain vers la couleur de l'horizon : donne de la profondeur
scene.fogMode    = Scene.FOGMODE_EXP2; // Type de brouillard : exponentiel au carré
scene.fogColor   = FOG_COLOR; // Couleur du brouillard (proche de la couleur de l'horizon)
scene.fogDensity = FOG_DENSITY; // Densité du brouillard : plus c'est grand, plus le brouillard est épais
scene.clearColor = new Color4(FOG_COLOR.r, FOG_COLOR.g, FOG_COLOR.b, 1); // Couleur de fond de la scène : le brouillard est visible même sans objets

/* POST-PROCESSING */

// Ce qui donne le rendu "cinéma" d'Unreal : tone mapping ACES, bloom et anti-crénelage
const pipeline = new DefaultRenderingPipeline("atmosphere.pipeline", true, scene, scene.cameras); // On crée une constante pipeline de rendu par défaut, qui gère le post-processing
pipeline.fxaaEnabled = true; // Anti-crénelage : lissage des contours des objets

// Tone mapping : ramène les valeurs lumineuses (> 1) dans l'écran avec la courbe d'Unreal
pipeline.imageProcessingEnabled = true; // Activation du traitement d'image
pipeline.imageProcessing.toneMappingEnabled = true; // Activation du tone mapping
pipeline.imageProcessing.toneMappingType    = ImageProcessingConfiguration.TONEMAPPING_ACES; // Type de tone mapping : ACES
pipeline.imageProcessing.exposure           = EXPOSURE; // Exposition : plus c'est grand, plus l'image est lumineuse
pipeline.imageProcessing.contrast           = CONTRAST; // Contraste : plus c'est grand, plus les couleurs sont saturées

// Bloom : halo autour des zones très lumineuses (soleil, étincelles)
pipeline.bloomEnabled   = true; // Activation du bloom
pipeline.bloomThreshold = BLOOM_THRESHOLD; // Seuil de luminosité : plus c'est petit, plus le halo est visible
pipeline.bloomWeight    = BLOOM_WEIGHT; // Poids du bloom : plus c'est grand, plus le halo est lumineux
pipeline.bloomKernel    = BLOOM_KERNEL; // Taille du halo : plus c'est grand, plus le halo est flou
pipeline.bloomScale     = BLOOM_SCALE; // Échelle du halo : plus c'est petit, plus le halo est net
