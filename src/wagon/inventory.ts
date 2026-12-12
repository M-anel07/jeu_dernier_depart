// src/wagon/inventory.ts
import type { Document } from "./hands.ts";
import { playerLock } from "./player.ts";

/*
    Le sac du voyageur : tout ce qu'il a lu ou ramassé y reste et peut être revu à tout moment.

    I ouvre et ferme le sac ; les flèches (ou Q / D) choisissent ; E sort le document, puis E le
    range. Ce n'est pas un écran de pause : la gare continue de vivre derrière le panneau.
    Les touches sont distribuées par interactions.ts ; ce module ne gère que le contenu et
    l'affichage (HTML déclaré dans index.html).
*/

interface Entry { name:string, document:Document }

const entries:Entry[] = [];
let selected = 0;

const panel = document.getElementById("bag");
const list  = document.getElementById("bag-list");
const badge = document.getElementById("bag-count");

// Reconstruit la liste et le compteur (textContent : aucun HTML interprété)
function render():void {
    if( badge ) badge.textContent = String(entries.length);
    list?.replaceChildren(...entries.map((entry, i) => {
        const item = document.createElement("li");
        item.textContent = entry.name;
        if( i === selected ) item.className = "selected";
        return item;
    }));
}

// Garde un document dans le sac (une seule fois chacun)
export function keep(name:string, doc:Document):void {
    const known = entries.findIndex(entry => entry.name === name);
    if( known >= 0 ) selected = known;
    else selected = entries.push({ name, document:doc }) - 1;
    render();
}
// Le sac a-t-il déjà été ouvert une fois ? (wake.ts retire alors le rappel « le billet est dans le sac »)
let opened = false;
export function hasOpenedBag():boolean {
    return opened;
}
export function isBagOpen():boolean {
    return playerLock.bag;
}
export function toggleBag(open:boolean):void {
    if( open ) opened = true;
    playerLock.bag = open; // Sac ouvert : le voyageur ne marche pas
    if( panel ) panel.hidden = !open;
    render();
}
// Déplace la sélection, en bouclant aux extrémités
export function selectInBag(step:number):void {
    if( !entries.length ) return;
    selected = (selected + step + entries.length) % entries.length;
    render();
}
// Sort le document choisi (le sac se referme)
export function takeFromBag():Document | null {
    const entry = entries[selected];
    toggleBag(false);
    return entry?.document ?? null;
}
