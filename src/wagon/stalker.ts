// src/wagon/stalker.ts
import { Color3, MeshBuilder, StandardMaterial, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { STALKER, STATION } from "./config.ts";
import { isPlaying, shieldPause } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train } from "./game/wagon_onRails.ts";
import { isHolding } from "./hands.ts";
import { flashbackActive } from "./flashback.ts";
import { isBagOpen } from "./inventory.ts";
import { playerCamera, playerOnBoard, playerRoot } from "./player.ts";
import { createSilhouette } from "./silhouette.ts";
import { playBreath, playHeartbeat, playMetalHit, playPresence } from "./audio.ts";

/*
    L'ombre qui suit le voyageur. Elle ne passe plus seulement au loin : elle se TIENT là et le
    regarde, deux points pâles à la place des yeux.

      - tant qu'on ne la regarde pas, elle avance ;
      - si on la fixe, elle tremble puis s'efface ;
      - à chaque retour elle est plus près, parfois dans le dos (on l'entend respirer) ;
      - le cœur bat plus vite et les bords de l'image s'assombrissent à mesure qu'elle approche.

    Elle ne touche jamais le joueur, ne bloque rien et n'ouvre aucun écran.
*/

const { DISTANCES, STARE, LIFETIME, PAUSE, CREEP, START_Z, MIN_DISTANCE } = STALKER;
const H = STATION.PLATFORM.HEIGHT;
const HEIGHT_SCALE = 1.15;                  // Un peu plus grande qu'un voyageur
const CENTER = 1.9 * HEIGHT_SCALE / 2;      // Hauteur du centre du plan au-dessus de ses pieds
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const figure = createSilhouette("stalker.figure", new Color3(0.004, 0.005, 0.009));
figure.scaling.set(1, HEIGHT_SCALE, 1);

// Les yeux : deux petites billes émissives, insensibles au brouillard
const gaze = new StandardMaterial("stalker.eyes", scene);
gaze.disableLighting = true;
gaze.emissiveColor   = new Color3(0.85, 0.92, 1);
gaze.fogEnabled      = false;
const eyeModel = MeshBuilder.CreateSphere("stalker.eye", { diameter:0.035, segments:6 }, scene);
eyeModel.material   = gaze;
eyeModel.isVisible  = false;
eyeModel.isPickable = false;
const eyes = [-1, 1].map(side => {
    const eye = eyeModel.createInstance(`stalker.eye.${side}`);
    eye.isPickable = false;
    eye.setEnabled(false);
    return { eye, side };
});
// Voile sombre sur les bords de l'image (index.html)
const dread = document.getElementById("dread");

const spot = new Vector3(); // Position des pieds
let present = false;
let stage   = 0;            // Nombre d'apparitions déjà faites sur le quai
let wait    = 6;            // Temps avant la prochaine apparition (s)
let age     = 0;            // Durée de l'apparition en cours (s)
let stared  = 0;            // Temps passé à la fixer (s)
let beat    = 0;            // Temps avant le prochain battement de cœur (s)
let level   = 0;            // Tension affichée (0 → 1), lissée
let depotDone = false;

// Cosinus de l'angle entre le regard et la direction de l'ombre (1 = en plein centre)
function facing():number {
    const forward = playerCamera.getForwardRay(1, playerCamera.getWorldMatrix(), playerCamera.globalPosition).direction;
    const toward  = spot.add(new Vector3(0, CENTER, 0)).subtractInPlace(playerCamera.globalPosition).normalize();
    return Vector3.Dot(forward, toward);
}
function appear(x:number, y:number, z:number, behind:boolean):void {
    spot.set(x, y, z);
    present = true;
    age = stared = 0;
    figure.setEnabled(true);
    for (const { eye } of eyes) eye.setEnabled(true);
    shieldPause(STALKER.SHIELD); // Aucun écran de pause pendant qu'elle est là
    playPresence();
    if( behind ) playBreath(0.35);
}
function vanish(startle:boolean):void {
    present = false;
    figure.setEnabled(false);
    for (const { eye } of eyes) eye.setEnabled(false);
    wait = PAUSE;
    if( startle ) {
        shieldPause(STALKER.SHIELD);
        playMetalHit(0.2); // Étouffé : ce n'est pas un troisième jump scare
        playBreath(0.6);
    }
}

// Choisit où elle se tiendra sur le quai : devant, ou dans le dos une fois sur deux
function appearOnPlatform():void {
    const here     = playerRoot.getAbsolutePosition();
    const distance = DISTANCES[stage];
    let behind = stage % 2 === 1;
    let z = here.z + (behind ? -distance : distance);
    if( z > STATION.HALL.Z_END - 6 || z < STATION.PLATFORM.Z_START + 2 ) {
        behind = !behind;
        z = here.z + (behind ? -distance : distance);
    }
    const x = Math.min(8.6, Math.max(3.2, here.x + (stage % 2 ? -1.2 : 1.4)));
    appear(x, H, z, behind);
    stage++;
}

hooksRenderLoop.set("stalker", (dt:number) => {
    if( !isPlaying() ) return;
    dt = Math.min(dt, 0.1);
    const here   = playerRoot.getAbsolutePosition();
    const onFoot = !playerOnBoard && !isHolding() && !isBagOpen() && !flashbackActive(); // Jamais pendant une lecture

    if( !present ) {
        wait -= dt;
        if( wait <= 0 && onFoot ) {
            if( train.state === "idle" && stage < DISTANCES.length && here.z > START_Z && here.y > H - 0.3 ) appearOnPlatform();
            else if( train.state === "halted" && !depotDone ) {
                depotDone = true; // Au dépôt, de l'autre côté de la voie
                appear(Math.min(58, Math.max(40, here.x + 4)), 0.04, 121.6, false);
            }
        }
    } else {
        age += dt;
        const distance = Math.hypot(spot.x - here.x, spot.z - here.z);
        const look     = facing();
        if( look > Math.cos(0.38) ) stared += dt;      // Dans l'axe du regard (≈ 22°)
        else if( look < Math.cos(0.9) && distance > MIN_DISTANCE + 1 && train.state === "idle" ) {
            // Hors du champ : elle glisse vers le voyageur
            const step = CREEP * dt / distance;
            spot.x += (here.x - spot.x) * step;
            spot.z += (here.z - spot.z) * step;
        }
        if( stared > STARE ) vanish(distance < 14);
        else if( distance < MIN_DISTANCE ) vanish(true);
        else if( age > LIFETIME || playerOnBoard ) vanish(false);
    }

    /* Mise à jour du dessin : tremblement quand on la fixe, yeux face à la caméra */
    let target = 0;
    if( present ) {
        const jitter = calm ? 0 : stared / STARE * 0.05;
        figure.position.set(spot.x + (Math.random() - 0.5) * jitter, spot.y + CENTER, spot.z + (Math.random() - 0.5) * jitter);
        const toCamera = playerCamera.globalPosition.subtract(figure.position);
        toCamera.y = 0;
        toCamera.normalize();
        const right = Vector3.Cross(Vector3.Up(), toCamera);
        const headY = spot.y + CENTER + 1.9 * HEIGHT_SCALE * 0.345; // Hauteur de la tête dans le dessin
        for (const { eye, side } of eyes) {
            eye.position.copyFrom(figure.position).addInPlace(toCamera.scale(0.04)).addInPlace(right.scale(side * 0.05));
            eye.position.y = headY;
        }
        const distance = Math.hypot(spot.x - here.x, spot.z - here.z);
        target = Math.min(1, Math.max(0.2, 1 - (distance - MIN_DISTANCE) / 24));
        beat -= dt;
        if( beat <= 0 ) {
            beat = 1.35 - 0.8 * target; // Le cœur s'emballe quand elle approche
            playHeartbeat(0.25 + 0.6 * target);
        }
    }
    level += (target - level) * Math.min(1, dt * 2.5);
    if( dread ) dread.style.opacity = level.toFixed(3);
});
