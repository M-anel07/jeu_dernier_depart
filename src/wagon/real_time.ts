// src/wagon/real_time.ts
import { hooksRenderLoop } from "./controls/refresh.ts";

/*
    L'HEURE DU JOUEUR. Les horloges de la gare donnent la VRAIE heure, celle de l'ordinateur : dans une gare
    fermée depuis des mois, quelqu'un continue de les remonter. Quand la cloche sonne, leurs aiguilles
    s'emballent, courent jusqu'à 23:47 et ne bougent plus : la nuit du 13 mars a rattrapé celle du joueur.
    Le billet final et l'écran de fin sont compostés, eux aussi, à l'heure réelle.
*/

const TARGET = 23 + 47 / 60; // 23:47, en heures
const RACE   = 4.5;          // Durée de l'emballement (s)

const now = ():number => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };
let racing = -1, from = 0; // racing < 0 : heure réelle ; de 0 à 1 : emballement ; 1 : arrêté sur 23:47

/** Heure affichée par toutes les horloges, en heures décimales. */
export function shownHours():number {
    if( racing < 0 ) return now();
    const turn = (TARGET - from + 24) % 24, k = racing * racing * (3 - 2 * racing); // Toujours vers l'avant ; départ et arrêt en douceur
    return from + turn * k;
}
/** Angles des aiguilles (rad, sens horaire depuis 12 h). La seconde avance par petits sauts, comme une vraie horloge de gare. */
export function handAngles():{ hours:number, minutes:number } {
    const h = shownHours();
    return { hours:(h % 12) / 12 * Math.PI * 2, minutes:(h % 1) * Math.PI * 2 };
}
/** La cloche a sonné : les horloges courent vers 23:47. */
export function raceToDeparture():void {
    if( racing >= 0 ) return;
    from   = now();
    racing = 0;
}
hooksRenderLoop.set("real_time", (dt:number) => { if( racing >= 0 ) racing = Math.min(1, racing + Math.min(dt, 0.1) / RACE); });

const two = (n:number) => String(n).padStart(2, "0");
/** « 21:08 », à l'heure du joueur. */
export function clockText(date = new Date()):string { return `${two(date.getHours())}:${two(date.getMinutes())}`; }
/** « 27/12/2026 à 21:08 » : le composteur. */
export function stampText(date = new Date()):string { return `${two(date.getDate())}/${two(date.getMonth() + 1)}/${date.getFullYear()} à ${clockText(date)}`; }
