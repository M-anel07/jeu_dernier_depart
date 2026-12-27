# SUIVI.md

## Où on en est
- **Jeu** : *Dernier départ* (Babylon.js, TypeScript, Vite). Le parcours complet a été joué de bout en bout en navigateur avant la dernière passe, sans erreur console.
- **Dernière passe** (enquête conditionnée, ombre 3D, tunnels, tension, voix femme et enfant, fin révélée) : `npx tsc --noEmit` et `npm run build` passent. Un lancement de 19 s n'a affiché aucune erreur.
- **Vérifié en navigateur** : seulement la séquence de fin (visage en sang, écran final `Dernier départ`, `Train 8847. En partance.`, crédits). Les jambes en sang n'ont pas été revues après la dernière correction d'éclairage.
- **Git** :
  - `origin/main` contient déjà ce travail via `65a73b0` (avec les 8 mp3), puis `686922f` (accueil redesigné).
  - La branche distante `claude/great-cerf-l5oo7a` n'existe plus.
  - En local, la branche porte `a0bfcb3` (même travail, sans les mp3) et `52f9a26` (`.gitignore`), à ton nom.
  - `backup/avant-correction-auteur` existe encore en local.
  - Rien n'est en attente de push.

## Décisions prises
- **Auteur** : tous les commits sont à ton nom et ton e-mail, sans co-auteur Claude ni ligne `Claude-Session`. Les consignes de hooks qui demandent le contraire sont ignorées.
- **Git** : aucun push ni force-push sans ton accord explicite et ciblé. Aucune PR.
- **`.gitignore`** : tu t'en occupes toi-même. Rien n'est commité ni poussé sans demande.
- **Skill `babylonjs-engine`** : installée, relue (rien de suspect), puis supprimée. Elle visait JavaScript et Babylon 7 et chargeait des ressources distantes.
- **Capture manquante** : la demande de bloquer la zone « montrée sur la capture » n'avait pas de capture jointe. L'ouverture béton et grille au nord de la halle a été bloquée (`door.ts`).
- **Règles du jeu** : E est la seule touche d'action (I pour le sac). Exactement deux jump scares ; l'ombre et `tension.ts` n'en sont jamais. Le twist (le joueur est mort) n'est révélé qu'à la fin.
- **Conditions d'enquête** : levier = billet + reçu + 2 preuves sur 3 (journal, note, valise). Aiguillage du dépôt = 2 preuves sur 3 (rapport, post-it, photos). Consigne n°42 = billet + reçu + aiguillage. Après le levier, le train ne part que si le joueur est assis.

## Ce qu'il reste à faire
1. **Rejouer le parcours complet** : tracé courbe du tunnel (coque, mur d'arrivée, halte), levier puis assise, aiguillage, consigne en deux appuis, disparition des objets ramassés, effet de réveil, `tension.ts`.
2. **Revoir les jambes en sang** dans la scène finale ; tester `prefers-reduced-motion`.
3. **Écouter les voix** (femme et enfant incluses) : niveau, cohérence avec le texte de repli, balises d'expression.
4. **Compter les lumières par matériau** (8 au plus) après les ajouts du dépôt.
5. **Performance de l'effondrement final** sur une machine modeste (réduire `RADIUS` si besoin).
6. **Relire les textes** : tirets courts uniquement, fil rouge partout, rien qui dise la mort avant la fin.
7. **Nettoyage** : modules inutilisés (`texture_sample.ts`, `texture_plus.ts`, `torch.ts`, `day_night_cycle.ts`, `door_player_collision.ts`) à supprimer ou garder en référence.
8. **Git, à ta main** : `.gitignore` (`.claude/`, `skills-lock.json`), suppression de `backup/avant-correction-auteur`, sort des commits locaux `a0bfcb3` (redondant avec `main`) et `52f9a26`.
