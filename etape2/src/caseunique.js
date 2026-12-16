// Grosses quantités en case unique (lot 4e-0.2, décision du 15/12) : une ligne se coche d'un seul appui (tout ou rien) quand
//  - son unité est g, ml ou L (toujours), ou
//  - son unité est « unité » ou « paire » et sa quantité TOTALE dépasse 20 (le seuil se juge sur la ligne entière, pas sur un placement).
// Une ligne en case unique compte pour 1 article dans les progressions et les compteurs ; la réservation de stock, la clôture et les
// manques prévisionnels gardent la quantité réelle (rien ne change dans leurs calculs). Rien n'est stocké : le mode se déduit de l'unité et de la quantité.
export const SEUIL_CASE_UNIQUE = 20;
const TOUJOURS = new Set(['g', 'ml', 'L']);

export function caseUnique(unite, quantiteLigne) {
  if (TOUJOURS.has(unite)) return true;
  return (unite === 'unité' || unite === 'paire') && quantiteLigne > SEUIL_CASE_UNIQUE;
}

// Unités de comptage d'un placement (contenant ou « Hors contenant »).
export function unitesPlacement(unite, quantiteLigne, p) {
  const q = p.quantite; const c = p.quantite_cochee || 0; const ch = p.quantite_chargee || 0;
  if (caseUnique(unite, quantiteLigne)) return { requis: 1, coche: c >= q ? 1 : 0, charge: ch >= q ? 1 : 0 };
  return { requis: q, coche: c, charge: Math.min(ch, q) };
}

// Unités de comptage d'une ligne entière (tous ses placements) : progression et totaux de groupe.
export function unitesLigne(unite, quantiteLigne, placements) {
  const c = placements.reduce((n, p) => n + (p.quantite_cochee || 0), 0);
  if (caseUnique(unite, quantiteLigne)) return { requis: 1, coche: c >= quantiteLigne ? 1 : 0 };
  return { requis: quantiteLigne, coche: c };
}

// Valeur suivante d'un appui : exemplaire par exemplaire, puis retour à 0 ; en case unique : tout ou rien.
export function prochaineValeur(courant, quantite, enCaseUnique) {
  if (courant >= quantite) return 0;
  return enCaseUnique ? quantite : courant + 1;
}
