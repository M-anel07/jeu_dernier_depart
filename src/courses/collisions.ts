import { Color4 } from "@babylonjs/core";
import { ground } from "./base";
import { meshes } from "./meshes";
import "./physic";

const groundBody = ground.physicsBody;
if (groundBody) {
    groundBody.setCollisionCallbackEnabled(true);
}

meshes.forEach(mesh => {
    const body = mesh.physicsBody;
    if (!body) return;
    body.setCollisionCallbackEnabled(true);
    body.getCollisionObservable().add(event => {
        if (event.collidedAgainst === groundBody) {
            console.log(`Collision: "${mesh.name}" touche le ground`);
            mesh.enableEdgesRendering();
            mesh.edgesWidth = 3;
            mesh.edgesColor = new Color4(1, 1, 1, 1);
        }
    });
});
