// src/wagon/wind.ts
import { Color3, Color4, MeshBuilder, ParticleSystem, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { STATION } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { createMaterial, MATERIALS, seededRandom } from "./materials.ts";
import { particlesTexture } from "./particles.ts";
import { playerRoot } from "./player.ts";
import { playGust, setAmbience } from "./audio.ts";
import { mood } from "./night.ts";
import { addToZones } from "./zones.ts";

/*
    Coups de vent nocturnes : poussière en suspension, papiers qui glissent sur le quai et
    petites enseignes suspendues qui se balancent. Une rafale dure quelques secondes ;
    sa force suit une demi-sinusoïde (elle monte puis retombe en douceur).
*/

export const wind = { strength:0 }; // 0 = air calme, 1 = rafale au maximum

/* POUSSIÈRE en suspension autour du joueur */
const motes = new Vector3(); // Position de l'émetteur, mise à jour à chaque image
const dust  = new ParticleSystem("wind.dust", 700, scene);
dust.particleTexture = particlesTexture;
dust.emitter         = motes;
dust.minEmitBox      = new Vector3(-9, 0, -9);
dust.maxEmitBox      = new Vector3(9, 4, 9);
dust.color1          = new Color4(0.85, 0.88, 1, 0.6);
dust.color2          = new Color4(0.7, 0.72, 0.8, 0.45);
dust.colorDead       = new Color4(0.6, 0.6, 0.65, 0);
dust.minSize         = 0.03; // Grains bien visibles dans les faisceaux des néons
dust.maxSize         = 0.09;
dust.minLifeTime     = 2;
dust.maxLifeTime     = 4;
dust.emitRate        = 110;
dust.direction1      = new Vector3(-0.15, -0.05, -0.15);
dust.direction2      = new Vector3(0.15, 0.1, 0.15);
dust.blendMode       = ParticleSystem.BLENDMODE_STANDARD;
dust.start();

/* PAPIERS au sol : un modèle, des instances */
const paper = createMaterial("wind.paper", { color:new Color3(0.55, 0.55, 0.5) });
const paperModel = MeshBuilder.CreateBox("wind.paperModel", { width:0.21, height:0.004, depth:0.3 }, scene);
paperModel.material  = paper;
paperModel.isVisible = false;
addToZones(paperModel, ["quai"]);
const rand = seededRandom(1303);
const FLOOR = STATION.PLATFORM.HEIGHT + 0.015;
const papers = Array.from({ length:26 }, (_, i) => {
    const sheet = paperModel.createInstance(`wind.paper.${i}`);
    sheet.position.set(3.3 + rand() * 6.8, FLOOR, -38 + rand() * 66);
    sheet.rotation.y = rand() * Math.PI * 2;
    sheet.isPickable = false;
    return { sheet, speed:0.5 + rand(), phase:rand() * 6 };
});

/* ENSEIGNES suspendues sous les bras des néons : un pivot en haut, une plaque qui pend */
const signModel = MeshBuilder.CreateBox("wind.hangingModel", { width:0.7, height:0.35, depth:0.04 }, scene);
signModel.material  = MATERIALS.steelPlain;
signModel.isVisible = false;
addToZones(signModel, ["quai"]);
const hanging = [-28, -10, 8, 24].map((z, i) => {
    const sign = signModel.createInstance(`wind.hanging.${i}`);
    sign.position.set(7.4, 4.7, z);
    sign.setPivotPoint(new Vector3(0, 0.55, 0)); // Rotation autour du point d'accroche
    sign.isPickable = false;
    return sign;
});

/* RAFALES */
let time = 0, wait = 6, gust = 0, duration = 0;
hooksRenderLoop.set("wind.gust", (dt:number) => {
    time += dt;
    if( duration > 0 ) {
        gust += dt;
        wind.strength = Math.sin(Math.PI * Math.min(gust / duration, 1));
        if( gust >= duration ) {
            duration = 0;
            wind.strength = 0;
            wait = 7 + Math.random() * 10;
        }
    } else {
        wait -= dt;
        if( wait <= 0 ) {
            gust = 0;
            duration = 2.5 + Math.random() * 2;
            playGust();
        }
    }
    const s = wind.strength;
    motes.copyFrom(playerRoot.getAbsolutePosition());
    dust.emitRate = 60 + 220 * s;
    dust.gravity.set(1.2 * s, 0, 3.5 * s); // La rafale pousse la poussière vers le nord-est
    // Les papiers glissent et frémissent, puis reviennent à l'autre bout du quai
    for (const p of papers) {
        const flutter = Math.sin(time * 11 + p.phase) * s;
        p.sheet.position.z += p.speed * s * 3 * dt;
        p.sheet.position.y = FLOOR + Math.abs(flutter) * 0.12;
        p.sheet.rotation.x = flutter * 0.5;
        p.sheet.rotation.y += p.speed * s * dt * 2;
        if( p.sheet.position.z > 29 ) p.sheet.position.z = -38;
    }
    // Balancement : petite brise permanente la nuit + grand mouvement pendant la rafale
    hanging.forEach((sign, i) => {
        sign.rotation.x = Math.sin(time * 2.3 + i) * (0.03 + 0.35 * s);
    });
    setAmbience(mood.power, s);
});
