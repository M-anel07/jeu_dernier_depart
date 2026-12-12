// src/wagon/inquiry.ts

/*
    L'enquête du voyageur. Trois verrous successifs reposent sur ce que le voyageur a LU, jamais sur
    un échec : on lit et on comprend avant d'agir.

      1. L'arrêt d'urgence reste plombé tant qu'il n'a pas de quoi constater l'incident : le billet
         de la place 42, le reçu de la consigne n°42 et au moins deux des trois preuves du quai
         (journal, note, valise).
      2. L'aiguillage du dépôt ne se règle qu'une fois lues au moins deux des trois pièces de l'atelier
         (rapport, post-it, photos de l'équipe).
      3. La consigne n°42 ne s'ouvre qu'avec le billet, le reçu et les pièces de l'atelier : c'est
         exactement ce qui a déjà été exigé avant le départ et à la halte, donc la porte s'ouvre
         toujours à l'arrivée, sans jamais bloquer la partie.
    Tout se trouve avant d'avoir besoin de s'en servir : on peut toujours redescendre chercher.
*/

export type Clue = "billet" | "recu" | "journal" | "note" | "valise" | "rapport" | "postit" | "photos";
const PROOFS:readonly Clue[]       = ["journal", "note", "valise"];   // Preuves du quai et de la halle
const DEPOT_PROOFS:readonly Clue[] = ["rapport", "postit", "photos"]; // Pièces de l'atelier
const PROOFS_NEEDED       = 2;
const DEPOT_PROOFS_NEEDED = 2;

const found = new Set<Clue>();
export function addClue(clue:Clue):void {
    found.add(clue);
}
export function hasClue(clue:Clue):boolean {
    return found.has(clue);
}
// Nombre de pièces d'une liste déjà lues
function count(list:readonly Clue[]):number {
    return list.filter(clue => found.has(clue)).length;
}

/* 1. LEVIER D'ARRÊT D'URGENCE */
export function leverReady():boolean {
    return found.has("billet") && found.has("recu") && count(PROOFS) >= PROOFS_NEEDED;
}
// Ce qui manque encore, en clair, pour que le joueur sache où chercher
export function missingClues():string {
    const missing:string[] = [];
    if( !found.has("billet") ) missing.push("le billet de la place 42");
    if( !found.has("recu") ) missing.push("le reçu de la consigne 42");
    const left = PROOFS_NEEDED - count(PROOFS);
    if( left > 0 ) missing.push(`${left} preuve${left > 1 ? "s" : ""} (journal, note, valise)`);
    return missing.join(", ");
}

/* 2. AIGUILLAGE DU DÉPÔT */
export function switchReady():boolean {
    return count(DEPOT_PROOFS) >= DEPOT_PROOFS_NEEDED;
}
export function missingDepotClues():string {
    const left = DEPOT_PROOFS_NEEDED - count(DEPOT_PROOFS);
    return `${left} pièce${left > 1 ? "s" : ""} de l'atelier (rapport, post-it, photos)`;
}

/* 3. CONSIGNE N°42 */
export function lockerReady():boolean {
    return found.has("billet") && found.has("recu") && switchReady();
}
