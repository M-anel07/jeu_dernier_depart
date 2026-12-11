// vite.config.ts
import { defineConfig } from "vite";

/*
    Configuration de Vite pour « Dernier départ ».

    Objectif : produire un dossier build/ AUTONOME, que l'on peut ouvrir ou déposer
    n'importe où (sous-dossier d'un serveur, clé USB servie en local, etc.).

    - base: './'   → tous les chemins générés dans build/index.html (scripts, CSS)
                     deviennent relatifs (./assets/...) au lieu d'absolus (/assets/...).
    - outDir       → le résultat de `npm run build` est écrit dans build/ (et non dist/).
    - publicDir    → le contenu de public/ (modèles .glb, textures, HavokPhysics.wasm)
                     est copié tel quel à la racine de build/. Dans le code, ces
                     fichiers sont donc chargés avec des chemins relatifs : ./cloche.glb
*/
export default defineConfig({
    base: "./",
    publicDir: "public",
    build: {
        outDir: "build",
        emptyOutDir: true,      // On vide build/ avant chaque compilation
        target: "es2022",       // Nécessaire pour le « top-level await » de props.ts
        chunkSizeWarningLimit: 8000, // Babylon.js + l'inspecteur sont volumineux : on évite un avertissement inutile
    },
});
