import { MeshBuilder, PBRMaterial, Texture } from "@babylonjs/core";
import { scene } from "./base.ts";
import { PLAYER, TEXTURE_PLUS, WAGON } from "./config.ts";

// Configurations
const { TEXTURES_PATH, SIZE_RATIO, OFFSET, ROTATION_Y } = TEXTURE_PLUS;
const SIZE = PLAYER.HEIGHT * SIZE_RATIO; // Taille du cube : 1.5 fois la hauteur du personnage

// NEAREST garde les gros "pixels" nets, comme dans Minecraft
function loadTexture(name:string) {
    return new Texture(`${TEXTURES_PATH}/${name}.png`, scene);
}

/* MATÉRIAU AVANCÉ */
// Aucune couche : une surface mate et non métallique
const material                      = new PBRMaterial("M_TexturePlus", scene);
material.metallic                   = 0; // Important pour afficher la texture
// Couche 1 : diffuse (ou albedo) : la couleur
material.albedoTexture              = loadTexture("diffuse");
// Couche 2 : specular : l'intensité des reflets
material.metallicReflectanceTexture = loadTexture("specular");
// Couche 3 : roughness : réduit la réflexion par rugosité de la texture
material.microSurfaceTexture        = loadTexture("roughness");
material.roughness                  = 1;
// Couche 4 : metallic : donne un effet de reflet métallique
material.metallicTexture            = loadTexture("metallic");
material.metallic                   = 0.7;
// Couche 5 : NORMAL : le relief
material.bumpTexture                = loadTexture("normal");

/* CUBE */
// Sans faceUV : chacune des 6 faces affiche la texture entière
export const texturePlusCube = MeshBuilder.CreateBox("texturePlus.cube", { size: SIZE }, scene);
texturePlusCube.material = material;

/* PLACEMENT */
// À droite du wagon (X positif) et plus en avant (Z positif), posé au sol
texturePlusCube.position   = WAGON.INITIAL_POS.add(OFFSET);
texturePlusCube.position.y = WAGON.INITIAL_POS.y + SIZE / 2;
texturePlusCube.rotation.y = ROTATION_Y;
