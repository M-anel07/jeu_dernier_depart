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
   - Le joueur se déplace sur le quai (clavier ZQSD/Flèches + souris), sonne la **cloche** pour libérer les portes, monte dans le wagon (`Voiture 6`, `Place 42`), ramasse le billet et, son enquête faite, actionne le **levier d'arrêt d'urgence** (touche E, animé).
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
- ZQSD/WASD + flèches ; **Espace** : saut (gravité, collisions) ; **E** : toute action (lire, ranger, sonner, levier, monter, descendre, s'asseoir, se lever), en regardant à peu près l'objet ; **I** : le sac. Une seule touche par action. Aucune action ne dépend du clic souris (il ne sert qu'à capturer ou reprendre la souris) ; le levier reste « cliquable » au sens de la zone de visée et s'actionne avec E.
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
- Sons : bruitages **synthétisés** avec la Web Audio API (`audio.ts`) pour la cloche, la porte du train, le levier et le sac (à conserver tels quels), et fichiers de `public/audio/` et `public/sons/` lus par `samples.ts` (voir §2 septies).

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

- **Accueil, contrôles et pause** (`index.html`, `style.css`, `hud.ts`) : un seul panneau `#intro` à trois vues (`data-view` : `cover`, `controls`, `pause`). L'accueil montre le titre, la mention `Train 8847 - Vendredi 13 mars - 23:47` et un seul bouton vers les contrôles, devant une scène SVG animée en CSS (un train qui traverse doucement l'écran, fenêtres tamisées, ville, rails) ; entrée en fondu et éléments qui montent l'un après l'autre. Les contrôles (déplacement ZQSD ou flèches, souris, Espace, E pour agir y compris sur le levier, I, Échap) s'affichent juste avant la partie, avec `Commencer` qui capture la souris et `Retour`. La pause (Échap) est minimale : `Pause`, `Reprendre`. Palette `#011826`, `#F6B12D`, `#800000`, `#B5DBDD`. `prefers-reduced-motion` : train à l'arrêt, aucune animation. Jamais d'accueil ni de pause pendant ou juste après un jump scare. Pas de police ni d'image externe.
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
- **Annonces** (`announcements.ts`) : bandeau, carillon et voix (`Attention au départ`, `Attention à la fermeture automatique des portes`...). À l'entrée de la halle, une annonce se détraque (`Le train numéro ... va parrrrrrtiezjeipzjfizp`) UNIQUEMENT sur la voix (voir §2 sexies), sans effet d'image, sans pause ni écran.

---

## 3. Checklist technique du barème (Exigences non négociables)

| Critère | Implémentation attendue dans `src/wagon/` |
| :--- | :--- |
| **Personnage & Contrôles** | `player.ts` + `controls/keyboard.ts` & `mouse.ts` : déplacement clavier fluide (ZQSD/Flèches), collisions actives, caméra FPS permanente. |
| **Caméra & Wagon** | `wagon.ts` + `wagon_onRails.ts` : wagon designé dans le thème moderne (sièges, fenêtres, barres inox, plaque Voiture 6 / Place 42). Condition claire pour monter/descendre (`E` ou zone d'accès) avec parenting propre du joueur au wagon (`player.parent = wagon`). |
| **Rails complexes (Path + Extrusion)** | `rails.ts` : **Supprimer le tracé du cours.** Créer un **nouveau tracé complexe** (`Curve3.CreateCatmullRomSpline` + `Path3D`) avec courbes, dénivelé doux et embranchements, puis générer les rails en 3D par **extrusion** (`MeshBuilder.ExtrudeShape` / `ExtrudeShapeCustom`) + traverses instanciées. Zéro bug de trajectoire ou de collision. |
| **Levier & Porte** | `lever.ts` + `door.ts` : porte/grille placée entre le début et la fin, ouverte par un levier **cliquable, animé** (rotation fluide) et accessible. |
| **Assets `.glb` importés & animés** | `props.ts` + `models.ts` : `./horloge.glb` (balancement, aiguilles bloquées avant 23:47 ; le cadran du modèle est déjà chiffré), `./barriere.glb` (feux alternés, panneau secoué), `./cloche.glb` (oscillation, E : oscillation amortie, son, **libère les portes de la voiture 6**, voyant `Train 8847. 23:47.`, horloge à 23:47, freinage lointain). |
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

---

## 2 sexies. Annonce détraquée (voix seule) et zones bloquées

- **Glitch sur la voix uniquement** (`announcements.ts`) : l'annonce `Le train numéro ... va parrrrrrtiezjeipzjfizp` se détraque dans l'enregistrement `gare_glitch.mp3` (repli sans fichier : sous-titre et bégaiement synthétisé de `audio.ts`, jamais de voix de synthèse du navigateur). Aucun effet sur le canvas ni sur la page (plus de classe CSS `glitch`), le bandeau garde son style. La pause reste interdite pendant ce temps.
- **Zones bloquées** (murs invisibles `barrier()` de `station.ts`, plus hauts qu'un saut) :
  1. `spawn.zone1` : derrière le point d'apparition (quai sud).
  2. `spawn.zone2` : bord du quai fermé autour du point d'apparition, pour ne pas tomber sur la voie ni sortir du parcours dès le départ.
  3. `rails.zone3.gate` et `rails.zone3.edge` : accès aux rails au niveau de la rame (portail et bord du quai jusqu'au pignon nord).
  Entre la zone 2 et la zone 3, le bord du quai reste libre : on descend sur les voies et on remonte avec Espace. Les autres bornes (`track.barrier.*`, `quai.barrier.north`) délimitent seulement la voie.

---

## 2 septies. Voix, sons enregistrés et sous-titres

- **Fichiers** (`samples.ts`, chemins relatifs `./audio/...` et `./sons/...`, décodés au premier geste du joueur) :
  - `public/audio/` : annonces de quai `gare_accueil`, `gare_voie_fermee`, `gare_glitch` ; annonces à bord `train_depart`, `train_portes`, `train_terminus` ; voix intérieure `pensee_quai`, `pensee_voie_fermee`, `pensee_accident_2024`, `pensee_cloche`, `pensee_billet_final`.
  - `public/sons/` : `jingle_sncf` (avant chaque annonce de gare), `ambiance_gare_nuit` (boucle de fond), `neon_claque` (jump scare 1), `pas_quai` et `pas_rails` (boucle des pas selon le sol).
- **Un seul canal de voix** : jamais deux voix en même temps. Les annonces de quai passent par un filtre haut-parleur et une réverbération de halle ; les annonces à bord sont plus sèches ; la voix intérieure est proche et voilée. Une pensée parlée attend la fin des annonces (`voice.announcing`).
- **Glitch** : seule `gare_glitch.mp3` se détraque, sans aucun effet sur l'écran.
- **Repli** : un fichier absent ou illisible ne bloque rien (carillon synthétisé, sous-titre, bruitage procédural du néon, pas muets ; jamais de voix de synthèse du navigateur).
- **Sous-titres** : annonces et pensées (qui accompagnent aussi la lecture des documents) s'affichent en bas de l'écran (`#captions`), centrés et étroits pour ne pas masquer le rappel des touches ni le sac. Typographie serif système, fond sombre fondu sans cadre.

---

## 2 octies. Écrit allégé, accord avec l'oral et touche E

- **Jamais de superposition** : une annonce et une pensée ne s'affichent ni ne se disent en même temps (`voice.announcing` et `voice.thinking` de `samples.ts`). Aucune pensée écrite n'apparaît par-dessus un document tenu en main (journal, billet, note) : elle attend qu'il soit rangé.
- **Texte et voix ne se doublent pas** : quand un fichier de voix est joué (annonce ou pensée), aucun sous-titre n'est affiché, car le texte exact des fichiers n'est pas connu du code. Le texte écrit ne sert que de repli si le fichier est absent.
- **Pensées** (`narrative.ts`) : toutes ont désormais un fichier `pensee_*.mp3` (tableau `VOICES`), donc aucun texte affiché ; le sous-titre n'est qu'un repli si un fichier manque, espacé d'au moins 14 s. Les voix s'espacent d'au moins 5 s et la file est limitée à 3 pensées (les secondaires les plus anciennes sont abandonnées).
- **Touche E** : interagir, actionner (levier, cloche, porte, siège, consigne) et ranger dans le sac se font avec `E` (sac : `I`). Plus aucune action ne dépend du clic souris ; le clic ne sert qu'à lancer le jeu et reprendre la souris (le levier reste « cliquable » au sens de la zone de visée, mais s'actionne avec `E`).

---

## 2 nonies. Génération locale des voix (Fish Audio) et fin de la synthèse du navigateur

- **Script local** `scripts/generer_voix.mjs` (`npm run voix`, `npm run voix -- --liste` pour seulement lister) : hors de `src/` et hors du build. Il lit `FISH_API_KEY` et `FISH_VOICE_ID` dans `.env`, appelle `POST https://api.fish.audio/v1/tts` avec l'en-tête `model: s2.1-pro-free` (modèle gratuit uniquement) et écrit en `.mp3` dans `public/audio/` les voix de `VOICES` (`narrative.ts`) dont le fichier est absent. Par défaut il n'écrase jamais un fichier existant ; `--regenerer` refait les voix déjà générées, sans jamais toucher aux cinq premières (`pensee_quai`, `pensee_voie_fermee`, `pensee_accident_2024`, `pensee_cloche`, `pensee_billet_final`) ni aux annonces `gare_*` et `train_*`. Il s'arrête dès une erreur d'authentification (401, 403) ou de quota (402, 429).
- **Balises d'expression** envoyées à l'API : `[soft]` en tête des pensées calmes, `[pause]` entre les phrases, `[long pause]` après des points de suspension, `[whispering]` sur la dernière phrase des pensées inquiètes ou proches du voyageur (liste `INQUIETES` du script). Les balises ne sont jamais affichées : le jeu n'affiche aucun texte quand la voix existe.
- **Secrets** : `.env` est dans `.gitignore`, jamais suivi par git, jamais copié dans `build/`. Ne jamais afficher ni commiter la clé.
- **Plus de voix robotique** : `speechSynthesis` n'est plus utilisé nulle part. Seules les voix `.mp3` sont jouées ; sans fichier, on garde le jingle, le sous-titre de repli et les sons synthétisés Web Audio.

---

## 2 decies. Parcours dense, souvenirs, aiguillage et fin dénudée

- **Indices étalés sur tout le parcours** : quai (journal, mémorial, procédure, tags), halle (valise, note, cloche), **zone élargie** (`rames.ts` : troisième rangée de rames derrière le quai et faisceau de remisage `yardC`, plaques numérotées 8845, 8846, 8848, 8849, en `InstancedMesh`), **salle des machines** (`depot_wall.ts` : mur de photos de l'équipe, une personne entourée en rouge « a prévenu » avec trois traits, deux visages rayés, et mots peints `FREINS`, `SIGNALÉ x3`, `REPORTÉ`, `APRÈS LE WEEK-END` ; rapport, tableau, post-it), tunnel et consigne n°42. Rien n'y dit la mort du voyageur avant la fin.
- **Flash-backs** (`flashback.ts`) : très courts souvenirs en première personne (calque flou, aucune caméra, aucun écran de pause) déclenchés une fois par preuve clé : journal (`accident`), rapport (`freins`), post-it (`avertissement`), billet de la place 42 (`place42`), photos de l'équipe (`equipe`). Ni jump scare ni ombre pendant un souvenir. Avec `prefers-reduced-motion` : image fixe, sans clignotement.
- **Aiguillage utile** (`switches.ts`, `wagon_onRails.ts`) : au dépôt, le train ne repart vers le tunnel que si le levier d'aiguillage du petit quai de la halte est réglé (E ; tige animée, voyant ambre puis vert). Le levier est à quelques pas de la porte : aucun blocage définitif (on peut toujours descendre). `R` et le départ automatique attendent l'aiguillage. Les autres aiguillages de `rails.ts` (impasse, triage) restent décoratifs.
- **Pensées** : trois pensées de plus (`switchHint`, `switch`, `photos`), avec leurs voix `pensee_switchhint`, `pensee_switch`, `pensee_photos` (script `npm run voix`).
- **Fin dénudée** (`collapse.ts`, appelé par `ending.ts`) : après le billet final (`Arrivée : jamais.`) et l'écran `En partance.`, le décor à moins de 60 m s'effondre en cascade (tremblement, grondement, îlot de dalle sous les pieds, voile sombre sur les bords), puis l'ombre spectrale apparaît à 3,4 m et glisse jusqu'à 1,1 m, la vue se tourne doucement vers elle (première personne), le cœur s'emballe, le blanc envahit l'écran, puis l'écran final `Train 8847. En partance.` fige la partie. Pause interdite pendant toute la séquence ; le joueur est suspendu (`playerLock.suspended`), sans gravité ni replacement. Avec `prefers-reduced-motion` : pas de roulis.

---

## 2 undecies. Enquête conditionnée, assise, ombre 3D, tension et révélation finale

- **Indices et conditions** (`inquiry.ts`) : `billet`, `recu`, `journal`, `note`, `valise`, `rapport`, `postit`, `photos`. Levier d'arrêt d'urgence : billet de la place 42 **et** reçu de consigne (caisse du quai, `interactions.ts`) **et** deux preuves parmi journal, note, valise. Aiguillage du dépôt : deux preuves parmi rapport, post-it, photos. **Consigne n°42** (lien explicite Place 42 / Voiture 6 / Train 8847) : billet + reçu + aiguillage réglé ; deux appuis sur E (ouvrir, puis prendre le billet final). Tout est exigé avant d'être nécessaire : aucun blocage définitif.
- **Levier et descente séparés** : E sur le levier n'ouvre plus la porte du train. On descend en visant une porte (`wagon_player_collision.ts` : `canDescend`, `descend`, `exitSide`). Après le levier, le train n'attend que le voyageur ASSIS : `Merci de vous asseoir pour que le train puisse partir.` (`wagon_onRails.ts`, `waitingForSeat`).
- **Objets ramassés** : journal, note, valise, reçu, rapport, post-it, billets disparaissent du décor (`pickUp`), restent lisibles dans le sac. Papiers et billets toujours usés (`wear.ts` : `agedPaper`, `wornPaperMaterial`).
- **Lecture** : vue verrouillée tant qu'un document est tenu ou le sac ouvert (`player.ts`), `body.reading` masque réticule, rappels et sous-titres ; un souvenir (`flashback.ts`) attend que le document soit rangé.
- **Réveil** (`wake.ts`) : paupières CSS (deux clignements), puis `Votre billet est déjà dans le sac : I pour l'ouvrir` et pastille du sac qui pulse jusqu'à la première ouverture. `prefers-reduced-motion` : sans animation.
- **Passage de la halle** (`door.ts`) : la grille de sécurité, ses piliers, deux remplissages en béton et un mur invisible `door.seal` bloquent physiquement le passage à pied ; `openDoor()` les libère, `closeDoor()` les rétablit. (La capture mentionnée par le brief n'était pas jointe : la zone traitée est l'ouverture béton et grille au nord de la halle.)
- **Ombre en 3D** (`shadow_figure.ts`) : silhouette humaine modelée en volumes (1,85 m, dos voûté, bras longs, billet en main), matériau noir sans éclairage avec liseré de Fresnel, jumeaux « humains » procéduraux (visage et jambes en sang, `setReveal`). Utilisée par `stalker.ts`, `tension.ts` et `collapse.ts`.
- **Parcours moins rectiligne** : `TRACK_PATH` en S avec dénivelé doux dans le tunnel (`config.ts`) ; `tunnels.ts` : deux portails extrudés (tunnel n°2 condamné, voie de triage 12) ; `memorial.ts` : bougies (pot rouge, cire, flamme émissive) et bouquets instanciés, sur le quai et au dépôt ; `depot_wall.ts` : mur des victimes du 8 novembre 2024 (portraits en noir et blanc, noms fictifs). Particules : poussière ambiante (`wind.ts`) et étincelles plus visibles ; panneau lointain `8847 - VOIE FERMÉE` avec halo rouge pulsant (`environment.ts`).
- **Tension progressive** (`tension.ts`) : silence initial, bruits secs hors champ de plus en plus rapprochés, pensée `knock`, puis deux apparitions furtives (≈ 1,2 s) d'une silhouette lointaine, pensée `glimpse`. Jamais pendant une lecture, un souvenir, une voix ou une apparition de l'ombre ; `shieldPause` autour de chaque événement. Toujours exactement DEUX jump scares (néon, tunnel).
- **Voix femme et enfant** : `voix_femme_freins` (défaut de freinage, voiture 6, rame 8847, pensée `echoFreins` à la lecture du rapport) et `voix_enfant_vitesse` (voiture 6, vitesse avant 23:47, pensée `echoVitesse` à pleine vitesse vers le tunnel). Générées par `npm run voix` avec `FISH_VOICE_ID_FEMME` et `FISH_VOICE_ID_ENFANT` (noms documentés dans `.env.example`, jamais de valeur ni de clé dans le dépôt). Sans fichier mp3, le sous-titre de repli s'affiche.
- **Fin** (`collapse.ts`, `ending.ts`) : après `Arrivée : jamais.` et l'effondrement, la vue se tourne vers l'ombre qui se révèle : le voyageur au visage en sang, puis le regard descend sur ses jambes blessées, remonte, blanc. `body.finale` masque tous les rappels. Écran final : `Dernier départ`, `Train 8847. En partance.` et courts crédits sobres.

## 2 duodecies. Salles, souvenirs en 3D et nouvelle fin (remplace les passages contraires ci-dessus)

- **Salles** (`annex.ts`) : boucle de tunnels courbes derrière le quai (salle d'attente, objets trouvés) et archives au terminus ; `arrival_decor.ts` meuble la salle d'arrivée. La ville et ses arbres restent hors de la bande x 11 → 33.
- **Trains et horloge** : voiture 5 attelée et convois sur un viaduc courbe (`trains.ts`), grande horloge sous le panneau rouge (`big_clock.ts`). Maj pour courir.
- **Cloche** : le premier E montre la procédure de départ (la voix explique), le second sonne.
- **Assise** : le train ne part (gare et dépôt) que le voyageur assis, qui le reste tant que la rame roule. Plus de départ automatique ni de touche R.
- **Indices** : `lettre` et `cle` en plus ; levier : billet, reçu et deux preuves parmi journal, note, valise, lettre ; la consigne n°42 demande la clé des archives.
- **Annonces** façon gare, dont l'arrêt exceptionnel au dépôt et le terminus (nom affiché : `TERMINUS` dans `config.ts`, jamais prononcé).
- **Souvenirs en vraie 3D** (`flashback.ts`, `memory_sets.ts`) : décors sous la gare filmés par une seconde caméra ; ils attendent que le document soit rangé et les voix terminées.
- **Fin** (`finale.ts`, `collapse.ts` supprimé) : plus d'effondrement ; les souvenirs sont rejoués d'affilée, puis la voiture 6 après le choc, le mémorial, le blanc et l'écran final.
- **Accueil** : scène SVG et police d'origine (pas de pixel art), grand titre centré, bouton `Départ` en relief, signaux, bougies et fleurs au premier plan.
- **Jamais de `git commit` ni de `git push`** (demande explicite).

## 2 terdecies. Gare de montagne, départ filmé, tutoriel et plan (remplace les passages contraires ci-dessus)

- **Décor** : petite gare d'un village de montagne abandonné (`village.ts`, `terrain.ts`, `nature.ts`, `station_front.ts`, `halt.ts`), chalet au bout du quai (`chalet.ts`). Plus de verrière ni de grande halle : jamais de décor de gare de grande ville. `city.ts` est supprimé.
- **Ombre qui déambule supprimée** (`stalker.ts`), ainsi que ses apparitions furtives : `tension.ts` ne joue plus que sur le son. Toujours exactement deux jump scares (néon, silhouette du tunnel).
- **Aucun vrai visage ni photo** : affiches, portraits et personnages sont en 3D (`faces.ts`, `posters.ts`, `people.ts`, `people_pose.ts`), raccord avec les mains du joueur. Aucun texte volant dans les souvenirs.
- **Train 8847** : un seul dessin (`rame.ts`) pour le quai et les souvenirs ; toute retouche se fait là. Souvenirs : `memory_stage.ts`, `memory_sets.ts`, `flashback.ts`.
- **Terminus** à l'air libre, nommé `Combe-Noire` (`TERMINUS`, `config.ts`).
- **Accueil et départ** (`title.ts`, `wake.ts`) : accueil filmé dans la vraie scène (plus de scène SVG). `Départ` fait envoler les lettres, la caméra remonte le quai, passe derrière le voyageur et plonge vers sa nuque ; un clignement, première personne. Une touche accélère ; `prefers-reduced-motion` : simple fondu. Pas d'écran de contrôles avant la partie.
- **Tutoriel** (`tutorial.ts`) : 7 gestes appris en jouant, Entrée pour passer.
- **Plan** (`map.ts`) : touche **M** (lettre tapée, pas position physique) ou menu pause ; feuille choisie selon la position, prochaine étape entourée.
- **Pause** (`hud.ts`, `settings.ts`) : Reprendre, Plan, Commandes, sensibilité, volume (gardés dans `localStorage`).
- **Outils de modélisation** : `build_kit.ts` (classe `Kit`), `village_materials.ts`, `luggage.ts`.
- **Voix renommées** : `pensee_chalet`, `pensee_lettre`, `annonce_embarquement`, `annonce_arrivee` (à générer avec `npm run voix`).
- **État à jour et tâches restantes** : `SUIVI.md`. La section 5 ci-dessous décrit une version plus ancienne.

## 2 quaterdecies. Cabine, heure réelle, coupure et déraillement (remplace les passages contraires ci-dessus)

- **Cabine et conducteur** (`cab.ts`) : nez, vitres, conducteur de dos (`roux`). `WAGON.CAB` allonge la voiture de tête ; les arrêts et les barrages en tiennent compte. Même nez dans les souvenirs et la fin.
- **Sièges et casiers** : numéro sur le côté de chaque siège (`createPlates`, `signage.ts`), consignes 31 à 60 toutes identiques. Rien ne désigne la 42 plus qu'une autre.
- **Heure réelle** (`real_time.ts`) : horloges à l'heure du joueur ; la cloche les fait filer vers 23:47 ; tampon `Composté le ...` sur le billet final et l'écran de fin.
- **Matières** (`relief.ts`) : `applyRelief()` après toute construction de décor (déjà appelé par `main.ts`, `getSet`, `getFinalSet`). Tags avec `sprayTag` (`spray.ts`), jamais de texte net sur un mur.
- **Dépôt et tunnel** : `service.ts`. Plus aucun mur devant le train, le portail ni les archives.
- **Personnages** : `bernard` est celle qui a prévenu, et seulement elle (bureau, atelier, mur de photos). Dans la voiture, c'est le contrôleur (`guard`).
- **Coupure** (`blackout.ts`) : une fois, à la première étape ; elle coupe l'annonce en cours (`cutVoices`). Repli dans le tunnel si un document était en main.
- **Fin** (`finale.ts`, `finale_sets.ts`) : plans `ride`, `derail`, `fall`, `face`, sans fondu ni phrase. Voix `fin_jamais`, `fin_partir`, `fin_descendu` traitées par `playHorror` (`samples.ts`). Écran final : `jamais.`, tampon, `Train 8847. En partance.`.
- **Annonce d'accueil** : `annonce_accueil` (« à destination de Combe-Noire »), à régénérer si `TERMINUS` change.
- **Messages de blocage** : « Il doit me manquer quelque chose », sans dire quoi.
- **Performance** : ne jamais changer l'exposition, le contraste ou la chaîne d'effets en jeu sans `quietly()` (`base.ts`) : sinon l'image se fige 0,6 s à chaque réglage.

## 5. État du projet, décisions prises et tâches restantes

*(Mis à jour le 12 décembre 2026. `npx tsc --noEmit` et `npm run build` passent sans erreur ; le build tient dans `build/` avec des chemins relatifs.)*

### 5.1 État : ce qui est en place
- **Parcours complet** : quai à pied (indices, cloche, portes verrouillées), voiture 6 (billet, assise, levier plombé), halte au dépôt (rapport, tableau, post-it, mur de photos, aiguillage), tunnel (silhouette, tags), consigne n°42, billet final, fin dénudée puis `Train 8847. En partance.`.
- **Barème** : rails `Curve3`/`Path3D` + extrusion avec embranchements, wagon et parenting, levier animé et grille, interactions par raycast (E), 24+ décorations sur 8 modèles instanciés, lumières (néons, phares, balise, spot), particules, verrière lointaine, 3 `.glb` animés (`horloge`, `barriere`, `cloche`).
- **Son** : bruitages Web Audio pour la cloche, la porte, le levier et le sac ; voix et sons enregistrés (`public/audio` : 35 fichiers, `public/sons` : 5 fichiers) lus par `samples.ts`, un seul canal de voix, jamais de voix de synthèse du navigateur.
- **UI** : accueil animé, contrôles avant la partie, pause minimale, sous-titres en bas de l'écran (repli seulement), sac (I), flash-backs, réticule.
- **Outils** : `scripts/generer_voix.mjs` (`npm run voix`) génère les voix manquantes avec Fish Audio (modèle gratuit `s2.1-pro-free`) à partir de `.env` (ignoré par git).

### 5.2 Décisions prises (à ne pas remettre en cause sans raison)
- **E seul pour agir** : plus aucune action au clic souris, levier compris (le clic ne sert qu'à capturer la souris). Les écrans affichent « Agir, levier compris : E ».
- **Pas de texte sur une voix enregistrée** : quand un MP3 est joué, aucun sous-titre (on ne connaît pas mot pour mot les fichiers `gare_*`, `train_*` et les cinq premières `pensee_*`). Le texte n'est qu'un repli.
- **Glitch uniquement sur la voix** (`gare_glitch.mp3`) : aucun effet sur l'image.
- **Zones bloquées** : `spawn.zone1`, `spawn.zone2`, `rails.zone3.*` ; le bord du quai est libre entre les deux.
- **Aiguillage du dépôt utile, les autres décoratifs** : le train ne repart du dépôt que levier réglé ; aucun blocage définitif (on peut descendre).
- **Fin dénudée** : tout le décor à moins de 60 m tombe, joueur suspendu (`playerLock.suspended`), ombre spectrale en face à face, blanc, écran final.
- **Zone élargie = rames visibles en plus** (pas de zone supplémentaire à parcourir à pied).
- **Voix générées avec balises** (`[soft]`, `[pause]`, `[long pause]`, `[whispering]`) ; les cinq premières voix et les annonces ne sont jamais régénérées.
- **Secrets** : `.env` jamais commité ni copié dans `build/`.

### 5.3 Tâches restantes
1. ~~Parcours complet~~ : joué de bout en bout dans Chromium (Playwright, téléportations + E) le 12 décembre 2026 : spawn, preuves, cloche, montée, billet, levier, halte, aiguillage, rapport, post-it, photos, tunnel, consigne, billet final, ombre, écran final. Aucune erreur console, capture de la souris OK. Reste à vérifier à la main : fluidité de la marche réelle et de l'effondrement sur GPU réel.
2. **Écouter toutes les voix** : cohérence avec le texte de repli (`gare_voie_fermee`, `gare_glitch`, annonces du train), niveau sonore, effet haut-parleur, balises d'expression bien rendues.
3. **Vérifier les sons longs** : `neon_claque.mp3` est coupé à 2,5 s, `pas_quai.mp3` et `pas_rails.mp3` bouclent ; ajuster si le fichier a un autre rythme.
4. **Compter les lumières par matériau** (≤ 8) après l'ajout du levier d'aiguillage, du mur de photos et des rames (zone `depot`).
5. **Performance de la fin** : l'effondrement anime tous les meshes à moins de 60 m ; mesurer les images par seconde sur une machine modeste et réduire `RADIUS` si besoin.
6. **Relecture des textes** : tirets courts uniquement, fil rouge (`8847`, `Voiture 6`, `Place 42`, `23:47`, 13 mars 2026, 8 novembre 2024) bien présent partout, rien qui dise la mort avant la fin.
7. **Accessibilité** : tester `prefers-reduced-motion` sur l'accueil, les flash-backs et la fin ; tester une fenêtre étroite et basse pour l'écran des contrôles.
8. **Nettoyage possible** : les modules `texture_sample.ts`, `texture_plus.ts`, `torch.ts`, `day_night_cycle.ts` et `door_player_collision.ts` ne sont pas importés par `main.ts` ; les supprimer ou les garder comme référence.

### 5.4 Ajouts de la dernière passe
- Voir §2 undecies. `npx tsc --noEmit` et `npm run build` passent.
- **Non vérifié ici** : les mp3 `voix_femme_freins.mp3`, `voix_enfant_vitesse.mp3` et les voix `pensee_receipt`, `pensee_switchlocked`, `pensee_lockersealed`, `pensee_shadow`, `pensee_knock`, `pensee_glimpse` n'existent pas (pas de clé Fish dans ce conteneur) : lancer `npm run voix` en local avec `.env` renseigné. Le nouveau tracé courbe du tunnel (coque, mur d'arrivée, halte) et le parcours complet n'ont pas été rejoués de bout en bout après les changements ; seule la séquence de fin a été vérifiée en navigateur.
