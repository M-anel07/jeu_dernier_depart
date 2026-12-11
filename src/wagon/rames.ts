// src/wagon/rames.ts
import { Color3, Mesh, MeshBuilder, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, RAILS } from "./config.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { mood } from "./night.ts";
import { RAIL_SHAPE, sleeperModel } from "./rails.ts";
import { addToZones } from "./zones.ts";

/*
    Rames garées sur les voies de service : la gare ne doit pas paraître vide.

    Chaque pièce (caisse, toit, vitrage…) est créée UNE fois puis instanciée pour chaque
    voiture (InstancedMesh) : douze voitures coûtent à peine plus qu'une seule.

    Zones : les instances utilisent les lumières de leur modèle. Les modèles sont rangés dans
    « quai + exterieur + depot » → ambiance, lune, phares, 4 néons, spot d'atelier = 8 lumières.
*/

const body    = createMaterial("rame.body",    { color:new Color3(0.33, 0.34, 0.35), specular:0.08, roughness:24 });
const roof    = createMaterial("rame.roof",    { color:PALETTE.ACIER });
const windows = createMaterial("rame.windows", { color:new Color3(0.05, 0.055, 0.06), specular:0.2, roughness:32 });
const lit     = createMaterial("rame.lit",     { color:new Color3(0.03, 0.05, 0.08) });
const accent  = createMaterial("rame.accent",  { color:PALETTE.BLEU_NUIT.scale(2.5) });

// Modèle caché fait d'un ou plusieurs pavés fusionnés
function model(name:string, boxes:[w:number, h:number, d:number, x:number, y:number, z:number][], material:typeof body):Mesh {
    const parts = boxes.map(([w, h, d, x, y, z], i) => {
        const box = MeshBuilder.CreateBox(`${name}.${i}`, { width:w, height:h, depth:d }, scene);
        box.position.set(x, y, z);
        return box;
    });
    const mesh = Mesh.MergeMeshes(parts, true)!;
    mesh.name       = name;
    mesh.material   = material;
    mesh.isVisible  = false;
    mesh.isPickable = false;
    addToZones(mesh, ["quai", "exterieur", "depot"]);
    return mesh;
}

const sides = [-1.81, 1.81];
const carModels = [
    model("rame.bodyModel",  [[3.6, 2.6, 12, 0, 2.25, 0]], body),
    model("rame.roofModel",  [[3.2, 0.3, 11.8, 0, 3.7, 0]], roof),
    model("rame.glassModel", sides.flatMap(x => [-4.2, -2.1, 0, 2.1].map(z => [0.04, 0.9, 1.6, x, 2.6, z] as [number, number, number, number, number, number])), windows),
    model("rame.doorModel",  sides.map(x => [0.05, 2.1, 1.3, x, 2.05, 4.3]), accent),
    model("rame.bandModel",  sides.map(x => [0.03, 0.18, 12, x, 1.7, 0]), accent),
    model("rame.underModel", [[2.6, 0.45, 10.5, 0, 0.72, 0], [1.7, 0.4, 2.2, 0, 0.35, -4.2], [1.7, 0.4, 2.2, 0, 0.35, 4.2]], roof),
];
// Quelques fenêtres restées allumées la nuit : on devine quelqu'un… ou personne
const litModel = model("rame.litModel", sides.map(x => [0.05, 0.9, 1.6, x * 1.004, 2.6, -2.1]), lit);

let carIndex = 0;
function placeCar(position:Vector3, rotationY:number, lightOn:boolean):void {
    const models = lightOn ? [...carModels, litModel] : carModels;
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
[-4, 8.6, 21.2].forEach((z, i) => placeCar(new Vector3(-4.8, 0, z), 0, i === 1));
siding("rame.siding.quai", new Vector3(-4.8, 0, -40), new Vector3(-4.8, 0, 29));
// Derrière le mur ouest : seuls les toits et le haut des vitres dépassent
[-34, -21.4, -8.8].forEach((z, i) => placeCar(new Vector3(-13, 0, z), 0, i === 2));
siding("rame.siding.west", new Vector3(-13, 0, -42), new Vector3(-13, 0, 0));
// Faisceau de triage au-delà de la halle
[92, 104.6, 117.2, 129.8].forEach((z, i) => placeCar(new Vector3(-20, 0, z), 0, i === 1));
siding("rame.siding.yardA", new Vector3(-20, 0, 82), new Vector3(-20, 0, 142));
[112, 124.6].forEach(z => placeCar(new Vector3(-12, 0, z), 0, false));
siding("rame.siding.yardB", new Vector3(-12, 0, 100), new Vector3(-12, 0, 134)); // Prolonge l'embranchement du triage
// Rame immobilisée dans le dépôt technique
[36, 48.6].forEach(x => placeCar(new Vector3(x, 0.04, 125.5), Math.PI / 2, false));
siding("rame.siding.depot", new Vector3(30, 0.04, 125.5), new Vector3(66, 0.04, 125.5));

// Les fenêtres allumées n'apparaissent qu'à la tombée de la nuit
const LIT = new Color3(0.75, 0.55, 0.25);
hooksRenderLoop.set("rames.windows", () => {
    LIT.scaleToRef(mood.power, lit.emissiveColor);
});
