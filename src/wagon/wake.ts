// src/wagon/wake.ts
import { hooksRenderLoop } from "./controls/refresh.ts";
import { isPlaying } from "./controls/mouse.ts";
import { playerLock } from "./player.ts";
import { hasOpenedBag } from "./inventory.ts";

/*
    LES YEUX S'OUVRENT : la caméra du titre vient de plonger dans la nuque du voyageur, paupières
    fermées (title.ts). Deux paupières noires (#wake, style.css) s'écartent en un clignement, la vue
    passe du flou à la netteté ; il ne peut ni marcher ni agir avant la fin (OPEN_TIME).
    Ensuite, les premiers gestes s'apprennent en jouant (tutorial.ts) et le compteur du sac pulse tant
    que le sac n'a pas été ouvert une fois.
    Avec « réduire les animations » : simple fondu (voir style.css).
*/

const OPEN_TIME = 2.6;  // Durée de l'ouverture des yeux (s), identique aux animations CSS
const HINT_TIME = 60;   // Le compteur du sac cesse de pulser au plus tard après ce délai (s)

const wake  = document.getElementById("wake");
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
            wake.classList.remove("closing");
            void wake.offsetWidth;  // Force le calcul de style pour que l'animation parte du début
            wake.classList.add("open");
        }
    }
    // Yeux ouverts : on rend la main au joueur
    if( phase === "opening" && time >= OPEN_TIME ) {
        phase = "hint";
        time  = 0;
        playerLock.frozen = false;
        if( wake ) wake.hidden = true;
        badge?.classList.add("hint");
    }
    // Le compteur pulse jusqu'à la première ouverture du sac (I), ou HINT_TIME secondes
    if( phase === "hint" && (hasOpenedBag() || time > HINT_TIME) ) {
        phase = "done";
        badge?.classList.remove("hint");
    }
});
