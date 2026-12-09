// //import nécéssaire pour le fonctionnement des particules de poussière

// import { Mesh, MeshBuilder } from "@babylonjs/core";
// import { scene } from "./base.ts";
// import { doorRoot } from "./door.ts";
// import { Vector3 } from "@babylonjs/core/Maths/math.vector";


// // Définition d'une particule de poussière ce que elle est 
// interface Particule {
//     mesh: Mesh;       // le cube affiché
//     age: number;      // temps écoulé depuis la naissance
//     duree: number;    // durée de vie totale
//     vitesse: number;  // vitesse vers le haut
// }

// const particules: Particule[] = []; // Tableau pour stocker les particules de poussière quand elles seront créees 

// let actif = false;       // true quand la porte est ouverte
// let temps = 0;           // chrono entre deux naissances

// //function pour créer les particules de poussière quand la porte est ouverte
// function createParticule() {
//     const particule = MeshBuilder.CreateBox("particule", { size: .1 }, scene); // On crée un petit cube pour représenter la particule avec un taille de 0.1 et dans la scène
//     particule.parent = doorRoot; // On attache la particule à la porte pour qu'elle suive le mouvement de la porte
//     particule.position = new Vector3(0, 0, 0); // On positionne la particule à l'origine de la porte
//     particules.push({ mesh: particule, age: 0, duree: 1, vitesse: 1 }); // On ajoute la particule au tableau avec un age de 0, une durée de vie de 1 seconde et une vitesse de 1 unité par seconde
// }

// //boucle pour que les particules se jouent à chaque fois que la porte s'ouvre 
// function

// //function pour mettre à jour les particules de poussière
// function updateParticules() {
//     if (actif) { // Si la porte est ouverte
//         temps++; // On incrémente le chrono
//         if (temps > 10) { // On crée une nouvelle particule toutes les 10 images
//             createParticule(); // On crée une nouvelle particule
//             temps = 0; // On réinitialise le chrono
//         }
//     }
// }

// // On appel le start et le stop pour que la porte les appelles 
// export function startDoorParticles(): void { actif = true; }
// export function stopDoorParticles(): void { actif = false; }


