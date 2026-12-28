// src/wagon/jumpscare.ts
import { Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { JUMPSCARE, WAGON } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { isPlaying, shieldPause } from "./controls/mouse.ts";
import { train } from "./game/wagon_onRails.ts";
import { mood } from "./night.ts";
import { GHOST_COLOR, TUNNEL_START_DISTANCE } from "./night_decor.ts";
import { cameraPivot, playerCamera, playerOnBoard, playerRoot } from "./player.ts";
import { createSilhouette } from "./silhouette.ts";
import { isHolding } from "./hands.ts";
import { flashbackActive } from "./flashback.ts";
import { wagonRoot } from "./wagon.ts";
import { playShot } from "./samples.ts";
import { playDoorSlam, playElectricCrack, playMetalHit, playNeonSnap, playScreech, playStinger } from "./audio.ts";

/*
    Deux frayeurs ciblées, chacune UNE SEULE FOIS par partie.
    Elles ne bloquent rien : ni le déplacement, ni le train, ni les interactions.
    La vue reste en première personne comme pendant tout le jeu (rien n'annonce la frayeur), et
    aucun écran d'accueil ou de pause ne peut apparaître (pendant l'effet puis quelques secondes après).

    1. Néon qui claque : pendant la marche vers la rame, à coup sûr (on ne peut pas l'atteindre
       sans passer par là) → éclair, son sec, coupure brève.
    2. Silhouette : dans le tunnel → apparition à la vitre (ou sur la voie), son soudain et
       micro-tremblement de caméra.
*/

const {
    NEON_Z, MIN_GAP, BLACKOUT, RECOVER, FLASH_EXPOSURE, TUNNEL_DEPTH,
    FIGURE_DURATION, SHAKE_DURATION, SHAKE_AMPLITUDE, SHIELD_AFTER,
} = JUMPSCARE;

// Respect du réglage système « réduire les animations » : ni éclair ni tremblement
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const figure = createSilhouette("jumpscare.figure", GHOST_COLOR);
// Position de la silhouette dans le repère du wagon. On ne la PARENTE PAS au wagon : un plan
// « billboard » enfant d'un parent tourné est mal placé par Babylon (invisible dans les virages).
const figureLocal = new Vector3();
function followWagon():void {
    Vector3.TransformCoordinatesToRef(figureLocal, wagonRoot.getWorldMatrix(), figure.position);
}
let neonDone = false, figureDone = false;
let cooldown = 0;                     // Temps avant qu'une autre frayeur soit possible
let neonTime = -1, figureTime = -1;   // Chronomètres des effets (−1 = inactif)

/* DÉCLENCHEMENTS */
// Le voyageur, à pied et avant le départ, vient de passer sous le néon du bout du quai
function walkingToTrain():boolean {
    return !playerOnBoard && train.state === "idle" && playerRoot.getAbsolutePosition().z > NEON_Z
        && playerRoot.getAbsolutePosition().x > 2; // Sur le quai, pas dans le village
}

// Place la silhouette juste derrière la paroi que le joueur regarde : on prolonge son regard
// (repère local du wagon) jusqu'au premier mur, puis un peu au-delà. Elle est donc dans le champ.
function showFigure():void {
    const yaw = playerRoot.rotation.y;
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const { x, z } = playerRoot.position;
    const HW = WAGON.HALF_WIDTH, HL = WAGON.LENGTH / 2;
    // Distance jusqu'à la paroi latérale et jusqu'à la cloison d'extrémité visées
    const toSide = Math.abs(dx) > 1e-3 ? (Math.sign(dx) * HW - x) / dx : Infinity;
    const toEnd  = Math.abs(dz) > 1e-3 ? (Math.sign(dz) * HL - z) / dz : Infinity;
    if( toSide < toEnd ) {
        figureLocal.set(Math.sign(dx) * (HW + 0.4), 2.2, z + dz * toSide);
    } else {
        // La cloison a un montant plein au centre : on vise la vitre la plus proche du regard
        let px = x + dx * toEnd;
        if( Math.abs(px) < 1 ) px = px >= 0 ? 1 : -1;
        figureLocal.set(px, 2.2, Math.sign(dz) * (HL + 0.5));
    }
    cameraPivot.rotation.x *= 0.2; // Le regard revient presque à l'horizontale
    followWagon();
    figure.setEnabled(true);
}

// Début commun aux deux frayeurs : interdiction de l'écran de pause
function beginScare(duration:number):void {
    shieldPause(duration + SHIELD_AFTER);
    cooldown = MIN_GAP;
}

hooksRenderLoop.set("jumpscare", (dt:number) => {
    if( !isPlaying() ) return;
    cooldown -= dt;
    if( isHolding() ) cooldown = Math.max(cooldown, 1); // Pas de frayeur pendant la lecture
    if( flashbackActive() ) cooldown = Math.max(cooldown, 2); // Ni pendant un souvenir (flashback.ts)

    if( !neonDone && cooldown <= 0 && walkingToTrain() ) {
        neonDone = true;
        neonTime = 0;
        beginScare(RECOVER);
        if( !playShot("neon", 0.9, 2.5) ) playNeonSnap(); // Fichier neon_claque.mp3, sinon claquement synthétisé
        playElectricCrack();
        window.setTimeout(() => playDoorSlam(), 450); // Une porte claque dans le noir
    }
    if( !figureDone && cooldown <= 0 && playerOnBoard && train.state === "moving"
        && train.distance > TUNNEL_START_DISTANCE + TUNNEL_DEPTH ) {
        figureDone = true;
        figureTime = 0;
        beginScare(SHAKE_DURATION);
        showFigure();
        playStinger();
        playScreech();
        playMetalHit();
    }

    /* Déroulé du néon : éclair (80 ms) → noir → à-coups de rallumage → normal */
    if( neonTime >= 0 ) {
        neonTime += dt;
        mood.flash = !calm && neonTime < 0.08 ? FLASH_EXPOSURE : 1;
        if( neonTime < 0.08 )           mood.power = 1;
        else if( neonTime < BLACKOUT )  mood.power = 0.03;
        else if( neonTime < RECOVER )   mood.power = Math.sin(neonTime * 38) > 0 ? 0.8 : 0.1;
        else {
            mood.power = 1;
            neonTime = -1;
        }
    }
});

/* Silhouette et tremblement : observateur direct, pour s'effacer même hors jeu */
scene.onBeforeRenderObservable.add(() => {
    if( figureTime < 0 ) return;
    figureTime += scene.getEngine().getDeltaTime() / 1000;
    followWagon(); // Elle accompagne le train pendant sa courte apparition
    if( figureTime > FIGURE_DURATION ) figure.setEnabled(false);
    const left = Math.max(0, 1 - figureTime / SHAKE_DURATION); // Amplitude qui décroît
    const amplitude = calm ? 0 : SHAKE_AMPLITUDE * left;
    // La caméra est enfant du pivot des yeux : sa position locale est nulle hors tremblement
    playerCamera.position.set((Math.random() - 0.5) * amplitude, (Math.random() - 0.5) * amplitude, 0);
    if( figureTime > Math.max(SHAKE_DURATION, FIGURE_DURATION) ) {
        figureTime = -1;
        playerCamera.position.setAll(0);
    }
});
