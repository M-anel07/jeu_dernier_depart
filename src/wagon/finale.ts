// src/wagon/finale.ts
import { Vector3 } from "@babylonjs/core";
import { hushAmbience, playBrakeScream, playBreath, playCrash, playDoorSlam, playElectricCrack, playFall, playHeartbeat, playMetalHit, playNeonSnap, playScreech, playStinger, playWarpedChime, setRumble } from "./audio.ts";
import { shieldPause } from "./controls/mouse.ts";
import { scene } from "./base.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { getFinalSet, RAISE, type FinalId } from "./finale_sets.ts";
import { enterStage, leaveStage, renderStage, stageReady } from "./memory_stage.ts";
import { pendingThoughts, textOf, voiceOf, type Thought } from "./narrative.ts";
import { mood } from "./night.ts";
import { cameraPivot, playerLock, playerRoot } from "./player.ts";
import { playHorror, playVoice, setAmbienceLevel, voiceBusy } from "./samples.ts";
import { createShadowFigure } from "./shadow_figure.ts";

/*
    LA FIN. Aucune phrase pour expliquer : on le vit.

      1. le courant tombe sur le quai. Une voix, dans le noir : « Arrivée... jamais. » À chaque sursaut des
         néons, quelqu'un est debout devant lui, plus près. « Le train va... par... par... partir. » ;
      2. coupe franche : place 42, dans la voiture lancée sur le viaduc. L'enfant. Les freins ;
      3. coupe : dehors, la rame arrache le parapet et bascule du pont ;
      4. coupe : dedans, tout tourne. Impact. NOIR, et plus aucun son ;
      5. la voiture, après. Quelqu'un est assis à la place 42. Il relève la tête : c'est lui ;
      6. l'écran final (ending.ts), à l'heure réelle du joueur, et un dernier souffle.

    Les plans s'enchaînent SANS FONDU (contrairement aux souvenirs) : ils sont construits et compilés
    pendant le noir de l'étape 1, pour qu'aucune coupe n'attende.
*/

const CALM = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const veil = () => document.getElementById("memory-veil")!;
const line = () => document.getElementById("memory-text")!;

/* Un plan de la séquence : décor (ou noir), durée, et ce qui se déclenche à des instants précis */
interface Cut { set:FinalId | null; seconds:number; cues:[at:number, run:() => void][] }
const say = (id:Thought, horror:boolean, stutter = 0):number => { // Voix, ou sous-titre de repli si le fichier manque
    const spoken = horror ? playHorror(voiceOf(id), stutter) : playVoice(voiceOf(id), "pensee");
    if( spoken > 0 ) return spoken;
    line().textContent = textOf(id);
    window.setTimeout(() => { line().textContent = ""; }, 2600);
    return 2.6;
};
const CUTS:Cut[] = [
    { set:"ride", seconds:5.1, cues:[
        [0,   () => { setRumble(1.5); playMetalHit(0.5); }],
        [0.7, () => say("echoVitesse", false)],
        [2.5, () => { playBrakeScream(2.8); playMetalHit(0.9); }],
        [2.9, () => playNeonSnap()], [3.7, () => playElectricCrack()], [4.5, () => playMetalHit(1)],
    ] },
    { set:"derail", seconds:4.9, cues:[
        [0,    () => { setRumble(1); playBrakeScream(1.4, 0.8); }],
        [1.33, () => { playCrash(1); playDoorSlam(1); }],
        [1.9,  () => playCrash(0.7)], [2.4, () => { setRumble(0); playFall(2.6); playScreech(0.5); }], [3.1, () => playCrash(0.45)],
    ] },
    { set:"fall", seconds:1.75, cues:[
        [0, () => { playFall(1.7); playMetalHit(1); playScreech(0.7); }], [0.5, () => playDoorSlam(0.9)], [1, () => playMetalHit(1)], [1.4, () => playBrakeScream(0.4, 0.6)],
    ] },
    { set:null, seconds:2.6, cues:[ // L'impact, puis plus rien : ni vent, ni fond sonore
        [0, () => { playCrash(1.3); playDoorSlam(1.2); hushAmbience(0); setAmbienceLevel(0); setRumble(0); }],
    ] },
    { set:"face", seconds:RAISE + 1.75, cues:[
        [0.3, () => playBreath(0.35)], [1.2, () => playHeartbeat(0.5)], [2.2, () => playHeartbeat(0.7)], [2.9, () => playHeartbeat(0.9)],
        [RAISE, () => playNeonSnap()],
        [RAISE + 0.17, () => { playStinger(); playScreech(1.2); playCrash(0.6); playHorror("fin_jamais", 0, 1.2); }],
    ] },
    { set:null, seconds:1.3, cues:[] },
];

/* 1. LE COURANT TOMBE : clignotements et silhouette sur le quai */
const figure = createShadowFigure("finale.figure");
interface Flash { at:number; seconds:number; distance:number }
let flashes:Flash[] = [];
const spot = new Vector3();
function stand(distance:number):void { // Debout devant le joueur, face à lui
    const yaw = playerRoot.rotation.y, p = playerRoot.getAbsolutePosition();
    spot.set(p.x + Math.sin(yaw) * distance, p.y, p.z + Math.cos(yaw) * distance);
    figure.root.position.copyFrom(spot);
    figure.root.rotation.y = yaw + Math.PI;
}

type Step = "wait" | "dark" | "cuts" | "over";
let step:Step = "over", done:(() => void) | null = null, started = false;
let time = 0, index = -1, cue = 0, held = 0;
let queue:[number, () => void][] = [];
const sets:FinalId[] = ["ride", "derail", "fall", "face"];
let building = 0, loaded = 0, quiet = Infinity; // Plans construits, plans compilés, fin de la première voix

/** Appelé quand le billet « Arrivée : jamais. » est rangé ; onDone affiche l'écran final. */
export function startFinale(onDone:() => void):void {
    if( started ) return;
    started = true;
    done    = onDone;
    step    = "wait";
    playerLock.frozen = true;
    document.body.classList.add("finale");
    shieldPause(120); // Aucun écran de pause pendant la séquence
}
function nextCut():void {
    index++;
    cue  = 0;
    time = 0;
    const cut = CUTS[index];
    if( !cut ) { step = "over"; leaveStage(); document.body.classList.remove("remembering"); done?.(); return; } // Le voile noir reste : l'écran final s'affiche par-dessus
    veil().style.opacity = cut.set ? "0" : "1";
    if( cut.set ) { leaveStage(); enterStage(getFinalSet(cut.set)); renderStage(0, 0); }
}
hooksRenderLoop.set("finale", (dt:number) => {
    if( step === "over" ) return;
    dt = Math.min(dt, 0.1);
    time += dt;
    if( step === "wait" ) { // La dernière phrase en cours se termine d'abord
        if( voiceBusy() || pendingThoughts() ) return;
        step = "dark"; time = 0;
        scene.particlesEnabled = false; // Sinon un grain de poussière proche de l'œil dérive en boule blanche dans le noir
        playElectricCrack(); playDoorSlam(0.8);
        hushAmbience(0.25); setAmbienceLevel(0.2);
        queue = [[0.9, () => playHeartbeat(0.7)], [1.2, () => { quiet = 1.2 + say("finJamais", true) + 0.1; }]];
        return;
    }
    if( step === "dark" ) {
        cameraPivot.rotation.x *= Math.exp(-dt * 5); // Le regard revient à l'horizontale : sinon, tête levée, il manquerait la silhouette
        for (let i = queue.length - 1; i >= 0; i--) if( time >= queue[i][0] ) { const [[, run]] = queue.splice(i, 1); run(); }
        // 1 a. Sous la première voix, écran noir : les plans sont construits puis compilés, un par image
        const loading = loaded < sets.length;
        veil().style.opacity = loading && time > 0.4 ? "1" : "0";
        if( loading && time > 0.4 ) {
            if( building < sets.length ) { getFinalSet(sets[building++]); return; }
            if( !held ) { leaveStage(); enterStage(getFinalSet(sets[loaded])); }
            held += dt;
            renderStage(0.1, 0);
            if( held > 0.15 && (stageReady() || held > 2) ) { held = 0; if( ++loaded === sets.length ) leaveStage(); }
            return;
        }
        // 1 b. L'annonce de départ bute dans le noir ; à chaque sursaut des néons, la silhouette est plus près
        if( !loading && !flashes.length && time >= quiet ) {
            const length = say("finPartir", true, 1), last = time + length - 0.3;
            playWarpedChime();
            flashes = [[0.04, 6.4], [0.27, 4.8], [0.5, 3.4], [0.74, 2.2]].map(([k, distance]) => ({ at:time + length * k, seconds:0.22, distance }));
            flashes.push({ at:last, seconds:0.36, distance:1.2 });
            queue = [[time + 1.6, () => playHeartbeat(0.9)], [time + length * 0.7, () => playHeartbeat(1)], [last, () => { playScreech(0.6); playBreath(1); }],
                [last + 0.36, () => { step = "cuts"; }]]; // Coupe franche, d'elle au train lancé
        }
        const now = flashes.find(f => time >= f.at && time < f.at + f.seconds);
        mood.power = time < 0.14 ? 0.8 : time > 0.3 && time < 0.36 ? 0.5 : now ? (CALM ? 0.35 : 0.75) : 0;
        if( now && !figure.isEnabled() ) { stand(now.distance); playNeonSnap(); playMetalHit(0.4); }
        figure.setEnabled(!!now);
        if( now ) figure.update(time, 0.02);
        if( (step as Step) === "cuts" ) { figure.setEnabled(false); mood.power = 1; document.body.classList.add("remembering"); nextCut(); }
        return;
    }
    const cut = CUTS[index];
    while( cue < cut.cues.length && time >= cut.cues[cue][0] ) cut.cues[cue++][1]();
    if( cut.set ) renderStage(time, Math.min(1, time / cut.seconds));
    if( time >= cut.seconds ) nextCut();
});
