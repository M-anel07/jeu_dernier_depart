import { door, doorRoot } from "../door.ts";
import { playerBody, playerOnBoard, playerReady, playerRoot } from "../player.ts";
import { hooksRenderLoop } from "../controls/refresh.ts";

/*
    Gestion de la collision entre la porte et le joueur.
 */

if( doorRoot && playerRoot ) { //On vérifie si la porte et le joueur existent
    hooksRenderLoop.set('door.playerContact', () => { // On ajoute une fonction à la boucle de rendu pour vérifier la collision entre la porte et le joueur
        if( !playerReady || !playerOnBoard ) return; // On ignore la détection si le joueur n'est pas prêt ou n'est pas à bord du wagon

        door.computeWorldMatrix(true); // On calcule la matrice de transformation de la porte pour pouvoir vérifier la collision avec le joueur
        playerBody.computeWorldMatrix(true);

        if(playerBody.intersectsMesh(door, true)) { // On vérifie si le joueur touche la porte
            window.location.reload();
        }
    });
}