// Repère visuel d'un élément qu'on vient de créer (article, contenant) dans une longue liste (étape 4c-3e) :
// on fait défiler jusqu'à lui et on le surligne quelques secondes. `outils.defiler` et `outils.dureeRepere` sont injectables pour les tests.
export function reperer(noeud, outils) {
  if (!noeud) return;
  const duree = (outils && outils.dureeRepere) || 2500;
  noeud.classList.add('repere');
  const defiler = (outils && outils.defiler) || ((n) => { if (typeof n.scrollIntoView === 'function') { try { n.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) { n.scrollIntoView(); } } });
  try { defiler(noeud); } catch (_) { /* le défilement est un confort : jamais bloquant */ }
  setTimeout(() => noeud.classList.remove('repere'), duree);
}
// Planifie le repère après l'insertion dans la page (le noeud n'est pas encore attaché au moment où la liste est construite).
export const planifierRepere = (noeud, outils) => setTimeout(() => reperer(noeud, outils), 30);

// Plusieurs éléments d'un coup (étape 4c-3f) : tous surlignés, l'écran est centré sur le premier. Même règles que `reperer`.
export function repererPlusieurs(noeuds, outils) {
  const liste = (noeuds || []).filter(Boolean);
  if (!liste.length) return;
  const duree = (outils && outils.dureeRepere) || 2500;
  for (const n of liste) n.classList.add('repere');
  const defiler = (outils && outils.defiler) || ((n) => { if (typeof n.scrollIntoView === 'function') { try { n.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) { n.scrollIntoView(); } } });
  try { defiler(liste[0]); } catch (_) { /* le défilement est un confort : jamais bloquant */ }
  setTimeout(() => { for (const n of liste) n.classList.remove('repere'); }, duree);
}
export const planifierReperes = (noeuds, outils) => setTimeout(() => repererPlusieurs(noeuds, outils), 30);
