import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { light, scene } from "./init";
import { ground } from "./base";
import { meshes } from "./meshes.ts";
import { DirectionalLight, Vector3 } from "@babylonjs/core";

// Ajout du soleil (la position sert de point de vue pour la shadow map)
const sun = new DirectionalLight("sun", new Vector3(-1, -2, -1), scene);
sun.position = new Vector3(10, 15, 10);
sun.shadowFrustumSize = 20;
// Retrait de la lumière hémisphérique (elle ne projette pas d'ombres)
light.dispose();

// Génération du système d'ombre
const shadowGenerator = new ShadowGenerator(1024, sun);
shadowGenerator.usePercentageCloserFiltering = true;
// Ajout des objets qui projettent une ombre
meshes.forEach((mesh) => {
    shadowGenerator.addShadowCaster(mesh);
});
//shadowGenerator.useBlurExponentialShadowMap = true;
//shadowGenerator.useKernelBlur = true;
//shadowGenerator.blurKernel = 64;
// Réception des ombres par les deux sols (init + base)
ground.receiveShadows = true;
