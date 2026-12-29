// Choix de l'icône d'un article personnel parmi les 81 pictogrammes de familles (4g-0.50). Le choix vit dans le brouillon (`b.famille`).
// Panneau déplié dans le formulaire : d'abord les icônes de la catégorie de l'article, puis toutes ; recherche par nom.
import { NOMS, imageFamille, familleArticle } from './pictos.js';
import { correspond } from '../src/inventaire-vue.js';

// Familles présentes dans une catégorie de la bibliothèque (liste vide pour une catégorie créée par l'utilisateur).
export function famillesDeCategorie(etat, categorie) {
  const s = new Set();
  for (const a of etat.bib.values()) if (a.categorie === categorie && !a.retire) { const f = familleArticle(a.id); if (f) s.add(f); }
  return [...s].sort((x, y) => x - y);
}

export function champPicto(el, etat, b, { id, categorie, surChangement = () => {} }) {
  let ouvert = false, toutes = false, requete = '';
  const zone = el('div', { class: 'champ-picto' });
  const grille = el('div', { class: 'grille-picto', 'data-id': id + '-picto-grille' });
  const info = el('div', { class: 'note', 'data-id': id + '-picto-info' });
  const choisir = (n) => { b.famille = n; ouvert = false; requete = ''; surChangement(); dessiner(); };
  const remplir = () => {
    const propres = famillesDeCategorie(etat, categorie());
    const toutesLes = NOMS.map((_, i) => i + 1);
    // Une recherche porte toujours sur les 81 icônes.
    const liste = requete.trim() ? toutesLes.filter((n) => correspond(NOMS[n - 1], requete)) : (toutes || !propres.length ? toutesLes : propres);
    grille.replaceChildren(...liste.map((n) => el('button', { type: 'button', class: 'case-picto' + (b.famille === n ? ' choisi' : ''), 'aria-pressed': String(b.famille === n),
      'data-id': id + '-picto-' + n, onclick: () => choisir(n) }, el('img', { src: imageFamille(n), alt: '' }), el('span', {}, NOMS[n - 1]))));
    info.textContent = requete.trim() ? (liste.length ? '' : 'Aucune icône ne correspond à cette recherche.') : (!toutes && propres.length ? 'Icônes de la catégorie.' : '');
    voirToutes.hidden = !!requete.trim() || toutes || !propres.length;
  };
  const voirToutes = el('button', { type: 'button', class: 'sec', 'data-id': id + '-picto-toutes', onclick: () => { toutes = true; remplir(); } }, 'Voir toutes les icônes');
  const dessiner = () => {
    const src = imageFamille(b.famille);
    const tete = el('div', { class: 'tete-picto' },
      el('span', { class: 'picto encadre grand', 'data-id': id + '-picto-apercu' }, src ? el('img', { src, alt: '' }) : null),
      el('div', { class: 'tete-picto-texte' }, el('div', {}, 'Icône (facultative)'), el('div', { class: 'note' }, src ? NOMS[b.famille - 1] : 'Aucune')),
      el('button', { type: 'button', class: 'sec', 'data-id': id + '-picto-ouvrir', 'aria-expanded': String(ouvert), onclick: () => { ouvert = !ouvert; toutes = false; requete = ''; dessiner(); } }, ouvert ? 'Fermer' : src ? 'Changer' : 'Choisir'));
    if (!ouvert) return zone.replaceChildren(tete);
    const recherche = el('input', { type: 'text', placeholder: 'Rechercher une icône', 'aria-label': 'Rechercher une icône', 'data-id': id + '-picto-recherche', value: requete });
    recherche.addEventListener('input', (e) => { requete = e.target.value; remplir(); });
    remplir();
    zone.replaceChildren(tete, recherche, info, grille, el('div', { class: 'actions' }, voirToutes,
      b.famille ? el('button', { type: 'button', class: 'lien', 'data-id': id + '-picto-aucune', onclick: () => choisir(null) }, 'Sans icône') : null));
  };
  dessiner();
  // La catégorie peut changer pendant que le panneau est ouvert.
  zone.rafraichir = () => { if (ouvert) { toutes = false; remplir(); } };
  return zone;
}
