import { ActionManager, ExecuteCodeAction, Color3, StandardMaterial } from "@babylonjs/core";
import { meshes } from "./meshes";
import { scene } from "./init";

// Création du matériau de survol
const M_Hover = new StandardMaterial(`M_Hover`, scene);
M_Hover.diffuseColor = new Color3(1, 1, 1);

// Au survol d'un mesh : devient blanc ; à la sortie du curseur : reprend son matériau initial.
meshes.forEach(mesh => {
  // Stockage du matériau par défaut
  const originalMaterial = mesh.material;
  // Si la mesh n'a pas d'Action Manager, on lui en rajoute.
  if( !mesh.actionManager ) {
    mesh.actionManager = new ActionManager(scene);
  }
  // Action : quand la souris survole le mesh
  mesh.actionManager.registerAction(new ExecuteCodeAction(ActionManager.OnPointerOverTrigger, () => {
    mesh.material = M_Hover;
  }));
  // Action : quand la souris quitte le mesh
  mesh.actionManager.registerAction(new ExecuteCodeAction(ActionManager.OnPointerOutTrigger, () => {
    mesh.material = originalMaterial;
  }));
});