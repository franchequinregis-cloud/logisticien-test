# 4g-0.84 : parcours 3 du guide

- src/guide.js : parcours 3 (21 gestes), choix de l'événement d'essai encore neuf, sac d'essai ; texte du geste 16 du parcours 2.
- ui/guide-ui.js : 3e bouton dans l'Aide, « Parcours 3 » à la fin du 2, renvoi au 2 sans événement utilisable.
- Écart avec le texte validé (22 gestes) : « Préparation par contenant » est la vue par défaut, ce geste est retiré (il ne réapparaît que si une autre vue est ouverte). Geste 5 : « Touche « Choisir… », puis sélectionne... ».
- Tests : 2 ajoutés. Parcours rejoué dans Chrome 360 et 412, les 21 halos hors de la bulle, aucune erreur.
- Non vérifié : realme, clavier et listes réels, Windows/Edge, hors ligne.
