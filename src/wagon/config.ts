// src/wagon/config.ts
import {Color3, Color4, Vector3} from "@babylonjs/core";

/*
    Configuration centrale de « Dernier départ ».
    Toutes les dimensions sont en mètres (1 unité Babylon = 1 m).
    Repère : Y vers le haut, Z = direction de départ du train (vers la verrière au fond).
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

/* PLAN DE LA GARE */
// Les zones sont posées le long du tracé du train (voir TRACK_PATH ci-dessous) :
//   quai de départ (z < 30) → halle voyageurs (30 < z < 80) → triage → dépôt technique (x ≈ 48)
//   → tunnel de service qui descend (x > 72) → salle des consignes souterraine (arrivée).
export const STATION = {
    // Sol extérieur (ballast) : rectangle [X_MIN..X_MAX] × [Z_MIN..Z_MAX] à y = 0
    GROUND: { X_MIN: -60, X_MAX: 74, Z_MIN: -70, Z_MAX: 150 },
    // Quai de départ (voie 6) : dalle surélevée à droite de la voie (x > 0)
    PLATFORM: {
        HEIGHT   : 1.1,  // Hauteur du quai au-dessus du rail (quai « haut » de grande ligne)
        EDGE_X   : 2.2,  // Bord du quai, côté voie (le train passe en x = 0)
        BACK_X   : 10.5, // Mur du fond du quai
        Z_START  : -40,  // Extrémité sud du quai
        Z_END    : 30,   // Le quai entre ensuite dans la halle
        BACK_WALL_H: 4,  // Hauteur du mur du fond (pas de marquise : la vue reste dégagée vers la verrière)
        MAST_X   : 8.8,  // Alignement des mâts d'éclairage
    },
    // Halle voyageurs : grande voûte métallique qui couvre la voie et le hall
    HALL: {
        X_MIN    : -8,   // Mur ouest (de l'autre côté de la voie)
        X_MAX    : 26,   // Mur est (côté hall des pas perdus)
        Z_START  : 30,
        Z_END    : 80,   // Pignon nord = grande verrière (élément qui attire l'œil)
        WALL_H   : 8,    // Hauteur des murs avant la naissance de la voûte
        ARCH_STEP: 5,    // Espacement des arcs métalliques de la charpente
        TRACK_OPENING_W: 6, // Largeur du passage du train dans le pignon nord
        TRACK_OPENING_H: 6, // Hauteur de ce passage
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
        MASSIF_TOP: 7,    // Altitude du dessus du massif de terre
        MASSIF    : { X_MAX: 130, Z_MIN: 10, Z_MAX: 150 },
    },
    // Salle des consignes souterraine (fin du voyage, coffre chest.glb)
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
    new Vector3(0, 0, 40),    // Entrée dans la halle voyageurs
    new Vector3(0, 0, 76),    // Sortie de la halle (sous la verrière)
    new Vector3(1.5, 0, 90),  // Début de la courbe vers le dépôt
    new Vector3(8, 0, 102),
    new Vector3(20, 0, 112),
    new Vector3(34, 0, 117),  // Entrée du dépôt technique
    new Vector3(50, 0, 118),
    new Vector3(66, 0, 118),  // Sortie du dépôt
    new Vector3(74, -0.15, 118), // Portail du tunnel : la voie y est orientée plein est (+X)…
    new Vector3(82, -0.6, 118),  // …car ses deux voisins ont le même z (tangente Catmull-Rom = (P+1 − P−1) / 2)
    new Vector3(90, -1.7, 112),  // Le tunnel tourne vers le sud en descendant
    new Vector3(94, -3, 98),
    new Vector3(94, -4, 78),
    new Vector3(94, -4, 58),
    new Vector3(94, -4, 40),  // Butoir de la salle des consignes
];
export const WAGON      = {
    WIDTH      : 1,    // Largeur du wagon
    HEIGHT     : 1.2,  // Hauteur du wagon
    DEPTH      : 1.6,  // Profondeur du wagon
    THICKNESS  : 0.05, // Épaisseur des bords
    INITIAL_POS: new Vector3(0, 0, -34), // Début du tracé (vecteur distinct de TRACK_PATH[0] : il sera modifié pendant le trajet)
    SPEED      : 4,
};
export const DOOR       = {
    DOOR_WIDTH     : 2.5,
    DOOR_HEIGHT    : 4.5,
    DOOR_DEPTH     : 4,
    PILLAR_WIDTH   : 1,
    PILLAR_EXCEDENT: .2,
    INITIAL_POS    : new Vector3(-5, -10, 20)
};
export const LEVER      = {
    INITIAL_POS    : new Vector3(8, 1.7, 11), // Posé sur le quai (hauteur du quai 1.1 + rayon du socle 0.6) — sera déplacé dans le wagon à l'étape 4
    // Base circulaire
    BASE_RADIUS    : .6,
    BASE_WIDTH     : .4,
    // Manche
    HANDLE_RADIUS  : .2,
    HANDLE_LENGTH  : 1.6,
    // Poignet
    GRIP_RADIUS    : .25,
    GRIP_LENGTH    : .6,
    // LED
    LED_RADIUS     : .1,
    LED_LIGHT_ON   : new Color3(0, 1, .2),
    LED_LIGHT_OFF  : new Color3(1, .2, 0),
    // Zone de collision
    ZONE_RADIUS    : 4,
    ZONE_SEGMENTS  : 16,
};
export const RAILS      = {
    GAUGE          : .4, // Espace entre les rails en métal
    SLEEPER_SPACING: .5, // Espace entre les traverses
};
export const CHEST      = {
    // Emplacement
    INITIAL_POS         : new Vector3(-5, -10, 36),
    INITIAL_ROTATION    : new Vector3(0, -Math.PI, 0),
    INITIAL_SCALE       : new Vector3(1.5, 1.5, 1.5),
    // Animation
    OPEN_ANIMATION_START: 0,
    OPEN_ANIMATION_STOP : 100,
};
export const PLAYER     = {
    // Morphologie (voyageur de taille moyenne)
    DIAMETER    : .7,  // Largeur du personnage (diamètre de la capsule de collision)
    HEIGHT      : 1.8, // Hauteur du personnage
    EYE_HEIGHT  : 1.65, // Hauteur des yeux = hauteur de la caméra FPS au-dessus des pieds
    // Position initiale : au bout sud du quai, à 2 m du bord, face à la halle et à la verrière (+Z).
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
        EMIT_RATE   : 40,
        EMIT_BOX    : 0.03, // Demi-taille de la zone d'apparition
        COLOR1      : new Color4(1, 0.9, 0.4, 1),
        COLOR2      : new Color4(1, 0.5, 0.1, 1),
        COLOR_DEAD  : new Color4(0.5, 0.1, 0, 0),
        SIZE_MIN    : 0.02,
        SIZE_MAX    : 0.05,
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
        COLOR1      : new Color4(0.6, 0.55, 0.45, 0.4),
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
        "#03060f", // Zénith : presque noir
        "#08101f",
        "#0e1729", // Bleu nuit profond
        "#152036",
        "#1d2a42", // Horizon : halo de la ville, assez clair pour détacher les silhouettes (voûte, mâts)
    ],
    STAR_COUNT   : 450,  // Étoiles rares et pâles (pollution lumineuse urbaine)
    // Lune (les clés gardent le préfixe SUN_ pour rester compatibles avec game/day_night_cycle.ts)
    SUN_DISTANCE : 400,  // Distance du disque lunaire par rapport à l'origine
    // Direction des RAYONS : ils viennent du nord-ouest, en hauteur (≈ 17° au-dessus de l'horizon).
    // Au départ, la lune apparaît donc en haut à gauche de l'image, et non au centre.
    SUN_DIR      : new Vector3(0.36, -0.29, -0.89).normalize(),
    SUN_COLOR    : Color3.FromHexString("#a9bce8"), // Lumière lunaire bleutée
    SUN_INTENSITY: 0.55,
    SUN_DISK_SIZE: 36,   // Taille du panneau de la lune, halo compris (le disque lui-même ≈ 1/4)
    SUN_DISK_GLOW: 1.15, // Luminosité du disque : juste au-dessus du seuil de bloom → halo discret
    // Lumière ambiante hémisphérique : bleu froid du ciel / reflet sombre du sol.
    // Assez présente pour lire toute la géométrie, sans casser l'ambiance nocturne.
    AMBIENT_SKY      : Color3.FromHexString("#6b7a99"),
    AMBIENT_GROUND   : Color3.FromHexString("#1e2535"),
    AMBIENT_INTENSITY: 0.55,
    // Brouillard exponentiel (FOGMODE_EXP2) : visibilité = e^(−(densité × distance)²).
    // Avec 0.011 : 86 % de visibilité à 35 m, 50 % à 75 m → la halle reste lisible, le lointain s'estompe.
    FOG_COLOR    : Color3.FromHexString("#111a2b"),
    FOG_DENSITY  : 0.011,
    // Post-traitement (rendu « caméra de nuit », adouci)
    EXPOSURE       : 1.2,
    CONTRAST       : 1.1,  // Un contraste trop fort écrase les ombres en noir pur
    BLOOM_THRESHOLD: 0.8,  // Seules les vraies sources lumineuses (néons, balise) débordent
    BLOOM_WEIGHT   : 0.28,
    BLOOM_KERNEL   : 48,
    BLOOM_SCALE    : 0.5,
    VIGNETTE_WEIGHT: 1.0,  // Assombrissement léger des bords de l'image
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
        COLOR        : Color3.FromHexString("#F1F5F9"),
        INTENSITY    : 1.5,
        RANGE        : 20,
        Y            : 5.4,  // Hauteur des tubes au-dessus du rail
        X            : 5.5,  // Au-dessus du milieu du quai
        Z_LIST       : [-28, -10, 8, 24], // Positions le long du quai
        FAULTY_INDEX : 2,    // Ce néon-là grésille aléatoirement
        HALL_INDEX   : 3,    // Ce néon-là, à l'entrée de la halle, éclaire aussi la zone « hall »
        TUBE_LENGTH  : 1.6,
        EMISSIVE_BOOST: 1.25, // Un peu au-dessus du seuil de bloom : halo fin, sans « baver »
    },
    // Éclairage général de la halle (très haut, faible, froid)
    HALL: {
        POSITION : new Vector3(9, 14, 55),
        COLOR    : Color3.FromHexString("#cbd5e1"),
        INTENSITY: 1.6,
        RANGE    : 55,
    },
    // (2) Phares avant du train : SpotLight avec ombres portées
    HEADLIGHTS: {
        OFFSET    : new Vector3(0, 0.6, 0.9), // Par rapport au centre du wagon (avant = +Z)
        DIRECTION : new Vector3(0, -0.12, 1),
        COLOR     : Color3.FromHexString("#e2e8f0"),
        ANGLE     : Math.PI / 3.2, // Ouverture du cône
        EXPONENT  : 6,             // Concentration du faisceau au centre
        INTENSITY : 3,
        RANGE     : 45,
        SHADOW_MAP: 1024,          // Résolution de la carte d'ombres
    },
    // (3) Balise rouge d'urgence, pulsée, au-dessus du passage nord de la halle
    BEACON: {
        POSITION : new Vector3(0, 7.2, 79.4),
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
        INTENSITY: 2.4,
        RANGE    : 20,
    },
    // (5) Lumière ambrée de la salle des consignes (arrivée)
    ARRIVAL: {
        POSITION : new Vector3(103, 0.6, 35),
        COLOR    : Color3.FromHexString("#D97706"),
        INTENSITY: 1.3,
        RANGE    : 18,
    },
};
export const DAY_NIGHT  = {
    CYCLE_DURATION       : 30,    // Durée d'un cycle complet jour/nuit (secondes)
    START_PHASE          : 0.55,  // Début du cycle : 0 = coucher du soleil, 0.25 = minuit, 0.5 = lever, 0.75 = midi (0.55 = matin)
    NIGHT_SKY_LEVEL      : 0.08,  // Luminosité du ciel la nuit (1 = plein jour)
    NIGHT_SUN_INTENSITY  : 0,     // Intensité du soleil la nuit
    NIGHT_AMBIENT        : 0.15,  // Intensité de la lumière ambiante la nuit
    NIGHT_FOG_COLOR      : Color3.FromHexString("#0a1022"), // Couleur du brouillard la nuit
    MOON_COLOR           : Color3.FromHexString("#8fa8ff"), // Lumière de la lune : bleutée
    MOON_INTENSITY       : 0.8,   // Intensité de la lune en pleine nuit
    MOON_DISK_SIZE       : 30,    // Taille du disque de la lune dans le ciel
    MOON_DISK_GLOW       : new Color3(0.8, 0.85, 1).scale(2), // > 1 : le bloom le fera rayonner
};
export const TORCH      = {
    HANDLE_RADIUS   : .03,
    HANDLE_LENGTH   : .6,
    BURNER_RADIUS   : .06,
    BURNER_LENGTH   : .14,
    LIGHT_COLOR     : new Color3(1, .55, .2),
    LIGHT_INTENSITY : 1.5,
    LIGHT_RANGE     : 12,
    FLICKER_SPEED   : 18,
    FLICKER_AMOUNT  : .25,
    HAND_POS        : new Vector3(.55, 1.1, .3),
    HAND_TILT       : Math.PI / 4,
    FLAME: {
        TEXTURE_SIZE: 64,
        CAPACITY    : 150,
        EMIT_RATE   : 60,
        COLOR1      : new Color4(1, .8, .2, 1),
        COLOR2      : new Color4(1, .35, .05, 1),
        COLOR_DEAD  : new Color4(.3, .05, 0, 0),
        SIZE_MIN    : .08,
        SIZE_MAX    : .18,
        LIFE_MIN    : .3,
        LIFE_MAX    : .7,
        DIRECTION1  : new Vector3(-.1, 1, -.1),
        DIRECTION2  : new Vector3(.1, 1.5, .1),
        POWER_MIN   : .3,
        POWER_MAX   : .8,
    },
};
export const TEXTURE_SAMPLE = {
    TEXTURE_URL : "./uv-default.png",   // Chemin relatif : fonctionne aussi depuis build/
    SIZE        : 1.2,                  // Taille du cube
    OFFSET      : new Vector3(-2.5, 1, 0), // Position par rapport à la position initiale du wagon (gauche = -X)
    ROTATION_Y  : Math.PI / 6,          // Légère rotation pour voir plusieurs faces
};
export const TEXTURE_PLUS = {
    TEXTURES_PATH   : "./textures/iron",        // Dossier des images (chemin relatif pour build/) : diffuse, specular, roughness, metallic, normal
    SIZE_RATIO      : 1.5,                      // Taille du cube, en multiple de la hauteur du personnage
    OFFSET          : new Vector3(2.5, 0, 6),   // Par rapport à la position initiale du wagon (droite = +X, avant = +Z)
    ROTATION_Y      : -Math.PI / 6              // Légère rotation pour voir plusieurs faces
};
export const CONTROLS   = {
    // Clavier
    MOVE_SPEED       : 3.2,  // Vitesse de marche (m/s)
    RUN_MULTIPLIER   : 1.7,  // Multiplicateur quand Maj est enfoncée
    ACCELERATION     : 10,   // Réactivité : plus c'est grand, plus le personnage atteint vite sa vitesse cible
    GRAVITY          : 9.81, // Gravité appliquée au joueur (m/s²)
    // Souris
    MOUSE_SENSITIVITY: 0.0022, // Radians par pixel
    PITCH_MIN        : -Math.PI * 0.47, // Regard vers le haut max (≈ -85°)
    PITCH_MAX        : Math.PI * 0.47,  // Regard vers le bas max (≈ +85°)
};