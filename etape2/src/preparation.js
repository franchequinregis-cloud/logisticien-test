// Préparation d'un événement (étape 4c-1) : coche exemplaire par exemplaire, déplacement de plusieurs lignes à la fois, vue « par contenant »,
// contenants que l'on peut ajouter. Même convention que operations.js : { ok, changements } ou { ok:false, code, message }.
import { Tx } from './etat.js';
import * as C from './calculs.js';
import * as Ops from './operations.js';
import { listeContenants } from './inventaire-vue.js';
import { NOM_HORS_GROUPE } from './modeles.js';
import { caseUnique, unitesPlacement, prochaineValeur } from './caseunique.js';

const refus = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const termine = (tx, extra = {}) => ({ ok: true, changements: tx.changements(), ...extra });

// ---------- Coche : un appui = un exemplaire ----------
// 0 → 1 → … → N, puis le dernier appui qui suit remet à 0 (une ligne de 3 : trois appuis la valident, le quatrième la décoche).
// Une ligne en case unique (grosse quantité) se coche d'un seul appui : tout ou rien.
export function prochaineCoche(placement, enCaseUnique = false) { return prochaineValeur(placement.quantite_cochee, placement.quantite, enCaseUnique); }
export function cocherSuivant(etat, { placement_id }) {
  const p = etat.lire('checklist_placements', placement_id);
  if (!p) return refus('INTROUVABLE', 'Placement introuvable.');
  const b = etat.lire('checklist_besoins', p.besoin_id); const art = b ? etat.article(b.ref) : null;
  const q = prochaineCoche(p, caseUnique(art ? art.unite : null, b ? b.quantite_requise : 0));
  const r = Ops.cocher(etat, { placement_id, quantite_cochee: q });
  return r.ok ? { ...r, quantite_cochee: q } : r;
}

// ---------- Déplacer plusieurs lignes d'un coup (tout ou rien) ----------
// deplacements : [{ placement_id, quantite? }] (sans quantité : tout le placement) ; vers : id de contenant de la check-list, ou null (« Hors contenant »).
export function deplacerPlusieurs(etat, { deplacements, vers }) {
  if (!Array.isArray(deplacements) || !deplacements.length) return refus('SELECTION_VIDE', 'Sélectionne au moins une ligne à déplacer.');
  const ids = deplacements.map((d) => d.placement_id);
  if (new Set(ids).size !== ids.length) return refus('DOUBLON', 'Une même ligne est sélectionnée deux fois.');
  const tx = new Tx(etat);
  let deplaces = 0;
  for (const d of deplacements) {
    const r = Ops.deplacerPlacementTx(tx, { placement_id: d.placement_id, vers, quantite: d.quantite });
    if (!r.ok) return { ...r, placement_id: d.placement_id };
    if (!r.aucun_changement) deplaces++;
  }
  return deplaces ? termine(tx, { deplaces }) : termine(tx, { deplaces: 0, aucun_changement: true });
}

// ---------- Contenants que l'on peut ajouter à la check-list ----------
// Contenants de l'inventaire qui n'y sont pas encore. `mobilise_ailleurs` : événements actifs où ce contenant contient déjà des articles cochés
// (avertissement non bloquant à l'écran).
const utilisesAilleurs = (vue, contenantId, checklistId) => C.contenantUtilisePar(vue, contenantId, C.evenementDeChecklist(vue, checklistId).id);
export function contenantsAjoutables(vue, checklist_id) {
  const deja = new Set(vue.lister('checklist_contenants', (x) => x.checklist_id === checklist_id).map((x) => x.contenant_id));
  return listeContenants(vue).filter((c) => !deja.has(c.id)).map((c) => ({ id: c.id, nom: c.nom, typeNom: c.typeNom, mobilise_ailleurs: utilisesAilleurs(vue, c.id, checklist_id) }));
}

// ---------- Vue « Préparation par contenant » ----------
// Contenants de la check-list en arbre (sous-contenants dedans), chacun avec ses lignes et ses totaux ; puis les lignes « Hors contenant » rangées
// par groupe. Les lignes « contenant » (sacs, valises…) n'y figurent pas comme articles : elles sont représentées par leur contenant.
export function preparationAffichable(vue, checklist_id) {
  const besoins = C.besoinsDeChecklist(vue, checklist_id);
  const parId = new Map(besoins.map((b) => [b.id, b]));
  const groupes = vue.lister('checklist_groupes', (g) => g.checklist_id === checklist_id).sort((a, b) => a.ordre - b.ordre);
  const nomGroupe = new Map(groupes.map((g) => [g.id, g.nom]));
  const aSupprimer = new Set(besoins.filter((b) => (vue.article(b.ref) || {}).peut_etre_contenant).map((b) => b.id));
  const placements = vue.lister('checklist_placements', (p) => parId.has(p.besoin_id) && !aSupprimer.has(p.besoin_id));
  const ligne = (p) => {
    const b = parId.get(p.besoin_id); const a = vue.article(b.ref);
    const u = unitesPlacement(a ? a.unite : null, b.quantite_requise, p);
    return { case_unique: caseUnique(a ? a.unite : null, b.quantite_requise), u_requis: u.requis, u_coche: u.coche, u_charge: u.charge, placement_id: p.id, besoin_id: b.id, ref: b.ref, nom: a ? a.nom : '(article inconnu)', unite: a ? a.unite : null, quantite: p.quantite, cochees: p.quantite_cochee, chargees: p.quantite_chargee || 0,
      complete: p.quantite_cochee >= p.quantite, ordre_coche: p.ordre_coche || 0, ...C.infoVariantes(vue, b.ref), note: b.note || null, groupe_id: b.groupe_id ?? null, groupe_nom: b.groupe_id ? (nomGroupe.get(b.groupe_id) || null) : null, _ordre: [p.ordre, b.ordre] };
  };
  const trier = (ls) => ls.sort((x, y) => x._ordre[0] - y._ordre[0] || x._ordre[1] - y._ordre[1]).map(({ _ordre, ...r }) => r);
  const cc = vue.lister('checklist_contenants', (x) => x.checklist_id === checklist_id).sort((a, b) => a.ordre - b.ordre);
  const inventaire = new Map(listeContenants(vue).map((c) => [c.id, c]));
  const noeud = (x) => {
    const inv = inventaire.get(x.contenant_id);
    const lignes = trier(placements.filter((p) => p.checklist_contenant_id === x.id).map(ligne));
    const sous = cc.filter((y) => y.parent_id === x.id).map(noeud);
    const requis = lignes.reduce((n, l) => n + l.u_requis, 0) + sous.reduce((n, s) => n + s.requis, 0);
    const cochees = lignes.reduce((n, l) => n + l.u_coche, 0) + sous.reduce((n, s) => n + s.cochees, 0);
    const presences_manquantes = sous.reduce((n, s) => n + (s.present ? 0 : 1) + s.presences_manquantes, 0);
    return { id: x.id, parent_id: x.parent_id ?? null, charge: !!(!x.parent_id && x.charge), present: !!(x.parent_id && x.present), presences_manquantes, contenant_id: x.contenant_id, utilise_par: utilisesAilleurs(vue, x.contenant_id, checklist_id), nom: inv ? inv.nom : '(contenant supprimé)', type_nom: inv ? inv.typeNom : null,
      lignes, sous, requis, cochees, vide: requis === 0, pret: (requis > 0 || sous.length > 0) && cochees >= requis && presences_manquantes === 0 };
  };
  const contenants = cc.filter((x) => !x.parent_id).map(noeud);
  const horsBrut = placements.filter((p) => p.checklist_contenant_id === null).map(ligne);
  const hors = [];
  for (const g of [...groupes.map((g) => ({ id: g.id, nom: g.nom })), { id: null, nom: NOM_HORS_GROUPE }]) {
    const ls = trier(horsBrut.filter((l) => l.groupe_id === g.id));
    if (ls.length) hors.push({ groupe_id: g.id, nom: g.nom, hors_groupe: g.id === null, lignes: ls });
  }
  const horsTous = hors.flatMap((g) => g.lignes);
  const aAssocier = besoins.filter((b) => aSupprimer.has(b.id) && !b.contenant_associe_id).map((b) => ({ besoin_id: b.id, nom: (vue.article(b.ref) || {}).nom || '(article inconnu)' }));
  const { requis, coche, pourcentage } = C.progression(vue, checklist_id);
  return { contenants, hors, hors_requis: horsTous.reduce((n, l) => n + l.u_requis, 0), hors_cochees: horsTous.reduce((n, l) => n + l.u_coche, 0),
    a_associer: aAssocier, progression: { requis, coche, pourcentage } };
}
