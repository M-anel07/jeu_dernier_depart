// src/wagon/models.ts
import { ImportMeshAsync, Mesh, TransformNode, Vector3, VertexData, type AbstractMesh } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { scene } from "./base.ts";
import { LIGHTS } from "./config.ts";
import { addToZones, type ZoneName } from "./zones.ts";

/*
    Outils pour les modèles .glb : chargement, rangement dans une zone d'éclairage et
    découpage d'un maillage en pièces mobiles (cloche, battant, panneau).
*/

export interface Model {
    holder: TransformNode;   // Nœud à déplacer, tourner et mettre à l'échelle
    meshes: Mesh[];          // Meshes visibles du modèle
    nodes : TransformNode[]; // Nœuds internes (aiguilles de l'horloge…)
}

/**
 * Charge ./file.glb (chemin relatif : valable aussi dans build/) et range ses meshes sous un
 * nœud « holder ». Chaque matériau accepte jusqu'à 8 lumières.
 */
export async function loadModel(file:string, zones:ZoneName[]):Promise<Model> {
    const result = await ImportMeshAsync(`./${file}.glb`, scene);
    const holder = new TransformNode(`model.${file}`, scene);
    result.meshes[0].parent = holder; // __root__ créé par le chargeur glTF (conversion de repère)
    const meshes = result.meshes.filter((m:AbstractMesh):m is Mesh => m instanceof Mesh && m.getTotalVertices() > 0);
    for (const mesh of meshes) {
        addToZones(mesh, zones);
        mesh.isPickable = false;
        const material = mesh.material as { maxSimultaneousLights?:number, metallic?:number } | null;
        if( !material ) continue;
        material.maxSimultaneousLights = LIGHTS.MAX_PER_MATERIAL;
        // Sans image d'environnement, un métal pur paraît noir : on réduit le caractère métallique
        if( material.metallic !== undefined && material.metallic !== null ) material.metallic = Math.min(material.metallic, 0.35);
    }
    return { holder, meshes, nodes:result.transformNodes };
}

/**
 * Détache d'un mesh les « îlots » de triangles (parties non reliées entre elles) qui
 * répondent au test. Le mesh d'origine garde le reste.
 * La pièce détachée a son origine au point `pivot` : elle tourne donc autour de ce point.
 */
export function splitMesh(mesh:Mesh, pivot:Vector3, isPart:(min:Vector3, max:Vector3) => boolean):Mesh {
    const data      = VertexData.ExtractFromMesh(mesh, true, true);
    const positions = data.positions!;
    const indices   = data.indices!;
    const count     = positions.length / 3;

    // 1. Union-find : deux sommets sont liés s'ils sont au même endroit ou dans le même triangle
    const parent = Array.from({ length:count }, (_, i) => i);
    const find = (i:number):number => {
        while( parent[i] !== i ) i = parent[i] = parent[parent[i]];
        return i;
    };
    const union = (a:number, b:number) => { parent[find(a)] = find(b); };
    const seen = new Map<string, number>();
    for (let i = 0; i < count; i++) {
        const key = `${positions[i * 3].toFixed(4)} ${positions[i * 3 + 1].toFixed(4)} ${positions[i * 3 + 2].toFixed(4)}`;
        const other = seen.get(key);
        if( other === undefined ) seen.set(key, i);
        else union(i, other);
    }
    for (let t = 0; t < indices.length; t += 3) {
        union(indices[t], indices[t + 1]);
        union(indices[t + 1], indices[t + 2]);
    }

    // 2. Boîte englobante de chaque îlot, puis décision « pièce » ou « reste »
    const boxes = new Map<number, { min:Vector3, max:Vector3 }>();
    for (let i = 0; i < count; i++) {
        const p    = Vector3.FromArray(positions as number[], i * 3);
        const root = find(i);
        const box  = boxes.get(root);
        if( box ) {
            box.min.minimizeInPlace(p);
            box.max.maximizeInPlace(p);
        } else boxes.set(root, { min:p.clone(), max:p.clone() });
    }
    const chosen = new Set([...boxes].filter(([, b]) => isPart(b.min, b.max)).map(([root]) => root));

    // 3. Deux jeux de sommets (renumérotés) à partir des mêmes données
    const subset = (wanted:boolean):VertexData => {
        const remap = new Map<number, number>();
        const kept:number[] = [];
        const triangles:number[] = [];
        for (let t = 0; t < indices.length; t += 3) {
            if( chosen.has(find(indices[t])) !== wanted ) continue;
            for (let k = 0; k < 3; k++) {
                const old = indices[t + k];
                if( !remap.has(old) ) remap.set(old, kept.push(old) - 1);
                triangles.push(remap.get(old)!);
            }
        }
        const out = new VertexData();
        // Chaque attribut a son nombre de valeurs par sommet (3 pour la position, 2 pour les UV…)
        const pick = (source:ArrayLike<number> | null) => {
            if( !source ) return null;
            const stride = source.length / count;
            return kept.flatMap(i => Array.from({ length:stride }, (_, k) => source[i * stride + k]));
        };
        out.positions = pick(data.positions);
        out.normals   = pick(data.normals);
        out.uvs       = pick(data.uvs);
        out.tangents  = pick(data.tangents);
        out.indices   = triangles;
        return out;
    };
    const moving = subset(true);
    const rest   = subset(false);
    moving.positions = (moving.positions as number[]).map((v, i) => v - [pivot.x, pivot.y, pivot.z][i % 3]);

    // 4. La pièce est un clone (même matériau, même orientation des faces) avec sa propre géométrie
    const part = mesh.clone(`${mesh.name}.part`, mesh.parent);
    part.makeGeometryUnique();
    // Le chargeur glTF oriente les meshes avec un quaternion : tant qu'il existe, Babylon ignore
    // `rotation`. On le convertit en angles d'Euler pour que la pièce puisse être animée.
    if( part.rotationQuaternion ) {
        part.rotation = part.rotationQuaternion.toEulerAngles();
        part.rotationQuaternion = null;
    }
    moving.applyToMesh(part);
    part.position.addInPlace(pivot);
    rest.applyToMesh(mesh);
    for (const m of [mesh, part]) m.refreshBoundingInfo();
    return part;
}
