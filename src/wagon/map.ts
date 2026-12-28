// src/wagon/map.ts
import { Curve3 } from "@babylonjs/core";
import { STATION, TERMINUS, TRACK_PATH } from "./config.ts";
import { hooksKeyPress } from "./controls/keyboard.ts";
import { isPlaying } from "./controls/mouse.ts";
import { flashbackActive } from "./flashback.ts";
import { depotProofCount, hasClue, proofCount } from "./inquiry.ts";
import { playerLock, playerOnBoard, playerRoot } from "./player.ts";
import { switchPosition } from "./switches.ts";
import { doorsUnlocked } from "./train_doors.ts";
import { route, train } from "./game/wagon_onRails.ts";
import { seededRandom, speckle, type Ctx } from "./materials.ts";
import { agedPaper } from "./wear.ts";

/*
    LE PLAN : une feuille pliée que le voyageur garde en poche. M le déplie et le replie en jeu ; on
    l'ouvre aussi depuis la pause (Échap).

    Il est dessiné À L'ÉCHELLE à partir des vraies coordonnées du décor (config.ts, annex.ts,
    village.ts) : un point (x, z) du monde devient un point du papier par une simple règle de trois,
    le nord (+Z) en haut. Le voyageur y a noté au crayon rouge ce qu'il lui reste à faire et entouré
    où aller. Trois feuilles : la gare et son village, le dépôt, le terminus ; celle où l'on se trouve
    est choisie toute seule.
*/

type P = [x:number, z:number];
interface Place { name:string; box:[x0:number, z0:number, x1:number, z1:number]; ruin?:boolean; label?:P } // label : position du nom si ce n'est pas sous le bâtiment
interface Goal { text:string; done:boolean; spots:P[] }
interface Region { title:string; sub:string; box:[number, number, number, number]; places:Place[]; goals:() => Goal[]; ground:(draw:Pen) => void }

const INK = "#22324a", RED = "#9c1c1c", HAND = `"Segoe Print", "Bradley Hand", cursive`;
const SHEET = { W:1400, H:920 }, FRAME = { x:64, y:64, w:800, h:792 }; // Feuille, et cadre du plan à gauche

const canvas = document.getElementById("map-sheet") as HTMLCanvasElement;
const panel  = document.getElementById("map")!, here = document.getElementById("map-here")!;
canvas.width = SHEET.W; canvas.height = SHEET.H;
const ctx = canvas.getContext("2d") as Ctx;

/* LA PLUME : convertit le monde (mètres) en papier (pixels), puis trace d'un trait un peu tremblé */
class Pen {
    readonly scale:number;
    private readonly ox:number; private readonly oy:number;
    private readonly rand = seededRandom(8847);
    constructor([x0, z0, x1, z1]:[number, number, number, number]) {
        this.scale = Math.min(FRAME.w / (x1 - x0), FRAME.h / (z1 - z0)); // Même échelle dans les deux sens
        this.ox = FRAME.x + (FRAME.w - (x1 - x0) * this.scale) / 2 - x0 * this.scale;
        this.oy = FRAME.y + (FRAME.h + (z1 - z0) * this.scale) / 2 + z0 * this.scale;
    }
    at([x, z]:P):P { return [this.ox + x * this.scale, this.oy - z * this.scale]; } // z monte, y descend
    line(points:P[], width = 2, color = INK, dash:number[] = []):void {
        ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.lineJoin = ctx.lineCap = "round";
        ctx.beginPath();
        points.forEach(p => { const [x, y] = this.at(p); ctx.lineTo(x + (this.rand() - 0.5) * 1.2, y + (this.rand() - 0.5) * 1.2); });
        ctx.stroke(); ctx.setLineDash([]);
    }
    fill([x0, z0, x1, z1]:[number, number, number, number], color:string):void {
        const [x, y] = this.at([x0, z1]);
        ctx.fillStyle = color; ctx.fillRect(x, y, (x1 - x0) * this.scale, (z1 - z0) * this.scale);
    }
    // Voie ferrée : un trait et des traverses perpendiculaires (tangente = écart entre deux points voisins)
    rails(points:P[]):void {
        this.line(points, 2.4);
        ctx.lineWidth = 2;
        for (let i = 1; i < points.length; i++) {
            const [ax, ay] = this.at(points[i - 1]), [bx, by] = this.at(points[i]), length = Math.hypot(bx - ax, by - ay) || 1;
            const nx = -(by - ay) / length * 6, ny = (bx - ax) / length * 6;
            ctx.beginPath(); ctx.moveTo(bx - nx, by - ny); ctx.lineTo(bx + nx, by + ny); ctx.stroke();
        }
    }
    // Bâtiment : contour épais et hachures ; en ruine, contour interrompu
    building({ name, box:[x0, z0, x1, z1], ruin, label }:Place):void {
        this.fill([x0, z0, x1, z1], ruin ? "rgba(34,50,74,0.05)" : "rgba(34,50,74,0.16)");
        const [px, py] = this.at([x0, z1]), w = (x1 - x0) * this.scale, h = (z1 - z0) * this.scale;
        ctx.save(); ctx.beginPath(); ctx.rect(px, py, w, h); ctx.clip();
        ctx.strokeStyle = "rgba(34,50,74,0.3)"; ctx.lineWidth = 1;
        if( !ruin ) for (let d = 0; d < w + h; d += 7) { ctx.beginPath(); ctx.moveTo(px + d, py); ctx.lineTo(px + d - h, py + h); ctx.stroke(); }
        ctx.restore();
        this.line([[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], 2.6, INK, ruin ? [9, 7] : []);
        if( !name ) return;
        const [lx, ly] = label ? this.at(label) : [px + w / 2, py + h + 19];
        text(name, lx, ly, 18, { align:"center", italic:true });
    }
    // Forêt et montagne dessinées à la plume : petits sapins, crêtes en chevrons ombrés à l'est
    trees(count:number, [x0, z0, x1, z1]:[number, number, number, number], size = 13):void {
        const spots = Array.from({ length:count }, ():P => [x0 + this.rand() * (x1 - x0), z0 + this.rand() * (z1 - z0)]).sort((a, b) => b[1] - a[1]); // Du nord au sud : les plus proches devant
        ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(34,50,74,0.62)"; ctx.fillStyle = "#d3c9a8";
        for (const spot of spots) {
            const [x, y] = this.at(spot), h = size * (0.8 + this.rand() * 0.6), w = h * 0.36;
            ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + w, y); ctx.lineTo(x - w, y); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + h * 0.22); ctx.moveTo(x - w * 0.55, y - h * 0.42); ctx.lineTo(x + w * 0.55, y - h * 0.42); ctx.stroke();
        }
    }
    peak(p:P, size:number, name = ""):void {
        const [x, y] = this.at(p);
        ctx.strokeStyle = "rgba(34,50,74,0.75)"; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(x - size, y); ctx.lineTo(x - size * 0.35, y - size * 0.7); ctx.lineTo(x - size * 0.2, y - size * 0.6); ctx.lineTo(x, y - size); ctx.lineTo(x + size * 0.4, y - size * 0.5); ctx.lineTo(x + size, y); ctx.stroke();
        ctx.lineWidth = 1.2;
        for (let k = 1; k < 9; k++) { const t = k / 9, sx = x + size * t, top = y - size * (1 - t) * 0.97; ctx.beginPath(); ctx.moveTo(sx, top); ctx.lineTo(sx - size * 0.16, top + size * 0.3 * (1 - t) + 4); ctx.stroke(); }
        if( name ) text(name, x, y + 22, 17, { align:"center", italic:true });
    }
    // Cercle au crayon rouge, repassé deux fois sans se refermer exactement
    circle(p:P, radius = 25):void {
        const [x, y] = this.at(p);
        ctx.strokeStyle = RED; ctx.lineWidth = 3.2;
        ctx.beginPath();
        for (let i = 0; i <= 44; i++) {
            const a = i / 44 * Math.PI * 3.6 - 1.2, r = radius * (1 + 0.1 * Math.sin(a * 0.9 + 1));
            ctx.lineTo(x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r);
        }
        ctx.stroke();
    }
}
function text(value:string, x:number, y:number, size:number, { align = "left", color = INK, bold = false, italic = false, font = `Georgia, "Times New Roman", serif` }:{ align?:CanvasTextAlign, color?:string, bold?:boolean, italic?:boolean, font?:string } = {}):void {
    ctx.font = `${italic ? "italic " : ""}${bold ? "700 " : ""}${size}px ${font}`;
    ctx.textAlign = align;
    if( color === INK ) { ctx.strokeStyle = "rgba(224,214,188,0.85)"; ctx.lineWidth = 4; ctx.lineJoin = "round"; ctx.strokeText(value, x, y); } // Réserve claire : le nom se lit sur les traits
    ctx.fillStyle = color; ctx.fillText(value, x, y);
}

/* LES TROIS FEUILLES */
const TRAIN_LINE:P[] = Curve3.CreateCatmullRomSpline(TRACK_PATH, 10, false).getPoints().map(p => [p.x, p.z]);
const curve = (points:P[]):P[] => { // Chemin arrondi (même spline que les tunnels à pied)
    const flat = points.map(([x, z]) => TRACK_PATH[0].clone().set(x, 0, z));
    return Curve3.CreateCatmullRomSpline(flat, 8, false).getPoints().map(p => [p.x, p.z]);
};
const { PLATFORM, HALL, CHALET, DEPOT, ARRIVAL } = STATION;

const REGIONS:Record<"valmont" | "depot" | "terminus", Region> = {
    valmont: {
        title:"Valmont", sub:"La gare et le village", box:[-58, -46, 34, 82],
        places:[
            { name:"Le chalet", box:[CHALET.X0, CHALET.Z0, CHALET.X1, CHALET.Z1] },
            { name:"Salle d'attente", box:[22, -32, 30, -21] }, { name:"Objets trouvés", box:[20, 0, 30, 11], label:[25, 13] },
            { name:"Café", box:[-24, -9.5, -14, -1.5] }, { name:"Volets bleus", box:[-28, -31.5, -19.5, -23.5] }, { name:"École", box:[-52, -13, -43.5, -3] },
            { name:"Chapelle", box:[-38.5, 20, -29.5, 28.5], label:[-35, 16.6] }, { name:"", box:[-29.1, 24.1, -25.3, 27.9] },
            { name:"", box:[-19, -29.2, -10, -21.8] }, { name:"", box:[-44, -36.5, -35, -27.5], ruin:true }, { name:"", box:[-53.8, -26.5, -45.8, -17.5] }, { name:"", box:[-18.9, 2.5, -10.4, 10.5] },
            { name:"", box:[-30.5, 4.8, -21.5, 13.2] }, { name:"", box:[-47.5, 11, -39.5, 20], ruin:true }, { name:"", box:[-20, 14, -12, 24] },
        ],
        ground:pen => {
            pen.peak([-40, 63], 66, "Les Aiguilles"); pen.peak([-24, 66], 44); pen.peak([-51, 64], 38);
            pen.trees(46, [-57, 33, -9, 58]); pen.trees(20, [28, 14, 33.6, 80]); pen.trees(9, [12.5, -14, 18, 5]);
            pen.fill([-45, -26, -21, 0], "rgba(120,96,52,0.16)"); pen.fill([-22.5, -19.5, -8.5, -12.5], "rgba(120,96,52,0.16)");   // Place, rue de la Gare
            pen.fill([-37, -2, -31, 20], "rgba(120,96,52,0.16)"); pen.fill([-35.5, -43, -30.5, -25], "rgba(120,96,52,0.16)");      // Montée de la chapelle, chemin du sud
            pen.fill([PLATFORM.EDGE_X, PLATFORM.Z_START, PLATFORM.BACK_X, HALL.Z_START], "rgba(34,50,74,0.1)");                    // Quai
            pen.fill([PLATFORM.EDGE_X, HALL.Z_START, HALL.X_MAX, HALL.Z_END], "rgba(34,50,74,0.07)");                               // Cour
            pen.line([[-8.9, -43.5], [-56, -43.5], [-56, 29.8], [-8.9, 29.8]], 2, INK, [2, 6]);                                      // Murets du village
            pen.line([[PLATFORM.EDGE_X, PLATFORM.Z_START], [PLATFORM.EDGE_X, HALL.Z_END], [HALL.X_MAX, HALL.Z_END], [HALL.X_MAX, HALL.Z_START], [PLATFORM.BACK_X, HALL.Z_START], [PLATFORM.BACK_X, PLATFORM.Z_START], [PLATFORM.EDGE_X, PLATFORM.Z_START]], 2);
            pen.fill([-8.5, -18.2, PLATFORM.EDGE_X + 2, -13.8], "rgba(150,100,30,0.4)");                                            // Passage à niveau
            for (const way of [ // Passages couverts à pied, derrière le quai (annex.ts)
                [[10.9, -18.5], [13.5, -18.5], [17, -20.5], [18.2, -25], [20, -27], [22, -27]], [[26, -21], [26, -18.5], [23.5, -15], [19.5, -11], [20.5, -6], [24.5, -3], [25, 0]],
                [[20, 6], [18, 6.2], [15.5, 9], [14.5, 12.5], [13, 13.5], [10.9, 13.5]],
            ] as P[][]) { pen.line(curve(way), 13, "rgba(34,50,74,0.16)"); pen.line(curve(way), 2, INK, [5, 6]); }
            text("Quai, voie 6", ...pen.at([15.5, 31.5]), 17, { align:"center", italic:true });
            text("Passage", ...pen.at([-6.4, -8]), 15, { align:"center", italic:true }); text("à niveau", ...pen.at([-6.4, -11.8]), 15, { align:"center", italic:true });
            text("Place", ...pen.at([-32.5, -20.5]), 18, { align:"center", italic:true });
        },
        goals:() => {
            const proofs = proofCount(), left:[Parameters<typeof hasClue>[0], P][] = [["journal", [-17.6, -5.6]], ["lettre", [-22.4, -27.1]], ["valise", [8.6, 37]], ["note", [10.6, 49.9]]];
            return [
                { text:"Retirer le reçu aux objets trouvés", done:hasClue("recu"), spots:[[25.5, 5.5]] },
                { text:`Comprendre ce qui s'est passé (${proofs}/2)`, done:proofs >= 2, spots:left.filter(([clue]) => !hasClue(clue)).map(([, spot]) => spot) },
                { text:"Sonner la cloche du départ", done:doorsUnlocked(), spots:[[5.4, 55]] },
                { text:"Trouver la place 42, voiture 6", done:hasClue("billet"), spots:[[0, 61]] },
                { text:"Tirer le levier, puis s'asseoir", done:train.state !== "idle", spots:[[0, 66]] },
            ];
        },
    },
    depot: {
        title:"Dépôt technique", sub:"Halte non desservie", box:[22, 88, 76, 134],
        places:[{ name:"Atelier", box:[DEPOT.X_MIN, DEPOT.Z_MIN, DEPOT.X_MAX, DEPOT.Z_MAX], label:[48, 125] }],
        ground:pen => { pen.trees(26, [23, 90, 46, 102], 20); pen.trees(16, [58, 92, 75, 103], 20); pen.fill([38, 108, 58, 115.7], "rgba(34,50,74,0.14)"); pen.line([[38, 108], [38, 115.7], [58, 115.7], [58, 108]], 2); text("Quai de la halte", ...pen.at([42.4, 113.4]), 18, { align:"center", italic:true }); },
        goals:() => {
            const proofs = depotProofCount();
            return [
                { text:`Fouiller l'atelier (${proofs}/2)`, done:proofs >= 2, spots:[[48, 111]] },
                { text:"Régler l'aiguillage", done:route.set, spots:[[switchPosition.x, switchPosition.z]] },
                { text:"Remonter et se rasseoir", done:false, spots:[[48, 118]] },
            ];
        },
    },
    terminus: {
        title:TERMINUS, sub:"Terminus de la ligne", box:[82, 20, 130, 54],
        places:[{ name:"Archives", box:[118, 36, 127, 49] }, { name:"Consignes", box:[104.6, 34, 106, 44], label:[100.6, 38.6] }],
        ground:pen => {
            pen.fill([ARRIVAL.EDGE_X, ARRIVAL.Z_MIN, ARRIVAL.X_MAX, ARRIVAL.Z_MAX], "rgba(34,50,74,0.1)");
            pen.line([[ARRIVAL.EDGE_X, ARRIVAL.Z_MIN], [ARRIVAL.EDGE_X, ARRIVAL.Z_MAX], [ARRIVAL.X_MAX, ARRIVAL.Z_MAX], [ARRIVAL.X_MAX, ARRIVAL.Z_MIN], [ARRIVAL.EDGE_X, ARRIVAL.Z_MIN]], 2);
            const way = curve([[106.4, 29.5], [110, 29.5], [114, 33], [113, 38], [115.5, 42], [118, 42]]);
            pen.line(way, 34, "rgba(34,50,74,0.14)"); pen.line(way, 2, INK, [5, 6]);
            pen.peak([122, 24], 80); pen.trees(26, [107, 47, 116, 53.5], 20); pen.trees(14, [83, 21, 91, 52], 20);
            text("Quai", ...pen.at([100.6, 27]), 18, { align:"center", italic:true });
        },
        goals:() => [
            { text:"Trouver la clé aux archives", done:hasClue("cle"), spots:[[123, 43.6]] },
            { text:"Ouvrir la consigne n°42", done:false, spots:[[105.3, 35]] },
        ],
    },
};
// La feuille du lieu où l'on est (coordonnées du monde, même à bord du train)
function whereAmI():keyof typeof REGIONS {
    const { x, z } = playerRoot.getAbsolutePosition();
    return x > 78 ? "terminus" : x > 24 && z > 84 ? "depot" : "valmont";
}

/* DESSIN de la feuille entière */
const paper = document.createElement("canvas"); // Fond de papier plié, calculé une seule fois
paper.width = SHEET.W; paper.height = SHEET.H;
{
    const c = paper.getContext("2d") as Ctx;
    c.fillStyle = "#e2d9c0"; c.fillRect(0, 0, SHEET.W, SHEET.H);
    speckle(c, SHEET.W, seededRandom(13), 5000, 1.7, "#f7f0dc", "#8f8468", 0.16);
    agedPaper(c, SHEET.W, SHEET.H, 4, false, false); // Ni tache ni accroc profond : le titre et la liste vont jusqu'au bord
    c.globalCompositeOperation = "source-atop"; // Les plis s'arrêtent au bord déchiré du papier
    for (const x of [SHEET.W / 3, SHEET.W * 2 / 3]) for (const [d, color] of [[-7, "rgba(60,44,20,0.16)"], [0, "rgba(255,250,232,0.4)"]] as const) { c.fillStyle = color; c.fillRect(x + d, 0, 7, SHEET.H); } // Plis
}
function draw():void {
    const id = whereAmI(), region = REGIONS[id], pen = new Pen(region.box), goals = region.goals(), rolling = train.state === "moving" || train.state === "departing";
    ctx.clearRect(0, 0, SHEET.W, SHEET.H);
    ctx.drawImage(paper, 0, 0);
    // Plan : tout ce qui dépasse du cadre est coupé
    ctx.save();
    ctx.beginPath(); ctx.rect(FRAME.x, FRAME.y, FRAME.w, FRAME.h); ctx.clip();
    region.ground(pen);
    pen.rails(TRAIN_LINE);
    region.places.forEach(place => pen.building(place));
    if( !rolling ) goals.filter(goal => !goal.done).slice(0, 1).forEach(goal => goal.spots.forEach(spot => pen.circle(spot, Math.max(20, pen.scale * 3.4)))); // La prochaine étape seulement
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(FRAME.x, FRAME.y, FRAME.w, FRAME.h); ctx.lineWidth = 1; ctx.strokeRect(FRAME.x - 6, FRAME.y - 6, FRAME.w + 12, FRAME.h + 12);
    // Rose des vents et échelle graphique
    ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(FRAME.x + 34, FRAME.y + 24); ctx.lineTo(FRAME.x + 43, FRAME.y + 56); ctx.lineTo(FRAME.x + 34, FRAME.y + 49); ctx.lineTo(FRAME.x + 25, FRAME.y + 56); ctx.fill();
    text("N", FRAME.x + 34, FRAME.y + 76, 18, { align:"center", bold:true });
    const metres = pen.scale > 11 ? 10 : 20, bar = metres * pen.scale, bx = FRAME.x + 20, by = FRAME.y + FRAME.h - 20;
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx, by - 7); ctx.lineTo(bx, by); ctx.lineTo(bx + bar, by); ctx.lineTo(bx + bar, by - 7); ctx.stroke();
    text(`${metres} m`, bx + bar / 2, by - 8, 16, { align:"center" });

    // Colonne de droite : titre, ligne du 8847, notes au crayon
    const X = 924;
    text(region.title, X, 122, 50, { bold:true, color:RED });
    text(region.sub, X, 158, 23, { italic:true });
    const stops = ["valmont", "depot", "terminus"] as const, names = ["Valmont", "Dépôt", TERMINUS], y = 232;
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(X + 12, y); ctx.lineTo(X + 388, y); ctx.stroke();
    stops.forEach((stop, i) => {
        const x = X + 12 + i * 188;
        ctx.fillStyle = stop === id ? RED : "#e2d9c0"; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        text(names[i], x + (i === 0 ? -12 : i === 2 ? 12 : 0), y + 40, 19, { align:i === 0 ? "left" : i === 2 ? "right" : "center", bold:stop === id });
    });
    text(rolling ? "En route..." : "À faire", X, 356, 32, { font:HAND, color:RED });
    if( !rolling ) goals.forEach((goal, i) => {
        const line = 412 + i * 62, next = goals.findIndex(g => !g.done) === i;
        // Case cochée au crayon, texte barré une fois fait
        ctx.strokeStyle = goal.done ? "rgba(34,50,74,0.55)" : INK; ctx.lineWidth = 2.4; ctx.strokeRect(X + 2, line - 19, 21, 21);
        const color = goal.done ? "rgba(34,50,74,0.55)" : next ? RED : INK;
        text(goal.text, X + 38, line, 22, { font:HAND, color });
        if( goal.done ) { ctx.strokeStyle = RED; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(X + 4, line - 10); ctx.lineTo(X + 11, line - 1); ctx.lineTo(X + 29, line - 27); ctx.stroke(); }
    });
    text("Train 8847 - Voiture 6 - Place 42 - 23:47", X, 846, 19, { italic:true });

    // « Vous êtes ici » : un repère HTML posé en pourcentage, qui bat doucement (style.css) et montre le regard
    const p = playerRoot.getAbsolutePosition(), [hx, hy] = pen.at([p.x, p.z]);
    here.style.left = `${hx / SHEET.W * 100}%`; here.style.top = `${hy / SHEET.H * 100}%`;
    let yaw = playerRoot.rotation.y;
    if( playerOnBoard && playerRoot.parent ) yaw += (playerRoot.parent as typeof playerRoot).rotation.y; // À bord, le lacet est relatif au wagon
    here.style.setProperty("--cap", `${yaw}rad`);
}

/* OUVERTURE */
export const hooksMap:((open:boolean) => void)[] = [];
let open = false, locked = false; // locked : ouvert en jeu, le voyageur est immobile
export function isMapOpen():boolean {
    return open;
}
export function toggleMap(show:boolean):void {
    if( show === open ) return;
    open = show;
    if( show ) draw();
    if( show && isPlaying() ) { playerLock.frozen = true; locked = true; }
    if( !show && locked ) { playerLock.frozen = false; locked = false; }
    panel.hidden = !show;
    document.body.classList.toggle("map-open", show);
    for (const hook of hooksMap) hook(show);
}
// M d'après la lettre tapée : la touche n'est pas à la même place en AZERTY et en QWERTY
hooksKeyPress.set("map", (_code, key) => {
    if( key.toLowerCase() !== "m" || !isPlaying() || flashbackActive() ) return;
    if( open ) toggleMap(false);
    else if( !playerLock.frozen && !playerLock.bag ) toggleMap(true);
});
document.getElementById("pause-map")?.addEventListener("click", () => toggleMap(true));
panel.addEventListener("click", () => { if( !isPlaying() ) toggleMap(false); }); // Depuis la pause : un clic replie le plan
window.addEventListener("keydown", event => { if( open && !isPlaying() && ["m", "Escape", "Enter"].includes(event.key) ) { event.preventDefault(); toggleMap(false); } });
document.addEventListener("pointerlockchange", () => { if( open ) toggleMap(false); }); // Échap en jeu : la pause remplace le plan
