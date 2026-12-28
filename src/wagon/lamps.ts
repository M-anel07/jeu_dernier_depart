// src/wagon/lamps.ts
import { Color3, Constants, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { LIGHTS, STATION } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { createMaterial } from "./materials.ts";
import { mood } from "./night.ts";

/*
    Éclairage d'appoint, allumé dès l'arrivée sur le quai, SANS aucune lumière supplémentaire
    (la limite de 8 par matériau reste respectée) :
      - des appliques le long des murs : un petit globe émissif et son halo sur le béton ;
      - des flaques de lumière au sol, sous les néons du quai et sous les appliques.

    Les halos sont des disques en mode additif : ils éclaircissent ce qu'il y a derrière eux,
    comme le ferait une vraie lumière, pour un coût dérisoire. Tout est en InstancedMesh.
*/

const H = STATION.PLATFORM.HEIGHT;
const WARM = new Color3(1, 0.74, 0.38), COLD = new Color3(0.62, 0.74, 1);

const halos:StandardMaterial[] = [];
// Modèle de halo d'une couleur : dégradé radial de la couleur vers le noir (qui n'ajoute rien en
// mode additif). Les halos visibles sont des instances de ce modèle.
function haloModel(name:string, color:Color3, strength:number):Mesh {
    const texture = new DynamicTexture(`${name}.texture`, { width:256, height:256 }, scene, true);
    const paint   = texture.getContext() as unknown as CanvasRenderingContext2D;
    const fill    = paint.createRadialGradient(128, 128, 0, 128, 128, 128);
    const rgb     = (k:number) => `rgb(${Math.round(color.r * k * 255)}, ${Math.round(color.g * k * 255)}, ${Math.round(color.b * k * 255)})`;
    fill.addColorStop(0,    rgb(strength));
    fill.addColorStop(0.4,  rgb(strength * 0.45));
    fill.addColorStop(0.75, rgb(strength * 0.12));
    fill.addColorStop(1,    "#000000");
    paint.fillStyle = fill;
    paint.fillRect(0, 0, 256, 256);
    texture.update();

    const material = new StandardMaterial(name, scene);
    material.disableLighting   = true;
    material.emissiveTexture   = texture;
    material.alphaMode         = Constants.ALPHA_ADD;
    material.alpha             = 0.99;   // < 1 : le halo est dessiné avec les objets transparents
    material.backFaceCulling   = false;
    material.disableDepthWrite = true;
    halos.push(material);

    const mesh = MeshBuilder.CreatePlane(name, { size:1 }, scene);
    mesh.material   = material;
    mesh.isVisible  = false;
    mesh.isPickable = false;
    return mesh;
}
const coldPool = haloModel("lamps.pool.cold", COLD, 0.34);
const warmPool = haloModel("lamps.pool.warm", WARM, 0.3);
const wallHalo = haloModel("lamps.halo.wall", WARM, 0.55);

const bulbMaterial = createMaterial("lamps.bulb", { color:Color3.Black(), emissive:WARM });
const bulb = MeshBuilder.CreateSphere("lamps.bulb", { diameter:0.22, segments:8 }, scene);
bulb.material   = bulbMaterial;
bulb.isVisible  = false;
bulb.isPickable = false;

let count = 0;
function instance(model:Mesh, position:Vector3, width:number, height:number, rotation:Vector3):void {
    const copy = model.createInstance(`lamps.${count++}`);
    copy.position = position;
    copy.scaling.set(width, height, 1);
    copy.rotation = rotation;
    copy.isPickable = false;
}
const FLAT = new Vector3(Math.PI / 2, 0, 0); // Plan couché au sol
// Sous chaque néon du quai : une large flaque froide
for (const z of LIGHTS.NEON.Z_LIST) instance(coldPool, new Vector3(LIGHTS.NEON.X, H + 0.03, z), 9, 9, FLAT.clone());

// Appliques du mur du quai (dès le point de départ) et de la façade du chalet
function sconce(x:number, y:number, z:number, side:number):void {
    const lamp = bulb.createInstance(`lamps.bulb.${count++}`);
    lamp.position.set(x - side * 0.14, y, z);
    // Halo plaqué contre le mur, à 4 cm devant lui
    instance(wallHalo, new Vector3(x - side * 0.04, y - 0.3, z), 3.2, 4, new Vector3(0, side * Math.PI / 2, 0));
    instance(warmPool, new Vector3(x - side * 1.7, H + 0.034, z), 4.5, 6, FLAT.clone());
}
for (let z = -37; z <= 27; z += 9.2) sconce(STATION.PLATFORM.BACK_X, H + 3.2, z, 1);
for (const z of [48, 54.2, 57.8, 64]) sconce(STATION.CHALET.X0 - 0.16, H + 2.55, z, 1);

// La coupure de courant éteint aussi ces lampes
hooksRenderLoop.set("lamps.power", () => {
    for (const material of halos) material.alpha = 0.99 * mood.power;
    bulbMaterial.emissiveColor.copyFrom(WARM).scaleInPlace(0.1 + 1.1 * mood.power);
});
