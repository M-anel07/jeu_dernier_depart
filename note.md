
### Les particules

## Cycle de vie

- Une particule naît, vit, puis meurt.
- On peut lui donner une intensité de 1 au début et de 0 à la fin pour qu'elle disparaisse.
- On lui donne une couleur au début et une autre à la fin pour qu'elle change de couleur.
- Elle possède une intensité, une couleur et une taille.

## Clignotement

- Pour faire clignoter une particule, on utilise une sinusoïde.
- On fait varier son intensité en suivant une courbe sinusoïdale.
- L'intensité varie, par exemple, de 0 à 0,25, puis à 0,75, avant de redescendre et de remonter. La variation se poursuit jusqu'à 1, où le clignotement s'arrête.
- On répète cette variation en boucle pour que le clignotement continue.
- On peut également lui donner une durée.



Exo 

créer des particules sur la porte quand elle s'ouvre
soit poussière sois étincelles qui se lance à l'ouverture et s'arrête quand la porte est fermé 
commenté le code pour expliqué ce que on fait 
et un minimum logique 


Élément	Points
Particules de poussière	1
Particules d'étincelles	1
Particules de fumée	2
Particules des deux côtés	1
Code commenté	2
Code propre et logique	2



Modéliser un levier (constuire inteeligemet)
forme que on veut un socle, un macnche, une poignet 
objectuf quand on regarde le levier il se passe rien mais si on est dans la zone de collision le levier est en surbrillance
quand on clik dessus la porte s'ouvre 
et quand on est à mi chemin de l'annimation la led passe en vert ou rouge
possible de mettre une animationn en fonction de la progression 
pas dedanns ni surbrillance ni clicker dessus 

Mis à part le fait de changer la couleur tout le reste est vu en cour, dans le code et autre 
déduction et logique...

## Modélisation d’un levier

### Composition

Le levier doit être composé de :

- un socle ;
- un manche ;
- une poignée ;
- une LED indiquant son état.

### Fonctionnement

- Lorsque le joueur regarde le levier, aucune interaction n’est affichée.
- Lorsque le joueur entre dans la zone de collision, le levier est mis en surbrillance.
- Lorsque le joueur clique sur le levier, l’animation d’ouverture de la porte se déclenche.
- À mi-chemin de l’animation, la LED change de couleur pour indiquer l’état de la porte :
	- vert lorsque la porte est ouverte ;
	- rouge lorsqu’elle est fermée.
- Une animation du levier peut être synchronisée avec la progression de l’ouverture de la porte.
- Le levier ne doit pas être interactif lorsque le joueur n’est pas dans sa zone de collision.

### Logique d’interaction

En dehors de la zone de collision, le levier n’est ni en surbrillance ni cliquable. Une fois
le joueur dans cette zone, il devient interactif. Le clic lance l’animation de la porte et
la progression de cette animation permet de modifier l’état de la LED.

À l’exception du changement de couleur de la LED, les notions nécessaires à cette
interaction seront vues en cours, notamment dans le code et la mise en place de la logique.