// src/wagon/people.ts
import { Color3, DynamicTexture, FresnelParameters, Matrix, StandardMaterial, Vector3 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { Kit } from "./build_kit.ts";
import { CHARACTERS, FACE_SIZE, headParts, paintFace, type Character, type FaceId, type Role } from "./faces.ts";
import { createMaterial, makeTexture, speckle } from "./materials.ts";
import { Catmull, type Pose } from "./people_pose.ts";
import { TILE_OF } from "./village_materials.ts";
import { grime } from "./wear.ts";

/*
    LES PERSONNAGES DES SOUVENIRS (memory_sets.ts).

    - Corps : des anneaux tendus d'une peau continue (loft) pour le buste et les vêtements, des tubes
      courbes d'épaisseur variable pour les bras et les jambes. Aucun empilement de cubes ou de boules.
    - Tête : modelée dans faces.ts, la même que sur les affiches et le mur de l'équipe ; la peau a le
      grain des mains du joueur. On reconnaît les gens d'un bout à l'autre du jeu.
    - Tissus : grain dessiné, et liseré de Fresnel qui accroche la lumière sur les contours.

    Repère : pieds à l'origine, le personnage regarde +Z. Tailles en mètres (1,72 m debout).
*/

// scream : bouche ouverte, yeux écarquillés ; cap : casquette d'agent ; blood : visage blessé (fin du jeu)
export interface Look { face:FaceId; coat:StandardMaterial; legs?:StandardMaterial; longCoat?:boolean; blood?:boolean; cap?:boolean; scream?:boolean }

/* ===================== MATIÈRES ===================== */
export function cloth(name:string, hex:string, rim = 0.3):StandardMaterial {
    const color = Color3.FromHexString(hex);
    const texture = makeTexture(`people.tex.${name}`, 256, name.length * 71 + 5, (ctx, size, rand) => {
        ctx.fillStyle = "#cfcfcf"; ctx.fillRect(0, 0, size, size);
        for (let y = 0; y < size; y += 3) for (let x = (y / 3) % 2 * 2; x < size; x += 4) { // Mailles serrées
            ctx.fillStyle = `rgba(0,0,0,${0.12 + rand() * 0.22})`; ctx.fillRect(x, y, 2, 2);
        }
        speckle(ctx, size, rand, 2500, 2, "#ffffff", "#000000", 0.2);
        for (let i = 0; i < 5; i++) { // Plis verticaux, à peine marqués
            const x = rand() * size, g = ctx.createLinearGradient(x, 0, x + 26, 0);
            g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(0.5, "rgba(0,0,0,0.1)"); g.addColorStop(1, "rgba(0,0,0,0)");
            ctx.fillStyle = g; ctx.fillRect(x, 0, 26, size);
        }
    });
    texture.uScale = 3; texture.vScale = 3;
    const material = createMaterial(`people.${name}`, { texture, color, specular:0.03 });
    material.emissiveFresnelParameters = new FresnelParameters({ // Contour éclairé : détache le corps du fond
        bias:0.08, power:2.6, leftColor:color.scale(0.5).add(new Color3(0.5, 0.56, 0.66)).scale(rim), rightColor:Color3.Black(),
    });
    material.emissiveColor = Color3.White();
    TILE_OF.set(material, 1);
    return material;
}
function plain(name:string, hex:string, specular = 0.05):StandardMaterial {
    const material = createMaterial(`people.${name}`, { color:Color3.FromHexString(hex), specular });
    TILE_OF.set(material, 1);
    return material;
}
/* PEAU des mains, du cou et des oreilles : le grain des mains du joueur (grime, wear.ts), à la teinte voulue */
export function skinMaterial(name:string, hex:string, scratches = 0):StandardMaterial {
    const texture = makeTexture(`people.tex.${name}`, 256, 71, (ctx, size) => grime(ctx, size, hex, 71, scratches));
    const material = createMaterial(`people.${name}`, { texture, specular:0.1 });
    material.specularPower = 20;
    material.emissiveFresnelParameters = new FresnelParameters({ bias:0.05, power:3, leftColor:new Color3(0.22, 0.24, 0.28), rightColor:Color3.Black() });
    material.emissiveColor = Color3.White();
    TILE_OF.set(material, 1);
    return material;
}
const SHOE  = plain("shoe", "#15110f", 0.35);
export const TROUSERS = cloth("trousers", "#23262e", 0.2);

/* TÊTE : les pièces modelées dans faces.ts, avec de vraies matières éclairées par la scène */
const plains = new Map<string, StandardMaterial>();
function once(key:string, make:() => StandardMaterial):StandardMaterial {
    let material = plains.get(key);
    if( !material ) plains.set(key, material = make());
    return material;
}
export function skinOf(id:FaceId):StandardMaterial {
    return once(`skin.${id}`, () => skinMaterial(`skin.${id}`, CHARACTERS[id].skin));
}
function partMaterial(role:Role, look:Look):StandardMaterial {
    const c:Character = CHARACTERS[look.face];
    switch( role ) {
        case "face": return once(`face.${look.face}.${!!look.blood}`, () => {
            const [w, h] = FACE_SIZE, name = `people.face.${look.face}.${!!look.blood}`;
            const texture = new DynamicTexture(name, { width:w, height:h }, scene, true);
            paintFace(texture.getContext() as unknown as CanvasRenderingContext2D, w, h, look.face, look.blood);
            texture.update();
            const material = createMaterial(name, { texture, specular:0.1 });
            material.specularPower = 20;
            material.emissiveFresnelParameters = new FresnelParameters({ bias:0.05, power:3, leftColor:new Color3(0.22, 0.24, 0.28), rightColor:Color3.Black() });
            material.emissiveColor = Color3.White();
            TILE_OF.set(material, 1);
            return material;
        });
        case "skin" : return skinOf(look.face);
        case "hair" : return hairMaterial(c.hair);
        case "white": return once("white", () => plain("eye.white", "#cfc8bd", 0.5));
        case "iris" : return once(`iris.${c.eyes}`, () => plain(`eye.iris.${c.eyes}`, c.eyes ?? "#4a3018", 0.6));
        case "pupil": return once("pupil", () => plain("eye.pupil", "#08080a", 0.9));
        case "void" : return once("void", () => plain("mouth.void", "#0a0203", 0.02));
        case "lips" : return once(`lips.${c.lips}`, () => plain(`lips.${c.lips}`, c.lips ?? "#8f4c3d", 0.05));
        case "frame": return SHOE;
        default     : return look.coat;
    }
}
const hairMaterials = new Map<string, StandardMaterial>();
function hairMaterial(hex:string):StandardMaterial {
    let material = hairMaterials.get(hex);
    if( !material ) {
        const texture = makeTexture(`people.hair.${hex}`, 128, 9, (ctx, size, rand) => { // Mèches
            ctx.fillStyle = hex; ctx.fillRect(0, 0, size, size);
            for (let i = 0; i < 260; i++) { ctx.fillStyle = rand() < 0.5 ? `rgba(0,0,0,${rand() * 0.4})` : `rgba(255,235,205,${rand() * 0.14})`; ctx.fillRect(rand() * size, 0, 1 + rand() * 2, size); }
        });
        texture.uScale = 5;
        material = createMaterial(`people.hair.${hex}`, { texture, specular:0.16, roughness:22, twoSided:true });
        material.emissiveFresnelParameters = new FresnelParameters({ bias:0.05, power:3, leftColor:new Color3(0.2, 0.2, 0.22), rightColor:Color3.Black() });
        material.emissiveColor = Color3.White();
        TILE_OF.set(material, 1);
        hairMaterials.set(hex, material);
    }
    return material;
}
/** Tête seule, centrée sur le repère courant du kit (le visage regarde +Z). */
export function head(kit:Kit, look:Look):void {
    for (const part of headParts(look.face, { cap:look.cap, scream:look.scream })) kit.add(part.data, partMaterial(part.role, look), part.matrix);
}

/* MAIN : paume aplatie, quatre doigts et un pouce, repliés selon `curl` (0 tendus, 1 poing). */
/** at : poignet ; direction : du poignet vers les doigts ; side : côté du pouce ; palm : vers où regarde la paume (le bas par défaut) ;
    grip : écart entre le pouce et les doigts, pour pincer un papier. */
export function hand(kit:Kit, at:Vector3, direction:Vector3, side:number, curl:number, material:StandardMaterial, palm = new Vector3(0, -1, 0), grip = 0):void {
    // Repère de la main : Z suit les doigts, -Y sort de la paume, X vient du produit vectoriel
    const z = direction.normalizeToNew(), x = Vector3.Cross(palm.negate().addInPlaceFromFloats(0, 0, 1e-4), z).normalize(), y = Vector3.Cross(z, x);
    kit.within(Matrix.FromValues(x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, at.x, at.y, at.z, 1), () => {
        kit.loft(material, [{ at:[0, 0, 0], a:0.024, b:0.019 }, { at:[0, 0, 0.035], a:0.036, b:0.016, power:2.6 }, { at:[0, 0, 0.08], a:0.04, b:0.014, power:2.8 }, { at:[0, 0, 0.096], a:0.036, b:0.01 }], "xy", 16);
        for (let i = 0; i < 4; i++) {
            const x = (i - 1.5) * 0.0195, l = [0.062, 0.074, 0.07, 0.054][i], c = curl * (1 + i * 0.08);
            const p:[number, number, number][] = [[x, 0, 0.088]];
            let angle = 0, y = 0, z = 0.088;
            for (let k = 0; k < 3; k++) { angle += c * [0.7, 1.1, 0.8][k]; y -= Math.sin(angle) * l * 0.42; z += Math.cos(angle) * l * 0.42; p.push([x * (1 - k * 0.04), y, z]); }
            kit.tube(material, Catmull(p, 9), k => 0.0095 - k * 0.0028, 8);
        }
        kit.tube(material, Catmull([[side * 0.02, 0, 0.014], [side * 0.048, -0.008 - curl * 0.012 - grip * 0.8, 0.045], [side * (0.05 - curl * 0.02 - grip * 0.3), -0.012 - curl * 0.03 - grip, 0.082]], 8), k => 0.0125 - k * 0.004, 8);
    });
}

/** Construit un personnage entier dans le kit, au repère courant. */
export function person(kit:Kit, look:Look, pose:Pose):void {
    const legs = look.legs ?? TROUSERS, seated = pose.seat !== undefined;
    const hip = pose.seat ?? pose.hip ?? 0.92, lean = pose.lean ?? 0;
    const v = (p:readonly [number, number, number]) => new Vector3(...p);
    // Jambes : hanche, genou, cheville ; puis chaussure
    for (const [i, side] of [[0, -1], [1, 1]] as const) {
        const from:[number, number, number] = [side * 0.09, hip, 0];
        const [knee, ankle] = pose.legs?.[i] ?? (seated ? [[side * 0.12, hip + 0.02, 0.43], [side * 0.12, 0.09, 0.44]] : [[side * 0.1, 0.5, 0.03], [side * 0.1, 0.09, -0.01]]) as [[number, number, number], [number, number, number]];
        kit.tube(legs, Catmull([from, knee, ankle], 14), k => 0.088 - k * 0.032 + Math.sin(k * 40) * 0.0015, 14);
        kit.at(ankle[0], ankle[1], ankle[2], (pose.feet ?? 0) + side * 0.12, () => kit.loft(SHOE, [{ at:[0, -0.05, -0.065], a:0.032, b:0.03 }, { at:[0, -0.045, 0], a:0.042, b:0.045, power:2.6 }, { at:[0, -0.055, 0.1], a:0.047, b:0.034, power:2.8 }, { at:[0, -0.065, 0.17], a:0.036, b:0.022 }], "xy", 16));
    }
    // Buste penché autour des hanches : tout ce qui suit est dessiné dans ce repère (y = 0 aux hanches)
    kit.at(0, hip, 0, pose.twist ?? 0, () => {
        const coat = look.coat, hem = look.longCoat && !seated ? -0.4 : seated ? -0.05 : -0.12;
        kit.loft(coat, [
            { at:[0, hem, 0.005], a:look.longCoat && !seated ? 0.225 : 0.182, b:look.longCoat && !seated ? 0.165 : 0.135, fold:0.045, power:2.3 },
            { at:[0, 0.02, 0], a:0.18, b:0.132, fold:0.02, power:2.3 }, { at:[0, 0.14, 0.004], a:0.166, b:0.122, fold:0.01, power:2.3 },
            { at:[0, 0.28, 0.01], a:0.184, b:0.13, power:2.4 }, { at:[0, 0.4, 0.006], a:0.2, b:0.126, power:2.5 }, { at:[0, 0.47, 0], a:0.196, b:0.108, power:2.4 },
            { at:[0, 0.515, -0.004], a:0.15, b:0.088, power:2.1 }, { at:[0, 0.545, -0.004], a:0.085, b:0.07 }, { at:[0, 0.575, -0.002], a:0.066, b:0.064 },
        ], "xz", 32, 9);
        kit.tube(skinOf(look.face), [[0, 0.54, 0], [0, 0.6, 0.006], [0, 0.65, 0.012]], 0.052, 14); // Cou
        const [headYaw, headPitch, headRoll] = pose.head ?? [0, 0, 0];
        kit.at(0, 0.7 - Math.abs(headPitch) * 0.02, 0.012 + headPitch * 0.05, headYaw, () => head(kit, look), headPitch, headRoll);
        for (const [i, side] of [[0, -1], [1, 1]] as const) {
            const shoulder:[number, number, number] = [side * 0.185, 0.455, 0];
            const [elbow, wrist] = pose.arms?.[i] ?? [[side * 0.245, 0.17, -0.02], [side * 0.235, -0.07, 0.06]] as [[number, number, number], [number, number, number]];
            kit.tube(coat, Catmull([[side * 0.12, 0.47, 0], shoulder, elbow, wrist], 18), k => 0.066 - k * 0.026 + Math.sin(k * 55) * 0.0018, 14);
            hand(kit, v(wrist), v(wrist).subtract(v(elbow)).normalize(), -side, pose.curl?.[i] ?? 0.35, skinOf(look.face));
        }
    }, lean, pose.sway ?? 0);
}
