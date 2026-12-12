// src/wagon/narrative.ts
import { STATION } from "./config.ts";
import { isPlaying } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train } from "./game/wagon_onRails.ts";
import { TUNNEL_START_DISTANCE } from "./night_decor.ts";
import { isHolding } from "./hands.ts";
import { playerOnBoard, playerRoot } from "./player.ts";
import { doorsUnlocked } from "./train_doors.ts";
import { playVoice, voice, voiceBusy, type VoiceId } from "./samples.ts";

/*
    Fil narratif à la première personne. Le voyageur arrive sur le quai pour prendre son train :
    il ne sait rien. Il retrace peu à peu l'accident du 8847 (8 novembre 2024, signalements,
    remise en service, freins), toujours comme l'affaire d'autres que lui. Il ne comprend qu'au
    billet final qu'il y a laissé la vie : aucune pensée ne doit le dire avant.

    Ses pensées sont dites ou écrites, jamais les deux :
    - toutes ont une voix intérieure (public/audio/pensee_*.mp3, voir VOICES) : on n'affiche alors AUCUN
      texte, pour ne pas montrer une phrase différente de celle qu'on entend ;
    - seul le repli (fichier absent, pas encore généré) affiche le sous-titre en bas de l'écran, espacé
      d'au moins CAPTION_GAP secondes, un seul à la fois (le plus récent remplace les plus anciens),
      jamais pendant une annonce, jamais par-dessus un document tenu en main (il attend qu'il
      soit rangé). Aucune voix de synthèse du navigateur n'est utilisée.
    Une pensée ne démarre jamais pendant une annonce de gare, et inversement. Ce n'est ni un écran de
    pause ni un menu : le jeu continue et la souris reste capturée.
*/

const THOUGHTS = {
    // Il pense simplement prendre son train
    arrive    : "Voie 6. J'ai failli le rater.",
    mine      : "Train 8847, voiture 6, place 42. Départ 23:47. (I : mon sac)",
    guide     : "La voiture 6 est annoncée sous la verrière, au bout de la halle.",
    // Puis la gare devient étrange
    quiet     : "C'est bien calme pour un vendredi soir.",
    barrier   : "La voie est barrée devant la rame. On ne la rejoint que par le quai.",
    steps     : "Toutes ces empreintes vont vers la sortie. Personne ne va vers le train.",
    press     : "Un accident de la rame 8847, en novembre 2024 ? C'est mon numéro de train.",
    memorial  : "Des bougies, des fleurs fanées. Et une ligne fermée... Alors qu'est-ce que je viens prendre ?",
    time      : "Presque 23:47. L'horloge n'arrive pas à avancer.",
    announce  : "Un retard annoncé, et cet avis de 2024 jamais retiré.",
    luggage   : "Camille Laurent. Ce nom me serre la gorge.",
    memo      : "Ce soir. Ils ont remis en service une rame qu'ils n'avaient pas le droit de faire rouler.",
    bell      : "La cloche a répondu : les portes de la voiture 6 se libèrent.",
    rule      : "La cloche libère les portes. Bon à savoir.",
    train     : "La voiture 6. Portes fermées, personne pour donner le départ.",
    locked    : "Verrouillée. La procédure parlait d'une cloche.",
    sealed    : "Un plombage. Avant de tirer, je dois comprendre ce qui s'est passé ici.",
    seat      : "La place 42. Quelqu'un y a laissé un billet.",
    ticket    : "Un billet sur la place 42. Le même que le mien, taché et déchiré.",
    sit       : "Étrange. Ce siège me paraît familier.",
    // La vérité
    depot     : "L'atelier. La rame était passée par là.",
    report    : "Trois signalements, et le même défaut qu'en 2024. Ils savaient, et ils ont reporté.",
    postit    : "Quelqu'un savait.",
    tunnel    : "Les freins de la voiture 6. C'est sûrement ici qu'ils ont lâché.",
    terminus  : "Le terminus. La consigne 42 est ouverte pour moi.",
    last      : "Voyageur inconnu. C'est moi. Je suis mort dans ce train.",
    // Salle des machines : l'aiguillage et le mur de l'équipe
    switchHint: "Le train ne repartira pas avant que l'aiguillage soit réglé. Le levier est sur le quai.",
    switch    : "L'aiguillage est réglé. La voie du tunnel est libre.",
    photos    : "Leurs visages, sur ce mur. L'un d'eux a prévenu, encore et encore.",
    // Consigne n°42, aiguillage verrouillé et lien avec la place 42
    receipt   : "Un reçu de consigne. La 42. Même numéro que ma place.",
    switchLocked: "L'aiguillage est verrouillé. Je dois d'abord comprendre ce qui s'est passé à l'atelier.",
    lockerSealed: "La consigne 42 reste fermée. Il me manque encore un indice.",
    // Voix du passé : une femme (le défaut des freins), un enfant (la vitesse du train avant 23:47)
    echoFreins: "Les freins de la voiture 6 sont défectueux. Rame 8847. Je l'ai signalé. Trois fois.",
    echoVitesse: "Maman, le train va trop vite. Voiture 6. Il est presque 23:47.",
    // L'ombre et les bruits de la nuit
    shadow    : "Même billet que le mien. Même place. Qui est-ce ?",
    knock     : "Un coup sec derrière moi. Personne.",
    glimpse   : "Quelqu'un se tenait là, au bout du quai. Il n'y a plus personne.",
};
export type Thought = keyof typeof THOUGHTS;

// Fichier de voix intérieure de chaque pensée (public/audio/<nom>.mp3).
// Les cinq premiers fichiers existent déjà ; les autres sont produits par `npm run voix`
// (scripts/generer_voix.mjs), qui lit CE tableau ligne par ligne : gardez une pensée par ligne.
const VOICES:Record<Thought, VoiceId> = {
    arrive   : "pensee_quai",
    mine     : "pensee_mine",
    guide    : "pensee_guide",
    quiet    : "pensee_quiet",
    barrier  : "pensee_voie_fermee",
    steps    : "pensee_steps",
    press    : "pensee_accident_2024",
    memorial : "pensee_memorial",
    time     : "pensee_time",
    announce : "pensee_announce",
    luggage  : "pensee_luggage",
    memo     : "pensee_memo",
    bell     : "pensee_cloche",
    rule     : "pensee_rule",
    train    : "pensee_train",
    locked   : "pensee_locked",
    sealed   : "pensee_sealed",
    seat     : "pensee_seat",
    ticket   : "pensee_ticket",
    sit      : "pensee_sit",
    depot    : "pensee_depot",
    report   : "pensee_report",
    postit   : "pensee_postit",
    tunnel   : "pensee_tunnel",
    terminus : "pensee_terminus",
    switchHint: "pensee_switchhint",
    switch   : "pensee_switch",
    photos   : "pensee_photos",
    receipt  : "pensee_receipt",
    switchLocked: "pensee_switchlocked",
    lockerSealed: "pensee_lockersealed",
    echoFreins: "voix_femme_freins",   // Voix de femme (FISH_VOICE_ID_FEMME, voir scripts/generer_voix.mjs)
    echoVitesse: "voix_enfant_vitesse", // Voix d'enfant (FISH_VOICE_ID_ENFANT)
    shadow   : "pensee_shadow",
    knock    : "pensee_knock",
    glimpse  : "pensee_glimpse",
    last     : "pensee_billet_final",
};

const box = document.getElementById("thought");
const heard = new Set<Thought>();
const queue:Thought[] = [];
let remaining = 0; // Temps d'affichage restant de la pensée courante (s)
const CAPTION_GAP = 14; // Délai minimal entre deux sous-titres de repli (s)
const VOICE_GAP   = 5;  // Silence minimal entre la fin d'une voix intérieure et la suivante (s)
const ESSENTIAL:Thought[] = ["press", "barrier", "bell", "last"]; // Jamais abandonnées quand la file déborde
let sinceCaption = CAPTION_GAP; // Temps écoulé depuis la dernière pensée (écrite ou dite)

// Ajoute une pensée à la file (ignorée si elle a déjà été dite)
export function think(id:Thought):void {
    if( heard.has(id) ) return;
    heard.add(id);
    queue.push(id);
    // File trop longue (le joueur a avancé plus vite que les voix) : on abandonne les plus anciennes
    // pensées secondaires plutôt que de les enchaîner en retard
    while( queue.length > 3 ) {
        const stale = queue.findIndex(other => !ESSENTIAL.includes(other));
        if( stale < 0 ) break;
        queue.splice(stale, 1);
    }
}

/* PENSÉES LIÉES AU LIEU : le long du parcours à pied, du sud (z = −37) vers la halle */
const WALK:[Thought, (x:number, z:number) => boolean][] = [
    ["quiet",    (_, z) => z > -33],
    ["time",     (_, z) => z > -27 && z < -18],
    ["steps",    (_, z) => z > -12],
    ["memorial", (_, z) => z > 7 && z < 20],
    ["rule",     (_, z) => z > 18 && z < 28],
    ["announce", (x, z) => z > STATION.HALL.Z_START + 4 && z < 50 && x < 20],
    ["barrier",  (x, z) => z > 39 && z < 49 && x < 6],
    ["train",    (_, z) => z > 55 && !doorsUnlocked()],
];
let started = false;

hooksRenderLoop.set("narrative", (dt:number) => {
    if( !isPlaying() ) return; // En pause, le récit attend
    dt = Math.min(dt, 0.1);

    // À l'arrivée sur le quai : rien d'étrange encore, juste un train à prendre
    if( !started ) {
        started = true;
        think("arrive");
        think("mine");
        think("guide");
    }

    // Pensées déclenchées par le lieu
    const p = playerRoot.getAbsolutePosition();
    if( playerOnBoard ) {
        if( train.state === "idle" ) think("seat");
        if( train.state === "moving" && train.distance > TUNNEL_START_DISTANCE + 8 ) think("tunnel");
    } else {
        if( train.state === "idle" ) {
            for (const [id, here] of WALK) if( here(p.x, p.z) ) think(id);
        }
        if( train.state === "halted" ) think("depot");
        if( train.state === "arrived" ) think("terminus");
    }

    // Une pensée à la fois : voix intérieure ou sous-titre, jamais avec une annonce
    sinceCaption += dt;
    remaining    -= dt;
    voice.thinking = remaining > 0;
    if( remaining > 0 || !box ) return;
    box.textContent = "";
    if( voice.announcing || voiceBusy() ) return;

    // 1. Pensée avec voix : on la dit, sans texte. Une voix attend VOICE_GAP secondes de silence
    //    après la précédente ; les pensées essentielles passent en premier.
    const spoken = Math.max(0, queue.findIndex(id => ESSENTIAL.includes(id)));
    if( queue.length && sinceCaption >= VOICE_GAP ) {
        const length = playVoice(VOICES[queue[spoken]], "pensee");
        if( length > 0 ) {
            queue.splice(spoken, 1);
            remaining    = length + 0.6;
            sinceCaption = -(length + 0.6); // Le silence se compte à partir de la FIN de la voix
            return;
        }
        // Fichier absent (voix pas encore générée) : repli sur le sous-titre ci-dessous
    }
    // 2. Pensée écrite : jamais sur un document tenu en main, espacée, une seule (la plus récente)
    if( isHolding() || sinceCaption < CAPTION_GAP || !queue.length ) return;
    const id = queue[queue.length - 1];
    queue.length = 0; // Les plus anciennes sont abandonnées plutôt que d'être enchaînées
    box.textContent = THOUGHTS[id];
    remaining    = 2 + THOUGHTS[id].length * 0.045;
    sinceCaption = 0;
});
