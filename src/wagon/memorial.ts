// src/wagon/memorial.ts
import { Color3, Mesh, MeshBuilder, Vector3, type TransformNode } from "@babylonjs/core";
import { scene } from "./base.ts";
import { createMaterial } from "./materials.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    Bougies et fleurs des mémoriaux (quai, mur des victimes au dépôt) : des modèles RECONNAISSABLES,
    pas de simples cylindres et boules.

      - bougie : veilleuse en verre rouge (godet), cire, mèche et, pour certaines, une petite flamme
        émissive (aucune lumière ajoutée : la zone d'éclairage garde ses lumières) ;
      - bouquet : papier de fleuriste en cône, tiges vertes, cœurs jaunes et pétales rouges
        (six pétales par fleur, couchés autour du cœur), fanés et penchés.

    Tout est instancié (createInstance) : chaque modèle est créé UNE fois par zone d'éclairage
    (un modèle par zone), ses copies en héritent. Les copies n'ont ni collision ni sélection.
*/

export interface MemorialSet {
    candle : (position:Vector3, lit:boolean, scale?:number) => void;
    bouquet: (position:Vector3, yaw:number) => void;
}

// Fusionne des pièces en un seul modèle caché, rangé dans la zone
function model(name:string, parts:Mesh[], material:ReturnType<typeof createMaterial>, zone:ZoneName):Mesh {
    const mesh = Mesh.MergeMeshes(parts, true)!;
    mesh.name       = name;
    mesh.material   = material;
    mesh.isVisible  = false;
    mesh.isPickable = false;
    addToZones(mesh, [zone]);
    return mesh;
}
function at(mesh:Mesh, x:number, y:number, z:number, rx = 0, rz = 0):Mesh {
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, 0, rz);
    return mesh;
}

// parent : facultatif. Les copies lui sont rattachées (positions locales) et disparaissent avec lui :
// c'est ce qui garde les bougies d'un souvenir dans SON décor (memory_sets.ts)
export function createMemorialSet(prefix:string, zone:ZoneName, parent:TransformNode | null = null):MemorialSet {
    const glass  = createMaterial(`${prefix}.glass`,  { color:new Color3(0.55, 0.05, 0.06), emissive:new Color3(0.2, 0.02, 0.02), alpha:0.8, specular:0.5 });
    const wax    = createMaterial(`${prefix}.wax`,    { color:new Color3(0.8, 0.76, 0.66), emissive:new Color3(0.08, 0.07, 0.05) });
    const flame  = createMaterial(`${prefix}.flame`,  { color:new Color3(1, 0.7, 0.2), emissive:new Color3(1, 0.65, 0.15), fog:false });
    const wick   = createMaterial(`${prefix}.wick`,   { color:new Color3(0.05, 0.04, 0.03) });
    const paper  = createMaterial(`${prefix}.paper`,  { color:new Color3(0.72, 0.68, 0.55), emissive:new Color3(0.07, 0.065, 0.05) });
    const stem   = createMaterial(`${prefix}.stem`,   { color:new Color3(0.14, 0.24, 0.08) });
    const petal  = createMaterial(`${prefix}.petal`,  { color:new Color3(0.62, 0.05, 0.07), emissive:new Color3(0.14, 0.01, 0.02) });
    const heart  = createMaterial(`${prefix}.heart`,  { color:new Color3(0.9, 0.7, 0.1), emissive:new Color3(0.2, 0.15, 0.02) });

    // --- Bougie : godet de verre (0,09 m x 0,12 m), cire, mèche ; la flamme est un modèle à part
    const jar    = model(`${prefix}.jar`, [MeshBuilder.CreateCylinder(`${prefix}.jar.0`, { diameterTop:0.095, diameterBottom:0.075, height:0.12, tessellation:14 }, scene)], glass, zone);
    const candleWax = model(`${prefix}.wax`, [at(MeshBuilder.CreateCylinder(`${prefix}.wax.0`, { diameter:0.06, height:0.09, tessellation:12 }, scene), 0, 0.01, 0)], wax, zone);
    const wickModel = model(`${prefix}.wick`, [at(MeshBuilder.CreateCylinder(`${prefix}.wick.0`, { diameter:0.006, height:0.025 }, scene), 0, 0.065, 0)], wick, zone);
    const flameModel = model(`${prefix}.flame`, [at(MeshBuilder.CreateSphere(`${prefix}.flame.0`, { diameter:0.03, segments:8 }, scene), 0, 0.095, 0)], flame, zone);
    flameModel.scaling.set(0.8, 1.9, 0.8);
    // Chaque ensemble d'instances d'une même bougie : godet + cire + mèche (+ flamme)
    let n = 0;
    const candle = (position:Vector3, lit:boolean, scale = 1):void => {
        const parts = [jar, candleWax, wickModel, ...(lit ? [flameModel] : [])];
        for (const source of parts) {
            const copy = source.createInstance(`${prefix}.candle.${n}.${source.name}`);
            copy.parent = parent;
            copy.position.copyFrom(position).addInPlaceFromFloats(0, 0.06 * scale, 0);
            copy.scaling.scaleInPlace(scale);
            copy.isPickable = false;
            copy.checkCollisions = false;
        }
        n++;
    };

    // --- Bouquet couché : papier en cône, cinq tiges, cinq fleurs (cœur + six pétales)
    const wrap   = model(`${prefix}.wrap`, [at(MeshBuilder.CreateCylinder(`${prefix}.wrap.0`, { diameterTop:0.22, diameterBottom:0.04, height:0.34, tessellation:10 }, scene), 0, 0.03, 0, 0, Math.PI / 2)], paper, zone);
    const stems  = model(`${prefix}.stems`, Array.from({ length:5 }, (_, i) =>
        at(MeshBuilder.CreateCylinder(`${prefix}.stems.${i}`, { diameter:0.008, height:0.3, tessellation:5 }, scene), 0.2, 0.03 + (i - 2) * 0.004, (i - 2) * 0.035, 0, Math.PI / 2 + (i - 2) * 0.06)), stem, zone);
    const hearts:Mesh[] = [], petals:Mesh[] = [];
    for (let f = 0; f < 5; f++) {
        const fx = 0.36 + (f % 2) * 0.05, fz = (f - 2) * 0.075;
        hearts.push(at(MeshBuilder.CreateSphere(`${prefix}.heart.${f}`, { diameter:0.03, segments:6 }, scene), fx, 0.04, fz));
        for (let k = 0; k < 6; k++) {
            const a = k / 6 * Math.PI * 2;
            const p = MeshBuilder.CreateSphere(`${prefix}.petal.${f}.${k}`, { diameter:0.045, segments:5 }, scene);
            p.scaling.set(1.2, 0.35, 0.55);
            p.rotation.y = -a;
            p.position.set(fx + Math.cos(a) * 0.036, 0.035, fz + Math.sin(a) * 0.036);
            petals.push(p);
        }
    }
    const heartModel = model(`${prefix}.hearts`, hearts, heart, zone);
    const petalModel = model(`${prefix}.petals`, petals, petal, zone);
    let m = 0;
    const bouquet = (position:Vector3, yaw:number):void => {
        for (const source of [wrap, stems, heartModel, petalModel]) {
            const copy = source.createInstance(`${prefix}.bouquet.${m}.${source.name}`);
            copy.parent = parent;
            copy.position.copyFrom(position);
            copy.rotation.y = yaw;
            copy.isPickable = false;
            copy.checkCollisions = false;
        }
        m++;
    };
    return { candle, bouquet };
}
