// src/wagon/rames.ts
import { Color3, MeshBuilder, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { Kit } from "./build_kit.ts";
import { RAILS } from "./config.ts";
import { createSign } from "./signage.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { mood } from "./night.ts";
import { drawCab } from "./cab.ts";
import { drawCar, paintwork, RAME } from "./rame.ts";
import { RAIL_SHAPE, sleeperModel } from "./rails.ts";
import { addToZones } from "./zones.ts";

/*
    Rames garées sur les voies de service : la gare ne doit pas paraître vide.

    Chaque pièce (caisse, toit, vitrage…) est créée UNE fois puis instanciée pour chaque
    voiture (InstancedMesh) : douze voitures coûtent à peine plus qu'une seule.

    Zones : les instances utilisent les lumières de leur modèle. Les modèles sont rangés dans
    « quai + exterieur + depot » → ambiance, lune, phares, 4 néons, spot d'atelier = 8 lumières.
*/

const grey = paintwork("grey", "#55585c", 512); // Livrée grise des rames de réserve
const lit  = createMaterial("rame.lit.night", { color:new Color3(0.03, 0.05, 0.08) });

// Même voiture que la 8847 (rame.ts), vitres éteintes : un modèle caché par matière
const kit = new Kit("rame.parked", "quai");
drawCar(kit, { livery:grey, doors:true });
const carModels = kit.bake(false);
// Quelques fenêtres restées allumées la nuit : on devine quelqu'un... ou personne
const litKit = new Kit("rame.litModel", "quai");
for (const x of [-1.77, 1.77]) litKit.box(lit, 0.02, 1.02, 1.3, x, 2.6, -2.19);
const litModel = litKit.bake(false)[0];
for (const model of [...carModels, litModel]) {
    model.isVisible = false;
    addToZones(model, ["exterieur", "depot"]);
}

// Motrices : la même, avec sa cabine éteinte
const cabKit = new Kit("rame.parkedCab", "quai");
drawCar(cabKit, { livery:grey, doors:true, cab:true });
drawCab(cabKit, { livery:grey, pane:RAME.pane });
const cabModels = cabKit.bake(false);
for (const model of cabModels) {
    model.isVisible = false;
    addToZones(model, ["exterieur", "depot"]);
}

let carIndex = 0;
function placeCar(position:Vector3, rotationY:number, lightOn:boolean, cab = false):void {
    const models = [...(cab ? cabModels : carModels), ...(lightOn ? [litModel] : [])];
    for (const source of models) {
        const instance = source.createInstance(`rame.car.${carIndex}.${source.name}`);
        instance.position   = position;
        instance.rotation.y = rotationY;
        instance.isPickable = false;
        instance.freezeWorldMatrix();
    }
    carIndex++;
}

// Voie de service droite sous une rame : deux rails extrudés et des traverses instanciées
function siding(name:string, from:Vector3, to:Vector3):void {
    const dir     = to.subtract(from).normalize();
    const lateral = Vector3.Cross(Vector3.Up(), dir).normalize();
    for (const s of [-1, 1]) {
        const offset = lateral.scale(s * RAILS.GAUGE);
        const rail = MeshBuilder.ExtrudeShape(`${name}.rail.${s}`, { shape:RAIL_SHAPE, path:[from.add(offset), to.add(offset)] }, scene);
        rail.material   = MATERIALS.steelPlain;
        rail.isPickable = false;
    }
    const length = Vector3.Distance(from, to);
    for (let d = 0, i = 0; d <= length; d += RAILS.SLEEPER_SPACING * 1.6, i++) {
        const sleeper = sleeperModel.createInstance(`${name}.sleeper.${i}`);
        sleeper.position   = from.add(dir.scale(d));
        sleeper.rotation.y = Math.atan2(dir.x, dir.z);
        sleeper.isPickable = false;
        sleeper.freezeWorldMatrix();
    }
}

// Voie voisine du quai (bien visible dès le départ)
[-4, 8.6, 21.2].forEach((z, i) => placeCar(new Vector3(-4.8, 0, z), i ? 0 : Math.PI, i === 1, i !== 1)); // Une cabine à chaque bout
siding("rame.siding.quai", new Vector3(-4.8, 0, -40), new Vector3(-4.8, 0, 29));
// Faisceau de triage au-delà de la gare
[92, 104.6, 117.2, 129.8].forEach((z, i) => placeCar(new Vector3(-20, 0, z), i ? 0 : Math.PI, i === 1, i === 0 || i === 3));
siding("rame.siding.yardA", new Vector3(-20, 0, 82), new Vector3(-20, 0, 142));
[112, 124.6].forEach((z, i) => placeCar(new Vector3(-12, 0, z), i ? 0 : Math.PI, false, true));
siding("rame.siding.yardB", new Vector3(-12, 0, 100), new Vector3(-12, 0, 134)); // Prolonge l'embranchement du triage
// Rame immobilisée dans le dépôt technique
[36, 48.6].forEach((x, i) => placeCar(new Vector3(x, 0.04, 125.5), Math.PI / 2, false, i === 1));
siding("rame.siding.depot", new Vector3(30, 0.04, 125.5), new Vector3(66, 0.04, 125.5));

/* ZONE ÉLARGIE : davantage de rames à l'arrêt, toutes numérotées autour du 8847 (instances, aucune lumière ajoutée) */
// Grand faisceau de remisage au-delà de la gare (l'ouest des voies appartient au village)
[96, 108.6, 121.2, 133.8].forEach((z, i) => placeCar(new Vector3(-28, 0, z), i ? 0 : Math.PI, i === 2, i === 0 || i === 3));
siding("rame.siding.yardC", new Vector3(-28, 0, 86), new Vector3(-28, 0, 146));

// Plaques de numéro sur les flancs : le 8847 n'est pas à sa place habituelle (toutes les autres sont en service)
function plate(text:string, sub:string, x:number, y:number, z:number, facing:number):void {
    const mesh = createSign(`rame.plate.${text}.${z}`, {
        width:1.5, height:0.55, emissive:true, glow:0.7, background:"#0F172A", border:"#F8FAFC",
        lines:[
            { text, size:0.46, weight:700, align:"center" },
            { text:sub, size:0.2, weight:600, align:"center", color:"#D97706" },
        ],
    });
    mesh.position   = new Vector3(x, y, z);
    mesh.rotation.y = facing;
    mesh.isPickable = false;
}
// Voie voisine du quai : flanc tourné vers le quai (+X) ; les rames derrière le mur ouest se lisent du train
plate("8846", "RÉVISION", -2.97, 2.35, -4, -Math.PI / 2);
plate("8848", "HORS SERVICE", -2.97, 2.35, 21.2, -Math.PI / 2);
plate("8845", "À QUAI", -18.17, 2.35, 104.6, -Math.PI / 2);
plate("8849", "REMISAGE", -26.17, 2.35, 108.6, -Math.PI / 2);

// Les fenêtres allumées n'apparaissent qu'à la tombée de la nuit
const LIT = new Color3(0.75, 0.55, 0.25);
hooksRenderLoop.set("rames.windows", () => {
    LIT.scaleToRef(mood.power, lit.emissiveColor);
});
