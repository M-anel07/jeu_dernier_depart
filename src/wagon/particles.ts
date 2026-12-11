// src/wagon/particles.ts
import { DynamicTexture, Mesh, ParticleSystem, Vector3 } from "@babylonjs/core";
import { PARTICLES, RAILS, WAGON } from "./config.ts";
import { scene } from "./base.ts";
import { wagonRoot } from "./wagon.ts";

// Configurations
const { BOGIE_OFFSET } = WAGON;
const { GAUGE } = RAILS;
const { TEXTURE_SIZE, EMITTER_Y, SPARKS, DUST } = PARTICLES;

// Texture : un disque flou dessiné dans un canvas, pas besoin d'image externe
export const particlesTexture = new DynamicTexture("particles.texture", TEXTURE_SIZE, scene); // ajout de export pour pouvoir l'utiliser dans porte_particule.ts
const ctx              = particlesTexture.getContext();
const half             = TEXTURE_SIZE / 2;
const gradient         = ctx.createRadialGradient(half, half, 0, half, half, half);
gradient.addColorStop(0, "rgba(255,255,255,1)");
gradient.addColorStop(1, "rgba(255,255,255,0)");
ctx.fillStyle = gradient;
ctx.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
particlesTexture.update();

/* HELPERS */
// Génération d'un émetteur de particules (ou système de particules)
function createEmitter(name: string,side:number):Mesh {
    const emitter    = new Mesh(name, scene);
    emitter.parent   = wagonRoot;
    emitter.position = new Vector3(side * GAUGE, EMITTER_Y + 0.08, -BOGIE_OFFSET); // Contact roue / rail
    return emitter;
}
// Étincelles
function createSparks(side: number): ParticleSystem {
    const system           = new ParticleSystem(`particles.sparks.${side}`, SPARKS.CAPACITY, scene);
    system.particleTexture = particlesTexture;
    system.emitter         = createEmitter(`particles.sparks.emitter.${side}`, side);

    system.minEmitBox = new Vector3(-SPARKS.EMIT_BOX, 0, -SPARKS.EMIT_BOX);
    system.maxEmitBox = new Vector3(SPARKS.EMIT_BOX, 0, SPARKS.EMIT_BOX);

    system.color1    = SPARKS.COLOR1;
    system.color2    = SPARKS.COLOR2;
    system.colorDead = SPARKS.COLOR_DEAD;
    system.minSize   = SPARKS.SIZE_MIN;
    system.maxSize   = SPARKS.SIZE_MAX;

    system.minLifeTime = SPARKS.LIFE_MIN;
    system.maxLifeTime = SPARKS.LIFE_MAX;
    system.emitRate    = SPARKS.EMIT_RATE;

    // Projetées vers l'arrière et vers le haut, avec un peu de dispersion latérale
    system.direction1   = SPARKS.DIRECTION1;
    system.direction2   = SPARKS.DIRECTION2;
    system.minEmitPower = SPARKS.POWER_MIN;
    system.maxEmitPower = SPARKS.POWER_MAX;
    system.gravity      = SPARKS.GRAVITY;

    system.blendMode = ParticleSystem.BLENDMODE_ADD; // Effet lumineux
    return system;
}
// Poussière
function createDust(side: number): ParticleSystem {
    const system           = new ParticleSystem(`particles.dust.${side}`, DUST.CAPACITY, scene);
    system.particleTexture = particlesTexture;
    system.emitter         = createEmitter(`particles.dust.emitter.${side}`, side);

    system.minEmitBox = new Vector3(-DUST.EMIT_BOX_X, 0, -DUST.EMIT_BOX_Z);
    system.maxEmitBox = new Vector3(DUST.EMIT_BOX_X, 0, DUST.EMIT_BOX_Z);

    system.color1    = DUST.COLOR1;
    system.color2    = DUST.COLOR2;
    system.colorDead = DUST.COLOR_DEAD;
    system.minSize   = DUST.SIZE_MIN;
    system.maxSize   = DUST.SIZE_MAX;
    system.addSizeGradient(0, DUST.SIZE_START);
    system.addSizeGradient(1, DUST.SIZE_END); // Le nuage grossit en vieillissant

    system.minLifeTime = DUST.LIFE_MIN;
    system.maxLifeTime = DUST.LIFE_MAX;
    system.emitRate    = DUST.EMIT_RATE;

    // Quasi immobile, dérive vers l'arrière et monte légèrement
    system.direction1   = DUST.DIRECTION1;
    system.direction2   = DUST.DIRECTION2;
    system.minEmitPower = DUST.POWER_MIN;
    system.maxEmitPower = DUST.POWER_MAX;
    system.gravity      = DUST.GRAVITY;

    system.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    return system;
}

/* PROCESS */
// Création des systèmes de particules
const systems: ParticleSystem[] = [];
for (const side of [-1, 1]) { // Rail gauche / rail droit
    systems.push(createSparks(side));
    systems.push(createDust(side));
}

/* CONTRÔLES */
// Intensité de la gerbe d'étincelles (particules par seconde)
export function setSparkRate(rate:number):void {
    for (const system of systems) {
        if( system.name.startsWith("particles.sparks") ) system.emitRate = rate;
    }
}
export function startParticles(): void {
    for (const system of systems) {
        if( !system.isStarted() ) system.start();
    }
}
export function stopParticles(): void {
    for (const system of systems) {
        if( system.isStarted() ) system.stop(); // Les particules existantes finissent leur vie
    }
}
