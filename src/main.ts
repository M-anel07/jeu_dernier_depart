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
import { scene } from "./wagon/base.ts";
import { glueGraffiti } from "./wagon/signage.ts";
import { applyRelief } from "./wagon/relief.ts";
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
import "./wagon/big_clock.ts";  // Horloge du chalet
import "./wagon/tension.ts";    // Tension progressive : bruits secs au loin
import "./wagon/environment.ts"; // 8 modèles de décorations, panneau rouge du portique
import "./wagon/clues.ts";       // Textes du hall et du dépôt
import "./wagon/signals.ts";     // Caténaires et panneaux de la ligne électrique
import "./wagon/terrain.ts";     // Montagne, vallée, forêt et crêtes au loin
import "./wagon/station_front.ts"; // Façades de la petite gare, lierre, herbes et voie envahie
import "./wagon/chalet.ts";      // Le chalet-gare, son auvent, la cour et le portique
import "./wagon/posters.ts";     // Affiches déchirées et avis de recherche
import "./wagon/village.ts";     // Village abandonné, à visiter dans l'ordre qu'on veut
import "./wagon/halt.ts";        // Halte du terminus et viaduc rompu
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
import "./wagon/title.ts";        // Page de lancement : la gare filmée en direct
import "./wagon/lever.ts";
// Fonctionnement du jeu
import "./wagon/game/wagon_onRails.ts";
import "./wagon/train_doors.ts"; // Portes libérées par la cloche
import "./wagon/game/lever_controls.ts"; // Levier plombé (voir inquiry.ts)
import "./wagon/game/wagon_player_collision.ts"; // Importe locker.ts (consigne du terminus)
// Ambiance de nuit : tags, bruits, vent
import "./wagon/night_decor.ts";
import { shutMoonOut } from "./wagon/service.ts"; // Dépôt et tunnel : charpente, outillage, voûte, éclairage
import "./wagon/wind.ts";
// Objets à examiner, récit et frayeurs
import "./wagon/flashback.ts";    // Souvenirs en 3D sur les preuves clés (memory_sets.ts)
import "./wagon/narrative.ts";    // Pensées du voyageur au fil de la découverte
import "./wagon/interactions.ts"; // Billet, valise, cloche, consigne (importe hands.ts)
import "./wagon/jumpscare.ts";
import "./wagon/blackout.ts";      // Coupure de courant dans le train : quelqu'un dans l'allée
import "./wagon/announcements.ts"; // Annonces de gare, dont une détraquée
import "./wagon/wake.ts";          // Le voyageur ouvre les yeux
import "./wagon/map.ts";           // Plan de la gare (M) : où l'on est, ce qu'il reste à faire
import "./wagon/tutorial.ts";      // Premiers pas : les touches s'apprennent en jouant

import "./wagon/particule_porte.ts";

// Les graffitis se plaquent sur les murs, une fois ceux-ci construits (signage.ts)
glueGraffiti();
// Relief et grain de toutes les matières (relief.ts)
applyRelief();
// Dépôt et tunnel : la lune n'y entre que par les ouvertures (service.ts)
shutMoonOut();
// Tout est créé : les matériaux se mettent à jour une seule fois, avec toutes leurs lumières (voir base.ts)
scene.blockMaterialDirtyMechanism = false;
