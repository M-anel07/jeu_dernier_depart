// src/wagon/flashback.ts
import { Camera, UniversalCamera, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PLAYER } from "./config.ts";
import { isPlaying, shieldPause } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { isHolding } from "./hands.ts";
import { isBagOpen } from "./inventory.ts";
import { playerCamera, playerLock } from "./player.ts";
import { accentLight, keyLight, ORIGIN, SETS, type SetId } from "./memory_sets.ts";
import { pendingThoughts, textOf, voiceOf, type Thought } from "./narrative.ts";
import { playVoice, voiceBusy } from "./samples.ts";
import { playBrake, playBreath, playHeartbeat, playMetalHit, playPresence } from "./audio.ts";

/*
    FLASH-BACKS EN 3D : quand le voyageur range une preuve clé, il revit la scène pendant quelques
    secondes. L'écran passe au noir, une seconde caméra filme un vrai décor 3D (memory_sets.ts),
    puis on revient exactement où l'on était.

    - La durée suit la VOIX du souvenir : il ne se termine jamais avant la fin de la réplique.
    - Il ne démarre qu'une fois le document rangé et les pensées en cours terminées : jamais deux
      voix, jamais deux calques.
    - Ni écran d'accueil ni pause ; le voyageur est immobile le temps du souvenir.
    Le même moteur enchaîne les plans de la fin (finale.ts).
*/

export type FlashbackId = "accident" | "freins" | "enfant" | "avertissement" | "place42" | "equipe";

// Un plan : quel décor, quelle réplique, quelle durée minimale, quel titre
export interface Shot { set:SetId, seconds:number, line?:Thought, title?:string, sound?:() => void }

const MEMORIES:Record<FlashbackId, Shot> = {
    accident      :{ set:"accident", seconds:7, line:"memAccident", title:"8 novembre 2024", sound:() => { playBrake(); playMetalHit(0.5); } },
    freins        :{ set:"freins", seconds:7, line:"echoFreins", title:"Voiture 6 - le signalement", sound:() => playBrake() },
    enfant        :{ set:"enfant", seconds:7, line:"echoVitesse", title:"Voiture 6 - 23:46", sound:() => playHeartbeat(0.5) },
    avertissement :{ set:"avertissement", seconds:7, line:"memAlerte", title:"11 mars 2026", sound:() => playPresence() },
    place42       :{ set:"place42", seconds:7, line:"memSeat", title:"Place 42", sound:() => playBreath(0.3) },
    equipe        :{ set:"equipe", seconds:7, line:"memEquipe", title:"L'atelier", sound:() => playPresence() },
};

const FADE = 0.45; // Durée d'un fondu au noir (s)

/* Calques : fondu noir, titre et sous-titre de repli */
function element(id:string):HTMLDivElement {
    const node = document.createElement("div");
    node.id = id;
    node.setAttribute("aria-hidden", "true");
    document.body.appendChild(node);
    return node;
}
const veil    = element("memory-veil");
const heading = element("memory-title");
const line    = element("memory-text");

// Seconde caméra, ajoutée au même post-traitement que la caméra du joueur (atmosphere.ts)
const camera = new UniversalCamera("memory.camera", ORIGIN.clone(), scene);
camera.inputs.clear();
camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
camera.fov     = PLAYER.FOV;
camera.minZ    = 0.05;
let attached = false;

const seen = new Set<FlashbackId>();
const waiting:FlashbackId[] = [];
let shots:Shot[] = [];        // Plans restant à jouer
let shot:Shot | null = null;  // Plan en cours
let time = 0, length = 0;
let inSet = false;            // La caméra filme-t-elle un décor ?
let done:(() => void) | null = null;
let wasFrozen = false;

// Un souvenir est-il à l'écran ? (frayeurs, ombre, annonces et pensées s'effacent)
export function flashbackActive():boolean {
    return shot !== null;
}
export function flashbackWaiting():boolean {
    return waiting.length > 0;
}

// Demande un souvenir (une seule fois par identifiant) ; il attend que le document soit rangé
export function playFlashback(id:FlashbackId):void {
    if( seen.has(id) ) return;
    seen.add(id);
    waiting.push(id);
}

// Enchaîne plusieurs plans (utilisé aussi par la fin du jeu)
export function playShots(list:Shot[], onDone?:() => void):void {
    shots     = [...list];
    done      = onDone ?? null;
    wasFrozen = playerLock.frozen;
    playerLock.frozen = true;
    document.body.classList.add("remembering"); // Masque réticule, rappels et sac
    nextShot();
}

function nextShot():void {
    const previous = shot;
    shot = shots.shift() ?? null;
    time = 0;
    if( !shot ) { finish(previous); return; }
    length = shot.seconds;
    shot.sound?.();
}

// Retour à la vue du joueur
function leaveSet(current:Shot | null):void {
    if( !inSet ) return;
    inSet = false;
    if( current ) SETS[current.set].root.setEnabled(false);
    keyLight.setEnabled(false);
    accentLight.setEnabled(false);
    scene.activeCamera = playerCamera;
}
function finish(previous:Shot | null):void {
    leaveSet(previous);
    heading.textContent = "";
    line.textContent = "";
    document.body.classList.remove("remembering");
    playerLock.frozen = wasFrozen;
    const then = done;
    done = null;
    if( then ) then();
    else veil.style.opacity = "0";
}

function enterSet(current:Shot):void {
    for (const set of Object.values(SETS)) set.root.setEnabled(false);
    const set = SETS[current.set];
    set.root.position.copyFrom(ORIGIN);
    set.root.setEnabled(true);
    keyLight.setEnabled(true);
    accentLight.setEnabled(true);
    keyLight.diffuse.copyFrom(set.colors[0]);
    accentLight.diffuse.copyFrom(set.colors[1]);
    ORIGIN.addToRef(set.keyAt, keyLight.position);
    ORIGIN.addToRef(set.accentAt, accentLight.position);
    if( !attached ) {
        attached = true;
        scene.postProcessRenderPipelineManager.attachCamerasToRenderPipeline("atmosphere.pipeline", camera, true);
    }
    scene.activeCamera = camera;
    inSet = true;
    heading.textContent = current.title ?? "";
    line.textContent = "";
    // La réplique : sa voix allonge le plan si nécessaire ; sinon, sous-titre de repli
    if( current.line ) {
        const spoken = playVoice(voiceOf(current.line), "pensee");
        if( spoken > 0 ) length = Math.max(length, spoken + FADE * 2 + 0.6);
        else {
            line.textContent = textOf(current.line);
            length = Math.max(length, 3 + textOf(current.line).length * 0.05);
        }
    }
}

const from = new Vector3(), target = new Vector3();
hooksRenderLoop.set("flashback", (dt:number) => {
    if( !isPlaying() ) return; // En pause, le souvenir attend
    if( !shot ) {
        // Démarrage d'un souvenir en attente : document rangé, sac fermé, plus aucune voix en cours
        if( waiting.length && !isHolding() && !isBagOpen() && !voiceBusy() && !pendingThoughts() && !playerLock.frozen ) {
            playShots([MEMORIES[waiting.shift()!]]);
        }
        return;
    }
    dt = Math.min(dt, 0.1);
    time += dt;
    shieldPause(2);

    if( !inSet ) {
        veil.style.opacity = Math.min(1, time / FADE).toFixed(3); // La salle s'éteint…
        if( time >= FADE ) { enterSet(shot); time = FADE; }
        return;
    }
    const set = SETS[shot.set];
    const k = Math.min(1, (time - FADE) / Math.max(0.1, length - FADE));
    const ease = k * k * (3 - 2 * k);
    set.update(time, k, keyLight, accentLight);
    Vector3.LerpToRef(set.camera[0], set.camera[1], ease, from);
    Vector3.LerpToRef(set.look[0], set.look[1], ease, target);
    camera.position.copyFrom(from.addInPlace(ORIGIN));
    // Dernier plan de la voiture accidentée : le regard descend sur les jambes puis remonte
    if( shot.set === "wreck" && k > 0.62 ) target.y -= 1.25 * Math.sin(Math.min(1, (k - 0.62) / 0.34) * Math.PI);
    camera.setTarget(target.addInPlace(ORIGIN));

    // Fondu d'entrée puis de sortie
    const out = Math.max(0, (time - (length - FADE)) / FADE);
    veil.style.opacity = Math.min(1, Math.max(out, 1 - (time - FADE) / FADE, 0)).toFixed(3);
    if( time >= length ) {
        const current = shot;
        if( shots.length ) { SETS[current.set].root.setEnabled(false); inSet = false; nextShot(); time = FADE; }
        else { shot = null; finish(current); }
    }
});
