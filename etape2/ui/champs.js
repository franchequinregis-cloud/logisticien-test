// Champs de formulaire réutilisables. Chaque champ écrit dans un objet « brouillon » (b) : rien n'est enregistré avant la validation.
import { categoriesFormulaire } from '../src/inventaire-vue.js';

export const NOUVELLE_CATEGORIE = '__nouvelle__';

export function champTexte(el, b, cle, { libelle, placeholder = '', maxlength = 200, id, multiligne = false, surChangement = () => {} }) {
  const saisie = (e) => { b[cle] = e.target.value; surChangement(); };
  const champ = multiligne
    ? el('textarea', { rows: 2, maxlength, 'data-id': id, 'aria-label': libelle }, b[cle])
    : el('input', { type: 'text', maxlength, placeholder, value: b[cle], 'data-id': id, 'aria-label': libelle });
  champ.addEventListener('input', saisie); champ.addEventListener('change', saisie);
  return el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, libelle), champ);
}
// options : [{ v, l }]
export function champSelect(el, b, cle, options, { libelle, id, desactive = false, surChangement = () => {} }) {
  const sel = el('select', { 'data-id': id, 'aria-label': libelle, disabled: desactive },
    options.map((o) => el('option', { value: o.v, selected: b[cle] === o.v }, o.l)));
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
