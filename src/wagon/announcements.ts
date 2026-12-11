// src/wagon/announcements.ts
import { isPlaying, shieldPause } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train, type TrainState } from "./game/wagon_onRails.ts";
import { playerOnBoard, playerRoot } from "./player.ts";
import { doorsUnlocked } from "./train_doors.ts";
import { playGlitch, playStationChime } from "./audio.ts";

/*
    Annonces de gare : un carillon, un bandeau de texte et, si le système possède une voix
    française INSTALLÉE SUR LA MACHINE, la même phrase prononcée (synthèse vocale du navigateur,
    aucun fichier son et aucun envoi vers un service en ligne).

    Une annonce, en pleine halle, se détraque : le texte se corrompt, le son bégaie et l'image
    saute. Elle ne bloque rien et n'ouvre aucun écran (la pause est interdite pendant ce temps).
*/

const banner = document.getElementById("announce");

interface Announcement { text:string, duration:number }
const queue:Announcement[] = [];
let remaining = 0; // Temps restant de l'annonce affichée (s)

// Voix française locale uniquement : les voix « en ligne » enverraient le texte à un serveur
function speak(text:string, rate = 0.92):void {
    if( !("speechSynthesis" in window) ) return;
    const voice = speechSynthesis.getVoices().find(v => v.localService && v.lang.toLowerCase().startsWith("fr"));
    if( !voice ) return; // Pas de voix : le carillon et le texte suffisent
    const sentence = new SpeechSynthesisUtterance(text);
    sentence.voice  = voice;
    sentence.lang   = voice.lang;
    sentence.rate   = rate;
    sentence.volume = 0.9;
    speechSynthesis.speak(sentence);
}
function hush():void {
    if( "speechSynthesis" in window ) speechSynthesis.cancel();
}
// En pause, la voix se tait
document.addEventListener("pointerlockchange", () => { if( !isPlaying() ) hush(); });

function announce(text:string):void {
    queue.push({ text, duration:3 + text.length * 0.055 });
}

/* ANNONCE CORROMPUE */
const CLEAR   = "Le train numéro 8847 va par";
const BROKEN  = "Le train numéro ... va parrrrrrtiezjeipzjfizp";
const SYMBOLS = "#%&/<>=*0123456789zjfpxk";
const GLITCH_START = 2.4, GLITCH_END = 5.2; // Instants (s) du début et de la fin du détraquement
const GLITCH_Z = 36;                        // Elle se déclenche à l'entrée de la halle
let glitchTime = -1, glitchDone = false, glitchStep = 0;

// Remplace une partie des caractères par du bruit
function corrupt(text:string, amount:number):string {
    return [...text].map(c => c !== " " && Math.random() < amount ? SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)] : c).join("");
}
function startGlitch():void {
    glitchDone = true;
    glitchTime = 0;
    queue.length = 0;
    remaining = 0;
    hush();
    shieldPause(GLITCH_END + 3);
    playStationChime();
    speak("Le train numéro huit mille huit cent quarante-sept, va parrrrrrrrr", 0.85);
}
function updateGlitch(dt:number):void {
    glitchTime += dt;
    if( !banner ) return;
    if( glitchTime < GLITCH_START ) {
        banner.textContent = CLEAR;
        return;
    }
    // Début du détraquement : la voix est coupée net, le son et l'image sautent
    if( !document.body.classList.contains("glitch") && glitchTime < GLITCH_END ) {
        document.body.classList.add("glitch");
        hush();
        playGlitch();
    }
    // Le texte est réécrit 14 fois par seconde, de plus en plus corrompu
    glitchStep -= dt;
    if( glitchStep <= 0 ) {
        glitchStep = 0.07;
        const progress = (glitchTime - GLITCH_START) / (GLITCH_END - GLITCH_START);
        const length   = Math.floor(CLEAR.length + progress * 2 * (BROKEN.length - CLEAR.length));
        banner.textContent = corrupt(BROKEN.slice(0, length), progress > 0.8 ? (progress - 0.8) * 3 : 0);
    }
    if( glitchTime >= GLITCH_END ) {
        glitchTime = -1;
        document.body.classList.remove("glitch");
        banner.textContent = "";
    }
}

/* DÉCLENCHEMENTS */
const WELCOME_AFTER = 12; // Secondes de jeu avant la première annonce
let played = 0;
let welcomed = false, released = false;
let previous:TrainState = "idle";

hooksRenderLoop.set("announcements", (dt:number) => {
    if( !isPlaying() ) return;
    dt = Math.min(dt, 0.1);
    played += dt;
    const onFootBeforeDeparture = !playerOnBoard && train.state === "idle";

    if( !welcomed && played > WELCOME_AFTER && onFootBeforeDeparture ) {
        welcomed = true;
        announce("Mesdames, messieurs, le train 8847 partira voie 6. Éloignez-vous de la bordure du quai.");
    }
    if( !glitchDone && onFootBeforeDeparture && playerRoot.getAbsolutePosition().z > GLITCH_Z ) startGlitch();
    if( !released && doorsUnlocked() ) {
        released = true;
        announce("Attention au départ. Les portes de la voiture 6 sont ouvertes.");
    }
    if( train.state !== previous ) {
        previous = train.state;
        if( train.state === "departing" ) announce("Attention à la fermeture automatique des portes. Attention au départ.");
        if( train.state === "halted" )    announce("Arrêt au dépôt technique. Veuillez patienter.");
        if( train.state === "arrived" )   announce("Terminus. Tous les voyageurs sont invités à descendre.");
    }

    if( glitchTime >= 0 ) {
        updateGlitch(dt);
        return; // Les annonces suivantes attendent la fin
    }
    remaining -= dt;
    if( remaining > 0 || !banner ) return;
    const next = queue.shift();
    banner.textContent = next?.text ?? "";
    if( !next ) return;
    remaining = next.duration;
    playStationChime();
    speak(next.text);
});
