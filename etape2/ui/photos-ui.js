// Affichage et réduction des photos (4g-0.14). La réduction utilise le navigateur : elle ne se prouve pas dans les tests Node.
import { listeContenants } from '../src/inventaire-vue.js';
import { dessinContenant } from './dessins-contenants.js';
import { cleRef, refPerso } from '../src/ids.js';
export const COTE_MAX = 1280;
const CIBLE = 250 * 1024;
const CIBLE_VIGNETTE = 120 * 1024;

async function lireImage(fichier) {
  try { return await createImageBitmap(fichier, { imageOrientation: 'from-image' }); }
  catch (_) { throw new Error('Format d\'image non lisible ici (essaie une photo JPEG ou PNG).'); }
}
// Toile (fond blanc pour les PNG transparents) -> octets JPEG sous la cible si possible.
async function enJpeg(toile, cible) {
  let blob = null;
  for (const qualite of [0.82, 0.7, 0.55, 0.4]) {
    blob = await new Promise((ok) => toile.toBlob(ok, 'image/jpeg', qualite));
    if (blob && blob.size <= cible) break;
  }
  if (!blob) throw new Error('La photo n\'a pas pu être préparée.');
  return new Uint8Array(await blob.arrayBuffer());
}
function peindre(toile, image, x, y, l, h) {
  const g = toile.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, toile.width, toile.height);
  g.drawImage(image, x, y, l, h, 0, 0, toile.width, toile.height);
}

// Image en attente de cadrage (variantes) : dessin du carré choisi, puis export. « fermer » libère la mémoire.
export async function ouvrirCadrage(fichier) {
  const image = await lireImage(fichier);
  return {
    largeur: image.width, hauteur: image.height,
    dessiner(toile, c) { peindre(toile, image, c.x, c.y, c.cote, c.cote); },
    async exporter(c, cote) {
      const toile = document.createElement('canvas'); toile.width = cote; toile.height = cote;
      peindre(toile, image, c.x, c.y, c.cote, c.cote);
      return enJpeg(toile, CIBLE_VIGNETTE);
    },
    fermer() { image.close(); },
  };
}

// Fichier du téléphone -> JPEG redressé (orientation de l'appareil), 1280 px au plus, environ 250 Ko au plus.
export async function reduirePhoto(fichier) {
  const image = await lireImage(fichier);
  const echelle = Math.min(1, COTE_MAX / Math.max(image.width, image.height));
  const toile = document.createElement('canvas');
  toile.width = Math.max(1, Math.round(image.width * echelle)); toile.height = Math.max(1, Math.round(image.height * echelle));
  peindre(toile, image, 0, 0, image.width, image.height);
  image.close();
  return enJpeg(toile, CIBLE);
}

// Photo d'événement en attente : dessin puis export du rectangle 4:3 choisi. « fermer » libère la mémoire.
export async function ouvrirCadrageEvenement(fichier) {
  const image = await lireImage(fichier);
  return {
    largeur: image.width, hauteur: image.height,
    dessiner(toile, r) { peindre(toile, image, r.x, r.y, r.l, r.h); },
    async exporter(r, sortie) {
      const toile = document.createElement('canvas'); toile.width = sortie.l; toile.height = sortie.h;
      peindre(toile, image, r.x, r.y, r.l, r.h);
      return enJpeg(toile, CIBLE);
    },
    fermer() { image.close(); },
  };
}

export function libererPhotos(S, outils) {
  if (!S.photos) return;
  for (const url of S.photos.values()) outils.libererUrl(url);
  S.photos.clear();
}

// Image d'une photo : lue dans la base au premier affichage, puis gardée en mémoire (l'identifiant change avec la photo).
// 4g-0.28 : vignette d'un contenant dans une check-list : sa photo ; sans photo, le dessin de son type ; type sans dessin : rien.
export const dessinsParContenant = (etat) => Object.fromEntries(listeContenants(etat).map((c) => [c.id, dessinContenant(c.ref_type)]).filter(([, src]) => src));
export function vignetteContenant(ctx, photo_id, src, alt, dataPhoto, dataDessin) {
  const { el } = ctx;
  if (photo_id) return vignettePhoto(ctx, photo_id, alt, dataPhoto, 'vignette petite');
  return src ? el('img', { class: 'vignette petite dessin', src, alt: '', 'data-id': dataDessin }) : null;
}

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

// Photos des variantes, par clé d'article (cleRef) : « Choisir mon article », préparation et chargement (4g-0.19).
export function photosParVariante(etat) {
  return Object.fromEntries(etat.lister('articles_perso').filter((a) => a.variante_de && a.photo_id).map((a) => [cleRef(refPerso(a.id)), a.photo_id]));
}

// Choix d'une photo, partagé par les contenants et les variantes. Deux entrées : Android ne propose pas toujours l'appareil photo
// avec un simple choix d'image. « cle » complète les repères des boutons.
export function panneauPhoto(ctx, { cle, aPhoto, enCours, retirer, question, surFichier, demanderRetrait, garder, confirmer, fermer }) {
  const { el } = ctx;
  if (enCours) return el('p', { class: 'photo-attente', role: 'status', 'data-id': 'photo-en-cours' }, 'Enregistrement de la photo…');
  const entree = (libelle, id, attrs) => el('label', { class: 'bouton sec choix-photo' }, libelle,
    el('input', { type: 'file', accept: 'image/*', 'data-id': id, ...attrs, onchange: (ev) => surFichier(ev.target.files && ev.target.files[0]) }));
  return el('div', { class: 'panneau-photo', 'data-id': 'panneau-photo-' + cle },
    el('div', { class: 'actions' },
      entree('Prendre une photo', 'photo-appareil-' + cle, { capture: 'environment' }),
      entree('Choisir une image', 'photo-galerie-' + cle, {}),
      aPhoto && !retirer ? el('button', { class: 'lien risque', 'data-id': 'retirer-photo-' + cle, onclick: demanderRetrait }, 'Retirer la photo') : null,
      el('button', { class: 'lien', 'data-id': 'fermer-photo-' + cle, onclick: fermer }, 'Fermer')),
    el('p', { class: 'note', 'data-id': 'aide-appareil-' + cle }, 'L’appareil photo ne s’ouvre pas ? Autorise-le pour ton navigateur dans les paramètres du téléphone.'),
    retirer ? el('div', { class: 'confirm suppr', role: 'alert' }, el('p', {}, question + ' '), el('div', { class: 'bts' },
      el('button', { class: 'danger', 'data-id': 'confirmer-retrait-' + cle, onclick: confirmer }, 'Oui, retirer'),
      el('button', { class: 'sec', 'data-id': 'garder-photo-' + cle, onclick: garder }, 'Non, la garder'))) : null);
}
