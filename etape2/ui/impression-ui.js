// Page « Imprimer la check-list » (étape 4f) : feuille en lecture seule, cases vides à cocher au stylo ; l'impression passe par celle de Chrome
// (imprimante ou « Enregistrer au format PDF »). Les boutons et la navigation sont masqués à l'impression (classe `no-print`, style @media print).
import { feuilleChecklist } from '../src/impression.js';
import { texteDates, nomsSports } from './evenements-ui.js';

export function pageImpression(ctx, e) {
  const { el, S } = ctx; const E = S.evt; const sports = ctx.donnees.sports || [];
  const f = feuilleChecklist(S.etat, e.id);
  const retour = () => { E.impression = false; ctx.rendre(); };
  const imprimer = () => { if (ctx.outils && ctx.outils.imprimer) ctx.outils.imprimer(); else if (typeof window !== 'undefined' && window.print) window.print(); };
  const caseVide = () => el('span', { class: 'case-papier', 'aria-hidden': 'true' });
  const ligne = (l, i) => el('div', { class: 'feuille-ligne', 'data-id': 'feuille-ligne' }, caseVide(),
    el('span', {}, el('span', { class: 'feuille-nom' }, l.nom), l.variante_de ? el('span', { class: 'feuille-note' }, ' (variante de ' + l.variante_de + ')') : null,
      l.quantite ? el('strong', { class: 'feuille-quantite' }, ' — ' + l.quantite) : null, l.note ? el('span', { class: 'feuille-note' }, ' · ' + l.note) : null));
  const bloc = (n) => el('div', { class: 'feuille-contenant niveau-' + n.niveau, 'data-id': 'feuille-contenant' },
    el('div', { class: 'feuille-ligne feuille-titre-contenant' }, caseVide(),
      el('span', {}, el('strong', { class: 'feuille-nom' }, n.nom),
        el('span', { class: 'feuille-note' }, n.case === 'charge' ? ' — à charger' : ' — présent dans « ' + n.parent_nom + ' »'))),
    n.vide ? el('div', { class: 'feuille-note feuille-vide' }, '(vide)') : null,
    n.lignes.map(ligne), n.sous.map(bloc));
  const unSeulGroupeSansTitre = f.hors.length === 1 && f.hors[0].hors_groupe;
  const infos = [texteDates(e), nomsSports(e, sports).join(', '), [e.lieu, e.adresse].filter(Boolean).join(' · ')].filter(Boolean);
  return el('div', { class: 'feuille', 'data-id': 'feuille-impression' },
    el('div', { class: 'actions no-print' },
      el('button', { 'data-id': 'imprimer', onclick: imprimer }, 'Imprimer'), el('button', { class: 'sec', 'data-id': 'retour-impression', onclick: retour }, 'Retour')),
    el('p', { class: 'note no-print', 'data-id': 'explication-impression' }, 'Chrome propose d\'imprimer ou d\'enregistrer la feuille en PDF. Une seule case par ligne : la quantité est écrite à côté du nom.'),
    el('h1', { 'data-id': 'feuille-titre' }, e.nom),
    infos.map((t, i) => el('div', { class: 'feuille-info', 'data-id': 'feuille-info-' + i }, t)),
    e.participants.length ? el('div', { class: 'feuille-info', 'data-id': 'feuille-participants' }, 'Participants : ' + e.participants.join(', ')) : null,
    f.vide ? el('p', { class: 'note', 'data-id': 'feuille-vide' }, 'La check-list est vide.') : null,
    f.contenants.length ? el('section', { 'data-id': 'feuille-contenants' }, el('h2', {}, 'Contenants'), f.contenants.map(bloc)) : null,
    f.hors.length ? el('section', { 'data-id': 'feuille-hors' }, el('h2', {}, 'Hors contenant'),
      f.hors.map((g) => el('div', { class: 'feuille-groupe', 'data-id': 'feuille-groupe' }, unSeulGroupeSansTitre ? null : el('h3', {}, g.nom), g.lignes.map(ligne)))) : null);
}
