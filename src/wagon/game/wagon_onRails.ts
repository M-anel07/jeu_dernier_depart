import { hooksRenderLoop } from "../controls/refresh.ts";
import { playerOnBoard, setOutBoard } from "../player.ts";
import { startParticles, stopParticles } from "../particles.ts";
import { TRACK_PATH, WAGON } from "../config.ts";
import { wagonRoot } from "../wagon.ts";
import { Path3D } from "@babylonjs/core";
import { openChest } from "../chest.ts";

/*
    Faire avancer le wagon le long des rails, de manière progressive.
 */

const track       = new Path3D(TRACK_PATH); // On crée un objet Path3D à partir du chemin des rails pour pouvoir calculer la position du wagon le long de ce chemin
const trackLength = track.length(); // On calcule la longueur totale du chemin des rails pour pouvoir calculer la progression du wagon le long de ce chemin

let wagonProgression = 0; // On initialise la progression du wagon le long du chemin des rails à 0 (début du chemin)
hooksRenderLoop.set('wagon.move', (dt:number) => { // On ajoute une fonction à la boucle de rendu pour faire avancer le wagon le long du chemin des rails
    if( !playerOnBoard ) { // On vérifie si le joueur est à bord du wagon, si ce n'est pas le cas, on arrête les particules et on ne fait pas avancer le wagon
        stopParticles();
        return;
    }
    startParticles();

    wagonProgression = Math.min(wagonProgression + (WAGON.SPEED * dt) / trackLength, 1); // On calcule le pourcentage de progression du wagon

    const pos = track.getPointAt(wagonProgression); // On calcule la position du wagon le long du chemin des rails en fonction de la progression du wagon le long de ce chemin
    wagonRoot.position.copyFrom(pos); // On met à jour la position du wagon pour qu'il soit à la position calculée le long du chemin des rails
    wagonRoot.lookAt(pos.add(track.getTangentAt(wagonProgression))); // On fait en sorte que le wagon regarde dans la direction du chemin des rails en calculant la tangente du chemin des rails à la position du wagon et en faisant en sorte que le wagon regarde dans cette direction

    if(wagonProgression >= 1 ) {
        setOutBoard();
        openChest();
    }
});