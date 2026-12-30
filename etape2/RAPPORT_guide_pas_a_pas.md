# 4g-0.74 : guide pas à pas (30/12/2026)

## Principe
L'étape se déduit des données du profil (src/guide.js, sans écriture). Aucun bouton « C'est fait ».
État par profil dans « meta » (guide_<profil>) : éléments présents au lancement, identifiants des éléments créés pour l'essai.

## Fichiers
Nouveaux : src/guide.js, ui/guide-ui.js. Modifiés : ui/app-ui.js, ui/aide-ui.js, ui/evenements-ui.js, index.html, app.js,
tests/guide-aide.test.js, LISEZ-MOI.txt.

## Vérifié
- Tests : 1198 avant, 1200 après, 0 échec.
- Chrome 360×800 et 412×915 : parcours réel des 9 étapes, pas de débordement horizontal ; seule erreur : /favicon.ico (déjà là).
- Deux défauts trouvés dans Chrome puis corrigés : bandeau qui avalait l'appui après une saisie ; sac replié après « M'y emmener ».
- Non vérifié : realme, Windows/Edge, hors ligne, clavier réel. Pas de relecture par un tiers.

## Limites
- Pas de « Effacer l'essai » (envoi suivant).
- Après restauration d'une sauvegarde pendant le guide, il peut revenir à une étape antérieure.
- Recommencer n'est proposé que s'il ne reste aucun élément d'essai.
- Étape 5 : la quantité « changée » est comparée à celle du modèle.
