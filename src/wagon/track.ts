// src/wagon/track.ts
import { Curve3, Path3D, Vector3 } from "@babylonjs/core";
import { TRACK_PATH } from "./config.ts";

/*
    Géométrie du tracé du train, partagée par tous les modules qui en dépendent
    (coque du tunnel, rails extrudés, déplacement du wagon, portails du dépôt…).

    1. Curve3.CreateCatmullRomSpline : transforme la liste de points de contrôle TRACK_PATH
       en une courbe lisse qui passe EXACTEMENT par chaque point. Entre deux points, la spline
       de Catmull-Rom utilise aussi les deux voisins pour calculer une tangente continue :
       pas de cassure dans les virages.
    2. Path3D : à partir des points de la courbe, calcule pour chaque point une tangente
       (direction du rail), une normale et une binormale, ainsi que la longueur cumulée.
       getPointAt(t) / getTangentAt(t) donnent alors la position et la direction pour une
       fraction t ∈ [0, 1] de la LONGUEUR totale (vitesse constante le long du rail).
*/

// Nombre de points intermédiaires calculés entre deux points de contrôle
const POINTS_PER_SEGMENT = 24;

// Courbe lisse (false = tracé ouvert : le dernier point n'est pas relié au premier)
export const TRACK_CURVE  = Curve3.CreateCatmullRomSpline(TRACK_PATH, POINTS_PER_SEGMENT, false);
// Liste des points de la courbe
export const TRACK_POINTS = TRACK_CURVE.getPoints();
// Chemin 3D (repères tangent/normal/binormal + abscisse curviligne)
export const TRACK_3D     = new Path3D(TRACK_POINTS);
// Longueur totale du parcours, en mètres
export const TRACK_LENGTH = TRACK_3D.length();

/* OUTILS */
// ATTENTION : Path3D.getPointAt() renvoie un vecteur INTERNE réutilisé à chaque appel.
// On renvoie donc toujours une copie, pour pouvoir conserver plusieurs points en même temps.
export function trackPoint(t:number):Vector3 {
    return TRACK_3D.getPointAt(Math.min(Math.max(t, 0), 1)).clone();
}
// Tangente (direction de marche, normalisée) par différence finie centrée :
// (P(t + ε) − P(t − ε)) / 2ε. Lisse, et indépendante des caches internes de Path3D.
export function trackTangent(t:number):Vector3 {
    const eps = 0.25 / TRACK_LENGTH; // ±25 cm le long du tracé
    const a   = trackPoint(t - eps);
    const b   = trackPoint(t + eps);
    return b.subtractInPlace(a).normalize();
}

// Vecteur latéral horizontal (vers la DROITE du sens de marche) à partir d'une tangente.
// Babylon est en repère « main gauche » : Cross(haut, avant) = droite.
// On utilise le haut du monde (0, 1, 0) plutôt que la normale du Path3D : ainsi les murs
// et les traverses restent verticaux même dans la pente.
export function lateralOf(tangent:Vector3):Vector3 {
    return Vector3.Cross(Vector3.Up(), tangent).normalize();
}

// Recherche la première fraction t (parcourue dans le sens de marche, à partir de tFrom)
// pour laquelle la condition est vraie. Utile pour trouver « où le train franchit x = 28 ».
export function findTrackT(condition:(point:Vector3) => boolean, tFrom = 0, steps = 4000):number {
    for (let i = 0; i <= steps; i++) {
        const t = tFrom + (1 - tFrom) * (i / steps);
        if( condition(trackPoint(t)) ) return t;
    }
    return 1; // Condition jamais remplie : fin du tracé
}
