// src/wagon/nature.ts
import type { Mesh } from "@babylonjs/core";
import { Kit } from "./build_kit.ts";
import { VM } from "./village_materials.ts";
import type { ZoneName } from "./zones.ts";
import { seededRandom } from "./materials.ts";

/*
    PLATANES ÉTÊTÉS : les arbres noueux des quais de petites gares. Le tronc et les grosses branches
    sont des tubes dont le rayon diminue ; au bout, un moignon renflé (les tailles répétées) d'où
    partent de fins rejets. Un modèle par zone d'éclairage, puis des instances.
*/
const rand = seededRandom(909);
type Point = [number, number, number];

export function planeTrees(prefix:string, zone:ZoneName, spots:[x:number, y:number, z:number, scale:number, yaw:number][]):void {
    const kit = new Kit(prefix, zone);
    kit.tube(VM.beam, [[0, -0.3, 0], [0.05, 0.9, 0.02], [-0.04, 1.9, 0.05], [0.02, 2.7, 0]], k => 0.34 - k * 0.1 + 0.1 * Math.pow(1 - k, 6), 10);
    for (let i = 0; i < 6; i++) {
        const a = i * 2.4 + rand() * 0.5, reach = 1.3 + rand() * 0.9, top = 4.1 + rand() * 1.1; // 2.4 rad ≈ angle d'or
        const at = (k:number, bend = 0):Point => [Math.cos(a + bend) * reach * k, 2.5 + (top - 2.5) * Math.pow(k, 0.8), Math.sin(a + bend) * reach * k];
        kit.tube(VM.beam, [[0, 2.45, 0], at(0.35, 0.25), at(0.7, -0.12), at(1)], k => 0.17 - k * 0.08 + (k > 0.9 ? 0.08 : 0), 7);
        const end = at(1);
        for (let s = 0; s < 5; s++) { // Rejets
            const b = a + (rand() - 0.5) * 2.2, len = 0.8 + rand() * 1.1;
            kit.tube(VM.beam, [end, [end[0] + Math.cos(b) * len * 0.3, end[1] + len * 0.6, end[2] + Math.sin(b) * len * 0.3],
                [end[0] + Math.cos(b) * len * 0.42, end[1] + len * 1.15, end[2] + Math.sin(b) * len * 0.42]], k => 0.028 * (1.1 - k), 4);
        }
        if( i % 2 ) kit.card(VM.leaves, 1.7, 1.7, end[0], end[1] + 0.5, end[2], rand() * 3, rand() - 0.5); // Dernières feuilles
    }
    const models = kit.bake(false);
    models.forEach(model => { model.isVisible = false; });
    spots.forEach(([x, y, z, scale, yaw], i) => models.forEach((model:Mesh) => {
        const copy = model.createInstance(`${prefix}.${i}.${model.name}`);
        copy.position.set(x, y, z);
        copy.rotation.y = yaw;
        copy.scaling.setAll(scale);
        copy.isPickable = false;
        copy.freezeWorldMatrix();
    }));
}
