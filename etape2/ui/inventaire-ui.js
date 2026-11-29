// Écran Inventaire (étape 2c) : liste par catégorie, recherche, champ + boutons − / + pour les stocks, ajout depuis la bibliothèque.
import * as Ops from '../src/operations.js';
import { trouverInventaire } from '../src/calculs.js';
import { groupesInventaire, groupesBibliotheque, appliquerBouton, lireSaisie, formaterQuantite } from '../src/inventaire-vue.js';

export const etatInventaireInitial = () => ({ mode: 'liste', q: '', qa: '', fermees: new Set(), ouvertesAjout: new Set(), confirmer: null, ajoutes: 0 });

// ctx : { el, S, ecrire(fabrique) -> Promise<resultat>, rendre() }
export function pageInventaire(ctx) {
  const { el, S } = ctx;
  const V = S.inv;
  const zone = el('div', { 'data-id': 'zone-liste' });

  const erreur = (message) => { S.erreur = message; ctx.rendre(); };
  async function ecrire(fabrique) {
    const r = await ctx.ecrire(fabrique);
    if (!r.ok) return erreur(r.message);
    S.erreur = null; majZone();
  }
  const changerStock = (ligne, champ, valeur) => {
    if (valeur === ligne[champ]) return Promise.resolve();
    return ecrire((etat) => Ops.definirStock(etat, { ref: ligne.ref, [champ]: valeur }));
  };

  const bouton = (ligne, champ, sens) => ecrire((etat) => {
    const inv = trouverInventaire(etat, ligne.ref);
    return Ops.definirStock(etat, { ref: ligne.ref, [champ]: appliquerBouton(inv ? inv[champ] : null, sens) });
  });

  function stepper(ligne, champ, libelle) {
    const val = ligne[champ];
    const id = champ + '-' + ligne.cle;
    const champSaisie = el('input', { type: 'text', inputmode: 'decimal', value: val === null ? null : String(val).replace('.', ','), placeholder: 'Non renseigné',
      'aria-label': libelle + ' : ' + ligne.nom, 'data-id': 'champ-' + id,
      onchange: (e) => {
        const r = lireSaisie(e.target.value, ligne.unite);
        if (!r.ok) return erreur(r.message);
        return changerStock(ligne, champ, r.valeur);
      } });
    return el('div', { class: 'stock' },
      el('div', { class: 'stock-titre' }, libelle),
      el('div', { class: 'stepper' },
        el('button', { class: 'pm', 'aria-label': 'Moins', 'data-id': 'moins-' + id, onclick: () => bouton(ligne, champ, -1) }, '−'),
        champSaisie,
        el('button', { class: 'pm', 'aria-label': 'Plus', 'data-id': 'plus-' + id, onclick: () => bouton(ligne, champ, +1) }, '+')),
      el('div', { class: 'legende', 'data-id': 'legende-' + id }, formaterQuantite(val, ligne.unite)),
      val !== null ? el('button', { class: 'lien', 'data-id': 'vider-' + id, onclick: () => changerStock(ligne, champ, null) }, 'Non renseigné') : null);
  }

  function carteArticle(ligne) {
    const confirmation = V.confirmer === ligne.cle;
    return el('div', { class: 'article', 'data-id': 'article-' + ligne.cle },
      el('div', { class: 'article-nom' }, ligne.nom),
      ligne.manque > 0 ? el('div', { class: 'alerte', 'data-id': 'alerte-' + ligne.cle }, 'Sous le stock souhaité : il manque ' + formaterQuantite(ligne.manque, ligne.unite)) : null,
      el('div', { class: 'stocks' }, stepper(ligne, 'stock_reel', 'Stock réel'), stepper(ligne, 'stock_souhaite', 'Stock souhaité')),
      confirmation
        ? el('div', { class: 'confirm' }, 'Retirer cet article de ton inventaire ? ',
            el('button', { class: 'danger', 'data-id': 'confirmer-retrait-' + ligne.cle, onclick: () => { V.confirmer = null; return ecrire((etat) => Ops.retirerDeInventaire(etat, { ref: ligne.ref })); } }, 'Oui, retirer'),
            el('button', { class: 'sec', onclick: () => { V.confirmer = null; majZone(); } }, 'Annuler'))
        : el('button', { class: 'lien', 'data-id': 'retirer-' + ligne.cle, onclick: () => { V.confirmer = ligne.cle; majZone(); } }, 'Retirer de l\'inventaire'));
  }

  function zoneListe() {
    const groupes = groupesInventaire(S.etat, V.q);
    const total = groupes.reduce((n, g) => n + g.lignes.length, 0);
    if (!total) {
      return el('p', { class: 'note', 'data-id': 'vide' }, V.q ? 'Aucun article ne correspond à cette recherche.'
        : 'Ton inventaire est vide. Ajoute des articles depuis la bibliothèque, puis renseigne tes quantités.');
    }
    return el('div', {}, groupes.map((g) => {
      const d = el('details', { class: 'categorie', open: !V.fermees.has(g.categorie), 'data-id': 'cat-' + g.categorie },
        el('summary', {}, g.categorie + ' (' + g.lignes.length + ')'), ...g.lignes.map(carteArticle));
      d.addEventListener('toggle', (e) => { const ouvert = e.target.hasAttribute('open'); if (ouvert) V.fermees.delete(g.categorie); else V.fermees.add(g.categorie); });
      return d;
    }));
  }
  function zoneAjout() {
    const groupes = groupesBibliotheque(S.etat, V.qa);
    const total = groupes.reduce((n, g) => n + g.lignes.length, 0);
    const recherche = V.qa.trim() !== '';
    if (!total) return el('p', { class: 'note', 'data-id': 'vide-ajout' }, recherche ? 'Aucun article de la bibliothèque ne correspond (ou il est déjà dans ton inventaire).' : 'Tous les articles de la bibliothèque sont déjà dans ton inventaire.');
    return el('div', {}, groupes.map((g) => {
      const d = el('details', { class: 'categorie', open: recherche || V.ouvertesAjout.has(g.categorie), 'data-id': 'cat-ajout-' + g.categorie },
        el('summary', {}, g.categorie + ' (' + g.lignes.length + ')'),
        ...g.lignes.map((l) => el('div', { class: 'ligne-ajout', 'data-id': 'ligne-ajout-' + l.cle },
          el('span', {}, l.nom), el('button', { class: 'sec', 'data-id': 'ajouter-' + l.cle, 'aria-label': 'Ajouter ' + l.nom,
            onclick: () => { V.ajoutes += 1; return ecrire((etat) => Ops.definirStock(etat, { ref: l.ref })); } }, 'Ajouter'))));
      d.addEventListener('toggle', (e) => { if (recherche) return; const ouvert = e.target.hasAttribute('open'); if (ouvert) V.ouvertesAjout.add(g.categorie); else V.ouvertesAjout.delete(g.categorie); });
      return d;
    }));
  }
  function majZone() { zone.replaceChildren(V.mode === 'ajout' ? zoneAjout() : zoneListe()); }

  const champRecherche = el('input', { type: 'text', value: V.mode === 'ajout' ? V.qa : V.q, placeholder: 'Rechercher un article', 'aria-label': 'Rechercher', 'data-id': 'recherche',
    oninput: (e) => { if (V.mode === 'ajout') V.qa = e.target.value; else V.q = e.target.value; majZone(); } });
  majZone();

  if (V.mode === 'ajout') {
    return el('div', {}, el('h1', {}, 'Ajouter à mon inventaire'),
      el('p', { class: 'note' }, 'Appuie sur « Ajouter » : l\'article rejoint ton inventaire avec un stock « Non renseigné », à compléter ensuite. Les sacs, valises et autres contenants se gèrent à part (sous-étape 2d).'),
      el('div', { class: 'ligne-actions' }, el('button', { 'data-id': 'terminer-ajout', onclick: () => { V.mode = 'liste'; V.qa = ''; ctx.rendre(); } }, 'Terminé' + (V.ajoutes ? ' (' + V.ajoutes + ' ajouté' + (V.ajoutes > 1 ? 's' : '') + ')' : ''))),
      champRecherche, zone);
  }
  return el('div', {}, el('h1', {}, 'Inventaire'),
    el('div', { class: 'ligne-actions' }, el('button', { 'data-id': 'ouvrir-ajout', onclick: () => { V.mode = 'ajout'; V.ajoutes = 0; V.qa = ''; ctx.rendre(); } }, 'Ajouter depuis la bibliothèque')),
    champRecherche, zone);
}
