// src/wagon/samples.ts
import { audioContext, audioOutput, onAudioReady, playStationChime } from "./audio.ts";

/*
    Fichiers sonores du jeu (public/audio : voix, public/sons : jingle, ambiance, pas, néon).

    - Chemins RELATIFS ("./audio/...") : ils fonctionnent aussi dans build/index.html.
    - Chargement et décodage au premier geste du joueur (le contexte audio n'existe pas avant).
    - Repli propre : un fichier absent ou illisible donne un tampon nul, et chaque fonction renvoie
      alors « non joué » pour que l'appelant garde son comportement d'origine (voix de synthèse,
      bruitage procédural). Rien ne plante, rien ne bloque la partie.

    Trois « voix » partagent un seul canal (jamais deux voix en même temps) :
    - "gare"    : annonce de quai, précédée du jingle, filtrée comme un haut-parleur et réverbérée ;
    - "train"   : annonce à bord, haut-parleur plus sec, sans jingle ;
    - "pensee"  : voix intérieure du voyageur, proche, voilée, avec une très courte réverbération.
*/

export type VoiceId =
    | "gare_accueil" | "gare_voie_fermee" | "gare_glitch"
    | "train_depart" | "train_portes" | "train_terminus"
    | "pensee_quai" | "pensee_voie_fermee" | "pensee_accident_2024" | "pensee_cloche" | "pensee_billet_final"
    // Voix générées par scripts/generer_voix.mjs (une par pensée de narrative.ts)
    | "pensee_mine" | "pensee_guide" | "pensee_quiet" | "pensee_steps" | "pensee_memorial" | "pensee_time"
    | "pensee_announce" | "pensee_luggage" | "pensee_memo" | "pensee_rule" | "pensee_train" | "pensee_locked"
    | "pensee_sealed" | "pensee_seat" | "pensee_ticket" | "pensee_sit" | "pensee_depot" | "pensee_report"
    | "pensee_postit" | "pensee_tunnel" | "pensee_terminus"
    | "pensee_switchhint" | "pensee_switch" | "pensee_photos"
    | "pensee_receipt" | "pensee_switchlocked" | "pensee_lockersealed" | "pensee_shadow" | "pensee_knock" | "pensee_glimpse"
    // Voix du passé : une femme (freins de la voiture 6) et un enfant (vitesse du train avant 23:47)
    | "voix_femme_freins" | "voix_enfant_vitesse"
    | "pensee_needreceipt" | "pensee_key" | "pensee_letter" | "pensee_drawing"
    | "souvenir_accident" | "souvenir_alerte" | "souvenir_place" | "souvenir_equipe"
    | "fin_tout" | "fin_realise" | "fin_adieu"
    | "annonce_depart" | "annonce_depot" | "annonce_terminus" | "annonce_assis";
export type VoiceKind = "gare" | "train" | "pensee";

const FILES:Record<string, string> = {
    gare_accueil        : "./audio/gare_accueil.mp3",
    gare_voie_fermee    : "./audio/gare_voie_fermee.mp3",
    gare_glitch         : "./audio/gare_glitch.mp3",
    train_depart        : "./audio/train_depart.mp3",
    train_portes        : "./audio/train_portes.mp3",
    train_terminus      : "./audio/train_terminus.mp3",
    pensee_quai         : "./audio/pensee_quai.mp3",
    pensee_voie_fermee  : "./audio/pensee_voie_fermee.mp3",
    pensee_accident_2024: "./audio/pensee_accident_2024.mp3",
    pensee_cloche       : "./audio/pensee_cloche.mp3",
    pensee_billet_final : "./audio/pensee_billet_final.mp3",
    pensee_mine        : "./audio/pensee_mine.mp3",
    pensee_guide       : "./audio/pensee_guide.mp3",
    pensee_quiet       : "./audio/pensee_quiet.mp3",
    pensee_steps       : "./audio/pensee_steps.mp3",
    pensee_memorial    : "./audio/pensee_memorial.mp3",
    pensee_time        : "./audio/pensee_time.mp3",
    pensee_announce    : "./audio/pensee_announce.mp3",
    pensee_luggage     : "./audio/pensee_luggage.mp3",
    pensee_memo        : "./audio/pensee_memo.mp3",
    pensee_rule        : "./audio/pensee_rule.mp3",
    pensee_train       : "./audio/pensee_train.mp3",
    pensee_locked      : "./audio/pensee_locked.mp3",
    pensee_sealed      : "./audio/pensee_sealed.mp3",
    pensee_seat        : "./audio/pensee_seat.mp3",
    pensee_ticket      : "./audio/pensee_ticket.mp3",
    pensee_sit         : "./audio/pensee_sit.mp3",
    pensee_depot       : "./audio/pensee_depot.mp3",
    pensee_report      : "./audio/pensee_report.mp3",
    pensee_postit      : "./audio/pensee_postit.mp3",
    pensee_tunnel      : "./audio/pensee_tunnel.mp3",
    pensee_terminus    : "./audio/pensee_terminus.mp3",
    pensee_switchhint  : "./audio/pensee_switchhint.mp3",
    pensee_switch      : "./audio/pensee_switch.mp3",
    pensee_photos      : "./audio/pensee_photos.mp3",
    pensee_receipt     : "./audio/pensee_receipt.mp3",
    pensee_switchlocked: "./audio/pensee_switchlocked.mp3",
    pensee_lockersealed: "./audio/pensee_lockersealed.mp3",
    pensee_shadow      : "./audio/pensee_shadow.mp3",
    pensee_knock       : "./audio/pensee_knock.mp3",
    pensee_glimpse     : "./audio/pensee_glimpse.mp3",
    voix_femme_freins  : "./audio/voix_femme_freins.mp3",
    voix_enfant_vitesse: "./audio/voix_enfant_vitesse.mp3",
    ...Object.fromEntries([
        "pensee_needreceipt", "pensee_key", "pensee_letter", "pensee_drawing",
        "souvenir_accident", "souvenir_alerte", "souvenir_place", "souvenir_equipe",
        "fin_tout", "fin_realise", "fin_adieu",
        "annonce_depart", "annonce_depot", "annonce_terminus", "annonce_assis",
    ].map(id => [id, `./audio/${id}.mp3`])),
    jingle              : "./sons/jingle_sncf.mp3",
    ambiance            : "./sons/ambiance_gare_nuit.mp3",
    neon                : "./sons/neon_claque.mp3",
    pas_quai            : "./sons/pas_quai.mp3",
    pas_rails           : "./sons/pas_rails.mp3",
};
const buffers = new Map<string, AudioBuffer | null>(); // null : fichier absent ou illisible

/* ÉTAT PARTAGÉ avec les sous-titres : annonce et pensée ne se superposent jamais
   (announcing : une annonce est affichée, dite ou en attente ; thinking : une pensée est en cours) */
export const voice = { announcing:false, thinking:false };
let voiceEnd = 0; // Instant (horloge audio) où le canal de voix se libère

// Une voix ou un jingle est-il en cours de lecture ?
export function voiceBusy():boolean {
    const context = audioContext();
    return !!context && context.currentTime < voiceEnd;
}
// Ce fichier est-il chargé et jouable ?
export function hasSample(id:string):boolean {
    return !!buffers.get(id);
}

/* CHAÎNES D'EFFETS (créées une fois le contexte disponible) */
let speakerIn:GainNode, trainIn:GainNode, thoughtIn:GainNode;

// Réponse impulsionnelle synthétique : bruit qui s'éteint (grande halle de quai, ~1,8 s)
function impulse(context:AudioContext, seconds:number, decay:number):AudioBuffer {
    const length = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
        const data = buffer.getChannelData(channel);
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
    return buffer;
}
// Construit : entrée → [filtres] → (sec + réverbération) → sortie générale
function chain(context:AudioContext, low:number, high:number, wet:number, reverb:AudioBuffer, dry = 1):GainNode {
    const input = context.createGain();
    const highpass = context.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = low;
    const lowpass = context.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = high;
    input.connect(highpass).connect(lowpass);
    const dryGain = context.createGain();
    dryGain.gain.value = dry;
    lowpass.connect(dryGain).connect(audioOutput());
    const convolver = context.createConvolver();
    convolver.buffer = reverb;
    const wetGain = context.createGain();
    wetGain.gain.value = wet;
    lowpass.connect(convolver).connect(wetGain).connect(audioOutput());
    return input;
}

/* BOUCLES : ambiance de gare de nuit et pas */
let footstepSource:AudioBufferSourceNode | null = null;
let footstepGain:GainNode | null = null;
let footstepKind = "";

function startAmbience(context:AudioContext):void {
    const buffer = buffers.get("ambiance");
    if( !buffer ) return;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop   = true;
    const gain = context.createGain();
    gain.gain.value = 0.32; // Sous les voix : c'est un fond
    source.connect(gain).connect(audioOutput());
    source.start();
}

// Charge un fichier ; en cas d'échec (absent, 404, format illisible) on garde null
async function load(context:AudioContext, id:string):Promise<void> {
    try {
        const response = await fetch(FILES[id]);
        if( !response.ok ) throw new Error(String(response.status));
        buffers.set(id, await context.decodeAudioData(await response.arrayBuffer()));
    } catch {
        buffers.set(id, null);
    }
}

onAudioReady(() => {
    const context = audioContext()!;
    const hall = impulse(context, 1.8, 3);   // Halle de gare : longue et diffuse
    const head = impulse(context, 0.45, 4);  // Tête du voyageur : très courte
    speakerIn = chain(context, 380, 3400, 0.32, hall);          // Haut-parleur de quai : voix étroite + écho
    trainIn   = chain(context, 320, 4200, 0.12, head);          // Haut-parleur de voiture : plus sec
    thoughtIn = chain(context, 90, 5200, 0.2, head, 0.95);      // Voix intérieure : proche et voilée
    // Le jeu démarre sans attendre : l'ambiance se lance dès que son fichier est décodé
    for (const id of Object.keys(FILES)) {
        void load(context, id).then(() => { if( id === "ambiance" ) startAmbience(context); });
    }
});

let thoughtSource:AudioBufferSourceNode | null = null; // Pensée en cours (pour pouvoir la couper)

// Coupe la pensée en cours : une action plus récente prend la parole
export function stopThought():void {
    const context = audioContext();
    if( !context || !thoughtSource ) return;
    thoughtSource.stop(context.currentTime + 0.05);
    thoughtSource = null;
    voiceEnd = context.currentTime + 0.1;
}

// Joue un tampon dans une chaîne, à l'instant donné ; renvoie sa durée (s)
function playBuffer(id:string, into:AudioNode, at:number, volume:number):number {
    const context = audioContext(), buffer = buffers.get(id);
    if( !context || !buffer ) return 0;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(into);
    source.start(at);
    if( into === thoughtIn ) thoughtSource = source;
    return buffer.duration;
}

/**
 * Jingle d'annonce de gare. Sans fichier, le carillon synthétisé le remplace.
 * Renvoie la durée du jingle (s) ; il occupe le canal de voix.
 */
export function playJingle():number {
    const context = audioContext();
    if( !context ) return 0;
    const at = Math.max(context.currentTime, voiceEnd);
    let length = playBuffer("jingle", speakerIn, at, 0.9);
    if( !length ) { playStationChime(); length = 1.4; }
    voiceEnd = at + length;
    return length;
}

/**
 * Joue une voix enregistrée sur le canal commun (jamais en même temps qu'une autre).
 * Pour une annonce de gare, le jingle passe juste avant. Renvoie la durée totale (jingle compris)
 * en secondes, ou 0 si le fichier est absent : l'appelant utilise alors son repli (voix de synthèse).
 */
export function playVoice(id:VoiceId, kind:VoiceKind):number {
    const context = audioContext();
    if( !context || !hasSample(id) ) return 0;
    let total = 0;
    if( kind === "gare" ) total += playJingle();
    const at = Math.max(context.currentTime, voiceEnd);
    const into = kind === "gare" ? speakerIn : kind === "train" ? trainIn : thoughtIn;
    const length = playBuffer(id, into, at, kind === "pensee" ? 1 : 0.95);
    voiceEnd = at + length + 0.25; // Petit silence : deux voix ne se touchent jamais
    return total + length;
}

/**
 * Bruitage ponctuel court (néon qui claque) : on ne garde que le début du fichier, avec une
 * extinction douce. Renvoie false si le fichier est absent (le bruitage procédural prend le relais).
 */
export function playShot(id:"neon", volume:number, maxSeconds:number):boolean {
    const context = audioContext(), buffer = buffers.get(id);
    if( !context || !buffer ) return false;
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    const now = context.currentTime;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.setValueAtTime(volume, now + maxSeconds - 0.3);
    gain.gain.linearRampToValueAtTime(0, now + maxSeconds);
    source.connect(gain).connect(audioOutput());
    source.start(now);
    source.stop(now + maxSeconds);
    return true;
}

/**
 * Pas du joueur : boucle qui se fond à l'arrivée du mouvement et s'éteint à l'arrêt.
 * kind : "quai" (dalles), "rails" (ballast et rails) ou null (immobile, en l'air, à bord).
 * speed : 0 à 1,5 (rapport à la vitesse de marche) ; il règle le volume et la cadence.
 */
export function setFootsteps(kind:"quai" | "rails" | null, speed:number):void {
    const context = audioContext();
    if( !context ) return;
    const id = kind === "quai" ? "pas_quai" : kind === "rails" ? "pas_rails" : "";
    // Changement de surface : l'ancienne boucle s'arrête
    if( footstepSource && footstepKind !== id ) {
        footstepSource.stop(context.currentTime + 0.15);
        footstepSource = null;
    }
    if( id && !footstepSource && buffers.get(id) ) {
        const source = context.createBufferSource();
        source.buffer = buffers.get(id)!;
        source.loop   = true;
        footstepGain = context.createGain();
        footstepGain.gain.value = 0;
        source.connect(footstepGain).connect(audioOutput());
        source.start(0, Math.random() * Math.max(0, source.buffer.duration - 1)); // Départ au hasard dans le fichier
        footstepSource = source;
        footstepKind   = id;
    }
    if( footstepSource && footstepGain ) {
        const target = id && speed > 0.15 ? Math.min(speed, 1.2) * 0.5 : 0;
        footstepGain.gain.setTargetAtTime(target, context.currentTime, 0.06); // Fondu rapide : pas de claquement
        footstepSource.playbackRate.value = 0.85 + 0.3 * Math.min(speed, 1.5);
    }
}
