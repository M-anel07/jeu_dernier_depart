// src/wagon/narrative.ts
import { STATION } from "./config.ts";
import { isPlaying } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train } from "./game/wagon_onRails.ts";
import { TUNNEL_START_DISTANCE } from "./night_decor.ts";
import { playerOnBoard, playerRoot } from "./player.ts";
import { doorsUnlocked } from "./train_doors.ts";
import { playVoice, stopThought, voice, voiceBusy, type VoiceId } from "./samples.ts";
import { flashbackActive, flashbackWaiting } from "./flashback.ts";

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
    arrive    : "Voie 6... J'ai failli le rater !",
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
    bell      : "Elle a sonné ! Les portes de la voiture 6 se libèrent.",
    rule      : "La cloche libère les portes... Alors il faut la sonner.",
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
    terminus  : "Le terminus. La consigne 42 est fermée... La clé doit être aux archives.",
    last      : "Voyageur inconnu. C'est moi. Je suis mort dans ce train.",
    // Salle des machines : l'aiguillage et le mur de l'équipe
    switchHint: "Le train ne repartira pas avant que l'aiguillage soit réglé. Le levier est sur le quai.",
    switch    : "L'aiguillage est réglé. La voie du tunnel est libre.",
    photos    : "Leurs visages, sur ce mur. L'un d'eux a prévenu, encore et encore.",
    // Consigne n°42, aiguillage verrouillé et lien avec la place 42
    receipt   : "Un reçu de consigne. La 42 ! Le même numéro que ma place.",
    needReceipt: "Il me manque le reçu de la consigne. Les objets trouvés sont derrière le quai.",
    key       : "La clé de la consigne 42 ! On l'avait rangée avec le dossier.",
    letter    : "Une mère. Elle attendait son fils à Saint-Aubin. Voiture 6.",
    drawing   : "Un dessin d'enfant... Un train. Et il a écrit : trop vite.",
    switchLocked: "L'aiguillage est verrouillé. Je dois d'abord comprendre ce qui s'est passé à l'atelier.",
    lockerSealed: "La consigne 42 reste fermée. Il me manque encore un indice.",
    // Voix du passé : une femme (le défaut des freins), un enfant (la vitesse du train avant 23:47)
    echoFreins: "Les freins de la voiture 6 sont défectueux. Rame 8847. Je l'ai signalé. Trois fois.",
    echoVitesse: "Maman, le train va trop vite. Voiture 6. Il est presque 23:47.",
    // L'ombre et les bruits de la nuit
    shadow    : "Même billet que le mien. Même place. Qui est-ce ?",
    knock     : "Un coup sec derrière moi. Personne.",
    glimpse   : "Quelqu'un se tenait là, au bout du quai. Il n'y a plus personne.",
    // Voix des souvenirs en 3D (flashback.ts)
    memAccident: "Huit novembre. Les freins n'ont pas répondu. On les a entendus crier.",
    memAlerte : "J'ai appelé trois fois ! Trois fois ! Ils m'ont dit : après le week-end.",
    memSeat   : "Voiture 6, place 42. Je m'assois. Il part à l'heure, pour une fois.",
    memEquipe : "Un seul a levé la main. Les autres ont regardé ailleurs.",
    // La fin (finale.ts)
    finTout   : "Le quai... le rapport... la femme... l'enfant... Tout revient en même temps !",
    finRealise: "C'est moi. Au fond de la voiture 6. Mon visage... mes jambes... Je ne suis jamais descendu.",
    finAdieu  : "Des bougies. Des fleurs. Une photo sans visage... C'est pour moi.",
    // Annonces de gare (announcements.ts) : lues par une autre voix
    annDepart : "Mesdames, messieurs, bienvenue à bord du train 8847 à destination de Saint-Aubin-les-Forges, par le viaduc de Morvan.",
    annDepot  : "Mesdames, messieurs, arrêt exceptionnel au dépôt technique. Un incident touche la voiture 6. Veuillez patienter.",
    annTerminus: "Saint-Aubin-les-Forges, terminus. Les voyageurs de la voiture 6 sont attendus à la consigne.",
    annSit    : "Merci de vous asseoir et de rester assis pour que le train puisse partir.",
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
    needReceipt: "pensee_needreceipt",
    key      : "pensee_key",
    letter   : "pensee_letter",
    drawing  : "pensee_drawing",
    memAccident: "souvenir_accident",
    memAlerte : "souvenir_alerte",
    memSeat   : "souvenir_place",
    memEquipe : "souvenir_equipe",
    finTout   : "fin_tout",
    finRealise: "fin_realise",
    finAdieu  : "fin_adieu",
    annDepart : "annonce_depart",
    annDepot  : "annonce_depot",
    annTerminus: "annonce_terminus",
    annSit    : "annonce_assis",
};
// Fichier et texte d'une réplique (souvenirs, fin et annonces)
export function voiceOf(id:Thought):VoiceId { return VOICES[id]; }
export function textOf(id:Thought):string { return THOUGHTS[id]; }

const box = document.getElementById("thought");
const heard = new Set<Thought>();
const queue:{ id:Thought, at:number }[] = [];
let remaining = 0;      // Temps restant de la pensée courante (s)
let now       = 0;      // Temps de jeu écoulé (s)
let speaking:Thought | null = null; // Pensée en train d'être dite
const VOICE_GAP = 1.2;  // Silence minimal entre deux pensées (s)
const STALE     = 7;    // Au-delà, une pensée d'ambiance n'a plus de sens : elle est abandonnée
let silence = VOICE_GAP;
// Pensées d'AMBIANCE (liées au lieu) ; toutes les autres répondent à une ACTION et passent devant
const AMBIENT = new Set<Thought>(["arrive", "mine", "guide", "quiet", "steps", "memorial", "time", "announce", "barrier", "train"]);

/*
    Ajoute une pensée (une seule fois). Une pensée d'action est dite TOUT DE SUITE : elle chasse les
    pensées d'ambiance en attente et coupe celle qui est en train d'être dite, pour que la voix
    parle toujours de ce que le voyageur vient de faire.
*/
export function think(id:Thought):void {
    if( heard.has(id) ) return;
    heard.add(id);
    if( !AMBIENT.has(id) ) {
        for (let i = queue.length - 1; i >= 0; i--) if( AMBIENT.has(queue[i].id) ) queue.splice(i, 1);
        if( speaking && AMBIENT.has(speaking) ) { stopThought(); remaining = 0; speaking = null; silence = VOICE_GAP; }
    }
    queue.push({ id, at:now });
}
// Reste-t-il une pensée à dire ? (les souvenirs et la fin attendent leur tour)
export function pendingThoughts():boolean {
    return queue.length > 0 || remaining > 0;
}

/* PENSÉES LIÉES AU LIEU : le long du parcours à pied, du sud (z = −37) vers la halle */
const WALK:[Thought, (x:number, z:number) => boolean][] = [
    ["quiet",    (_, z) => z > -33],
    ["time",     (_, z) => z > -27 && z < -18],
    ["steps",    (_, z) => z > -12],
    ["memorial", (_, z) => z > 7 && z < 20],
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

    // Une pensée à la fois : voix intérieure ou sous-titre, jamais avec une annonce ni un souvenir
    now       += dt;
    remaining -= dt;
    voice.thinking = remaining > 0;
    if( remaining > 0 ) return;
    if( box ) box.textContent = "";
    speaking = null;
    silence += dt;
    // Pensées périmées (et pensées d'ambiance quand un souvenir attend) : abandonnées
    for (let i = queue.length - 1; i >= 0; i--) {
        if( AMBIENT.has(queue[i].id) && (now - queue[i].at > STALE || flashbackWaiting()) ) queue.splice(i, 1);
    }
    if( !queue.length || silence < VOICE_GAP || voice.announcing || voiceBusy() || flashbackActive() ) return;
    const { id } = queue.shift()!;
    silence = 0;
    speaking = id;
    const length = playVoice(VOICES[id], "pensee");
    if( length > 0 ) remaining = length + 0.3;
    else if( box ) { // Voix absente : sous-titre de repli
        box.textContent = THOUGHTS[id];
        remaining = 2 + THOUGHTS[id].length * 0.045;
    }
});
