import { Vector3, HavokPlugin, PhysicsAggregate, PhysicsShapeType } from "@babylonjs/core";
import HavokPhysics from "@babylonjs/havok";
import { scene } from "./init";
import { ground } from "./base";
import { meshes } from "./meshes";

const havok = await HavokPhysics({
    locateFile: () => "/HavokPhysics.wasm",
});
scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(true, havok));

// Sol statique, il ne bouge et retient les objets
new PhysicsAggregate(ground, PhysicsShapeType.BOX, { mass: 0, restitution: 0.2, friction: 0.6 }, scene);

// Meshes dynamiques : les objets tombent et s'arrêtent sur le ground
meshes.forEach(mesh => {
    new PhysicsAggregate(mesh, PhysicsShapeType.BOX, { mass: 1, restitution: 0.1, friction: 0.6 }, scene);
});