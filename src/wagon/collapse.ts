// src/wagon/collapse.ts
import { InstancedMesh, MeshBuilder, Vector3, type AbstractMesh, type Mesh } from "@babylonjs/core";
import { scene } from "./base.ts";
import { MATERIALS } from "./materials.ts";
import { shieldPause } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { cameraPivot, playerCamera, playerLock, playerRoot } from "./player.ts";
import { createShadowFigure } from "./shadow_figure.ts";
import { playBreath, playDoorSlam, playElectricCrack, playHeartbeat, playMetalHit, playPresence, setRumble } from "./audio.ts";

/*
    FIN « DÉNUDÉE » : après le billet final de la consigne n°42, le décor s'effondre brutalement
    autour du voyageur, puis l'ombre se tient face à lui avant le blanc final.

    Déroulé (secondes depuis le début) :
      0 - 1,4    tremblement : grondement qui monte, claquements électriques, léger roulis de la vue
      1,4 - 4,4  effondrement : tout ce qui est à moins de 60 m tombe dans le vide, en cascade du
                 plus proche et du plus haut au plus lointain ; seul un îlot de dalle reste sous
                 les pieds ; le voile sombre se ferme sur les bords de l'image
      4,6 - 9,0  face-à-face : l'ombre 3D (shadow_figure.ts) apparaît à 3,4 m, glisse jusqu'à 1,1 m ;
                 la vue se tourne doucement vers elle, le cœur s'emballe
      7,2 - 9,4  RÉVÉLATION : l'ombre noire se fond en voyageur de chair - le visage en sang, un billet
                 serré dans la main - c'est le joueur lui-même ; la vue reste sur son visage
      9,4 - 11,8 la vue descend lentement sur ses jambes ouvertes, couvertes de sang (il est mort dans
                 l'accident), puis remonte vers le visage
      12,4 - 14,2 le blanc envahit l'image, puis l'écran final : titre, « Train 8847. En partance. »,
                 crédits (ending.ts)

    La vue reste à la PREMIÈRE PERSONNE tout du long. Aucun écran d'accueil ni de pause (la pause
    est interdite pendant la séquence) ; le joueur est suspendu (plus de gravité), il ne peut ni
    tomber ni être replacé. Avec « réduire les animations » : pas de roulis ni de tremblement.
*/

const T_COLLAPSE = 1.4;  // Début de l'effondrement (s)
const T_FIGURE   = 4.6;  // Apparition de l'ombre (s)
const T_REVEAL   = 7.2;  // Début de la révélation : l'ombre devient le voyageur (s)
const T_LEGS     = 9.4;  // La vue descend vers les jambes en sang (s)
const T_BACK     = 11.8; // Fin du regard sur les jambes, retour vers le visage (s)
const T_WHITE    = 12.4; // Début du blanc (s)
const T_END      = 14.2; // Fin de la séquence (s)
const RADIUS     = 60;   // Distance (m) en deçà de laquelle le décor s'effondre
const GRAVITY    = 16;   // Accélération de chute (m/s²)
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Mesh en train de tomber : son retard, sa vitesse verticale et ce qu'il faut restaurer
interface Faller { mesh:AbstractMesh, delay:number, speed:number, spin:number, start:number }

let running = false;
let time = 0;
let onDone:(() => void) | null = null;
const fallers:Faller[] = [];
let collapsed = false;      // L'effondrement a-t-il démarré ?
let beat = 0;               // Temps avant le prochain battement de cœur (s)

// Voile plein écran : sombre sur les bords pendant l'effondrement, puis blanc (un div, pas un effet de rendu)
const veil = document.createElement("div");
veil.id = "finale";
veil.setAttribute("aria-hidden", "true");
document.body.appendChild(veil);

// Îlot de dalle sous les pieds, créé au début de l'effondrement : le voyageur reste debout
let island:Mesh | null = null;
// Le voyageur : même silhouette 3D que l'ombre du quai, mais ici elle se révèle (setReveal) ;
// masquée jusqu'à T_FIGURE. Son nom commence par « ending. » : il ne tombe pas avec le décor.
const figure = createShadowFigure("ending.shadow");
let figureClock = 0;
const figureSpot = new Vector3(); // Position des pieds de l'ombre
let figureDirection = new Vector3(0, 0, 1); // Direction (horizontale) joueur -> ombre, fixée à l'apparition
const base = new Vector3();       // Point où se tient le joueur à la fin

// Faut-il laisser ce mesh tomber ? On épargne le ciel, les mains, l'îlot, l'ombre et les modèles cachés.
const KEEP = /^(hands|ending\.|stalker|jumpscare|silhouette|sky|star|moon|galaxy|milky|cloud|player)/i;
function canFall(mesh:AbstractMesh):boolean {
    if( !mesh.isEnabled() || !mesh.isVisible || mesh.getTotalVertices() === 0 ) return false;
    if( mesh.infiniteDistance || mesh.renderingGroupId === 1 ) return false; // Ciel lointain et mains
    return !KEEP.test(mesh.name);
}
// Distance (m) du joueur à la boîte englobante du mesh : 0 si le joueur est dedans
function distanceTo(mesh:AbstractMesh, point:Vector3):number {
    const box = mesh.getBoundingInfo().boundingBox;
    const dx = Math.max(box.minimumWorld.x - point.x, 0, point.x - box.maximumWorld.x);
    const dy = Math.max(box.minimumWorld.y - point.y, 0, point.y - box.maximumWorld.y);
    const dz = Math.max(box.minimumWorld.z - point.z, 0, point.z - box.maximumWorld.z);
    return Math.hypot(dx, dy, dz);
}

// Prépare la chute : chaque mesh proche reçoit un retard (le plus proche et le plus haut d'abord)
function startCollapse():void {
    collapsed = true;
    playerRoot.computeWorldMatrix(true);
    base.copyFrom(playerRoot.getAbsolutePosition());
    // Îlot : 3,6 m de dalle sombre sous les pieds, sans collision (le joueur est suspendu)
    island = MeshBuilder.CreateBox("ending.island", { width:3.6, height:0.3, depth:3.6 }, scene);
    island.position.set(base.x, base.y - 0.16, base.z);
    island.material   = MATERIALS.concreteDark;
    island.isPickable = false;
    for (const mesh of scene.meshes) {
        if( !canFall(mesh) ) continue;
        const distance = distanceTo(mesh, base);
        if( distance > RADIUS ) continue;
        // Une instance partage souvent le vecteur de position de ses sœurs : on le copie avant de le modifier
        if( mesh instanceof InstancedMesh ) mesh.position = mesh.position.clone();
        mesh.unfreezeWorldMatrix(); // Les meshes figés (freezeWorldMatrix) ne bougeraient pas
        mesh.checkCollisions = false;
        const height = mesh.getBoundingInfo().boundingBox.centerWorld.y - base.y;
        fallers.push({
            mesh,
            delay: Math.max(0, distance / RADIUS * 2.2 - height * 0.05 + Math.random() * 0.5),
            speed: Math.random() * 2,
            // On ne fait tourner que les meshes dont le pivot est près de leur centre (sinon un mesh
            // fusionné, dont l'origine est à (0,0,0), balaierait toute la scène autour du monde)
            spin : mesh.getAbsolutePosition().subtract(mesh.getBoundingInfo().boundingBox.centerWorld).length() < 3
                ? (Math.random() - 0.5) * 2.4 : 0,
            start: mesh.position.y,
        });
    }
    playDoorSlam(0.9);
    playMetalHit(0.8);
    setRumble(1);
}
// Fait tomber les meshes dont le retard est écoulé
function updateFall(dt:number):void {
    for (let i = fallers.length - 1; i >= 0; i--) {
        const f = fallers[i];
        if( time - T_COLLAPSE < f.delay ) continue;
        f.speed += GRAVITY * dt;                    // v = v0 + g·t
        f.mesh.position.y -= f.speed * dt;          // y = y0 - ∫v dt
        if( f.spin ) f.mesh.rotation.z += f.spin * dt;
        if( f.start - f.mesh.position.y > 90 ) {    // Disparu dans le vide : on le retire du rendu
            f.mesh.setEnabled(false);
            fallers.splice(i, 1);
        }
    }
}

// Place l'ombre devant le joueur, à la direction de son regard au moment de l'apparition
function appearFigure():void {
    const look = playerCamera.getForwardRay(1, playerCamera.getWorldMatrix(), playerCamera.globalPosition).direction;
    figureDirection = new Vector3(look.x, 0, look.z);
    if( figureDirection.lengthSquared() < 0.01 ) figureDirection.set(0, 0, 1);
    figureDirection.normalize();
    figure.setFade(0);
    figure.setEnabled(true);
    playPresence();
}
// Angle le plus court entre deux directions (radians), pour tourner la vue sans faire un tour complet
function shortestAngle(from:number, to:number):number {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/**
 * Lance la séquence de fin. `done` est appelé à la toute fin (affichage de l'écran final).
 */
export function startFinale(done:() => void):void {
    if( running ) return;
    running   = true;
    onDone    = done;
    time      = 0;
    playerLock.frozen = true;
    document.body.classList.add("finale"); // Masque tous les rappels et le sac : seul le face-à-face reste à l'écran
    shieldPause(T_END + 30); // Aucun écran de pause pendant ni juste après la séquence
    playElectricCrack();
    setRumble(0.4);
}

hooksRenderLoop.set("finale", (dt:number) => {
    if( !running ) return;
    dt = Math.min(dt, 0.1);
    time += dt;

    // 1. Tremblement : roulis de la vue qui augmente avec le grondement
    const shake = calm ? 0 : Math.min(1, time / T_COLLAPSE) * (time < T_FIGURE ? 1 : Math.max(0, 1 - (time - T_FIGURE) / 1.5));
    playerCamera.rotation.z = Math.sin(time * 37) * 0.012 * shake;
    playerCamera.rotation.x = Math.sin(time * 29 + 1) * 0.008 * shake;

    // 2. Effondrement
    if( !collapsed && time >= T_COLLAPSE ) {
        playerLock.suspended = true; // Plus de gravité : le voyageur reste sur son îlot
        startCollapse();
    }
    if( collapsed ) updateFall(dt);
    if( time > 6 ) setRumble(Math.max(0, 1 - (time - 6) / 1.5)); // Le grondement s'éteint avant le face-à-face

    // 3. Voile : bords sombres qui se ferment, puis blanc
    const dark  = Math.min(1, Math.max(0, (time - 2.4) / 2.6));
    const white = Math.min(1, Math.max(0, (time - T_WHITE) / (T_END - T_WHITE)));
    if( white > 0 ) {
        veil.style.background = "#F8FAFC";
        veil.style.opacity    = white.toFixed(3);
    } else {
        veil.style.background = "radial-gradient(ellipse at 50% 52%, transparent 14%, rgba(0,0,0,0.78) 52%, #000 86%)";
        veil.style.opacity    = (0.96 * dark).toFixed(3);
    }

    // 4. Face-à-face : l'ombre glisse jusqu'à 1,1 m, la vue se tourne vers elle, puis la révélation
    if( time >= T_FIGURE && time < T_WHITE ) {
        if( !figure.isEnabled() ) appearFigure();
        figureClock += dt;
        const k = Math.min(1, (time - T_FIGURE) / (T_REVEAL - T_FIGURE)); // Approche : 0 -> 1 jusqu'à la révélation
        const distance = 3.4 - 2.3 * k * k * (3 - 2 * k); // 3,4 m -> 1,1 m, départ et arrivée en douceur
        figureSpot.set(base.x + figureDirection.x * distance, base.y, base.z + figureDirection.z * distance);
        const trembling = calm || time > T_REVEAL ? 0 : 0.03 * k;
        figure.root.position.copyFrom(figureSpot);
        // Elle est tournée vers le joueur (son visage, puis son billet, regardent celui qui la regarde)
        figure.root.rotation.y = Math.atan2(playerCamera.globalPosition.x - figureSpot.x, playerCamera.globalPosition.z - figureSpot.z);
        figure.update(figureClock, trembling);
        figure.setFade(Math.min(1, (time - T_FIGURE) / 1.6)); // Apparition en fondu : spectrale
        // RÉVÉLATION : l'ombre noire se fond en chair (visage, manches, jambes en sang), en 2,2 s
        figure.setReveal((time - T_REVEAL) / 2.2);

        // La vue : d'abord tournée vers l'ombre (lissage exponentiel, indépendant du nombre d'images par seconde)
        const aim = Math.atan2(figureDirection.x, figureDirection.z);
        const follow = 1 - Math.exp(-2.4 * dt);
        playerRoot.rotation.y += shortestAngle(playerRoot.rotation.y, aim) * follow;
        // Puis le regard glisse : visage (légèrement relevé) -> jambes en sang -> retour au visage
        let pitch = -0.02; // Regard à hauteur du visage (la tête de l'ombre est à hauteur des yeux)
        if( time >= T_LEGS ) {
            const down = Math.min(1, (time - T_LEGS) / 1.2), up = Math.min(1, Math.max(0, (time - T_BACK) / 0.6));
            const ease = (x:number) => x * x * (3 - 2 * x);
            pitch = -0.02 + (0.82 + 0.02) * ease(down) * (1 - ease(up)); // Jusqu'à +0,82 rad : le regard sur les jambes
        }
        cameraPivot.rotation.x += (pitch - cameraPivot.rotation.x) * follow;
        // Cœur qui s'emballe, souffle quand elle est tout près
        beat -= dt;
        if( beat <= 0 ) {
            beat = 1.1 - 0.7 * Math.min(1, k);
            playHeartbeat(0.35 + 0.5 * Math.min(1, k));
            if( k > 0.85 ) playBreath(0.5);
        }
    }

    // 5. Fin : on rend la main à ending.ts (écran final) puis on rend la vue au calme
    if( time >= T_END ) {
        running = false;
        playerCamera.rotation.set(0, 0, 0);
        figure.setEnabled(false);
        // Le blanc se dissipe doucement derrière l'écran final
        veil.style.transition = "opacity 1.6s";
        veil.style.opacity    = "0";
        onDone?.();
    }
});
