// Opérations : chacune lit l'état, vérifie les règles et renvoie { ok, changements } ou { ok:false, code, message }.
// Rien n'est écrit tant que l'appelant n'applique pas les changements (jouer) puis ne les enregistre pas en base.
import { Tx } from './etat.js';
import { nouvelId, maintenant, cleRef } from './ids.js';
import * as C from './calculs.js';

const refus = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const termine = (tx, extra = {}) => ({ ok: true, changements: tx.changements(), ...extra });
const entier = (n) => Number.isInteger(n);
const nomNorm = (s) => String(s).trim().toLocaleLowerCase('fr');
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

// Applique le résultat d'une opération à l'état en mémoire (si elle a réussi).
export function jouer(etat, resultat) {
  if (resultat.ok) etat.appliquer(resultat.changements);
  return resultat;
}
function exigerProfil(etat) {
  if (!etat.profilId) throw new Error('Aucun profil actif');
  return etat.profilId;
}
function nombreOuNull(v) { return v === null || (typeof v === 'number' && Number.isFinite(v) && v >= 0); }

// ---------- Profils, inventaire, contenants ----------
export function creerProfil(etat, { nom }) {
  const n = String(nom || '').trim();
  if (!n) return refus('NOM_VIDE', 'Le nom du profil est obligatoire.');
  const tx = new Tx(etat);
  if (tx.lister('profils', (p) => nomNorm(p.nom) === nomNorm(n)).length) return refus('NOM_EXISTANT', 'Ce profil existe déjà.');
  const p = tx.put('profils', { id: nouvelId(), nom: n, cree_le: maintenant() });
  return termine(tx, { id: p.id });
}

// Crée ou met à jour la ligne d'inventaire. undefined = inchangé ; null = non renseigné.
export function definirStock(etat, { ref, stock_reel, stock_souhaite }) {
  const pid = exigerProfil(etat);
  const tx = new Tx(etat);
  const a = tx.article(ref);
  if (!a) return refus('ARTICLE_INCONNU', 'Article introuvable.');
  if (a.peut_etre_contenant) return refus('CONTENANT', 'Un contenant se gère comme une fiche individuelle, sans stock.');
  for (const v of [stock_reel, stock_souhaite]) if (v !== undefined && !nombreOuNull(v)) return refus('STOCK_INVALIDE', 'Le stock doit être un nombre positif ou nul, ou « non renseigné ».');
  const ex = C.trouverInventaire(tx, ref);
  const rec = ex ? { ...ex } : { id: nouvelId(), profil_id: pid, ref, stock_reel: null, stock_souhaite: null };
  if (stock_reel !== undefined) rec.stock_reel = stock_reel;
  if (stock_souhaite !== undefined) rec.stock_souhaite = stock_souhaite;
  tx.put('inventaire_articles', rec);
  return termine(tx, { id: rec.id });
}

// « J'ai acheté » : la quantité achetée s'ajoute au stock réel.
export function jAiAchete(etat, { ref, quantite }) {
  const tx = new Tx(etat);
  if (typeof quantite !== 'number' || !(quantite > 0)) return refus('QUANTITE_INVALIDE', 'La quantité achetée doit être positive.');
  const inv = C.trouverInventaire(tx, ref);
  if (!inv) return refus('ABSENT_INVENTAIRE', 'Cet article n\'est pas dans l\'inventaire.');
  if (inv.stock_reel === null) return refus('STOCK_NON_RENSEIGNE', 'Renseigne d\'abord le stock réel.');
  tx.put('inventaire_articles', { ...inv, stock_reel: inv.stock_reel + quantite });
  return termine(tx);
}

export function creerContenant(etat, { nom, ref_type = null }) {
  const pid = exigerProfil(etat);
  const n = String(nom || '').trim();
  if (!n) return refus('NOM_VIDE', 'Le nom du contenant est obligatoire.');
  const tx = new Tx(etat);
  if (tx.lister('contenants', (c) => nomNorm(c.nom) === nomNorm(n)).length) return refus('NOM_EXISTANT', 'Un contenant porte déjà ce nom.');
  const c = tx.put('contenants', { id: nouvelId(), profil_id: pid, nom: n, ref_type });
  return termine(tx, { id: c.id });
}

// ---------- Événements et check-lists ----------
export function creerEvenement(etat, { nom, date_debut, heure_debut = null }) {
  const pid = exigerProfil(etat);
  const n = String(nom || '').trim();
  if (!n) return refus('NOM_VIDE', 'Le nom de l\'événement est obligatoire.');
  if (!DATE.test(date_debut || '')) return refus('DATE_INVALIDE', 'Date de début invalide.');
  if (heure_debut !== null && !HEURE.test(heure_debut)) return refus('HEURE_INVALIDE', 'Heure de début invalide.');
  const tx = new Tx(etat);
  const e = tx.put('evenements', { id: nouvelId(), profil_id: pid, nom: n, date_debut, heure_debut, statut: 'actif', priorite: null, cloture_le: null, consommations: [] });
  const cl = tx.put('checklists', { id: nouvelId(), profil_id: pid, evenement_id: e.id });
  return termine(tx, { evenement_id: e.id, checklist_id: cl.id });
}

// Choix de priorité de l'utilisateur en cas d'égalité exacte de date et d'heure (0 = prioritaire).
export function choisirPriorite(etat, { evenement_id, priorite }) {
  const tx = new Tx(etat);
  const e = tx.lire('evenements', evenement_id);
  if (!e) return refus('INTROUVABLE', 'Événement introuvable.');
  if (priorite !== null && !(entier(priorite) && priorite >= 0)) return refus('PRIORITE_INVALIDE', 'Priorité invalide.');
  tx.put('evenements', { ...e, priorite });
  return termine(tx);
}

export function ajouterContenantChecklist(etat, { checklist_id, contenant_id, parent_id = null }) {
  const tx = new Tx(etat);
  return ajouterContenantTx(tx, checklist_id, contenant_id, parent_id);
}
function ajouterContenantTx(tx, checklist_id, contenant_id, parent_id) {
  if (!tx.lister('checklists', (c) => c.id === checklist_id).length) return refus('INTROUVABLE', 'Check-list introuvable.');
  if (!tx.lire('contenants', contenant_id)) return refus('CONTENANT_INCONNU', 'Contenant introuvable dans l\'inventaire.');
  const deja = tx.lister('checklist_contenants', (x) => x.checklist_id === checklist_id);
  const existant = deja.find((x) => x.contenant_id === contenant_id);
  if (existant) return termine(tx, { id: existant.id, deja: true });
  if (parent_id !== null) {
    const p = tx.lire('checklist_contenants', parent_id);
    if (!p || p.checklist_id !== checklist_id) return refus('PARENT_INVALIDE', 'Contenant parent introuvable dans cette check-list.');
  }
  const ordre = deja.reduce((m, x) => Math.max(m, x.ordre), 0) + 1;
  const r = tx.put('checklist_contenants', { id: nouvelId(), checklist_id, contenant_id, parent_id, ordre });
  return termine(tx, { id: r.id });
}

// Imbrication : placer un contenant de la check-list dans un autre (sous-contenant) ou à la racine.
export function imbriquerContenant(etat, { checklist_contenant_id, parent_id }) {
  const tx = new Tx(etat);
  const x = tx.lire('checklist_contenants', checklist_contenant_id);
  if (!x) return refus('INTROUVABLE', 'Contenant introuvable.');
  if (parent_id !== null) {
    const p = tx.lire('checklist_contenants', parent_id);
    if (!p || p.checklist_id !== x.checklist_id) return refus('PARENT_INVALIDE', 'Contenant parent invalide.');
    for (let c = p; c; c = c.parent_id ? tx.lire('checklist_contenants', c.parent_id) : null) {
      if (c.id === x.id) return refus('CYCLE', 'Un contenant ne peut pas être placé dans lui-même.');
    }
  }
  tx.put('checklist_contenants', { ...x, parent_id });
  return termine(tx);
}

function creerBesoinTx(tx, { checklist_id, ref, quantite, groupe_id = null, provenance = { type: 'perso' }, note = null }) {
  if (!entier(quantite) || quantite < 1) return refus('QUANTITE_INVALIDE', 'La quantité doit être un nombre entier d\'au moins 1.');
  const a = tx.article(ref);
  if (!a) return refus('ARTICLE_INCONNU', 'Article introuvable : ' + cleRef(ref));
  if (groupe_id !== null) {
    const g = tx.lire('checklist_groupes', groupe_id);
    if (!g || g.checklist_id !== checklist_id) return refus('GROUPE_INVALIDE', 'Groupe introuvable dans cette check-list.');
  }
  const ordre = C.besoinsDeChecklist(tx, checklist_id).reduce((m, b) => Math.max(m, b.ordre), 0) + 1;
  const b = tx.put('checklist_besoins', { id: nouvelId(), checklist_id, ref, quantite_requise: quantite, groupe_id, provenance, note, ordre,
    ...(a.peut_etre_contenant ? { contenant_associe_id: null } : {}) });
  const p = tx.put('checklist_placements', { id: nouvelId(), besoin_id: b.id, checklist_contenant_id: null, quantite, quantite_cochee: 0, ordre: 1 });
  return { ok: true, besoin_id: b.id, placement_id: p.id };
}

// Ajouter un article à la check-list : ajouter ne coche rien et ne réserve rien.
export function ajouterBesoin(etat, args) {
  const tx = new Tx(etat);
  if (!tx.lister('checklists', (c) => c.id === args.checklist_id).length) return refus('INTROUVABLE', 'Check-list introuvable.');
  const e = C.evenementDeChecklist(tx, args.checklist_id);
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  const r = creerBesoinTx(tx, args);
  return r.ok ? termine(tx, { besoin_id: r.besoin_id, placement_id: r.placement_id }) : r;
}

// Articles du modèle déjà présents dans la check-list (pour l'avertissement Ajouter / Annuler).
export function doublonsAvecModele(etat, { checklist_id, modele }) {
  const presents = new Set(C.besoinsDeChecklist(etat, checklist_id).map((b) => cleRef(b.ref)));
  const res = [];
  for (const g of modele.groupes) for (const l of g.lignes) {
    const ref = l.ref || { source: 'bibliotheque', id: l.article_id };
    if (presents.has(cleRef(ref))) res.push(ref);
  }
  return res;
}

// Ajouter un modèle enrichit la check-list : rien n'est remplacé, coché ni réservé.
export function composerDepuisModele(etat, { checklist_id, modele }) {
  const tx = new Tx(etat);
  if (!tx.lister('checklists', (c) => c.id === checklist_id).length) return refus('INTROUVABLE', 'Check-list introuvable.');
  const e = C.evenementDeChecklist(tx, checklist_id);
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  let ajoutes = 0;
  for (const g of modele.groupes) {
    let groupe = tx.lister('checklist_groupes', (x) => x.checklist_id === checklist_id && nomNorm(x.nom) === nomNorm(g.nom))[0];
    if (!groupe) {
      const ordre = tx.lister('checklist_groupes', (x) => x.checklist_id === checklist_id).reduce((m, x) => Math.max(m, x.ordre), 0) + 1;
      groupe = tx.put('checklist_groupes', { id: nouvelId(), checklist_id, nom: g.nom, ordre });
    }
    for (const l of g.lignes) {
      const ref = l.ref || { source: 'bibliotheque', id: l.article_id };
      const r = creerBesoinTx(tx, { checklist_id, ref, quantite: l.quantite, groupe_id: groupe.id, provenance: { type: 'modele', modele_id: modele.id }, note: l.note || null });
      if (!r.ok) return r;
      ajoutes++;
    }
  }
  return termine(tx, { ajoutes });
}

export function associerContenant(etat, { besoin_id, contenant_id }) {
  const tx = new Tx(etat);
  const b = tx.lire('checklist_besoins', besoin_id);
  if (!b) return refus('INTROUVABLE', 'Besoin introuvable.');
  const a = tx.article(b.ref);
  if (!a || !a.peut_etre_contenant) return refus('PAS_UN_CONTENANT', 'Cette ligne n\'est pas un contenant.');
  const r = ajouterContenantTx(tx, b.checklist_id, contenant_id, null);
  if (!r.ok) return r;
  tx.put('checklist_besoins', { ...b, contenant_associe_id: contenant_id });
  return termine(tx, { checklist_contenant_id: r.id });
}

// ---------- Placements : déplacer, cocher ----------
function fusionnerOuCreer(tx, besoin_id, cibleId, quantite, cochees, ordre) {
  const existant = tx.lister('checklist_placements', (p) => p.besoin_id === besoin_id && p.checklist_contenant_id === cibleId)[0];
  if (existant) {
    tx.put('checklist_placements', { ...existant, quantite: existant.quantite + quantite, quantite_cochee: existant.quantite_cochee + cochees });
    return existant.id;
  }
  const o = ordre || (tx.lister('checklist_placements', (p) => p.checklist_contenant_id === cibleId).reduce((m, p) => Math.max(m, p.ordre), 0) + 1);
  return tx.put('checklist_placements', { id: nouvelId(), besoin_id, checklist_contenant_id: cibleId, quantite, quantite_cochee: cochees, ordre: o }).id;
}

// Déplacer tout ou partie d'un placement vers un contenant (null = Hors contenant).
// La coche est conservée. Si seule une partie est déplacée, le placement est scindé.
// `cochees` : combien d'exemplaires cochés sont déplacés (par défaut : les cochés d'abord).
export function deplacerPlacement(etat, { placement_id, vers, quantite, cochees }) {
  const tx = new Tx(etat);
  const p = tx.lire('checklist_placements', placement_id);
  if (!p) return refus('INTROUVABLE', 'Placement introuvable.');
  const b = tx.lire('checklist_besoins', p.besoin_id);
  const e = C.evenementDeChecklist(tx, b.checklist_id);
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  const q = quantite === undefined ? p.quantite : quantite;
  if (!entier(q) || q < 1 || q > p.quantite) return refus('QUANTITE_INVALIDE', 'Quantité à déplacer invalide.');
  if (vers !== null) {
    const cible = tx.lire('checklist_contenants', vers);
    if (!cible || cible.checklist_id !== b.checklist_id) return refus('CONTENANT_INVALIDE', 'Contenant introuvable dans cette check-list.');
  }
  if (vers === p.checklist_contenant_id) return termine(tx, { aucun_changement: true });
  const c = cochees === undefined ? Math.min(p.quantite_cochee, q) : cochees;
  if (!entier(c) || c < 0 || c > Math.min(p.quantite_cochee, q) || (q - c) > (p.quantite - p.quantite_cochee)) {
    return refus('COCHEES_INVALIDES', 'Répartition des exemplaires cochés impossible.');
  }
  if (q === p.quantite) {
    tx.delete('checklist_placements', p.id);
    fusionnerOuCreer(tx, p.besoin_id, vers, q, c, p.ordre);
  } else {
    tx.put('checklist_placements', { ...p, quantite: p.quantite - q, quantite_cochee: p.quantite_cochee - c });
    fusionnerOuCreer(tx, p.besoin_id, vers, q, c);
  }
  return termine(tx);
}

// Cocher / décocher : fixe le nombre d'exemplaires cochés d'un placement.
// Un article réservé par un autre événement reste dans la check-list mais n'est pas cochable.
export function cocher(etat, { placement_id, quantite_cochee }) {
  const tx = new Tx(etat);
  const p = tx.lire('checklist_placements', placement_id);
  if (!p) return refus('INTROUVABLE', 'Placement introuvable.');
  const q = quantite_cochee;
  if (!entier(q) || q < 0 || q > p.quantite) return refus('QUANTITE_INVALIDE', 'Nombre d\'exemplaires coché invalide.');
  const b = tx.lire('checklist_besoins', p.besoin_id);
  const cl = tx.lister('checklists', (c) => c.id === b.checklist_id)[0];
  const e = tx.lire('evenements', cl.evenement_id);
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  const a = tx.article(b.ref);
  let inventaireAjoute = false;
  if (q > p.quantite_cochee && a && !a.peut_etre_contenant) {
    let inv = C.trouverInventaire(tx, b.ref);
    if (!inv) { // règle A : l'article est ajouté à l'inventaire, stock « non renseigné », sans blocage
      inv = tx.put('inventaire_articles', { id: nouvelId(), profil_id: etat.profilId, ref: b.ref, stock_reel: null, stock_souhaite: null });
      inventaireAjoute = true;
    }
    if (inv.stock_reel !== null) {
      const ailleurs = C.cocheesAilleurs(tx, b.ref, e.id);
      const dejaIci = C.cocheesParEvenement(tx, b.ref).get(e.id) || 0;
      const total = dejaIci - p.quantite_cochee + q;
      if (total > inv.stock_reel) return refus('STOCK_INSUFFISANT', 'Le stock réel ne permet pas de cocher cette quantité.', { disponible: Math.max(0, inv.stock_reel - ailleurs.total) });
      if (total > inv.stock_reel - ailleurs.total) {
        return refus('RESERVE_AUTRE_EVENEMENT', 'Article déjà réservé pour un autre événement.', { evenements: ailleurs.evenements, disponible: Math.max(0, inv.stock_reel - ailleurs.total) });
      }
    }
  }
  tx.put('checklist_placements', { ...p, quantite_cochee: q });
  return termine(tx, { inventaire_ajoute: inventaireAjoute });
}

// ---------- Quantités, retrait, contenants de la check-list ----------
// Hausse : les nouveaux exemplaires restent à préparer (Hors contenant).
// Baisse : on retire d'abord les exemplaires non cochés ; retirer des cochés demande `confirmer: true`.
export function modifierQuantiteBesoin(etat, { besoin_id, quantite, confirmer = false }) {
  const tx = new Tx(etat);
  const b = tx.lire('checklist_besoins', besoin_id);
  if (!b) return refus('INTROUVABLE', 'Besoin introuvable.');
  if (C.evenementDeChecklist(tx, b.checklist_id).statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  if (!entier(quantite) || quantite < 1) return refus('QUANTITE_INVALIDE', 'La quantité doit être un nombre entier d\'au moins 1.');
  const delta = quantite - b.quantite_requise;
  if (delta === 0) return termine(tx, { aucun_changement: true });
  if (delta > 0) {
    fusionnerOuCreer(tx, b.id, null, delta, 0);
  } else {
    let reste = -delta;
    const ps = C.placementsDeBesoin(tx, b.id).map((p) => ({ ...p })).sort((x, y) => (x.checklist_contenant_id === null ? 0 : 1) - (y.checklist_contenant_id === null ? 0 : 1));
    const nonCochees = ps.reduce((s, p) => s + (p.quantite - p.quantite_cochee), 0);
    const cocheesARetirer = Math.max(0, reste - nonCochees);
    if (cocheesARetirer > 0 && !confirmer) return refus('CONFIRMATION_REQUISE', 'Des exemplaires déjà cochés seraient retirés.', { cochees_a_retirer: cocheesARetirer });
    for (const p of ps) { // d'abord les non cochés
      if (reste === 0) break;
      const r = Math.min(reste, p.quantite - p.quantite_cochee);
      if (r > 0) { p.quantite -= r; reste -= r; }
    }
    for (const p of ps) { // puis, avec confirmation, les cochés
      if (reste === 0) break;
      const r = Math.min(reste, p.quantite_cochee);
      if (r > 0) { p.quantite -= r; p.quantite_cochee -= r; reste -= r; }
    }
    for (const p of ps) {
      if (p.quantite === 0) tx.delete('checklist_placements', p.id); else tx.put('checklist_placements', p);
    }
  }
  tx.put('checklist_besoins', { ...b, quantite_requise: quantite });
  return termine(tx);
}

export function retirerBesoin(etat, { besoin_id }) {
  const tx = new Tx(etat);
  const b = tx.lire('checklist_besoins', besoin_id);
  if (!b) return refus('INTROUVABLE', 'Besoin introuvable.');
  if (C.evenementDeChecklist(tx, b.checklist_id).statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  for (const p of C.placementsDeBesoin(tx, b.id)) tx.delete('checklist_placements', p.id);
  tx.delete('checklist_besoins', b.id);
  return termine(tx);
}

// Retirer un contenant de la préparation : ses articles passent dans « Hors contenant »
// (quantités et coches conservées, affectation à l'événement conservée). Le contenant reste dans l'inventaire.
export function supprimerContenantChecklist(etat, { checklist_contenant_id }) {
  const tx = new Tx(etat);
  const x = tx.lire('checklist_contenants', checklist_contenant_id);
  if (!x) return refus('INTROUVABLE', 'Contenant introuvable.');
  if (C.evenementDeChecklist(tx, x.checklist_id).statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  const contenus = tx.lister('checklist_placements', (p) => p.checklist_contenant_id === x.id);
  for (const p of contenus) {
    tx.delete('checklist_placements', p.id);
    fusionnerOuCreer(tx, p.besoin_id, null, p.quantite, p.quantite_cochee);
  }
  for (const f of tx.lister('checklist_contenants', (y) => y.parent_id === x.id)) tx.put('checklist_contenants', { ...f, parent_id: x.parent_id });
  for (const b of tx.lister('checklist_besoins', (y) => y.contenant_associe_id === x.contenant_id && y.checklist_id === x.checklist_id)) {
    tx.put('checklist_besoins', { ...b, contenant_associe_id: null });
  }
  tx.delete('checklist_contenants', x.id);
  return termine(tx, { etait_vide: contenus.length === 0 });
}

// ---------- Clôture et annulation ----------
// Clôture simple : consommations confirmées (par défaut : quantités cochées des consommables),
// déduites du stock réel (jamais sous 0 ; aucune déduction si le stock n'est pas renseigné).
export function cloturerEvenement(etat, { evenement_id, consommations }) {
  const tx = new Tx(etat);
  const e = tx.lire('evenements', evenement_id);
  if (!e) return refus('INTROUVABLE', 'Événement introuvable.');
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement est déjà terminé ou annulé.');
  const liste = consommations === undefined
    ? C.proposerConsommations(tx, evenement_id).map((x) => ({ ref: x.ref, quantite: x.quantite }))
    : consommations;
  for (const x of liste) {
    if (typeof x.quantite !== 'number' || !(x.quantite >= 0)) return refus('QUANTITE_INVALIDE', 'Quantité consommée invalide.');
  }
  const deduites = [];
  for (const x of liste) {
    const inv = C.trouverInventaire(tx, x.ref);
    if (!inv || inv.stock_reel === null || x.quantite === 0) continue;
    const nouveau = Math.max(0, inv.stock_reel - x.quantite);
    tx.put('inventaire_articles', { ...inv, stock_reel: nouveau });
    deduites.push({ ref: x.ref, quantite: inv.stock_reel - nouveau });
  }
  tx.put('evenements', { ...e, statut: 'termine', cloture_le: maintenant(), consommations: liste.map((x) => ({ ref: x.ref, quantite: x.quantite })) });
  return termine(tx, { deduites });
}

export function annulerEvenement(etat, { evenement_id }) {
  const tx = new Tx(etat);
  const e = tx.lire('evenements', evenement_id);
  if (!e) return refus('INTROUVABLE', 'Événement introuvable.');
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement est déjà terminé ou annulé.');
  tx.put('evenements', { ...e, statut: 'annule' });
  return termine(tx);
}
