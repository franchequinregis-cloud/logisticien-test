// Préférences d'un profil et rappel discret de sauvegarde (validé le 28/11 : plus de 30 jours).
import { Tx } from './etat.js';
import { maintenant } from './ids.js';
import { JOURS_RAPPEL_SAUVEGARDE } from './constantes.js';

const DEFAUT = { aide_discrete: true, recents: [], derniere_sauvegarde: null };
const JOUR = 86400000;

export function lirePrefs(etat) {
  const r = etat.lire('preferences', etat.profilId);
  return { ...DEFAUT, recents: [], ...(r || {}) };
}
function ecrirePrefs(etat, patch) {
  if (!etat.profilId) throw new Error('Aucun profil actif');
  const tx = new Tx(etat);
  const cur = lirePrefs(etat);
  tx.put('preferences', { ...cur, ...patch, id: etat.profilId, profil_id: etat.profilId });
  return { ok: true, changements: tx.changements() };
}
export function definirAide(etat, { active }) { return ecrirePrefs(etat, { aide_discrete: !!active }); }
export function marquerSauvegarde(etat, { date } = {}) { return ecrirePrefs(etat, { derniere_sauvegarde: date || maintenant() }); }

// Référence = dernière sauvegarde, sinon création du profil. Rappel si l'écart dépasse 30 jours.
export function rappelSauvegarde(etat, { maintenantIso } = {}) {
  const prefs = lirePrefs(etat);
  const profil = etat.lire('profils', etat.profilId);
  const ref = prefs.derniere_sauvegarde || (profil && profil.cree_le) || null;
  if (!ref) return { afficher: false, jamais: !prefs.derniere_sauvegarde, jours: null };
  const jours = Math.floor((Date.parse(maintenantIso || maintenant()) - Date.parse(ref)) / JOUR);
  return { afficher: jours > JOURS_RAPPEL_SAUVEGARDE, jamais: !prefs.derniere_sauvegarde, jours };
}
