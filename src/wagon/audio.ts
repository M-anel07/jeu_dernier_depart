// src/wagon/audio.ts
import { isDeparting, isPlaying } from "./controls/mouse.ts";
import { onSettings, settings } from "./settings.ts";
/*
    Ambiances et bruitages SYNTHÉTISÉS avec la Web Audio API. Les bruitages de la cloche, de la porte
    du train, du levier et du sac restent entièrement procéduraux. Les fichiers de voix et d'ambiance
    (public/audio et public/sons) sont lus par samples.ts, qui réutilise le contexte et la sortie
    créés ici.

    Deux briques suffisent :
    - un « bruit blanc » (échantillons aléatoires) passé dans un filtre : souffle, vent,
      roulement, claquements ;
    - des oscillateurs (sinus, dent de scie…) : bourdonnements, chocs métalliques, stridences.

    Les navigateurs interdisent le son avant un geste de l'utilisateur : le contexte audio
    n'est créé qu'au premier lancement (capture de la souris), et suspendu pendant la pause.
*/

interface Loop { gain:GainNode, filter?:BiquadFilterNode }

let context:AudioContext | null = null;
let master:GainNode;
let noiseBuffer:AudioBuffer;
let air:Loop, wind:Loop, drone:Loop, buzz:Loop, rumble:Loop;
const readyHooks:(() => void)[] = []; // Appelés une fois le contexte créé (chargement des fichiers sonores)

// Contexte et sortie principale, partagés avec samples.ts (null avant le premier geste du joueur)
export function audioContext():AudioContext | null { return context; }
export function audioOutput():GainNode { return master; }
// Enregistre une fonction à exécuter dès que le contexte audio existe (tout de suite s'il existe déjà)
export function onAudioReady(hook:() => void):void {
    if( context ) hook(); else readyHooks.push(hook);
}

// Source de bruit blanc en boucle
function noiseSource():AudioBufferSourceNode {
    const source = context!.createBufferSource();
    source.buffer = noiseBuffer;
    source.loop   = true;
    return source;
}

// Boucle d'ambiance : bruit → filtre → volume
function noiseLoop(type:BiquadFilterType, frequency:number, volume:number):Loop {
    const source = noiseSource();
    const filter = context!.createBiquadFilter();
    filter.type            = type;
    filter.frequency.value = frequency;
    const gain = context!.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return { gain, filter };
}

// Boucle tonale : plusieurs oscillateurs (légèrement désaccordés = battements inquiétants)
function toneLoop(type:OscillatorType, frequencies:number[], lowpass:number):Loop {
    const filter = context!.createBiquadFilter();
    filter.type            = "lowpass";
    filter.frequency.value = lowpass;
    const gain = context!.createGain();
    gain.gain.value = 0;
    for (const frequency of frequencies) {
        const oscillator = context!.createOscillator();
        oscillator.type            = type;
        oscillator.frequency.value = frequency;
        oscillator.connect(filter);
        oscillator.start();
    }
    filter.connect(gain).connect(master);
    return { gain };
}

const LEVEL = 0.7; // Niveau général ; le réglage du joueur le multiplie (settings.ts)
onSettings.push(() => { if( context ) master.gain.setTargetAtTime(LEVEL * settings.volume, context.currentTime, 0.05); });

function init():void {
    context = new AudioContext();
    // Compresseur en sortie : les bruits soudains restent secs mais ne saturent jamais
    const compressor = context.createDynamicsCompressor();
    compressor.connect(context.destination);
    master = context.createGain();
    master.gain.value = LEVEL * settings.volume;
    master.connect(compressor);
    // 2 secondes de bruit blanc, réutilisées par tous les effets
    noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // Boucles permanentes (leur volume est piloté ensuite)
    air    = noiseLoop("lowpass", 700, 0.03);              // Air de la gare, de jour
    wind   = noiseLoop("bandpass", 380, 0);                // Vent nocturne
    rumble = noiseLoop("lowpass", 140, 0);                 // Roulement du train
    drone  = toneLoop("sine", [55, 58.3, 110.7], 300);     // Nappe grave et dissonante
    buzz   = toneLoop("sawtooth", [100], 900);             // Bourdonnement des néons
    for (const hook of readyHooks.splice(0)) hook();       // Fichiers sonores : chargement maintenant
}

// Premier geste : création ; pause (souris libérée) : suspension
document.addEventListener("pointerlockchange", () => {
    if( isPlaying() || isDeparting() ) { // Le son continue si la souris est perdue pendant un jump scare
        if( !context ) init();
        context!.resume().catch(() => {});
    } else context?.suspend().catch(() => {});
});

/* SILENCE : la fin coupe les fonds sonores (1 = normal, 0 = plus rien) */
let hush = 1;
export function hushAmbience(level:number):void { hush = level; }

// Mélange des ambiances de nuit selon le courant électrique et le vent
export function setAmbience(power:number, gust:number):void {
    if( !context ) return;
    air.gain.gain.value   = 0.008 * hush;
    wind.gain.gain.value  = (0.025 + 0.16 * gust) * hush;
    wind.filter!.frequency.value = 320 + 480 * gust; // La rafale « siffle » plus aigu
    drone.gain.gain.value = 0.07 * hush;
    buzz.gain.gain.value  = 0.006 * power * hush;
}

// Roulement du train : 0 = arrêt, 1 = pleine vitesse
export function setRumble(ratio:number):void {
    if( !context ) return;
    rumble.gain.gain.value        = 0.3 * ratio;
    rumble.filter!.frequency.value = 90 + 160 * ratio;
}

/* BRUITAGES PONCTUELS */
// Rafale de bruit filtré avec attaque instantanée et décroissance exponentielle
function burst(type:BiquadFilterType, frequency:number, volume:number, duration:number, delay = 0):void {
    if( !context ) return;
    const start  = context.currentTime + delay;
    const source = noiseSource();
    const filter = context.createBiquadFilter();
    filter.type            = type;
    filter.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(start);
    source.stop(start + duration);
}
// Note qui glisse de `from` à `to` Hz en s'éteignant
function tone(type:OscillatorType, from:number, to:number, volume:number, duration:number, delay = 0):void {
    if( !context ) return;
    const start      = context.currentTime + delay;
    const oscillator = context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    oscillator.connect(gain).connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration);
}

// Levier : choc mécanique sourd puis cliquet
export function playLeverClunk():void {
    tone("square", 160, 45, 0.35, 0.25);
    burst("highpass", 2500, 0.2, 0.08, 0.12);
}
// Grille : série de chocs métalliques pendant qu'elle monte
export function playGate():void {
    for (let i = 0; i < 12; i++) burst("bandpass", 900 + Math.random() * 900, 0.14, 0.14, 0.4 + i * 0.17);
}
// Joint de rail : « ta-tac »
export function playRailClack():void {
    burst("lowpass", 500, 0.22, 0.09);
    burst("lowpass", 420, 0.18, 0.09, 0.13);
}
// Freinage à l'arrivée : stridence qui descend
export function playBrake():void {
    tone("sawtooth", 1900, 700, 0.07, 2.2);
    burst("highpass", 3000, 0.1, 1.6);
}
// Rafale de vent : le souffle de fond enfle (setAmbience), on ajoute un hurlement et un bruit de tôle
export function playGust():void {
    tone("sine", 320, 620, 0.05, 1.3);         // Le vent « siffle » en montant…
    tone("sine", 610, 240, 0.045, 1.8, 1.2);   // …puis retombe
    burst("bandpass", 520, 0.18, 2.2, 0.2);
    burst("bandpass", 260, 0.14, 1.4, 0.5);
}
// Porte qui claque violemment : impact grave très sec, caisse qui résonne, serrure qui rebondit
export function playDoorSlam(volume = 1):void {
    burst("lowpass", 380, 1.0 * volume, 0.28);
    tone("sine", 110, 38, 0.9 * volume, 0.45);
    burst("bandpass", 1400, 0.4 * volume, 0.09);
    burst("highpass", 2600, 0.22 * volume, 0.06, 0.16);
}
// Son strident : deux dents de scie très aiguës et désaccordées qui grimpent
export function playScreech(volume = 1):void {
    tone("sawtooth", 2300, 3400, 0.13 * volume, 0.8);
    tone("square", 2390, 3280, 0.07 * volume, 0.8);
    burst("highpass", 5000, 0.18 * volume, 0.5);
}
// Claquement électrique : série de décharges irrégulières
export function playElectricCrack():void {
    for (let i = 0; i < 9; i++) burst("highpass", 3000 + Math.random() * 3000, 0.65 - i * 0.05, 0.035, i * 0.045 + Math.random() * 0.02);
    tone("sawtooth", 100, 70, 0.3, 0.5);
}
// Choc métallique : partiels non harmoniques (comme une tôle ou un rail frappé)
export function playMetalHit(volume = 1):void {
    for (const f of [212, 563, 889, 1346, 2117]) tone("triangle", f, f * 0.98, 0.18 * volume, 1.3);
    burst("bandpass", 1800, 0.45 * volume, 0.1);
}
// Grincement / goutte métallique lointaine
export function playCreak():void {
    const f = 280 + Math.random() * 500;
    tone("triangle", f, f * 0.55, 0.05, 1.1);
    tone("sine", f * 2.76, f * 2.6, 0.02, 0.8, 0.05);
}
// Carillon d'annonce : trois notes, la dernière reste en suspens
export function playChime():void {
    tone("sine", 659, 655, 0.18, 1.1);
    tone("sine", 523, 520, 0.18, 1.1, 0.45);
    tone("sine", 392, 389, 0.2, 2.4, 0.9);
}
// Cloche de départ : fondamentale et partiels inharmoniques qui s'éteignent lentement, trois coups
export function playBell():void {
    for (const delay of [0, 0.62, 1.3]) {
        const strength = 1 - delay * 0.35;
        for (const [f, v] of [[523, 0.2], [1250, 0.11], [1880, 0.07], [2710, 0.04]]) tone("sine", f, f * 0.995, v * strength, 3.2, delay);
        burst("highpass", 4000, 0.12 * strength, 0.04, delay);
    }
}
// Jump scare 1 : néon qui claque (sec, très bref) puis relais qui saute
export function playNeonSnap():void {
    burst("highpass", 1800, 0.9, 0.12);
    tone("square", 900, 60, 0.35, 0.18);
    burst("lowpass", 200, 0.6, 0.35, 0.08);
}
// Jump scare 2 : accord strident et choc grave
export function playStinger():void {
    for (const f of [466, 494, 988, 1047]) tone("sawtooth", f, f * 0.9, 0.14, 0.7);
    tone("sine", 90, 35, 0.8, 0.6);
    burst("bandpass", 2200, 0.35, 0.3);
}
// Carillon d'annonce de gare : quatre notes claires (mélodie propre au jeu)
export function playStationChime():void {
    [587, 740, 659, 880].forEach((f, i) => {
        tone("sine", f, f * 0.998, 0.13, 0.55, i * 0.17);
        tone("sine", f * 2, f * 2, 0.03, 0.35, i * 0.17);
    });
}
// Annonce détraquée : la même syllabe bégaie, de plus en plus vite, puis tout s'effondre
export function playGlitch():void {
    for (let i = 0, t = 0; i < 26; i++) {
        const f = 180 + Math.random() * 1400;
        tone("square", f, f * (Math.random() < 0.5 ? 0.5 : 1.8), 0.09, 0.06, t);
        if( i % 3 === 0 ) burst("bandpass", 600 + Math.random() * 4000, 0.3, 0.05, t);
        t += Math.max(0.045, 0.14 - i * 0.005);
    }
    tone("sawtooth", 420, 35, 0.2, 1.1, 1.9);
}
// Battement de cœur : deux coups sourds
export function playHeartbeat(volume:number):void {
    tone("sine", 70, 38, 0.7 * volume, 0.16);
    tone("sine", 62, 34, 0.5 * volume, 0.18, 0.2);
}
// Souffle tout près : bruit filtré qui enfle puis retombe
export function playBreath(volume:number):void {
    if( !context ) return;
    for (const [start, length, frequency] of [[0, 0.9, 900], [1.1, 1.2, 520]]) {
        const at     = context.currentTime + start;
        const source = noiseSource();
        const filter = context.createBiquadFilter();
        filter.type            = "bandpass";
        filter.frequency.value = frequency;
        const gain = context.createGain();
        gain.gain.setValueAtTime(0.001, at);
        gain.gain.linearRampToValueAtTime(volume * 0.5, at + length * 0.55);
        gain.gain.linearRampToValueAtTime(0.001, at + length);
        source.connect(filter).connect(gain).connect(master);
        source.start(at);
        source.stop(at + length);
    }
}
// Freins qui hurlent sans jamais mordre : stridences désaccordées qui montent pendant `seconds`
export function playBrakeScream(seconds:number, volume = 1):void {
    for (const [f, v] of [[1480, 0.075], [1555, 0.06], [2310, 0.045], [3120, 0.03]]) {
        tone("sawtooth", f, f * 1.18, v * volume, seconds * 1.5);
        tone("sawtooth", f * 1.01, f * 0.93, v * 0.6 * volume, seconds * 1.4, seconds * 0.2);
    }
    for (let t = 0; t < seconds; t += 0.11) burst("highpass", 2600 + Math.random() * 2600, 0.13 * volume, 0.16, t);
    for (let t = 0; t < seconds; t += 0.19) burst("lowpass", 160, 0.4 * volume, 0.2, t + Math.random() * 0.05); // Les roues sautent
}
// La caisse défonce la pierre : coups sourds, tôle qui plie, gravats
export function playCrash(volume = 1):void {
    tone("sine", 95, 22, 1 * volume, 1.6);
    tone("square", 70, 28, 0.35 * volume, 0.7);
    for (let i = 0; i < 9; i++) burst(i % 2 ? "bandpass" : "lowpass", 180 + Math.random() * 1500, (1 - i * 0.08) * volume, 0.5, i * 0.07 + Math.random() * 0.03);
    for (const f of [143, 311, 487, 903, 1720]) tone("triangle", f, f * 0.8, 0.2 * volume, 1.8, Math.random() * 0.12);
    for (let i = 0; i < 16; i++) burst("bandpass", 700 + Math.random() * 3200, 0.2 * volume, 0.09, 0.4 + Math.random() * 1.6);
}
// La chute : l'air siffle de plus en plus aigu
export function playFall(seconds:number):void {
    tone("sine", 190, 720, 0.12, seconds * 1.3);
    burst("bandpass", 900, 0.5, seconds * 1.6);
    burst("bandpass", 1900, 0.3, seconds * 1.6, 0.2);
}
// Jingle de gare détraqué : les mêmes notes, trop lentes, qui s'affaissent
export function playWarpedChime():void {
    [587, 740, 659, 880].forEach((f, i) => {
        tone("sine", f * 0.62, f * (0.5 - i * 0.05), 0.16, 1.1 + i * 0.35, i * 0.36);
        tone("sawtooth", f * 0.31, f * 0.22, 0.05, 1.4, i * 0.36);
    });
}

// L'ombre est là : note grave qui monte, doublée d'un triton dissonant
export function playPresence():void {
    tone("sawtooth", 38, 74, 0.12, 2.4);
    tone("sine", 207, 215, 0.06, 2.2);
    tone("sine", 293, 288, 0.05, 2.2, 0.15);
}
