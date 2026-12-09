import { MeshBuilder, StandardMaterial, Texture, Vector4 } from "@babylonjs/core";
import { scene } from "./base.ts";
import { TEXTURE_SAMPLE, WAGON } from "./config.ts";

// Configurations
const { TEXTURE_URL, SIZE, OFFSET, ROTATION_Y } = TEXTURE_SAMPLE;

/* TEXTURE */
// L'image est chargée telle quelle : (0,0) = coin bas-gauche, (1,1) = coin haut-droit
const uvTexture = new Texture(TEXTURE_URL, scene);

/* MATÉRIAU */
// Le matériau applique la texture comme couleur de base (diffuse) de la surface
const uvMaterial = new StandardMaterial("M_TextureSample", scene);
uvMaterial.diffuseTexture = uvTexture;

/* PATRON */
const cell = (col:number, row:number) => new Vector4(col / 4, row / 3, (col + 1) / 4, (row + 1) / 3);
const faceUV = [
    cell(3, 1), // arrière
    cell(1, 1), // avant
    cell(2, 1), // droite
    cell(0, 1), // gauche
    cell(1, 2), // haut
    cell(1, 0), // bas
];

/* CUBE */
export const textureCube = MeshBuilder.CreateBox("textureSample.cube", { size: SIZE, faceUV }, scene);
textureCube.material     = uvMaterial;

/* PLACEMENT */
textureCube.position   = WAGON.INITIAL_POS.add(OFFSET);
textureCube.rotation.y = ROTATION_Y;
