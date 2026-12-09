import { scene } from "./base.ts";
import { MeshBuilder, Path3D, Vector3 } from "@babylonjs/core";
import { DEBUG, RAILS, TRACK_PATH } from "./config.ts";

// Chargement des configurations
const { GAUGE, SLEEPER_SPACING } = RAILS;

// Debug : Affichage des points passage.
if( DEBUG ) {
    for(const i in TRACK_PATH) {
        const t = MeshBuilder.CreateSphere(`rails.debug.${i}`, {segments:1, diameter:.2}, scene);
        t.position = TRACK_PATH[i];
    }
}

/* CHEMIN 3D */
// Génération du chemin 3D, et calcul de face supérieure
const track    = new Path3D(TRACK_PATH);
const tangents = track.getTangents();
const up       = Vector3.Up();

/* RAILS */
// Génération du profil d'extrusion (si on regarde les coordonnées, ça forme un carré)
const shape = [
    new Vector3(-0.04, 0, 0),
    new Vector3(0.04, 0, 0),
    new Vector3(0.04, 0.08, 0),
    new Vector3(-0.04, 0.08, 0),
    new Vector3(-0.04, 0, 0),
];
// Génération des barres du rail en extrudant selon le chemin, à partir du profil
for (const side of [-1, 1]) {
    const path = TRACK_PATH.map((p, i) => {
        const lateral = Vector3.Cross(up, tangents[i]).normalize();
        return p.add(lateral.scale(side * GAUGE));
    });
    MeshBuilder.ExtrudeShape(`rails.rail.${side}`, { shape, path }, scene);
}

/* TRAVERSES */
// Comptage des traverses
const sleeperCount = Math.floor(track.length() / SLEEPER_SPACING);
// Le modèle de traverse, invisible : il ne sert qu'à créer les instances
const sleeperModel     = MeshBuilder.CreateBox("sleeperModel", { width:1, height:0.04, depth:0.16 }, scene);
sleeperModel.isVisible = false;
for (let i = 0; i <= sleeperCount; i++) {
    const t       = (i * SLEEPER_SPACING) / track.length(); // position de 0 à 1 le long du chemin
    const pos     = track.getPointAt(t);
    const sleeper = sleeperModel.createInstance(`rails.sleeper.${i}`);
    sleeper.position.copyFrom(pos);
    sleeper.position.y -= 0.02; // sous les rails
    sleeper.lookAt(pos.add(track.getTangentAt(t))); // s'oriente dans le sens du rail, y compris en pente
}