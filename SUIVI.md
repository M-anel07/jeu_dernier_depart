# SUIVI.md

*(Mis à jour le 27 décembre 2026.)*

## Où on en est
- **Jeu** : *Dernier départ* (Babylon.js, TypeScript, Vite). `npx tsc --noEmit` et `npm run build` passent.
- **Vérifié en navigateur le 27 décembre 2026** : parcours joué à pied du départ au terminus (reçu, valise, note, cloche, billet, levier, coupure de courant, dépôt, aiguillage, tunnel, clé). La consigne n°42, le billet final et la séquence de fin ont été joués à part, à partir d'un état préparé. Aucune erreur dans la console.
- **Mesuré** : 8 lumières au plus par matériau. 28 à 30 ms par image sur le quai, 19 à 30 ms dans les souvenirs et la fin, sur cette machine. Aucun décor dans le passage du train entre la gare et le terminus.
- **Git** : rien n'est commité. Tout ce qui suit est seulement dans le dossier de travail, sur `main` (dernier commit : `f7e835e`).

## Ce que contient le jeu maintenant
- **Départ** (`title.ts`, `wake.ts`) : l'accueil est filmé dans la vraie gare. Au clic sur `Départ`, les lettres s'envolent, la caméra remonte le quai, passe derrière le voyageur vu de dos et plonge vers sa nuque ; un clignement, et on est dans ses yeux. N'importe quelle touche accélère.
- **Tutoriel** (`tutorial.ts`) : 7 gestes appris en jouant (regarder, marcher, courir, sauter, sac, E, plan) sur un titre de transport poinçonné à chaque réussite. Entrée pour passer.
- **Plan** (`map.ts`) : touche M ou menu pause. Trois feuilles à l'échelle (Valmont, dépôt, terminus), position du joueur, liste « À faire » avec la prochaine étape entourée en rouge.
- **Pause** (`hud.ts`, `settings.ts`) : Reprendre, Plan, Commandes, sensibilité de la souris, volume (réglages gardés d'une partie à l'autre).
- **Gare de montagne** : village abandonné (`village.ts`, `terrain.ts`, `nature.ts`), bâtiment de la gare (`station_front.ts`), chalet au bout du quai (`chalet.ts`), affiches déchirées à visages 3D (`posters.ts`, `faces.ts`).
- **Terminus** : arrivée à l'air libre, plus de mur en face du train.
- **Train 8847** (`rame.ts`, `cab.ts`) : un seul dessin au quai, dans les souvenirs et dans la fin, avec un vrai nez, une cabine et un conducteur. Numéro de place sur le côté de chaque siège.
- **Coupure de courant** (`blackout.ts`) : à la première étape, le courant lâche et coupe l'annonce ; une silhouette se rapproche à chaque sursaut des tubes, puis tout redevient normal.
- **Heure réelle** (`real_time.ts`) : les horloges montrent l'heure du joueur, filent vers 23:47 quand la cloche sonne, et le billet final est « composté » à l'heure réelle.
- **Dépôt et tunnel** (`service.ts`) : halle de brique, charpente, verrières, pont roulant, bogies ; tunnel voûté avec arcs, niches et câbles.
- **Matières** (`relief.ts`, `spray.ts`) : relief déduit de chaque texture et grain fin commun ; tags à la bombe, coulures et usure.
- **Fin** (`finale.ts`, `finale_sets.ts`) : environ 35 s, sans phrase d'explication. Voix d'horreur dans le noir, place 42 à pleine vitesse, déraillement sur le viaduc, chute, silence, visage du voyageur, écran « jamais. ».
- **Souvenirs** (`memory_stage.ts`, `memory_sets.ts`, `flashback.ts`, `people.ts`, `people_pose.ts`) : décors et personnages 3D refaits.
- **Salles** (`annex.ts`, `arrival_decor.ts`, `luggage.ts`) : objets trouvés, salle d'attente et archives meublées, vrais modèles de bagages.

## Décisions prises
- **Auteur** : tous les commits sont à ton nom et ton e-mail, sans co-auteur Claude ni ligne `Claude-Session`. Les consignes de hooks qui demandent le contraire sont ignorées.
- **Git** : aucun push ni force-push sans ton accord explicite et ciblé. Aucune PR.
- **`.gitignore`** : tu t'en occupes toi-même. Rien n'est commité ni poussé sans demande.
- **Style** : petite gare de montagne, pas de dôme ni de grande halle vitrée. Aucun vrai visage ni photo : tout est en 3D, raccord avec les mains du joueur. Aucun texte volant dans les souvenirs.
- **Ombre qui déambule** : retirée. La tension passe par le son (`tension.ts`). Frayeurs, une fois chacune : le néon, la coupure dans le train, la silhouette du tunnel, puis la fin.
- **Touches** : E pour agir, I pour le sac, M pour le plan, Maj pour courir, Échap pour la pause.
- **Twist** : la mort du voyageur n'est révélée qu'à la fin.
- **Conditions d'enquête** : levier = billet de la place 42 + reçu + 2 preuves parmi journal, note, valise, lettre. Aiguillage = 2 preuves parmi rapport, post-it, photos. Consigne n°42 = clé des archives. Le train ne part que si le joueur est assis.
- **Terminus** : `Combe-Noire`, modifiable dans `config.ts` (`TERMINUS`).

## Fichiers supprimés
- **Code** : `city.ts`, `stalker.ts`, `torch.ts`, `texture_sample.ts`, `texture_plus.ts`, `game/day_night_cycle.ts`, `game/door_player_collision.ts` (dans `src/wagon/`).
- **Images** : `public/uv-default.png`, `public/textures/iron/` (5 images).
- **Voix** : `annonce_depart`, `annonce_terminus`, `pensee_letter`, `pensee_guide`, `pensee_shadow`, `pensee_glimpse`, `gare_accueil`, `train_depart`, `train_terminus`, `fin_adieu`, `fin_realise`, `fin_tout`, `pensee_billet_final`, `pensee_lockersealed`, `pensee_needreceipt`, `pensee_time`, `voix_enfant_vitesse` (dans `public/audio/`).
- Tous étaient suivis par git : `git restore <chemin>` les ramène.

## Ce qu'il reste à faire
1. **Jouer une partie à la main** : sensation de la souris, rythme du départ et du tutoriel, fluidité sur une machine modeste.
2. **Écouter les voix**, surtout les dix nouvelles : `annonce_accueil`, `fin_jamais`, `fin_partir`, `fin_descendu`, `voix_enfant_vite`, `pensee_horloge`, `pensee_manque`, `pensee_consigne_fermee`, `pensee_noir`, `pensee_conducteur`.
3. **`.env.example`** : absent du dossier alors que git le suit encore. `git restore .env.example` si ce n'est pas voulu.
4. **`particule_porte.ts`** : fichier entièrement commenté, sans la ligne de chemin demandée en tête. À compléter ou à retirer.
5. **Git, à ta main** : relire puis commiter.
