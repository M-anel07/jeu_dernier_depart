// src/wagon/lights.ts
import { Color3, type InstancedMesh, Mesh, MeshBuilder, PointLight, ShadowGenerator, SpotLight, StandardMaterial, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { LIGHTS, PALETTE, STATION } from "./config.ts";
import { MATERIALS } from "./materials.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { wagonRoot } from "./wagon.ts";
import { mood } from "./night.ts";
import { door } from "./door.ts";
import { addToZones, restrictLightToZones } from "./zones.ts";
import { wavering } from "./wavering.ts";

/*
    Sources de lumière de la gare (en plus de la lune et de l'ambiance réglées dans atmosphere.ts) :
      (1) Néons de quai        - PointLight blanches froides ; l'un d'eux grésille aléatoirement
      (2) Phares avant du train - SpotLight avec carte d'ombres (ShadowGenerator)
      (3) Balise rouge d'urgence - PointLight à pulsation sinusoïdale
      (4) Spot d'atelier       - SpotLight chaude dans le dépôt technique
      (5) Veilleuse ambrée     - PointLight de la salle des consignes (arrivée)
      + un éclairage général doux sous la voûte de la halle.
    L'installation est à l'abandon : un néon est affaibli, et la halle, l'atelier et la salle des
    consignes vacillent de temps en temps (jamais si le système demande de réduire les animations).

    Chaque lumière locale est limitée à sa zone avec restrictLightToZones (voir zones.ts) :
    une surface ne calcule jamais plus de 8 lumières, ce que toutes les cartes graphiques acceptent.
    Les supports des lampes (mâts, abat-jour…) sont rangés dans la zone qu'ils occupent.
*/

const { NEON, HALL, HEADLIGHTS, BEACON, WORKSHOP, ARRIVAL, WAGON:CABIN } = LIGHTS;
const H      = STATION.PLATFORM.HEIGHT; // Niveau du quai
const MAST_X = STATION.PLATFORM.MAST_X; // Alignement des mâts (près du mur du fond)

/* ========================================================================== */
/* (1) NÉONS DE QUAI                                                           */
/* ========================================================================== */
// Modèles des luminaires : mât, bras, boîtier, tube lumineux (instanciés pour chaque néon)
const mastHeight = NEON.Y + 0.2 - H;   // Le mât monte jusqu'au bras, juste au-dessus du boîtier
const mastModel  = MeshBuilder.CreateCylinder("neon.mast", { diameter:0.16, height:mastHeight, tessellation:10 }, scene);
mastModel.material        = MATERIALS.steelPlain;
mastModel.checkCollisions = true;  // Le joueur contourne les mâts
mastModel.isVisible       = false; // Le modèle n'est pas affiché, seules ses instances le sont
const armLength  = MAST_X - NEON.X + 0.2; // Le bras va du mât jusqu'au-dessus du néon
const armModel   = MeshBuilder.CreateBox("neon.arm", { width:armLength, height:0.08, depth:0.08 }, scene);
armModel.material  = MATERIALS.steelPlain;
armModel.isVisible = false;
const housingModel = MeshBuilder.CreateBox("neon.housing", { width:0.26, height:0.08, depth:NEON.TUBE_LENGTH + 0.1 }, scene);
housingModel.material  = MATERIALS.steelPlain;
housingModel.isVisible = false;
const tubeModel  = MeshBuilder.CreateBox("neon.tube", { width:0.18, height:0.07, depth:NEON.TUBE_LENGTH }, scene);
tubeModel.material   = MATERIALS.neonTube;
tubeModel.isVisible  = false;
tubeModel.isPickable = false;
// Les supports sont sur le quai (ranger le modèle suffit : ses instances utilisent ses lumières).
// Le tube, émissif, n'a pas besoin d'éclairage.
for (const model of [mastModel, armModel, housingModel]) addToZones(model, ["quai"]);

// Le néon affaibli a lui aussi son matériau : son tube brille nettement moins que les autres
const tiredMaterial = MATERIALS.neonTube.clone("mat.neonTube.tired") as StandardMaterial;

// Le néon défectueux a son PROPRE matériau (une instance partage forcément celui de son modèle)
const faultyMaterial = MATERIALS.neonTube.clone("mat.neonTube.faulty") as StandardMaterial;
const NEON_EMISSIVE  = PALETTE.NEON.scale(NEON.EMISSIVE_BOOST);

export const neonLights:PointLight[] = [];
let faultyTube:Mesh | null = null;
let faultyLight:PointLight | null = null;

NEON.Z_LIST.forEach((z, i) => {
    // Structure (instances)
    const mast = mastModel.createInstance(`neon.mast.${i}`);
    mast.position.set(MAST_X, H + mastHeight / 2, z);
    const arm = armModel.createInstance(`neon.arm.${i}`);
    arm.position.set((NEON.X + MAST_X) / 2, NEON.Y + 0.12, z); // Milieu entre le néon et le mât
    const housing = housingModel.createInstance(`neon.housing.${i}`);
    housing.position.set(NEON.X, NEON.Y + 0.04, z);
    // Tube lumineux : instance normale, ou clone indépendant pour le néon défectueux
    let tube:Mesh | InstancedMesh;
    if( i === NEON.FAULTY_INDEX || i === NEON.TIRED_INDEX ) {
        const clone = tubeModel.clone(`neon.tube.${i}`);
        clone.isVisible = true;
        clone.material  = i === NEON.FAULTY_INDEX ? faultyMaterial : tiredMaterial;
        if( i === NEON.FAULTY_INDEX ) faultyTube = clone;
        tube = clone;
    } else {
        tube = tubeModel.createInstance(`neon.tube.${i}`);
    }
    tube.position.set(NEON.X, NEON.Y - 0.02, z);

    // Lumière ponctuelle juste sous le tube
    const light = new PointLight(`neon.light.${i}`, new Vector3(NEON.X, NEON.Y - 0.15, z), scene);
    light.diffuse   = NEON.COLOR;
    light.specular  = NEON.COLOR.scale(0.4);
    light.intensity = NEON.INTENSITY;
    light.range     = NEON.RANGE;
    // Zone : le quai (+ la halle pour le néon placé à son entrée). « true » : les néons éclairent
    // aussi les objets rangés nulle part (wagon, levier…), qui démarrent la partie sur le quai.
    restrictLightToZones(light, i === NEON.HALL_INDEX ? ["quai", "hall"] : ["quai"], true);
    neonLights.push(light);
    if( i === NEON.FAULTY_INDEX ) faultyLight = light;
});

/* Grésillement du néon défectueux.
   Machine à deux états :
   - « stable » : légère vibration (bourdonnement 50 Hz perçu comme un frémissement de ±3 %) ;
     au bout d'un délai aléatoire (2 à 7 s), on passe en « panne » ;
   - « panne » : pendant 0.3 à 1.4 s, le tube s'allume / s'éteint par à-coups irréguliers
     (toutes les 30 à 110 ms), parfois à mi-puissance, puis revient à l'état stable. */
let glitching   = false;
let stateTimer  = 2 + Math.random() * 3;  // Temps restant avant le changement d'état
let flickTimer  = 0;                      // Temps restant avant le prochain à-coup
let flickLevel  = 1;                      // Niveau de luminosité courant (0 à 1)
hooksRenderLoop.set("lights.neonFlicker", (dt:number) => {
    if( !faultyLight || !faultyTube ) return;
    stateTimer -= dt;
    if( stateTimer <= 0 ) {
        glitching  = !glitching;
        stateTimer = glitching ? 0.3 + Math.random() * 1.1 : 2 + Math.random() * 5;
        flickLevel = 1;
    }
    if( glitching ) {
        flickTimer -= dt;
        if( flickTimer <= 0 ) {
            flickTimer = 0.03 + Math.random() * 0.08;
            const r    = Math.random();
            flickLevel = r < 0.45 ? 0.02 : r < 0.7 ? 0.35 + Math.random() * 0.3 : 1; // éteint / faible / plein
        }
    } else {
        flickLevel = 0.97 + Math.random() * 0.06;
    }
    faultyLight.intensity = NEON.INTENSITY * flickLevel * mood.power;
    faultyMaterial.emissiveColor.copyFrom(NEON_EMISSIVE).scaleInPlace(flickLevel * mood.power);
});

/* ========================================================================== */
/* ÉCLAIRAGE GÉNÉRAL DE LA HALLE                                               */
/* ========================================================================== */
// Grosse suspension industrielle sous la voûte
const hallShade = MeshBuilder.CreateCylinder("hall.lamp.shade", { diameterTop:0.3, diameterBottom:1.4, height:0.6, tessellation:20 }, scene);
hallShade.position = HALL.POSITION.add(new Vector3(0, 0.45, 0));
hallShade.material = MATERIALS.steelPlain;
const hallBulb = MeshBuilder.CreateDisc("hall.lamp.bulb", { radius:0.6, tessellation:20 }, scene);
hallBulb.position   = HALL.POSITION.add(new Vector3(0, 0.14, 0));
hallBulb.rotation.x = -Math.PI / 2; // Le disque regarde vers le bas
hallBulb.material   = MATERIALS.neonTube;
export const hallLight = new PointLight("hall.light", HALL.POSITION.clone(), scene);
hallLight.diffuse   = HALL.COLOR;
hallLight.specular  = HALL.COLOR.scale(0.3);
hallLight.intensity = HALL.INTENSITY;
hallLight.range     = HALL.RANGE;
addToZones(hallShade, ["hall"]);
restrictLightToZones(hallLight, ["hall"]);

/* ========================================================================== */
/* (2) PHARES AVANT DU TRAIN (avec ombres)                                     */
/* ========================================================================== */
// La lumière est l'enfant du wagon : elle le suit automatiquement sur les rails (parenting).
export const headlight = new SpotLight("train.headlight",
    HEADLIGHTS.OFFSET.clone(), HEADLIGHTS.DIRECTION.clone().normalize(),
    HEADLIGHTS.ANGLE, HEADLIGHTS.EXPONENT, scene);
headlight.parent    = wagonRoot;
headlight.diffuse   = HEADLIGHTS.COLOR;
headlight.specular  = HEADLIGHTS.COLOR;
headlight.intensity = HEADLIGHTS.INTENSITY;
headlight.range     = HEADLIGHTS.RANGE;
// Optiques visibles des phares (deux petits disques émissifs à l'avant du wagon)
for (const side of [-1, 1]) {
    const lens = MeshBuilder.CreateDisc(`train.headlight.lens.${side}`, { radius:0.07, tessellation:16 }, scene);
    lens.parent   = wagonRoot;
    lens.position = HEADLIGHTS.OFFSET.add(new Vector3(side * 1.1, 0, 0));
    lens.rotation.y = Math.PI;  // Le disque regarde vers l'avant (+Z)
    lens.material = MATERIALS.neonTube;
}
/* Générateur d'ombres : Babylon dessine la scène vue depuis le phare dans une texture
   de profondeur (shadow map). Un pixel est dans l'ombre s'il est plus loin du phare que
   ce que la texture a enregistré. Le filtrage PCF adoucit le bord des ombres.
   Les objets qui PROJETTENT une ombre sont ajoutés avec headlightShadows.addShadowCaster(mesh). */
export const headlightShadows = new ShadowGenerator(HEADLIGHTS.SHADOW_MAP, headlight);
headlightShadows.usePercentageCloserFiltering = true;
headlightShadows.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
headlightShadows.bias = 0.0008;
headlightShadows.normalBias = 0.02;

/* ========================================================================== */
/* (3) BALISE ROUGE D'URGENCE                                                  */
/* ========================================================================== */
// Socle + dôme rouge émissif, au-dessus du passage nord de la halle
const beaconBase = MeshBuilder.CreateCylinder("beacon.base", { diameter:0.3, height:0.12, tessellation:16 }, scene);
beaconBase.position = BEACON.POSITION.add(new Vector3(0, -0.12, 0));
beaconBase.material = MATERIALS.steelPlain;
const beaconMaterial = new StandardMaterial("mat.beacon", scene);
beaconMaterial.diffuseColor    = Color3.Black();
beaconMaterial.disableLighting = true;
const beaconDome = MeshBuilder.CreateSphere("beacon.dome", { diameter:0.26, slice:0.5, segments:12 }, scene);
beaconDome.position = BEACON.POSITION.add(new Vector3(0, -0.06, 0));
beaconDome.material = beaconMaterial;
export const beaconLight = new PointLight("beacon.light", BEACON.POSITION.add(new Vector3(0, -0.3, -0.3)), scene);
beaconLight.diffuse  = BEACON.COLOR;
beaconLight.specular = BEACON.COLOR;
beaconLight.range    = BEACON.RANGE;
addToZones(beaconBase, ["hall"]);
restrictLightToZones(beaconLight, ["hall"]); // Elle surplombe le passage nord de la halle
/* Pulsation : sin² donne une montée/descente douce, toujours positive.
   pulse = sin²(π · f · t) varie entre 0 et 1, f fois par seconde.
   On garde un plancher de 8 % pour que la balise ne s'éteigne jamais complètement. */
let beaconTime = 0;
hooksRenderLoop.set("lights.beaconPulse", (dt:number) => {
    beaconTime += dt;
    const s     = Math.sin(Math.PI * BEACON.PULSE_HZ * beaconTime);
    const pulse = 0.08 + 0.92 * s * s;
    beaconLight.intensity = BEACON.INTENSITY * pulse * mood.power;
    beaconMaterial.emissiveColor.copyFrom(BEACON.COLOR).scaleInPlace((0.4 + 2.2 * pulse) * mood.power);
});

/* ========================================================================== */
/* (4) SPOT D'ATELIER (dépôt technique)                                        */
/* ========================================================================== */
// Abat-jour conique en tôle + ampoule émissive, suspendus sous la toiture
const shade = MeshBuilder.CreateCylinder("workshop.shade", { diameterTop:0.12, diameterBottom:0.7, height:0.4, tessellation:16 }, scene);
shade.position = WORKSHOP.POSITION.add(new Vector3(0, 0.2, 0));
shade.material = MATERIALS.steelPlain;
const bulb = MeshBuilder.CreateSphere("workshop.bulb", { diameter:0.16, segments:8 }, scene);
bulb.position = WORKSHOP.POSITION.clone();
bulb.material = MATERIALS.amberLamp;
// Câble : du haut de l'abat-jour (y + 0.4) jusqu'à la toiture
const cableBottom = WORKSHOP.POSITION.y + 0.4;
const cable = MeshBuilder.CreateCylinder("workshop.cable", { diameter:0.02, height:STATION.DEPOT.HEIGHT - cableBottom, tessellation:4 }, scene);
cable.position = new Vector3(WORKSHOP.POSITION.x, (STATION.DEPOT.HEIGHT + cableBottom) / 2, WORKSHOP.POSITION.z);
cable.material = MATERIALS.steelPlain;
export const workshopLight = new SpotLight("workshop.light", WORKSHOP.POSITION.clone(),
    WORKSHOP.DIRECTION.clone().normalize(), WORKSHOP.ANGLE, WORKSHOP.EXPONENT, scene);
workshopLight.diffuse   = WORKSHOP.COLOR;
workshopLight.specular  = WORKSHOP.COLOR.scale(0.5);
workshopLight.intensity = WORKSHOP.INTENSITY;
workshopLight.range     = WORKSHOP.RANGE;
for (const mesh of [shade, cable]) addToZones(mesh, ["depot"]);
restrictLightToZones(workshopLight, ["depot"]);

/* ========================================================================== */
/* (5) VEILLEUSE AMBRÉE DE LA SALLE DES CONSIGNES                              */
/* ========================================================================== */
// Hublot grillagé fixé au mur est, au-dessus du quai d'arrivée
const cage = MeshBuilder.CreateBox("arrival.lamp", { width:0.12, height:0.22, depth:0.32 }, scene);
cage.position = ARRIVAL.POSITION.add(new Vector3(STATION.ARRIVAL.X_MAX - ARRIVAL.POSITION.x - 0.06, 0, 0));
cage.material = MATERIALS.amberLamp;
export const arrivalLight = new PointLight("arrival.light", ARRIVAL.POSITION.clone(), scene);
arrivalLight.diffuse   = ARRIVAL.COLOR;
arrivalLight.specular  = ARRIVAL.COLOR.scale(0.3);
arrivalLight.intensity = ARRIVAL.INTENSITY;
arrivalLight.range     = ARRIVAL.RANGE;
restrictLightToZones(arrivalLight, ["arrival"]);

/* ========================================================================== */
/* PLAFONNIER DU WAGON                                                         */
/* ========================================================================== */
// Enfant du wagon : il éclaire l'habitacle et le personnage tout au long du trajet
export const cabinLight = new PointLight("train.cabinLight", CABIN.POSITION.clone(), scene);
cabinLight.parent   = wagonRoot;
cabinLight.diffuse  = CABIN.COLOR;
cabinLight.specular = CABIN.COLOR.scale(0.3);
cabinLight.range    = CABIN.RANGE;
restrictLightToZones(cabinLight, ["wagon"]);
// Les phares projettent l'ombre de la grille de sécurité
headlightShadows.addShadowCaster(door);

/* ========================================================================== */
/* BASCULE JOUR → NUIT ET COUPURES DE COURANT                                  */
/* ========================================================================== */
// Matériaux émissifs partagés : on mémorise leur couleur d'origine pour la faire varier
const glowing = [MATERIALS.neonTube, MATERIALS.amberLamp, MATERIALS.exitGreen]
    .map(material => ({ material, base:material.emissiveColor.clone() }));

// Un vacillement indépendant par installation fatiguée
const tiredNeon = wavering(1.5, 4), hallPower = wavering(5, 11, 0.65) /* creux léger : la halle reste lisible */, workshopPower = wavering(3, 8), arrivalPower = wavering(2, 6);

hooksRenderLoop.set("lights.mood", (dt:number) => {
    const { power } = mood;
    const tired = NEON.TIRED_LEVEL * tiredNeon(dt);
    neonLights.forEach((light, i) => {
        if( i !== NEON.FAULTY_INDEX ) light.intensity = NEON.INTENSITY * power * (i === NEON.TIRED_INDEX ? tired : 1);
    });
    tiredMaterial.emissiveColor.copyFrom(NEON_EMISSIVE).scaleInPlace(tired * power);
    hallLight.intensity     = HALL.INTENSITY * power * hallPower(dt);
    headlight.intensity     = HEADLIGHTS.INTENSITY * power;
    workshopLight.intensity = WORKSHOP.INTENSITY * power * workshopPower(dt);
    arrivalLight.intensity  = ARRIVAL.INTENSITY * power * arrivalPower(dt);
    cabinLight.intensity    = CABIN.INTENSITY * power;
    for (const { material, base } of glowing) base.scaleToRef(power, material.emissiveColor);
});
