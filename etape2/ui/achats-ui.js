// Écran « Articles à acheter » (étape 2e) : liste par catégorie (stock réel < stock souhaité, les deux renseignés) et « J'ai acheté ».
import * as Ops from '../src/operations.js';
import { articlesAAcheter } from '../src/calculs.js';
import { cleRef } from '../src/ids.js';
import { lireSaisie, formaterQuantite } from '../src/inventaire-vue.js';

export const etatAchatsInitial = () => ({ ouvert: null, texte: '', erreur: null, message: null, fermees: new Set() });
const texteNb = (v) => String(v).replace('.', ',');

export function pageAchats(ctx) {
  const { el, S } = ctx;
  const A = S.achats;
  const { groupes, compteur } = articlesAAcheter(S.etat);
  const msg = A.message; A.message = null;

  function ligne(x) {
    const k = cleRef(x.ref);
    const ouvert = A.ouvert === k;
    const erreurNode = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-achat-' + k });
    const montrer = (m) => { A.erreur = m ? { cle: k, message: m } : null; erreurNode.textContent = m || ''; };
    if (A.erreur && A.erreur.cle === k) erreurNode.textContent = A.erreur.message;
    const infos = el('div', {},
      el('div', { class: 'article-nom' }, x.nom),
      el('div', { class: 'note' }, 'Stock réel : ' + formaterQuantite(x.stock_reel, x.unite) + ' · souhaité : ' + formaterQuantite(x.stock_souhaite, x.unite)),
      el('div', {}, 'À acheter : ', el('strong', { 'data-id': 'manque-' + k }, formaterQuantite(x.manque, x.unite))));
    if (!ouvert) {
      return el('div', { class: 'article', 'data-id': 'achat-' + k }, infos, erreurNode,
        el('div', { class: 'actions' }, el('button', { 'data-id': 'achete-' + k, onclick: () => { A.ouvert = k; A.texte = texteNb(x.manque); A.erreur = null; ctx.rendre(); } }, 'J\'ai acheté')));
    }
    const champ = el('input', { type: 'text', inputmode: 'decimal', value: A.texte, 'aria-label': 'Quantité achetée : ' + x.nom, 'data-id': 'quantite-' + k });
    const saisie = (e) => { A.texte = e.target.value; montrer(null); };
    champ.addEventListener('input', saisie); champ.addEventListener('change', saisie);
    return el('div', { class: 'article en-edition', 'data-id': 'achat-' + k }, infos,
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Quantité achetée (proposée : ce qui manque)'), champ),
      erreurNode,
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'valider-achat-' + k, onclick: async () => {
          const r = lireSaisie(A.texte, x.unite);
          if (!r.ok) return montrer(r.message);
          if (r.valeur === null) return montrer('Saisis la quantité achetée.');
          if (!(r.valeur > 0)) return montrer('La quantité achetée doit être supérieure à 0.');
          const res = await ctx.ecrire((etat) => Ops.jAiAchete(etat, { ref: x.ref, quantite: r.valeur }));
          if (!res.ok) return montrer(res.message);
          A.ouvert = null; A.erreur = null; A.message = formaterQuantite(r.valeur, x.unite) + ' ajouté au stock de « ' + x.nom + ' ».'; ctx.rendre(); } }, 'Valider l\'achat'),
        el('button', { class: 'sec', 'data-id': 'annuler-achat-' + k, onclick: () => { A.ouvert = null; A.erreur = null; ctx.rendre(); } }, 'Annuler')));
  }

  return el('div', { class: 'page-achats' }, el('h1', {}, 'Articles à acheter'),
    el('button', { class: 'rond-retour retour-menu', 'data-id': 'retour-menu', 'aria-label': 'Retour au menu', onclick: () => { S.menuVue = 'principal'; A.ouvert = null; ctx.rendre(); } }, '‹'),
    msg ? el('p', { class: 'ok', 'data-id': 'message-achat' }, msg) : null,
    compteur === 0
      ? el('p', { class: 'note', 'data-id': 'rien-a-acheter' }, 'Rien à acheter pour le moment. Un article apparaît ici quand son stock réel est inférieur à son stock souhaité (les deux étant renseignés).')
      : groupes.map((g) => {
          const d = el('details', { class: 'categorie', open: !A.fermees.has(g.categorie), 'data-id': 'achats-cat-' + g.categorie },
            el('summary', {}, g.categorie + ' (' + g.articles.length + ')'), ...g.articles.map(ligne));
          d.addEventListener('toggle', (e) => { if (e.target.hasAttribute('open')) A.fermees.delete(g.categorie); else A.fermees.add(g.categorie); });
          return d;
        }));
}
