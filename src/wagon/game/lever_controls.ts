import { leverRoot, toggleLever } from "../lever.ts";
import { playerRoot } from "../player.ts";
import { hooksRenderLoop } from "../controls/refresh.ts";
import { Color3, type Mesh } from "@babylonjs/core";
import { hooksMouseClick } from "../controls/mouse.ts";
import { highlightLayer, scene } from "../base.ts";
import { LEVER } from "../config.ts";

if( leverRoot && playerRoot ) {
    // Variables
    const leverMeshes  = leverRoot.getChildMeshes() as Mesh[];
    let isLeverHovered = false;
    // Hooks
    hooksRenderLoop.set('lever.playerInZone', checkPlayerInLeverZone);
    hooksMouseClick.set('lever.click', clickLever);
    // Helpers
    function checkPlayerInLeverZone() {
        let hovered = false;
        if(isPlayerInLeverZone()) {
            const engine = scene.getEngine();
            const pick   = scene.pick(
                engine.getRenderWidth() / 2,
                engine.getRenderHeight() / 2,
                (mesh) => leverMeshes.includes(mesh as Mesh)
            );
            hovered = !!pick?.hit;
        }
        // Changement ou non de l'état de surbrillance
        if (hovered !== isLeverHovered) {
            isLeverHovered = hovered;
            leverMeshes.forEach((mesh) => hovered
                ? highlightLayer.addMesh(mesh, Color3.Yellow())
                : highlightLayer.removeMesh(mesh));
        }
    }
    function isPlayerInLeverZone(): boolean {
        const player = playerRoot.getAbsolutePosition();
        const lever  = leverRoot.getAbsolutePosition();
        const dx = player.x - lever.x;
        const dz = player.z - lever.z;
        return dx * dx + dz * dz <= LEVER.ZONE_RADIUS * LEVER.ZONE_RADIUS; // pas de racine carrée
    }
    function clickLever():void {
        if( !isLeverHovered ) return;
        toggleLever();
    }
}