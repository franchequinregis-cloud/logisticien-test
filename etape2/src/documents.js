// Documents d'un évènement (4g-2) : PDF, images, GPX. La fiche (nom, type, taille) est dans « documents » ; le contenu est dans le magasin
// « fichiers », écrit et supprimé dans la même transaction, et jamais chargé en mémoire avec le profil.
import { Tx } from './etat.js';
import { nouvelId, maintenant } from './ids.js';
import { TAILLE_MAX_DOCUMENT, TAILLE_MAX_DOCUMENTS_PROFIL } from './constantes.js';

const refus = (code, message) => ({ ok: false, code, message });
const EXTENSIONS = { pdf: ['pdf', 'application/pdf'], gpx: ['gpx', 'application/gpx+xml'], jpg: ['image', 'image/jpeg'], jpeg: ['image', 'image/jpeg'],
  png: ['image', 'image/png'], webp: ['image', 'image/webp'], gif: ['image', 'image/gif'], heic: ['image', 'image/heic'], heif: ['image', 'image/heif'] };
export const NOMS_TYPES = { pdf: 'PDF', image: 'Image', gpx: 'GPX' };
const APERCU = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']); // formats que Chrome sait afficher

// Le type est déduit de l'extension (Android ne connaît pas toujours les .gpx) ; à défaut, du type annoncé par le téléphone.
export function typeDeFichier(nom, mime) {
  const ext = String(nom || '').toLowerCase().split('.').pop();
  const trouve = String(nom || '').includes('.') && EXTENSIONS[ext] ? EXTENSIONS[ext] : Object.values(EXTENSIONS).find((x) => x[1] === mime);
  return trouve ? { type: trouve[0], mime: trouve[1] } : null;
}
export const affichable = (d) => APERCU.has(d.mime);
export function formaterTaille(o) {
  if (o < 1024) return o + ' o';
  if (o < 1024 * 1024) return Math.round(o / 1024) + ' Ko';
  return (o / 1024 / 1024).toFixed(1).replace('.', ',') + ' Mo';
}
export const totalDocuments = (etat) => etat.lister('documents').reduce((t, d) => t + (d.taille || 0), 0);
export const documentsDEvenement = (etat, id) => etat.lister('documents', (d) => d.evenement_id === id)
  .sort((a, b) => String(a.ajoute_le).localeCompare(String(b.ajoute_le)) || a.nom.localeCompare(b.nom, 'fr'));

// Contrôle avant lecture du fichier (évite de charger en mémoire un fichier de toute façon refusé).
export function controlerFichier(etat, { nom, mime, taille }) {
  if (!typeDeFichier(nom, mime)) return refus('TYPE_REFUSE', 'Seuls les PDF, les images et les fichiers GPX sont acceptés.');
  if (!(taille > 0)) return refus('FICHIER_VIDE', 'Ce fichier est vide.');
  if (taille > TAILLE_MAX_DOCUMENT) return refus('TROP_GROS', 'Fichier trop lourd (' + formaterTaille(taille) + ') : 10 Mo au maximum.');
  const reste = TAILLE_MAX_DOCUMENTS_PROFIL - totalDocuments(etat);
  if (taille > reste) return refus('PROFIL_PLEIN', 'Plus assez de place pour ce profil : il reste ' + formaterTaille(Math.max(0, reste)) + ' sur 15 Mo.');
  return { ok: true };
}

export function ajouterDocument(etat, { evenement_id, nom, mime, octets, date }) {
  const pid = etat.profilId;
  const e = etat.lire('evenements', evenement_id);
  if (!e) return refus('INTROUVABLE', 'Évènement introuvable.');
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet évènement n\'est plus modifiable.');
  const c = controlerFichier(etat, { nom, mime, taille: octets ? octets.byteLength : 0 });
  if (!c.ok) return c;
  const t = typeDeFichier(nom, mime);
  const tx = new Tx(etat);
  const d = tx.put('documents', { id: nouvelId(), profil_id: pid, evenement_id, nom: String(nom).trim().slice(-200), type: t.type, mime: t.mime,
    taille: octets.byteLength, ajoute_le: date || maintenant() });
  return { ok: true, changements: tx.changements(), fichiers: [{ store: 'fichiers', op: 'put', rec: { id: d.id, profil_id: pid, octets } }], document_id: d.id };
}

// La suppression reste possible sur un évènement terminé ou annulé (validé le 22/12) : c'est le seul moyen de libérer la place.
export function supprimerDocument(etat, { document_id }) {
  if (!etat.lire('documents', document_id)) return refus('INTROUVABLE', 'Document introuvable.');
  const tx = new Tx(etat);
  tx.delete('documents', document_id);
  return { ok: true, changements: tx.changements(), fichiers: [{ store: 'fichiers', op: 'delete', id: document_id }] };
}
