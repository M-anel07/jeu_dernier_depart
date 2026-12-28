// src/wagon/people_pose.ts
import { Curve3, Vector3 } from "@babylonjs/core";

/*
    Attitudes des personnages des souvenirs (people.ts) et courbe lissée des membres.
    Les points des bras sont donnés par rapport aux HANCHES (y = 0 aux hanches), ceux des jambes par
    rapport au sol. Le personnage regarde +Z ; x négatif = son bras gauche à l'image quand on lui fait face.
*/
type P = readonly [number, number, number];
export interface Pose {
    seat? : number;                 // Hauteur de l'assise : personnage assis
    hip?  : number;                 // Hauteur des hanches debout (0.92 par défaut)
    lean? : number;                 // Buste penché en avant (rad)
    sway? : number;                 // Buste penché de côté (rad)
    twist?: number;                 // Buste tourné par rapport aux jambes (rad)
    head? : [yaw:number, pitch:number, roll:number];
    arms? : [[P, P] | undefined, [P, P] | undefined]; // [coude, poignet] à gauche puis à droite
    legs? : [[P, P] | undefined, [P, P] | undefined]; // [genou, cheville]
    curl? : [number, number];       // Doigts : 0 tendus, 1 poing fermé
    feet? : number;
}
// Courbe de Catmull-Rom passant par tous les points : aucun coude cassé
export function Catmull(points:readonly P[], samples:number):[number, number, number][] {
    const curve = Curve3.CreateCatmullRomSpline(points.map(p => new Vector3(...p)), Math.max(2, Math.round(samples / (points.length - 1)))).getPoints();
    return curve.map(p => [p.x, p.y, p.z]);
}
