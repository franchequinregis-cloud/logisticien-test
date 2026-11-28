import { test, vrai, egal } from './harnais.js';
import { etatNeuf, ok, evenement, besoin, stock, contenant } from './fabrique.js';
import * as Ops from '../src/operations.js';
import * as C from '../src/calculs.js';
import { refBib } from '../src/ids.js';

test('progression : À préparer, En cours, Prêt', () => {
  const e = etatNeuf(); const ev = evenement(e, 'Trail', '2026-12-05');
  const b1 = besoin(e, ev.checklist_id, 'NUT-011', 4); const b2 = besoin(e, ev.checklist_id, 'TEX-043', 1);
  egal(C.progression(e, ev.checklist_id).statut, 'A_PREPARER');
  ok(e, Ops.cocher(e, { placement_id: b2.placement_id, quantite_cochee: 1 }));
  let p = C.progression(e, ev.checklist_id);
  egal([p.requis, p.coche, p.statut, p.pourcentage], [5, 1, 'EN_COURS', 20]);
  ok(e, Ops.cocher(e, { placement_id: b1.placement_id, quantite_cochee: 4 }));
  egal(C.progression(e, ev.checklist_id).statut, 'PRET');
});
test('progression : une check-list vide est « À préparer », sans division par zéro', () => {
  const e = etatNeuf(); const ev = evenement(e, 'Vide', '2026-12-05');
  egal(C.progression(e, ev.checklist_id), { requis: 0, coche: 0, pourcentage: 0, statut: 'A_PREPARER' });
});
test('disponible : stock non renseigné = inconnu (null), jamais illimité ni zéro', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  besoin(e, ev.checklist_id, 'NUT-011', 2);
  egal(C.disponiblePourEvenement(e, refBib('NUT-011'), ev.evenement_id), null);
});
test('contenant : disponible tant que rien n\'est coché, mobilisé dès qu\'un article y est coché', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const sac = contenant(e, ev.checklist_id, 'Sac Reebok');
  const b = besoin(e, ev.checklist_id, 'TEX-043', 1);
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id }));
  egal(C.contenantMobilise(e, sac.contenant_id), false);
  const p = e.lister('checklist_placements')[0];
  ok(e, Ops.cocher(e, { placement_id: p.id, quantite_cochee: 1 }));
  egal(C.contenantMobilise(e, sac.contenant_id), true);
});
test('contenant : un sous-contenant mobilisé mobilise son parent', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const valise = contenant(e, ev.checklist_id, 'Valise'); const trousse = contenant(e, ev.checklist_id, 'Trousse');
  ok(e, Ops.imbriquerContenant(e, { checklist_contenant_id: trousse.checklist_contenant_id, parent_id: valise.checklist_contenant_id }));
  const b = besoin(e, ev.checklist_id, 'SOI-011', 1);
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: trousse.checklist_contenant_id }));
  ok(e, Ops.cocher(e, { placement_id: e.lister('checklist_placements')[0].id, quantite_cochee: 1 }));
  egal([C.contenantMobilise(e, trousse.contenant_id), C.contenantMobilise(e, valise.contenant_id)], [true, true]);
});
test('contenant : un événement terminé ne mobilise plus rien', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const sac = contenant(e, ev.checklist_id, 'Sac');
  const b = besoin(e, ev.checklist_id, 'TEX-043', 1);
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id }));
  ok(e, Ops.cocher(e, { placement_id: e.lister('checklist_placements')[0].id, quantite_cochee: 1 }));
  ok(e, Ops.cloturerEvenement(e, { evenement_id: ev.evenement_id }));
  egal(C.contenantMobilise(e, sac.contenant_id), false);
});
test('alerte de stock : exemple de Régis, 10 barres souhaitées, 3 consommées, stock 7, manque 3', () => {
  const e = etatNeuf(); stock(e, 'NUT-012', 10, 10);
  egal(C.articlesAAcheter(e).compteur, 0);
  const ev = evenement(e, 'Sortie', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'NUT-012', 3);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 3 }));
  ok(e, Ops.cloturerEvenement(e, { evenement_id: ev.evenement_id }));
  const a = C.articlesAAcheter(e);
  egal(a.compteur, 1);
  const x = a.groupes[0].articles[0];
  egal([x.stock_reel, x.stock_souhaite, x.manque], [7, 10, 3]);
});
test('alerte de stock : aucune alerte si le stock réel ou le stock souhaité n\'est pas renseigné', () => {
  const e = etatNeuf(); stock(e, 'NUT-011', 2, null); stock(e, 'NUT-012', null, 10);
  egal(C.articlesAAcheter(e).compteur, 0);
});
test('alerte de stock : un souhaité à 0 ne déclenche jamais de réapprovisionnement', () => {
  const e = etatNeuf(); stock(e, 'NUT-011', 0, 0);
  egal(C.articlesAAcheter(e).compteur, 0);
});
test('articles à acheter : regroupés par catégorie, triés par nom', () => {
  const e = etatNeuf(); stock(e, 'NUT-012', 1, 5); stock(e, 'NUT-011', 1, 5); stock(e, 'SOI-011', 0, 2);
  const g = C.articlesAAcheter(e).groupes;
  egal(g.length, 2); egal(g.map((x) => x.categorie), ['Nutrition et hydratation', 'Soins et hygiène']);
  vrai(g[0].articles[0].nom.localeCompare(g[0].articles[1].nom, 'fr') < 0);
});
test('manque prévisionnel : l\'événement le plus proche est prioritaire', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 1, null);
  const tard = evenement(e, 'Tard', '2026-12-20'); const tot = evenement(e, 'Tôt', '2026-12-06');
  besoin(e, tard.checklist_id, 'TEX-043', 1); besoin(e, tot.checklist_id, 'TEX-043', 1);
  const m = C.manquePrevisionnel(e);
  egal(m.length, 1); egal(m[0].evenement_id, tard.evenement_id); egal(m[0].manque, 1);
});
test('manque prévisionnel : égalité exacte de date et d\'heure → arbitrage demandé, puis choix de l\'utilisateur', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 1, null);
  const a = evenement(e, 'A', '2026-12-06', '09:00'); const b = evenement(e, 'B', '2026-12-06', '09:00');
  besoin(e, a.checklist_id, 'TEX-043', 1); besoin(e, b.checklist_id, 'TEX-043', 1);
  let m = C.manquePrevisionnel(e);
  egal(m.length, 1); egal(m[0].ex_aequo, true);
  ok(e, Ops.choisirPriorite(e, { evenement_id: b.evenement_id, priorite: 0 }));
  ok(e, Ops.choisirPriorite(e, { evenement_id: a.evenement_id, priorite: 1 }));
  m = C.manquePrevisionnel(e);
  egal(m[0].evenement_id, a.evenement_id); egal(m[0].ex_aequo, false);
});
test('manque prévisionnel : stock non renseigné → aucune alerte ; contenants ignorés', () => {
  const e = etatNeuf(); const a = evenement(e, 'A', '2026-12-06'); const b = evenement(e, 'B', '2026-12-07');
  besoin(e, a.checklist_id, 'TEX-043', 1); besoin(e, b.checklist_id, 'TEX-043', 1);
  besoin(e, a.checklist_id, 'SAC-002', 1); besoin(e, b.checklist_id, 'SAC-002', 1);
  egal(C.manquePrevisionnel(e).length, 0);
});
test('manque prévisionnel : un événement terminé ou annulé ne compte plus', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 1, null);
  const a = evenement(e, 'A', '2026-12-06'); const b = evenement(e, 'B', '2026-12-07');
  besoin(e, a.checklist_id, 'TEX-043', 1); besoin(e, b.checklist_id, 'TEX-043', 1);
  egal(C.manquePrevisionnel(e).length, 1);
  ok(e, Ops.annulerEvenement(e, { evenement_id: a.evenement_id }));
  egal(C.manquePrevisionnel(e).length, 0);
});
test('consommations proposées : uniquement les consommables cochés', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-06');
  const g = besoin(e, ev.checklist_id, 'NUT-011', 4); const t = besoin(e, ev.checklist_id, 'TEX-043', 1);
  ok(e, Ops.cocher(e, { placement_id: g.placement_id, quantite_cochee: 3 }));
  ok(e, Ops.cocher(e, { placement_id: t.placement_id, quantite_cochee: 1 }));
  const p = C.proposerConsommations(e, ev.evenement_id);
  egal(p.map((x) => [x.ref.id, x.quantite]), [['NUT-011', 3]]);
});
