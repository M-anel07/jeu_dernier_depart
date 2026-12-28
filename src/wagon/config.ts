// src/wagon/config.ts
import {Color3, Color4, Vector3} from "@babylonjs/core";

/*
    Configuration centrale de « Dernier départ ».
    Toutes les dimensions sont en mètres (1 unité Babylon = 1 m).
    Repère : Y vers le haut, Z = direction de départ du train (vers le chalet et le portique au fond).
*/

// Mode debug : affiche l'inspecteur Babylon et les repères. À laisser à false pour le rendu final.
export const DEBUG      = false;

/* PALETTE « DERNIER DÉPART » */
// Couleurs imposées par le cahier des charges (urbex moderne, gare française fermée)
export const PALETTE = {
    BETON      : Color3.FromHexString("#64748B"), // Béton brut des murs et du quai
    ACIER      : Color3.FromHexString("#334155"), // Acier sombre des rails et charpentes
    BLEU_NUIT  : Color3.FromHexString("#0F172A"), // Fond de la signalétique
    BLANC      : Color3.FromHexString("#F8FAFC"), // Texte de la signalétique, bandes de quai
    AMBRE      : Color3.FromHexString("#D97706"), // Alertes, mentions « Retard »
    ROUGE      : Color3.FromHexString("#DC2626"), // Urgence, balise, panneau « VOIE FERMÉE »
    NEON       : Color3.FromHexString("#F1F5F9"), // Néons blancs froids
    // Versions texte (CSS) pour le dessin dans les textures dynamiques (canvas 2D)
    HEX: {
        BETON: "#64748B", ACIER: "#334155", BLEU_NUIT: "#0F172A", BLANC: "#F8FAFC",
        AMBRE: "#D97706", ROUGE: "#DC2626", NEON: "#F1F5F9",
    },
};

// Nom du terminus, affiché sur les panneaux et les papiers. Il est aussi prononcé dans l'annonce d'accueil
// (annonce_accueil.mp3) : à régénérer avec « npm run voix » si on le change ici
export const TERMINUS = "Combe-Noire";

/* PLAN DE LA GARE */
// Les zones sont posées le long du tracé du train (voir TRACK_PATH ci-dessous) :
//   quai de départ (z < 30) → cour du chalet (30 < z < 80) → triage → dépôt technique (x ≈ 48)
//   → tunnel de service qui descend (x > 72) → salle des consignes souterraine (arrivée).
export const STATION = {
    // Au-delà de ce z, la voie et le bord du quai sont fermés : on ne rejoint la rame que par le quai
    TRACK_BLOCK_Z: 46.5,
    // Sol extérieur (ballast) : rectangle [X_MIN..X_MAX] × [Z_MIN..Z_MAX] à y = 0
    GROUND: { X_MIN: -32, X_MAX: 74, Z_MIN: -62, Z_MAX: 143 },
    // Quai de départ (voie 6) : dalle surélevée à droite de la voie (x > 0)
    PLATFORM: {
        HEIGHT   : 1.1,  // Hauteur du quai au-dessus du rail (quai « haut » de grande ligne)
        EDGE_X   : 2.2,  // Bord du quai, côté voie (le train passe en x = 0)
        BACK_X   : 10.5, // Mur du fond du quai
        Z_START  : -40,  // Extrémité sud du quai
        Z_END    : 30,   // Le quai s'élargit ensuite devant le chalet
        BACK_WALL_H: 4,  // Hauteur du mur du fond (la marquise de gare.ts s'y accroche sans couvrir la voie)
        MAST_X   : 8.8,  // Alignement des mâts d'éclairage
    },
    // Cour de la gare : bout du quai à ciel ouvert, élargi autour du chalet (zone d'éclairage « hall »)
    HALL: {
        X_MIN    : -8,   // Clôture ouest (de l'autre côté de la voie)
        X_MAX    : 26,   // Clôture est (derrière le chalet)
        Z_START  : 30,
        Z_END    : 80,   // Clôture nord et portique au panneau rouge (élément qui attire l'œil)
        TRACK_OPENING_W: 6,   // Largeur du passage du train dans la clôture nord
        TRACK_OPENING_H: 2.6, // Hauteur des massifs qui ferment ce passage de part et d'autre de la grille
    },
    // Le chalet-gare (chalet.ts) : murs [X0..X1] × [Z0..Z1], faîtage le long de Z
    CHALET: {
        X0: 12.4, X1: 24, Z0: 47, Z1: 65,
        WALL_H : 4.8,  // Hauteur des murs au-dessus du quai…
        STONE_H: 2.9,  // …dont le rez-de-chaussée en pierre
        RISE   : 3.8,  // Du haut des murs au faîte
        OVER   : 1.55, // Débord du toit
        DOOR_Z : 56,   // Entrée de la salle d'attente, face à la voiture 6
        AWNING : { X: 7.1, Z0: 45.4, Z1: 66.6, LOW: 3.15, HIGH: 3.8 }, // Auvent : rive côté voie, longueur, hauteurs
        GANTRY : { HALF: 5, Y: 7.9 },          // Portique : demi-largeur et hauteur du panneau
        LAMP   : { X: 10.4, Y: 7.6, Z: 40 },   // Lampadaire de la cour
    },
    // Dépôt technique : bâtiment d'atelier traversé par la voie
    DEPOT: {
        X_MIN: 28, X_MAX: 68,
        Z_MIN: 106, Z_MAX: 130,
        HEIGHT: 10,
        OPENING_W: 7,  // Largeur des portails d'entrée/sortie du train
        OPENING_H: 6,
    },
    // Tunnel de service : coque extrudée le long du tracé, entre le portail et la salle d'arrivée
    TUNNEL: {
        PORTAL_X  : 74,   // Façade du massif de terre (entrée du tunnel), perpendiculaire à la voie
        PORTAL_T  : 1,    // Épaisseur de la façade
        END_Z     : 46,   // Le tunnel débouche dans la salle des consignes (mur nord)
        WIDTH     : 7,    // Largeur intérieure
        HEIGHT    : 5.5,  // Hauteur intérieure (sommet de la voûte, au-dessus du rail)
        FLOOR_Y   : -0.35, // Sol du tunnel, sous le niveau du rail
        FRAME     : 1.2,  // Marge entre la voûte et le cadre rectangulaire de l'ouverture
        SAMPLES   : 110,  // Nombre de sections calculées le long de la courbe
        ARC_STEPS : 18,   // Nombre de segments de la voûte en demi-cercle
        BEACON_STEP: 12,  // Espacement du balisage lumineux (mètres)
        MASSIF_TOP: 11,   // Hauteur du mur de tête du tunnel
        MASSIF    : { Z_MIN: 101, Z_MAX: 137 }, // Largeur de ce mur ; au-delà, la montagne
    },
    // Salle des consignes souterraine (fin du voyage, consigne n°42)
    ARRIVAL: {
        X_MIN: 86, X_MAX: 106,
        Z_MIN: 24, Z_MAX: 46,
        FLOOR_Y: -4,    // Altitude des rails à l'arrivée (le tunnel a descendu de 4 m)
        HEIGHT : 7,     // Hauteur sous plafond au-dessus du rail
        EDGE_X : 96.2,  // Bord du quai d'arrivée (voie en x = 94)
    },
};

/* TRACÉ DU TRAIN */
// Points de contrôle du parcours. Ils seront lissés en courbe Catmull-Rom (Curve3) puis
// convertis en Path3D (voir track.ts). Dénivelé doux : de y = 0 (quai) à y = -4 (souterrain).
export const TRACK_PATH = [
    new Vector3(0, 0, -34),   // Butoir du quai de départ
    new Vector3(0, 0, 0),
    new Vector3(0, 0, 40),    // Entrée dans la cour du chalet
    new Vector3(0, 0, 76),    // Sortie de la gare (sous le portique)
    new Vector3(1.5, 0, 90),  // Début de la courbe vers le dépôt
    new Vector3(8, 0, 102),
    new Vector3(20, 0, 112),
    new Vector3(34, 0, 117),  // Entrée du dépôt technique
    new Vector3(50, 0, 118),
    new Vector3(66, 0, 118),  // Sortie du dépôt
    new Vector3(74, -0.15, 118), // Portail du tunnel : la voie y est orientée plein est (+X)…
    new Vector3(82, -0.6, 118),  // …car ses deux voisins ont le même z (tangente Catmull-Rom = (P+1 − P−1) / 2)
    new Vector3(92, -1.5, 114),  // Le tunnel plonge vers le sud
    new Vector3(103, -2.1, 105), // Grande courbe vers l'est
    new Vector3(100, -2.7, 92),  // Virage en S : retour vers l'ouest…
    new Vector3(85, -3.3, 84),   // … très loin, jusqu'à x = 85
    new Vector3(82, -3.7, 72),   // Nouvelle courbe serrée dans le noir
    new Vector3(90, -4, 63),     // La voie se redresse
    new Vector3(94, -4, 57),     // Dernière ligne droite (alignée sur le quai d'arrivée : x = 94)
    new Vector3(94, -4, 27),  // Butoir de la salle des consignes (le wagon de 12 m y tient en entier)
];
export const WAGON      = {
    // Voiture 6 de la rame 8847 : dimensions en mètres, dans le repère local du wagon
    // (origine au niveau du rail, au centre de la voiture ; +Z = avant, +X = droite)
    LENGTH        : 12,    // Longueur de la voiture
    CAB           : 2.7,   // Longueur de la cabine de conduite, en avant de la voiture 6 (cab.ts)
    HALF_WIDTH    : 1.8,   // Demi-largeur (le bord du quai est à 2.2 m de l'axe de la voie)
    FLOOR_Y       : 1.1,   // Plancher à la hauteur du quai : on entre de plain-pied
    ROOF_Y        : 3.7,   // Sous-face du toit
    DOOR_Z        : 3.6,   // Centre des portes (une de chaque côté)
    DOOR_HALF     : 0.7,   // Demi-largeur des portes
    BOGIE_OFFSET  : 4.2,   // Distance entre le centre de la voiture et chaque bogie
    START_DISTANCE: 96,    // La rame attend devant le chalet (z ≈ 62) : on explore avant de l'atteindre
    SPEED         : 6,     // Vitesse de croisière (m/s)
    ACCELERATION  : 1.4,   // Accélération au départ (m/s²)
    BRAKING       : 1.1,   // Décélération à l'arrivée (m/s²)
    DEPART_DELAY  : 4,     // Secondes entre le levier et le départ (le temps que la grille s'ouvre)
    INITIAL_POS   : new Vector3(0, 0, -34), // Conservé pour les exercices texture_sample / texture_plus
};
export const DOOR       = {
    // Grille de sécurité en travers de la voie, devant la rame : elle ferme la sortie de la gare
    DOOR_WIDTH     : 4,    // Passage libre (le wagon fait 3.6 m de large)
    DOOR_HEIGHT    : 4.4,  // Hauteur (le toit du wagon est à 3.9 m)
    DOOR_DEPTH     : 0.12,
    PILLAR_WIDTH   : 0.2,
    PILLAR_EXCEDENT: .05,
    INITIAL_POS    : new Vector3(0, 0, 74),
};
export const LEVER      = {
    // Levier d'arrêt d'urgence, fixé sur la cloison avant du wagon (repère local du wagon)
    LOCAL_POS      : new Vector3(0, 2.45, 5.84),
    REACH          : 1.9,  // Distance maximale du personnage au levier : il faut s'en approcher (m)
    ANGLE_IDLE     : -0.5, // Manette relevée (radians)
    ANGLE_PULLED   : -2.3, // Manette abaissée vers le voyageur
    LED_LIGHT_ON   : new Color3(0, 1, .2),
    LED_LIGHT_OFF  : new Color3(1, .2, 0),
};
export const RAILS      = {
    GAUGE          : .72, // Demi-écartement : distance de chaque rail à l'axe de la voie
    SLEEPER_SPACING: .65, // Espace entre les traverses
};
export const LOCKER     = {
    // Consigne n°42 : un casier comme les autres, rangée du haut (arrival_decor.ts). Milieu de sa base
    POSITION     : new Vector3(105.8, -1.95, 36.18),
    OPEN_DURATION: 1.8, // Durée d'ouverture de la porte (s)
};
export const PLAYER     = {
    // Morphologie (voyageur de taille moyenne)
    DIAMETER    : .7,  // Largeur du personnage (diamètre de la capsule de collision)
    HEIGHT      : 1.8, // Hauteur du personnage
    EYE_HEIGHT  : 1.65, // Hauteur des yeux = hauteur de la caméra FPS au-dessus des pieds
    SEATED_EYE  : 1.48, // Hauteur des yeux, assis, au-dessus du plancher
    // Position initiale : au bout sud du quai, à 2 m du bord, face au chalet et au panneau rouge (+Z).
    // Ce cadrage montre à la fois la voie (à gauche), le quai et les mâts (à droite) et le point
    // de fuite au fond ; le premier néon est à 9 m devant, donc entièrement dans l'image.
    INITIAL_POS  : new Vector3(4.2, 1.1, -37),
    INITIAL_YAW  : 0,     // Orientation de départ (radians, 0 = regarde vers +Z)
    INITIAL_PITCH: 0.03,  // Regard très légèrement baissé (≈ 2°) : un peu plus de quai visible
    // Caméra FPS
    FOV          : 1.48,  // Champ de vision HORIZONTAL (radians, ≈ 85°) : cadrage identique en 16/9 ou en fenêtre très large
    NEAR_CLIP    : .05,   // Distance minimale d'affichage (évite de « voir à travers » les murs proches)
    // Balancement de la tête pendant la marche (discret, pour la sensation de pas)
    BOB_FREQUENCY: 1.7, // Nombre de pas par mètre parcouru × 2π (fréquence du cycle)
    BOB_AMPLITUDE: .035, // Amplitude verticale (mètres)
};
export const PARTICLES  = {
    TEXTURE_SIZE: 64, // Taille de la texture générée (pixels)
    EMITTER_Y   : 0.05, // Hauteur des émetteurs par rapport au sol du wagon
    // Étincelles : petites, vives, rapides, qui retombent vite
    SPARKS: {
        CAPACITY    : 200,
        EMIT_RATE   : 60,
        EMIT_BOX    : 0.03, // Demi-taille de la zone d'apparition
        COLOR1      : new Color4(1, 0.9, 0.4, 1),
        COLOR2      : new Color4(1, 0.5, 0.1, 1),
        COLOR_DEAD  : new Color4(0.5, 0.1, 0, 0),
        SIZE_MIN    : 0.04,
        SIZE_MAX    : 0.1,
        LIFE_MIN    : 0.2,
        LIFE_MAX    : 0.5,
        DIRECTION1  : new Vector3(-0.5, 1, -1),
        DIRECTION2  : new Vector3(0.5, 2, -3),
        POWER_MIN   : 1,
        POWER_MAX   : 3,
        GRAVITY     : new Vector3(0, -9.8, 0),
    },
    // Poussière : grosse, grise, lente, qui monte doucement en s'estompant
    DUST: {
        CAPACITY    : 300,
        EMIT_RATE   : 25,
        EMIT_BOX_X  : 0.05,
        EMIT_BOX_Z  : 0.1,
        COLOR1      : new Color4(0.6, 0.55, 0.45, 0.55),
        COLOR2      : new Color4(0.5, 0.45, 0.4, 0.3),
        COLOR_DEAD  : new Color4(0.5, 0.45, 0.4, 0),
        SIZE_MIN    : 0.15,
        SIZE_MAX    : 0.35,
        SIZE_START  : 0.5, // Facteur de taille à la naissance
        SIZE_END    : 1.5, // Facteur de taille à la mort
        LIFE_MIN    : 0.8,
        LIFE_MAX    : 1.6,
        DIRECTION1  : new Vector3(-0.3, 0.3, -0.5),
        DIRECTION2  : new Vector3(0.3, 0.6, -1),
        POWER_MIN   : 0.2,
        POWER_MAX   : 0.6,
        GRAVITY     : new Vector3(0, 0.1, 0),
    },
};
export const ATMOSPHERE = {
    // Ciel
    SKY_SIZE     : 1000, // Diamètre du ciel (en unités)
    SKY_COLORS   : [     // Dégradé du ciel nocturne : du zénith vers l'horizon
        "#080b1e", // Zénith : bleu nuit
        "#121735",
        "#23284f", // Bleu-violet
        "#3d3d6b",
        "#5d5380", // Horizon : dernière lueur violette derrière les crêtes
    ],
    STAR_COUNT   : 1500, // Ciel de montagne : beaucoup d'étoiles, aucune ville
    // Lune (les clés gardent le préfixe SUN_ pour rester compatibles avec game/day_night_cycle.ts)
    SUN_DISTANCE : 400,  // Distance du disque lunaire par rapport à l'origine
    // Direction des RAYONS : ils viennent du nord-ouest, en hauteur (≈ 17° au-dessus de l'horizon).
    // Au départ, la lune apparaît donc en haut à gauche de l'image, et non au centre.
    SUN_DIR      : new Vector3(0.36, -0.29, -0.89).normalize(),
    SUN_COLOR    : Color3.FromHexString("#a9bce8"), // Lumière lunaire bleutée
    SUN_INTENSITY: 0.75,
    SUN_DISK_SIZE: 36,   // Taille du panneau de la lune, halo compris (le disque lui-même ≈ 1/4)
    SUN_DISK_GLOW: 1.15, // Luminosité du disque : juste au-dessus du seuil de bloom → halo discret
    // Lumière ambiante hémisphérique : bleu froid du ciel / reflet sombre du sol.
    // Assez présente pour lire toute la géométrie, sans casser l'ambiance nocturne.
    AMBIENT_SKY      : Color3.FromHexString("#a6a8c4"),
    AMBIENT_GROUND   : Color3.FromHexString("#575a68"),
    AMBIENT_INTENSITY: 1.2,
    // Brouillard exponentiel (FOGMODE_EXP2) : visibilité = e^(−(densité × distance)²).
    // Avec 0.011 : 86 % de visibilité à 35 m, 50 % à 75 m → la gare reste lisible, le lointain s'estompe.
    FOG_COLOR    : Color3.FromHexString("#1f2340"),
    FOG_DENSITY  : 0.0072,
    // Post-traitement (rendu « caméra de nuit », adouci)
    EXPOSURE       : 1.55,
    CONTRAST       : 1.1,  // Un contraste trop fort écrase les ombres en noir pur
    BLOOM_THRESHOLD: 0.8,  // Seules les vraies sources lumineuses (néons, balise) débordent
    BLOOM_WEIGHT   : 0.28,
    BLOOM_KERNEL   : 48,
    BLOOM_SCALE    : 0.5,
    VIGNETTE_WEIGHT: 0.6,  // Assombrissement léger des bords de l'image
    GRAIN_INTENSITY: 5,    // Grain de pellicule (bruit animé), discret
    ABERRATION     : 3,    // Aberration chromatique sur les bords (en pixels)
};

/* LUMIÈRES DE LA GARE */
export const LIGHTS = {
    // Nombre maximal de lumières par matériau (4 par défaut dans Babylon).
    // 8 est la limite SÛRE : un shader utilise 3 blocs d'uniformes pour Babylon + 1 par lumière,
    // et de nombreux GPU (Intel HD…) plafonnent à 12 blocs. Avec 12 lumières, les surfaces
    // éclairées ne compilaient pas et disparaissaient. Les zones (zones.ts) gardent chaque
    // surface sous cette limite.
    MAX_PER_MATERIAL: 8,
    // (1) Néons de quai : PointLight blanches froides suspendues aux mâts d'éclairage
    NEON: {
        COLOR        : Color3.FromHexString("#DCE8F8"), // Blanc froid, presque bleuté
        INTENSITY    : 1.75,
        RANGE        : 20,
        Y            : 5.4,  // Hauteur des tubes au-dessus du rail
        X            : 5.5,  // Au-dessus du milieu du quai
        Z_LIST       : [-28, -10, 8, 24], // Positions le long du quai
        FAULTY_INDEX : 2,    // Ce néon-là grésille aléatoirement
        TIRED_INDEX  : 1,    // Celui-ci est à bout de souffle : faible, il vacille par moments
        TIRED_LEVEL  : 0.45, // Part de puissance qui lui reste
        HALL_INDEX   : 3,    // Ce néon-là, à l'entrée de la cour, éclaire aussi la zone « hall »
        TUBE_LENGTH  : 1.6,
        EMISSIVE_BOOST: 1.25, // Un peu au-dessus du seuil de bloom : halo fin, sans « baver »
    },
    // Lampadaire de la cour du chalet (faible, froid)
    HALL: {
        POSITION : new Vector3(10.4, 7.6, 40), // STATION.CHALET.LAMP
        COLOR    : Color3.FromHexString("#b9c8de"),
        INTENSITY: 1.45,
        RANGE    : 55,
    },
    // (2) Phares avant du train : SpotLight avec ombres portées
    HEADLIGHTS: {
        OFFSET    : new Vector3(0, 1.52, 8.76), // Au bout du nez de la cabine (repère local, avant = +Z)
        DIRECTION : new Vector3(0, -0.12, 1),
        COLOR     : Color3.FromHexString("#e2e8f0"),
        ANGLE     : Math.PI / 3.2, // Ouverture du cône
        EXPONENT  : 6,             // Concentration du faisceau au centre
        INTENSITY : 3,
        RANGE     : 45,
        SHADOW_MAP: 1024,          // Résolution de la carte d'ombres
    },
    // (3) Balise rouge d'urgence, pulsée, sur le portique
    BEACON: {
        POSITION : new Vector3(0, 8.9, 79.9),
        COLOR    : Color3.FromHexString("#DC2626"),
        INTENSITY: 2.2,
        RANGE    : 14,
        PULSE_HZ : 0.8, // Battements par seconde
    },
    // (4) Spot d'atelier dans le dépôt technique, au-dessus de l'établi
    WORKSHOP: {
        POSITION : new Vector3(46, 8.5, 112),
        DIRECTION: new Vector3(0.1, -1, 0.05),
        COLOR    : Color3.FromHexString("#fde7c0"),
        ANGLE    : Math.PI / 3,
        EXPONENT : 3,
        INTENSITY: 2.1,
        RANGE    : 20,
    },
    // Plafonnier du wagon : il éclaire l'habitacle et le personnage, partout sur le parcours
    WAGON: {
        POSITION : new Vector3(0, 3.4, 0),
        COLOR    : Color3.FromHexString("#dbe4f0"),
        INTENSITY: 1.4,
        RANGE    : 13,
    },
    // (5) Lumière ambrée de la salle des consignes (arrivée)
    ARRIVAL: {
        POSITION : new Vector3(103, 0.6, 35),
        COLOR    : Color3.FromHexString("#D97706"),
        INTENSITY: 1.3,
        RANGE    : 18,
    },
};
export const CONTROLS   = {
    // Clavier
    MOVE_SPEED       : 3.2,  // Vitesse de marche (m/s)
    RUN_MULTIPLIER   : 2.1,  // Multiplicateur quand Maj est enfoncée (course)
    ACCELERATION     : 10,   // Réactivité : plus c'est grand, plus le personnage atteint vite sa vitesse cible
    GRAVITY          : 9.81, // Gravité appliquée au joueur (m/s²)
    JUMP_SPEED       : 3.6,  // Impulsion du saut (m/s) : hauteur = v² / (2 g) ≈ 0.66 m
    CLIMB_TIME       : 0.7,  // Durée pour se hisser de la voie sur le quai (s)
    // Souris
    MOUSE_SENSITIVITY: 0.0022, // Radians par pixel
    PITCH_MIN        : -Math.PI * 0.47, // Regard vers le haut max (≈ -85°)
    PITCH_MAX        : Math.PI * 0.47,  // Regard vers le bas max (≈ +85°)
};

/* HALTE AU DÉPÔT TECHNIQUE */
export const HALT       = {
    TRACK_X    : 48,  // Abscisse X du centre de la voiture à l'arrêt
    AUTO_DEPART: 25,  // Si le joueur reste à bord sans descendre, le train repart (s)
    REDEPART   : 3,   // Délai de départ après être remonté (s)
    PLATFORM   : { X_MIN: 38, X_MAX: 58, EDGE_Z: 115.7 }, // Quai au sud de la voie
};

/* MAINS EN PREMIÈRE PERSONNE */
export const HANDS      = {
    CARD_WIDTH : 0.42,  // Dimensions du document tenu (m)
    CARD_HEIGHT: 0.26,
    DISTANCE   : 0.52,  // Distance aux yeux en position d'observation
    DURATION   : 0.7,   // Durée de l'approche (s)
};


/* JUMP SCARES (une seule fois chacun, jamais bloquants) */
export const JUMPSCARE  = {
    NEON_Z         : 19,   // Le néon claque quand le voyageur, marchant vers la rame, dépasse ce z
    MIN_GAP        : 6,    // Délai minimal entre deux frayeurs (s)
    BLACKOUT       : 0.9,  // Fin de la coupure de courant (s)
    RECOVER        : 1.5,  // Fin des à-coups de rallumage (s)
    FLASH_EXPOSURE : 2,    // Surexposition de l'éclair
    TUNNEL_DEPTH   : 26,   // Distance parcourue dans le tunnel avant l'apparition (m)
    FIGURE_DURATION: 0.7,  // Durée d'apparition de la silhouette (s)
    SHIELD_AFTER   : 5,    // Après une frayeur, l'écran de pause reste interdit (s)
    SHAKE_DURATION : 0.6,
    SHAKE_AMPLITUDE: 0.05, // Micro-tremblement de caméra (m)
};

