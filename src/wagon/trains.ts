// src/wagon/trains.ts
import { Color3, Curve3, Mesh, MeshBuilder, Path3D, TransformNode, Vector3, type StandardMaterial } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PALETTE, RAILS, WAGON } from "./config.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { createSign } from "./signage.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train } from "./game/wagon_onRails.ts";
import { RAIL_SHAPE } from "./rails.ts";
import { TRACK_LENGTH, trackPoint } from "./track.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    PLUS DE TRAINS :
    1. la VOITURE 5, attelée derrière la voiture 6 : elle suit le même tracé, avec ses propres bogies ;
    2. un VIADUC COURBE à l'ouest du quai, avec sa voie extrudée, sur lequel passent des rames
       éclairées (deux sens de circulation, à intervalles réguliers) ;
    3. des VOIES DE SERVICE COURBES au sol, pour que la gare ne soit pas faite que de lignes droites.
*/

const body   = createMaterial("trains.body",   { color:new Color3(0.2, 0.25, 0.37), specular:0.3 });
const dark   = createMaterial("trains.dark",   { color:PALETTE.ACIER });
const band   = createMaterial("trains.band",   { color:PALETTE.AMBRE, emissive:PALETTE.AMBRE.scale(0.2) });
const window_ = createMaterial("trains.window", { color:Color3.Black(), emissive:new Color3(0.85, 0.66, 0.3) });
const blind  = createMaterial("trains.blind",  { color:new Color3(0.05, 0.06, 0.08), specular:0.3 });
const deck   = createMaterial("trains.deck",   { color:new Color3(0.28, 0.3, 0.34) });

type Part = [w:number, h:number, d:number, x:number, y:number, z:number];
// Modèle caché : plusieurs pavés fusionnés en un seul mesh
function model(name:string, parts:Part[], material:StandardMaterial, zones:ZoneName[]):Mesh {
    const boxes = parts.map(([w, h, d, x, y, z], i) => {
        const mesh = MeshBuilder.CreateBox(`${name}.${i}`, { width:w, height:h, depth:d }, scene);
        mesh.position.set(x, y, z);
        return mesh;
    });
    const mesh = Mesh.MergeMeshes(boxes, true)!;
    mesh.name       = name;
    mesh.material   = material;
    mesh.isVisible  = false;
    mesh.isPickable = false;
    addToZones(mesh, zones);
    return mesh;
}
const SIDES = [-1.81, 1.81];
const windowsAt = (zs:number[]):Part[] => SIDES.flatMap(x => zs.map(z => [0.04, 0.8, 1.3, x, 2.6, z] as Part));
function carModels(prefix:string, zones:ZoneName[]):Mesh[] {
    return [
        model(`${prefix}.body`,  [[3.6, 2.6, 12, 0, 2.25, 0]], body, zones),
        model(`${prefix}.roof`,  [[3.2, 0.3, 11.8, 0, 3.7, 0]], dark, zones),
        model(`${prefix}.band`,  SIDES.map(x => [0.03, 0.18, 12, x, 1.7, 0] as Part), band, zones),
        model(`${prefix}.lit`,   windowsAt([-4.4, -1.6, 1.2, 4]), window_, zones),
        model(`${prefix}.blind`, windowsAt([-3, -0.2, 2.6]), blind, zones),
        model(`${prefix}.under`, [[2.6, 0.45, 10.5, 0, 0.72, 0], [1.7, 0.4, 2.2, 0, 0.35, -4.2], [1.7, 0.4, 2.2, 0, 0.35, 4.2]], dark, zones),
    ];
}
function assemble(name:string, models:Mesh[]):TransformNode {
    const root = new TransformNode(name, scene);
    for (const source of models) {
        const part = source.createInstance(`${name}.${source.name}`);
        part.parent     = root;
        part.isPickable = false;
    }
    return root;
}

/* 1. VOITURE 5 : attelée derrière la voiture 6 */
const car5Models = carModels("trains.car5", ["wagon"]);
const car5 = assemble("trains.car5", car5Models);
const gangway = model("trains.gangway", [[1.8, 2.4, 0.7, 0, 2.3, -6.3]], dark, ["wagon"]).createInstance("trains.gangway.i");
gangway.isPickable = false;
const plate = (x:number, yaw:number) => {
    const sign = createSign(`trains.car5.plate.${x}`, {
        width:1.4, height:0.4, emissive:true, glow:0.8, background:"#0F172A", border:"#F8FAFC",
        lines:[{ text:"VOITURE 5", size:0.55, weight:700, align:"center" }],
    });
    sign.parent     = car5;
    sign.position.set(x, 1.45, 0);
    sign.rotation.y = yaw;
    sign.isPickable = false;
};
plate(1.83, -Math.PI / 2);
plate(-1.83, Math.PI / 2);
let gangwayParent = false;
const SPACING = WAGON.LENGTH + 0.7; // Entraxe des deux voitures
function placeCar5():void {
    // Même calcul que placeWagon (wagon.ts) : la caisse repose sur la corde entre ses deux bogies
    const distance = train.distance - SPACING;
    const front = trackPoint((distance + WAGON.BOGIE_OFFSET) / TRACK_LENGTH);
    const rear  = trackPoint((distance - WAGON.BOGIE_OFFSET) / TRACK_LENGTH);
    const dir   = front.subtract(rear).normalize();
    car5.position.copyFrom(front.addInPlace(rear).scaleInPlace(0.5));
    car5.rotation.set(-Math.asin(dir.y), Math.atan2(dir.x, dir.z), 0);
    if( !gangwayParent ) { // Le soufflet est porté par la voiture 6
        const wagon = scene.getTransformNodeByName("wagon.root");
        if( wagon ) { gangway.parent = wagon; gangwayParent = true; }
    }
}
placeCar5();
let shown = -1;
hooksRenderLoop.set("trains.car5", () => {
    if( train.distance === shown ) return; // La rame n'a pas bougé
    shown = train.distance;
    placeCar5();
});

/* 2. VIADUC COURBE et rames qui passent */
const viaductPoints = [
    new Vector3(-11, 3.4, -90), new Vector3(-11, 3.5, -45), new Vector3(-10, 4, -8),
    new Vector3(-14, 4.6, 22), new Vector3(-27, 5, 42), new Vector3(-37, 5.2, 72), new Vector3(-37, 5.2, 160),
];
const curve  = Curve3.CreateCatmullRomSpline(viaductPoints, 20, false).getPoints();
const path3d = new Path3D(curve);
const LENGTH = path3d.length();
const at = (d:number) => path3d.getPointAt(Math.min(1, Math.max(0, d / LENGTH))).clone();

// Voie (deux rails extrudés), tablier (ruban) et piles
const lateralAt = (i:number) =>
    Vector3.Cross(Vector3.Up(), curve[Math.min(i + 1, curve.length - 1)].subtract(curve[Math.max(i - 1, 0)])).normalize();
const offset = (side:number, dy:number) => curve.map((p, i) => p.add(lateralAt(i).scale(side)).add(new Vector3(0, dy, 0)));
for (const s of [-1, 1]) {
    const rail = MeshBuilder.ExtrudeShape(`trains.viaduct.rail.${s}`, { shape:RAIL_SHAPE, path:offset(s * RAILS.GAUGE, 0) }, scene);
    rail.material   = MATERIALS.steelPlain;
    rail.isPickable = false;
}
const slab = MeshBuilder.CreateRibbon("trains.viaduct.deck", { pathArray:[offset(-2.2, -0.45), offset(-2.2, -0.05), offset(2.2, -0.05), offset(2.2, -0.45)], sideOrientation:Mesh.DOUBLESIDE }, scene);
slab.material   = deck;
slab.isPickable = false;
addToZones(slab, ["exterieur"]);
const pier = model("trains.viaduct.pier", [[2.4, 1, 1.1, 0, 0.5, 0]], deck, ["exterieur"]);
for (let d = 6, i = 0; d < LENGTH; d += 11, i++) {
    const p = at(d);
    const copy = pier.createInstance(`trains.viaduct.pier.${i}`);
    copy.position.set(p.x, 0, p.z);
    copy.scaling.y  = p.y - 0.45;
    copy.isPickable = false;
}

const passingModels = carModels("trains.passing", ["exterieur"]);
interface Convoy { cars:TransformNode[]; head:number; direction:1 | -1; speed:number; pause:number }
const convoys:Convoy[] = ([[1, 14, 40], [-1, 11, LENGTH + 30]] as const).map(([direction, speed, head], n) => ({
    cars     :Array.from({ length:3 }, (_, i) => assemble(`trains.convoy.${n}.${i}`, passingModels)),
    head, direction, speed, pause:n * 9,
}));
hooksRenderLoop.set("trains.passing", (dt:number) => {
    for (const convoy of convoys) {
        if( convoy.pause > 0 ) convoy.pause -= dt;
        else convoy.head += convoy.direction * convoy.speed * dt;
        const span = convoy.cars.length * SPACING;
        // Sorti de l'autre côté : il repart de son bout après un répit
        if( convoy.direction > 0 && convoy.head > LENGTH + span ) { convoy.head = 0; convoy.pause = 14; }
        if( convoy.direction < 0 && convoy.head < -span ) { convoy.head = LENGTH; convoy.pause = 18; }
        convoy.cars.forEach((car, i) => {
            const d = convoy.head - convoy.direction * i * SPACING;
            car.setEnabled(d > 6 && d < LENGTH - 6);
            const a = at(d - 4), b = at(d + 4);
            const dir = b.subtract(a).normalize();
            car.position.copyFrom(a.addInPlace(b).scaleInPlace(0.5));
            car.rotation.set(-Math.asin(dir.y), Math.atan2(dir.x, dir.z), 0);
        });
    }
});

/* 3. VOIES DE SERVICE COURBES au sol */
[
    [new Vector3(-4.8, 0, 29), new Vector3(-6, 0, 44), new Vector3(-6.6, 0, 60), new Vector3(-6.6, 0, 78)],
    [new Vector3(-20, 0, 40), new Vector3(-20, 0, 62), new Vector3(-20, 0, 82)],
    [new Vector3(-13, 0, 0), new Vector3(-14, 0, 24), new Vector3(-19, 0, 40), new Vector3(-28, 0, 60), new Vector3(-28, 0, 86)],
    [new Vector3(0, 0, 90), new Vector3(-3, 0, 104), new Vector3(-9, 0, 118), new Vector3(-12, 0, 134)],
].forEach((points, n) => {
    const line = Curve3.CreateCatmullRomSpline(points, 14, false).getPoints();
    for (const s of [-1, 1]) {
        const shifted = line.map((p, i) => p.add(Vector3.Cross(Vector3.Up(),
            line[Math.min(i + 1, line.length - 1)].subtract(line[Math.max(i - 1, 0)])).normalize().scaleInPlace(s * RAILS.GAUGE)));
        const rail = MeshBuilder.ExtrudeShape(`trains.siding.${n}.${s}`, { shape:RAIL_SHAPE, path:shifted }, scene);
        rail.material   = MATERIALS.steelPlain;
        rail.isPickable = false;
    }
});
