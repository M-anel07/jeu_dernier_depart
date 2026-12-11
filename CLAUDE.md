// CLAUDE.md
# Dernier départ - Instructions & Cahier des charges (Babylon.js + TypeScript)

Ce projet est un jeu d'exploration narratif 3D en **TypeScript (`.ts`)** sous **Babylon.js** (avec Node/Vite), basé sur l'architecture existante du dépôt (`src/wagon/`).
**Objectif :** Viser l'excellence technique, esthétique et narrative (1re place du classement) tout en respectant **100 % des contraintes du barème**.

---

## 1. Règles strictes de développement (OBLIGATOIRE)

1. **Langage & Structure :** Tout le code source est en **TypeScript strict (`.ts`)** dans `src/wagon/` (on ne touche pas à `src/courses/` qui sert de référence).
2. **En-tête de fichier obligatoire :** La **toute première ligne** de chaque fichier `.ts` créé ou modifié DOIT contenir son chemin relatif en commentaire (ex: `// src/wagon/rails.ts`).
3. **Code abondamment commenté en français :** Chaque classe, méthode, calcul mathématique (`Curve3`, `Path3D`, `ExtrudeShape`, parenting, raycasting, animations) doit être expliqué par des commentaires clairs en français (critère éliminatoire du barème si non commenté).
4. **Build autonome (`build/`) :**
   - Configurer Vite (`vite.config.ts`) avec `base: './'` et `build: { outDir: 'build' }`.
   - Tous les assets (`public/*.glb`, `public/textures/...`, `public/HavokPhysics.wasm`) doivent être chargés via des **chemins relatifs** (`./cloche.glb`, `./textures/...`) pour que `build/index.html` fonctionne sans erreur une fois compilé.
5. **Respect du squelette existant :** Réutiliser et adapter proprement les modules déjà présents (`config.ts`, `base.ts`, `player.ts`, `wagon.ts`, `rails.ts`, `lever.ts`, `door.ts`, `locker.ts`, `particles.ts`, `atmosphere.ts`, `controls/...`) sans casser le typage TypeScript.

---

## 2. Scénario, Ambiance & Fil Rouge Narratif

- **Titre :** *Dernier départ*
- **Ambiance :** Gare voyageurs française moderne, fermée du jour au lendemain après un « incident technique ». Atmosphère **urbex moderne, inquiétante et mystérieuse**, **avec deux jump scares ciblés seulement** (voir §2 bis), **sans mort, sans échec, sans blocage**, **joueur seul**.
- **Palette & Esthétique :** Béton brut (`#64748B`), acier sombre des rails (`#334155`), signalétique bleu nuit (`#0F172A`) et blanc pur (`#F8FAFC`), alertes ambre (`#D97706`) et rouge urgence (`#DC2626`), néons blancs froids (`#F1F5F9`) avec grésillements.
- **Fil rouge à intégrer partout dans le décor :** `Train 8847` · `Voiture 6` · `Place 42` · `23:47` · `vendredi 13 mars 2026`.
- **Twist :** le joueur arrive sur le quai le vendredi 13 mars 2026, peu avant 23:47, avec son billet (`Train 8847`, `Voiture 6`, `Place 42`) : il pense simplement prendre son train. Il retrace peu à peu l'accident du 8847 (8 novembre 2024, signalements, remise en service, freins) comme l'affaire d'autres que lui, et **ne comprend qu'à la fin** (billet `Arrivée : jamais.`) qu'il y a péri. Aucune pensée ni aucun tag du quai ne doit le dire avant.
- **Seconde date, le 8 novembre 2024 :** premier accident de la rame 8847 et fermeture de la ligne. Elle figure sur le journal du quai, l'avis de fermeture et son mémorial, la note aux agents, l'annonce, l'affiche, le rapport, le tableau et le post-it : le 8847 n'aurait pas dû rouler ce soir-là. Aucun de ces indices n'est placé juste à côté du point de départ.
- **Lore caché :** Une rame (`8847`) présentait un défaut critique de freinage sur la `voiture 6`, signalé 3 fois et ignoré pour maintenir le service du vendredi soir. Le train est parti le `vendredi 13 mars 2026` et l'accident a eu lieu à `23:47`. Le joueur incarne le voyageur de la `place 42` qui n'est jamais descendu.

### Déroulé du gameplay & Textes exacts à afficher (UI sobre / Textures dynamiques)

1. **Départ (Quai & Rame 8847) :**
   - Le joueur se déplace sur le quai (clavier ZQSD/Flèches + souris), sonne la **cloche** pour libérer les portes, monte dans le wagon (`Voiture 6`, `Place 42`), ramasse le billet et, son enquête faite, actionne le **levier d'arrêt d'urgence** (touche E ou clic, animé).
   - Le levier ouvre la **porte/grille de sécurité** et met le wagon en mouvement fluide sur les rails.
   - *Textes :* Plaque `Voiture 6` · Étiquette siège `Place 42` · Plaque levier `ARRÊT D'URGENCE. Ne pas actionner hors incident.` · Écran quai `Train 8847. Départ 23:47. Retard.`
2. **Trois zones / embranchements (un choix via levier d'aiguillage ou parcours séquentiel des 3 décors) :**
   - **Hall voyageurs :**
     - Écran principal : `Vendredi 13 mars. 23:47. Train 8847. Retard.`
     - Annonce / Panneau : `En raison d'un incident voyageur, le train 8847 est retardé. Nous vous prions de nous excuser.`
     - Valise abandonnée (cliquable) : `Voiture 6.` suivi du nom `Camille Laurent` **partiellement rayé, gratté et taché d'encre** (effet dessiné dans la texture ; ne jamais écrire que le nom est effacé).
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
3. **Fin (Consigne n°42, `locker.ts`) :**
   - À l'arrivée, la porte de la consigne n°42 s'ouvre ; le joueur y prend le billet final :
     `Voyageur inconnu. Vendredi 13 mars 2026. Départ 23:47. Train 8847. Voiture 6. Place 42. Arrivée : jamais.`
   - L'écran final de la gare s'affiche et fige la fin de partie : `Train 8847. En partance.`

---

## 2 bis. Personnage, nuit, enquête et jump scares

### Parcours à pied avant le train (`trail.ts`)
- La rame attend **au fond de la halle** (`WAGON.START_DISTANCE`), la grille de sécurité devant elle : le joueur part du bout sud du quai et explore tout le quai et la halle à pied avant de l'atteindre. Aucun déplacement automatique.
- Indices dans l'ordre : panneau `Voiture 6 : sous la verrière`, empreintes de fuite à contresens, journal du 9 novembre 2024, avis de fermeture et mémorial, **procédure de départ** (`La cloche libère les portes.`), annonce et valise de la halle, note aux agents du 13 mars 2026, **cloche** et sa consigne.
- **La zone de la rame est fermée à pied** (`STATION.TRACK_BLOCK_Z`, `barricade.ts`) : `barriere.glb` et sa plaque `VOIE FERMÉE - RAME 8847` barrent la voie devant la rame, doublées d'un grand portail gris ; au-delà, un garde-corps ferme le bord du quai. On rejoint la voiture 6 uniquement par le quai. La grille ouverte par le levier reste devant le train (barème).

### Cloche, portes et levier (`train_doors.ts`, `inquiry.ts`)
- Les portes de la voiture 6 sont **verrouillées** (voyant rouge) : **sonner `cloche.glb`**, placée près de la rame, les libère (voyant vert).
- Le levier est **plombé** (cage jaune) tant que le joueur n'a pas ramassé le billet de la place 42 **et** lu deux des trois preuves (journal, note, valise). E sur le levier plombé dit ce qui manque. Aucun échec, on peut toujours redescendre.

### Vue et déplacements
- Vue **100 % à la première personne (FPS)**, en permanence. Aucun changement de caméra ne doit annoncer une frayeur.
- ZQSD/WASD + flèches ; **Espace** : saut (gravité, collisions) ; **E** : toute action (lire, ranger, sonner, levier, monter, descendre, s'asseoir, se lever), en regardant à peu près l'objet ; **I** : le sac. Une seule touche par action. Le clic ne sert qu'au levier (levier cliquable du barème) et n'est jamais obligatoire.
- **Le bord du quai est libre jusqu'au barrage** : on peut descendre sur les **deux voies** ; **Espace** près du bord pour remonter. Des barrières invisibles bornent seulement les voies et la zone de la rame.
- `playerRoot.parent = wagonRoot` à bord, `null` à terre.

### Wagon et rames
- Voiture 6 de la rame 8847 : sièges, vitres, barres inox, Place 42, levier d'arrêt d'urgence cliquable et animé, une porte de chaque côté.
- Autres rames garées (voie voisine, triage, dépôt) en `InstancedMesh`.

### Nuit dès le départ
- La partie se déroule **entièrement de nuit**. Le quai est éclairé dès le point de départ : néons, ambiance généreuse, appliques et flaques de lumière (`lamps.ts`, halos additifs en `InstancedMesh`, sans lumière supplémentaire). La gare doit rester lisible.

### Ambiance de nuit
- Tags du fil rouge (`8847`, `23:47`, `VOITURE 6`, `Ils ont dit que ça tiendrait.`, `Je ne suis jamais descendu.`) sur le quai, les rames et le tunnel.
- Ombres passantes au loin, coups de vent (poussière, papiers, enseignes suspendues).
- Sons **uniquement synthétisés** avec la Web Audio API (`audio.ts`). Seule exception : la voix des annonces, dite par la synthèse vocale du navigateur avec une voix française **locale** (aucun fichier son, aucun service en ligne).

### Jump scares (`jumpscare.ts`)
- **Une seule fois chacun par partie**, sans Game Over ni blocage.
  1. Néon qui claque (éclair + son sec + courte coupure) **pendant la marche vers la rame** (`JUMPSCARE.NEON_Z`) : impossible à manquer.
  2. Silhouette éclair à la vitre ou sur la voie dans le tunnel, son soudain, micro-tremblement de caméra.
- **Interdiction absolue** d'afficher l'écran d'accueil ou de pause pendant ou juste après une frayeur : le jeu continue en direct. Si la souris est libérée à ce moment, seule une invite discrète « Cliquez pour reprendre la souris » apparaît.
- Si le système demande de réduire les animations (`prefers-reduced-motion`), ni éclair ni tremblement.

### Mains et objets à examiner (`hands.ts`, `interactions.ts`)
- En première personne, les **mains du joueur** approchent en douceur le document examiné ; **E** le range dans le sac. Journal, note, valise, rapport, post-it, billets : tout se lit de la même façon.

### Sons de peur (`audio.ts`, Web Audio API)
- Porte qui claque violemment, son strident, claquement électrique, choc métallique, rafales de vent.

### Contraintes de rendu
- **8 lumières maximum par matériau** (`createMaterial` + zones de `zones.ts`). Toute nouvelle lumière doit être limitée à une zone.
- Tout élément répété utilise `createInstance()` (les instances héritent de l'éclairage de leur modèle).

---

## 2 ter. Accueil, typographie, halte et embranchements

- **Écran d'accueil / pause** (`index.html`, `style.css`, `hud.ts`) : **texte à gauche, image à droite** (SVG en aplats : voiture 6 à quai, cloche, horloge à 23:47). Texte réduit, touches grandes et lisibles dès l'apparition, avec les flèches directionnelles ; rappel discret des touches pendant les premières secondes en jeu. Palette `#011826`, `#F6B12D`, `#800000`, `#B5DBDD`. Échap met en pause, jamais pendant ni juste après un jump scare. Pas de police ni d'image externe.
- **Typographie** : dans tous les textes affichés, tiret court `-` uniquement (jamais de tiret cadratin).
- **Billet final** (`wear.ts`) : trous, déchirures, sang foncé, poussière et bords abîmés, texte lisible.
- **Halte au dépôt technique** : le train s'arrête, le joueur peut descendre lire le rapport, le tableau et le post-it ; remonter relance le train, **R** repart sans descendre, départ automatique après 25 s à bord.
- **Embranchements** (`rails.ts`) : voie en impasse, voie vers le triage et voie d'atelier, avec leviers d'aiguillage et butoirs. Le parcours du joueur reste séquentiel (hall, dépôt, tunnel).
- **Fin** (`ending.ts`) : ranger le billet final affiche `Train 8847. En partance.` et fige la partie.

---

## 2 quater. Usure, abandon et ligne électrique

- **Gare figée et délaissée**, sans incendie : crasse, poussière, moisissures, fissures et empreintes (`decay.ts`, décalcomanies en `InstancedMesh`, un modèle par zone), textures de béton, dalles et tôle salies, rames ternies.
- **Éclairage froid et tamisé** : un néon de quai affaibli, un luminaire du hall mourant, halle, atelier et consignes qui vacillent (`wavering.ts`). Aucune lumière ajoutée ; aucun vacillement ajouté avec `prefers-reduced-motion`. La gare doit rester lisible.
- **Désordre** (`environment.ts`) : bancs décalés, planches arrachées, mât penché, barrière Vauban et fût couchés, luminaire décroché, affaires laissées en plan. Le trajet à pied reste toujours libre : les objets couchés et les débris n'ont pas de collision.
- **Billets** (`wear.ts`) : poussière, bords usés, trous, traces de sang foncé ; informations lisibles.
- **Mains** (`hands.ts`) : peau et manches poussiéreuses, salissures et éraflures.
- **Fuite précipitée** (`environment.ts`) : bancs dont un renversé, poubelles renversées ou tordues, valises et vêtements perdus, détritus, bagages dans la voiture 6 et au pied des rames (`InstancedMesh`, un modèle par zone d'éclairage).
- **Ligne électrique** (`signals.ts`) : poteaux caténaires, fil de contact, panneaux `DANGER HAUTE TENSION 25 000 V`, `CC` (coupez courant), `BP` (baissez pantographe).
- La cloche et les pensées n'ouvrent jamais d'écran d'accueil ni de pause.

---

## 2 quinquies. Ville, arbres et ciel

- **Ville** (`city.ts`) : sol prolongé, 3 modèles d'immeubles avec toit en `InstancedMesh` (fenêtres émissives), réverbères, ligne de toits lointaine, 3 modèles d'arbres (feuillu, sapin, arbre nu). Zone d'éclairage `exterieur`, aucune lumière ajoutée, aucune collision.
- **Ciel nocturne** (`atmosphere.ts`) : étoiles, voie lactée pâle, nuages et lueur chaude des réverbères à l'horizon. Jamais d'incendie.
- Seuls modèles `.glb` : `horloge.glb`, `barriere.glb`, `cloche.glb` (ni `ventilo.glb` ni `chest.glb`).

---

## 2 sexies. Sac, gare, présence, assise et annonces

- **Sac** (`inventory.ts`) : **I** l'ouvre et le ferme, flèches ou Q/D pour choisir, **E** sort le document. Il contient dès le départ le billet du voyageur, puis tout ce qu'il lit ou ramasse. Ce n'est pas une pause.
- **Vraie gare** (`gare.ts`) : marquise à lambrequin, soubassement peint, plaques `VALMONT`, repères de quai A à H, ligne de sécurité, composteurs, guichets fermés, colonnes et galerie, tableau des départs. Instances, aucune lumière ajoutée.
- **L'ombre** (`stalker.ts`, `STALKER`) : elle se tient là et regarde, yeux pâles ; elle avance quand on ne la regarde pas, tremble puis s'efface quand on la fixe, revient plus près, parfois dans le dos. Battements de cœur et voile sombre. Présence et non jump scare : ni éclair, ni son strident, ni tremblement de caméra ; aucun blocage, aucun écran.
- **S'asseoir** : sur les sièges libres de la voiture 6 (dont la place 42 une fois le billet ramassé), vue à la première personne assise ; **E** pour se relever.
- **Annonces** (`announcements.ts`) : bandeau, carillon et voix (`Attention au départ`, `Attention à la fermeture automatique des portes`...). À l'entrée de la halle, une annonce se détraque (`Le train numéro ... va parrrrrrtiezjeipzjfizp`) : texte corrompu, son haché, image qui saute (désactivée avec `prefers-reduced-motion`), sans pause ni écran.

---

## 3. Checklist technique du barème (Exigences non négociables)

| Critère | Implémentation attendue dans `src/wagon/` |
| :--- | :--- |
| **Personnage & Contrôles** | `player.ts` + `controls/keyboard.ts` & `mouse.ts` : déplacement clavier fluide (ZQSD/Flèches), collisions actives, caméra FPS permanente. |
| **Caméra & Wagon** | `wagon.ts` + `wagon_onRails.ts` : wagon designé dans le thème moderne (sièges, fenêtres, barres inox, plaque Voiture 6 / Place 42). Condition claire pour monter/descendre (`E` ou zone d'accès) avec parenting propre du joueur au wagon (`player.parent = wagon`). |
| **Rails complexes (Path + Extrusion)** | `rails.ts` : **Supprimer le tracé du cours.** Créer un **nouveau tracé complexe** (`Curve3.CreateCatmullRomSpline` + `Path3D`) avec courbes, dénivelé doux et embranchements, puis générer les rails en 3D par **extrusion** (`MeshBuilder.ExtrudeShape` / `ExtrudeShapeCustom`) + traverses instanciées. Zéro bug de trajectoire ou de collision. |
| **Levier & Porte** | `lever.ts` + `door.ts` : porte/grille placée entre le début et la fin, ouverte par un levier **cliquable, animé** (rotation fluide) et accessible. |
| **Assets `.glb` importés & animés** | `props.ts` + `models.ts` : `./horloge.glb` (balancement, aiguilles bloquées avant 23:47 ; le cadran du modèle est déjà chiffré), `./barriere.glb` (feux alternés, panneau secoué), `./cloche.glb` (oscillation, E ou clic : oscillation amortie, son, **libère les portes de la voiture 6**, voyant `Train 8847. 23:47.`, horloge à 23:47, freinage lointain). |
| **Interaction autre que le levier** | `interactions.ts` : système de raycasting + réticule central permettant d'examiner les indices (valise, rapport de maintenance, billet de la consigne, cloche de départ) via un panneau UI sobre (`BABYLON.GUI`), en plus de monter/descendre du wagon. |
| **20+ décorations (4+ modèles)** | `environment.ts` : générer **au moins 24 objets** répartis sur **8 modèles distincts** optimisés via `createInstance()` : M1 Bancs de quai (4), M2 Mâts signalétiques voie 6/8847 (4), M3 Poubelles Vigipirate (3), M4 Valises abandonnées (3), M5 Barrières de chantier Vauban (4), M6 Blocs de consignes métalliques (2), M7 Établis & fûts d'atelier (3), M8 Luminaires néons suspendus (4). |
| **2+ sources de lumière** | `lights.ts` / `atmosphere.ts` : (1) Néons de quai (`PointLight`) dont un grésille aléatoirement, (2) Phares avant du train (`SpotLight` avec ombres), (3) Balise rouge d'urgence pulsative (`PointLight`), (4) Spot d'atelier, + brouillard exponentiel (`FOGMODE_EXP2`). |
| **Système de particules** | `particles.ts` : poussière atmosphérique en suspension dans les faisceaux lumineux + étincelles au contact roue/rail au démarrage du train. |
| **Élément au loin qui attire l'œil** | `environment.ts` : grande verrière industrielle de gare partiellement brisée au fond de la perspective avec lumière lunaire et panneau matriciel rouge géant `8847 - VOIE FERMÉE`. |

---

## 4. Workflow par étapes pour Claude Code

1. **Audit initial :** Lire `package.json`, `tsconfig.json`, `src/main.ts` et les fichiers de `src/wagon/` pour s'aligner sur les imports et types existants.
2. **Étape 2 - Scène, Lumières & Caméra :** Poser la gare (quai, hall, dépôt, tunnel), l'ambiance nocturne/brouillard, les 5 lumières et le contrôle FPS du joueur.
3. **Étape 3 - Rails & Wagon :** Créer le nouveau `Path3D` + extrusion des rails dans `rails.ts`, modéliser la rame `8847` dans `wagon.ts` et implémenter l'embarquement fluide.
4. **Étape 4 - Levier, Porte & Aiguillage :** Relier `lever.ts` et `door.ts` au démarrage du train et au choix de voie.
5. **Étape 5 - Décorations (24+ instances), Particules & Élément au loin :** Peupler les 3 zones avec les 8 modèles instanciés, la verrière lointaine et les particules.
6. **Étape 6 - Interactions, modèles `.glb` & UI Finale :** Intégrer la lecture des indices, les trois modèles animés, la consigne et l'écran de fin `Train 8847. En partance.`.
7. **Étape 7 - Vérification Build :** Exécuter `npm run build`, corriger toute erreur TypeScript et vérifier que `build/index.html` tourne sans erreur.