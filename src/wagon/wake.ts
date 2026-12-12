// src/wagon/wake.ts
import { hooksRenderLoop } from "./controls/refresh.ts";
import { isPlaying } from "./controls/mouse.ts";
import { playerLock } from "./player.ts";
import { hasOpenedBag } from "./inventory.ts";

/*
    RÉVEIL : dès que la partie commence, le voyageur ouvre les yeux sur le quai. Deux paupières
    noires (#wake, style.css) s'écartent en deux clignements pendant que la vue passe du flou à la
    netteté ; il ne peut ni marcher ni agir tant que ses yeux ne sont pas ouverts (OPEN_TIME).

    Ensuite un rappel clair (#wake-hint) dit que le billet est DÉJÀ dans le sac (touche I) ; le
    compteur du sac pulse tant que le sac n'a pas été ouvert une fois. Le rappel s'efface alors tout
    seul (ou après HINT_TIME au plus). Rien de tout cela n'est un écran de pause ni d'accueil.
    Avec « réduire les animations » : simple fondu (voir style.css).
*/

const OPEN_TIME = 4.2;  // Durée de l'ouverture des yeux (s), identique aux animations CSS
const HINT_TIME = 45;   // Le rappel disparaît au plus tard après ce délai (s)

const wake  = document.getElementById("wake");
const hint  = document.getElementById("wake-hint");
const badge = document.getElementById("bag-badge");

let phase:"waiting" | "opening" | "hint" | "done" = "waiting";
let time = 0;

hooksRenderLoop.set("wake", (dt:number) => {
    if( phase === "done" || !isPlaying() ) return;
    time += Math.min(dt, 0.1);

    // La partie vient de commencer : les paupières se referment sur la vue, puis s'ouvrent
    if( phase === "waiting" ) {
        phase = "opening";
        time  = 0;
        playerLock.frozen = true; // Les yeux fermés : pas de marche, pas d'action
        if( wake ) {
            wake.hidden = false;
            void wake.offsetWidth;  // Force le calcul de style pour que l'animation parte du début
            wake.classList.add("open");
        }
    }
    // Yeux ouverts : on rend la main au joueur et on affiche le rappel du sac
    if( phase === "opening" && time >= OPEN_TIME ) {
        phase = "hint";
        time  = 0;
        playerLock.frozen = false;
        if( wake ) wake.hidden = true;
        if( hint ) hint.hidden = false;
        badge?.classList.add("hint");
    }
    // Le rappel reste jusqu'à la première ouverture du sac (I), ou HINT_TIME secondes
    if( phase === "hint" && (hasOpenedBag() || time > HINT_TIME) ) {
        phase = "done";
        badge?.classList.remove("hint");
        hint?.classList.add("gone");
        window.setTimeout(() => { if( hint ) hint.hidden = true; }, 1100);
    }
});
