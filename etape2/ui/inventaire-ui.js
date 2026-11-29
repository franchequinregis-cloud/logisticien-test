// Écran Inventaire (étape 2c, v0.2) : affichage informatif par défaut ; bouton « Modifier » pour changer les stocks
// (brouillon, enregistré seulement par « Valider », abandonné par « Annuler »). Erreurs affichées dans la carte de l'article.
import * as Ops from '../src/operations.js';
import { groupesInventaire, groupesBibliotheque, appliquerBouton, lireSaisie, formaterQuantite } from '../src/inventaire-vue.js';

export const etatInventaireInitial = () => ({
  mode: 'liste', q: '', qa: '', fermees: new Set(), ouvertesAjout: new Set(), confirmer: null, ajoutes: 0,
  edition: new Set(), brouillons: new Map(), erreurCarte: null });

const texteStock = (v) => (v === null ? '' : String(v).replace('.', ','));

// ctx : { el, S, ecrire(fabrique) -> Promise<resultat>, rendre() }
export function pageInventaire(ctx) {
  const { el, S } = ctx;
  const V = S.inv;
  const zone = el('div', { 'data-id': 'zone-liste' });

  function ligneStockInfo(ligne, champ, libelle) {
    return el('div', { class: 'stock-info' }, el('span', { class: 'stock-titre' }, libelle + ' : '),
      el('strong', { 'data-id': 'valeur-' + champ + '-' + ligne.cle }, formaterQuantite(ligne[champ], ligne.unite)));
  }

  function carteArticle(ligne) {
    const k = ligne.cle;
    const enEdition = V.edition.has(k);
    const erreurNode = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-' + k });
    const montrer = (m) => { V.erreurCarte = m ? { cle: k, message: m } : null; erreurNode.textContent = m || ''; };
    if (V.erreurCarte && V.erreurCarte.cle === k) erreurNode.textContent = V.erreurCarte.message;
    const nom = el('div', { class: 'article-nom' }, ligne.nom);

    if (!enEdition) {
      const confirmation = V.confirmer === k;
      return el('div', { class: 'article', 'data-id': 'article-' + k }, nom,
        ligne.manque > 0 ? el('div', { class: 'alerte', 'data-id': 'alerte-' + k }, 'Sous le stock souhaité : il manque ' + formaterQuantite(ligne.manque, ligne.unite)) : null,
        ligneStockInfo(ligne, 'stock_reel', 'Stock réel'), ligneStockInfo(ligne, 'stock_souhaite', 'Stock souhaité'),
        erreurNode,
        confirmation
          ? el('div', { class: 'confirm' }, 'Retirer cet article de ton inventaire ? ',
              el('button', { class: 'danger', 'data-id': 'confirmer-retrait-' + k, onclick: async () => {
                V.confirmer = null;
                const r = await ctx.ecrire((etat) => Ops.retirerDeInventaire(etat, { ref: ligne.ref }));
                if (!r.ok) V.erreurCarte = { cle: k, message: r.message };
                majZone(); } }, 'Oui, retirer'),
              el('button', { class: 'sec', 'data-id': 'annuler-retrait-' + k, onclick: () => { V.confirmer = null; majZone(); } }, 'Annuler'))
          : el('div', { class: 'actions' },
              el('button', { 'data-id': 'modifier-' + k, onclick: () => { V.erreurCarte = null; V.confirmer = null; V.edition.add(k); majZone(); } }, 'Modifier'),
              el('button', { class: 'lien', 'data-id': 'retirer-' + k, onclick: () => { V.erreurCarte = null; V.confirmer = k; majZone(); } }, 'Retirer de l\'inventaire')));
    }

    // ----- mode modification : les valeurs vivent dans le brouillon, rien n'est enregistré avant « Valider » -----
    if (!V.brouillons.has(k)) V.brouillons.set(k, { stock_reel: texteStock(ligne.stock_reel), stock_souhaite: texteStock(ligne.stock_souhaite) });
    const b = V.brouillons.get(k);
    const champEdition = (champ, libelle) => {
      const id = champ + '-' + k;
      const legende = el('div', { class: 'legende', 'data-id': 'legende-' + id });
      const input = el('input', { type: 'text', inputmode: 'decimal', value: b[champ], placeholder: 'Non renseigné', 'aria-label': libelle + ' : ' + ligne.nom, 'data-id': 'champ-' + id });
      const maj = () => { const r = lireSaisie(b[champ], ligne.unite); legende.textContent = r.ok ? formaterQuantite(r.valeur, ligne.unite) : 'Valeur à corriger'; };
      const saisie = (e) => { b[champ] = e.target.value; montrer(null); maj(); };
      input.addEventListener('input', saisie); input.addEventListener('change', saisie);
      const pas = (sens) => {
        montrer(null);
        const r = lireSaisie(b[champ], ligne.unite);
        if (!r.ok) return montrer(libelle + ' : ' + r.message);
        b[champ] = texteStock(appliquerBouton(r.valeur, sens)); input.value = b[champ]; maj();
      };
      maj();
      return el('div', { class: 'stock' }, el('div', { class: 'stock-titre' }, libelle),
        el('div', { class: 'stepper' },
          el('button', { class: 'pm', 'aria-label': 'Moins', 'data-id': 'moins-' + id, onclick: () => pas(-1) }, '−'),
          input,
          el('button', { class: 'pm', 'aria-label': 'Plus', 'data-id': 'plus-' + id, onclick: () => pas(+1) }, '+')),
        legende,
        el('button', { class: 'lien', 'data-id': 'vider-' + id, onclick: () => { montrer(null); b[champ] = ''; input.value = ''; maj(); } }, 'Non renseigné'));
    };
    const valider = async () => {
      const r1 = lireSaisie(b.stock_reel, ligne.unite), r2 = lireSaisie(b.stock_souhaite, ligne.unite);
      if (!r1.ok) return montrer('Stock réel : ' + r1.message);
      if (!r2.ok) return montrer('Stock souhaité : ' + r2.message);
      if (r1.valeur !== ligne.stock_reel || r2.valeur !== ligne.stock_souhaite) {
        const r = await ctx.ecrire((etat) => Ops.definirStock(etat, { ref: ligne.ref, stock_reel: r1.valeur, stock_souhaite: r2.valeur }));
        if (!r.ok) return montrer(r.message);
      }
      V.edition.delete(k); V.brouillons.delete(k); V.erreurCarte = null; majZone();
    };
    return el('div', { class: 'article en-edition', 'data-id': 'article-' + k }, nom,
      el('div', { class: 'stocks' }, champEdition('stock_reel', 'Stock réel'), champEdition('stock_souhaite', 'Stock souhaité')),
      erreurNode,
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'valider-' + k, onclick: valider }, 'Valider'),
        el('button', { class: 'sec', 'data-id': 'annuler-' + k, onclick: () => { V.edition.delete(k); V.brouillons.delete(k); V.erreurCarte = null; majZone(); } }, 'Annuler')));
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
      d.addEventListener('toggle', (e) => { if (e.target.hasAttribute('open')) V.fermees.delete(g.categorie); else V.fermees.add(g.categorie); });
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
            onclick: async () => {
              const r = await ctx.ecrire((etat) => Ops.definirStock(etat, { ref: l.ref }));
              if (!r.ok) { S.erreur = r.message; return ctx.rendre(); }
              V.ajoutes += 1; majZone(); } }, 'Ajouter'))));
      d.addEventListener('toggle', (e) => { if (recherche) return; if (e.target.hasAttribute('open')) V.ouvertesAjout.add(g.categorie); else V.ouvertesAjout.delete(g.categorie); });
      return d;
    }));
  }
  function majZone() { zone.replaceChildren(V.mode === 'ajout' ? zoneAjout() : zoneListe()); }

  const champRecherche = el('input', { type: 'text', value: V.mode === 'ajout' ? V.qa : V.q, placeholder: 'Rechercher un article', 'aria-label': 'Rechercher', 'data-id': 'recherche',
    oninput: (e) => { if (V.mode === 'ajout') V.qa = e.target.value; else V.q = e.target.value; majZone(); } });
  majZone();

  if (V.mode === 'ajout') {
    return el('div', {}, el('h1', {}, 'Ajouter à mon inventaire'),
      el('p', { class: 'note' }, 'Appuie sur « Ajouter » : l\'article rejoint ton inventaire avec un stock « Non renseigné ». Tu le compléteras ensuite avec le bouton « Modifier ». Les sacs, valises et autres contenants se gèrent à part (sous-étape 2d).'),
      el('div', { class: 'ligne-actions' }, el('button', { 'data-id': 'terminer-ajout', onclick: () => { V.mode = 'liste'; V.qa = ''; ctx.rendre(); } }, 'Terminé' + (V.ajoutes ? ' (' + V.ajoutes + ' ajouté' + (V.ajoutes > 1 ? 's' : '') + ')' : ''))),
      champRecherche, zone);
  }
  return el('div', {}, el('h1', {}, 'Inventaire'),
    el('div', { class: 'ligne-actions' }, el('button', { 'data-id': 'ouvrir-ajout', onclick: () => { V.mode = 'ajout'; V.ajoutes = 0; V.qa = ''; ctx.rendre(); } }, 'Ajouter depuis la bibliothèque')),
    champRecherche, zone);
}
