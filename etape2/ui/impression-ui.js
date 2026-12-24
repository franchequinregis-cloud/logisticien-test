// Page « Imprimer la check-list » (étape 4f) : feuille en lecture seule, cases vides à cocher au stylo ; l'impression passe par celle de Chrome
// (imprimante ou « Enregistrer au format PDF »). Les boutons et la navigation sont masqués à l'impression (classe `no-print`, style @media print).
// Mise en page (4f-0.3) : entête image DANS une marge de sécurité de 8 mm (haut, gauche, droite : le logo ne doit jamais être rogné par la zone non imprimable
// des imprimantes ni par le service d'impression d'Android), bords de l'image atténués vers le blanc ; titre et informations remontés dans la zone blanche de l'entête
// (sous la vague, moitié gauche) ; tout s'enchaîne à la suite, sans regroupement de blocs (pas de page quasi blanche) ; marge gauche 1,5 cm, quantité AVANT le nom, éléments « à charger »
// (contenants du premier niveau et articles hors contenant) au bord gauche, articles et sous-contenants décalés sous le nom (ou la photo) de leur contenant,
// date « imprimé le … » en bas de chaque page. Photo de contenant (4g-0.16) :
// boîte fixe à côté du nom ; « Imprimer » attend que les photos soient lues.
import { feuilleChecklist } from '../src/impression.js';
import { texteDates, nomsSports } from './evenements-ui.js';
import { vignettePhoto, photosParContenant } from './photos-ui.js';

export const IMAGE_ENTETE = 'data/entete-impression.jpg';
const dateJJMMAAAA = (iso) => { const [a, m, j] = String(iso).slice(0, 10).split('-'); return j + '/' + m + '/' + a; };

export function pageImpression(ctx, e) {
  const { el, S } = ctx; const E = S.evt; const sports = ctx.donnees.sports || [];
  // `outils.photosContenants` (source d'image directe par contenant) reste prioritaire : c'est l'emplacement prévu depuis la 4f.
  const directes = ctx.outils && ctx.outils.photosContenants ? ctx.outils.photosContenants(S.etat) : {};
  const photos = { ...photosParContenant(S.etat), ...directes };
  const attentes = [];
  const image = (n) => { if (directes[n.contenant_id]) return el('img', { class: 'feuille-photo', src: n.photo, alt: '', 'data-id': 'feuille-photo' });
    const img = vignettePhoto(ctx, n.photo, '', 'feuille-photo', 'feuille-photo'); if (img.pret) attentes.push(img.pret); return img; };
  const f = feuilleChecklist(S.etat, e.id, { photos });
  const aujourdhui = (ctx.outils && ctx.outils.aujourdhui ? ctx.outils.aujourdhui() : new Date().toISOString()).slice(0, 10);
  const retour = () => { E.impression = false; ctx.rendre(); };
  const imprimer = async () => { await Promise.all(attentes); if (ctx.outils && ctx.outils.imprimer) ctx.outils.imprimer(); else if (typeof window !== 'undefined' && window.print) window.print(); };
  const caseVide = () => el('span', { class: 'case-papier', 'aria-hidden': 'true' });
  // Ligne d'article : case, puis quantité en gras AVANT le nom (« 2 unités – Flasque souple »), puis variante et note.
  const ligne = (l) => el('div', { class: 'feuille-ligne', 'data-id': 'feuille-ligne' }, caseVide(),
    el('span', { class: 'feuille-texte' },
      l.quantite ? [el('strong', { class: 'feuille-quantite' }, l.quantite), ' – '] : null,
      el('span', { class: 'feuille-nom' }, l.nom),
      l.variante_de ? el('span', { class: 'feuille-note' }, ' (variante de ' + l.variante_de + ')') : null,
      l.note ? el('span', { class: 'feuille-note' }, ' · ' + l.note) : null));
  // Contenant : case, photo facultative (dans une boîte fixe : paysage ou portrait, l'image est contenue sans déformation), nom en gras plus grand.
  const bloc = (n) => el('div', { class: 'feuille-contenant niveau-' + n.niveau, 'data-id': 'feuille-contenant' },
    el('div', { class: 'feuille-ligne feuille-titre-contenant' }, caseVide(),
      n.photo ? image(n) : null,
      el('span', { class: 'feuille-texte' }, el('strong', { class: 'feuille-nom feuille-nom-contenant' }, n.nom),
        el('span', { class: 'feuille-note' }, n.case === 'charge' ? ' — à charger' : ' — présent dans « ' + n.parent_nom + ' »'))),
    el('div', { class: 'feuille-enfants' },
      n.vide ? el('div', { class: 'feuille-note feuille-vide', 'data-id': 'feuille-vide-contenant' }, '(vide)') : null,
      n.lignes.map(ligne), n.sous.map(bloc)));
  const infos = [texteDates(e), nomsSports(e, sports).join(', '), [e.lieu, e.adresse].filter(Boolean).join(' · ')].filter(Boolean);
  // « Hors contenant » : le titre reste avec ses deux premiers articles (jamais seul en bas de page) ; le reste s'enchaîne à la suite.
  const horsDebut = f.hors_lignes.slice(0, 2); const horsSuite = f.hors_lignes.slice(2);
  return el('div', { class: 'feuille', 'data-id': 'feuille-impression' },
    el('style', { 'data-id': 'feuille-date-style' }, '@page { @bottom-right { content: "imprimé le ' + dateJJMMAAAA(aujourdhui) + '"; font-size: 8pt; color: #777; text-align: right; padding-right: 10mm; } }'),
    el('div', { class: 'actions no-print' },
      el('button', { 'data-id': 'imprimer', onclick: imprimer }, 'Imprimer'), el('button', { class: 'sec', 'data-id': 'retour-impression', onclick: retour }, 'Retour')),
    el('p', { class: 'note no-print', 'data-id': 'explication-impression' }, 'Chrome propose d\'imprimer ou d\'enregistrer la feuille en PDF. Dans la fenêtre d\'impression : marges « Par défaut » et « En-têtes et pieds de page » décoché. Une seule case par ligne : la quantité est écrite avant le nom.'),
    el('div', { class: 'feuille-entete-zone', 'data-id': 'feuille-entete-zone' },
      el('img', { class: 'feuille-entete', src: IMAGE_ENTETE, alt: '#LOGISTICIEN — Préparer · Organiser · Profiter', 'data-id': 'feuille-entete' }),
      el('div', { class: 'feuille-entete-infos', 'data-id': 'feuille-entete-infos' },
        el('h1', { 'data-id': 'feuille-titre' }, e.nom),
        infos.map((t, i) => el('div', { class: 'feuille-info', 'data-id': 'feuille-info-' + i }, t)),
        e.participants.length ? el('div', { class: 'feuille-info', 'data-id': 'feuille-participants' }, 'Participants : ' + e.participants.join(', ')) : null)),
    el('div', { class: 'feuille-corps' },
      f.vide ? el('p', { class: 'note', 'data-id': 'feuille-vide' }, 'La check-list est vide.') : null,
      f.contenants.length ? el('section', { 'data-id': 'feuille-contenants' }, el('h2', {}, 'Contenants'), f.contenants.map(bloc)) : null,
      f.hors_lignes.length ? el('section', { 'data-id': 'feuille-hors' },
        el('div', { class: 'garde-ensemble' }, el('h2', {}, 'Hors contenant'), horsDebut.map(ligne)), horsSuite.map(ligne)) : null));
}
