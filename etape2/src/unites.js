// Règle validée le 29/11 : un article compté en « unité » ou en « paire » se saisit en nombre entier ;
// g, ml, L (et toute autre unité) acceptent les décimaux.
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export function uniteEntiere(unite) { const u = norm(unite); return u === 'unite' || u === 'paire'; }
