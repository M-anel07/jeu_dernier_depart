// src/wagon/finale_sets.ts
import { Vector3, VertexData, type InstancedMesh, type Mesh, type StandardMaterial } from "@babylonjs/core";
import { Kit } from "./build_kit.ts";
import { drawCab } from "./cab.ts";
import { makeTexture, seededRandom, speckle } from "./materials.ts";
import { finish, mist, paper, put, sheetOfPaper } from "./memory_sets.ts";
import { backdrop, beam, calm, carriage, carriagePlates, glass, halo, headlamps, M, node, ORIGIN, place, ridge, shard, sign, swarm, v, type MemorySet } from "./memory_stage.ts";
import { cloth } from "./people.ts";
import { COLUMNS, drawCar, PLACE_42, SEAT_ROWS as ROWS, SEAT_TOP } from "./rame.ts";
import { applyRelief } from "./relief.ts";
import { mistMaterial, VM } from "./village_materials.ts";

/*
    LES QUATRE PLANS DE LA FIN (enchaînés sans fondu par finale.ts) :

    ride   : place 42, dans la voiture lancée sur le viaduc. Les freins hurlent, les lampes lâchent ;
    derail : dehors. La motrice monte sur le parapet, l'arrache et bascule dans le vide, la suite avec elle ;
    fall   : dedans, la voiture tourne sur elle-même ;
    face   : après. Quelqu'un est assis à la place 42, tête baissée. Il la relève.

    Contrairement aux souvenirs, ici le temps n'est plus arrêté : tout bouge, à pleine vitesse. Avec
    « réduire les animations », ni secousse, ni clignotement, ni tonneau.
*/

const smooth = (a:number, b:number, x:number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const shake  = (time:number, amount:number) => calm ? v(0, 0, 0) : v(Math.sin(time * 71) * amount, Math.sin(time * 53 + 1) * amount, Math.sin(time * 61 + 2) * amount * 0.5);
const sphere = (segments = 3) => VertexData.CreateSphere({ diameter:1, segments });

/* ===== DANS LA VOITURE, PLACE 42 : on voit ce qu'il a vu ===== */
function ride():MemorySet {
    const root = place("ride"), rand = seededRandom(2347), car = node("ride.car", root), kit = new Kit("memory.ride", "memory", car);
    carriage(kit);
    // L'enfant, debout dans l'allée, tourné vers nous ; sa mère tend le bras pour le retenir
    kit.at(0.02, 0, ROWS[5] - 0.12, Math.PI - 0.32, () => kit.scaled(0.72, () => put(kit, "child", 0, 0, 0, 0, { head:[0, -0.12, 0.1], curl:[0.2, 0.2], arms:[[[-0.34, 0.3, 0.1], [-0.42, 0.5, 0.2]], [[0.3, 0.2, 0.14], [0.16, 0.36, 0.3]]] }, { scream:true })));
    put(kit, "mother", COLUMNS[1], 0, ROWS[4] + 0.04, 0.5, { seat:SEAT_TOP + 0.06, lean:0.2, head:[0.7, 0, -0.1], arms:[undefined, [[0.36, 0.2, 0.16], [0.42, 0.24, 0.42]]] });
    put(kit, "camille", COLUMNS[2], 0, ROWS[5] + 0.04, 0, { seat:SEAT_TOP + 0.06, lean:0.3, head:[-0.3, -0.1, 0.1], arms:[[[-0.27, 0.42, 0.26], [-0.2, 0.44, 0.56]], [[0.27, 0.4, 0.28], [0.22, 0.5, 0.58]]] });
    put(kit, "theo", COLUMNS[0], 0, ROWS[5] + 0.04, 0, { seat:SEAT_TOP + 0.06, lean:0.2, head:[0.5, 0, 0] });
    finish(car, kit);
    carriagePlates(car, "TRAIN 8847");
    // Dehors : le parapet qui file, les lueurs de la vallée, puis la gerbe d'étincelles
    const posts = swarm(root, VertexData.CreateBox({ size:1 }), VM.ashlar, 60, i => ({ at:v(i % 2 ? 2.9 : -2.9, 0.42, (i >> 1) * 1.5 - 22), size:v(0.3, 0.7, 0.5) }));
    const lights = Array.from({ length:10 }, (_, i) => halo(root, v((i % 2 ? 1 : -1) * (4 + rand() * 7), 0.9 + rand() * 1.8, 0), 0.8 + rand() * 1.6, ["#ffc070", "#9fc4ff", "#ff7040"][i % 3], 0.8)), phase = lights.map(() => rand() * 18);
    const fire = node("ride.sparks", root), glows:Mesh[] = [];
    for (const s of [-1, 1]) { swarm(fire, sphere(), M.ember, 300, () => ({ at:v(s * (1.95 + rand() * 1.1), 0.7 + rand() * rand() * 1.7, -6 + rand() * 13), turn:v(Math.PI / 2 - 0.3 * rand(), 0, 0), size:v(0.014, 0.16 + rand() * 0.6, 0.014) })); for (const z of [-3, 1, 4]) glows.push(halo(fire, v(s * 2.6, 1.2, z), 2.6, "#ff8a30", 0.8)); }
    const X = COLUMNS[PLACE_42.column] - 0.06, Z = ROWS[PLACE_42.row] + 0.1, eye = v(X, 1.5, Z), aim = v(-0.1, 1.3, Z + 4);
    return {
        root, camera:[eye], look:[aim], subject:v(0, 1.2, ROWS[4] + 0.4), fov:1.25, stop:4,
        key:{ at:v(0.1, 2.45, 1.2), to:v(-0.1, 0.9, 3.2), color:"#ffe9cc", power:2.1, angle:2.4 }, fill:{ at:v(2.3, 1.5, 0.4), color:"#ffb060", power:0.5 }, accent:{ at:v(0, 2.3, 5), color:"#ff1c0c", power:0 },
        sky:"#6d7488", ground:"#2a2426", ambient:0.95, fog:"#0a0b12", density:0.02, exposure:1.5, contrast:1.35,
        update:(time, _k, s) => {
            const braking = time > 2.5, panic = smooth(1.2, 4.8, time), jolt = shake(time, 0.004 + 0.03 * panic * panic);
            const run = time * (braking ? 27 : 24 + time * 1.5);
            posts.position.z = calm ? 0 : -(run % 3);
            lights.forEach((lamp, i) => { lamp.position.z = 9 - ((phase[i] + run) % 18); lamp.scaling.x = calm ? 1 : 2.6; });
            car.position.copyFrom(jolt); car.rotation.set(braking ? 0.02 : 0, 0, (calm ? 0 : Math.sin(time * 9) * 0.016 * panic) + 0.16 * smooth(4.3, 5.2, time)); // Elle penche, et ne revient plus
            eye.set(X + jolt.y * 1.6 - 0.05 * smooth(2.5, 2.8, time), 1.5 + jolt.x * 1.4, Z + 0.26 * smooth(2.5, 2.75, time)); // Projeté en avant
            aim.set(-0.1 + 0.5 * smooth(3.9, 4.8, time), 1.3 - 0.06 * panic, Z + 4);
            fire.setEnabled(braking); glows.forEach((glow, i) => glow.scaling.setAll(calm ? 0.7 : 0.4 + 0.8 * Math.abs(Math.sin(time * 23 + i * 2))));
            const out = !calm && time > 2.9 && Math.sin(time * 31) + Math.sin(time * 17) > 0.7 - panic * 0.7;
            s.key.intensity *= out ? 0.05 : 1; s.set.ambient = out ? 0.2 : 0.95;
            s.accent.intensity = time > 2.9 ? 1.5 : 0;
            s.fill.intensity = braking ? (calm ? 1 : 0.8 + 0.9 * Math.abs(Math.sin(time * 23))) : 0.4;
        },
    };
}

/* ===== DEHORS : le déraillement. Tout est calculé en fonction du temps écoulé depuis le choc ===== */
const DECK = 16, SPEED = 23, IMPACT = 1.35; // Hauteur du tablier (m), vitesse (m/s), instant où le nez touche le parapet (s)
function derail():MemorySet {
    const root = place("derail"), rand = seededRandom(8847), kit = new Kit("memory.derail", "memory", root);
    // Viaduc : tablier, parapets (celui de devant manque là où il va céder), piles et arcs, voie
    kit.box(VM.rubble, 200, 1.1, 5, 0, DECK - 0.55, 0);
    kit.box(VM.ashlar, 200, 0.75, 0.34, 0, DECK + 0.32, -2.35);
    for (const [a, b] of [[-100, -3], [10.6, 100]]) kit.box(VM.ashlar, b - a, 0.75, 0.34, (a + b) / 2, DECK + 0.32, 2.35);
    for (const s of [-1, 1]) { kit.box(VM.ashlar, 200, 0.24, 0.6, 0, DECK - 0.95, s * 2.5); kit.box(VM.rail, 200, 0.14, 0.07, 0, DECK + 0.12, s * 0.72); }
    for (let x = -40; x < 40; x += 0.7) kit.box(VM.planks, 0.26, 0.1, 2.4, x, DECK + 0.03, 0, 0, (rand() - 0.5) * 0.05);
    for (let x = -72; x <= 72; x += 12) { kit.loft(VM.rubble, [{ at:[x, -14, 0], a:2.2, b:2.8, power:7 }, { at:[x, DECK - 5, 0], a:1.4, b:2.2, power:7 }, { at:[x, DECK - 1, 0], a:1.45, b:2.3, power:7 }], "xz", 28); if( x < 72 ) kit.archFrame(VM.ashlar, 9.3, 12, x + 6, DECK - 13.1, 0, 4.65, 1.3, 4.4); }
    backdrop(root, ["#070d1c", "#16233f", "#4a5f8f"], -150, 1100, 230, 60);
    ridge(root, "x", -44, -14, 30, "#111a2e"); ridge(root, "x", -74, -14, 50, "#1a2742", 620); ridge(root, "x", -108, -14, 72, "#283859", 800); // De plus en plus pâles
    mist(kit, mistMaterial("memory.valley", "#8296c2", 0.5), [[-20, -2, -22, 90, 24], [30, -4, -14, 90, 22], [0, -7, 9, 120, 20]]);
    finish(root, kit);
    halo(root, v(-52, 58, -100), 46, "#b9cbf2", 0.5); halo(root, v(-52, 58, -99), 9, "#f3f6ff", 1.4);
    swarm(root, sphere(), M.star, 240, () => ({ at:v((rand() - 0.5) * 300, 40 + rand() * 90, -140), size:v(0.34, 0.34, 0.34) }));

    // LA RAME : la motrice et deux voitures, chacune sur son pivot
    const cars = [0, 1, 2].map(i => {
        const pivot = node(`derail.car.${i}`, root), own = new Kit(`memory.derail.car.${i}`, "memory", pivot);
        drawCar(own, { doors:true, cab:i === 0, lit:(side, k) => (k + i + side) % 4 !== 1 });
        if( !i ) { drawCab(own); headlamps(own); }
        finish(pivot, own);
        return pivot;
    });
    beam(cars[0], v(0, 1.5, 8.8), v(0, 0.2, 30), 1, 4.6, "#ffe7bd", 0.3);
    // Un halo regarde toujours la caméra et ignore la rotation de son parent : on le replace à chaque image
    const riding:[Mesh, Vector3][] = [-1, 1].map(s => [halo(root, v(0, 0, 0), 2.4, "#ffe7bd", 0.95), v(s * 1.02, 1.52, 8.9)]);
    const fire = node("derail.sparks", cars[0]), glows:Mesh[] = [];
    swarm(fire, sphere(), M.ember, 420, () => { const back = rand() * rand() * 9; return { at:v((rand() < 0.75 ? -1 : 1) * (0.9 + rand() * (0.7 + back * 0.25)), 0.1 + rand() * (0.5 + back * 0.2), 5.5 - back * 1.3), turn:v(Math.PI / 2 - rand() * 0.5, (rand() - 0.5) * 0.6, 0), size:v(0.03, 0.2 + rand() * 0.8, 0.03) }; });
    for (const z of [4.6, 1, -4]) { glows.push(halo(root, v(0, 0, 0), 4.4, "#ff8a30", 0.9)); riding.push([glows[glows.length - 1], v(-1.3, 0.4, z)]); }

    // LE PARAPET qui éclate : des blocs lancés au passage du nez, en chute libre
    const stone = new Kit("memory.derail.stone", "memory", root);
    stone.box(VM.ashlar, 1, 1, 1, 0, 0, 0);
    const model = stone.bake(false)[0]; model.isVisible = false;
    const blocks:{ mesh:InstancedMesh, at:[number, number, number], speed:[number, number, number], spin:number, hit:number }[] = [];
    for (let i = 0; i < 74; i++) {
        const wall = i < 26, mesh = model.createInstance(`memory.block.${i}`), x = wall ? -2.75 + (i >> 1) * 1.05 : -2 + rand() * 12, k = 0.1 + rand() * 0.3;
        if( wall ) mesh.scaling.set(1.04, 0.37, 0.34); else mesh.scaling.set(k, k * 0.8, k);
        mesh.parent = root; mesh.isPickable = false;
        blocks.push({ mesh, at:[x, DECK + (wall ? 0.13 + (i % 2) * 0.375 : 0.3), 2.35], speed:[4 + rand() * 12, 2 + rand() * 7, 3 + rand() * 11], spin:(rand() - 0.5) * 9, hit:IMPACT + Math.max(0, x + 2.5) / 19 });
    }
    const dust = node("derail.dust", root, 2, DECK + 0.6, 3.2), cloud = new Kit("memory.derail.dust", "memory", dust);
    mist(cloud, mistMaterial("memory.derail.cloud", "#8d8a86", 0.75), [[-1.4, 0, 0, 5, 3.4], [1.6, 0.4, 0.6, 5.6, 4], [0.4, 0.8, -0.8, 5, 3.4]]);
    cloud.bake(false);

    /* Position d'une voiture, s secondes après que le nez a touché le parapet, SPACING mètres plus loin derrière */
    const pose = (index:number, s:number):void => {
        const own = s - index * 0.6, slide = Math.max(0, own), drop = Math.max(0, own - 0.62), last = index === 2;
        const x = -8.7 - index * 12.7, car = cars[index];
        if( last ) { // La dernière reste accrochée au bord, le nez dans le vide
            const run = Math.min(SPEED * s, 15.6 + 1.6 * (1 - Math.exp(-Math.max(0, SPEED * s - 15.6) / 8)));
            car.position.set(x + run, DECK + 0.1 * smooth(0.7, 1, s), 1.2 * smooth(0.9, 1.9, s));
            car.rotation.set(0.07 * smooth(1.2, 2.4, s), Math.PI / 2 - 0.2 * smooth(0.8, 1.7, s), 0.1 * smooth(1, 2.2, s));
            return;
        }
        car.position.set(own < 0 ? x + SPEED * s : x + SPEED * index * 0.6 + SPEED * (1 - Math.exp(-1.05 * own)) / 1.05,
            DECK + 1.0 * smooth(0, 0.4, slide) - 4.9 * drop * drop, 5.4 * Math.pow(slide, 1.3));
        car.rotation.set(-0.13 * smooth(0, 0.35, slide) + 1.05 * smooth(0.5, 2.1, slide), Math.PI / 2 - 0.8 * smooth(0, 0.8, slide), 0.95 * smooth(0.25, 1.9, slide));
    };
    const eye = v(14, DECK - 2.6, 20), aim = v(-6, DECK + 1.5, 0), start = eye.clone();
    return {
        root, camera:[eye], look:[aim], subject:v(2, DECK + 1, 3), fov:0.98, stop:9,
        key:{ at:v(3, DECK + 17, 17), to:v(2, DECK, 1), color:"#b4c8f4", power:3, angle:2.2 }, fill:{ at:v(0, DECK + 3, 6), color:"#ffc27a", power:1.1 }, accent:{ at:v(0, DECK, 4), color:"#ff7a20", power:0 },
        sky:"#6378aa", ground:"#1c2236", ambient:0.62, fog:"#22304f", density:0.0055, exposure:1.35, contrast:1.35,
        update:(time, _k, s) => {
            // Le choc à vitesse réelle ; puis le temps ralentit au moment où la motrice bascule
            const t = time < 2.1 ? time : 2.1 + (time - 2.1) * 0.62, since = t - IMPACT;
            for (let i = 0; i < 3; i++) pose(i, since);
            const lead = cars[0].position, hit = since > 0 && since < 0.7 ? 1 - since / 0.7 : 0;
            for (const { mesh, at, speed, spin, hit:when } of blocks) {
                const f = Math.max(0, t - when);
                mesh.position.set(at[0] + speed[0] * f, at[1] + speed[1] * f - 4.9 * f * f, at[2] + speed[2] * f);
                mesh.rotation.set(spin * f, spin * 0.6 * f, spin * 1.3 * f);
            }
            dust.setEnabled(since > 0.02); dust.scaling.setAll(0.3 + 2.1 * smooth(0, 1.6, since)); dust.position.x = 1 + 3 * smooth(0, 1.4, since);
            fire.setEnabled(since > -0.9 && since < 1.5); if( !calm ) fire.scaling.set(1, 0.7 + Math.random() * 0.7, 0.85 + Math.random() * 0.4);
            const carried = cars[0].computeWorldMatrix(true);
            for (const [glow, at] of riding) Vector3.TransformCoordinates(at, carried).subtractToRef(ORIGIN, glow.position);
            glows.forEach(glow => glow.setEnabled(fire.isEnabled(false)));
            glows.forEach((glow, i) => glow.scaling.setAll(calm ? 0.8 : 0.4 + Math.abs(Math.sin(time * 27 + i * 2)) * 0.9));
            s.accent.position.set(ORIGIN.x + lead.x + 3, ORIGIN.y + lead.y + 0.4, ORIGIN.z + lead.z + 2.6); s.accent.intensity = since > -0.9 && since < 1.5 ? (calm ? 1.2 : 0.7 + 1.6 * Math.random()) : 0;
            s.fill.position.set(ORIGIN.x + lead.x, ORIGIN.y + lead.y + 3, ORIGIN.z + lead.z + 5.5);
            // Caméra : elle suit la motrice, encaisse le choc, et la regarde tomber
            const jolt = shake(time, 0.02 + 0.22 * hit), follow = smooth(-1.1, 0.6, since);
            eye.set(start.x + jolt.x, start.y + jolt.y - 1.2 * smooth(0.6, 2.4, since), start.z + jolt.z + 2.4 * smooth(0.3, 1.6, since));
            aim.set(-7 + (Math.min(lead.x + 3, 9) + 7) * follow, Math.max(lead.y + 1.2, DECK - 12), lead.z * 0.75 * follow);
        },
    };
}

/* ===== DEDANS : la voiture tourne, tout flotte ===== */
function fall():MemorySet {
    const root = place("fall"), rand = seededRandom(1347), spin = node("fall.spin", root, 0, 1.3, 0), kit = new Kit("memory.fall", "memory", spin);
    kit.at(0, -1.3, 0, 0, () => carriage(kit, { skip:(row, side) => row === 4 && side > 0 }));
    finish(spin, kit);
    // Ceux qui ne tiennent plus à rien
    const loose = node("fall.loose", root, 0, 1.3, 0), own = new Kit("memory.fall.loose", "memory", loose);
    const limp = (a:number):[[number, number, number], [number, number, number]] => [[a * 0.36, 0.5, 0.1], [a * 0.5, 0.74, 0.26]];
    own.at(-0.5, -0.5, 2.6, 2.6, () => put(own, "camille", 0, -0.9, 0, 0, { lean:0.5, head:[0.3, -0.4, 0.3], arms:[limp(-1), limp(1)] }), 0.9, 0.5);
    own.at(0.62, 0.35, 3.7, -2.4, () => put(own, "theo", 0, -0.9, 0, 0, { lean:0.3, head:[-0.3, -0.3, -0.3], arms:[limp(-1), limp(1)] }), 1.4, -0.9);
    [[-0.7, 0.4, 1.6, M.leather], [0.55, -0.35, 1.9, M.red], [0.1, 0.62, 2.9, M.panel], [-0.2, -0.72, 3.2, M.blue]].forEach(([x, y, z, m], i) => own.at(x as number, y as number, z as number, i * 1.3, () => own.loft(m as StandardMaterial, [{ at:[0, -0.14, 0], a:0.25, b:0.08, power:5 }, { at:[0, -0.1, 0], a:0.28, b:0.1, power:5 }, { at:[0, 0.1, 0], a:0.28, b:0.1, power:5 }, { at:[0, 0.14, 0], a:0.25, b:0.08, power:5 }], "xz", 28), i * 0.7, i));
    own.at(0.16, -0.05, 1.2, 0.8, () => { own.box(M.red, 0.052, 0.05, 0.2, 0, 0, 0); own.box(M.window, 0.054, 0.014, 0.12, 0, 0.012, 0); }, 0.5, 1); // Le petit train de l'enfant
    finish(loose, own);
    swarm(loose, shard(), glass, 420, () => ({ at:v((rand() - 0.5) * 3, (rand() - 0.5) * 2.2, 0.7 + rand() * 5), turn:v(rand() * 6, rand() * 6, rand() * 6), size:v(0.3 + rand() * 1.2, 1, 0.3 + rand() * 1.2) }));
    swarm(loose, sheetOfPaper(), paper(), 22, () => ({ at:v((rand() - 0.5) * 2.6, (rand() - 0.5) * 2, 0.9 + rand() * 4.4), turn:v(rand() * 6, rand() * 6, rand() * 6) }));
    const eye = v(0, 1.3, -0.6);
    return {
        root, camera:[eye], look:[v(0, 1.3, 4)], subject:v(0, 1.3, 2.4), fov:1.42, stop:4,
        key:{ at:v(0.3, 2.2, 0.4), to:v(0, 1.2, 3), color:"#ffe2c2", power:1.9, angle:2.2 }, fill:{ at:v(-1.6, 1.6, 2), color:"#7fa0ff", power:0.7 }, accent:{ at:v(0, 1.8, 4.8), color:"#ff1c0c", power:1.7 },
        sky:"#6a7698", ground:"#2c2428", ambient:0.5, fog:"#07080d", density:0.05, exposure:1.35, contrast:1.5,
        update:(time, _k, s) => {
            if( !calm ) { spin.rotation.set(0.5 * time, 0, 0.3 + time * time * 1.7); loose.rotation.set(0.24 * time, 0, -0.2 + time * 1.1); loose.position.z = -time * 0.7; }
            const jolt = shake(time, 0.03); eye.set(jolt.x, 1.3 + jolt.y, -0.6);
            const lit = calm || Math.sin(time * 37) > -0.35;
            s.key.intensity *= lit ? 1 : 0.05; s.set.ambient = lit ? 0.5 : 0.12;
        },
    };
}

/* ===== APRÈS : la place 42 est occupée ===== */
export const RAISE = 3.3; // Instant où il relève la tête (s)
function face():MemorySet {
    const root = place("face"), rand = seededRandom(1313), tilt = node("face.tilt", root), kit = new Kit("memory.face", "memory", tilt);
    tilt.rotation.z = 0.09;
    carriage(kit, { broken:rand, dark:true, skip:(row, side) => side > 0 && row >= PLACE_42.row });
    for (let i = 0; i < 8; i++) { const x = -0.7 + rand() * 1.3, z = -2.4 + rand() * 2, l = 0.35 + rand() * 0.7; kit.tube([M.dark, M.red, M.steel][i % 3], [[x, 2.55, z], [x + 0.05, 2.55 - l * 0.5, z + 0.04], [x - 0.04, 2.55 - l, z + 0.1]], 0.009, 6); }
    finish(root, kit);
    const aside = () => -0.35 - rand() * 1.2; // Rien entre l'objectif et lui
    swarm(root, shard(), glass, 260, () => ({ at:v(aside(), 0.05 + rand() * 0.2, -4 + rand() * 6), turn:v(rand(), rand() * 6, rand()), size:v(0.4 + rand() * 1.3, 1, 0.4 + rand() * 1.3) }));
    swarm(root, sphere(), M.star, 260, () => ({ at:v((rand() - 0.5) * 3, 0.1 + rand() * 2.1, -3 + rand() * 4.6), size:v(0.007, 0.007, 0.007) }));
    // Lui : la manche et la peau des mains du joueur, son billet entre les doigts
    const X = 1.02, Z = ROWS[PLACE_42.row], legs = tornTrousers(), look = { blood:true, legs };
    const seat = new Kit("memory.face.seat", "memory", tilt); // Son siège, le dernier debout
    seat.box(M.blue, 0.56, 0.16, 0.5, X, 0.42, Z); seat.box(M.blue, 0.54, 0.86, 0.12, X, 0.9, Z - 0.27, -0.1); seat.box(M.panel, 0.34, 0.26, 0.14, X, 1.22, Z - 0.29, -0.1); seat.box(M.dark, 0.46, 0.34, 0.3, X, 0.17, Z);
    finish(tilt, seat);
    const still = node("face.still", root), one = new Kit("memory.face.still", "memory", still);
    put(one, "unknown", X, 0, Z, 0, { seat:SEAT_TOP + 0.05, lean:0.2, head:[0.05, 0.85, 0.12], curl:[0.45, 0.5], arms:[[[-0.27, 0.16, 0.12], [-0.13, 0.08, 0.36]], [[0.27, 0.16, 0.12], [0.12, 0.09, 0.38]]] }, look);
    finish(root, one);
    sign(still, X, 0.69, Z + 0.52, 0, { width:0.17, height:0.08, emissive:true, glow:0.4, background:"#d9cfb4", resolution:1800, lines:[{ text:"8847", size:0.4, color:"#17181b", weight:800, align:"center" }, { text:"42", size:0.32, color:"#8d1717", weight:800, align:"center" }] }).rotation.set(1.1, Math.PI, 0);
    const risen = node("face.risen", root), two = new Kit("memory.face.risen", "memory", risen);
    put(two, "unknown", X, 0, Z, 0, { seat:SEAT_TOP + 0.12, lean:0.55, head:[0, -0.62, 0.2], curl:[0.5, 0.5], arms:[[[-0.34, 0.42, 0.2], [-0.27, 0.62, 0.52]], [[0.34, 0.4, 0.2], [0.3, 0.52, 0.5]]] }, { ...look, scream:true });
    finish(root, two);
    const alarm = halo(root, v(-0.7, 2.3, -4.4), 1.9, "#ff1a0c", 0.7);
    beam(root, v(2.4, 2.4, Z + 0.7), v(0.4, 0, Z), 0.5, 1.1, "#a9c2ff", 0.26); // La lune par une vitre brisée
    const eye = v(0.7, 1.5, Z + 2.6), aim = v(X, 1, Z);
    return {
        root, camera:[eye], look:[aim], subject:k => v(X, 1.2, Z + (k > 0.6 ? 0.62 : 0.2)), fov:0.95, stop:5,
        key:{ at:v(1.6, 2.4, Z + 1.5), to:v(X, 0.9, Z), color:"#bfd2ff", power:2, angle:1.6 }, fill:{ at:v(1.15, 0.55, Z + 1.15), color:"#ffb8a0", power:0.25 }, accent:{ at:v(-0.6, 2.1, Z - 1.6), color:"#ff180a", power:1.3 },
        sky:"#5a6c94", ground:"#2c2426", ambient:0.4, fog:"#0b0d14", density:0.07, exposure:1.35, contrast:1.5,
        update:(time, _k, s) => {
            const after = time - RAISE, up = after > 0.16, near = smooth(0.16, 0.34, after), creep = smooth(0, RAISE, time);
            still.setEnabled(!up); risen.setEnabled(up);
            risen.position.z = 0.34 * near + (calm ? 0 : 0.06 * Math.max(0, after - 0.4));
            const tremble = up && !calm ? shake(time, 0.012 + 0.02 * near) : v(0, 0, 0);
            risen.position.x = tremble.x; risen.position.y = tremble.y;
            eye.set(0.7 + 0.24 * creep, 1.5 - 0.16 * creep, Z + 2.6 - 1.16 * creep);
            if( up ) { eye.set(X + 0.02, 1.27 + tremble.y * 0.5, Z + 1.3); aim.set(X, 1.22, Z); } else aim.set(X, 1.05 + 0.05 * creep, Z);
            const pulse = calm ? 0.6 : 0.5 + 0.5 * Math.sin(time * 2.2);
            alarm.scaling.setAll(0.5 + 0.6 * pulse); s.accent.intensity = 0.4 + 1.1 * pulse;
            const dark = after > 0 && !up; // La lumière lâche une fraction de seconde
            s.set.ambient = dark ? 0.01 : up ? 0.34 : 0.4;
            if( dark ) s.key.intensity = s.fill.intensity = s.accent.intensity = 0;
            if( up ) { s.fill.intensity = 1.9; s.key.intensity = 1.2; s.accent.intensity = calm ? 1.2 : 1 + Math.random(); }
        },
    };
}
// Pantalon déchiré et taché
function tornTrousers():StandardMaterial {
    const material = cloth("trousers.torn", "#ffffff", 0.2);
    material.diffuseTexture = makeTexture("memory.torn", 512, 909, (ctx, size, rand) => {
        ctx.fillStyle = "#23262e"; ctx.fillRect(0, 0, size, size);
        speckle(ctx, size, rand, 5000, 1.6, "#6a6d76", "#000000", 0.3);
        for (let i = 0; i < 9; i++) { // Accrocs : la peau, puis le sang
            const x = rand() * size, y = size * (0.35 + rand() * 0.6), r = 16 + rand() * 26;
            for (const [k, color] of [[1.25, "rgba(70,5,8,0.95)"], [0.8, "#8f5f4c"], [0.5, "rgba(110,10,12,0.95)"]] as const) { ctx.fillStyle = color; ctx.beginPath(); for (let a = 0; a < 11; a++) ctx.lineTo(x + Math.cos(a / 11 * 6.283) * r * k * (0.6 + rand() * 0.6), y + Math.sin(a / 11 * 6.283) * r * k * (0.8 + rand())); ctx.fill(); }
            ctx.fillStyle = "rgba(78,6,9,0.85)"; for (let d = 0; d < 4; d++) ctx.fillRect(x + (rand() - 0.5) * r * 1.6, y, 2 + rand() * 4, r * (1 + rand() * 3));
        }
    });
    return material;
}

export type FinalId = "ride" | "derail" | "fall" | "face";
const BUILD:Record<FinalId, () => MemorySet> = { ride, derail, fall, face };
const built = new Map<FinalId, MemorySet>();
/** Construit un plan au premier appel (finale.ts le demande dans le noir, avant d'en avoir besoin). */
export function getFinalSet(id:FinalId):MemorySet {
    let set = built.get(id);
    if( !set ) { set = BUILD[id](); set.root.setEnabled(false); built.set(id, set); applyRelief(); }
    return set;
}
