// src/wagon/flashback.ts
import { isPlaying, shieldPause } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { isHolding } from "./hands.ts";
import { isBagOpen } from "./inventory.ts";
import { playerLock } from "./player.ts";
import { getSet, type SetId } from "./memory_sets.ts";
import { enterStage, leaveStage, renderStage, stageReady } from "./memory_stage.ts";
import { pendingThoughts, textOf, voiceOf, type Thought } from "./narrative.ts";
import { playVoice, voiceBusy } from "./samples.ts";
import { playBrake, playBreath, playHeartbeat, playMetalHit, playPresence } from "./audio.ts";

/*
    SOUVENIRS EN 3D : quand le voyageur range une preuve clé, il revit la scène pendant quelques
    secondes. Tout devient noir, puis l'image s'ouvre sur un INSTANT ARRÊTÉ (memory_sets.ts) que la
    caméra traverse lentement (memory_stage.ts) : pluie, verre et papiers suspendus en l'air. Deux
    bandes noires de cinéma encadrent l'image ; la date s'inscrit en bas, puis s'efface. On revient
    ensuite exactement où l'on était.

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
    freins        :{ set:"freins", seconds:7, line:"echoFreins", title:"Un matin d'octobre 2024", sound:() => playBrake() },
    enfant        :{ set:"enfant", seconds:7, line:"echoVitesse", title:"8 novembre 2024", sound:() => playHeartbeat(0.5) },
    avertissement :{ set:"avertissement", seconds:7, line:"memAlerte", title:"11 mars 2026", sound:() => playPresence() },
    place42       :{ set:"place42", seconds:7, line:"memSeat", title:"Ce soir", sound:() => playBreath(0.3) },
    equipe        :{ set:"equipe", seconds:7, line:"memEquipe", title:"L'atelier, en février", sound:() => playPresence() },
};

const FADE  = 0.6; // Durée d'un fondu (s)
const TITLE = 3.6; // Durée d'affichage de la date (s)

/* Calques : fondu noir, titre et sous-titre de repli */
function element(id:string):HTMLDivElement {
    const node = document.createElement("div");
    node.id = id;
    node.setAttribute("aria-hidden", "true");
    document.body.appendChild(node);
    return node;
}
element("memory-bars"); // Bandes de cinéma (CSS, classe « remembering »)
const veil    = element("memory-veil");
const heading = element("memory-title");
const line    = element("memory-text");

const seen = new Set<FlashbackId>();
const waiting:FlashbackId[] = [];
let shots:Shot[] = [];        // Plans restant à jouer
let shot:Shot | null = null;  // Plan en cours
let time = 0, length = 0;
let inSet = false;            // La caméra filme-t-elle une scène ?
let held = 0;                 // Temps passé dans le noir à attendre que la scène soit prête (s)
let speaking = false;         // La réplique est-elle lancée ?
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
    shot = shots.shift() ?? null;
    time = 0;
    if( !shot ) { finish(); return; }
    length = shot.seconds;
    shot.sound?.();
}

// Retour à la vue du joueur
function finish():void {
    if( inSet ) leaveStage();
    inSet = false;
    heading.classList.remove("shown");
    line.textContent = "";
    document.body.classList.remove("remembering");
    playerLock.frozen = wasFrozen;
    const then = done;
    done = null;
    if( then ) then();
    else veil.style.opacity = "0";
}

function enterSet(current:Shot):void {
    if( inSet ) leaveStage();
    enterStage(getSet(current.set));
    inSet    = true;
    held     = 0;
    speaking = false;
    line.textContent = "";
    heading.classList.remove("shown");
}
// L'image s'ouvre : date et réplique. La voix allonge le plan si nécessaire ; sinon, sous-titre de repli
function speak(current:Shot):void {
    speaking = true;
    heading.textContent = current.title ?? "";
    heading.classList.toggle("shown", !!current.title);
    if( !current.line ) return;
    const spoken = playVoice(voiceOf(current.line), "pensee");
    if( spoken > 0 ) length = Math.max(length, spoken + FADE * 2 + 0.6);
    else {
        line.textContent = textOf(current.line);
        length = Math.max(length, 3 + textOf(current.line).length * 0.05);
    }
}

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
    shieldPause(2);

    if( !inSet ) {
        time += dt;
        veil.style.opacity = Math.min(1, time / FADE).toFixed(3); // La gare s'éteint…
        if( time >= FADE ) { enterSet(shot); time = FADE; }
        return;
    }
    if( !speaking ) { // Dans le noir : la scène se construit et ses matières se préparent (2,5 s au plus)
        veil.style.opacity = "1";
        renderStage(0, 0);
        held += dt;
        if( held > 0.12 && (stageReady() || held > 2.5) ) speak(shot);
        return;
    }
    time += dt;
    const k = Math.min(1, (time - FADE) / Math.max(0.1, length - FADE));
    renderStage(time - FADE, k);
    if( time > TITLE ) heading.classList.remove("shown");

    // Ouverture puis fermeture au noir
    const out = Math.max(0, (time - (length - FADE)) / FADE);
    veil.style.opacity = Math.min(1, Math.max(out, 1 - (time - FADE) / FADE, 0)).toFixed(3);
    if( time >= length ) {
        if( shots.length ) { nextShot(); enterSet(shot!); time = FADE; }
        else { shot = null; finish(); }
    }
});
