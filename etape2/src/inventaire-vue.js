// Étape 2c : ce que l'écran « Inventaire » affiche, calculé à partir de l'état. Logique pure, sans écran ni base.
import { cleRef } from './ids.js';
import { articlesAAcheter, variantesEnInventaire } from './calculs.js';
import { uniteEntiere } from './unites.js';
import { categoriesConnues, articleUtiliseDansEtat } from './operations.js';
import { contenantMobilise } from './calculs.js';

// Ordre officiel des 9 catégories (maître §6.5) ; les catégories personnelles viennent ensuite, par ordre alphabétique.
export const ORDRE_CATEGORIES = [
  'Documents et papiers', 'Logistique et électronique', 'Vêtements civils', 'Tenues et textiles techniques',
  'Matériel principal et équipement spécifique', 'Accessoires, pièces de rechange et consommables',
  'Nutrition et hydratation', 'Soins et hygiène', 'Sacs et contenants'];

export const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const rang = (c) => { const i = ORDRE_CATEGORIES.indexOf(c); return i < 0 ? 99 : i; };
const parNom = (a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' });
const parCategorie = (a, b) => rang(a.categorie) - rang(b.categorie) || a.categorie.localeCompare(b.categorie, 'fr', { sensitivity: 'base' });

// Recherche partielle, sans accents ni casse ; plusieurs mots = tous doivent apparaître.
export function correspond(nom, requete) {
  const mots = norm(requete).split(/\s+/).filter(Boolean);
  const n = norm(nom);
  return mots.every((m) => n.includes(m));
}
function grouper(lignes) {
  const m = new Map();
  for (const l of lignes) { if (!m.has(l.categorie)) m.set(l.categorie, []); m.get(l.categorie).push(l); }
  return [...m.entries()].map(([categorie, ls]) => ({ categorie, lignes: ls.sort(parNom) })).sort(parCategorie);
}

// Articles de l'inventaire du profil, groupés par catégorie. Les contenants n'y figurent pas (fiches séparées, 2d).
export function groupesInventaire(etat, requete = '') {
  const manques = new Map(articlesAAcheter(etat).groupes.flatMap((g) => g.articles).map((x) => [cleRef(x.ref), x.manque]));
  const lignes = [];
  for (const i of etat.lister('inventaire_articles')) {
    const a = etat.article(i.ref);
    if (!a || !correspond(a.nom, requete)) continue;
    lignes.push({ ref: i.ref, cle: cleRef(i.ref), nom: a.nom, categorie: a.categorie, unite: a.unite, perso: i.ref.source === 'perso', id: i.ref.id, type: a.type, description: i.ref.source === 'perso' ? (etat.lire('articles_perso', i.ref.id) || {}).description || '' : '',
      variante_de_nom: i.ref.source === 'perso' ? (() => { const p = etat.lire('articles_perso', i.ref.id); const l = p && p.variante_de ? etat.bib.get(p.variante_de) : null; return l ? l.nom : null; })() : null,
      variantes_noms: i.ref.source === 'bibliotheque' ? variantesEnInventaire(etat, i.ref.id).map((v) => v.nom).sort((x, y) => x.localeCompare(y, 'fr')) : [],
      fige: i.ref.source === 'perso' && (articleUtiliseDansEtat(etat, i.ref) || !!(etat.lire('articles_perso', i.ref.id) || {}).variante_de),
      famille: i.ref.source === 'perso' ? (etat.lire('articles_perso', i.ref.id) || {}).famille || null : null,
      photo_id: i.ref.source === 'perso' ? (etat.lire('articles_perso', i.ref.id) || {}).photo_id || null : null,
      stock_reel: i.stock_reel, stock_souhaite: i.stock_souhaite, manque: manques.get(cleRef(i.ref)) || 0 });
  }
  return grouper(lignes);
}
// Articles de la bibliothèque que le profil n'a pas encore dans son inventaire (hors articles retirés et hors contenants).
export function groupesBibliotheque(etat, requete = '') {
  const deja = new Set(etat.lister('inventaire_articles').map((i) => cleRef(i.ref)));
  const lignes = [];
  for (const a of etat.bib.values()) {
    if (a.retire || a.peut_etre_contenant) continue;
    const ref = { source: 'bibliotheque', id: a.id };
    if (deja.has(cleRef(ref)) || !correspond(a.nom, requete)) continue;
    lignes.push({ ref, cle: cleRef(ref), nom: a.nom, categorie: a.categorie, unite: a.unite });
  }
  return grouper(lignes);
}

// Boutons − / + (validé le 29/11) : + depuis « Non renseigné » donne 1 ; − depuis « Non renseigné » ne fait rien ; jamais sous 0.
export function appliquerBouton(valeur, sens) {
  if (valeur === null || valeur === undefined) return sens > 0 ? 1 : null;
  const v = Math.round((valeur + (sens > 0 ? 1 : -1)) * 1e6) / 1e6;
  return v < 0 ? 0 : v;
}
// Saisie dans le champ : vide = Non renseigné ; virgule ou point acceptés ; entier obligatoire pour unité et paire.
export function lireSaisie(texte, unite) {
  const t = String(texte ?? '').trim().replace(',', '.');
  if (t === '') return { ok: true, valeur: null };
  if (!/^\d+(\.\d+)?$/.test(t)) return { ok: false, message: 'Saisis un nombre positif (par exemple 3 ou 1,5), ou laisse vide pour « Non renseigné ».' };
  const n = Number(t);
  if (n > 1000000) return { ok: false, message: 'Ce nombre est trop grand.' };
  if (uniteEntiere(unite) && !Number.isInteger(n)) return { ok: false, message: 'Cet article se compte en nombre entier.' };
  return { ok: true, valeur: n };
}
// Texte lisible d'une quantité : « Non renseigné », « 0 paire », « 3 unités », « 250 g ».
export function formaterQuantite(valeur, unite) {
  if (valeur === null || valeur === undefined) return 'Non renseigné';
  const nb = String(valeur).replace('.', ',');
  const u = norm(unite);
  if (u === 'unite') return nb + (valeur > 1 ? ' unités' : ' unité');
  if (u === 'paire') return nb + (valeur > 1 ? ' paires' : ' paire');
  return nb + ' ' + unite;
}

// Catégories proposées dans un formulaire : les 9 officielles dans leur ordre, puis celles que le profil a créées.
export function categoriesFormulaire(etat) {
  const { communes, perso } = categoriesConnues(etat);
  return [...ORDRE_CATEGORIES.filter((c) => communes.includes(c)), ...communes.filter((c) => !ORDRE_CATEGORIES.includes(c)), ...perso];
}
// Types de contenants proposés : les articles de la bibliothèque marqués « peut être contenant ».
export function typesContenants(etat) {
  return [...etat.bib.values()].filter((a) => a.peut_etre_contenant && !a.retire).sort(parNom).map((a) => ({ id: a.id, nom: a.nom }));
}
// Contenants du profil, par ordre alphabétique, avec leur type lisible et leur état calculé (jamais stocké).
export function listeContenants(etat) {
  return etat.lister('contenants').map((c) => {
    const t = c.ref_type ? etat.article(c.ref_type) : null;
    return { id: c.id, nom: c.nom, ref_type: c.ref_type, typeNom: t ? t.nom : 'Type non précisé', mobilise: contenantMobilise(etat, c.id), photo_id: c.photo_id || null };
  }).sort(parNom);
}

// Contenants affichés : filtrés par mots clés (cherchés dans le nom ET dans le type), rangés par type (ordre alphabétique,
// « Type non précisé » en dernier), puis par nom dans chaque type.
export function groupesContenants(etat, requete = '') {
  const l = listeContenants(etat).filter((c) => correspond(c.nom + ' ' + c.typeNom, requete));
  const m = new Map();
  for (const c of l) { if (!m.has(c.typeNom)) m.set(c.typeNom, []); m.get(c.typeNom).push(c); }
  const sansType = 'Type non précisé';
  return [...m.entries()].map(([titre, lignes]) => ({ titre, lignes }))
    .sort((a, b) => (a.titre === sansType) - (b.titre === sansType) || a.titre.localeCompare(b.titre, 'fr', { sensitivity: 'base' }));
}

// Message de confirmation après « Valider » dans « Ajouter depuis la bibliothèque » (étape 3 des variantes, texte seul) :
// 1 article : phrase au singulier ; 2 à 6 : tous les noms ; au-delà de 6 : 6 noms puis « et n autres ».
export const MAX_NOMS_BANDEAU = 6;
export function messageAjout(noms) {
  const n = noms.length;
  if (n === 1) return 'L\'article « ' + noms[0] + ' » a été ajouté à ton inventaire.';
  const liste = n <= MAX_NOMS_BANDEAU
    ? (n === 2 ? noms[0] + ' et ' + noms[1] : noms.slice(0, -1).join(', ') + ' et ' + noms[n - 1])
    : noms.slice(0, MAX_NOMS_BANDEAU).join(', ') + ' et ' + (n - MAX_NOMS_BANDEAU) + ' autre' + (n - MAX_NOMS_BANDEAU > 1 ? 's' : '');
  return n + ' articles ont été ajoutés à ton inventaire : ' + liste + '.';
}
