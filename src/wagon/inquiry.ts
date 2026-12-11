// src/wagon/inquiry.ts

/*
    L'enquête du voyageur. L'arrêt d'urgence reste plombé tant qu'il n'a pas de quoi constater
    l'incident : le billet trouvé place 42 et au moins deux des trois preuves lues à pied.
    On lit et on comprend avant de tirer. (Aucun échec : on peut redescendre à tout moment.)
*/

export type Clue = "billet" | "journal" | "note" | "valise";
const PROOFS:readonly Clue[] = ["journal", "note", "valise"];
const PROOFS_NEEDED = 2;

const found = new Set<Clue>();
export function addClue(clue:Clue):void {
    found.add(clue);
}
// Nombre de preuves déjà lues
function proofs():number {
    return PROOFS.filter(clue => found.has(clue)).length;
}
export function leverReady():boolean {
    return found.has("billet") && proofs() >= PROOFS_NEEDED;
}
// Ce qui manque encore, en clair, pour que le joueur sache où chercher
export function missingClues():string {
    const missing:string[] = [];
    if( !found.has("billet") ) missing.push("le billet de la place 42");
    const left = PROOFS_NEEDED - proofs();
    if( left > 0 ) missing.push(`${left} preuve${left > 1 ? "s" : ""} (journal, note, valise)`);
    return missing.join(" et ");
}
