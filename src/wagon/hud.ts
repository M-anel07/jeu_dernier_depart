// src/wagon/hud.ts
import { isDeparting, isEnded, isPlaying, isPointerLocked, lockPointer } from "./controls/mouse.ts";
import { changeSetting, settings } from "./settings.ts";

/*
    Interface minimale (HTML/CSS, déclarée dans index.html) :
    - page de lancement « Dernier départ » (la gare filmée en direct, title.ts, et un tableau des départs
      à palettes). « Départ » lance le vol de la caméra jusqu'au voyageur (title.ts) ;
    - pause (Échap) : reprendre, plan (map.ts), commandes sur une consigne de gare, sensibilité et volume ;
    - les touches s'apprennent en jouant (tutorial.ts) ;
    - réticule central et compteur du sac, visibles uniquement en jeu.
    Le jeu démarre / reprend quand la souris est capturée (pointer lock), Échap met en pause.
*/

const intro     = document.getElementById("intro");
const crosshair = document.getElementById("crosshair");
const canvas    = document.getElementById("renderCanvas");
const departButton   = document.getElementById("to-controls");    // Lance le départ (title.ts)
const controlsButton = document.getElementById("pause-controls"); // Pause -> commandes
const backButton     = document.getElementById("back");           // Commandes -> pause
const resumeButton = document.getElementById("resume");      // Reprend après une pause

/*
    Trois vues dans le même panneau #intro, choisies par l'attribut data-view :
    "cover" (accueil), "pause" (après Échap), "controls" (les commandes, ouvertes depuis la pause).
    Une fois la partie lancée, on ne revient plus qu'à la pause : jamais à l'accueil.
*/
type View = "cover" | "controls" | "pause";
function setView(view:View, focus?:HTMLElement | null):void {
    if( intro ) intro.dataset.view = view;
    // Le bouton de la vue reçoit le focus : Entrée ou Espace suffisent à avancer
    window.setTimeout(() => focus?.focus({ preventScroll:true }), 60);
}
controlsButton?.addEventListener("click", event => { event.stopPropagation(); setView("controls", backButton); });
backButton?.addEventListener("click", event => { event.stopPropagation(); setView("pause", resumeButton); });
// Reprendre : capture de la souris ; la partie continue quand le navigateur la confirme
resumeButton?.addEventListener("click", lockPointer);
// En pause, un clic à côté des boutons et des réglages reprend aussi la partie
intro?.addEventListener("click", event => {
    if( intro.dataset.view === "pause" && !(event.target as HTMLElement).closest(".pause-menu") ) lockPointer();
});
setView("cover", departButton);

/* RÉGLAGES de la pause : deux curseurs, appliqués tout de suite et gardés pour la prochaine partie */
for (const [id, name] of [["set-sensitivity", "sensitivity"], ["set-volume", "volume"]] as const) {
    const slider = document.getElementById(id) as HTMLInputElement | null;
    if( !slider ) continue;
    slider.value = String(settings[name]);
    slider.addEventListener("input", () => changeSetting(name, Number(slider.value)));
}

/* TITRE découpé en lettres : elles s'envolent une à une au départ (style.css, --i = rang de la lettre) */
let rank = 0;
document.querySelectorAll<HTMLElement>(".title > span").forEach(word => {
    word.setAttribute("aria-label", word.textContent ?? "");
    word.replaceChildren(...[...(word.textContent ?? "")].map(letter => {
        const span = document.createElement("b");
        span.textContent = letter;
        span.style.setProperty("--i", String(rank++));
        return span;
    }));
});

/* TABLEAU DES DÉPARTS : chaque lettre est une palette qui tourne avant de tomber sur la bonne */
const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const WHEEL = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:";
let order = 0;
document.querySelectorAll<HTMLElement>("[data-flap]").forEach(cell => {
    const text = cell.dataset.flap!;
    cell.setAttribute("aria-label", text);
    cell.replaceChildren(...[...text].map(letter => {
        const flap = document.createElement("i");
        flap.textContent = letter;
        if( still ) return flap;
        const end = performance.now() + 700 + order++ * 95; // Les palettes s'arrêtent l'une après l'autre
        const timer = window.setInterval(() => {
            const done = performance.now() > end;
            flap.textContent = done ? letter : WHEEL[Math.floor(Math.random() * WHEEL.length)];
            flap.classList.toggle("turning", !done);
            if( done ) window.clearInterval(timer);
        }, 60);
        return flap;
    }));
});
/* CLAVIER DESSINÉ : toutes les touches, celles du jeu encrées */
const USED = new Set(["Échap", "Z", "Q", "S", "D", "E", "I", "M", "Maj", "Espace"]);
const keyboard = document.getElementById("keyboard");
for (const row of ["Échap", "A Z E R T Y U I O P", "Q S D F G H J K L M", "Maj W X C V B N , ; :", "Espace"]) {
    const line = document.createElement("div");
    line.replaceChildren(...row.split(" ").map(name => {
        const key = document.createElement("kbd");
        key.textContent = name;
        key.className = [USED.has(name) ? "used" : "", name.length > 1 ? "wide" : "", name === "Espace" ? "space" : ""].join(" ").trim();
        return key;
    }));
    keyboard?.appendChild(line);
}

// Le navigateur signale chaque capture / libération de la souris
document.addEventListener("pointerlockchange", () => {
    const playing = isPlaying(); // Reste vrai si la souris est perdue pendant un jump scare
    // Souris libérée mais jeu en cours : simple indication discrète, sans écran
    setPrompt("mouse", playing && !isPointerLocked() ? "Cliquez pour reprendre la souris" : "");
    intro?.classList.toggle("hidden", playing || isEnded()); // Rien par-dessus l'écran de fin
    document.body.classList.toggle("playing", playing); // Affiche le compteur du sac
    // Le clavier de Babylon est lu sur le canvas : on lui rend le focus dès la reprise
    if( playing || isDeparting() ) canvas?.focus();
    if( crosshair ) crosshair.style.display = playing ? "block" : "none";
    // Après le premier lancement, le panneau ne sert plus que d'écran de pause (sobre : Reprendre)
    if( !playing && !isEnded() && !isDeparting() ) setView("pause", resumeButton);
});

// État initial : pas encore en jeu, réticule masqué
if( crosshair ) crosshair.style.display = "none";

/* INDICATIONS D'ACTION (« E : monter », « E : actionner »…) */
const prompt  = document.getElementById("prompt");
const prompts = new Map<string, string>(); // Un message par module émetteur
export function setPrompt(source:string, text:string):void {
    if( prompts.get(source) === text ) return; // On ne touche au DOM que si le texte change
    prompts.set(source, text);
    if( !prompt ) return;
    prompt.textContent = [...prompts.values()].filter(Boolean).join("  ·  ");
}
