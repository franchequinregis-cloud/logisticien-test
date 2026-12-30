// Écran de clôture d'un événement (étape 4e-1). Rien n'est écrit avant « Confirmer la clôture » (une seule écriture : stock déduit + événement terminé).
// Chaque consommable coché affiche « Emporté » (quantité cochée) ; on saisit « Rapporté » (0 par défaut) avec − / + ou au clavier.
// Consommé = emporté − rapporté. Un « Rapporté » supérieur à l'« Emporté » est refusé (décision du 24/12).
// Aperçu en place (stock avant → après) sans redessiner la page, pour que l'appui sur « Confirmer » ne soit jamais perdu.
import * as Ops from '../src/operations.js';
import * as C from '../src/calculs.js';
import { apercuCloture } from '../src/cloture.js';
import { lireSaisie, appliquerBouton, formaterQuantite } from '../src/inventaire-vue.js';
import { picto } from './pictos.js';

export function ouvrirCloture(E, vue, evenementId) {
  const propositions = C.proposerConsommations(vue, evenementId);
  E.cloture = { id: evenementId, erreur: null, lignes: propositions.map((p, i) => ({ i, ref: p.ref, nom: p.nom, unite: p.unite, emporte: p.quantite, texte: '0' })) };
}
const arrondi = (n) => Math.round(n * 1e6) / 1e6;
// Lecture d'une ligne : vide = 0 rapporté (tout est consommé). Renvoie le rapporté et le consommé qui en découle.
const lire = (l) => {
  const r = lireSaisie(l.texte, l.unite);
  if (!r.ok) return { ok: false, message: r.message.replace('pour « Non renseigné »', 'pour 0') };
  const rapporte = r.valeur === null ? 0 : r.valeur;
  if (rapporte > l.emporte) return { ok: false, valeur: rapporte, message: 'Tu ne peux pas rapporter plus que ce que tu as emporté (' + formaterQuantite(l.emporte, l.unite) + ').' };
  return { ok: true, valeur: rapporte, consomme: arrondi(l.emporte - rapporte) };
};

export function pageCloture(ctx, e, entete) {
  const { el, S } = ctx; const E = S.evt; const X = E.cloture;
  const retour = () => { E.cloture = null; ctx.rendre(); };
  const apercus = new Map(); // i -> conteneur du texte d'aperçu

  function majLigne(l) {
    const r = lire(l); const cible = apercus.get(l.i); if (!cible) return;
    const saisi = champs.get(l.i); if (saisi) saisi.classList[r.ok ? 'remove' : 'add']('ko');
    if (!r.ok) { cible.replaceChildren(el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-cloture-' + l.i }, r.message)); return; }
    const a = apercuCloture(S.etat, [{ ref: l.ref, quantite: r.consomme }])[0];
    const avantApres = a.stock_avant === null ? 'Stock : non renseigné' : 'Stock : ' + formaterQuantite(a.stock_avant, l.unite) + ' → ' + formaterQuantite(a.stock_apres, l.unite);
    cible.replaceChildren(el('div', { class: 'consomme', 'data-id': 'consomme-cloture-' + l.i }, 'Consommé : ' + formaterQuantite(r.consomme, l.unite)), el('div', { class: 'consomme', 'data-id': 'apercu-cloture-' + l.i }, avantApres), a.note ? el('div', { class: 'note-stock', 'data-id': 'note-cloture-' + l.i }, a.note) : '');
  }
  function pas(l, sens) {
    const r = lire(l);
    if (r.valeur === undefined) { majLigne(l); return; } // texte illisible : on ne l'écrase pas
    l.texte = String(appliquerBouton(r.valeur, sens)).replace('.', ',');
    const champ = champs.get(l.i); if (champ) champ.value = l.texte;
    majLigne(l);
  }
  const champs = new Map();
  function ligne(l) {
    const champ = el('input', { type: 'text', inputmode: 'decimal', maxlength: 12, placeholder: '0', value: l.texte, 'data-id': 'rapporte-' + l.i, 'aria-label': 'Quantité rapportée : ' + l.nom });
    champs.set(l.i, champ);
    const saisie = (ev) => { l.texte = ev.target.value; majLigne(l); };
    champ.addEventListener('input', saisie); champ.addEventListener('change', saisie);
    const zone = el('div', { 'data-id': 'zone-cloture-' + l.i }); apercus.set(l.i, zone);
    const bloc = el('div', { class: 'carte ligne-cloture', 'data-id': 'ligne-cloture-' + l.i },
      el('div', { class: 'tete-cloture' }, picto(el, S.etat, l.ref, 'picto-cloture-' + l.i, 'grand'), el('div', { class: 'article-nom' }, l.nom)),
      el('div', { class: 'emporte', 'data-id': 'emporte-cloture-' + l.i }, 'Emporté : ', el('strong', {}, formaterQuantite(l.emporte, l.unite))),
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Rapporté (' + (l.unite || 'unité') + ')'),
        el('div', { class: 'stepper' },
          el('button', { class: 'pm', type: 'button', 'aria-label': 'Moins : ' + l.nom, 'data-id': 'moins-rapporte-' + l.i, onclick: () => pas(l, -1) }, '−'),
          champ,
          el('button', { class: 'pm', type: 'button', 'aria-label': 'Plus : ' + l.nom, 'data-id': 'plus-rapporte-' + l.i, onclick: () => pas(l, +1) }, '+'))),
      zone);
    majLigne(l);
    return bloc;
  }

  async function confirmer() {
    const consommations = [];
    let erreur = false;
    for (const l of X.lignes) { const r = lire(l); if (!r.ok) { majLigne(l); erreur = true; } else consommations.push({ ref: l.ref, quantite: r.consomme }); }
    if (erreur) { X.erreur = 'Corrige les quantités indiquées avant de confirmer.'; ctx.rendre(); return; }
    const r = await ctx.ecrire((etat) => Ops.cloturerEvenement(etat, { evenement_id: e.id, consommations }));
    if (!r.ok) {
      // Événement déjà clôturé, annulé ou disparu pendant que la page était ouverte : on revient à la fiche avec l'erreur (rien n'est déduit deux fois).
      if (r.code === 'EVENEMENT_NON_ACTIF' || r.code === 'INTROUVABLE') { E.cloture = null; E.erreur = r.message; } else X.erreur = r.message;
      ctx.rendre(); return;
    }
    E.cloture = null; E.message = 'Événement clôturé.'; ctx.rendre();
  }

  const erreur = X.erreur; X.erreur = null;
  return el('div', { class: 'page-cloture' },
    entete(retour),
    el('h1', { class: 'titre-cloture' }, 'Clôturer l\'événement'),
    el('p', { class: 'note', 'data-id': 'explication-cloture' }, 'Indique ce que tu rapportes : le reste est compté comme consommé et déduit de ton stock réel (jamais sous 0). Les articles réutilisables et les contenants seront libérés. L\'événement passera à « Terminé » et ne sera plus modifiable.'),
    erreur ? el('div', { class: 'erreur-champ bloc-erreur', role: 'alert', 'data-id': 'erreur-cloture' }, erreur) : null,
    X.lignes.length ? X.lignes.map(ligne) : el('p', { class: 'carte', 'data-id': 'cloture-sans-consommable' }, 'Aucun consommable coché : la clôture ne modifiera aucun stock.'),
    el('div', { class: 'actions' },
      el('button', { 'data-id': 'confirmer-cloture', onclick: confirmer }, 'Confirmer la clôture'),
      el('button', { class: 'sec', 'data-id': 'annuler-cloture', onclick: retour }, 'Retour')));
}
