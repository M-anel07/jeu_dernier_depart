import { Color3, DirectionalLight, MeshBuilder, Scalar, StandardMaterial, Vector3 } from "@babylonjs/core";
import { scene, light } from "../base.ts";
import { hooksRenderLoop } from "../controls/refresh.ts";
import { sun, sunDisk, skyMaterial } from "../atmosphere.ts";
import { ATMOSPHERE, DAY_NIGHT } from "../config.ts";

/*
    Cycle jour/nuit : le soleil tourne autour de la scène, et l'ambiance
    (ciel, lumières, brouillard) passe progressivement du jour à la nuit.
 */

// Configurations
const {
    CYCLE_DURATION, START_PHASE, NIGHT_SKY_LEVEL, NIGHT_SUN_INTENSITY, NIGHT_AMBIENT, NIGHT_FOG_COLOR,
    MOON_COLOR, MOON_INTENSITY, MOON_DISK_SIZE, MOON_DISK_GLOW
} = DAY_NIGHT;
const { SUN_DIR, SUN_DISTANCE, SUN_INTENSITY, AMBIENT_INTENSITY, FOG_COLOR } = ATMOSPHERE;

/* TRAJECTOIRE DU SOLEIL */
// Axe horizontal vers lequel le soleil se couche (le même que dans atmosphere.ts)
const horizon = new Vector3(-SUN_DIR.x, 0, -SUN_DIR.z).normalize();
const up      = Vector3.Up();

/* LUNE */
// Lumière directionnelle froide et bleutée, opposée au soleil
const moon = new DirectionalLight("daynight.moon", Vector3.Down(), scene);
moon.diffuse   = MOON_COLOR;
moon.specular  = MOON_COLOR;
moon.intensity = 0;
// Disque visible dans le ciel
const moonMaterial = new StandardMaterial("daynight.moonMaterial", scene);
moonMaterial.disableLighting = true;
moonMaterial.emissiveColor   = MOON_DISK_GLOW;
moonMaterial.fogEnabled      = false;
const moonDisk = MeshBuilder.CreateSphere("daynight.moonDisk", { diameter: MOON_DISK_SIZE }, scene);
moonDisk.material   = moonMaterial;
moonDisk.isPickable = false;

// Couleur du brouillard : copie modifiée sur place (évite de réassigner des propriétés de la scène à chaque image)
scene.fogColor = FOG_COLOR.clone();

// Phase du cycle, entre 0 et 1 (1 = un cycle terminé)
let phase = START_PHASE;

/* MISE À JOUR À CHAQUE IMAGE */
hooksRenderLoop.set('daynight.update', (dt:number) => {
    // 1. Avancement : un cycle dure CYCLE_DURATION secondes
    phase = (phase + dt / CYCLE_DURATION) % 1;

    // 2. Position du soleil : un cercle entre l'horizon et le zénith
    const angle     = -2 * Math.PI * phase;
    const elevation = Math.sin(angle); // 1 = midi, 0 = horizon, -1 = minuit
    const position  = horizon.scale(Math.cos(angle)).add(up.scale(elevation));
    sunDisk.position.copyFrom(position.scale(SUN_DISTANCE));
    sunDisk.setEnabled(elevation > -0.05);   // Caché quand il passe sous l'horizon
    sun.direction.copyFrom(position.scale(-1)); // Les rayons vont vers le sol

    // La lune est à l'opposé du soleil
    moonDisk.position.copyFrom(position.scale(-SUN_DISTANCE));
    moonDisk.setEnabled(elevation < 0.05);
    moon.direction.copyFrom(position); // Les rayons vont vers le sol quand le soleil est sous l'horizon

    // 3. Facteur de jour : 0 = nuit, 1 = jour, avec une transition douce autour de l'horizon
    const day = Scalar.SmoothStep(0, 1, Scalar.Clamp((elevation + 0.2) / 0.5, 0, 1));

    // 4. Ambiance : on mélange les valeurs de nuit et de jour avec ce facteur
    sun.intensity   = Scalar.Lerp(NIGHT_SUN_INTENSITY, SUN_INTENSITY, day);
    moon.intensity  = MOON_INTENSITY * (1 - day);
    light.intensity = Scalar.Lerp(NIGHT_AMBIENT, AMBIENT_INTENSITY, day);
    skyMaterial.emissiveTexture!.level = Scalar.Lerp(NIGHT_SKY_LEVEL, 1, day);

    Color3.LerpToRef(NIGHT_FOG_COLOR, FOG_COLOR, day, scene.fogColor);
    scene.clearColor.set(scene.fogColor.r, scene.fogColor.g, scene.fogColor.b, 1);
});
