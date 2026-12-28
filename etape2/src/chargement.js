// Chargement du véhicule et statuts d'événement (étape 4d-1). Même convention que operations.js : { ok, changements } ou { ok:false, code, message }.
// Deux niveaux de « chargé » :
//  - un contenant du PREMIER niveau de la check-list (champ `charge` ; un sous-contenant voyage avec son parent, il n'est pas chargé à part) ;
//  - un article « Hors contenant », exemplaire par exemplaire (champ `quantite_chargee` du placement).
// Rien de calculé n'est stocké : le statut de l'événement se recalcule à partir des coches et des chargements.
import { Tx } from './etat.js';
import * as C from './calculs.js';
import * as Ops from './operations.js';
import { preparationAffichable } from './preparation.js';
import { checklistDeEvenement } from './evenements.js';
import { caseUnique, prochaineValeur } from './caseunique.js';

const refus = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const termine = (tx, extra = {}) => ({ ok: true, changements: tx.changements(), ...extra });

export const STATUT_EVENEMENT = { A_PREPARER: 'A_PREPARER', EN_COURS: 'EN_COURS', A_CHARGER: 'A_CHARGER', PRET: 'PRET' };

// ---------- Opérations ----------
// Contenant du premier niveau : chargé / non chargé. Permis à tout moment, même incomplet (l'écran affiche un avertissement non bloquant,
// comme pour la présence d'un sous-contenant). Un sous-contenant n'a pas de chargement propre. Décharger ne décoche rien.
export function marquerContenantCharge(etat, { checklist_contenant_id, charge }) {
  const tx = new Tx(etat);
  const x = tx.lire('checklist_contenants', checklist_contenant_id);
  if (!x) return refus('INTROUVABLE', 'Contenant introuvable.');
  if (typeof charge !== 'boolean') return refus('CHARGEMENT_INVALIDE', 'Valeur de chargement invalide.');
  if (C.evenementDeChecklist(tx, x.checklist_id).statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  if (x.parent_id) return refus('SOUS_CONTENANT', 'Ce contenant est rangé dans un autre : il voyage avec lui.');
  if (!!x.charge === charge) return termine(tx, { charge, aucun_changement: true });
  tx.put('checklist_contenants', { ...x, charge });
  return termine(tx, { charge });
}

// Article « Hors contenant » : fixe le nombre d'exemplaires chargés. Charger un exemplaire qui n'est pas encore coché le COCHE aussi (il est
// physiquement dans le véhicule) : la coche suit les mêmes règles que partout (stock, réservation pour un autre événement) et, si elle est
// refusée, rien n'est écrit. Décharger ne décoche jamais. Un article rangé dans un contenant se charge avec son contenant.
export function definirChargement(etat, { placement_id, quantite_chargee }) {
  const tx = new Tx(etat);
  const p = tx.lire('checklist_placements', placement_id);
  if (!p) return refus('INTROUVABLE', 'Placement introuvable.');
  const q = quantite_chargee;
  if (!Number.isInteger(q) || q < 0 || q > p.quantite) return refus('QUANTITE_INVALIDE', 'Nombre d\'exemplaires chargé invalide.');
  const b = tx.lire('checklist_besoins', p.besoin_id);
  if (C.evenementDeChecklist(tx, b.checklist_id).statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  if (p.checklist_contenant_id !== null) return refus('DANS_UN_CONTENANT', 'Cet article est rangé dans un contenant : il se charge avec son contenant.');
  const a = tx.article(b.ref);
  if (a && a.peut_etre_contenant) return refus('LIGNE_CONTENANT', 'Une ligne « contenant » se charge par son contenant.');
  const avant = p.quantite_chargee || 0;
  if (q === avant) return termine(tx, { quantite_chargee: q, aucun_changement: true });
  let extra = { inventaire_ajoute: false, stock_non_renseigne: false, variantes_disponibles: 0, coche_ajoutee: 0 };
  if (q > p.quantite_cochee) {
    const r = Ops.cocherTx(tx, { placement_id, quantite_cochee: q });
    if (!r.ok) return r;
    const { ok: _ok, ...ex } = r; extra = { ...extra, ...ex, coche_ajoutee: q - p.quantite_cochee };
  }
  const courant = tx.lire('checklist_placements', placement_id); // relu : la coche vient peut-être de l'écrire
  tx.put('checklist_placements', { ...courant, quantite_chargee: q });
  return termine(tx, { quantite_chargee: q, ...extra });
}
// Un appui = un exemplaire de plus ; l'appui qui suit le dernier exemplaire décharge tout (même principe que la coche).
export const prochainChargement = (placement, enCaseUnique = false) => prochaineValeur(placement.quantite_chargee || 0, placement.quantite, enCaseUnique);
export function chargerSuivant(etat, { placement_id }) {
  const p = etat.lire('checklist_placements', placement_id);
  if (!p) return refus('INTROUVABLE', 'Placement introuvable.');
  const b = etat.lire('checklist_besoins', p.besoin_id); const art = b ? etat.article(b.ref) : null;
  return definirChargement(etat, { placement_id, quantite_chargee: prochainChargement(p, caseUnique(art ? art.unite : null, b ? b.quantite_requise : 0)) });
}

// ---------- Lectures ----------
// Ce qu'il y a à charger : les contenants du premier niveau (même vides) et chaque exemplaire d'article « Hors contenant ».
export function chargementDeChecklist(vue, checklist_id) {
  const prep = preparationAffichable(vue, checklist_id);
  const horsLignes = prep.hors.flatMap((g) => g.lignes);
  const contenants = prep.contenants.map((n) => ({ id: n.id, contenant_id: n.contenant_id, nom: n.nom, type_nom: n.type_nom, charge: n.charge, requis: n.requis, cochees: n.cochees,
    pret: n.pret, vide: n.vide && n.sous.length === 0, sous_contenants: n.sous.length, presences_manquantes: n.presences_manquantes }));
  const total = contenants.length + horsLignes.reduce((n, l) => n + l.u_requis, 0); // une ligne en case unique compte pour 1 élément
  const charges = contenants.filter((c) => c.charge).length + horsLignes.reduce((n, l) => n + l.u_charge, 0);
  // Sous-contenants pas encore cochés présents, avec le contenant où les chercher (à tous les niveaux).
  const manquants = [];
  const chercherManquants = (n) => n.sous.forEach((s) => { if (!s.present) manquants.push({ id: s.id, nom: s.nom, dans: n.nom }); chercherManquants(s); });
  prep.contenants.forEach(chercherManquants);
  return { manquants, contenants, hors: prep.hors, total, charges, pourcentage: total ? Math.round((charges / total) * 100) : 0, tout_charge: total > 0 && charges >= total, progression: prep.progression };
}

// Statut d'un événement, en quatre temps : À préparer (rien de coché) → En cours (remplissage) → À charger (check-list à 100 %) → Prêt (à 100 % ET tout chargé).
// Prêt est automatique : il apparaît au dernier « chargé » et disparaît tout seul si on décoche, ajoute un article ou décharge quelque chose.
export function statutEvenement(vue, evenement_id) {
  const cl = checklistDeEvenement(vue, evenement_id);
  if (!cl) return { statut: STATUT_EVENEMENT.A_PREPARER, requis: 0, coche: 0, pourcentage: 0, total_a_charger: 0, charges: 0 };
  const ch = chargementDeChecklist(vue, cl.id);
  const { requis, coche, pourcentage } = ch.progression;
  // Un sous-contenant pas encore coché présent empêche « Prêt » : une fois tout chargé, on revient à « En cours ».
  const sousManquant = ch.contenants.some((c) => c.presences_manquantes > 0);
  // Rien à cocher (contenants sans article prévu) et tout chargé : c'est normal, l'événement peut être « Prêt ».
  const statut = coche === 0 && !(requis === 0 && ch.tout_charge) ? STATUT_EVENEMENT.A_PREPARER
    : (coche < requis || (ch.tout_charge && sousManquant) ? STATUT_EVENEMENT.EN_COURS
      : (ch.tout_charge ? STATUT_EVENEMENT.PRET : STATUT_EVENEMENT.A_CHARGER));
  return { statut, requis, coche, pourcentage, total_a_charger: ch.total, charges: ch.charges };
}
