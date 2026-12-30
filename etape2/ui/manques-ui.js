// 4c-4 (13/12/2026) : manques prévisionnels d'un événement — textes, panneau de synthèse en haut de la check-list, choix de priorité.
// Ce sont des alertes non bloquantes : elles ne modifient jamais un besoin.
import * as Ops from '../src/operations.js';
import * as K from '../src/checklist.js';
import { formaterQuantite } from '../src/inventaire-vue.js';
import { picto } from './pictos.js';

const dateCourte = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : '');
const quand = (x) => dateCourte(x.date) + (x.heure ? ' à ' + x.heure : '');
const MAX_AVANT = 3;

// Phrase décrivant un manque : combien il en manquera, et pourquoi (stock seul, ou événements antérieurs qui le consomment).
export function texteManque(m) {
  const q = (n) => formaterQuantite(n, m.unite || 'unité');
  // Formulation sans accord à gérer : « demandé : 2 unités, disponible pour cet événement : 1 unité ».
  let t = 'Il en manquera ' + q(m.manque) + ' (demandé : ' + q(m.requis) + ', disponible pour cet événement : ' + q(m.disponible);
  if (m.avant.length) {
    const noms = m.avant.slice(0, MAX_AVANT).map((x) => '« ' + x.nom + ' » (' + dateCourte(x.date) + ', ' + q(x.quantite) + ')');
    const reste = m.avant.length - MAX_AVANT;
    t += ' ; déjà prévu pour ' + noms.join(', ') + (reste > 0 ? ' et ' + reste + ' autre' + (reste > 1 ? 's' : '') : '');
  }
  t += ').';
  if (m.ex_aequo) t += ' À égalité exacte de date et d\'heure avec ' + m.egaux.map((x) => '« ' + x.nom + ' »').join(', ') + ' : choisis lequel passe en premier.';
  return t;
}

// Alerte discrète sous une ligne de la vue « Par groupe ».
export function alerteLigne(el, m, besoin_id) {
  return el('div', { class: 'alerte', role: 'note', 'data-id': 'alerte-manque-' + besoin_id }, 'Manque prévu. ' + texteManque(m));
}

// Panneau de synthèse (affiché dans les deux vues) : replié par défaut ; chaque article en manque avec son détail et, en cas d'égalité, le choix de priorité.
export function panneauManques({ ctx, e, CL, actif, dessiner, manques }) {
  const { el, S } = ctx;
  if (!actif || !manques.length) return null;
  const M = CL.manques; const n = manques.length;
  const entete = el('button', { class: 'lien', 'data-id': 'manques-voir', 'aria-expanded': M.ouvert ? 'true' : 'false',
    onclick: () => { M.ouvert = !M.ouvert; if (!M.ouvert) M.prio = null; dessiner(); } },
    '⚠ ' + n + ' article' + (n > 1 ? 's' : '') + ' ' + (n > 1 ? 'risquent' : 'risque') + ' de manquer · ' + (M.ouvert ? 'Masquer' : 'Voir'));
  async function choisir(m, premier) {
    const ordre = [premier, ...[{ id: e.id }, ...m.egaux].map((x) => x.id).filter((id) => id !== premier)];
    const r = await ctx.ecrire((etat) => Ops.ordonnerPriorites(etat, { evenement_ids: ordre }));
    if (r.ok) { M.prio = null; CL.erreur = null; CL.message = 'Priorité enregistrée.'; } else CL.erreur = r.message;
    dessiner();
  }
  const choixPriorite = (m) => {
    const candidats = [{ id: e.id, nom: e.nom, date: e.date_debut, heure: e.heure_debut || null }, ...m.egaux];
    return el('div', { class: 'fiche', 'data-id': 'priorite-' + m.cle },
      el('p', { class: 'note' }, 'Quel événement doit avoir « ' + m.nom + ' » en premier ? La priorité vaut pour tous les articles de ces événements, et s\'efface si tu changes la date ou l\'heure de début de l\'un d\'eux.'),
      el('div', { class: 'actions empile' }, candidats.map((c) => el('button', { class: 'sec', 'data-id': 'prio-' + m.cle + '-' + c.id, onclick: () => choisir(m, c.id) }, '« ' + c.nom + ' » en premier (' + quand(c) + ')'))),
      el('button', { class: 'lien', 'data-id': 'prio-fermer', onclick: () => { M.prio = null; dessiner(); } }, 'Fermer'));
  };
  return el('section', { class: 'carte', 'data-id': 'manques-previsus' }, entete,
    M.ouvert ? el('div', { class: 'carte manques-detail' }, manques.map((m) => el('div', { class: 'article', 'data-id': 'manque-' + m.cle },
      el('div', { class: 'manque-tete' }, picto(el, S.etat, m.ref, 'manque-picto-' + m.cle), el('span', { class: 'article-nom' }, m.nom)),
      el('span', { class: 'alerte', 'data-id': 'manque-texte-' + m.cle }, texteManque(m)),
      m.ex_aequo ? el('div', { class: 'actions empile' }, el('button', { class: 'sec', 'data-id': 'prio-ouvrir-' + m.cle, onclick: () => { M.prio = M.prio === m.cle ? null : m.cle; dessiner(); } }, 'Choisir la priorité')) : null,
      m.ex_aequo && M.prio === m.cle ? choixPriorite(m) : null))) : null);
}
