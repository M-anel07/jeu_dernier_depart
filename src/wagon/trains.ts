// src/wagon/trains.ts
import { Color3, Curve3, Mesh, MeshBuilder, Path3D, TransformNode, Vector3, type StandardMaterial } from "@babylonjs/core";
import { scene } from "./base.ts";
import { Kit } from "./build_kit.ts";
import { drawCab, HEADLAMP } from "./cab.ts";
import { PALETTE, RAILS, WAGON } from "./config.ts";
import { createMaterial, MATERIALS } from "./materials.ts";
import { drawCar, drawPlates, RAME } from "./rame.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { train } from "./game/wagon_onRails.ts";
import { RAIL_SHAPE } from "./rails.ts";
import { TRACK_LENGTH, trackPoint } from "./track.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    PLUS DE TRAINS :
    1. la VOITURE 5, attelée derrière la voiture 6 : elle suit le même tracé, avec ses propres bogies ;
    2. un VIADUC COURBE de pierre au fond du village, avec sa voie extrudée, sur lequel passent encore
       des rames éclairées (deux sens de circulation, à intervalles réguliers) ;
    3. des VOIES DE SERVICE COURBES au sol, pour que la gare ne soit pas faite que de lignes droites.
*/

const dark   = createMaterial("trains.dark",   { color:PALETTE.ACIER });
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
// Voiture fermée, dessinée par rame.ts comme la voiture 6 : un modèle caché par matière
function carModels(prefix:string, zone:ZoneName, cab = false):Mesh[] {
    const kit = new Kit(prefix, zone);
    drawCar(kit, { doors:true, cab, lit:(side, i) => (i + (side > 0 ? 1 : 0)) % 3 !== 1 });
    if( cab ) { drawCab(kit, { pane:RAME.pane }); for (const s of [-1, 1]) kit.cylinder(MATERIALS.neonTube, 0.2, 0.2, 0.02, s * HEADLAMP.x, HEADLAMP.y, HEADLAMP.z + 0.01, 20, Math.PI / 2); } // Motrice, phares allumés
    const meshes = kit.bake(false);
    for (const mesh of meshes) mesh.isVisible = false;
    return meshes;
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
const car5Models = carModels("trains.car5", "wagon");
const car5 = assemble("trains.car5", car5Models);
const gangway = model("trains.gangway", [[1.8, 2.4, 0.7, 0, 2.3, -6.3]], dark, ["wagon"]).createInstance("trains.gangway.i");
gangway.isPickable = false;
drawPlates(car5, "wagon", { car:"VOITURE 5", interior:false });
// Feux de fin de convoi : deux disques rouges à l'arrière de la rame
const tail = createMaterial("trains.tail", { color:Color3.Black(), emissive:new Color3(1.5, 0.12, 0.08) });
const tailKit = new Kit("trains.tail", "wagon", car5);
for (const x of [-1.1, 1.1]) tailKit.cylinder(tail, 0.17, 0.17, 0.02, x, 1.45, -WAGON.LENGTH / 2 - 0.05, 20, Math.PI / 2);
tailKit.bake(false);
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
    new Vector3(-120, 17, -112), new Vector3(-88, 16.5, -66), new Vector3(-72, 16, -28),
    new Vector3(-70, 15.5, 10), new Vector3(-78, 15.5, 46), new Vector3(-100, 16, 84), new Vector3(-138, 17, 118),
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
    copy.position.set(p.x, -4, p.z);
    copy.rotation.y = Math.atan2(at(d + 1).x - p.x, at(d + 1).z - p.z); // Pile en travers de la voie
    copy.scaling.y  = p.y + 3.55;
    copy.isPickable = false;
}

const passingModels = carModels("trains.passing", "exterieur"), leadModels = carModels("trains.lead", "exterieur", true);
interface Convoy { cars:TransformNode[]; head:number; direction:1 | -1; speed:number; pause:number }
const convoys:Convoy[] = ([[1, 14, 40], [-1, 11, LENGTH + 30]] as const).map(([direction, speed, head], n) => ({
    cars     :Array.from({ length:3 }, (_, i) => assemble(`trains.convoy.${n}.${i}`, i ? passingModels : leadModels)),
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
            if( convoy.direction < 0 ) dir.scaleInPlace(-1); // La cabine est toujours en tête
            car.rotation.set(-Math.asin(dir.y), Math.atan2(dir.x, dir.z), 0);
        });
    }
});

/* 3. VOIES DE SERVICE COURBES au sol */
[
    [new Vector3(-4.8, 0, 29), new Vector3(-6, 0, 44), new Vector3(-6.6, 0, 60), new Vector3(-6.6, 0, 78)],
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
