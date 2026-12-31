# 4g-0.82 : guide et contenant

- Défaut trouvé par le testeur : un contenant ajouté comptait parmi les deux articles, sans pouvoir être coché.
- `src/guide.js` : seuls les articles qui se cochent comptent ; consigne « Un contenant ne se coche pas. ».
- `ui/guide-ui.js` : le résultat de recherche entouré n'est jamais un contenant.
- Test ajouté dans `tests/guide-aide.test.js`. Non vérifié : realme.
