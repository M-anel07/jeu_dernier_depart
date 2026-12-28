// src/wagon/inventory.ts
import { isPlaying } from "./controls/mouse.ts";
import { onStowed, type Document } from "./hands.ts";
import { playerLock } from "./player.ts";
import { drawSign } from "./signage.ts";

/*
    Le sac du voyageur : tout ce qu'il a lu ou ramassé y reste et peut être revu à tout moment.

    C'est une sacoche de cuir : les documents en dépassent en éventail, chacun avec son VRAI dessin
    (le même que celui qu'on tient en main). I l'ouvre et la ferme ; les flèches (ou Q / D) font défiler
    et le document choisi se lève ; E le sort, puis E le range. Ce n'est pas un écran de pause : la
    gare continue de vivre derrière. Quand on y range quelque chose, un mot bref le confirme.
    Les touches sont distribuées par interactions.ts ; ce module ne gère que le contenu et
    l'affichage (HTML déclaré dans index.html, mise en forme dans style.css).
*/

interface Entry { name:string, document:Document, card:HTMLCanvasElement }

const entries:Entry[] = [];
let selected = 0;

const panel = document.getElementById("bag");
const cards = document.getElementById("bag-cards");
const label = document.getElementById("bag-name");
const rank  = document.getElementById("bag-rank");
const count = document.getElementById("bag-count");
const badge = document.getElementById("bag-badge");
const toast = document.getElementById("bag-toast");

// Aperçu : le document dessiné dans un petit canvas, une seule fois
function preview(doc:Document):HTMLCanvasElement {
    const card = document.createElement("canvas");
    card.className = "bag-card";
    card.width = 504; card.height = 312; // Mêmes proportions que le document tenu en main (HANDS)
    drawSign(card.getContext("2d")!, card.width, card.height, { lines:doc.lines, background:doc.background, padding:0.06, decorate:doc.decorate });
    cards?.appendChild(card);
    return card;
}
// Place les documents en éventail autour du choix courant (la position est lue par style.css)
function render():void {
    if( count ) count.textContent = String(entries.length);
    entries.forEach(({ card }, i) => {
        const offset = i - selected, far = Math.abs(offset);
        card.style.setProperty("--d", String(Math.sign(offset) * Math.pow(far, 0.8))); // Les plus loin se serrent
        card.style.setProperty("--far", String(Math.min(far, 5)));
        card.style.zIndex = String(50 - far);
        card.classList.toggle("selected", offset === 0);
    });
    if( label ) label.textContent = entries[selected]?.name ?? "";
    if( rank )  rank.textContent  = `${selected + 1} / ${entries.length}`;
}

let fresh = ""; // Document qui vient d'entrer dans le sac : annoncé une fois rangé
// Garde un document dans le sac (une seule fois chacun)
export function keep(name:string, doc:Document):void {
    const known = entries.findIndex(entry => entry.name === name);
    if( known >= 0 ) selected = known;
    else {
        selected = entries.push({ name, document:doc, card:preview(doc) }) - 1;
        if( isPlaying() ) fresh = name;
    }
    render();
}
let hideToast = 0;
onStowed.push(() => {
    if( !fresh || !toast ) return;
    toast.textContent = `Rangé dans le sac : ${fresh}`;
    fresh = "";
    toast.classList.add("shown");
    badge?.classList.add("bump");
    window.clearTimeout(hideToast);
    hideToast = window.setTimeout(() => { toast.classList.remove("shown"); badge?.classList.remove("bump"); }, 2600);
});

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
    document.body.classList.toggle("bag-open", open);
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
