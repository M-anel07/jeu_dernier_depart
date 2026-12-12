// src/wagon/big_clock.ts
import { Color3, Mesh, MeshBuilder, StandardMaterial, TransformNode } from "@babylonjs/core";
import { scene } from "./base.ts";
import { STATION } from "./config.ts";
import { hooksRenderLoop } from "./controls/refresh.ts";
import { createSign } from "./signage.ts";

/*
    LA GRANDE HORLOGE du pignon nord, sous le panneau rouge « 8847 - VOIE FERMÉE » : on la voit
    depuis tout le quai. Elle bute sur 23:46 : la grande aiguille essaie d'avancer jusqu'à 23:47,
    retombe, recommence. Cadran dessiné dans une texture, aiguilles en volumes émissifs.
*/

const SIZE = 4.6;                           // Diamètre du cadran (m)
const X = 9, Y = 8.4, Z = STATION.HALL.Z_END - 0.4;

const face = createSign("clock.face", {
    width:SIZE, height:SIZE, emissive:true, glow:1.15, background:"transparent", resolution:200, lines:[],
    decorate:(ctx, w, h) => {
        const cx = w / 2, cy = h / 2, r = w * 0.48;
        // Cerclage en fonte, cadran crème
        ctx.fillStyle = "#1b1f27"; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#efe6c8"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#16120c";
        for (let i = 0; i < 60; i++) { // Minutes, puis heures plus épaisses
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(i / 60 * Math.PI * 2);
            ctx.fillRect(-r * (i % 5 ? 0.006 : 0.018), -r * 0.86, r * (i % 5 ? 0.012 : 0.036), r * (i % 5 ? 0.05 : 0.11));
            ctx.restore();
        }
        ctx.font = `700 ${r * 0.15}px Georgia, serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"].forEach((n, i) => {
            const a = i / 12 * Math.PI * 2;
            ctx.fillText(n, cx + Math.sin(a) * r * 0.62, cy - Math.cos(a) * r * 0.62);
        });
        ctx.font = `700 ${r * 0.09}px Georgia, serif`;
        ctx.fillText("VALMONT", cx, cy + r * 0.3);
    },
});
face.position.set(X, Y, Z);
face.isPickable = false;
face.material!.fogEnabled = false;

const ink = new StandardMaterial("clock.ink", scene);
ink.disableLighting = true;
ink.emissiveColor   = new Color3(0.05, 0.03, 0.02);
ink.fogEnabled      = false;

// Aiguille : un pivot au centre, une barre qui part vers 12 h
function hand(name:string, length:number, width:number, depth:number):TransformNode {
    const pivot = new TransformNode(name, scene);
    pivot.position.set(X, Y, Z - depth);
    const bar:Mesh = MeshBuilder.CreateBox(`${name}.bar`, { width, height:length, depth:0.03 }, scene);
    bar.parent     = pivot;
    bar.position.y = length * 0.4;
    bar.material   = ink;
    bar.isPickable = false;
    return pivot;
}
const hours   = hand("clock.hours",   SIZE * 0.3, 0.16, 0.06);
const minutes = hand("clock.minutes", SIZE * 0.44, 0.09, 0.1);
// Angle d'une aiguille : sens des aiguilles d'une montre vu depuis −Z = rotation Z négative
hours.rotation.z = -(11 + 46 / 60) / 12 * Math.PI * 2;

let time = 0;
hooksRenderLoop.set("clock", (dt:number) => {
    time += dt;
    // Toutes les 2,4 s : elle monte vers la 47e minute, bute, retombe sur la 46e
    const phase = (time % 2.4) / 2.4;
    const push  = phase < 0.55 ? phase / 0.55 : Math.max(0, 1 - (phase - 0.55) / 0.1);
    minutes.rotation.z = -(46 + push * 0.85) / 60 * Math.PI * 2;
});
