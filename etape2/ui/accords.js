// Accords des compteurs « cochés » (étape 4c-3a, demande de Régis du 07/12) : 0 et 1 au singulier, 2 et plus au pluriel.
// « 0/1 coché », « 1/3 coché », « 2/3 cochés » ; « 0 article coché sur 5 », « 3 articles cochés sur 5 ».
export const accordCoche = (n) => (n > 1 ? 'cochés' : 'coché');
export const texteExemplaires = (cochees, quantite) => cochees + '/' + quantite + ' ' + accordCoche(cochees);
export const texteArticlesCoches = (coche, requis) => coche + ' article' + (coche > 1 ? 's' : '') + ' ' + accordCoche(coche) + ' sur ' + requis;
