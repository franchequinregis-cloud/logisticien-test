// Statut d'un évènement en quatre temps (4d-2) : pastille colorée et texte du chargement. Le statut est calculé (src/chargement.js), jamais stocké.
import { STATUT_EVENEMENT as S } from '../src/chargement.js';
import { texteElementsCharges } from './accords.js';

export const LIBELLE_STATUT = { [S.A_PREPARER]: 'À préparer', [S.EN_COURS]: 'En cours', [S.A_CHARGER]: 'À charger', [S.PRET]: 'Prêt' };
const CLASSE_STATUT = { [S.A_PREPARER]: 'st-a-preparer', [S.EN_COURS]: 'st-en-cours', [S.A_CHARGER]: 'st-a-charger', [S.PRET]: 'st-pret' };
export const badgeStatut = (el, statut, id) => el('span', { class: 'badge ' + CLASSE_STATUT[statut], 'data-id': id }, LIBELLE_STATUT[statut]);
// Texte du chargement, affiché seulement quand il a un sens : check-list à 100 % (À charger, Prêt) ou dès qu'un élément est chargé.
export function texteChargementStatut(st) {
  if (!st.total_a_charger) return null;
  if (st.statut !== S.A_CHARGER && st.statut !== S.PRET && !st.charges) return null;
  return texteElementsCharges(st.charges, st.total_a_charger) + ' (' + Math.round((st.charges / st.total_a_charger) * 100) + ' %)';
}
