// src/wagon/game/wagon_onRails.ts
import { hooksRenderLoop } from "../controls/refresh.ts";
import { isPlaying } from "../controls/mouse.ts";
import { HALT, WAGON } from "../config.ts";
import { placeWagon } from "../wagon.ts";
import { findTrackT, TRACK_LENGTH } from "../track.ts";
import { setSparkRate, startParticles, stopParticles } from "../particles.ts";
import { playBrake, playRailClack, setRumble } from "../audio.ts";
import { playerSeated } from "../player.ts";
import { think } from "../narrative.ts";

/*
    Mouvement du train le long du tracé.

    États : idle (à quai) → departing (la grille s'ouvre) → moving → halted (halte au dépôt)
    → departing → moving → arrived.
    On raisonne en DISTANCE parcourue (mètres) : la vitesse accélère progressivement, puis
    suit v = √(2 · freinage · distance restante) pour s'arrêter exactement au butoir.
*/

/*
    AIGUILLAGE DU DÉPÔT : au dépôt technique, la voie de l'atelier croise celle du tunnel. Tant que
    l'aiguillage n'est pas réglé sur le tunnel (levier de switches.ts, touche E, à pied sur le petit
    quai), le train reste en halte. On ne bloque jamais le joueur : il peut toujours descendre et
    le levier est sur le quai de la halte.
*/
export const route = { set:false };
export function setRoute():void {
    route.set = true;
}

export type TrainState = "idle" | "departing" | "moving" | "halted" | "arrived";
export const train = {
    state   : "idle" as TrainState,
    distance: WAGON.START_DISTANCE, // Position du centre de la voiture (m)
    speed   : 0,                    // m/s
};
const END_DISTANCE = TRACK_LENGTH - WAGON.LENGTH / 2 - 0.5; // Le nez s'arrête avant le butoir
const HALT_DISTANCE = findTrackT(p => p.x >= HALT.TRACK_X) * TRACK_LENGTH;
const JOINT = 9; // Un joint de rail tous les 9 m (bruit « ta-tac »)

let delay = 0;
let halted = false;    // La halte a-t-elle déjà eu lieu ?
let waited = 0;        // Temps passé à bord pendant la halte
let gotOff = false;    // Le joueur est-il descendu au dépôt ?
let nextJoint = train.distance + JOINT;

/*
    DÉPART DE LA GARE : actionner le levier d'arrêt d'urgence ouvre la grille et PRÉPARE le départ
    (requested). Le train ne démarre qu'une fois le voyageur ASSIS (touche E sur un siège libre) :
    « Merci de vous asseoir pour que le train puisse partir. » Aucun échec : tant qu'il reste debout,
    le train attend, et il peut toujours redescendre.
*/
export const SIT_MESSAGE = "Merci de vous asseoir pour que le train puisse partir.";
const departure = { requested:false };
// Le levier est actionné et le train attend que le voyageur soit assis ?
export function waitingForSeat():boolean {
    return departure.requested && train.state === "idle" && !playerSeated;
}
export function departTrain():void {
    if( train.state !== "idle" ) return;
    departure.requested = true; // Le départ effectif est déclenché dans la boucle, une fois assis
}

// Repartir de la halte (touche R, retour à bord, ou attente trop longue)
export function leaveHalt(seconds = 1):void {
    if( train.state !== "halted" || !route.set ) return; // Aiguillage non réglé : le train attend
    train.state = "departing";
    delay = seconds;
}
// Le joueur est descendu pendant la halte : il n'y a alors plus de départ automatique
export function notifyGotOff():void {
    gotOff = true;
}
export function hasGotOff():boolean {
    return gotOff;
}

hooksRenderLoop.set('wagon.move', (dt:number) => {
    if( !isPlaying() ) return; // En pause, le train attend
    // Départ de la gare : levier actionné ET voyageur assis
    if( train.state === "idle" && departure.requested && playerSeated ) {
        departure.requested = false;
        train.state = "departing";
        delay = WAGON.DEPART_DELAY;
    }
    if( train.state === "departing" ) {
        delay -= dt;
        if( delay <= 0 ) {
            train.state = "moving";
            startParticles();
        }
    }
    if( train.state === "halted" && !gotOff && route.set ) {
        waited += dt;
        if( waited > HALT.AUTO_DEPART ) leaveHalt(); // Rien ne bloque la partie
    }
    if( train.state !== "moving" ) return;

    const target    = halted ? END_DISTANCE : HALT_DISTANCE; // Prochain point d'arrêt
    const remaining = target - train.distance;
    train.speed = Math.min(
        train.speed + WAGON.ACCELERATION * dt,           // Accélération
        WAGON.SPEED,                                     // Vitesse de croisière
        Math.sqrt(2 * WAGON.BRAKING * remaining) + 0.3,  // Freinage avant le butoir
    );
    train.distance = Math.min(target, train.distance + train.speed * dt);
    placeWagon(train.distance);

    // Gerbe d'étincelles au démarrage, puis quelques-unes en roulant
    setSparkRate(train.speed < WAGON.SPEED * 0.7 && train.distance < WAGON.START_DISTANCE + 30 ? 140 : 8);
    setRumble(train.speed / WAGON.SPEED);
    // Voix d'enfant : sur le second tronçon (vers le tunnel), dès que la rame file à pleine vitesse
    if( halted && train.speed > WAGON.SPEED * 0.8 ) think("echoVitesse");
    if( train.distance >= nextJoint ) {
        nextJoint += JOINT;
        playRailClack();
    }
    if( train.distance >= target ) {
        train.state = halted ? "arrived" : "halted";
        halted = true;
        train.speed = 0;
        stopParticles();
        setRumble(0);
        playBrake();
    }
});
