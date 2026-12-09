import { wagonHitbox, wagonRoot } from "../wagon.ts";
import { playerBody, playerOnBoard, playerReady, playerRoot, setOnBoard } from "../player.ts";
import { hooksRenderLoop } from "../controls/refresh.ts";

///*
//    Détection de la collision entre le wagon et le joueur.
// */

if( wagonRoot && playerRoot ) { //On vérifie si wagon et player existent
    // Vérifie à chaque rendu si le joueur entre en contact avec le wagon.
    hooksRenderLoop.set('wagon.playerContact', () => {
        // Ignore la détection si le joueur n'est pas prêt ou est déjà à bord.
        if( !playerReady || playerOnBoard ) return;

        // Si les hitbox se touchent, le joueur monte à bord.
        if( playerBody.intersectsMesh(wagonHitbox, true) ) { // On vérifie si le joueur touche le wagon
            setOnBoard(); // On met à jour l'état du joueur pour indiquer qu'il est à bord du wagon
            console.log('player on board'); // On affiche un message dans la console pour indiquer que le joueur est à bord du wagon
        }
        else {
            console.log('player not on board'); // On affiche un message dans la console pour indiquer que le joueur n'est pas à bord du wagon
        }
    });
}