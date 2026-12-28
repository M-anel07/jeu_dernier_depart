// src/wagon/base.ts
import { Engine, HemisphericLight, HighlightLayer, Scene, StandardMaterial, Vector3 } from "@babylonjs/core";
import { DEBUG, LIGHTS, PALETTE } from "./config.ts";

/*
    Socle du jeu : moteur, scène, lumière ambiante et calque de surbrillance.
    Tous les autres modules importent `scene` depuis ce fichier.
*/

/* MOTEUR */
// Zone de rendu déclarée dans index.html
const canvas = document.querySelector<HTMLCanvasElement>('#renderCanvas');
// Moteur 3D : anti-crénelage activé, tampon « stencil » activé (requis par le HighlightLayer)
const engine = new Engine(canvas, true, { stencil: true, preserveDrawingBuffer: false });

/* SCÈNE */
export const scene = new Scene(engine);
// Pendant la construction, chaque réglage (brouillard, lumière...) ferait revérifier tous les matériaux de
// tous les meshes : on suspend ce mécanisme, et main.ts le rétablit une fois la gare entière créée.
scene.blockMaterialDirtyMechanism = true;
// Collisions : utilisées par le déplacement du joueur (moveWithCollisions) contre les murs et le quai
scene.collisionsEnabled = true;
// Le matériau par défaut (meshes sans matériau) doit lui aussi recevoir toutes les lumières de la gare,
// sinon Babylon n'en prend que 4 et certains néons « disparaissent » sur ces objets.
const defaultMaterial = scene.defaultMaterial as StandardMaterial;
defaultMaterial.maxSimultaneousLights = LIGHTS.MAX_PER_MATERIAL;
// Couleur par défaut : gris acier mat au lieu du blanc pur de Babylon. Sous les néons, un objet blanc
// sature à l'écran et attire l'œil (rails et levier provisoires du cours, remplacés aux étapes 3 et 4).
defaultMaterial.diffuseColor  = PALETTE.ACIER.add(PALETTE.BETON).scale(0.5); // Mi-chemin acier / béton
defaultMaterial.specularColor = PALETTE.BETON.scale(0.35);                    // Reflet discret

/* LUMIÈRE AMBIANTE */
// Lumière hémisphérique : simule la lumière diffuse du ciel nocturne (réglée dans atmosphere.ts)
export const light = new HemisphericLight("light", new Vector3(0, 1, 0), scene);
light.intensity = 0.7;

/* SURBRILLANCE */
// Calque qui dessine un contour lumineux autour des objets interactifs visés
export const highlightLayer = new HighlightLayer("highlight", scene);

/* DEBUG */
// L'inspecteur Babylon pèse plusieurs dizaines de Mo (éditeurs, React…) : il n'est chargé
// (import dynamique) QUE en mode debug. Le jeu normal démarre ainsi beaucoup plus vite.
if( DEBUG ) {
    Promise.all([
        import("@babylonjs/core/Debug/axesViewer"),
        import("@babylonjs/core/Debug/debugLayer"),
        import("@babylonjs/inspector"),
    ]).then(([{ AxesViewer }]) => {
        new AxesViewer(scene, 1);                  // Axes X (rouge), Y (vert), Z (bleu) à l'origine
        scene.debugLayer.show({embedMode:true});   // Inspecteur Babylon intégré
    });
}

/* BOUCLE DE RENDU */
// La caméra FPS est créée dans player.ts. Comme props.ts charge des .glb de façon asynchrone
// (« top-level await »), certains modules peuvent s'exécuter après le premier tour de boucle :
// on ne dessine donc la scène que lorsqu'une caméra active existe (évite l'erreur « No camera defined »).
engine.runRenderLoop(() => {
    if( scene.activeCamera ) scene.render();
});
/* TAILLE DU RENDU */
// La résolution interne du canvas doit suivre sa taille à l'écran (100 % de la fenêtre).
// Dans le build, Vite place le script AVANT la feuille de style : au démarrage, le CSS n'est
// pas encore appliqué et le canvas mesure 300 × 150 px (taille par défaut). Un simple
// engine.resize() au lancement ne suffit donc pas : on observe directement la taille du canvas,
// ce qui couvre aussi le redimensionnement de la fenêtre et le passage en plein écran.
if( canvas ) new ResizeObserver(() => engine.resize()).observe(canvas);
else window.addEventListener("resize", () => engine.resize());

/** RÉGLAGES D'IMAGE SANS GEL. Changer l'exposition, le contraste ou la chaîne d'effets prévient chaque matière, et
    chaque matière relit TOUS les objets de la gare (454 x 3 900) : près d'une seconde figée par réglage. Ce
    mécanisme de Babylon est suspendu le temps du changement ; l'effet d'image, lui, est bien mis à jour. */
export function quietly<T>(change:() => T):T {
    const world = scene as unknown as { _blockMaterialDirtyMechanism:boolean }, already = world._blockMaterialDirtyMechanism;
    world._blockMaterialDirtyMechanism = true;
    try { return change(); } finally { world._blockMaterialDirtyMechanism = already; }
}
