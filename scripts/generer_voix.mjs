// scripts/generer_voix.mjs
/*
    Outil LOCAL (hors du jeu et hors de build/) : génère avec l'API Fish Audio les voix intérieures
    MANQUANTES du voyageur, une par pensée de src/wagon/narrative.ts.

    Lancement : npm run voix                    (génère seulement les fichiers absents)
                npm run voix -- --liste         (affiche les textes envoyés, sans rien appeler)
                npm run voix -- --regenerer     (refait aussi les voix déjà générées, avec les balises)

    Balises d'expression ajoutées au texte envoyé (voir baliser) : [soft] pour le ton intérieur,
    [pause] entre deux phrases, [long pause] après des points de suspension, et [whispering] sur la
    dernière phrase des pensées inquiètes ou très proches du voyageur (INQUIETES).

    Règles de sécurité :
    - la clé (FISH_API_KEY) et les identifiants de voix viennent de .env, qui est ignoré par git
      (.gitignore) ; ils ne sont jamais affichés ni écrits ailleurs. Variables (voir .env.example) :
        FISH_API_KEY          clé de l'API
        FISH_VOICE_ID         voix du voyageur (les pensées)
        FISH_VOICE_ID_FEMME   voix de femme (voix_femme_freins : le défaut des freins de la voiture 6)
        FISH_VOICE_ID_ENFANT  voix d'enfant (voix_enfant_vite : le train va trop vite)
      Une voix dont l'identifiant manque est simplement ignorée (le jeu garde alors son sous-titre) ;
    - seul le modèle GRATUIT est demandé (MODELE) : aucun crédit payant n'est visé ;
    - un fichier déjà présent dans public/audio n'est écrasé QUE avec --regenerer, et jamais les cinq
      premières voix (PROTEGEES), ni les annonces gare_* et train_* (absentes de VOICES) ;
    - à la première erreur d'authentification ou de quota, le script s'arrête proprement.
*/
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RACINE  = join(dirname(fileURLToPath(import.meta.url)), "..");
const SORTIE  = join(RACINE, "public", "audio");
const MODELE  = "s2.1-pro-free";                 // Modèle gratuit de Fish Audio (en-tête « model »)
const ADRESSE = "https://api.fish.audio/v1/tts";
const PAUSE_MS = 1500;                           // Délai entre deux appels (ménage le quota gratuit)

// Les cinq premières voix : fournies avec le projet, jamais régénérées ni écrasées
const PROTEGEES = new Set([
    "pensee_quai", "pensee_voie_fermee", "pensee_accident_2024", "pensee_cloche", "pensee_billet_final",
]);
// Voix du passé : fichier -> variable de .env qui donne l'identifiant de la voix (femme ou enfant).
// Elles ne sont pas des pensées du voyageur : pas de balise [soft] ni [whispering], seulement des pauses.
const ACTEURS = {
    voix_femme_freins  : "FISH_VOICE_ID_FEMME",
    voix_enfant_vite   : "FISH_VOICE_ID_ENFANT",
    souvenir_alerte    : "FISH_VOICE_ID_FEMME",
    annonce_embarquement: "FISH_VOICE_ID_FEMME",
    annonce_depot      : "FISH_VOICE_ID_FEMME",
    annonce_arrivee    : "FISH_VOICE_ID_FEMME",
    annonce_assis      : "FISH_VOICE_ID_FEMME",
};
// Jeu d'acteur : balise d'émotion placée en tête, réplique par réplique (contre le ton monotone)
const EMOTIONS = {
    arrive:"[out of breath, relieved]", mine:"[cheerful, hurried]", chalet:"[curious]", quiet:"[surprised]",
    barrier:"[puzzled]", steps:"[uneasy]", press:"[shocked]", memorial:"[sad, troubled]", time:"[uneasy, curious]",
    announce:"[suspicious]", luggage:"[choked up]", memo:"[angry, indignant]", bell:"[startled, excited]",
    rule:"[thoughtful]", train:"[worried]", locked:"[frustrated]", sealed:"[frustrated]", seat:"[surprised]",
    ticket:"[shocked, breathless]", sit:"[dreamy, unsettled]", depot:"[grave]", report:"[angry]",
    postit:"[bitter]", tunnel:"[scared]", terminus:"[anxious]", switchHint:"[urgent]", switch:"[relieved]",
    photos:"[moved]", receipt:"[surprised, excited]", needReceipt:"[thoughtful]", key:"[excited]",
    letter:"[moved, sad]", drawing:"[horrified]", switchLocked:"[frustrated]", lockerSealed:"[frustrated]",
    knock:"[startled]", dark:"[terrified, breathless]", driver:"[uneasy, whispering]",
    echoFreins:"[panicked, urgent]", echoVitesse:"[scared child, crying]",
    memAccident:"[grave, shaken]", memAlerte:"[desperate, angry]", memSeat:"[calm, then uneasy]", memEquipe:"[bitter]",
    finJamais:"[slow, cold, menacing]", finPartir:"[slow, broken, menacing]", finDescendu:"[crying, whispering, broken]",
    annDepart:"[cheerful station announcer]", annDepot:"[formal announcement, tense]",
    annAccueil:"[formal announcement]", annTerminus:"[formal announcement]", annSit:"[formal announcement, firm]",
};
// Pensées inquiètes ou très proches du voyageur : leur dernière phrase est chuchotée
const INQUIETES = new Set([
    "quiet", "steps", "memorial", "luggage", "memo", "locked", "sealed", "ticket", "sit", "report",
    "postit", "tunnel", "terminus", "photos", "switchLocked", "lockerSealed", "knock",
]);

// Lit .env à la main (aucune dépendance) : lignes CLE=valeur, guillemets facultatifs
function lireEnv() {
    const chemin = join(RACINE, ".env");
    if (!existsSync(chemin)) return {};
    const env = {};
    for (const ligne of readFileSync(chemin, "utf8").split(/\r?\n/)) {
        const m = ligne.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
        if (m) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
    }
    return env;
}

// Extrait d'une constante `const NOM ... = { ... };` les lignes `cle : "valeur",` de narrative.ts
function lireTable(source, nom) {
    const debut = source.indexOf(`const ${nom}`);
    if (debut < 0) throw new Error(`Table ${nom} introuvable dans narrative.ts`);
    const fin = source.indexOf("\n};", debut);
    const table = {};
    for (const ligne of source.slice(debut, fin).split("\n")) {
        const m = ligne.match(/^\s+(\w+)\s*:\s*"((?:[^"\\]|\\.)*)"\s*,/);
        if (m) table[m[1]] = m[2];
    }
    return table;
}

// Texte à prononcer : on retire les indications d'interface entre parenthèses (« (I : mon sac) »)
function texteParle(pensee) {
    return pensee.replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
}

// Ajoute les balises d'expression : [soft] au début, [pause] entre les phrases, [long pause] après des
// points de suspension, [whispering] devant la dernière phrase des pensées inquiètes
function baliser(id, texte, nom) {
    const emotion = EMOTIONS[id] ? `${EMOTIONS[id]} ` : "";
    // Autres personnages (femme, enfant, annonces) : émotion puis simples pauses entre les phrases
    if (ACTEURS[nom]) return emotion + texte.split(/(?<=[.!?])\s+/).filter(Boolean).join(" [pause] ");
    const phrases = texte.split(/(?<=[.!?])\s+/).filter(Boolean);
    const dernier = phrases.length - 1;
    const morceaux = phrases.map((phrase, i) => {
        const chuchote = INQUIETES.has(id) && i === dernier;
        const marque = chuchote ? `[whispering] ${phrase}` : phrase;
        if (i === dernier) return marque;
        return `${marque} ${phrase.endsWith("...") ? "[long pause]" : "[pause]"}`;
    });
    return emotion + morceaux.join(" ");
}

const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
    const source   = readFileSync(join(RACINE, "src", "wagon", "narrative.ts"), "utf8");
    const pensees  = lireTable(source, "THOUGHTS"); // id -> texte
    const fichiers = lireTable(source, "VOICES");   // id -> nom de fichier (sans extension)

    // Voix à produire : les fichiers absents ; avec --regenerer, toutes les voix non protégées
    const regenerer = process.argv.includes("--regenerer");
    const manquantes = Object.entries(fichiers)
        .filter(([id, nom]) => pensees[id] && !PROTEGEES.has(nom)
            && (regenerer || !existsSync(join(SORTIE, `${nom}.mp3`))))
        .map(([id, nom]) => ({ id, nom, texte: baliser(id, texteParle(pensees[id]), nom) }));

    if (!manquantes.length) {
        console.log("Aucune voix à produire : tous les fichiers de public/audio existent déjà.");
        return;
    }
    console.log(`${manquantes.length} voix à produire${regenerer ? " (régénération)" : ""} :`);
    for (const v of manquantes) console.log(`  - ${v.nom}.mp3  <-  ${v.texte}`);
    if (process.argv.includes("--liste")) return;

    const env = lireEnv();
    const cle = env.FISH_API_KEY;
    if (!cle || !env.FISH_VOICE_ID) {
        console.error("FISH_API_KEY et FISH_VOICE_ID doivent être renseignés dans .env (ignoré par git).");
        process.exitCode = 1;
        return;
    }

    let faits = 0;
    for (const v of manquantes) {
        // Voix à utiliser : celle de la femme ou de l'enfant pour les voix du passé, sinon celle du voyageur
        // (le nom court, sans FISH_ devant, est accepté aussi : VOICE_ID_FEMME, VOICE_ID_ENFANT)
        const acteur = ACTEURS[v.nom];
        const voix = acteur ? env[acteur] || env[acteur.replace("FISH_", "")] : env.FISH_VOICE_ID;
        if (!voix) {
            console.warn(`Ignoré ${v.nom}.mp3 : ${ACTEURS[v.nom]} absent de .env.`);
            continue;
        }
        let reponse;
        try {
            reponse = await fetch(ADRESSE, {
                method : "POST",
                headers: { Authorization: `Bearer ${cle}`, "Content-Type": "application/json", model: MODELE },
                body   : JSON.stringify({ text: v.texte, reference_id: voix, format: "mp3" }),
            });
        } catch (erreur) {
            console.error(`Réseau indisponible (${erreur.message}). Arrêt.`);
            process.exitCode = 1;
            break;
        }
        if (!reponse.ok) {
            // Authentification (401, 403) ou quota / crédit (402, 429) : on s'arrête tout de suite
            const raison = reponse.status === 401 || reponse.status === 403 ? "authentification refusée (vérifiez FISH_API_KEY)"
                : reponse.status === 402 || reponse.status === 429 ? "quota gratuit atteint ou crédit insuffisant"
                : `erreur HTTP ${reponse.status}`;
            console.error(`Arrêt sur ${v.nom} : ${raison}.`);
            process.exitCode = 1;
            break;
        }
        // Écriture atomique : fichier temporaire puis renommage (un mp3 à moitié écrit n'existe jamais ;
        // en cas d'échec, l'ancienne version reste en place)
        const cible = join(SORTIE, `${v.nom}.mp3`), temp = `${cible}.tmp`;
        writeFileSync(temp, Buffer.from(await reponse.arrayBuffer()));
        if (existsSync(cible) && !regenerer) { unlinkSync(temp); continue; } // Apparu entre-temps : on ne l'écrase pas
        renameSync(temp, cible);
        faits++;
        console.log(`OK ${v.nom}.mp3`);
        await attendre(PAUSE_MS);
    }
    console.log(`${faits} fichier(s) généré(s) sur ${manquantes.length}. En cas d'arrêt, relancez le script : il reprend les fichiers absents.`);
}

main();
