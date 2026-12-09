import {Color3, Color4, Vector3} from "@babylonjs/core";

export const DEBUG      = true;
export const TRACK_PATH = [
    new Vector3(0, 0, 0),
    new Vector3(0, 0, 4),
    new Vector3(0, 2, 6),
    new Vector3(0, 2, 7),
    new Vector3(1, 2, 8),
    new Vector3(9, 2, 8),
    new Vector3(10, 2, 9),
    new Vector3(10, 2, 13),
    new Vector3(9, 2, 14),
    new Vector3(8, 2, 14),
    new Vector3(-4, -10, 14),
    new Vector3(-5, -10, 15),
    new Vector3(-5, -10, 30),
];
export const WAGON      = {
    WIDTH      : 1,    // Largeur du wagon
    HEIGHT     : 1.2,  // Hauteur du wagon
    DEPTH      : 1.6,  // Profondeur du wagon
    THICKNESS  : 0.05, // Épaisseur des bords
    INITIAL_POS: new Vector3(0, 0, 0),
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
    INITIAL_POS    : new Vector3(8, 2, 11),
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
    // Morphologie
    DIAMETER    : .8,  // Largeur du personnage
    HEIGHT      : 2.1, // Hauteur du personnge
    NOSE_POS    : .65, // Position du nez, en ratio
    // Position initiale
    INITIAL_POS : new Vector3(10, 0, -4),
    // Caméra
    CAM_DISTANCE: 4,   // Distance de la caméra derrière le personnage
    CAM_HEIGHT  : 2.3, // Hauteur de la caméra par rapport aux pieds du personnage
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
    SKY_COLORS   : [     // Dégradé du ciel : du zénith vers l'horizon
        "#1b2a5a", // Zénith : bleu nuit
        "#5b4a8a", // Violet
        "#d9627a", // Rose
        "#ff9a4d", // Orange
        "#ffd08a", // Horizon : jaune pâle
    ],
    // Soleil
    SUN_DISTANCE : 400,  // Distance du soleil par rapport à l'origine
    SUN_DIR      : new Vector3(-0.6, -0.15, -1).normalize(), // Direction des rayons
    SUN_COLOR    : Color3.FromHexString("#ff9a4d"),
    SUN_INTENSITY: 2.5,
    SUN_DISK_SIZE: 40,
    SUN_DISK_GLOW: new Color3(1, 0.85, 0.6).scale(3), // > 1 : le bloom le fera rayonner
    // Lumière ambiante
    AMBIENT_SKY      : Color3.FromHexString("#7a78c0"),
    AMBIENT_GROUND   : Color3.FromHexString("#8a4a3a"),
    AMBIENT_INTENSITY: 0.6,
    // Brouillard
    FOG_COLOR    : Color3.FromHexString("#e0906a"), // Proche de la couleur de l'horizon
    FOG_DENSITY  : 0.006,
    // Post-traitement
    EXPOSURE       : 1.2,
    CONTRAST       : 1.2,
    BLOOM_THRESHOLD: 0.8,
    BLOOM_WEIGHT   : 0.5,
    BLOOM_KERNEL   : 64,
    BLOOM_SCALE    : 0.5,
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
    TEXTURE_URL : "/uv-default.png",
    SIZE        : 1.2,                  // Taille du cube
    OFFSET      : new Vector3(-2.5, 1, 0), // Position par rapport à la position initiale du wagon (gauche = -X)
    ROTATION_Y  : Math.PI / 6,          // Légère rotation pour voir plusieurs faces
};
export const TEXTURE_PLUS = {
    TEXTURES_PATH   : "/textures/iron",         // Dossier des images : diffuse, specular, roughness, metallic, normal
    SIZE_RATIO      : 1.5,                      // Taille du cube, en multiple de la hauteur du personnage
    OFFSET          : new Vector3(2.5, 0, 6),   // Par rapport à la position initiale du wagon (droite = +X, avant = +Z)
    ROTATION_Y      : -Math.PI / 6              // Légère rotation pour voir plusieurs faces
};
export const CONTROLS   = {
    // Clavier
    MOVE_SPEED       : 5,
    // Souris
    MOUSE_SENSITIVITY: 0.002, // Radians par pixel
    PITCH_MIN        : -Math.PI/8,   // Hauteur max, en radians
    PITCH_MAX        : Math.PI/2,    // Hauteur min, en radians
};