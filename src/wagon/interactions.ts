// src/wagon/interactions.ts
import { Color3, Mesh, MeshBuilder, Vector3, type AbstractMesh } from "@babylonjs/core";
import { highlightLayer, scene } from "./base.ts";
import { LOCKER, PALETTE, STATION, WAGON } from "./config.ts";
import { hooksKeyPress } from "./controls/keyboard.ts";
import { isPlaying } from "./controls/mouse.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { handsBusy, holdDocument, isHolding, onStowed, putAway, type Document } from "./hands.ts";
import { setPrompt } from "./hud.ts";
import { createMaterial, seededRandom } from "./materials.ts";
import { agedPaper, agedTicket, wornPaperMaterial, wornTicket } from "./wear.ts";
import { think } from "./narrative.ts";
import { flashbackActive, playFlashback } from "./flashback.ts";
import { ANNEX_SPOTS, ARCHIVE_SPOTS } from "./annex.ts";
import { VILLAGE_SPOTS } from "./village.ts";
import { drawTeamWall, teamWallPosition, teamWallMeshes } from "./depot_wall.ts";
import { switchPosition, switchVisuals, throwSwitch } from "./switches.ts";
import { bellMeshes, bellPosition, ringBell } from "./props.ts";
import { postIt, postItPosition } from "./clues.ts";
import { suitcaseModel } from "./environment.ts";
import { triggerEnding } from "./ending.ts";
import { playerCamera, playerLock, playerOnBoard, playerRoot, playerSeated, sitDown, standUp } from "./player.ts";
import { isMapOpen } from "./map.ts";
import { isBagOpen, keep, selectInBag, takeFromBag, toggleBag } from "./inventory.ts";
import { memo, memoPosition, newspaper, newspaperPosition } from "./trail.ts";
import { route, SIT_MESSAGE, train, waitingForSeat } from "./game/wagon_onRails.ts";
import { leverItem } from "./game/lever_controls.ts";
import { canDescend, descend, doorPrompt, exitSide, haltPrompt, useDoor } from "./game/wagon_player_collision.ts";
import { addClue, lockerReady, switchReady } from "./inquiry.ts";
import { lockerDoor, lockerTicket, openLocker } from "./locker.ts";
import { stampText } from "./real_time.ts";
import { playMetalHit } from "./audio.ts";
import { unlockDoors } from "./train_doors.ts";
import { wagonRoot } from "./wagon.ts";
import { addToZones } from "./zones.ts";

/*
    Objets à examiner ou actionner : journal, note, valise, cloche, billet de la place 42, sièges,
    levier, rapport et post-it du dépôt, consigne du terminus.

    Une seule touche pour agir : E (prendre, lire, ranger, s'asseoir, monter). Il suffit de regarder
    à peu près l'objet. Tout ce qui est lu reste dans le sac, ouvert avec I.
    Aucune action ne dépend du clic souris (le clic ne sert qu'à capturer ou reprendre la souris).
*/

const INK = "#111827";
const LUGGAGE_PAPER = "#d9cdb4"; // Carton de l'étiquette

// Le billet que le voyageur a en arrivant : un billet ordinaire, à peine froissé
const OWN_TICKET:Document = {
    background:"#efe9da",
    decorate  :(ctx, w, h) => agedPaper(ctx, w, h, 11, false),
    cutout    :true,
        lines:[
        { text:"BILLET - vendredi 13 mars 2026", size:0.09, color:"#1e3a5f", weight:700, align:"center" },
        { text:"Train 8847",   size:0.2,  color:INK, weight:700, align:"center" },
        { text:"Départ 23:47", size:0.13, color:INK, align:"center" },
        { text:"Voiture 6  ·  Place 42", size:0.13, color:INK, weight:700, align:"center" },
    ],
};
// Celui qui l'attend place 42 : le même, taché, troué et déchiré
const TICKET:Document = {
    background:"#efe9da",
    cutout    :true,
    decorate  :agedTicket,
    lines:[
        { text:"BILLET - vendredi 13 mars 2026", size:0.09, color:"#7f1d1d", weight:700, align:"center" },
        { text:"Train 8847",   size:0.2,  color:INK, weight:700, align:"center" },
        { text:"Départ 23:47", size:0.13, color:INK, align:"center" },
        { text:"Voiture 6  ·  Place 42", size:0.13, color:INK, weight:700, align:"center" },
    ],
};
/* Nom du passager sur l'étiquette : écrit à la main, puis rendu presque illisible
   (lettres grattées, traits de rature, tache d'encre). Le joueur devine sans jamais être sûr. */
function scratchedName(ctx:CanvasRenderingContext2D, width:number, height:number):void {
    const name = "Camille Laurent";
    const size = height * 0.155, y = height * 0.73;
    const rand = seededRandom(642); // Mêmes ratures à chaque lecture
    ctx.save();
    ctx.font         = `italic 600 ${size}px "Segoe Print", "Comic Sans MS", cursive`;
    ctx.textAlign    = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle    = "#1e293b";
    ctx.fillText(name, width / 2, y);
    const textWidth = ctx.measureText(name).width;
    const left      = width / 2 - textWidth / 2;

    // 1. Lettres grattées : petits traits de la couleur du carton par-dessus certaines zones
    ctx.strokeStyle = LUGGAGE_PAPER;
    ctx.lineCap     = "round";
    for (const zone of [0.2, 0.62, 0.9]) {
        for (let i = 0; i < 22; i++) {
            const x  = left + textWidth * zone + (rand() - 0.5) * size * 0.8;
            const dy = (rand() - 0.5) * size;
            ctx.lineWidth = size * (0.03 + rand() * 0.07);
            ctx.beginPath();
            ctx.moveTo(x - size * 0.18, y + dy + size * 0.12);
            ctx.lineTo(x + size * 0.18, y + dy - size * 0.12);
            ctx.stroke();
        }
    }
    // 2. Rature : traits tremblés en travers du nom
    ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
    for (const offset of [-0.08, 0.14]) {
        ctx.lineWidth = size * 0.07;
        ctx.beginPath();
        ctx.moveTo(left - size * 0.2, y + offset * size);
        for (let k = 1; k <= 12; k++) ctx.lineTo(left + textWidth * k / 12, y + offset * size + (rand() - 0.5) * size * 0.3);
        ctx.stroke();
    }
    // 3. Tache d'encre au début du nom de famille, avec quelques éclaboussures
    const bx = left + textWidth * 0.55;
    ctx.fillStyle = "rgba(10, 15, 35, 0.92)";
    ctx.filter    = `blur(${size * 0.025}px)`; // Bord légèrement bu par le carton
    for (let i = 0; i < 26; i++) {
        const angle = rand() * Math.PI * 2;
        const far   = i < 18 ? rand() * size * 0.3 : size * (0.4 + rand() * 0.5);
        const r     = i < 18 ? size * (0.1 + rand() * 0.18) : size * 0.035;
        ctx.beginPath();
        ctx.arc(bx + Math.cos(angle) * far, y + Math.sin(angle) * far * 0.7, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

// L'étiquette de la valise abandonnée
const LUGGAGE:Document = {
    background:LUGGAGE_PAPER,
    cutout    :true,
    // Carton usé d'abord, puis le nom gratté, raturé et taché d'encre par-dessus
    decorate  :(ctx, w, h) => { agedPaper(ctx, w, h, 16); scratchedName(ctx, w, h); },
    lines:[
        { text:"BAGAGE ABANDONNÉ", size:0.1, color:"#7f1d1d", weight:700, align:"center" },
        { text:"Voiture 6.",       size:0.2, color:INK, weight:700, align:"center" },
        { text:"\u00a0",          size:0.3 }, // Place réservée au nom, dessiné par scratchedName()
    ],
};
// Le reçu de la consigne n°42 : il relie la consigne du terminus à la place 42 de la voiture 6
const RECEIPT:Document = {
    background:"#e2dcc8",
    cutout    :true,
    decorate  :(ctx, w, h) => agedPaper(ctx, w, h, 17),
    lines:[
        { text:"CONSIGNE N°42 - REÇU DE DÉPÔT", size:0.075, color:"#7f1d1d", weight:700, align:"center" },
        { text:"Train 8847. Voiture 6. Place 42.", size:0.09, color:INK, weight:700, align:"center" },
        { text:"Déposé : vendredi 13 mars 2026, 23:12.", size:0.07, color:INK, align:"center" },
        { text:"À retirer à l'arrivée du train.", size:0.075, color:INK, align:"center" },
    ],
};
// La procédure de départ, affichée à côté de la cloche : on la lit avant de sonner
const PROCEDURE:Document = {
    background:"#e6e1d0",
    cutout    :true,
    decorate  :(ctx, w, h) => agedPaper(ctx, w, h, 18),
    lines:[
        { text:"PROCÉDURE DE DÉPART", size:0.11, color:"#7f1d1d", weight:700, align:"center" },
        { text:"1. La cloche libère les portes.", size:0.095, color:INK, align:"center" },
        { text:"2. Voyageurs assis avant tout départ.", size:0.085, color:INK, align:"center" },
    ],
};
// La lettre oubliée sur un banc de la salle d'attente
const LETTER:Document = {
    background:"#efe6cf",
    cutout    :true,
    decorate  :(ctx, w, h) => agedPaper(ctx, w, h, 19, true),
    lines:[
        { text:"Mon grand,", size:0.11, color:INK, font:`"Segoe Print", cursive` },
        { text:"Je t'attends sur le quai, au terminus. Voiture 6, m'a dit ta tante.", size:0.075, color:INK, align:"center", font:`"Segoe Print", cursive` },
        { text:"Le train du soir passe le viaduc. Tu me feras signe.", size:0.07, color:INK, align:"center", font:`"Segoe Print", cursive` },
        { text:"Maman - 13 mars", size:0.09, color:"#7f1d1d", align:"center", font:`"Segoe Print", cursive` },
    ],
};
// Le dessin d'enfant des objets trouvés : un train penché
const DRAWING:Document = {
    background:"#f4efe0",
    cutout    :true,
    decorate  :(ctx, w, h) => {
        agedPaper(ctx, w, h, 20);
        ctx.save();
        ctx.translate(w * 0.5, h * 0.56);
        ctx.rotate(0.18);
        ctx.lineWidth = w * 0.008;
        ctx.strokeStyle = "#1d4ed8";
        for (let i = -1; i <= 1; i++) { // Trois voitures aux crayons de couleur, et leurs roues
            ctx.strokeRect(i * w * 0.25 - w * 0.11, -h * 0.13, w * 0.22, h * 0.22);
            ctx.strokeRect(i * w * 0.25 - w * 0.06, -h * 0.08, w * 0.05, h * 0.08);
            for (const dx of [-0.06, 0.06]) { ctx.beginPath(); ctx.arc(i * w * 0.25 + w * dx, h * 0.13, h * 0.04, 0, Math.PI * 2); ctx.stroke(); }
        }
        ctx.strokeStyle = "#b91c1c";
        for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-w * 0.42 - k * 4, -h * 0.12 + k * h * 0.055); ctx.lineTo(-w * 0.34, -h * 0.12 + k * h * 0.055); ctx.stroke(); }
        ctx.restore();
    },
    lines:[
        { text:"MAMAN IL VA TROP VITE", size:0.1, color:"#b91c1c", weight:700, align:"center", font:`"Segoe Print", cursive` },
        { text:"\u00a0", size:0.55 },
    ],
};
// Photos de l'équipe de maintenance : le mur du dépôt, en plus petit entre les mains du voyageur
const TEAM_PHOTOS:Document = {
    background:"#6b5236",
    decorate  :drawTeamWall,
    lines     :[],
};
// Le billet final, trouvé dans la consigne
const lastTicket = ():Document => ({ // Composté à l'instant même : date et heure réelles du joueur
    background:"#f6efdc",
    cutout    :true,
    decorate  :wornTicket,
    lines:[
        { text:"Voyageur inconnu.", size:0.11, color:"#7f1d1d", weight:700, align:"center" },
        { text:"Vendredi 13 mars 2026. Départ 23:47.", size:0.07, color:INK, align:"center" },
        { text:"Train 8847. Voiture 6. Place 42.",     size:0.09,  color:INK, weight:700, align:"center" },
        { text:"Arrivée : jamais.", size:0.15, color:INK, weight:700, align:"center" },
        { text:`Composté le ${stampText()}`, size:0.062, color:"#3b3f8f", weight:700, align:"center", font:`"Consolas", monospace` },
    ],
});

// Le rapport de maintenance, signalé trois fois et ignoré
const REPORT:Document = {
    background:"#eceae3",
    decorate  :(ctx, w, h) => agedPaper(ctx, w, h, 14, true),
    cutout    :true,
        lines:[
        { text:"RAPPORT DE MAINTENANCE",                size:0.09,  color:"#7f1d1d", weight:700, align:"center" },
        { text:"Rame 8847. Signalement n°3.",           size:0.1,   color:INK, weight:700 },
        { text:"Défaut de freinage, voiture 6.",        size:0.1,   color:INK },
        { text:"Statut : reporté.",                     size:0.1,   color:"#b91c1c", weight:700 },
        { text:"Motif : maintien du service vendredi.", size:0.085, color:INK },
        { text:"À traiter après le week-end.",          size:0.085, color:INK },
        // Deux lignes courtes et centrées : les pouces qui tiennent la feuille ne masquent rien
        { text:"Antécédent : accident du 8 novembre 2024.", size:0.058, color:"#7f1d1d", weight:700, align:"center" },
        { text:"Rame interdite de circulation.",            size:0.058, color:"#7f1d1d", weight:700, align:"center" },
    ],
};
// Le journal du lendemain du premier accident
const PRESS:Document = {
    background:"#d8d2c2",
    decorate  :(ctx, w, h) => agedPaper(ctx, w, h, 12, true),
    cutout    :true,
        lines:[
        { text:"LA VOIX DU RAIL - samedi 9 novembre 2024", size:0.07,  color:INK, weight:700, align:"center" },
        { text:"La rame 8847 percute un butoir",          size:0.105, color:"#7f1d1d", weight:700, align:"center" },
        { text:"Hier soir, 8 novembre, les freins de la voiture 6 n'ont pas répondu.", size:0.075, color:INK, align:"center" },
        { text:"La ligne est fermée. La rame ne doit plus circuler.",                  size:0.075, color:INK, align:"center" },
    ],
};
// La note aux agents, datée de ce soir
const MEMO:Document = {
    background:"#e6e1d0",
    decorate  :(ctx, w, h) => agedPaper(ctx, w, h, 13, true),
    cutout    :true,
        lines:[
        { text:"NOTE AUX AGENTS - 13 mars 2026", size:0.08,  color:"#7f1d1d", weight:700, align:"center" },
        { text:"La rame 8847 reprend le service ce soir, départ 23:47.",    size:0.085, color:INK, weight:700, align:"center" },
        { text:"Ne pas évoquer l'arrêté du 8 novembre 2024 aux voyageurs.", size:0.075, color:INK, align:"center" },
    ],
};
// Le post-it collé sur la machine
const NOTE:Document = {
    background:"#f2d95c",
    decorate  :(ctx, w, h) => agedPaper(ctx, w, h, 15, false),
    cutout    :true,
        lines:[
        { text:"J'ai prévenu trois fois. Personne n'a répondu.", size:0.14, color:INK, align:"center", font:`"Segoe Print", "Comic Sans MS", cursive` },
        { text:"Comme avant le 8 novembre 2024.",               size:0.085, color:"#7f1d1d", align:"center", font:`"Segoe Print", "Comic Sans MS", cursive` },
    ],
};

interface Interactable {
    hitbox   : Mesh;             // Zone de visée (invisible)
    visuals  : Mesh[];           // Meshes mis en surbrillance
    label    : string | (() => string); // Texte de l'invite (fixe ou selon l'état)
    reach   ?: number;           // Portée propre (m), sinon REACH
    precise ?: boolean;          // true : il faut le viser (pas de tolérance), pour les sièges
    available: () => boolean;
    use      : () => void;
}

function hitbox(name:string, size:number, position:Vector3, parent:AbstractMesh["parent"] = null):Mesh {
    const box = MeshBuilder.CreateBox(name, { size }, scene);
    box.parent    = parent;
    box.position  = position.clone();
    box.isVisible = false;
    return box;
}

/* BILLET posé sur le siège 42 */
// Papiers posés dans le décor : texture de papier usé (jaunie, tachée, bords rongés), jamais neuve
const paper    = wornPaperMaterial("interactions.paper", 21);
const reportPaper = wornPaperMaterial("interactions.report.paper", 22, "#dcd8cb");
const receiptPaper = wornPaperMaterial("interactions.receipt.paper", 23, "#e0d9c4");
const ticketMesh = MeshBuilder.CreateBox("interactions.ticket", { width:0.3, height:0.012, depth:0.16 }, scene);
ticketMesh.parent     = wagonRoot;
ticketMesh.position.set(0.9, WAGON.FLOOR_Y + 0.51, -0.95);
ticketMesh.rotation.y = 0.35;
ticketMesh.material   = paper;
addToZones(ticketMesh, ["wagon"]);
let ticketTaken = false;

/* VALISE abandonnée dans le hall : un clone du modèle (une instance ne se surligne pas seule) */
const H = STATION.PLATFORM.HEIGHT;
const suitcase = suitcaseModel.clone("interactions.suitcase");
suitcase.isVisible = true;
suitcase.position.set(8.6, H, 37);
suitcase.rotation.y = -0.5;
suitcase.checkCollisions = true;
addToZones(suitcase, ["hall"]);

/* RAPPORT DE MAINTENANCE posé sur l'établi du dépôt */
const report = MeshBuilder.CreateBox("interactions.report", { width:0.42, height:0.015, depth:0.3 }, scene);
report.position.set(48, H + 0.93, 111.15);
report.rotation.y = -0.2;
report.material   = reportPaper;
addToZones(report, ["depot"]);

/* REÇU (objets trouvés) et CLÉ (archives) : annex.ts ; LETTRE et DESSIN : dans le village (village.ts) */
function sheet(name:string, position:Vector3, yaw:number, zone:"annex" | "archive" | "village"):Mesh {
    const mesh = MeshBuilder.CreateBox(name, { width:0.34, height:0.012, depth:0.24 }, scene);
    mesh.position.copyFrom(position);
    mesh.rotation.y = yaw;
    mesh.material   = receiptPaper;
    addToZones(mesh, [zone]);
    return mesh;
}
const receipt = sheet("interactions.receipt", ANNEX_SPOTS.receipt, -0.4, "annex");
const letter  = sheet("interactions.letter",  VILLAGE_SPOTS.letter,   0.3, "village");
const drawing = sheet("interactions.drawing", VILLAGE_SPOTS.drawing,  1.9, "village");
// La clé : anneau, tige et étiquette « 42 » en laiton, légèrement lumineuse pour être vue
const brass = createMaterial("interactions.brass", { color:new Color3(0.8, 0.62, 0.2), emissive:new Color3(0.35, 0.26, 0.05), specular:0.6 });
const keyMesh = Mesh.MergeMeshes([
    MeshBuilder.CreateTorus("interactions.key.ring", { diameter:0.11, thickness:0.022, tessellation:16 }, scene),
    MeshBuilder.CreateBox("interactions.key.stem", { width:0.16, height:0.02, depth:0.025 }, scene),
    MeshBuilder.CreateBox("interactions.key.tooth", { width:0.025, height:0.02, depth:0.07 }, scene),
].map((part, i) => { part.position.set([0, 0.13, 0.19][i], 0, i === 2 ? 0.03 : 0); return part; }), true)!;
keyMesh.name = "interactions.key";
keyMesh.material = brass;
keyMesh.position.copyFrom(ARCHIVE_SPOTS.key);
addToZones(keyMesh, ["archive"]);
let procedureRead = false; // La consigne de la cloche a-t-elle été lue ?

let lastTicketRead = false; // Le billet final a-t-il été lu ?
// Objets ramassés : une fois pris, ils DISPARAISSENT du décor (on les relit dans le sac, I)
const taken = new Set<string>();
function pickUp(id:string, ...meshes:AbstractMesh[]):void {
    taken.add(id);
    meshes.forEach(mesh => mesh.setEnabled(false));
}

// Montre un document et le garde dans le sac
function read(name:string, doc:Document):void {
    holdDocument(doc);
    keep(name, doc);
}
keep("Mon billet", OWN_TICKET); // Celui qu'on a en arrivant

/* SIÈGES où l'on peut s'asseoir (les autres sont encombrés de bagages) */
const SEAT_42 = new Vector3(1.15, 0, -1.0);
const seats:Interactable[] = [
    SEAT_42, new Vector3(1.15, 0, 0.2), new Vector3(1.15, 0, 1.4), new Vector3(-1.15, 0, 1.4),
    new Vector3(1.15, 0, -2.2), new Vector3(1.15, 0, -3.4), new Vector3(-1.15, 0, -1.0), new Vector3(-1.15, 0, -4.6),
].map((seat, i) => ({
    hitbox   : hitbox(`interactions.seat.${i}`, 0.75, new Vector3(Math.sign(seat.x) * 0.95, WAGON.FLOOR_Y + 0.6, seat.z), wagonRoot),
    visuals  : [],
    label    : seat === SEAT_42 ? "E : s'asseoir à la place 42" : "E : s'asseoir",
    reach    : 2,
    precise  : true,
    // La place 42 n'est libre qu'une fois le billet ramassé
    available: () => playerOnBoard && !playerSeated && (seat !== SEAT_42 || ticketTaken),
    use      : () => {
        sitDown(seat);
        if( seat === SEAT_42 ) think("sit");
    },
}));

/* PORTES DE DESCENTE : il faut VISER la porte pour descendre. Un E donné près du levier ne fait donc
   jamais descendre par erreur (le levier et la porte sont deux objets distincts, choisis au réticule).
   Le quai est à droite (+X), sauf au terminus où la consigne est à gauche (-X). */
const exits:Interactable[] = ([1, -1] as const).map(side => ({
    hitbox   : hitbox(`interactions.exit.${side}`, 1.1, new Vector3(side * (WAGON.HALF_WIDTH - 0.15), WAGON.FLOOR_Y + 1.0, WAGON.DOOR_Z), wagonRoot),
    visuals  : [],
    label    : "E : descendre",
    reach    : 2.4,
    precise  : true,
    available: () => canDescend() && exitSide() === side,
    use      : descend,
}));

/* CONSIGNE N°42 : fermée tant que le voyageur n'a pas le billet, le reçu et les pièces de l'atelier
   (inquiry.ts : tout cela a déjà été exigé avant le départ et à la halte, donc elle s'ouvre toujours).
   Premier E : la porte s'ouvre. Second E : on prend le billet final. */
let lockerState:"closed" | "opening" | "open" = "closed";

const items:Interactable[] = [
    leverItem,
    {
        hitbox   : hitbox("interactions.ticket.hit", 0.55, ticketMesh.position, wagonRoot),
        visuals  : [ticketMesh],
        label    : "E : prendre le billet de la place 42",
        available: () => !ticketTaken && playerOnBoard,
        use      : () => {
            ticketTaken = true;
            addClue("billet");
            pickUp("billet", ticketMesh);
            read("Billet de la place 42", TICKET);
            think("ticket");
            playFlashback("place42"); // Souvenir bref : le haut du siège et l'heure figée
        },
    },
    {
        hitbox   : hitbox("interactions.press.hit", 0.7, newspaperPosition),
        visuals  : [newspaper],
        label    : "E : lire le journal",
        available: () => !playerOnBoard && !taken.has("journal"),
        use      : () => { pickUp("journal", newspaper); read("Journal du 9 novembre 2024", PRESS); addClue("journal"); think("press"); playFlashback("accident"); },
    },
    {
        hitbox   : hitbox("interactions.memo.hit", 0.55, memoPosition),
        visuals  : [memo],
        label    : "E : lire la note",
        available: () => !playerOnBoard && !taken.has("note"),
        use      : () => { pickUp("note", memo); read("Note aux agents", MEMO); addClue("note"); think("memo"); },
    },
    {
        hitbox   : hitbox("interactions.suitcase.hit", 0.9, suitcase.position.add(new Vector3(0, 0.35, 0))),
        visuals  : [suitcase],
        label    : "E : examiner la valise",
        available: () => !playerOnBoard && !taken.has("valise"),
        use      : () => { pickUp("valise", suitcase); read("Étiquette de la valise", LUGGAGE); addClue("valise"); think("luggage"); },
    },
    {
        hitbox   : hitbox("interactions.letter.hit", 0.6, letter.position),
        visuals  : [letter],
        label    : "E : lire la lettre",
        available: () => !playerOnBoard && !taken.has("lettre"),
        use      : () => { pickUp("lettre", letter); read("Lettre d'une mère", LETTER); addClue("lettre"); think("letter"); },
    },
    {
        hitbox   : hitbox("interactions.drawing.hit", 0.6, drawing.position),
        visuals  : [drawing],
        label    : "E : regarder le dessin",
        available: () => !playerOnBoard && !taken.has("dessin"),
        use      : () => { pickUp("dessin", drawing); read("Dessin d'enfant", DRAWING); think("drawing"); playFlashback("enfant"); },
    },
    {
        hitbox   : hitbox("interactions.key.hit", 0.6, keyMesh.position),
        visuals  : [keyMesh],
        label    : "E : prendre la clé de la consigne 42",
        available: () => !playerOnBoard && !taken.has("cle"),
        use      : () => { pickUp("cle", keyMesh); addClue("cle"); playMetalHit(0.15); think("key"); },
    },
    {
        // Reçu de la consigne n°42 : le lien entre la consigne du terminus et la place 42
        hitbox   : hitbox("interactions.receipt.hit", 0.6, receipt.position),
        visuals  : [receipt],
        label    : "E : ramasser le reçu",
        available: () => !playerOnBoard && !taken.has("recu"),
        use      : () => { pickUp("recu", receipt); read("Reçu de la consigne 42", RECEIPT); addClue("recu"); think("receipt"); },
    },
    {
        // Cloche de départ : elle sonne autant de fois qu'on le veut (aucun écran ne s'ouvre)
        hitbox   : hitbox("interactions.bell.hit", 0.8, bellPosition),
        visuals  : bellMeshes,
        label    : () => procedureRead ? "E : sonner la cloche de départ" : "E : lire la procédure de départ",
        available: () => !playerOnBoard,
        // D'abord la consigne (la voix explique à quoi sert la cloche), ensuite seulement on sonne
        use      : () => {
            if( !procedureRead ) { procedureRead = true; holdDocument(PROCEDURE); think("rule"); return; }
            ringBell(); unlockDoors(); think("bell");
        },
    },
    {
        hitbox   : hitbox("interactions.report.hit", 0.7, report.position),
        visuals  : [report],
        label    : "E : lire le rapport de maintenance",
        available: () => !playerOnBoard && !taken.has("rapport"),
        use      : () => {
            pickUp("rapport", report);
            read("Rapport de maintenance", REPORT);
            addClue("rapport");
            think("report");
            playFlashback("freins");
        },
    },
    {
        hitbox   : hitbox("interactions.postit.hit", 0.55, postItPosition),
        visuals  : [postIt],
        label    : "E : lire le post-it",
        available: () => !playerOnBoard && !taken.has("postit"),
        use      : () => { pickUp("postit", postIt); read("Post-it", NOTE); addClue("postit"); think("postit"); playFlashback("avertissement"); },
    },
    {
        // Mur de l'équipe de maintenance (salle des machines) : on examine les photos (le mur reste en place)
        hitbox   : hitbox("interactions.team.hit", 1.6, teamWallPosition),
        visuals  : teamWallMeshes,
        label    : "E : examiner les photos de l'équipe",
        reach    : 5,
        available: () => !playerOnBoard,
        use      : () => { read("Photos de l'équipe", TEAM_PHOTOS); addClue("photos"); think("photos"); playFlashback("equipe"); },
    },
    {
        // Levier d'aiguillage de la halte : il ne se règle qu'une fois l'atelier compris (inquiry.ts)
        hitbox   : hitbox("interactions.switch.hit", 1.1, switchPosition.add(new Vector3(0, 0.8, 0))),
        visuals  : switchVisuals,
        label    : () => route.set ? "Aiguillage réglé sur le tunnel"
            : switchReady() ? "E : régler l'aiguillage sur le tunnel"
            : "Aiguillage verrouillé. Il doit me manquer quelque chose.",
        reach    : 3.2,
        available: () => !playerOnBoard && train.state === "halted",
        use      : () => {
            if( route.set ) return;
            if( !switchReady() ) { playMetalHit(0.3); think("switchLocked"); return; }
            throwSwitch();
            think("switch");
        },
    },
    {
        hitbox   : hitbox("interactions.locker.hit", 1.2, LOCKER.POSITION.add(new Vector3(-0.2, 0.45, 0))),
        visuals  : lockerDoor,
        label    : () => lockerState === "open" ? "E : prendre le billet de la consigne 42"
            : lockerState === "opening" ? ""
            : lockerReady() ? "E : ouvrir la consigne 42 avec la clé" : "Fermée. Il doit me manquer quelque chose pour l'ouvrir.",
        available: () => !playerOnBoard && train.state === "arrived" && !lastTicketRead,
        use      : () => {
            if( lockerState === "opening" ) return;
            if( lockerState === "closed" ) {
                if( !lockerReady() ) { playMetalHit(0.3); think("lockerSealed"); return; }
                lockerState = "opening";
                openLocker();
                // La porte met LOCKER.OPEN_DURATION secondes à s'ouvrir : on attend avant de proposer le billet
                window.setTimeout(() => { lockerState = "open"; }, LOCKER.OPEN_DURATION * 1000);
                return;
            }
            lastTicketRead = true;
            pickUp("billetFinal", lockerTicket);
            holdDocument(lastTicket()); // Aucune pensée : c'est la fin (finale.ts) qui répond
        },
    },
];

items.push(...exits);
items.push(...seats);

const REACH = 3; // Distance maximale du personnage à l'objet (m)
let target:Interactable | null = null;

// Ranger le document ; ranger le billet final déclenche la fin de la partie
function stow():void {
    putAway();
    if( lastTicketRead ) triggerEnding();
}

const rolling = () => train.state === "departing" || train.state === "moving";
const AIM_CONE = Math.cos(32 * Math.PI / 180); // Tolérance de visée : 32° autour du réticule

// Objet disponible et à portée : d'abord celui que le réticule touche, sinon le mieux placé
// dans un cône devant les yeux (pas besoin de viser au pixel près)
function aimed():Interactable | null {
    if( isHolding() || isBagOpen() || flashbackActive() ) return null;
    const eyes = playerRoot.getAbsolutePosition().add(new Vector3(0, 1.2, 0));
    const near = items.filter(item => item.available()
        && Vector3.Distance(eyes, item.hitbox.getAbsolutePosition()) < (item.reach ?? REACH));
    if( !near.length ) return null;
    const ray = playerCamera.getForwardRay(9, playerCamera.getWorldMatrix(), playerCamera.globalPosition);
    const hit = near.find(item => !!scene.pickWithRay(ray, mesh => mesh === item.hitbox)?.hit);
    if( hit ) return hit;
    const loose = near.filter(item => !item.precise);
    if( !loose.length ) return null;
    // Produit scalaire de deux vecteurs unitaires = cosinus de l'angle entre eux
    const facing = (item:Interactable) =>
        Vector3.Dot(ray.direction, item.hitbox.getAbsolutePosition().subtract(playerCamera.globalPosition).normalize());
    const best = loose.reduce((a, b) => facing(b) > facing(a) ? b : a);
    return facing(best) > AIM_CONE ? best : null;
}

hooksRenderLoop.set("interactions.aim", () => {
    const next = aimed();
    if( next !== target ) {
        target?.visuals.forEach(mesh => highlightLayer.removeMesh(mesh));
        next?.visuals.forEach(mesh => highlightLayer.addMesh(mesh, Color3.FromHexString(PALETTE.HEX.AMBRE)));
        target = next;
    }
    const label  = typeof target?.label === "function" ? target.label() : target?.label;
    const action = isBagOpen()  ? ""
        : isHolding()           ? "E : ranger dans le sac"
        : label ?? (playerSeated ? (rolling() ? "Restez assis pendant la marche" : "E : se lever") : doorPrompt());
    // Levier actionné : le train attend que le voyageur s'asseye (wagon_onRails.ts)
    const sit = waitingForSeat() && !isHolding() ? SIT_MESSAGE : "";
    setPrompt("interactions", flashbackActive() ? "" : [sit, haltPrompt(), action].filter(Boolean).join("  ·  "));
});

// Choix dans le sac : flèches ou Q / D (codes physiques)
const PREVIOUS = ["ArrowLeft", "ArrowUp", "KeyA", "KeyW"];
const NEXT     = ["ArrowRight", "ArrowDown", "KeyD", "KeyS"];

// I pendant qu'on tient (ou qu'on range) un document : le sac s'ouvre dès que les mains sont libres
let bagWanted = false;
let fromBag   = false; // Le document tenu sort du sac : le ranger ramène au jeu, jamais au sac
onStowed.push(() => {
    if( bagWanted && !playerLock.frozen && !flashbackActive() ) toggleBag(true); // Un souvenir en attente patiente tant que le sac est ouvert
    bagWanted = fromBag = false;
});

// Un seul distributeur de touches, pour qu'un appui ne fasse jamais deux actions
hooksKeyPress.set("interactions.keys", (code:string) => {
    if( !isPlaying() || flashbackActive() || isMapOpen() ) return; // Plan déplié : seul M le replie (map.ts)
    if( isBagOpen() ) {
        if( code === "KeyI" ) toggleBag(false);
        else if( PREVIOUS.includes(code) ) selectInBag(-1);
        else if( NEXT.includes(code) ) selectInBag(1);
        else if( code === "KeyE" ) {
            const doc = takeFromBag();
            if( doc ) { fromBag = true; holdDocument(doc); }
        }
        return;
    }
    if( code === "KeyI" ) {
        if( isHolding() ) { bagWanted = !fromBag; stow(); }
        else if( handsBusy() ) bagWanted = !fromBag;
        else if( !playerLock.frozen ) toggleBag(true);
    } else if( code === "KeyE" ) {
        if( isHolding() ) stow();
        else if( target ) target.use();
        else if( playerSeated ) { if( !rolling() ) standUp(); } // On reste assis tant que la rame roule
        else useDoor();
    }
});
