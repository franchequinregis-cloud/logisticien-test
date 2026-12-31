# 4g-0.75 : article sans groupe dans un modèle (30/12/2026)
Cause : l'éditeur n'offrait « Ajouter un article » que dans un groupe, alors que le modèle accepte « Hors groupe ».
Modifiés : ui/modeles-edition-ui.js, ui/modeles-ui.js, ui/guide-ui.js, ui/aide-ui.js, index.html, app.js.
Tests : 1200 avant, 1201 après. Chrome 360 et 412 : parcours vérifié, sans débordement. Non vérifié : realme, clavier réel.
La fiche d'un modèle compte « Hors groupe de matériel » comme « 1 groupe » (affichage antérieur, non modifié).
