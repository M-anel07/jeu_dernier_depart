// src/wagon/title.ts
import { Camera, Curve3, TransformNode, UniversalCamera, Vector3 } from "@babylonjs/core";
import { pipeline } from "./atmosphere.ts";
import { scene } from "./base.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { holdStart, isDeparting, lockPointer, releaseStart } from "./controls/mouse.ts";
import { PLAYER } from "./config.ts";
import { playBreath, playGust, playHeartbeat, playStationChime } from "./audio.ts";
import { Kit } from "./build_kit.ts";
import { coatOf } from "./memory_stage.ts";
import { person } from "./people.ts";
import { createSign } from "./signage.ts";
import { VM } from "./village_materials.ts";
import { addToZones } from "./zones.ts";
import { playerCamera } from "./player.ts";
import { agedPaper } from "./wear.ts";
import { speckle, seededRandom, type Ctx } from "./materials.ts";

/*
    PAGE DE LANCEMENT : pas une illustration, mais la VRAIE gare du jeu, filmée en direct derrière le
    titre. Une caméra à part, au-dessus du quai d'en face, glisse lentement vers la rame 8847 arrêtée devant
    le chalet : c'est le plan qui dit tout de suite où l'on est.

    DÉPART : au clic, le titre s'efface et la caméra recule d'un seul mouvement au-dessus de la voie,
    jusqu'au bout du quai. Le voyageur y attend, vu de dos, son billet à la main. Elle passe derrière
    lui, plonge vers sa nuque ; les paupières se ferment et se rouvrent : on est dans ses yeux (wake.ts).
    Une touche ou un clic pendant le vol l'accélère. Avec « réduire les animations » : plan fixe, puis
    simple fondu, sans vol.
*/
const FROM = new Vector3(-7.2, 5.7, 27.6), TO = new Vector3(-6.9, 4.9, 31.5);    // Trajet : on descend en approchant
const LOOK_FROM = new Vector3(6.6, 4.5, 60), LOOK_TO = new Vector3(7.6, 4.8, 60);   // La rame et le chalet occupent la droite, le titre la gauche
const DURATION = 70; // Durée du trajet (s), très lente
const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const camera = new UniversalCamera("title.camera", FROM.clone(), scene);
camera.inputs.clear();
camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
camera.fov     = 1.24;
camera.minZ    = 0.1;
pipeline.addCamera(camera); // Même rendu que le jeu : halos, grain, couleurs
scene.activeCamera = camera;

let time = 0, frames = 0;
const gaze = LOOK_FROM.clone(); // Point visé par la caméra du titre
hooksRenderLoop.set("title", (dt:number) => {
    if( isDeparting() ) { fly(Math.min(dt, 0.05)); return; }
    // Les premières images compilent les matières : le fond uni ne s'efface qu'ensuite (style.css)
    if( ++frames === 12 ) document.body.classList.add("scene-ready");
    if( !still ) time += Math.min(dt, 0.1);
    const t = still ? 0.35 : 0.5 - 0.5 * Math.cos(Math.min(1, time / DURATION) * Math.PI); // Départ et arrêt en douceur
    Vector3.LerpToRef(FROM, TO, t, camera.position);
    camera.position.y += Math.sin(time * 0.5) * 0.02; // Respiration de la caméra portée
    camera.setTarget(Vector3.LerpToRef(LOOK_FROM, LOOK_TO, t, gaze));
});

/* LE VOYAGEUR, VU DE DOS : le même que dans les souvenirs (manche et peau des mains du joueur), avec sa
   sacoche et son billet. Il n'existe que le temps du vol : en jeu, on est dans ses yeux. */
const { INITIAL_POS:FEET, INITIAL_YAW, INITIAL_PITCH, EYE_HEIGHT, FOV } = PLAYER;
const traveller = new TransformNode("title.traveller", scene);
traveller.position.copyFrom(FEET);
traveller.rotation.y = INITIAL_YAW;
const kit = new Kit("title.traveller", "quai", traveller);
person(kit, { face:"unknown", coat:coatOf("unknown") }, {
    head:[0.1, 0.04, 0], curl:[0.45, 0.6], arms:[[[-0.25, 0.17, -0.03], [-0.24, -0.08, 0.05]], [[0.27, 0.19, 0], [0.17, 0.17, 0.24]]],
    legs:[[[-0.11, 0.5, 0.03], [-0.13, 0.09, -0.02]], [[0.1, 0.5, 0.05], [0.12, 0.09, 0.03]]],
});
// Sacoche sur la hanche gauche, bandoulière en travers du dos : c'est le sac du jeu (I)
kit.at(-0.27, 0.86, -0.02, Math.PI / 2, () => {
    kit.loft(VM.oak, [{ at:[0, -0.14, 0], a:0.15, b:0.035, power:5 }, { at:[0, -0.11, 0], a:0.17, b:0.055, power:5 }, { at:[0, 0.08, 0], a:0.17, b:0.055, power:5 }, { at:[0, 0.11, 0], a:0.16, b:0.04, power:5 }], "xz", 28);
    kit.box(VM.beam, 0.33, 0.13, 0.012, 0, 0.045, -0.06);
    for (const x of [-0.09, 0.09]) kit.box(VM.beam, 0.026, 0.2, 0.014, x, 0, -0.064);
});
kit.tube(VM.beam, [[-0.25, 0.96, -0.09], [-0.12, 1.16, -0.15], [0.06, 1.36, -0.14], [0.13, 1.45, -0.06], [0.12, 1.46, 0.04], [0, 1.28, 0.14], [-0.16, 1.08, 0.14], [-0.25, 0.96, 0.05]], 0.013, 8);
kit.bake(false);
const ticket = createSign("title.ticket", { width:0.13, height:0.07, background:"#d9cfb4", resolution:1400, doubleSided:true, lines:[{ text:"8847", size:0.4, color:"#17181b", weight:800, align:"center" }, { text:"Place 42", size:0.26, color:"#8d1717", weight:700, align:"center" }] });
ticket.parent = traveller;
ticket.position.set(0.16, 1.12, 0.34);
ticket.rotation.x = 0.5;
addToZones(ticket, ["quai"]);

/* LE VOL. Deux temps : un long recul le long d'une courbe de Catmull-Rom, puis une plongée vers la nuque. */
const EYE    = FEET.add(new Vector3(0, EYE_HEIGHT, 0));
const AHEAD  = EYE.add(new Vector3(Math.sin(INITIAL_YAW) * 30, -Math.tan(INITIAL_PITCH) * 30, Math.cos(INITIAL_YAW) * 30)); // 30 m devant ses yeux : la visée d'arrivée
const BEHIND = EYE.add(new Vector3(0.62, 0.3, -2.65)); // Par-dessus son épaule droite, devant le muret du quai
const BACK = 5.2, DIVE = 1.5;          // Durées des deux temps (s)
const smooth = (k:number) => k * k * k * (k * (k * 6 - 15) + 10); // Départ et arrêt sans à-coup (vitesse et accélération nulles aux bouts)
let flight = -1, rush = 1, beats = 0;
let track:Curve3 | null = null, lengths:number[] = [];
const eyeStart = Vector3.Zero(), lookStart = Vector3.Zero();

function fly(dt:number):void {
    if( flight < 0 ) { // Première image : la courbe part de l'endroit exact où se trouve la caméra
        flight = 0;
        eyeStart.copyFrom(camera.position);
        lookStart.copyFrom(gaze);
        track = Curve3.CreateCatmullRomSpline([eyeStart.clone(), new Vector3(-3.1, 5.7, 21), new Vector3(-2, 5.6, 4), new Vector3(-1, 5, -16), new Vector3(1.6, 4.1, -32), BEHIND.clone()], 24, false);
        lengths = track.getPoints().reduce<number[]>((list, p, i, all) => [...list, i ? list[i - 1] + Vector3.Distance(p, all[i - 1]) : 0], []);
    }
    flight += dt * rush;
    if( still ) { if( flight > 0.7 ) land(); return; }   // Sans animation : le fondu CSS suffit
    if( flight < BACK ) {
        // Vitesse régulière : on avance en MÈTRES sur la courbe, puis on interpole entre deux points voisins
        const k = smooth(flight / BACK), points = track!.getPoints(), goal = k * lengths[lengths.length - 1];
        let i = lengths.findIndex(length => length >= goal);
        if( i < 1 ) i = 1;
        Vector3.LerpToRef(points[i - 1], points[i], (goal - lengths[i - 1]) / (lengths[i] - lengths[i - 1]), camera.position);
        camera.setTarget(Vector3.Lerp(lookStart, AHEAD, smooth(Math.min(1, flight / BACK * 1.15))));
        camera.fov = 1.24 + (1.1 - 1.24) * k;
    } else {
        // Plongée : accélération continue (k²·⁴), le champ s'ouvre jusqu'à celui des yeux du voyageur
        const k = Math.min(1, (flight - BACK) / DIVE), pull = Math.pow(k, 2.4);
        Vector3.LerpToRef(BEHIND, EYE, pull, camera.position);
        camera.setTarget(AHEAD);
        camera.fov = 1.1 + (FOV - 1.1) * pull;
        if( beats === 0 ) { beats++; playHeartbeat(0.7); playBreath(0.35); }
        if( k > 0.72 ) { const lids = document.getElementById("wake"); if( lids ) { lids.hidden = false; lids.classList.add("closing"); } } // Les paupières se ferment avant de traverser la nuque
        if( flight > BACK + DIVE + 0.18 ) land();
    }
    traveller.rotation.z = Math.sin(flight * 1.1) * 0.006; // Il respire, il attend
}
// Arrivée : la caméra du titre et le personnage disparaissent, la partie commence dans ses yeux
function land():void {
    scene.activeCamera = playerCamera;
    pipeline.removeCamera(camera);
    camera.dispose();
    traveller.dispose();   // Emporte le personnage, sa sacoche et son billet
    hooksRenderLoop.delete("title");
    window.removeEventListener("keydown", hurry);
    window.removeEventListener("pointerdown", hurry);
    document.body.classList.remove("departing");
    releaseStart();
}
const hurry = () => { if( flight > 0.4 ) rush = 5; };
document.getElementById("to-controls")?.addEventListener("click", () => {
    if( isDeparting() ) return;
    holdStart();
    lockPointer(); // Le navigateur n'accorde la souris que pendant un clic : on la prend tout de suite
    document.body.classList.add("departing"); // Les lettres du titre s'envolent (style.css)
    window.setTimeout(() => { playStationChime(); playGust(); }, 260);
    window.addEventListener("keydown", hurry);
    window.addEventListener("pointerdown", hurry);
}, { once:true });

/* PAPIER DES CONSIGNES : le même papier usé que les documents du jeu (wear.ts), donné au CSS */
const sheet = document.createElement("canvas");
sheet.width = 900; sheet.height = 620;
const ctx = sheet.getContext("2d") as Ctx;
ctx.fillStyle = "#ddd3ba";
ctx.fillRect(0, 0, sheet.width, sheet.height);
speckle(ctx, 900, seededRandom(6), 3000, 1.6, "#f4ecd6", "#8d8266", 0.18);
agedPaper(ctx, sheet.width, sheet.height, 8847, false);
document.documentElement.style.setProperty("--papier", `url(${sheet.toDataURL("image/png")})`);
