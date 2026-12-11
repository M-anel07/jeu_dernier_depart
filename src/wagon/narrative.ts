// src/wagon/narrative.ts
import { STATION } from "./config.ts";
import { isPlaying } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train } from "./game/wagon_onRails.ts";
import { TUNNEL_START_DISTANCE } from "./night_decor.ts";
import { playerOnBoard, playerRoot } from "./player.ts";
import { doorsUnlocked } from "./train_doors.ts";

/*
    Fil narratif à la première personne. Le voyageur arrive sur le quai pour prendre son train :
    il ne sait rien. Il retrace peu à peu l'accident du 8847 (8 novembre 2024, signalements,
    remise en service, freins), toujours comme l'affaire d'autres que lui. Il ne comprend qu'au
    billet final qu'il y a laissé la vie : aucune pensée ne doit le dire avant.

    Ses pensées s'affichent en sous-titre (chacune une seule fois). Ce n'est ni un écran de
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
};
export type Thought = keyof typeof THOUGHTS;

const box = document.getElementById("thought");
const heard = new Set<Thought>();
const queue:Thought[] = [];
let remaining = 0; // Temps d'affichage restant de la pensée courante (s)

// Ajoute une pensée à la file (ignorée si elle a déjà été dite)
export function think(id:Thought):void {
    if( heard.has(id) ) return;
    heard.add(id);
    queue.push(id);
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

    // Affichage des pensées l'une après l'autre
    remaining -= dt;
    if( remaining > 0 || !box ) return;
    const next = queue.shift();
    box.textContent = next ? THOUGHTS[next] : "";
    remaining = next ? 2 + THOUGHTS[next].length * 0.045 : 0;
});
