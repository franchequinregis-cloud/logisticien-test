// Page dédiée « Choisir mon article » (lot des variantes, étape 2) : sur une ligne de la check-list, on précise quel article réel on emporte
// (une variante de l'article de la bibliothèque, ex. « Salomon G10 » pour « Skis de fond Skate »), pour 1 exemplaire, quelques-uns ou tous.
// On peut aussi y créer une variante (nom + stock). Le modèle n'est jamais modifié. Rien n'est enregistré avant « Remplacer ».
import * as Ops from '../src/operations.js';
import * as K from '../src/checklist.js';
import { cleRef } from '../src/ids.js';
import { formaterQuantite, lireSaisie } from '../src/inventaire-vue.js';
import { champTexte, champStock } from './champs.js';

// Ouvre la page pour une ligne. Si la ligne n'a encore aucune variante à proposer, le formulaire de création est déjà ouvert.
export function ouvrirChoisirArticle(CL, S, besoin_id) {
  const o = K.optionsChoisirArticle(S.etat, besoin_id);
  const sansVariante = o.ok && !o.options.some((x) => !x.est_generique);
  CL.mode = 'choisir'; CL.message = null; CL.erreur = null;
  CL.choisir = { besoin_id, q: 1, choix: null, creation: sansVariante ? { nom: '', stock: '' } : null, erreur: null, info: null };
}

export function vueChoisirArticle(h) {
  const { ctx, CL, dessiner, retourListe, idChecklist } = h; const { el, S } = ctx;
  const C = CL.choisir;
  const retour = el('button', { class: 'lien', 'data-id': 'choisir-retour', onclick: () => retourListe() }, '← Retour à la check-list');
  const info = K.optionsChoisirArticle(S.etat, C.besoin_id);
  const ligne = K.checklistAffichable(S.etat, idChecklist()).groupes.flatMap((g) => g.lignes).find((x) => x.besoin_id === C.besoin_id);
  if (!info.ok || !ligne) return [retour, el('p', { class: 'note', 'data-id': 'choisir-introuvable' }, 'Cette ligne n\'existe plus dans la check-list.')];

  const max = info.remplacables;
  if (max >= 1) { if (!Number.isInteger(C.q) || C.q < 1) C.q = 1; if (C.q > max) C.q = max; }
  const erreur = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'choisir-erreur' }, C.erreur || '');
  const montrer = (m) => { C.erreur = m || null; erreur.textContent = m || ''; };
  const unite = ligne.unite || 'unité';

  // ----- nombre d'exemplaires à remplacer -----
  const champQ = el('input', { type: 'text', inputmode: 'numeric', value: String(C.q), 'aria-label': 'Exemplaires à remplacer', 'data-id': 'choisir-q', disabled: max < 1 ? true : null });
  champQ.addEventListener('change', (ev) => {
    const t = String(ev.target.value).trim();
    if (!/^\d+$/.test(t) || Number(t) < 1 || Number(t) > max) { C.erreur = 'Choisis un nombre entier entre 1 et ' + max + '.'; return dessiner(); }
    C.q = Number(t); C.erreur = null; dessiner();
  });
  const quantite = max >= 1
    ? el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Exemplaires à remplacer'),
      el('div', { class: 'qte-ligne' },
        el('button', { class: 'sec', 'data-id': 'choisir-moins', 'aria-label': 'Moins', disabled: C.q <= 1 ? true : null, onclick: () => { C.q -= 1; C.erreur = null; dessiner(); } }, '−'),
        champQ,
        el('button', { class: 'sec', 'data-id': 'choisir-plus', 'aria-label': 'Plus', disabled: C.q >= max ? true : null, onclick: () => { C.q += 1; C.erreur = null; dessiner(); } }, '+'),
        max > 1 ? el('button', { class: 'sec', 'data-id': 'choisir-tous', onclick: () => { C.q = max; C.erreur = null; dessiner(); } }, 'Tous') : null))
    : el('p', { class: 'note', 'data-id': 'choisir-tout-coche' }, 'Tous les exemplaires sont déjà cochés : décoche-les d\'abord pour pouvoir les remplacer.');

  // ----- articles proposés -----
  const detail = (o) => [
    o.dans_inventaire ? 'Stock : ' + formaterQuantite(o.stock_reel, unite) : (o.est_generique ? 'Article de la bibliothèque' : 'Pas dans ton inventaire'),
    o.deja_dans_la_checklist ? 'déjà ' + o.deja_dans_la_checklist + ' dans la check-list' : null,
  ].filter(Boolean).join(' · ');
  const options = info.options.map((o) => {
    const k = cleRef(o.ref); const choisi = C.choix === k;
    return el('button', { class: 'ligne' + (choisi ? ' choisi' : ''), 'data-id': 'choisir-option-' + k, 'aria-pressed': choisi ? 'true' : 'false',
      onclick: () => { C.choix = k; C.erreur = null; C.info = null; dessiner(); } },
      el('span', { class: 'article-nom' }, o.est_generique ? 'Revenir à l\'article générique' : o.nom), choisi ? el('span', { class: 'badge' }, 'Sélectionné') : null, el('br'),
      el('span', { class: 'note' }, (o.est_generique ? '« ' + o.nom + ' » · ' : '') + detail(o)));
  });

  // ----- avertissement de manque (non bloquant) : le stock de l'article choisi est renseigné et la check-list en demanderait davantage -----
  // On compte ce que la check-list demande déjà pour cet article, plus les exemplaires remplacés ; les autres évènements relèvent des alertes de manque (4c-4).
  const choisi = info.options.find((o) => cleRef(o.ref) === C.choix);
  let avertissement = null;
  if (choisi && max >= 1 && typeof choisi.stock_reel === 'number') {
    const total = choisi.deja_dans_la_checklist + C.q;
    if (total > choisi.stock_reel) {
      avertissement = el('p', { class: 'alerte', role: 'status', 'data-id': 'choisir-avertissement' },
        'Attention : le stock de « ' + choisi.nom + ' » est de ' + formaterQuantite(choisi.stock_reel, unite) + ' ; avec ce remplacement, la check-list en demande '
        + formaterQuantite(total, unite) + ' (il en manquera ' + formaterQuantite(total - choisi.stock_reel, unite) + '). Tu peux remplacer quand même.');
    }
  }

  // ----- création d'une variante (nom + stock ; le reste est hérité de l'article de la bibliothèque) -----
  let creation;
  if (C.creation) {
    const f = C.creation;
    creation = el('section', { class: 'carte', 'data-id': 'choisir-creation' }, el('h2', {}, 'Nouvelle variante de « ' + info.generique.nom + ' »'),
      champTexte(el, f, 'nom', { libelle: 'Nom (ex. marque et modèle)', id: 'choisir-creer-nom', maxlength: 200, surChangement: () => montrer(null) }),
      champStock(el, f, 'stock', { libelle: 'Stock réel', id: 'choisir-creer-stock', unite: () => unite, surChangement: () => montrer(null), erreur: montrer }),
      el('p', { class: 'note' }, 'Catégorie, type et unité sont ceux de « ' + info.generique.nom + ' ».'),
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'choisir-creer-valider', onclick: async () => {
          const s = lireSaisie(f.stock, unite);
          if (!s.ok) { C.erreur = 'Stock réel : ' + s.message; return dessiner(); }
          const nom = String(f.nom).trim();
          const r = await ctx.ecrire((etat) => Ops.creerVariante(etat, { variante_de: info.generique.ref.id, nom, stock_reel: s.valeur }));
          if (!r.ok) { C.erreur = r.message; return dessiner(); }
          C.creation = null; C.choix = cleRef(r.ref); C.erreur = null; C.info = 'Variante « ' + nom + ' » créée : elle est sélectionnée.'; dessiner(); } }, 'Créer la variante'),
        el('button', { class: 'sec', 'data-id': 'choisir-creer-annuler', onclick: () => { C.creation = null; C.erreur = null; dessiner(); } }, 'Annuler')));
  } else {
    creation = el('div', { class: 'actions' }, el('button', { class: 'sec', 'data-id': 'choisir-creer-ouvrir', onclick: () => { C.creation = { nom: '', stock: '' }; C.erreur = null; C.info = null; dessiner(); } }, 'Créer une variante'));
  }

  // ----- validation -----
  async function remplacer() {
    const opt = info.options.find((o) => cleRef(o.ref) === C.choix);
    if (!opt) { C.erreur = 'Choisis d\'abord un article dans la liste.'; return dessiner(); }
    const k = C.q;
    const r = await ctx.ecrire((etat) => Ops.substituerBesoin(etat, { besoin_id: C.besoin_id, ref_cible: opt.ref, quantite: k }));
    if (!r.ok) { C.erreur = r.message; return dessiner(); }
    CL.cibles.besoins.add(r.besoin_id); // la ligne créée ou augmentée est repérée au retour sur la liste « Par groupe »
    CL.message = k + ' exemplaire' + (k > 1 ? 's' : '') + ' de « ' + ligne.nom + ' » remplacé' + (k > 1 ? 's' : '') + ' par ' + (opt.est_generique ? 'l\'article générique « ' + opt.nom + ' »' : '« ' + opt.nom + ' »') + '.';
    CL.mode = 'liste'; CL.choisir = null; CL.ouvert = null; dessiner();
  }

  return [retour,
    el('section', { class: 'carte', 'data-id': 'panneau-choisir' }, el('h2', {}, 'Choisir mon article'),
      el('p', {}, el('span', { class: 'article-nom', 'data-id': 'choisir-nom' }, ligne.nom), ligne.est_variante ? el('span', { class: 'note' }, ' · variante de ' + ligne.generique_nom) : null),
      el('p', { class: 'note', 'data-id': 'choisir-resume' }, formaterQuantite(info.quantite, unite) + ' dans la check-list'
        + (max < info.quantite ? ' · ' + (max ? 'seuls ' + max + ' exemplaire' + (max > 1 ? 's' : '') + ' non coché' + (max > 1 ? 's' : '') + ' peuvent être remplacés' : 'tous cochés') : '')),
      quantite,
      info.options.length ? el('div', { 'data-id': 'choisir-options' }, el('h2', {}, 'Remplacer par'), options)
        : el('p', { class: 'note', 'data-id': 'choisir-aucune-variante' }, 'Tu n\'as pas encore de variante de « ' + info.generique.nom + ' » dans ton inventaire. Crée-en une ci-dessous.'),
      avertissement,
      C.info ? el('p', { class: 'ok', role: 'status', 'data-id': 'choisir-info' }, C.info) : null,
      creation, erreur,
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'choisir-valider', disabled: max < 1 ? true : null, onclick: remplacer }, 'Remplacer'),
        el('button', { class: 'sec', 'data-id': 'choisir-annuler', onclick: () => retourListe() }, 'Annuler')))];
}
