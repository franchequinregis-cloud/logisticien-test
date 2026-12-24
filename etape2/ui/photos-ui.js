// Affichage et réduction des photos (4g-0.14). La réduction utilise le navigateur : elle ne se prouve pas dans les tests Node.
import { listeContenants } from '../src/inventaire-vue.js';
export const COTE_MAX = 1280;
const CIBLE = 250 * 1024;

// Fichier du téléphone -> JPEG redressé (orientation de l'appareil), 1280 px au plus, environ 250 Ko au plus.
export async function reduirePhoto(fichier) {
  let image;
  try { image = await createImageBitmap(fichier, { imageOrientation: 'from-image' }); }
  catch (_) { throw new Error('Format d\'image non lisible ici (essaie une photo JPEG ou PNG).'); }
  const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
  const toile = document.createElement('canvas');
  toile.width = Math.max(1, Math.round(image.width * echelle)); toile.height = Math.max(1, Math.round(image.height * echelle));
  const g = toile.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, toile.width, toile.height); // les zones transparentes d'un PNG deviennent blanches
  g.drawImage(image, 0, 0, toile.width, toile.height);
  image.close();
  let blob = null;
  for (const qualite of [0.82, 0.7, 0.55, 0.4]) {
    blob = await new Promise((ok) => toile.toBlob(ok, 'image/jpeg', qualite));
    if (blob && blob.size <= CIBLE) break;
  }
  if (!blob) throw new Error('La photo n\'a pas pu être préparée.');
  return new Uint8Array(await blob.arrayBuffer());
}

export function libererPhotos(S, outils) {
  if (!S.photos) return;
  for (const url of S.photos.values()) outils.libererUrl(url);
  S.photos.clear();
}

// Image d'une photo : lue dans la base au premier affichage, puis gardée en mémoire (l'identifiant change avec la photo).
export function vignettePhoto(ctx, photo_id, alt, dataId, classe = 'vignette') {
  const { el, S, db, outils } = ctx;
  if (!S.photos) S.photos = new Map();
  const img = el('img', { class: classe, alt, 'data-id': dataId });
  const connue = S.photos.get(photo_id);
  if (connue) { img.setAttribute('src', connue); return img; }
  const profil = S.etat.profilId;
  img.pret = db.lirePhoto(profil, photo_id).then((p) => {
    if (!p || !p.octets) { img.setAttribute('alt', 'Photo introuvable'); return; }
    if (S.etat.profilId !== profil) return;
    if (!S.photos.has(photo_id)) S.photos.set(photo_id, outils.urlFichier(p.octets, p.mime));
    img.setAttribute('src', S.photos.get(photo_id));
  }).catch(() => img.setAttribute('alt', 'Photo illisible'));
  return img;
}

// Identifiant de contenant de l'Inventaire -> identifiant de sa photo (seulement ceux qui en ont une).
export function photosParContenant(etat) {
  return Object.fromEntries(listeContenants(etat).filter((c) => c.photo_id).map((c) => [c.id, c.photo_id]));
}
