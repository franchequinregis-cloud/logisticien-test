import { test, vrai, egal } from './harnais.js';
import { etatNeuf, ok, evenement, besoin, stock, contenant, somme } from './fabrique.js';
import * as Ops from '../src/operations.js';
import * as C from '../src/calculs.js';
import { refBib, refPerso } from '../src/ids.js';
import { modelesReference } from './donnees.js';

const placements = (e, besoin_id) => e.lister('checklist_placements', (p) => p.besoin_id === besoin_id);

// ---------- Profils, inventaire, contenants ----------
test('profil : nom obligatoire et unique', () => {
  const e = etatNeuf();
  egal(Ops.creerProfil(e, { nom: '  ' }).code, 'NOM_VIDE');
  ok(e, Ops.creerProfil(e, { nom: 'Clara' }));
  egal(Ops.creerProfil(e, { nom: ' clara ' }).code, 'NOM_EXISTANT');
});
test('inventaire : « non renseigné » (null) est distinct de zéro, undefined laisse inchangé', () => {
  const e = etatNeuf();
  stock(e, 'NUT-011', null, 6);
  let i = C.trouverInventaire(e, refBib('NUT-011'));
  egal([i.stock_reel, i.stock_souhaite], [null, 6]);
  ok(e, Ops.definirStock(e, { ref: refBib('NUT-011'), stock_reel: 0 }));
  i = C.trouverInventaire(e, refBib('NUT-011'));
  egal([i.stock_reel, i.stock_souhaite], [0, 6]);
  egal(e.lister('inventaire_articles').length, 1);
});
test('inventaire : stock négatif refusé ; un contenant n\'a pas de stock', () => {
  const e = etatNeuf();
  egal(Ops.definirStock(e, { ref: refBib('NUT-011'), stock_reel: -1 }).code, 'STOCK_INVALIDE');
  egal(Ops.definirStock(e, { ref: refBib('SAC-002'), stock_reel: 1 }).code, 'CONTENANT');
});
test('« J\'ai acheté » : s\'ajoute au stock réel, achat partiel autorisé, recalcul immédiat', () => {
  const e = etatNeuf(); stock(e, 'NUT-011', 7, 10);
  ok(e, Ops.jAiAchete(e, { ref: refBib('NUT-011'), quantite: 2 }));
  egal(C.articlesAAcheter(e).groupes[0].articles[0].manque, 1);
  ok(e, Ops.jAiAchete(e, { ref: refBib('NUT-011'), quantite: 1 }));
  egal(C.articlesAAcheter(e).compteur, 0);
  egal(Ops.jAiAchete(e, { ref: refBib('NUT-011'), quantite: 0 }).code, 'QUANTITE_INVALIDE');
});
test('« J\'ai acheté » : refusé si le stock réel n\'est pas renseigné', () => {
  const e = etatNeuf(); stock(e, 'NUT-011', null, 10);
  egal(Ops.jAiAchete(e, { ref: refBib('NUT-011'), quantite: 2 }).code, 'STOCK_NON_RENSEIGNE');
});
test('contenant : nom unique, conservé tel quel', () => {
  const e = etatNeuf();
  ok(e, Ops.creerContenant(e, { nom: 'Sac Reebok' }));
  egal(Ops.creerContenant(e, { nom: 'sac reebok' }).code, 'NOM_EXISTANT');
  egal(e.lister('contenants')[0].nom, 'Sac Reebok');
});

// ---------- Événements et check-lists ----------
test('événement : dates et heures validées', () => {
  const e = etatNeuf();
  egal(Ops.creerEvenement(e, { nom: 'X', date_debut: '05/12/2026' }).code, 'DATE_INVALIDE');
  egal(Ops.creerEvenement(e, { nom: 'X', date_debut: '2026-12-05', heure_debut: '25:00' }).code, 'HEURE_INVALIDE');
  egal(Ops.creerEvenement(e, { nom: '', date_debut: '2026-12-05' }).code, 'NOM_VIDE');
});
test('ajouter un besoin : un placement « Hors contenant », rien de coché ni de réservé', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 3);
  const ps = placements(e, b.besoin_id);
  egal([ps.length, ps[0].quantite, ps[0].quantite_cochee, ps[0].checklist_contenant_id], [1, 3, 0, null]);
});
test('ajouter un besoin : quantité entière ≥ 1, article connu', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  egal(Ops.ajouterBesoin(e, { checklist_id: ev.checklist_id, ref: refBib('NUT-011'), quantite: 0 }).code, 'QUANTITE_INVALIDE');
  egal(Ops.ajouterBesoin(e, { checklist_id: ev.checklist_id, ref: refBib('NUT-011'), quantite: 1.5 }).code, 'QUANTITE_INVALIDE');
  egal(Ops.ajouterBesoin(e, { checklist_id: ev.checklist_id, ref: refBib('XXX-999'), quantite: 1 }).code, 'ARTICLE_INCONNU');
});
test('composer depuis un modèle : groupes, quantités, provenance ; rien de coché', () => {
  const e = etatNeuf(); const ev = evenement(e, 'Foot', '2026-12-05');
  const m = modelesReference.modeles.find((x) => x.id === 'ref-football');
  const total = m.groupes.reduce((s, g) => s + g.lignes.length, 0);
  const r = ok(e, Ops.composerDepuisModele(e, { checklist_id: ev.checklist_id, modele: m }));
  egal(r.ajoutes, total);
  egal(C.besoinsDeChecklist(e, ev.checklist_id).length, total);
  egal(e.lister('checklist_groupes').length, m.groupes.length);
  egal(C.progression(e, ev.checklist_id).coche, 0);
  vrai(C.besoinsDeChecklist(e, ev.checklist_id).every((b) => b.provenance.type === 'modele' && b.provenance.modele_id === 'ref-football'));
});
test('composer deux modèles : enrichit sans fusionner ni remplacer ; les doublons sont signalés avant', () => {
  const e = etatNeuf(); const ev = evenement(e, 'Week-end', '2026-12-05');
  const a = modelesReference.modeles.find((x) => x.id === 'ref-ski-fond-skate');
  const b = modelesReference.modeles.find((x) => x.id === 'ref-ski-fond-classic');
  ok(e, Ops.composerDepuisModele(e, { checklist_id: ev.checklist_id, modele: a }));
  const avant = C.besoinsDeChecklist(e, ev.checklist_id).length;
  const doublons = Ops.doublonsAvecModele(e, { checklist_id: ev.checklist_id, modele: b });
  vrai(doublons.length > 40, 'les deux modèles de ski de fond partagent beaucoup d\'articles');
  ok(e, Ops.composerDepuisModele(e, { checklist_id: ev.checklist_id, modele: b }));
  const apres = C.besoinsDeChecklist(e, ev.checklist_id).length;
  egal(apres, avant + b.groupes.reduce((s, g) => s + g.lignes.length, 0));
  egal(e.lister('checklist_groupes').length, a.groupes.length, 'les groupes de même nom sont réutilisés');
});
test('une ligne « contenant » d\'un modèle devient un contenant à associer, puis associé', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'SAC-002', 1);
  egal(e.lire('checklist_besoins', b.besoin_id).contenant_associe_id, null);
  const c = ok(e, Ops.creerContenant(e, { nom: 'Sac Reebok' }));
  ok(e, Ops.associerContenant(e, { besoin_id: b.besoin_id, contenant_id: c.id }));
  egal(e.lire('checklist_besoins', b.besoin_id).contenant_associe_id, c.id);
  egal(e.lister('checklist_contenants').length, 1);
  egal(Ops.associerContenant(e, { besoin_id: besoin(e, ev.checklist_id, 'NUT-011', 1).besoin_id, contenant_id: c.id }).code, 'PAS_UN_CONTENANT');
});
test('sous-contenant : pas de cycle', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const a = contenant(e, ev.checklist_id, 'A'); const b = contenant(e, ev.checklist_id, 'B');
  ok(e, Ops.imbriquerContenant(e, { checklist_contenant_id: b.checklist_contenant_id, parent_id: a.checklist_contenant_id }));
  egal(Ops.imbriquerContenant(e, { checklist_contenant_id: a.checklist_contenant_id, parent_id: b.checklist_contenant_id }).code, 'CYCLE');
  egal(Ops.imbriquerContenant(e, { checklist_contenant_id: a.checklist_contenant_id, parent_id: a.checklist_contenant_id }).code, 'CYCLE');
});

// ---------- Placements : déplacements ----------
test('déplacer tout : le besoin reste unique, la coche est conservée, aucun doublon', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const sac = contenant(e, ev.checklist_id, 'Sac');
  const b = besoin(e, ev.checklist_id, 'TEX-043', 1);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 1 }));
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id }));
  const ps = placements(e, b.besoin_id);
  egal([ps.length, ps[0].checklist_contenant_id, ps[0].quantite_cochee], [1, sac.checklist_contenant_id, 1]);
  egal(C.besoinsDeChecklist(e, ev.checklist_id).length, 1);
});
test('déplacer une partie : scission, coches conservées, somme des quantités inchangée', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const sac = contenant(e, ev.checklist_id, 'Sac');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 6);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 4 }));
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id, quantite: 3 }));
  const ps = placements(e, b.besoin_id);
  egal(ps.length, 2); egal(somme(e, b.besoin_id), 6);
  const dans = ps.find((p) => p.checklist_contenant_id === sac.checklist_contenant_id);
  const hors = ps.find((p) => p.checklist_contenant_id === null);
  egal([dans.quantite, dans.quantite_cochee, hors.quantite, hors.quantite_cochee], [3, 3, 3, 1]);
  egal(ps.reduce((s, p) => s + p.quantite_cochee, 0), 4);
});
test('déplacer : le choix des exemplaires cochés est contrôlé', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const sac = contenant(e, ev.checklist_id, 'Sac');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 4);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 1 }));
  egal(Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id, quantite: 2, cochees: 2 }).code, 'COCHEES_INVALIDES');
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id, quantite: 2, cochees: 0 }));
  const dans = placements(e, b.besoin_id).find((p) => p.checklist_contenant_id === sac.checklist_contenant_id);
  egal([dans.quantite, dans.quantite_cochee], [2, 0]);
});
test('déplacer vers un contenant qui contient déjà l\'article : les placements fusionnent', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const sac = contenant(e, ev.checklist_id, 'Sac');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 4);
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id, quantite: 1 }));
  const hors = placements(e, b.besoin_id).find((p) => p.checklist_contenant_id === null);
  ok(e, Ops.deplacerPlacement(e, { placement_id: hors.id, vers: sac.checklist_contenant_id, quantite: 2 }));
  const ps = placements(e, b.besoin_id);
  egal(ps.length, 2); egal(ps.find((p) => p.checklist_contenant_id === sac.checklist_contenant_id).quantite, 3); egal(somme(e, b.besoin_id), 4);
});
test('déplacement : ne change ni le stock, ni les disponibilités, ni la réservation', () => {
  const e = etatNeuf(); stock(e, 'NUT-011', 6, null); const ev = evenement(e, 'A', '2026-12-05');
  const sac = contenant(e, ev.checklist_id, 'Sac'); const autre = contenant(e, ev.checklist_id, 'Valise');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 4);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 4 }));
  const avant = JSON.stringify([...C.cocheesParEvenement(e, refBib('NUT-011'))]);
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id }));
  ok(e, Ops.deplacerPlacement(e, { placement_id: placements(e, b.besoin_id)[0].id, vers: autre.checklist_contenant_id }));
  egal(JSON.stringify([...C.cocheesParEvenement(e, refBib('NUT-011'))]), avant);
  egal(C.stockReel(e, refBib('NUT-011')), 6);
});
test('déplacer vers un contenant d\'une autre check-list : refusé', () => {
  const e = etatNeuf(); const a = evenement(e, 'A', '2026-12-05'); const b2 = evenement(e, 'B', '2026-12-06');
  const sacB = contenant(e, b2.checklist_id, 'Sac B');
  const b = besoin(e, a.checklist_id, 'NUT-011', 1);
  egal(Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sacB.checklist_contenant_id }).code, 'CONTENANT_INVALIDE');
});

// ---------- Cocher, réserver ----------
test('cocher : un exemplaire placé est réservé ; décocher le libère', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 1, null);
  const a = evenement(e, 'A', '2026-12-05'); const b2 = evenement(e, 'B', '2026-12-06');
  const ba = besoin(e, a.checklist_id, 'TEX-043', 1); const bb = besoin(e, b2.checklist_id, 'TEX-043', 1);
  ok(e, Ops.cocher(e, { placement_id: ba.placement_id, quantite_cochee: 1 }));
  const r = Ops.cocher(e, { placement_id: bb.placement_id, quantite_cochee: 1 });
  egal(r.code, 'RESERVE_AUTRE_EVENEMENT'); egal(r.evenements.map((x) => x.nom), ['A']); egal(r.disponible, 0);
  egal(placements(e, bb.besoin_id)[0].quantite_cochee, 0, 'la ligne reste dans la check-list, non cochée');
  ok(e, Ops.cocher(e, { placement_id: ba.placement_id, quantite_cochee: 0 }));
  ok(e, Ops.cocher(e, { placement_id: bb.placement_id, quantite_cochee: 1 }));
});
test('cocher : la même ligne dans plusieurs check-lists est autorisée, seule la coche est exclusive', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 2, null);
  const a = evenement(e, 'A', '2026-12-05'); const b2 = evenement(e, 'B', '2026-12-06');
  const ba = besoin(e, a.checklist_id, 'TEX-043', 2); const bb = besoin(e, b2.checklist_id, 'TEX-043', 2);
  ok(e, Ops.cocher(e, { placement_id: ba.placement_id, quantite_cochee: 1 }));
  ok(e, Ops.cocher(e, { placement_id: bb.placement_id, quantite_cochee: 1 }));
  egal(Ops.cocher(e, { placement_id: bb.placement_id, quantite_cochee: 2 }).code, 'RESERVE_AUTRE_EVENEMENT');
});
test('cocher : jamais de décochage automatique quand un événement plus proche a besoin de l\'article', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 1, null);
  const loin = evenement(e, 'Loin', '2026-12-30'); const pres = evenement(e, 'Près', '2026-12-02');
  const bl = besoin(e, loin.checklist_id, 'TEX-043', 1); const bp = besoin(e, pres.checklist_id, 'TEX-043', 1);
  ok(e, Ops.cocher(e, { placement_id: bl.placement_id, quantite_cochee: 1 }));
  egal(Ops.cocher(e, { placement_id: bp.placement_id, quantite_cochee: 1 }).code, 'RESERVE_AUTRE_EVENEMENT');
  egal(placements(e, bl.besoin_id)[0].quantite_cochee, 1);
});
test('cocher : plus que le stock réel → STOCK_INSUFFISANT (même sans autre événement)', () => {
  const e = etatNeuf(); stock(e, 'NUT-011', 3, null); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 6);
  const r = Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 4 });
  egal(r.code, 'STOCK_INSUFFISANT'); egal(r.disponible, 3);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 3 }));
});
test('cocher un article absent de l\'inventaire : ajouté avec un stock « non renseigné », sans blocage (règle A)', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 2);
  egal(e.lister('inventaire_articles').length, 0);
  const r = ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 2 }));
  egal(r.inventaire_ajoute, true);
  const i = C.trouverInventaire(e, refBib('NUT-011'));
  egal([i.stock_reel, i.stock_souhaite], [null, null]);
});
test('cocher avec un stock non renseigné : pas de contrôle de double réservation', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', null, null);
  const a = evenement(e, 'A', '2026-12-05'); const b2 = evenement(e, 'B', '2026-12-06');
  const ba = besoin(e, a.checklist_id, 'TEX-043', 1); const bb = besoin(e, b2.checklist_id, 'TEX-043', 1);
  ok(e, Ops.cocher(e, { placement_id: ba.placement_id, quantite_cochee: 1 }));
  ok(e, Ops.cocher(e, { placement_id: bb.placement_id, quantite_cochee: 1 }));
});
test('cocher un contenant (ligne de modèle) : pas de stock, pas d\'ajout à l\'inventaire', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'SAC-002', 1);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 1 }));
  egal(e.lister('inventaire_articles').length, 0);
});
test('cocher : valeurs invalides refusées', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 2);
  for (const v of [-1, 3, 1.5, '1']) egal(Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: v }).code, 'QUANTITE_INVALIDE');
});
test('une opération refusée ne modifie rien', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 1, null); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'TEX-043', 2);
  const avant = JSON.stringify([...e.stores.checklist_placements]);
  egal(Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 2 }).ok, false);
  egal(JSON.stringify([...e.stores.checklist_placements]), avant);
});

// ---------- Quantités, retrait, suppression de contenant ----------
test('quantité en hausse : les nouveaux exemplaires restent à préparer, Hors contenant', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 2);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 2 }));
  ok(e, Ops.modifierQuantiteBesoin(e, { besoin_id: b.besoin_id, quantite: 5 }));
  egal(somme(e, b.besoin_id), 5);
  egal(C.progression(e, ev.checklist_id).coche, 2);
  egal(e.lire('checklist_besoins', b.besoin_id).quantite_requise, 5);
});
test('quantité en baisse : on retire d\'abord les non cochés, sans confirmation', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 5);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 2 }));
  ok(e, Ops.modifierQuantiteBesoin(e, { besoin_id: b.besoin_id, quantite: 3 }));
  egal(somme(e, b.besoin_id), 3); egal(C.progression(e, ev.checklist_id).coche, 2);
});
test('quantité en baisse : retirer des exemplaires cochés demande une confirmation', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 4);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 3 }));
  const r = Ops.modifierQuantiteBesoin(e, { besoin_id: b.besoin_id, quantite: 2 });
  egal(r.code, 'CONFIRMATION_REQUISE'); egal(r.cochees_a_retirer, 1);
  egal(somme(e, b.besoin_id), 4, 'rien n\'a changé avant confirmation');
  egal(e.lister('checklist_placements')[0].quantite, 4, 'l\'état en mémoire n\'est pas modifié par une opération refusée');
  ok(e, Ops.modifierQuantiteBesoin(e, { besoin_id: b.besoin_id, quantite: 2, confirmer: true }));
  egal([somme(e, b.besoin_id), C.progression(e, ev.checklist_id).coche], [2, 2]);
});
test('quantité : la somme des placements égale toujours la quantité requise', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const s1 = contenant(e, ev.checklist_id, 'S1'); const s2 = contenant(e, ev.checklist_id, 'S2');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 6);
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: s1.checklist_contenant_id, quantite: 2 }));
  ok(e, Ops.deplacerPlacement(e, { placement_id: placements(e, b.besoin_id).find((p) => p.checklist_contenant_id === null).id, vers: s2.checklist_contenant_id, quantite: 3 }));
  for (const q of [9, 4, 1, 7]) { ok(e, Ops.modifierQuantiteBesoin(e, { besoin_id: b.besoin_id, quantite: q, confirmer: true })); egal(somme(e, b.besoin_id), q, 'quantité ' + q); }
});
test('retirer un besoin : supprime aussi ses placements et libère la réservation', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 1, null); const ev = evenement(e, 'A', '2026-12-05'); const ev2 = evenement(e, 'B', '2026-12-06');
  const b = besoin(e, ev.checklist_id, 'TEX-043', 1); const b2 = besoin(e, ev2.checklist_id, 'TEX-043', 1);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 1 }));
  ok(e, Ops.retirerBesoin(e, { besoin_id: b.besoin_id }));
  egal(placements(e, b.besoin_id).length, 0);
  ok(e, Ops.cocher(e, { placement_id: b2.placement_id, quantite_cochee: 1 }));
});
test('supprimer un contenant plein : articles dans « Hors contenant », quantités et coches conservées, affectation conservée', () => {
  const e = etatNeuf(); stock(e, 'NUT-011', 5, null); const ev = evenement(e, 'A', '2026-12-05');
  const sac = contenant(e, ev.checklist_id, 'Sac');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 4);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 3 }));
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id, quantite: 3 }));
  const r = ok(e, Ops.supprimerContenantChecklist(e, { checklist_contenant_id: sac.checklist_contenant_id }));
  egal(r.etait_vide, false);
  const ps = placements(e, b.besoin_id);
  egal(ps.length, 1); egal([ps[0].checklist_contenant_id, ps[0].quantite, ps[0].quantite_cochee], [null, 4, 3]);
  egal(C.cocheesParEvenement(e, refBib('NUT-011')).get(ev.evenement_id), 3, 'toujours affecté à l\'événement');
  egal(e.lister('contenants').length, 1, 'le contenant reste dans l\'inventaire');
});
test('supprimer un contenant vide : immédiat ; un sous-contenant remonte d\'un niveau ; le lien de la ligne contenant est effacé', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const valise = contenant(e, ev.checklist_id, 'Valise'); const trousse = contenant(e, ev.checklist_id, 'Trousse');
  ok(e, Ops.imbriquerContenant(e, { checklist_contenant_id: trousse.checklist_contenant_id, parent_id: valise.checklist_contenant_id }));
  const bc = besoin(e, ev.checklist_id, 'SAC-002', 1);
  ok(e, Ops.associerContenant(e, { besoin_id: bc.besoin_id, contenant_id: valise.contenant_id }));
  const r = ok(e, Ops.supprimerContenantChecklist(e, { checklist_contenant_id: valise.checklist_contenant_id }));
  egal(r.etait_vide, true);
  egal(e.lire('checklist_contenants', trousse.checklist_contenant_id).parent_id, null);
  egal(e.lire('checklist_besoins', bc.besoin_id).contenant_associe_id, null);
});

// ---------- Clôture et annulation ----------
test('clôture : consommables confirmés déduits du stock, jamais sous zéro', () => {
  const e = etatNeuf(); stock(e, 'NUT-011', 2, 6); stock(e, 'NUT-012', 10, 10);
  const ev = evenement(e, 'A', '2026-12-05');
  const g = besoin(e, ev.checklist_id, 'NUT-011', 4); const bar = besoin(e, ev.checklist_id, 'NUT-012', 3);
  ok(e, Ops.cocher(e, { placement_id: bar.placement_id, quantite_cochee: 3 }));
  ok(e, Ops.cocher(e, { placement_id: g.placement_id, quantite_cochee: 2 }));
  const r = ok(e, Ops.cloturerEvenement(e, { evenement_id: ev.evenement_id, consommations: [{ ref: refBib('NUT-011'), quantite: 5 }, { ref: refBib('NUT-012'), quantite: 3 }] }));
  egal(C.stockReel(e, refBib('NUT-011')), 0); egal(C.stockReel(e, refBib('NUT-012')), 7);
  egal(r.deduites.map((x) => [x.ref.id, x.quantite]), [['NUT-011', 2], ['NUT-012', 3]]);
});
test('clôture : consommation proposée = quantités cochées ; modifiable avant confirmation', () => {
  const e = etatNeuf(); stock(e, 'NUT-012', 10, 10); const ev = evenement(e, 'A', '2026-12-05');
  const bar = besoin(e, ev.checklist_id, 'NUT-012', 3);
  ok(e, Ops.cocher(e, { placement_id: bar.placement_id, quantite_cochee: 3 }));
  ok(e, Ops.cloturerEvenement(e, { evenement_id: ev.evenement_id }));
  egal(C.stockReel(e, refBib('NUT-012')), 7);
});
test('clôture : aucune déduction si le stock n\'est pas renseigné ; l\'événement est tout de même terminé', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  const b = besoin(e, ev.checklist_id, 'NUT-012', 3);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 3 }));
  const r = ok(e, Ops.cloturerEvenement(e, { evenement_id: ev.evenement_id }));
  egal(r.deduites.length, 0); egal(C.stockReel(e, refBib('NUT-012')), null);
  const evt = e.lire('evenements', ev.evenement_id);
  egal([evt.statut, evt.cloture_le], ['termine', '2026-11-27T10:00:00.000Z']);
  egal(evt.consommations.length, 1, 'la consommation confirmée est conservée dans l\'historique');
});
test('clôture : libère les réservations, les réutilisables restent à l\'inventaire', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 1, null);
  const a = evenement(e, 'A', '2026-12-05'); const b2 = evenement(e, 'B', '2026-12-06');
  const ba = besoin(e, a.checklist_id, 'TEX-043', 1); const bb = besoin(e, b2.checklist_id, 'TEX-043', 1);
  ok(e, Ops.cocher(e, { placement_id: ba.placement_id, quantite_cochee: 1 }));
  egal(Ops.cocher(e, { placement_id: bb.placement_id, quantite_cochee: 1 }).ok, false);
  ok(e, Ops.cloturerEvenement(e, { evenement_id: a.evenement_id }));
  egal(C.stockReel(e, refBib('TEX-043')), 1);
  ok(e, Ops.cocher(e, { placement_id: bb.placement_id, quantite_cochee: 1 }));
});
test('clôture : un événement passé reste actif et garde sa réservation tant qu\'il n\'est pas clôturé à la main', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 1, null);
  const passe = evenement(e, 'Passé', '2020-01-01'); const futur = evenement(e, 'Futur', '2026-12-06');
  const bp = besoin(e, passe.checklist_id, 'TEX-043', 1); const bf = besoin(e, futur.checklist_id, 'TEX-043', 1);
  ok(e, Ops.cocher(e, { placement_id: bp.placement_id, quantite_cochee: 1 }));
  egal(Ops.cocher(e, { placement_id: bf.placement_id, quantite_cochee: 1 }).code, 'RESERVE_AUTRE_EVENEMENT');
});
test('clôture : impossible deux fois ; un événement terminé n\'est plus modifiable', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05'); const b = besoin(e, ev.checklist_id, 'NUT-011', 1);
  ok(e, Ops.cloturerEvenement(e, { evenement_id: ev.evenement_id }));
  egal(Ops.cloturerEvenement(e, { evenement_id: ev.evenement_id }).code, 'EVENEMENT_NON_ACTIF');
  egal(Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 1 }).code, 'EVENEMENT_NON_ACTIF');
  egal(Ops.ajouterBesoin(e, { checklist_id: ev.checklist_id, ref: refBib('NUT-011'), quantite: 1 }).code, 'EVENEMENT_NON_ACTIF');
  egal(Ops.modifierQuantiteBesoin(e, { besoin_id: b.besoin_id, quantite: 2 }).code, 'EVENEMENT_NON_ACTIF');
  egal(Ops.retirerBesoin(e, { besoin_id: b.besoin_id }).code, 'EVENEMENT_NON_ACTIF');
});
test('annulation : libère les articles ; l\'événement reste dans l\'historique', () => {
  const e = etatNeuf(); stock(e, 'TEX-043', 1, null);
  const a = evenement(e, 'A', '2026-12-05'); const b2 = evenement(e, 'B', '2026-12-06');
  const ba = besoin(e, a.checklist_id, 'TEX-043', 1); const bb = besoin(e, b2.checklist_id, 'TEX-043', 1);
  ok(e, Ops.cocher(e, { placement_id: ba.placement_id, quantite_cochee: 1 }));
  ok(e, Ops.annulerEvenement(e, { evenement_id: a.evenement_id }));
  egal(e.lire('evenements', a.evenement_id).statut, 'annule');
  ok(e, Ops.cocher(e, { placement_id: bb.placement_id, quantite_cochee: 1 }));
});
test('articles personnels : utilisables comme les articles de la bibliothèque', () => {
  const e = etatNeuf(); const ev = evenement(e, 'A', '2026-12-05');
  e.appliquer([{ store: 'articles_perso', op: 'put', rec: { id: 'ap1', profil_id: 'p1', nom: 'Gourde Hugo', categorie: 'Nutrition et hydratation', type: 'Réutilisable', unite: 'unité' } }]);
  const b = ok(e, Ops.ajouterBesoin(e, { checklist_id: ev.checklist_id, ref: refPerso('ap1'), quantite: 1 }));
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 1 }));
  egal(C.stockReel(e, refPerso('ap1')), null);
});

// ---------- Garanties générales ----------
test('une opération n\'écrit rien dans l\'état tant que ses changements ne sont pas appliqués', () => {
  const e = etatNeuf(); stock(e, 'NUT-011', 10, 10); const ev = evenement(e, 'A', '2026-12-05');
  const sac = contenant(e, ev.checklist_id, 'Sac');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 5);
  ok(e, Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 3 }));
  const instantane = () => JSON.stringify(Object.fromEntries(Object.entries(e.stores).map(([k, m]) => [k, [...m]])));
  const avant = instantane();
  const essais = [
    () => Ops.modifierQuantiteBesoin(e, { besoin_id: b.besoin_id, quantite: 2, confirmer: true }),
    () => Ops.modifierQuantiteBesoin(e, { besoin_id: b.besoin_id, quantite: 9 }),
    () => Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id, quantite: 2 }),
    () => Ops.cocher(e, { placement_id: b.placement_id, quantite_cochee: 5 }),
    () => Ops.supprimerContenantChecklist(e, { checklist_contenant_id: sac.checklist_contenant_id }),
    () => Ops.retirerBesoin(e, { besoin_id: b.besoin_id }),
    () => Ops.cloturerEvenement(e, { evenement_id: ev.evenement_id }),
    () => Ops.annulerEvenement(e, { evenement_id: ev.evenement_id }),
    () => Ops.jAiAchete(e, { ref: refBib('NUT-011'), quantite: 4 }),
    () => Ops.definirStock(e, { ref: refBib('NUT-011'), stock_reel: 1 })];
  for (const f of essais) { vrai(f().ok === true, 'l\'opération doit réussir pour ce test'); egal(instantane(), avant); }
});
test('cocher plusieurs placements du même article dans un même événement, jusqu\'au stock réel', () => {
  const e = etatNeuf(); stock(e, 'NUT-011', 4, null); const ev = evenement(e, 'A', '2026-12-05');
  const sac = contenant(e, ev.checklist_id, 'Sac');
  const b = besoin(e, ev.checklist_id, 'NUT-011', 4);
  ok(e, Ops.deplacerPlacement(e, { placement_id: b.placement_id, vers: sac.checklist_contenant_id, quantite: 2 }));
  const [p1, p2] = placements(e, b.besoin_id);
  ok(e, Ops.cocher(e, { placement_id: p1.id, quantite_cochee: 2 }));
  ok(e, Ops.cocher(e, { placement_id: p2.id, quantite_cochee: 2 }));
  egal(C.progression(e, ev.checklist_id).statut, 'PRET');
});
test('deux lignes du même article dans une check-list (principal et rechange) se cochent séparément', () => {
  const e = etatNeuf(); stock(e, 'MAT-017', 2, null); const ev = evenement(e, 'A', '2026-12-05');
  const principal = besoin(e, ev.checklist_id, 'MAT-017', 1);
  const rechange = ok(e, Ops.ajouterBesoin(e, { checklist_id: ev.checklist_id, ref: refBib('MAT-017'), quantite: 1, note: 'de rechange' }));
  ok(e, Ops.cocher(e, { placement_id: principal.placement_id, quantite_cochee: 1 }));
  ok(e, Ops.cocher(e, { placement_id: rechange.placement_id, quantite_cochee: 1 }));
  egal(C.cocheesParEvenement(e, refBib('MAT-017')).get(ev.evenement_id), 2);
});
