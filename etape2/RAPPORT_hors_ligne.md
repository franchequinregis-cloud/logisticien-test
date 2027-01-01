# 4g-0.91 : sans réseau, installation, mise à jour (01/01/2027, « go » 12 h 00)

- `sw.js` : copie de 173 fichiers, contrôlés par empreinte ; un envoi incomplet est refusé en entier.
- `construire-sw.js` : à lancer à chaque livraison (un test échoue sinon).
- Manifeste, icônes (`images/app/`), fond #012D54 (point 20). Aucun écran de lancement ajouté dans l'application.
- Bandeau « Nouvelle version prête » sur l'Accueil (maquette validée), `src/miseajour.js`.
- `secours/sw.js` : à la place de `sw.js` seulement en cas de problème.
- Base inchangée (version 3, sauvegarde au format 6, base de test).

## Vérifié
- 1229 tests, 0 échec.
- Chrome (ordinateur, serveur local) : hors ligne (173 fichiers), envoi incomplet refusé, bandeau, appui, profil conservé, nouvelle version hors ligne.
- Fichiers en ligne non modifiés : identiques (165).

## Constaté
Application fermée complètement sans appuyer : la nouvelle version est active à la réouverture (comportement du navigateur).

## Non vérifié
realme, installation réelle, Windows et Edge.

## Impacts écrans
Accueil : bandeau de mise à jour. Icône d'application et fond de lancement.
