// src/wagon/announcements.ts
import { isPlaying, shieldPause } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train, type TrainState } from "./game/wagon_onRails.ts";
import { playerOnBoard, playerRoot } from "./player.ts";
import { doorsUnlocked } from "./train_doors.ts";
import { playGlitch } from "./audio.ts";
import { playJingle, playVoice, voice, voiceBusy, type VoiceId, type VoiceKind } from "./samples.ts";
import { textOf } from "./narrative.ts";
import { flashbackActive } from "./flashback.ts";
import { waitingForSeat } from "./game/wagon_onRails.ts";

/*
    Annonces de gare : le jingle (public/sons/jingle_sncf.mp3), un sous-titre en bas de l'écran et
    la voix enregistrée (public/audio/gare_*.mp3 sur le quai, train_*.mp3 à bord), filtrée en
    haut-parleur avec la réverbération du quai (samples.ts).

    Texte et voix ne se doublent jamais : quand la voix enregistrée est jouée, AUCUN sous-titre
    n'est affiché (on ne connaît pas mot pour mot le texte du fichier, et l'écran reste léger). Le
    texte ne sert que de repli quand le fichier est absent. Une annonce ne démarre jamais pendant
    une pensée (voice.thinking), et une pensée n'interrompt jamais une annonce.

    Repli si un fichier est absent : carillon synthétisé et sous-titre, sans voix. La synthèse vocale
    du navigateur (speechSynthesis) n'est volontairement PAS utilisée : seules les vraies voix .mp3
    sont jouées.

    Une annonce, en pleine halle, se détraque UNIQUEMENT SUR LA VOIX (gare_glitch.mp3) : la phrase
    bégaie, se répète et se coupe (« va parrrrrrtiezjeipzjfizp »). Sans fichier, seul un bégaiement
    synthétisé (Web Audio) et le sous-titre la remplacent. L'image n'est jamais touchée : aucun effet sur le
    canvas ni sur la page, le bandeau garde son style. Elle ne bloque rien et n'ouvre aucun écran
    (la pause est interdite pendant ce temps).
*/

const banner = document.getElementById("announce");

interface Announcement { text:string, duration:number, voice?:VoiceId, kind?:VoiceKind }
const queue:Announcement[] = [];
let remaining = 0; // Temps restant de l'annonce affichée (s)

// Met une annonce en file : texte du sous-titre, fichier de voix et sorte de haut-parleur (facultatifs)
function announce(text:string, voiceId?:VoiceId, kind:VoiceKind = "gare"):void {
    queue.push({ text, duration:3 + text.length * 0.055, voice:voiceId, kind });
}

/* ANNONCE DONT LA VOIX SE DÉTRAQUE */
const CLEAR   = "Le train numéro 8847 va par";
const BROKEN  = "Le train numéro ... va parrrrrrtiezjeipzjfizp";
let GLITCH_START = 2.4, GLITCH_END = 5.2;  // Instants (s) de la coupure de la voix et de la fin (recalés sur la durée du fichier)
const GLITCH_Z = 36;                        // Elle se déclenche à l'entrée de la halle
let glitchTime = -1, glitchDone = false, glitchCut = false, glitchFile = false;

function startGlitch():void {
    glitchDone = true;
    glitchTime = 0;
    glitchCut  = false;
    queue.length = 0;
    remaining = 0;
    // Voix enregistrée (jingle puis gare_glitch.mp3) : la coupure tombe au milieu de la phrase
    const total = playVoice("gare_glitch", "gare");
    if( total > 0 ) {
        GLITCH_START = total * 0.6;
        GLITCH_END   = total + 0.4;
        glitchFile   = true;
        shieldPause(GLITCH_END + 3);
        return;
    }
    // Repli sans fichier : jingle ou carillon, puis sous-titre et bégaiement synthétisé (pas de voix)
    glitchFile   = false;
    GLITCH_START = 2.4;
    GLITCH_END   = 5.2;
    shieldPause(GLITCH_END + 3);
    playJingle();
}
function updateGlitch(dt:number):void {
    glitchTime += dt;
    if( !banner ) return;
    // Avec le fichier, la voix se détraque seule : aucun texte. Sans fichier (repli), le bandeau
    // affiche la phrase puis sa version corrompue, une seule fois, sans effet visuel.
    if( glitchTime < GLITCH_START ) {
        if( !glitchFile ) banner.textContent = CLEAR;
        return;
    }
    if( !glitchCut ) {
        glitchCut = true;
        if( !glitchFile ) {
            playGlitch(); // Bégaiement synthétisé qui prolonge la voix
            banner.textContent = BROKEN;
        }
    }
    if( glitchTime >= GLITCH_END ) {
        glitchTime = -1;
        banner.textContent = "";
    }
}

/* DÉCLENCHEMENTS */
const WELCOME_AFTER = 12; // Secondes de jeu avant la première annonce
let played = 0;
let welcomed = false, released = false, closedSaid = false;
let previous:TrainState = "idle";
let seatAsked = false;

hooksRenderLoop.set("announcements", (dt:number) => {
    if( !isPlaying() ) return;
    dt = Math.min(dt, 0.1);
    played += dt;
    const onFootBeforeDeparture = !playerOnBoard && train.state === "idle";

    if( !welcomed && played > WELCOME_AFTER && onFootBeforeDeparture ) {
        welcomed = true;
        announce("Mesdames, messieurs, le train 8847 partira voie 6. Éloignez-vous de la bordure du quai.", "gare_accueil");
    }
    const here = playerRoot.getAbsolutePosition();
    // La voix qui se détraque attend la fin d'une éventuelle pensée parlée (jamais deux voix ensemble)
    if( !glitchDone && onFootBeforeDeparture && here.z > GLITCH_Z && !voiceBusy() && !voice.thinking ) startGlitch();
    // Près du portail de la voie : annonce de voie fermée (après le détraquement de la halle)
    if( !closedSaid && glitchDone && glitchTime < 0 && onFootBeforeDeparture && here.z > 40 && here.x < 6 ) {
        closedSaid = true;
        announce("Voie fermée. Il est interdit de franchir les barrières.", "gare_voie_fermee");
    }
    if( !released && doorsUnlocked() ) {
        released = true;
        announce("Attention au départ. Les portes de la voiture 6 sont ouvertes.", "train_portes", "train");
    }
    if( train.state !== previous ) {
        previous = train.state;
        if( train.state === "departing" ) announce(textOf("annDepart"), "annonce_depart", "train");
        if( train.state === "halted" )    announce(textOf("annDepot"), "annonce_depot", "gare");
        if( train.state === "arrived" )   announce(textOf("annTerminus"), "annonce_terminus", "train");
    }
    if( train.state === "moving" ) seatAsked = false; // Redemandé au prochain départ (halte au dépôt)
    if( !seatAsked && waitingForSeat() ) {
        seatAsked = true;
        announce(textOf("annSit"), "annonce_assis", "train");
    }

    // Tant qu'une annonce est affichée ou attend, les pensées parlées patientent (voir narrative.ts)
    voice.announcing = glitchTime >= 0 || remaining > 0 || queue.length > 0;
    if( glitchTime >= 0 ) {
        updateGlitch(dt);
        return; // Les annonces suivantes attendent la fin
    }
    remaining -= dt;
    if( remaining > 0 || !banner ) return;
    banner.textContent = "";
    if( voiceBusy() || voice.thinking || flashbackActive() ) return; // Pensée ou souvenir en cours : l'annonce attend
    const next = queue.shift();
    if( !next ) return;
    remaining = next.duration;
    // Voix enregistrée : le sous-titre reste le temps de la phrase (jingle compris pour le quai)
    const length = next.voice ? playVoice(next.voice, next.kind ?? "gare") : 0;
    if( length > 0 ) {
        remaining = length + 0.8; // Voix seule : le bandeau reste vide
        return;
    }
    // Repli sans fichier : sous-titre et jingle (ou carillon), sans voix de synthèse
    banner.textContent = next.text;
    playJingle();
});
