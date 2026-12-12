// src/wagon/game/wagon_player_collision.ts
import { Vector3 } from "@babylonjs/core";
import { wagonRoot } from "../wagon.ts";
import { playerLock, playerOnBoard, playerReady, playerRoot, playerSeated, setOnBoard, setOutBoard } from "../player.ts";
import { hooksKeyPress } from "../controls/keyboard.ts";
import { isPlaying } from "../controls/mouse.ts";
import { HALT, LOCKER, WAGON } from "../config.ts";
import { doorsOpen, doorsUnlocked } from "../train_doors.ts";
import { think } from "../narrative.ts";
import { playMetalHit } from "../audio.ts";
import { hasGotOff, leaveHalt, notifyGotOff, route, train } from "./wagon_onRails.ts";

/*
    Montée et descente du wagon : une zone d'accès devant chaque porte + la touche E.
    La porte reste verrouillée tant que la cloche n'a pas sonné. Au dépôt, remonter à bord
    relance le train. La touche E est distribuée par interactions.ts : un objet visé passe avant
    la porte, ce qui évite qu'un seul appui fasse deux actions.
*/

// Le joueur (au sol) est-il devant une porte ? Test dans le repère local du wagon.
function nearDoor():boolean {
    const inverse = wagonRoot.getWorldMatrix().clone().invert();
    const local   = Vector3.TransformCoordinates(playerRoot.position, inverse);
    return Math.abs(local.x) > WAGON.HALF_WIDTH - 0.2 && Math.abs(local.x) < WAGON.HALF_WIDTH + 2
        && Math.abs(local.z - WAGON.DOOR_Z) < 1.8 && Math.abs(local.y - WAGON.FLOOR_Y) < 1;
}
// Les portes ne s'utilisent que train à l'arrêt
const stopped = () => train.state === "idle" || train.state === "halted" || train.state === "arrived";
// À bord : il faut être sur la plateforme, près des portes
const inVestibule = () => playerRoot.position.z > WAGON.DOOR_Z - 1.5;
const free = () => playerReady && stopped() && !playerLock.frozen && !playerSeated;

// Invite liée à la porte (affichée quand aucun objet n'est visé)
export function doorPrompt():string {
    if( !free() ) return "";
    if( !playerOnBoard && nearDoor() ) {
        return doorsUnlocked() ? "E : monter dans la voiture 6" : "Porte verrouillée - le départ se sonne à la cloche";
    }
    return "";
}
// Rappel pendant la halte au dépôt
export function haltPrompt():string {
    if( !playerOnBoard || train.state !== "halted" ) return "";
    // Tant que l'aiguillage n'est pas réglé, on dit où aller (le levier est sur le quai de la halte)
    return route.set ? "Halte : dépôt technique  ·  R : repartir" : "Halte : dépôt technique  ·  descendre régler l'aiguillage";
}

// Au sol, devant une porte : on monte (touche E). La DESCENTE n'est plus déclenchée par un E « par défaut » :
// il faut viser la porte (voir descend() et interactions.ts), pour qu'un E près du levier n'en fasse jamais descendre.
export function useDoor():void {
    if( !free() || playerOnBoard || !nearDoor() ) return;
    if( !doorsOpen() ) {
        if( !doorsUnlocked() ) {
            playMetalHit(0.25); // La porte ne cède pas
            think("locked");
        }
        return;
    }
    setOnBoard();
    if( hasGotOff() ) leaveHalt(HALT.REDEPART); // Retour du dépôt : le train repart
}

// Le voyageur peut-il descendre ? (à bord, train à l'arrêt, debout, près des portes)
export function canDescend():boolean {
    return free() && playerOnBoard && inVestibule();
}
// Côté de descente : le quai est à droite, sauf au terminus (la voie y revient vers le sud)
export function exitSide():1 | -1 {
    return train.state === "arrived" ? -1 : 1;
}
// Descente, appelée UNIQUEMENT quand le joueur vise la porte et appuie sur E (interactions.ts)
export function descend():void {
    if( !canDescend() ) return;
    const arrived = train.state === "arrived";
    const halted  = train.state === "halted";
    // Au dépôt on descend face à l'atelier, au terminus face à la consigne (qui reste FERMÉE : on l'ouvre au E)
    const lookAt = arrived ? LOCKER.POSITION : halted ? new Vector3(HALT.TRACK_X, 0, 108) : undefined;
    setOutBoard(exitSide(), lookAt);
    if( halted ) notifyGotOff();
}

hooksKeyPress.set("wagon.access", (code:string) => {
    if( code === "KeyR" && playerOnBoard && isPlaying() && !playerLock.frozen ) {
        if( train.state === "halted" && !route.set ) think("switchHint"); // Le train attend l'aiguillage
        leaveHalt();
    }
});
