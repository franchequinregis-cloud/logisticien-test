// Écran de clôture d'un évènement (étape 4e-1). Rien n'est écrit avant « Confirmer la clôture » (une seule écriture : stock déduit + évènement terminé).
// Les consommables cochés sont proposés avec leur quantité cochée comme « consommée » ; chacune se modifie avec − / + ou au clavier.
// Aperçu en place (stock avant → après) sans redessiner la page, pour que l'appui sur « Confirmer » ne soit jamais perdu.
import * as Ops from '../src/operations.js';
import * as C from '../src/calculs.js';
import { apercuCloture } from '../src/cloture.js';
import { lireSaisie, appliquerBouton, formaterQuantite } from '../src/inventaire-vue.js';

export function ouvrirCloture(E, vue, evenementId) {
  const propositions = C.proposerConsommations(vue, evenementId);
  E.cloture = { id: evenementId, erreur: null, lignes: propositions.map((p, i) => ({ i, ref: p.ref, nom: p.nom, unite: p.unite, texte: String(p.quantite).replace('.', ',') })) };
}
// Valeur lue dans une ligne : vide = 0 (rien consommé).
const lire = (l) => { const r = lireSaisie(l.texte, l.unite); return r.ok ? { ok: true, valeur: r.valeur === null ? 0 : r.valeur } : r; };

export function pageCloture(ctx, e) {
  const { el, S } = ctx; const E = S.evt; const X = E.cloture;
  const retour = () => { E.cloture = null; ctx.rendre(); };
  const apercus = new Map(); // i -> conteneur du texte d'aperçu

  function majLigne(l) {
    const r = lire(l); const cible = apercus.get(l.i); if (!cible) return;
    if (!r.ok) { cible.replaceChildren(el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-cloture-' + l.i }, r.message)); return; }
    const a = apercuCloture(S.etat, [{ ref: l.ref, quantite: r.valeur }])[0];
    const avantApres = a.stock_avant === null ? 'Stock : non renseigné' : 'Stock : ' + formaterQuantite(a.stock_avant, l.unite) + ' → ' + formaterQuantite(a.stock_apres, l.unite);
    cible.replaceChildren(el('span', { class: 'note', 'data-id': 'apercu-cloture-' + l.i }, avantApres), a.note ? el('div', { class: 'note', 'data-id': 'note-cloture-' + l.i }, a.note) : '');
  }
  function pas(l, sens) {
    const r = lire(l);
    if (!r.ok) { majLigne(l); return; }
    l.texte = String(appliquerBouton(r.valeur, sens)).replace('.', ',');
    const champ = champs.get(l.i); if (champ) champ.value = l.texte;
    majLigne(l);
  }
  const champs = new Map();
  function ligne(l) {
    const champ = el('input', { type: 'text', inputmode: 'decimal', maxlength: 12, placeholder: '0', value: l.texte, 'data-id': 'conso-' + l.i, 'aria-label': 'Quantité consommée : ' + l.nom });
    champs.set(l.i, champ);
    const saisie = (ev) => { l.texte = ev.target.value; majLigne(l); };
    champ.addEventListener('input', saisie); champ.addEventListener('change', saisie);
    const zone = el('div', { 'data-id': 'zone-cloture-' + l.i }); apercus.set(l.i, zone);
    const bloc = el('div', { class: 'carte', 'data-id': 'ligne-cloture-' + l.i },
      el('div', { class: 'article-nom' }, l.nom),
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Consommé (' + (l.unite || 'unité') + ')'),
        el('div', { class: 'stepper' },
          el('button', { class: 'pm', type: 'button', 'aria-label': 'Moins : ' + l.nom, 'data-id': 'moins-conso-' + l.i, onclick: () => pas(l, -1) }, '−'),
          champ,
          el('button', { class: 'pm', type: 'button', 'aria-label': 'Plus : ' + l.nom, 'data-id': 'plus-conso-' + l.i, onclick: () => pas(l, +1) }, '+'))),
      zone);
    majLigne(l);
    return bloc;
  }

  async function confirmer() {
    const consommations = [];
    let erreur = false;
    for (const l of X.lignes) { const r = lire(l); if (!r.ok) { majLigne(l); erreur = true; } else consommations.push({ ref: l.ref, quantite: r.valeur }); }
    if (erreur) { X.erreur = 'Corrige les quantités indiquées avant de confirmer.'; ctx.rendre(); return; }
    const r = await ctx.ecrire((etat) => Ops.cloturerEvenement(etat, { evenement_id: e.id, consommations }));
    if (!r.ok) {
      // Évènement déjà clôturé, annulé ou disparu pendant que la page était ouverte : on revient à la fiche avec l'erreur (rien n'est déduit deux fois).
      if (r.code === 'EVENEMENT_NON_ACTIF' || r.code === 'INTROUVABLE') { E.cloture = null; E.erreur = r.message; } else X.erreur = r.message;
      ctx.rendre(); return;
    }
    E.cloture = null; E.message = 'Évènement clôturé.'; ctx.rendre();
  }

  const erreur = X.erreur; X.erreur = null;
  return el('div', {},
    el('button', { class: 'lien', 'data-id': 'retour-cloture', onclick: retour }, '← Retour à l\'évènement'),
    el('h1', {}, 'Clôturer « ' + e.nom + ' »'),
    el('p', { class: 'note', 'data-id': 'explication-cloture' }, 'Indique ce qui a été consommé : ces quantités seront déduites de ton stock réel (jamais sous 0). Les articles réutilisables et les contenants seront libérés. L\'évènement passera à « Terminé » et ne sera plus modifiable.'),
    erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-cloture' }, erreur) : null,
    X.lignes.length ? X.lignes.map(ligne) : el('p', { class: 'note', 'data-id': 'cloture-sans-consommable' }, 'Aucun consommable coché : la clôture ne modifiera aucun stock.'),
    el('div', { class: 'actions' },
      el('button', { 'data-id': 'confirmer-cloture', onclick: confirmer }, 'Confirmer la clôture'),
      el('button', { class: 'sec', 'data-id': 'annuler-cloture', onclick: retour }, 'Retour')));
}
