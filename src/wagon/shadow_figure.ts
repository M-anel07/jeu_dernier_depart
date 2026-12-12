// src/wagon/shadow_figure.ts
import {
    Color3, DynamicTexture, FresnelParameters, Mesh, MeshBuilder, StandardMaterial, TransformNode, VertexBuffer, Vector3,
    type AbstractMesh,
} from "@babylonjs/core";
import { scene } from "./base.ts";
import { seededRandom } from "./materials.ts";

/*
    L'OMBRE EN 3D : une silhouette humaine modelée en volumes Babylon.js (et non plus un plan
    découpé qui pivote vers la caméra). C'est le voyageur de la place 42, vu de l'extérieur : on le
    reconnaît à son billet tenu à la main et, à la fin, à son visage et à ses jambes en sang.

    Proportions humaines (1,85 m) : tête ovoïde, cou, épaules larges, torse effilé, long manteau déchiré
    qui ne touche pas le sol, bras trop longs qui pendent (mains aux doigts allongés), jambes aux genoux
    légèrement pliés. Posture inquiétante : le dos voûté, la tête penchée sur l'épaule, un bras relevé
    qui serre un billet.

    Matière sombre : noir profond, sans éclairage (toujours noir, même sous un néon), avec un liseré
    pâle de Fresnel : seuls les bords accrochent un reflet froid, comme une ombre qui découpe la nuit.

    Deux jeux de matériaux par pièce : le noir (ombre) et un « humain » (peau, manches, pantalon,
    taches de sang) dessiné procéduralement dans des canvas, sans ressource externe. setReveal(k) fond
    de l'un à l'autre : c'est la révélation finale (collapse.ts).

    Repère : le pivot est AUX PIEDS, le devant est +Z local (le visage et le billet regardent +Z).
*/

export interface ShadowFigure {
    root       : TransformNode;       // Pivot aux pieds : position et rotation Y du personnage
    headHeight : number;              // Hauteur des yeux au-dessus des pieds (m)
    setEnabled : (enabled:boolean) => void;
    isEnabled  : () => boolean;
    update     : (time:number, tremble:number) => void; // Respiration, balancement, tremblement (0 à 1)
    setFade    : (alpha:number) => void; // Apparition en fondu (0 à 1) de l'ombre
    setReveal  : (k:number) => void;     // 0 : ombre noire ; 1 : voyageur humain en sang
    eyePositions: () => [Vector3, Vector3]; // Positions monde des deux yeux pâles (pour d'autres effets)
}

const HEIGHT = 1.85;

/* ===================== TEXTURES « HUMAINES » (canvas 2D) ===================== */

function texture(name:string, width:number, height:number, draw:(ctx:CanvasRenderingContext2D) => void):DynamicTexture {
    const tex = new DynamicTexture(name, { width, height }, scene, true);
    draw(tex.getContext() as unknown as CanvasRenderingContext2D);
    tex.update();
    return tex;
}
// Tache de sang irrégulière avec coulures
function bloodStain(ctx:CanvasRenderingContext2D, rand:() => number, x:number, y:number, r:number, drips:number):void {
    ctx.fillStyle = "rgba(110, 8, 10, 0.9)";
    ctx.beginPath();
    for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2, d = r * (0.65 + rand() * 0.7);
        ctx[i ? "lineTo" : "moveTo"](x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.fill();
    ctx.fillStyle = "rgba(60, 3, 6, 0.7)";
    ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(100, 6, 9, 0.85)";
    ctx.lineCap = "round";
    for (let i = 0; i < drips; i++) {
        const dx = x + (rand() - 0.5) * r * 1.4;
        ctx.lineWidth = Math.max(2, r * (0.07 + rand() * 0.08));
        ctx.beginPath(); ctx.moveTo(dx, y); ctx.lineTo(dx + (rand() - 0.5) * 6, y + r * (1 + rand() * 2.2)); ctx.stroke();
    }
}

// Visage du voyageur : pâle, meurtri, le front ouvert, le sang qui coule sur l'œil et le menton.
// La texture entoure la tête (1024 px = 360°) ; le visage est centré en u = FACE_U.
const FACE_U = 0.5; // Centre du visage dans le canvas ; uOffset (ci-dessous) le tourne face à la caméra
function faceTexture():DynamicTexture {
    const tex = texture("shadow.face", 1024, 512, ctx => {
        const rand = seededRandom(4242);
        // Peau : base pâle, ombres sous les yeux et sur les joues
        ctx.fillStyle = "#b99a88"; ctx.fillRect(0, 0, 1024, 512);
        const cx = FACE_U * 1024;
        const shade = ctx.createRadialGradient(cx, 270, 30, cx, 270, 190);
        shade.addColorStop(0, "rgba(220,190,170,0.55)"); shade.addColorStop(1, "rgba(60,40,35,0)");
        ctx.fillStyle = shade; ctx.fillRect(0, 0, 1024, 512);
        // Cheveux sombres sur le haut et l'arrière de la tête
        ctx.fillStyle = "#1b1410";
        ctx.fillRect(0, 0, 1024, 150);
        ctx.beginPath(); ctx.ellipse(cx, 150, 160, 60, 0, 0, Math.PI); ctx.fill();
        for (const side of [-1, 1]) { ctx.fillRect(cx + side * 176 - 22, 100, 44, 130); }
        ctx.fillRect(0, 0, cx - 330, 512); ctx.fillRect(cx + 330, 0, 1024 - cx - 330, 512);
        // Orbites creuses, yeux : l'un grand ouvert et blanc, l'autre tuméfié
        for (const [side, swollen] of [[-1, false], [1, true]] as const) {
            const ex = cx + side * 66, ey = 245;
            ctx.fillStyle = "rgba(55, 25, 40, 0.75)";
            ctx.beginPath(); ctx.ellipse(ex, ey, 44, 30, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = swollen ? "#3a1218" : "#e6e1da";
            ctx.beginPath(); ctx.ellipse(ex, ey, swollen ? 30 : 29, swollen ? 11 : 17, 0, 0, Math.PI * 2); ctx.fill();
            if( !swollen ) { ctx.fillStyle = "#17171c"; ctx.beginPath(); ctx.arc(ex + 2, ey, 8, 0, Math.PI * 2); ctx.fill(); }
            ctx.strokeStyle = "#1b1410"; ctx.lineWidth = 8;   // Sourcil
            ctx.beginPath(); ctx.moveTo(ex - 40, ey - 40 + (swollen ? 8 : 0)); ctx.lineTo(ex + 40, ey - 48); ctx.stroke();
        }
        // Nez : arête et narines, bouche entrouverte avec les dents du bas
        ctx.strokeStyle = "rgba(70, 40, 35, 0.7)"; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(cx - 4, 262); ctx.lineTo(cx - 14, 330); ctx.lineTo(cx + 12, 334); ctx.stroke();
        ctx.fillStyle = "#3b0d12";
        ctx.beginPath(); ctx.ellipse(cx, 388, 40, 16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#d9d3c2"; ctx.fillRect(cx - 28, 392, 56, 9);
        // Sang : plaie ouverte au front, coulures sur l'œil gauche, le nez, la bouche et le menton
        bloodStain(ctx, rand, cx + 20, 190, 38, 7);
        bloodStain(ctx, rand, cx - 90, 160, 20, 4);
        ctx.strokeStyle = "rgba(105, 6, 9, 0.9)"; ctx.lineCap = "round";
        for (const [x0, y0, x1, y1, w] of [[cx - 70, 200, cx - 84, 330, 14], [cx + 6, 392, cx + 18, 500, 16], [cx + 42, 210, cx + 66, 320, 9]]) {
            ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }
        for (let i = 0; i < 70; i++) {            // Éclaboussures fines
            ctx.fillStyle = `rgba(110, 8, 10, ${0.4 + rand() * 0.5})`;
            ctx.beginPath(); ctx.arc(cx + (rand() - 0.5) * 300, 150 + rand() * 330, 1.5 + rand() * 4, 0, Math.PI * 2); ctx.fill();
        }
    });
    // L'enroulement de la texture autour de la sphère place le centre du visage de côté : on le ramène de face
    tex.uOffset = -0.24;
    return tex;
}

// Vêtement : base unie, plis sombres, poussière et sang (manches, torse)
function clothTexture(name:string, base:string, seed:number, stains:number):DynamicTexture {
    return texture(name, 256, 256, ctx => {
        const rand = seededRandom(seed);
        ctx.fillStyle = base; ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(0,0,0,${0.05 + rand() * 0.12})`; ctx.fillRect(rand() * 256, 0, 2 + rand() * 6, 256); }
        for (let i = 0; i < 900; i++) { ctx.fillStyle = `rgba(210,200,185,${rand() * 0.3})`; ctx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5); }
        for (let i = 0; i < stains; i++) bloodStain(ctx, rand, 20 + rand() * 216, 20 + rand() * 216, 10 + rand() * 20, 3);
    });
}
// Jambes : pantalon déchiré, chairs à vif et grandes plaques de sang le long des tibias
function legsTexture():DynamicTexture {
    return texture("shadow.legs", 256, 512, ctx => {
        const rand = seededRandom(909);
        ctx.fillStyle = "#3b4760"; ctx.fillRect(0, 0, 256, 512);
        for (let i = 0; i < 1200; i++) { ctx.fillStyle = `rgba(210,200,185,${rand() * 0.25})`; ctx.fillRect(rand() * 256, rand() * 512, 1.5, 1.5); }
        // Grandes déchirures : la peau apparaît, meurtrie et ouverte
        for (const [x, y, w, h] of [[40, 150, 90, 120], [150, 290, 80, 150], [20, 380, 100, 110], [120, 40, 70, 80]]) {
            ctx.fillStyle = "#b08672";
            ctx.beginPath();
            for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; ctx[i ? "lineTo" : "moveTo"](x + w / 2 + Math.cos(a) * w / 2 * (0.7 + rand() * 0.5), y + h / 2 + Math.sin(a) * h / 2 * (0.7 + rand() * 0.5)); }
            ctx.fill();
            bloodStain(ctx, rand, x + w / 2, y + h * 0.4, Math.min(w, h) * 0.38, 5); // Plaie ouverte
        }
        for (let i = 0; i < 9; i++) bloodStain(ctx, rand, rand() * 256, 80 + rand() * 420, 14 + rand() * 24, 5); // Sang qui a coulé
    });
}
function skinTexture():DynamicTexture {
    return texture("shadow.skin", 128, 128, ctx => {
        const rand = seededRandom(88);
        ctx.fillStyle = "#b99a88"; ctx.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 6; i++) bloodStain(ctx, rand, rand() * 128, rand() * 128, 6 + rand() * 12, 3);
    });
}

/* ===================== CONSTRUCTION ===================== */

export function createShadowFigure(name:string):ShadowFigure {
    // --- Matériaux : l'ombre noire (liseré pâle de Fresnel), puis les matières « humaines »
    const dark = new StandardMaterial(`${name}.dark`, scene);
    dark.disableLighting = true;
    dark.diffuseColor    = Color3.Black();
    dark.emissiveColor   = new Color3(0.006, 0.007, 0.012);
    dark.specularColor   = Color3.Black();
    dark.emissiveFresnelParameters = new FresnelParameters({
        bias:0.0, power:2.6, leftColor:Color3.Black(), rightColor:new Color3(0.2, 0.27, 0.38), // Bords pâles seulement
    });
    function human(label:string, tex:DynamicTexture):StandardMaterial {
        const mat = new StandardMaterial(`${name}.${label}`, scene);
        mat.disableLighting = true;          // Aucune lumière de zone n'atteint cette pièce : elle se lit d'elle-même
        mat.diffuseColor    = Color3.Black();
        mat.emissiveTexture = tex;           // Seule la texture éclaire la pièce (aucune lumière de la scène)
        mat.emissiveTexture.level = 0.95;
        mat.specularColor  = Color3.Black();
        return mat;
    }
    const skinMat   = human("skin",   skinTexture());
    const faceMat   = human("face",   faceTexture());
    const jacketMat = human("jacket", clothTexture(`${name}.jacket.tex`, "#6b3314", 31, 14)); // Même manche que les mains du joueur
    const legsMat   = human("legs",   legsTexture());
    const shoeMat   = human("shoe",   clothTexture(`${name}.shoe.tex`, "#1c1512", 33, 3));

    const root = new TransformNode(`${name}.root`, scene);
    const pairs:{ dark:AbstractMesh, human:AbstractMesh | null }[] = []; // Chaque pièce existe en version noire et humaine

    // Ajoute une pièce : version noire visible, version humaine (clone) cachée, même géométrie et même parent
    function part<T extends Mesh>(mesh:T, parent:TransformNode, humanMat:StandardMaterial | null, x = 0, y = 0, z = 0):T {
        mesh.parent     = parent;
        mesh.position.set(x, y, z);
        mesh.material   = dark;
        mesh.isPickable = false;
        // Sans matière humaine (le manteau), la pièce disparaît simplement à la révélation : les jambes se voient
        if( !humanMat ) { pairs.push({ dark:mesh, human:null }); return mesh; }
        const twin = mesh.clone(`${mesh.name}.human`, parent) as Mesh;
        twin.material   = humanMat;
        twin.isPickable = false;
        twin.scaling.scaleInPlace(1.003);   // Évite le z-fighting avec la version noire
        twin.visibility = 0;
        twin.setEnabled(false);
        pairs.push({ dark:mesh, human:twin });
        return mesh;
    }
    const capsule = (label:string, radius:number, height:number) =>
        MeshBuilder.CreateCapsule(`${name}.${label}`, { radius, height, tessellation:10, subdivisions:2 }, scene);

    // --- Squelette : bassin -> torse voûté -> épaules, tête, bras ; bassin -> jambes
    const hips  = new TransformNode(`${name}.hips`, scene);  hips.parent = root;  hips.position.y = 0.93;
    const torso = new TransformNode(`${name}.torso`, scene); torso.parent = hips; torso.rotation.x = 0.16;  // Dos voûté
    const neck  = new TransformNode(`${name}.neck`, scene);  neck.parent = torso; neck.position.y = 0.64;
    const head  = new TransformNode(`${name}.head`, scene);  head.parent = neck;  head.position.set(0.02, 0.17, 0.05); head.rotation.set(0.26, 0, -0.22); // Penchée sur l'épaule

    // Torse : cylindre effilé (épaules larges, taille étroite), aplati d'avant en arrière
    const chest = MeshBuilder.CreateCylinder(`${name}.chest`, { height:0.66, diameterTop:0.44, diameterBottom:0.3, tessellation:16 }, scene);
    chest.scaling.z = 0.58;
    part(chest, torso, jacketMat, 0, 0.32, 0);
    // Épaules et cou
    for (const side of [-1, 1]) part(MeshBuilder.CreateSphere(`${name}.shoulder.${side}`, { diameter:0.2, segments:10 }, scene), torso, jacketMat, side * 0.22, 0.6, 0);
    part(MeshBuilder.CreateCylinder(`${name}.neck.mesh`, { height:0.2, diameter:0.1, tessellation:10 }, scene), neck, skinMat, 0, 0.06, 0);

    // Manteau long : cône évasé aux bords DÉCHIRÉS (le bas des sommets est tiré vers le bas au hasard)
    const coat = MeshBuilder.CreateCylinder(`${name}.coat`, { height:0.74, diameterTop:0.36, diameterBottom:0.66, tessellation:18, cap:Mesh.NO_CAP, updatable:true }, scene);
    {
        const rand = seededRandom(5150);
        const positions = coat.getVerticesData(VertexBuffer.PositionKind)!;
        for (let i = 0; i < positions.length; i += 3) {
            if( positions[i + 1] < 0 ) positions[i + 1] -= rand() * rand() * 0.22; // Lambeaux de longueurs inégales
        }
        coat.updateVerticesData(VertexBuffer.PositionKind, positions);
        coat.createNormals(true);
        coat.scaling.z = 0.7;
    }
    coat.material = dark;
    dark.backFaceCulling = false; // Le manteau est un cône ouvert : on voit aussi son intérieur
    part(coat, hips, null, 0, -0.18, 0); // Le manteau s'évanouit à la révélation : on voit les jambes ensanglantées

    // Tête : ovoïde. La version humaine porte le visage dessiné (peau, sang, yeux)
    const skull = MeshBuilder.CreateSphere(`${name}.skull`, { diameter:0.24, segments:16 }, scene);
    skull.scaling.set(0.86, 1.16, 0.98);
    part(skull, head, faceMat, 0, 0, 0);
    // Les yeux de l'ombre : deux billes pâles (émissives) qui disparaissent à la révélation
    const eyeMat = new StandardMaterial(`${name}.eye`, scene);
    eyeMat.disableLighting = true; eyeMat.emissiveColor = new Color3(0.85, 0.92, 1); eyeMat.fogEnabled = false;
    const eyes = [-1, 1].map(side => {
        const eye = MeshBuilder.CreateSphere(`${name}.eye.${side}`, { diameter:0.034, segments:6 }, scene);
        eye.material = eyeMat; eye.parent = head; eye.position.set(side * 0.04, 0.025, 0.112); eye.isPickable = false;
        return eye;
    });

    // Bras : bras trop long qui pend à gauche ; à droite, avant-bras relevé qui serre un billet
    function arm(side:-1 | 1, raised:boolean):void {
        const shoulder = new TransformNode(`${name}.arm.${side}`, scene);
        shoulder.parent = torso;
        shoulder.position.set(side * 0.24, 0.58, 0);
        shoulder.rotation.set(raised ? -0.5 : 0.08, 0, side * 0.1);
        part(capsule(`upper.${side}`, 0.046, 0.36), shoulder, jacketMat, 0, -0.18, 0);
        const elbow = new TransformNode(`${name}.elbow.${side}`, scene);
        elbow.parent = shoulder;
        elbow.position.set(0, -0.36, 0);
        elbow.rotation.x = raised ? -1.1 : -0.12;
        part(capsule(`fore.${side}`, 0.04, 0.36), elbow, jacketMat, 0, -0.18, 0);
        // Main : paume plate et quatre doigts anormalement longs
        const hand = new TransformNode(`${name}.hand.${side}`, scene);
        hand.parent = elbow; hand.position.set(0, -0.39, 0);
        const palm = MeshBuilder.CreateSphere(`${name}.palm.${side}`, { diameterX:0.09, diameterY:0.12, diameterZ:0.04, segments:8 }, scene);
        part(palm, hand, skinMat, 0, -0.04, 0);
        for (let i = 0; i < 4; i++) {
            const finger = capsule(`finger.${side}.${i}`, 0.009, 0.15);
            part(finger, hand, skinMat, (i - 1.5) * 0.022, -0.15, 0.005);
            finger.rotation.x = 0.1 + (i % 2) * 0.12;
        }
        if( raised ) {
            // Le billet de la place 42, tenu entre les doigts : pâle, tout le contraste de la silhouette
            const paper = MeshBuilder.CreateBox(`${name}.ticket`, { width:0.1, height:0.06, depth:0.004 }, scene);
            const paperMat = new StandardMaterial(`${name}.ticket.mat`, scene);
            paperMat.disableLighting = true; paperMat.emissiveColor = new Color3(0.78, 0.74, 0.62); paperMat.fogEnabled = false;
            paper.material = paperMat; paper.parent = hand; paper.position.set(0, -0.13, 0.03); paper.rotation.set(0.15, 0.3, 0.1);
            paper.isPickable = false;
        }
    }
    arm(-1, false);
    arm(1, true);

    // Jambes : cuisse + tibia (genoux pliés), pied
    const legs:TransformNode[] = [];
    for (const side of [-1, 1] as const) {
        const hip = new TransformNode(`${name}.leg.${side}`, scene);
        hip.parent = hips; hip.position.set(side * 0.1, -0.02, 0);
        hip.rotation.x = side * 0.06 - 0.04;
        part(capsule(`thigh.${side}`, 0.075, 0.46), hip, legsMat, 0, -0.23, 0);
        const knee = new TransformNode(`${name}.knee.${side}`, scene);
        knee.parent = hip; knee.position.set(0, -0.46, 0); knee.rotation.x = 0.16 + (side > 0 ? 0.08 : 0);
        part(capsule(`shin.${side}`, 0.058, 0.46), knee, legsMat, 0, -0.23, 0);
        const foot = MeshBuilder.CreateBox(`${name}.foot.${side}`, { width:0.1, height:0.07, depth:0.26 }, scene);
        part(foot, knee, shoeMat, 0, -0.45, 0.06);
        legs.push(hip);
    }

    root.setEnabled(false);

    /* ===== ANIMATION ET ÉTATS ===== */
    let reveal = 0;
    const rand = seededRandom(77);
    function update(time:number, tremble:number):void {
        // Respiration lente du torse, balancement de la tête, bras qui pendent de façon inégale
        torso.scaling.y = 1 + Math.sin(time * 1.3) * 0.012;
        torso.rotation.x = 0.16 + Math.sin(time * 0.9) * 0.012;
        head.rotation.z = -0.22 + Math.sin(time * 0.6) * 0.05;
        head.rotation.x = 0.26 + Math.sin(time * 0.8 + 1) * 0.03;
        hips.position.x = Math.sin(time * 0.5) * 0.012;
        // Tremblement (quand on la fixe) : petits à-coups aléatoires sur le corps entier
        if( tremble > 0 ) {
            hips.position.x += (rand() - 0.5) * tremble;
            hips.position.z = (rand() - 0.5) * tremble;
            head.rotation.z += (rand() - 0.5) * tremble * 4;
        } else hips.position.z = 0;
        for (const leg of legs) leg.rotation.z = Math.sin(time * 0.7) * 0.004;
    }
    function setReveal(k:number):void {
        reveal = Math.min(1, Math.max(0, k));
        for (const { dark:d, human:h } of pairs) {
            d.visibility = 1 - reveal;
            d.setEnabled(reveal < 0.999);
            if( h ) { h.visibility = reveal; h.setEnabled(reveal > 0.001); }
        }
        for (const eye of eyes) eye.setEnabled(reveal < 0.5);
    }
    function setFade(alpha:number):void {
        // Le noir est opaque (visibility), la révélation, elle, garde la main sur les versions humaines
        const a = Math.min(1, Math.max(0, alpha));
        for (const { dark:d, human:h } of pairs) {
            d.visibility = (1 - reveal) * a;
            if( h ) h.visibility = reveal * a;
        }
        eyeMat.alpha = a;
    }
    const tmpLeft = new Vector3(), tmpRight = new Vector3();
    return {
        root, headHeight:1.66,
        setEnabled: enabled => { root.setEnabled(enabled); if( enabled ) setReveal(reveal); },
        isEnabled : () => root.isEnabled(),
        update, setFade, setReveal,
        eyePositions: () => {
            head.computeWorldMatrix(true);
            Vector3.TransformCoordinatesToRef(new Vector3(-0.04, 0.025, 0.112), head.getWorldMatrix(), tmpLeft);
            Vector3.TransformCoordinatesToRef(new Vector3(0.04, 0.025, 0.112), head.getWorldMatrix(), tmpRight);
            return [tmpLeft, tmpRight];
        },
    };
}
export const FIGURE_HEIGHT = HEIGHT;
