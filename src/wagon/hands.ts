// src/wagon/hands.ts
import { Color3, DynamicTexture, TransformNode, Vector3, type Mesh, type StandardMaterial } from "@babylonjs/core";
import { scene } from "./base.ts";
import { Kit } from "./build_kit.ts";
import { HANDS } from "./config.ts";
import { createMaterial } from "./materials.ts";
import { cloth, hand } from "./people.ts";
import { Catmull } from "./people_pose.ts";
import { playerCamera, playerLock } from "./player.ts";
import { createSign, type SignLine, type SignOptions } from "./signage.ts";
import { grime } from "./wear.ts";
import { addToZones } from "./zones.ts";

/*
    Mains du voyageur en première personne, tenant un document (billet, étiquette).

    Elles sont enfants de la caméra : elles restent devant les yeux quel que soit le regard.
    renderingGroupId = 1 les dessine après le décor : elles ne s'enfoncent jamais dans un mur.
    L'animation interpole entre une position basse (hors champ) et la position d'observation.
*/

// Ce que l'on peut tenir : un titre et des lignes de texte
export interface Document {
    lines     : SignLine[];
    background: string;
    decorate? : SignOptions["decorate"]; // Ratures, taches…
    cutout?   : boolean;                 // Trous et bords déchirés transparents
}

// Peau et manche poussiéreuses, dessinées dans un canvas. La même texture sert en émissif
// (à faible niveau) pour que l'usure reste visible la nuit.
function wornMaterial(name:string, base:string, seed:number, scratches:number):StandardMaterial {
    const draw = (suffix:string):DynamicTexture => {
        const texture = new DynamicTexture(`${name}.${suffix}`, { width:512, height:512 }, scene, true);
        grime(texture.getContext() as unknown as CanvasRenderingContext2D, 512, base, seed, scratches);
        texture.update();
        return texture;
    };
    const material = createMaterial(name, { texture:draw("diffuse"), color:Color3.White() });
    material.emissiveTexture = draw("glow");
    material.emissiveTexture.level = 0.22;
    return material;
}
const skin   = wornMaterial("hands.skin",   "#a07359", 71, 38);
// Manche : le même tricot que le voyageur des souvenirs, à peine éclairci pour rester lisible la nuit
const sleeve = cloth("hands.sleeve", "#6b3314", 0.3);
sleeve.emissiveFresnelParameters!.rightColor = Color3.FromHexString("#6b3314").scale(0.16);

const root = new TransformNode("hands.root", scene);
root.parent = playerCamera;

/* Mains modelées comme celles des personnages (people.ts) : paume, quatre doigts articulés et pouce.
   Les doigts passent DERRIÈRE le papier, le pouce le pince par devant ; la manche descend hors du champ. */
const W = HANDS.CARD_WIDTH, H = HANDS.CARD_HEIGHT;
const kit = new Kit("hands", "quai", root);
for (const s of [-1, 1]) {
    const wrist = new Vector3(s * (W / 2 + 0.05), -H / 2 - 0.004, 0.024);
    hand(kit, wrist, new Vector3(-s * 0.84, 0.54, 0), -s, 0.03, skin, new Vector3(0, 0, -1), 0.04);
    kit.tube(sleeve, Catmull([[wrist.x + s * 0.003, wrist.y - 0.002, 0.024], [wrist.x + s * 0.05, wrist.y - 0.045, 0.03], [wrist.x + s * 0.14, wrist.y - 0.2, 0.05], [wrist.x + s * 0.2, wrist.y - 0.42, 0.08]], 16), k => 0.034 + k * 0.03, 18);
}
for (const mesh of kit.bake(false)) {
    mesh.renderingGroupId = 1;
    addToZones(mesh, ["wagon"]); // Néons sur le quai, plafonnier ailleurs (8 lumières)
}

let card:Mesh | null = null;
let progress = 0;      // 0 = rangé, 1 = sous les yeux
let holding  = false;
let time     = 0;

function setVisible(visible:boolean):void {
    root.setEnabled(visible);
}
setVisible(false);

// Vrai aussi pendant que les mains redescendent (le papier est encore visible)
export function handsBusy():boolean {
    return progress > 0;
}
export function isHolding():boolean {
    return holding;
}

// Prend un document en main : les mains l'approchent en douceur
export function holdDocument(document:Document):void {
    card?.dispose(false, true); // true : libère aussi le matériau et la texture
    card = createSign("hands.card", {
        width:W, height:H, background:document.background, lines:document.lines,
        emissive:true, glow:0.75, resolution:1600, padding:0.06, decorate:document.decorate, cutout:document.cutout,
    });
    card.parent           = root;
    card.isPickable       = false;
    card.renderingGroupId = 1;
    (card.material as { fogEnabled:boolean }).fogEnabled = false;
    holding = true;
    playerLock.frozen = true;
    window.document.body.classList.add("reading"); // Masque les aides à l'écran (style.css) : rien ne recouvre le document
    setVisible(true);
}

// Appelés une fois le document rangé et les mains sorties du champ (le sac affiche alors ce qu'il a reçu)
export const onStowed:(() => void)[] = [];

// Range le document ; on peut remarcher quand les mains sont sorties du champ
export function putAway():void {
    holding = false;
}

const LOW  = new Vector3(0.12, -0.5, 0.42);
const VIEW = new Vector3(0, -0.02, HANDS.DISTANCE);
scene.onBeforeRenderObservable.add(() => {
    if( !root.isEnabled() ) return;
    const dt = Math.min(scene.getEngine().getDeltaTime() / 1000, 0.1);
    time += dt;
    progress = Math.min(1, Math.max(0, progress + (holding ? dt : -dt) / HANDS.DURATION));
    const k = progress * progress * (3 - 2 * progress); // Départ et arrivée en douceur (smoothstep)
    Vector3.LerpToRef(LOW, VIEW, k, root.position);
    root.position.y += Math.sin(time * 1.6) * 0.004 * k; // Respiration
    root.rotation.set(0.7 * (1 - k) + Math.sin(time * 0.9) * 0.015, -0.35 * (1 - k) + Math.sin(time * 0.6) * 0.03, 0.12 * (1 - k));
    if( !holding && progress === 0 ) {
        setVisible(false);
        playerLock.frozen = false;
        document.body.classList.remove("reading");
        for (const then of onStowed) then();
    }
});
