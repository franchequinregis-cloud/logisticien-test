// Fabrique de situations pour les tests.
import { Etat } from '../src/etat.js';
import * as Ops from '../src/operations.js';
import { refBib, fixerGenerateur, fixerHorloge } from '../src/ids.js';
import { bibliotheque } from './donnees.js';

export function etatNeuf() {
  let n = 0;
  fixerGenerateur(() => 'id' + (++n));
  fixerHorloge(() => '2026-11-27T10:00:00.000Z');
  const etat = new Etat({ bibliotheque: bibliotheque.articles, profilId: 'p1' });
  return etat;
}
export function ok(etat, resultat) {
  if (!resultat.ok) throw new Error('opération refusée : ' + resultat.code + ' — ' + resultat.message);
  return Ops.jouer(etat, resultat);
}
export function evenement(etat, nom, date, heure = null) {
  return ok(etat, Ops.creerEvenement(etat, { nom, date_debut: date, heure_debut: heure }));
}
export function besoin(etat, checklist_id, idBib, quantite = 1) {
  return ok(etat, Ops.ajouterBesoin(etat, { checklist_id, ref: refBib(idBib), quantite }));
}
export function stock(etat, idBib, reel, souhaite) {
  return ok(etat, Ops.definirStock(etat, { ref: refBib(idBib), stock_reel: reel, stock_souhaite: souhaite }));
}
export function contenant(etat, checklist_id, nom) {
  const c = ok(etat, Ops.creerContenant(etat, { nom }));
  const x = ok(etat, Ops.ajouterContenantChecklist(etat, { checklist_id, contenant_id: c.id }));
  return { contenant_id: c.id, checklist_contenant_id: x.id };
}
export function somme(etat, besoin_id) {
  return etat.lister('checklist_placements', (p) => p.besoin_id === besoin_id).reduce((s, p) => s + p.quantite, 0);
}
