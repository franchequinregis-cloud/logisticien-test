// Clôture simple d'un évènement (étape 4e-1) : aperçu de ce que la clôture fera au stock. Lecture seule ; l'écriture est Ops.cloturerEvenement.
// Les consommations proposées sont les quantités cochées de chaque consommable (C.proposerConsommations), modifiables avant confirmation.
import * as C from './calculs.js';
import { uniteEntiere } from './unites.js';

// consommations : [{ ref, quantite }]. Renvoie une ligne par consommation avec le stock avant / après, comme la clôture le déduira
// (jamais sous 0 ; aucune déduction si le stock est non renseigné).
export function apercuCloture(vue, consommations) {
  return consommations.map((x) => {
    const a = vue.article(x.ref);
    const inv = C.trouverInventaire(vue, x.ref);
    const avant = inv ? inv.stock_reel : null;
    const unite = a ? a.unite : '';
    const apres = avant === null || x.quantite === 0 ? avant : Math.max(0, Math.round((avant - x.quantite) * 1e6) / 1e6);
    let note = null;
    if (avant === null && x.quantite > 0) note = 'Stock non renseigné : aucune déduction.';
    else if (avant !== null && x.quantite > avant) note = 'Le stock ne descendra pas sous 0.';
    return { ref: x.ref, nom: a ? a.nom : '', unite, quantite: x.quantite, stock_avant: avant, stock_apres: apres, deduit: avant === null ? 0 : avant - apres, entier: uniteEntiere(unite), note };
  });
}
