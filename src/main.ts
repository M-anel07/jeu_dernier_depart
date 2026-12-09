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

// SOCLE : moteur, scène, contrôles
import "./wagon/base.ts";
import "./wagon/controls/refresh.ts";
import "./wagon/controls/mouse.ts";
import "./wagon/controls/keyboard.ts";
import "./wagon/hud.ts";
// JOUEUR : la caméra FPS doit exister avant le post-traitement (atmosphere.ts)
import "./wagon/player.ts";
// GARE : décor, rame, rails, porte, lumières, particules, ambiance
import "./wagon/station.ts";
import "./wagon/wagon.ts";
import "./wagon/rails.ts";
import "./wagon/door.ts";
import "./wagon/lights.ts";
import "./wagon/particles.ts";
import "./wagon/atmosphere.ts";
import "./wagon/lever.ts";
//import "./wagon/torch.ts";       // Torche enflammée : hors thème (gare moderne), remplacée par l'éclairage de la gare
// Fonctionnements du jeu
import "./wagon/game/door_player_collision.ts";
import "./wagon/game/wagon_player_collision.ts";
import "./wagon/game/wagon_onRails.ts"; // Importe aussi chest.ts (chargement asynchrone du .glb) : en dernier
//import "./wagon/game/day_night_cycle.ts"; // Hors sujet : la partie se déroule à 23:47, en pleine nuit
//import "./wagon/game/lever_controls.ts";
// Textures (exercices du cours)
//import "./wagon/texture_sample.ts";
//import "./wagon/texture_plus.ts";

import "./wagon/particule_porte.ts";
