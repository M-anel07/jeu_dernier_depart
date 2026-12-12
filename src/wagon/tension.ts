// src/wagon/tension.ts
import { STATION } from "./config.ts";
import { isPlaying, shieldPause } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train } from "./game/wagon_onRails.ts";
import { isHolding } from "./hands.ts";
import { flashbackActive } from "./flashback.ts";
import { isBagOpen } from "./inventory.ts";
import { playerCamera, playerOnBoard, playerRoot } from "./player.ts";
import { createShadowFigure } from "./shadow_figure.ts";
import { shadowPresent } from "./stalker.ts";
import { think } from "./narrative.ts";
import { playCreak, playMetalHit, playPresence } from "./audio.ts";
import { voiceBusy } from "./samples.ts";

/*
    TENSION PROGRESSIVE. Ce module ne fait JAMAIS de jump scare (il n'y en a que deux, jumpscare.ts) :
    il dose des signes discrets, de plus en plus rapprochés, pendant la marche à pied.

      palier 0 : silence (premières minutes, rien ne se passe : le calme prépare la suite)
      palier 1 : bruits secs hors champ (grincement, choc métallique lointain, présence sourde)
      palier 2 : après le deuxième bruit, la pensée « knock » (coup sec derrière moi)
      palier 3 : apparition furtive : une silhouette au loin, ≈ 1,2 s, qui s'efface en fondu ;
                 elle ne s'affiche que hors de la vue directe de l'ombre, jamais pendant une lecture
      palier 4 : après la première apparition, la pensée « glimpse »

    Aucun écran, aucune pause (shieldPause couvre chaque événement), aucun éclair ni tremblement.
    Avec prefers-reduced-motion, l'apparition est plus brève et sans mouvement.
*/

const H    = STATION.PLATFORM.HEIGHT;
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Silhouette furtive : même modèle 3D que l'ombre, instance propre
const glimpse = createShadowFigure("tension.glimpse");
glimpse.setEnabled(false);
glimpse.setFade(0);

let wait    = 40;   // Silence initial (s) avant le premier signe
let events  = 0;    // Nombre de bruits déjà joués : fait monter les paliers
let seen    = 0;    // Nombre d'apparitions furtives déjà faites
let showing = 0;    // Durée restante de l'apparition en cours (s)
let clock   = 0;

// Place la silhouette à 16-24 m dans la direction de la vue, un peu de côté, sur le quai
function placeGlimpse():void {
    const here    = playerRoot.getAbsolutePosition();
    const forward = playerCamera.getForwardRay(1, playerCamera.getWorldMatrix(), playerCamera.globalPosition).direction;
    const angle   = Math.atan2(forward.x, forward.z) + (seen % 2 ? -0.5 : 0.5); // Sur le bord du champ, pas au centre
    const dist    = 16 + Math.random() * 8;
    const x       = Math.min(8.6, Math.max(3.2, here.x + Math.sin(angle) * dist));
    const z       = here.z + Math.cos(angle) * dist;
    glimpse.root.position.set(x, H, z);
    glimpse.root.rotation.y = Math.atan2(here.x - x, here.z - z); // Face au joueur
    glimpse.setEnabled(true);
    showing = calm ? 0.8 : 1.2;
    shieldPause(showing + 2);
}

hooksRenderLoop.set("tension", (dt:number) => {
    if( !isPlaying() ) return;
    dt = Math.min(dt, 0.1);

    // Fin de l'apparition furtive : fondu d'entrée (0,25 s) puis de sortie (0,4 s)
    if( showing > 0 ) {
        showing -= dt;
        clock   += dt;
        const total = calm ? 0.8 : 1.2;
        const fade  = Math.min(1, (total - showing) / 0.25, Math.max(0, showing) / 0.4);
        glimpse.setFade(fade);
        glimpse.update(clock, 0);
        if( showing <= 0 ) {
            glimpse.setEnabled(false);
            if( seen === 1 ) think("glimpse");
        }
        return;
    }

    // Les signes n'arrivent qu'à pied sur le quai, jamais pendant une lecture, un souvenir ou une voix
    const free = !playerOnBoard && train.state === "idle" && !isHolding() && !isBagOpen() && !flashbackActive()
              && !voiceBusy() && !shadowPresent();
    if( !free ) return;
    wait -= dt;
    if( wait > 0 ) return;

    // Prochain signe : de plus en plus rapproché (de 38 s à 16 s)
    wait = Math.max(16, 38 - events * 4) + Math.random() * 8;
    events++;
    shieldPause(3);
    const pick = events % 3;
    if( pick === 1 ) playCreak();
    else if( pick === 2 ) playMetalHit(0.35);
    else playPresence();
    if( events === 2 ) think("knock");
    // À partir du quatrième signe, une silhouette furtive de temps en temps (deux fois au plus)
    if( events >= 4 && seen < 2 && events % 2 === 0 ) { placeGlimpse(); seen++; }
});
