import { ActionManager, ExecuteCodeAction, Vector3 } from "@babylonjs/core";
import { meshes } from "./meshes";
import { scene } from "./init";
import "./physic";

// Au clic sur un mesh : applique une légère impulsion vers le haut
meshes.forEach(mesh => {
  // Si la mesh n'a pas d'Action Manager, on lui en rajoute.
  if( !mesh.actionManager ) {
    mesh.actionManager = new ActionManager(scene);
  }
  // Action : clique
  mesh.actionManager.registerAction(new ExecuteCodeAction(ActionManager.OnPickTrigger, () => {
    // Récupération du corps physique de la mesh
    const body = mesh.physicsBody;
    if( !body ) return;
    // Calcul des coordonnées d'inpact de l'impulsion.
    const x = Math.random() * 4 - 2;
    const z = Math.random() * 4 - 2;
    const y = 5;
    // Application de l'impulsion
    body.applyImpulse(new Vector3(x, y, z), mesh.getAbsolutePosition());
  }));
});
