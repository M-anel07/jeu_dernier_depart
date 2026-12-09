import {
    Color3, DynamicTexture, Mesh, MeshBuilder, ParticleSystem, PointLight, StandardMaterial, TransformNode, Vector3
} from "@babylonjs/core";
import { scene } from "./base.ts";
import { TORCH } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { playerRoot } from "./player.ts";


//configurations des paramètres de la torche
const {
    HANDLE_RADIUS, HANDLE_LENGTH, BURNER_RADIUS, BURNER_LENGTH,
    LIGHT_COLOR, LIGHT_INTENSITY, LIGHT_RANGE, FLICKER_SPEED, FLICKER_AMOUNT,
    HAND_POS, HAND_TILT, FLAME
} = TORCH;


export const torchRoot = new TransformNode("torch.root", scene); //On crée la torche dans la scène et on l'appelle torch.root

// on ajoute un matériau pour le manche et un autre pour le brûleur et une couleur chacun
const handleMaterial = new StandardMaterial("torch.handleMaterial", scene);
handleMaterial.diffuseColor = new Color3(.86, .1, .78);
const burnerMaterial = new StandardMaterial("torch.burnerMaterial", scene);
burnerMaterial.diffuseColor = new Color3(.86, .87, .1);

// Création du manche de la torche manche en cylindre avec un diamètre et une hauteur et on la place dans la scène
const handle = MeshBuilder.CreateCylinder("torch.handle", {
    diameter: HANDLE_RADIUS * 7,
    height  : HANDLE_LENGTH
}, scene);
handle.material   = handleMaterial;
handle.position.y = HANDLE_LENGTH / 2;
handle.parent     = torchRoot;

// Création du brûleur en cylindre avec un diamètre bas et haut et une hauteur et on la place dans la scène
const burner = MeshBuilder.CreateCylinder("torch.burner", {
    diameterBottom: HANDLE_RADIUS * 2,
    diameterTop   : BURNER_RADIUS * 2,
    height        : BURNER_LENGTH
}, scene);
burner.material   = burnerMaterial;
burner.position.y = HANDLE_LENGTH + BURNER_LENGTH / 2;
burner.parent     = torchRoot;

// On crée un point lumineux pour simuler la lumière de la torche et on la place dans la scène (on place sur y au dessus du brûleur avec Handle_Length + Burner_Length)
export const torchTip = new TransformNode("torch.tip", scene);
torchTip.parent     = torchRoot;
torchTip.position.y = HANDLE_LENGTH + BURNER_LENGTH;

export const torchLight = new PointLight("torch.light", Vector3.Zero(), scene);
torchLight.parent    = torchTip;
torchLight.position  = new Vector3(0, .1, 0);
torchLight.diffuse   = LIGHT_COLOR;
torchLight.specular  = LIGHT_COLOR;
torchLight.intensity = LIGHT_INTENSITY;
torchLight.range     = LIGHT_RANGE;

hooksRenderLoop.set("torch.flicker", () => {
    const t       = performance.now() / 1000 * FLICKER_SPEED;
    const flicker = Math.sin(t) * .5 + Math.sin(t * 2.7 + 1.3) * .3 + Math.sin(t * 5.1 + 2.1) * .2;
    torchLight.intensity = LIGHT_INTENSITY * (1 + flicker * FLICKER_AMOUNT);
});

//On crée une texture dynamique pour les flammes on donne une taille de texture et on ajoute un dégradé sur les flammes (particules qui font les flammes)
const flameTexture = new DynamicTexture("torch.flameTexture", FLAME.TEXTURE_SIZE, scene);
const flameCtx     = flameTexture.getContext();
const flameHalf    = FLAME.TEXTURE_SIZE / 2;
const flameGradient = flameCtx.createRadialGradient(flameHalf, flameHalf, 0, flameHalf, flameHalf, flameHalf);

//c'est les couleurs des flammes le dégradé des particules 
flameGradient.addColorStop(0, "rgb(221, 20, 221)");
flameGradient.addColorStop(1, "rgb(4, 20, 193)");
flameCtx.fillStyle = flameGradient;
flameCtx.fillRect(0, 0, FLAME.TEXTURE_SIZE, FLAME.TEXTURE_SIZE);
flameTexture.update();

// On crée un lanceur de particules pour les flammes et le vector fait la position des particules 
const flameEmitter    = new Mesh("torch.flameEmitter", scene);
flameEmitter.parent   = torchTip;
flameEmitter.position = new Vector3(0, .02, 0); 

// On met les paramètres du système de particules pour les flammes (couleur, durée de vie...)
const flame = new ParticleSystem("torch.flame", FLAME.CAPACITY, scene);
flame.particleTexture = flameTexture;
flame.emitter         = flameEmitter;
flame.minEmitBox      = new Vector3(-.03, 0, -.03);
flame.maxEmitBox      = new Vector3(.03, 0, .03);
flame.color1          = FLAME.COLOR1;
flame.color2          = FLAME.COLOR2;
flame.colorDead       = FLAME.COLOR_DEAD;
flame.minSize         = FLAME.SIZE_MIN;
flame.maxSize         = FLAME.SIZE_MAX;
flame.minLifeTime     = FLAME.LIFE_MIN;
flame.maxLifeTime     = FLAME.LIFE_MAX;
flame.emitRate        = FLAME.EMIT_RATE;
flame.direction1      = FLAME.DIRECTION1;
flame.direction2      = FLAME.DIRECTION2;
flame.minEmitPower    = FLAME.POWER_MIN;
flame.maxEmitPower    = FLAME.POWER_MAX;
flame.gravity         = Vector3.Zero();
flame.blendMode       = ParticleSystem.BLENDMODE_ADD;
flame.start();

// On place la torche au niveau de la main du joueur 
torchRoot.parent     = playerRoot;
torchRoot.position   = HAND_POS;
torchRoot.rotation.x = HAND_TILT;
