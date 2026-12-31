# 4g-0.85 : « Effacer l'essai », appui long, bouton « ? »

- src/guide.js : liste des éléments créés par le guide, tenue d'un parcours à l'autre ; parcours 3 à 23 gestes (appui long, recocher).
- ui/guide-ui.js : confirmation avec cases à cocher ; suppression par les opérations existantes (annuler puis supprimer l'événement, modèle, contenant) ; bilan. Le guide n'attribue plus rien une fois un parcours terminé.
- Un contenant utilisé dans un autre événement est conservé, avec le message de l'application.
- index.html : .entete-droite passe au-dessus du bloc titre (z-index 3). Défaut présent avant ce lot.
- 1212 tests. Chrome 360 et 412 : parcours, effacement par la bulle et par le volet « ? » ; « ? » touchable sur 12 écrans.
- Non testé automatiquement : le cas du contenant conservé. Non vérifié : realme, Windows/Edge, hors ligne.
