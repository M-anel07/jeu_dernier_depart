// src/main.ts
/*
    Point d'entrée de « Dernier départ ».
    L'ordre des imports compte : chaque module s'exécute dans cet ordre et peut utiliser
    ce que les précédents ont créé (scène, caméra, wagon…).
*/

// DEMONSTRATIONS (cours, conservées comme référence)
//import "./courses/sample.ts";
//import "./courses/base.ts";
//import "./courses/meshes.ts";
//import "./courses/debug.ts";
//import "./courses/group.ts";
//import "./courses/materials.ts";
//import "./courses/physic.ts";
//import "./courses/collisions.ts";
//import "./courses/cursor.ts";
//import "./courses/impulse.ts";
//import "./courses/shadow.ts";

// SOCLE : moteur, scène, contrôles, état de l'ambiance de nuit
import "./wagon/base.ts";
import "./wagon/controls/refresh.ts";
import "./wagon/controls/mouse.ts";
import "./wagon/controls/keyboard.ts";
import "./wagon/night.ts";
import "./wagon/hud.ts";
// JOUEUR : la caméra FPS doit exister avant le post-traitement (atmosphere.ts)
import "./wagon/player.ts";      // Importe aussi wagon.ts
// GARE : décor, rames, rails, grille, lumières, particules, ambiance
import "./wagon/station.ts";
import "./wagon/wagon.ts";
import "./wagon/rails.ts";
import "./wagon/rames.ts";
import "./wagon/tunnels.ts";    // Portails des tunnels de service au bout des embranchements
import "./wagon/annex.ts";      // Salles et tunnels à pied (derrière le quai, archives du terminus)
import "./wagon/arrival_decor.ts"; // Le terminus meublé
import "./wagon/trains.ts";     // Voiture 5, viaduc et rames de passage
import "./wagon/big_clock.ts";  // Grande horloge sous le panneau rouge
import "./wagon/tension.ts";    // Tension progressive : bruits secs et apparitions furtives
import "./wagon/environment.ts"; // 8 modèles de décorations, verrière brisée, panneau lointain
import "./wagon/clues.ts";       // Textes du hall et du dépôt
import "./wagon/signals.ts";     // Caténaires et panneaux de la ligne électrique
import "./wagon/city.ts";        // Ville, réverbères et arbres autour de la gare
import "./wagon/lamps.ts";       // Éclairage d'appoint du quai (sans lumière en plus)
import "./wagon/trail.ts";       // Indices découverts à pied avant d'atteindre la rame
import "./wagon/decay.ts";       // Crasse, moisissures et fissures de la gare abandonnée
import "./wagon/props.ts";       // Modèles .glb animés : horloge, barrière, cloche
import "./wagon/depot_wall.ts";  // Mur de photos de l'équipe et mots du problème (salle des machines)
import "./wagon/switches.ts";    // Levier d'aiguillage du dépôt : le train attend qu'il soit réglé
import "./wagon/door.ts";
import "./wagon/barricade.ts";   // Portail et garde-corps qui ferment l'accès à pied à la rame
import "./wagon/gare.ts";        // Marquise, guichets, repères de quai : une vraie gare
import "./wagon/lights.ts";
import "./wagon/particles.ts";
import "./wagon/atmosphere.ts";
import "./wagon/lever.ts";
//import "./wagon/torch.ts";       // Torche enflammée : hors thème (gare moderne)
// Fonctionnement du jeu
import "./wagon/game/wagon_onRails.ts";
import "./wagon/train_doors.ts"; // Portes libérées par la cloche
import "./wagon/game/lever_controls.ts"; // Levier plombé (voir inquiry.ts)
import "./wagon/game/wagon_player_collision.ts"; // Importe locker.ts (consigne du terminus)
//import "./wagon/game/door_player_collision.ts"; // Retiré : rechargeait la page (aucun échec dans ce jeu)
//import "./wagon/game/day_night_cycle.ts";       // Cycle en boucle du cours : le jeu se déroule de nuit
// Ambiance de nuit : tags, ombres, vent
import "./wagon/night_decor.ts";
import "./wagon/wind.ts";
// Objets à examiner, récit et frayeurs
import "./wagon/flashback.ts";    // Souvenirs en 3D sur les preuves clés (memory_sets.ts)
import "./wagon/narrative.ts";    // Pensées du voyageur au fil de la découverte
import "./wagon/interactions.ts"; // Billet, valise, cloche, consigne (importe hands.ts)
import "./wagon/jumpscare.ts";
import "./wagon/stalker.ts";       // L'ombre qui suit le voyageur
import "./wagon/announcements.ts"; // Annonces de gare, dont une détraquée
import "./wagon/wake.ts";          // Réveil : paupières qui s'ouvrent, rappel du billet dans le sac (I)
// Textures (exercices du cours)
//import "./wagon/texture_sample.ts";
//import "./wagon/texture_plus.ts";

import "./wagon/particule_porte.ts";
