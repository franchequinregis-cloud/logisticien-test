// Photos des contenants (4g-0.14), des variantes d'articles (4g-0.18), des évènements (4g-0.22) et des modèles personnels (4g-0.24). La fiche garde l'identifiant et la taille ; l'image (JPEG réduit) est dans le magasin
// « photos », écrite et supprimée dans la même transaction, et jamais chargée avec le profil. Un nouvel identifiant à chaque changement.
import { Tx } from './etat.js';
import { nouvelId } from './ids.js';
import { TAILLE_MAX_PHOTO, TAILLE_MAX_PHOTOS_PROFIL } from './constantes.js';
import { formaterTaille } from './documents.js';

const refus = (code, message) => ({ ok: false, code, message });
// Toutes les fiches qui peuvent porter une photo : la limite du profil est commune.
const porteurs = (etat) => [...etat.lister('contenants'), ...etat.lister('articles_perso'), ...etat.lister('evenements'), ...etat.lister('modeles_perso')].filter((x) => x.photo_id);
export const totalPhotos = (etat) => porteurs(etat).reduce((t, x) => t + (x.photo_taille || 0), 0);
export const nombrePhotos = (etat) => porteurs(etat).length;

function definir(etat, tx, store, c, octets) {
  const taille = octets ? octets.byteLength : 0;
  if (!taille) return refus('PHOTO_VIDE', 'Cette photo est vide.');
  if (taille > TAILLE_MAX_PHOTO) return refus('PHOTO_TROP_LOURDE', 'Cette photo reste trop lourde après réduction (' + formaterTaille(taille) + ').');
  const autres = totalPhotos(etat) - (c.photo_id ? c.photo_taille || 0 : 0);
  if (autres + taille > TAILLE_MAX_PHOTOS_PROFIL) return refus('PHOTOS_PLEINES', 'Plus assez de place pour les photos de ce profil (15 Mo au maximum) : retire une autre photo.');
  const photo = nouvelId();
  tx.put(store, { ...c, photo_id: photo, photo_taille: taille });
  const fichiers = [{ store: 'photos', op: 'put', rec: { id: photo, profil_id: etat.profilId, mime: 'image/jpeg', octets } }];
  if (c.photo_id) fichiers.push({ store: 'photos', op: 'delete', id: c.photo_id });
  return { ok: true, changements: tx.changements(), fichiers, photo_id: photo };
}

function retirer(tx, store, c) {
  const { photo_id, photo_taille, ...sans } = c;
  tx.put(store, sans);
  return { ok: true, changements: tx.changements(), fichiers: [{ store: 'photos', op: 'delete', id: photo_id }] };
}

export function definirPhotoContenant(etat, { id, octets }) {
  const tx = new Tx(etat);
  const c = tx.lire('contenants', id);
  if (!c) return refus('CONTENANT_INCONNU', 'Contenant introuvable.');
  return definir(etat, tx, 'contenants', c, octets);
}
export function retirerPhotoContenant(etat, { id }) {
  const tx = new Tx(etat);
  const c = tx.lire('contenants', id);
  if (!c) return refus('CONTENANT_INCONNU', 'Contenant introuvable.');
  if (!c.photo_id) return refus('SANS_PHOTO', 'Ce contenant n\'a pas de photo.');
  return retirer(tx, 'contenants', c);
}

// Variante seulement (décision du 24/12) : un article personnel sans « variante_de » n'a pas de photo.
export function definirPhotoVariante(etat, { id, octets }) {
  const tx = new Tx(etat);
  const a = tx.lire('articles_perso', id);
  if (!a || !a.variante_de) return refus('VARIANTE_INCONNUE', 'Variante introuvable.');
  return definir(etat, tx, 'articles_perso', a, octets);
}
export function retirerPhotoVariante(etat, { id }) {
  const tx = new Tx(etat);
  const a = tx.lire('articles_perso', id);
  if (!a || !a.variante_de) return refus('VARIANTE_INCONNUE', 'Variante introuvable.');
  if (!a.photo_id) return refus('SANS_PHOTO', 'Cet article n\'a pas de photo.');
  return retirer(tx, 'articles_perso', a);
}

// Évènement (4g-0.22) : la photo suit la MÊME écriture que la fiche (tout ou rien). « octets » : undefined = inchangée, null = retirée.
export function photoEvenementTx(etat, tx, id, octets) {
  if (octets === undefined) return { ok: true, fichiers: [] };
  const e = tx.lire('evenements', id);
  if (!e) return refus('INTROUVABLE', 'Évènement introuvable.');
  if (octets === null) return e.photo_id ? retirer(tx, 'evenements', e) : { ok: true, fichiers: [] };
  return definir(etat, tx, 'evenements', e, octets);
}

// Modèle personnel (4g-0.24) : même principe que l'évènement. Les modèles de référence et les modèles partagés n'ont pas de photo.
export function photoModeleTx(etat, tx, id, octets) {
  if (octets === undefined) return { ok: true, fichiers: [] };
  const m = tx.lire('modeles_perso', id);
  if (!m) return refus('MODELE_INCONNU', 'Modèle introuvable.');
  if (octets === null) return m.photo_id ? retirer(tx, 'modeles_perso', m) : { ok: true, fichiers: [] };
  return definir(etat, tx, 'modeles_perso', m, octets);
}
