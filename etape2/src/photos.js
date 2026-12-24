// Photos des contenants (4g-0.14). La fiche du contenant garde l'identifiant et la taille ; l'image (JPEG réduit) est dans le magasin
// « photos », écrite et supprimée dans la même transaction, et jamais chargée avec le profil. Un nouvel identifiant à chaque changement.
import { Tx } from './etat.js';
import { nouvelId } from './ids.js';
import { TAILLE_MAX_PHOTO, TAILLE_MAX_PHOTOS_PROFIL } from './constantes.js';
import { formaterTaille } from './documents.js';

const refus = (code, message) => ({ ok: false, code, message });
export const totalPhotos = (etat) => etat.lister('contenants').reduce((t, c) => t + (c.photo_id ? c.photo_taille || 0 : 0), 0);
export const nombrePhotos = (etat) => etat.lister('contenants', (c) => !!c.photo_id).length;

export function definirPhotoContenant(etat, { id, octets }) {
  const tx = new Tx(etat);
  const c = tx.lire('contenants', id);
  if (!c) return refus('CONTENANT_INCONNU', 'Contenant introuvable.');
  const taille = octets ? octets.byteLength : 0;
  if (!taille) return refus('PHOTO_VIDE', 'Cette photo est vide.');
  if (taille > TAILLE_MAX_PHOTO) return refus('PHOTO_TROP_LOURDE', 'Cette photo reste trop lourde après réduction (' + formaterTaille(taille) + ').');
  const autres = totalPhotos(etat) - (c.photo_id ? c.photo_taille || 0 : 0);
  if (autres + taille > TAILLE_MAX_PHOTOS_PROFIL) return refus('PHOTOS_PLEINES', 'Plus assez de place pour les photos de ce profil (15 Mo au maximum) : retire une autre photo.');
  const photo = nouvelId();
  tx.put('contenants', { ...c, photo_id: photo, photo_taille: taille });
  const fichiers = [{ store: 'photos', op: 'put', rec: { id: photo, profil_id: etat.profilId, mime: 'image/jpeg', octets } }];
  if (c.photo_id) fichiers.push({ store: 'photos', op: 'delete', id: c.photo_id });
  return { ok: true, changements: tx.changements(), fichiers, photo_id: photo };
}

export function retirerPhotoContenant(etat, { id }) {
  const tx = new Tx(etat);
  const c = tx.lire('contenants', id);
  if (!c) return refus('CONTENANT_INCONNU', 'Contenant introuvable.');
  if (!c.photo_id) return refus('SANS_PHOTO', 'Ce contenant n\'a pas de photo.');
  const { photo_id, photo_taille, ...sans } = c;
  tx.put('contenants', sans);
  return { ok: true, changements: tx.changements(), fichiers: [{ store: 'photos', op: 'delete', id: photo_id }] };
}
