// Champs de formulaire réutilisables. Chaque champ écrit dans un objet « brouillon » (b) : rien n'est enregistré avant la validation.
import { categoriesFormulaire, correspond, appliquerBouton, lireSaisie } from '../src/inventaire-vue.js';

export const NOUVELLE_CATEGORIE = '__nouvelle__';

export function champTexte(el, b, cle, { libelle, placeholder = '', maxlength = 200, id, multiligne = false, surChangement = () => {} }) {
  const saisie = (e) => { b[cle] = e.target.value; surChangement(); };
  const champ = multiligne
    ? el('textarea', { rows: 2, maxlength, 'data-id': id, 'aria-label': libelle }, b[cle])
    : el('input', { type: 'text', maxlength, placeholder, value: b[cle], 'data-id': id, 'aria-label': libelle });
  champ.addEventListener('input', saisie); champ.addEventListener('change', saisie);
  return el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, libelle), champ);
}
// Champ de stock avec boutons − / + (étape 4c-3f, demande de Régis) en plus de la saisie directe. Mêmes règles que dans l'Inventaire :
// vide = « Non renseigné » ; + depuis « Non renseigné » donne 1 ; − depuis « Non renseigné » ne fait rien ; jamais sous 0 ; entier pour unité et paire.
// `unite()` donne l'unité choisie au moment de l'appui (le champ Unité du formulaire peut changer).
export function champStock(el, b, cle, { libelle, id, unite = () => '', surChangement = () => {}, erreur = () => {} }) {
  const champ = el('input', { type: 'text', inputmode: 'decimal', maxlength: 12, placeholder: 'Non renseigné', value: b[cle], 'data-id': id, 'aria-label': libelle });
  const saisie = (e) => { b[cle] = e.target.value; surChangement(); };
  champ.addEventListener('input', saisie); champ.addEventListener('change', saisie);
  const pas = (sens) => {
    const r = lireSaisie(b[cle], unite());
    if (!r.ok) return erreur(libelle + ' : ' + r.message);
    const v = appliquerBouton(r.valeur, sens);
    b[cle] = v === null ? '' : String(v).replace('.', ','); champ.value = b[cle]; surChangement();
  };
  return el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, libelle),
    el('div', { class: 'stepper' },
      el('button', { class: 'pm', type: 'button', 'aria-label': 'Moins : ' + libelle, 'data-id': 'moins-' + id, onclick: () => pas(-1) }, '−'),
      champ,
      el('button', { class: 'pm', type: 'button', 'aria-label': 'Plus : ' + libelle, 'data-id': 'plus-' + id, onclick: () => pas(+1) }, '+')));
}
// options : [{ v, l }]
export function champSelect(el, b, cle, options, { libelle, id, desactive = false, surChangement = () => {} }) {
  // Une entrée { groupe, options } donne un intertitre dans la liste (4g-0.32).
  const option = (o) => el('option', { value: o.v, selected: b[cle] === o.v }, o.l);
  const sel = el('select', { 'data-id': id, 'aria-label': libelle, disabled: desactive },
    options.map((o) => (o.options ? el('optgroup', { label: o.groupe },
      // <legend> : montré par les listes habillées (4g-0.40) ; ailleurs, le « label » ci-dessus suffit.
      o.image ? el('legend', {}, el('img', { src: o.image, alt: '' }), o.groupe) : null, o.options.map(option)) : option(o))));
  const saisie = (e) => { b[cle] = e.target.value; surChangement(); };
  sel.addEventListener('change', saisie);
  return el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, libelle), sel);
}
// Catégorie : liste des catégories connues + « Nouvelle catégorie… » qui ouvre un champ de saisie.
export function champCategorie(el, etat, b, { id, surChangement = () => {}, redessiner }) {
  const options = [{ v: '', l: 'Choisir…' }, ...categoriesFormulaire(etat).map((c) => ({ v: c, l: c })), { v: NOUVELLE_CATEGORIE, l: '➕ Nouvelle catégorie…' }];
  const avant = () => b.categorie === NOUVELLE_CATEGORIE;
  const sel = champSelect(el, b, 'categorie', options, { libelle: 'Catégorie', id: id + '-categorie', surChangement: () => { surChangement(); redessiner(); } });
  return el('div', {}, sel, b.categorie === NOUVELLE_CATEGORIE
    ? champTexte(el, b, 'categorieNouvelle', { libelle: 'Nom de la nouvelle catégorie', id: id + '-categorie-nouvelle', maxlength: 100, surChangement }) : null);
}
export const categorieFinale = (b) => (b.categorie === NOUVELLE_CATEGORIE ? b.categorieNouvelle : b.categorie);

// Filtre d'une liste d'options par mot clé (sans accents ni casse, plusieurs mots). Restent toujours visibles : les options « fixes »
// (valeur vide ou listée dans `fixes`) et l'option actuellement choisie, pour ne jamais faire perdre une sélection.
export function filtrerOptions(options, requete, valeurCourante, fixes = []) {
  if (!String(requete || '').trim()) return options;
  return options.filter((o) => o.v === '' || fixes.includes(o.v) || o.v === valeurCourante || correspond(o.l, requete));
}
// Liste déroulante avec un champ de recherche au-dessus : la liste se réduit pendant la frappe (mise à jour sur place, sans redessiner la page).
export function champSelectFiltrable(el, b, cle, options, { libelle, id, fixes = [], surChangement = () => {} }) {
  const sel = el('select', { 'data-id': id, 'aria-label': libelle });
  const info = el('div', { class: 'note', 'data-id': id + '-info' });
  let requete = '';
  const remplir = () => {
    const l = filtrerOptions(options, requete, b[cle], fixes);
    sel.replaceChildren(...l.map((o) => el('option', { value: o.v, selected: b[cle] === o.v }, o.l)));
    const reels = l.filter((o) => o.v !== '' && !fixes.includes(o.v)).length;
    info.textContent = requete.trim() ? (reels ? reels + ' résultat' + (reels > 1 ? 's' : '') : 'Aucun type ne correspond à cette recherche.') : '';
  };
  const recherche = el('input', { type: 'text', placeholder: 'Rechercher (ex. housse, bâtons, valise)', 'aria-label': 'Rechercher : ' + libelle, 'data-id': id + '-recherche' });
  const saisieRecherche = (e) => { requete = e.target.value; remplir(); };
  recherche.addEventListener('input', saisieRecherche);
  sel.addEventListener('change', (e) => { b[cle] = e.target.value; surChangement(); });
  remplir();
  return el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, libelle), recherche, info, sel);
}
