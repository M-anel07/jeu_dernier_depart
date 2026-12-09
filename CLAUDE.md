// CLAUDE.md
# Dernier départ — Instructions & Cahier des charges (Babylon.js + TypeScript)

Ce projet est un jeu d'exploration narratif 3D en **TypeScript (`.ts`)** sous **Babylon.js** (avec Node/Vite), basé sur l'architecture existante du dépôt (`src/wagon/`).
**Objectif :** Viser l'excellence technique, esthétique et narrative (1re place du classement) tout en respectant **100 % des contraintes du barème**.

---

## 1. Règles strictes de développement (OBLIGATOIRE)

1. **Langage & Structure :** Tout le code source est en **TypeScript strict (`.ts`)** dans `src/wagon/` (on ne touche pas à `src/courses/` qui sert de référence).
2. **En-tête de fichier obligatoire :** La **toute première ligne** de chaque fichier `.ts` créé ou modifié DOIT contenir son chemin relatif en commentaire (ex: `// src/wagon/rails.ts`).
3. **Code abondamment commenté en français :** Chaque classe, méthode, calcul mathématique (`Curve3`, `Path3D`, `ExtrudeShape`, parenting, raycasting, animations) doit être expliqué par des commentaires clairs en français (critère éliminatoire du barème si non commenté).
4. **Build autonome (`build/`) :**
   - Configurer Vite (`vite.config.ts`) avec `base: './'` et `build: { outDir: 'build' }`.
   - Tous les assets (`public/chest.glb`, `public/textures/...`, `public/HavokPhysics.wasm`) doivent être chargés via des **chemins relatifs** (`./chest.glb`, `./textures/...`) pour que `build/index.html` fonctionne sans erreur une fois compilé.
5. **Respect du squelette existant :** Réutiliser et adapter proprement les modules déjà présents (`config.ts`, `base.ts`, `player.ts`, `wagon.ts`, `rails.ts`, `lever.ts`, `door.ts`, `chest.ts`, `particles.ts`, `atmosphere.ts`, `controls/...`) sans casser le typage TypeScript.

---

## 2. Scénario, Ambiance & Fil Rouge Narratif

- **Titre :** *Dernier départ*
- **Ambiance :** Gare voyageurs française moderne, fermée du jour au lendemain après un « incident technique ». Atmosphère **urbex moderne, inquiétante et mystérieuse**, **sans jump scare**, **sans mort ni échec**, **joueur seul**.
- **Palette & Esthétique :** Béton brut (`#64748B`), acier sombre des rails (`#334155`), signalétique bleu nuit (`#0F172A`) et blanc pur (`#F8FAFC`), alertes ambre (`#D97706`) et rouge urgence (`#DC2626`), néons blancs froids (`#F1F5F9`) avec grésillements.
- **Fil rouge à intégrer partout dans le décor :** `Train 8847` · `Voiture 6` · `Place 42` · `23:47` · `vendredi 13 mars 2026`.
- **Lore caché :** Une rame (`8847`) présentait un défaut critique de freinage sur la `voiture 6`, signalé 3 fois et ignoré pour maintenir le service du vendredi soir. Le train est parti le `vendredi 13 mars 2026` et l'accident a eu lieu à `23:47`. Le joueur incarne le voyageur de la `place 42` qui n'est jamais descendu.

### Déroulé du gameplay & Textes exacts à afficher (UI sobre / Textures dynamiques)

1. **Départ (Quai & Rame 8847) :**
   - Le joueur se déplace sur le quai (clavier ZQSD/Flèches + souris), monte dans le wagon (`Voiture 6`, `Place 42`) et actionne le **levier d'arrêt d'urgence** (cliquable + animé).
   - Le levier ouvre la **porte/grille de sécurité** et met le wagon en mouvement fluide sur les rails.
   - *Textes :* Plaque `Voiture 6` · Étiquette siège `Place 42` · Plaque levier `ARRÊT D'URGENCE. Ne pas actionner hors incident.` · Écran quai `Train 8847. Départ 23:47. Retard.`
2. **Trois zones / embranchements (un choix via levier d'aiguillage ou parcours séquentiel des 3 décors) :**
   - **Hall voyageurs :**
     - Écran principal : `Vendredi 13 mars. 23:47. Train 8847. Retard.`
     - Annonce / Panneau : `En raison d'un incident voyageur, le train 8847 est retardé. Nous vous prions de nous excuser.`
     - Valise abandonnée (cliquable) : `Voiture 6. Nom effacé.`
     - Affiche abîmée : `Gare ouverte jusqu'à 23h50.`
   - **Dépôt technique :**
     - Rapport de maintenance (cliquable) : `Rame 8847. Signalement n°3. Défaut de freinage, voiture 6. Statut : reporté. Motif : maintien du service vendredi. À traiter après le week-end.`
     - Tableau d'atelier : `Rame 8847. NE PAS ENGAGER.` (barré) puis `OK service`.
     - Post-it sur machine : `J'ai prévenu trois fois. Personne n'a répondu.`
   - **Tunnel de service :**
     - Gravure paroi : `VOITURE 6`
     - Peinture mur : `Ils ont dit que ça tiendrait.`
     - Répétitions piliers : `23:47. 23:47. 23:47.`
     - Dernier message près de la sortie : `Je ne suis jamais descendu.`
3. **Fin (Coffre / Consigne — `public/chest.glb`) :**
   - À l'arrivée, le joueur interagit avec le coffre/consigne (`chest.glb`) qui s'anime à l'ouverture et révèle le billet final :
     `Voyageur inconnu. Vendredi 13 mars 2026. Départ 23:47. Train 8847. Voiture 6. Place 42. Arrivée : jamais.`
   - L'écran final de la gare s'affiche et fige la fin de partie : `Train 8847. En partance.`

---

## 3. Checklist technique du barème (Exigences non négociables)

| Critère | Implémentation attendue dans `src/wagon/` |
| :--- | :--- |
| **Personnage & Contrôles** | `player.ts` + `controls/keyboard.ts` & `mouse.ts` : déplacement clavier fluide (ZQSD/Flèches), collisions actives, caméra FPS jouable. |
| **Caméra & Wagon** | `wagon.ts` + `wagon_onRails.ts` : wagon designé dans le thème moderne (sièges, fenêtres, barres inox, plaque Voiture 6 / Place 42). Condition claire pour monter/descendre (`E` ou zone d'accès) avec parenting propre du joueur au wagon (`player.parent = wagon`). |
| **Rails complexes (Path + Extrusion)** | `rails.ts` : **Supprimer le tracé du cours.** Créer un **nouveau tracé complexe** (`Curve3.CreateCatmullRomSpline` + `Path3D`) avec courbes, dénivelé doux et embranchements, puis générer les rails en 3D par **extrusion** (`MeshBuilder.ExtrudeShape` / `ExtrudeShapeCustom`) + traverses instanciées. Zéro bug de trajectoire ou de collision. |
| **Levier & Porte** | `lever.ts` + `door.ts` : porte/grille placée entre le début et la fin, ouverte par un levier **cliquable, animé** (rotation fluide) et accessible. |
| **Asset `.glb` importé & animé** | `chest.ts` : charger `./chest.glb` (`SceneLoader.ImportMeshAsync`), jouer son `AnimationGroup` d'ouverture (ou animer son couvercle si l'animation n'est pas embarquée) lors de l'interaction finale. |
| **Interaction autre que le levier** | `interactions.ts` : système de raycasting + réticule central permettant d'examiner les indices (valise, rapport de maintenance, billet dans le coffre) via un panneau UI sobre (`BABYLON.GUI`), en plus de monter/descendre du wagon. |
| **20+ décorations (4+ modèles)** | `environment.ts` : générer **au moins 24 objets** répartis sur **8 modèles distincts** optimisés via `createInstance()` : M1 Bancs de quai (4), M2 Mâts signalétiques voie 6/8847 (4), M3 Poubelles Vigipirate (3), M4 Valises abandonnées (3), M5 Barrières de chantier Vauban (4), M6 Blocs de consignes métalliques (2), M7 Établis & fûts d'atelier (3), M8 Luminaires néons suspendus (4). |
| **2+ sources de lumière** | `lights.ts` / `atmosphere.ts` : (1) Néons de quai (`PointLight`) dont un grésille aléatoirement, (2) Phares avant du train (`SpotLight` avec ombres), (3) Balise rouge d'urgence pulsative (`PointLight`), (4) Spot d'atelier, + brouillard exponentiel (`FOGMODE_EXP2`). |
| **Système de particules** | `particles.ts` : poussière atmosphérique en suspension dans les faisceaux lumineux + étincelles au contact roue/rail au démarrage du train. |
| **Élément au loin qui attire l'œil** | `environment.ts` : grande verrière industrielle de gare partiellement brisée au fond de la perspective avec lumière lunaire et panneau matriciel rouge géant `8847 — VOIE FERMÉE`. |

---

## 4. Workflow par étapes pour Claude Code

1. **Audit initial :** Lire `package.json`, `tsconfig.json`, `src/main.ts` et les fichiers de `src/wagon/` pour s'aligner sur les imports et types existants.
2. **Étape 2 — Scène, Lumières & Caméra :** Poser la gare (quai, hall, dépôt, tunnel), l'ambiance nocturne/brouillard, les 5 lumières et le contrôle FPS du joueur.
3. **Étape 3 — Rails & Wagon :** Créer le nouveau `Path3D` + extrusion des rails dans `rails.ts`, modéliser la rame `8847` dans `wagon.ts` et implémenter l'embarquement fluide.
4. **Étape 4 — Levier, Porte & Aiguillage :** Relier `lever.ts` et `door.ts` au démarrage du train et au choix de voie.
5. **Étape 5 — Décorations (24+ instances), Particules & Élément au loin :** Peupler les 3 zones avec les 8 modèles instanciés, la verrière lointaine et les particules.
6. **Étape 6 — Interactions, Coffre `.glb` & UI Finale :** Intégrer la lecture des indices, l'ouverture animée de `chest.glb` et l'écran de fin `Train 8847. En partance.`.
7. **Étape 7 — Vérification Build :** Exécuter `npm run build`, corriger toute erreur TypeScript et vérifier que `build/index.html` tourne sans erreur.