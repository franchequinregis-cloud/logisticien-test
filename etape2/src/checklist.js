// Check-list d'un événement (étape 4b-1) : ajout de modèles avec sélection, ajout d'un article, groupes, notes,
// « Enregistrer comme modèle », vue pour l'écran. Mêmes conventions que operations.js : rien n'est écrit par ici,
// chaque opération renvoie { ok, changements } ou { ok:false, code, message }.
import { Tx } from './etat.js';
import { caseUnique, unitesLigne } from './caseunique.js';
import { nouvelId, maintenant, cleRef, nomCle } from './ids.js';
import * as C from './calculs.js';
import * as Ops from './operations.js';
import { marquerUtilise, validerModele, LIMITES, NOM_HORS_GROUPE } from './modeles.js';

const refus = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const termine = (tx, extra = {}) => ({ ok: true, changements: tx.changements(), ...extra });
const norm = nomCle;
const refDeLigne = (l) => l.ref || { source: 'bibliotheque', id: l.article_id };
const MESSAGE_INACTIF = 'Cet événement n\'est plus modifiable.';

function checklistActive(tx, checklist_id) {
  if (!tx.lire('checklists', checklist_id)) return refus('INTROUVABLE', 'Check-list introuvable.');
  const e = C.evenementDeChecklist(tx, checklist_id);
  if (!e || e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', MESSAGE_INACTIF);
  return null;
}

// ---------- Choix des lignes d'un modèle à l'ajout ----------
// Clé d'une ligne = « position du groupe : position de la ligne » dans le modèle tel qu'il est affiché.
const cle = (gi, li) => gi + ':' + li;

// Une entrée par ligne, avec sa case : cochée par défaut si « Indispensable », décochée si « Facultatif ».
export function lignesDuModele(etat, modele) {
  const res = [];
  modele.groupes.forEach((g, gi) => g.lignes.forEach((l, li) => {
    const ref = refDeLigne(l); const a = etat.article(ref);
    res.push({ cle: cle(gi, li), groupe_nom: g.nom, hors_groupe: !!g.hors_groupe, ref, nom: a ? a.nom : '(article inconnu)', unite: a ? a.unite : null,
      contenant: !!(a && a.peut_etre_contenant), quantite: l.quantite, statut: l.statut, note: l.note || null, coche_par_defaut: l.statut === 'Indispensable' });
  }));
  return res;
}
export function clesParDefaut(etat, modele) { return lignesDuModele(etat, modele).filter((x) => x.coche_par_defaut).map((x) => x.cle); }
// Le modèle réduit aux lignes choisies (les groupes sans ligne choisie disparaissent) ; le modèle d'origine n'est pas modifié.
export function modeleAvecSelection(modele, cles) {
  const choisies = new Set(cles);
  const groupes = modele.groupes.map((g, gi) => ({ ...g, lignes: g.lignes.filter((_, li) => choisies.has(cle(gi, li))) })).filter((g) => g.lignes.length);
  return { ...modele, groupes };
}
// Articles déjà présents parmi les lignes choisies : l'écran demande « Ajouter » (la quantité augmente) ou « Annuler ».
export function doublonsSelection(etat, { checklist_id, modele, cles }) {
  return Ops.doublonsAvecModele(etat, { checklist_id, modele: modeleAvecSelection(modele, cles) });
}
// Ajoute les lignes choisies (par défaut : les « Indispensable ») et marque le modèle comme récemment utilisé, en une seule écriture.
// `source` : 'perso' (Mes modèles) ou 'reference' (alors `references` = liste des modèles de référence).
export function ajouterModele(etat, { checklist_id, modele, source, cles, references }) {
  const choisies = cles === undefined ? clesParDefaut(etat, modele) : cles;
  const m = modeleAvecSelection(modele, choisies);
  if (!m.groupes.length) return refus('SELECTION_VIDE', 'Coche au moins une ligne à ajouter.');
  const r = Ops.composerDepuisModele(etat, { checklist_id, modele: m });
  if (!r.ok) return r;
  const u = marquerUtilise(etat, { source, id: modele.id, references });
  if (!u.ok) return u;
  return { ok: true, changements: [...r.changements, ...u.changements], ajoutes: r.ajoutes, fusionnes: r.fusionnes, recents: u.recents };
}

// ---------- Ajout d'un article ----------
// Article déjà présent (hors contenant) : sans `fusionner`, refus « DOUBLON » pour que l'écran demande Ajouter / Annuler ;
// avec `fusionner`, la quantité de la ligne existante augmente. Un contenant donne toujours une nouvelle ligne.
export function ajouterArticle(etat, { checklist_id, ref, quantite = 1, groupe_id = null, fusionner = false }) {
  const tx = new Tx(etat);
  const inactif = checklistActive(tx, checklist_id); if (inactif) return inactif;
  const a = tx.article(ref);
  if (!a) return refus('ARTICLE_INCONNU', 'Article introuvable : ' + cleRef(ref));
  if (!a.peut_etre_contenant) {
    const k = cleRef(ref);
    const existant = C.besoinsDeChecklist(tx, checklist_id).find((b) => cleRef(b.ref) === k);
    if (existant) {
      if (!fusionner) return refus('DOUBLON', 'Cet article est déjà dans la check-list.', { besoin_id: existant.id, quantite_actuelle: existant.quantite_requise });
      if (!Number.isInteger(quantite) || quantite < 1) return refus('QUANTITE_INVALIDE', 'La quantité doit être un nombre entier d\'au moins 1.');
      return Ops.modifierQuantiteBesoin(etat, { besoin_id: existant.id, quantite: existant.quantite_requise + quantite });
    }
  }
  return Ops.ajouterBesoin(etat, { checklist_id, ref, quantite, groupe_id });
}

// ---------- Groupes de la check-list ----------
function verifNomGroupe(tx, checklist_id, nom, ignorerId = null) {
  if (typeof nom !== 'string' || !nom.trim()) return refus('NOM_VIDE', 'Le nom du groupe est obligatoire.');
  if (nom.trim().length > LIMITES.nom) return refus('NOM_TROP_LONG', 'Le nom du groupe est trop long.');
  if (norm(nom) === norm(NOM_HORS_GROUPE)) return refus('NOM_RESERVE', '« ' + NOM_HORS_GROUPE + ' » est un nom réservé.');
  if (tx.lister('checklist_groupes', (g) => g.checklist_id === checklist_id && g.id !== ignorerId && norm(g.nom) === norm(nom)).length) return refus('NOM_EXISTANT', 'Un groupe porte déjà ce nom dans cette check-list.');
  return null;
}
export function ajouterGroupe(etat, { checklist_id, nom }) {
  const tx = new Tx(etat);
  const inactif = checklistActive(tx, checklist_id); if (inactif) return inactif;
  const e = verifNomGroupe(tx, checklist_id, nom); if (e) return e;
  const groupes = tx.lister('checklist_groupes', (g) => g.checklist_id === checklist_id);
  if (groupes.length >= LIMITES.groupes) return refus('TROP_DE_GROUPES', 'Trop de groupes dans cette check-list.');
  const g = tx.put('checklist_groupes', { id: nouvelId(), checklist_id, nom: nom.trim(), ordre: groupes.reduce((m, x) => Math.max(m, x.ordre), 0) + 1 });
  return termine(tx, { groupe_id: g.id });
}
export function renommerGroupe(etat, { groupe_id, nom }) {
  const tx = new Tx(etat);
  const g = tx.lire('checklist_groupes', groupe_id);
  if (!g) return refus('INTROUVABLE', 'Groupe introuvable.');
  const inactif = checklistActive(tx, g.checklist_id); if (inactif) return inactif;
  const e = verifNomGroupe(tx, g.checklist_id, nom, g.id); if (e) return e;
  tx.put('checklist_groupes', { ...g, nom: nom.trim() });
  return termine(tx);
}
// Un groupe qui contient des lignes ne se supprime qu'après réaffectation de ces lignes (comme dans les modèles).
export function supprimerGroupe(etat, { groupe_id }) {
  const tx = new Tx(etat);
  const g = tx.lire('checklist_groupes', groupe_id);
  if (!g) return refus('INTROUVABLE', 'Groupe introuvable.');
  const inactif = checklistActive(tx, g.checklist_id); if (inactif) return inactif;
  const n = C.besoinsDeChecklist(tx, g.checklist_id).filter((b) => b.groupe_id === g.id).length;
  if (n > 0) return refus('GROUPE_NON_VIDE', 'Déplace d\'abord les ' + n + ' ligne(s) de ce groupe vers un autre groupe.', { nb_lignes: n });
  tx.delete('checklist_groupes', g.id);
  return termine(tx);
}
// Déplace une ligne vers un autre groupe (groupe_id = null : « Hors groupe de matériel »). Quantité, coches et rangement ne changent pas.
export function deplacerBesoinDansGroupe(etat, { besoin_id, groupe_id }) {
  const tx = new Tx(etat);
  const b = tx.lire('checklist_besoins', besoin_id);
  if (!b) return refus('INTROUVABLE', 'Ligne introuvable.');
  const inactif = checklistActive(tx, b.checklist_id); if (inactif) return inactif;
  if (groupe_id !== null) {
    const g = tx.lire('checklist_groupes', groupe_id);
    if (!g || g.checklist_id !== b.checklist_id) return refus('GROUPE_INVALIDE', 'Groupe introuvable dans cette check-list.');
  }
  if ((b.groupe_id ?? null) === groupe_id) return termine(tx, { aucun_changement: true });
  tx.put('checklist_besoins', { ...b, groupe_id });
  return termine(tx);
}
// Plusieurs lignes d'un coup (4g-0.76), vers un groupe existant, hors groupe, ou un nouveau groupe nommé sur place : tout ou rien.
// Un nom déjà pris désigne le groupe existant : jamais de doublon. Quantités, coches et rangement ne changent pas.
export function deplacerBesoinsDansGroupe(etat, { checklist_id, besoin_ids, groupe_id = null, nouveau_nom = null }) {
  const tx = new Tx(etat);
  const inactif = checklistActive(tx, checklist_id); if (inactif) return inactif;
  const lignes = besoin_ids.map((id) => tx.lire('checklist_besoins', id));
  if (!lignes.length || lignes.some((b) => !b || b.checklist_id !== checklist_id)) return refus('INTROUVABLE', 'Ligne introuvable.');
  let cible = groupe_id; let nom = null;
  if (nouveau_nom !== null) {
    const groupes = tx.lister('checklist_groupes', (g) => g.checklist_id === checklist_id);
    const existant = groupes.find((g) => norm(g.nom) === norm(nouveau_nom));
    if (existant) cible = existant.id;
    else {
      const e = verifNomGroupe(tx, checklist_id, nouveau_nom); if (e) return e;
      if (groupes.length >= LIMITES.groupes) return refus('TROP_DE_GROUPES', 'Trop de groupes dans cette check-list.');
      cible = tx.put('checklist_groupes', { id: nouvelId(), checklist_id, nom: nouveau_nom.trim(), ordre: groupes.reduce((m, x) => Math.max(m, x.ordre), 0) + 1 }).id;
    }
  }
  if (cible !== null) {
    const g = tx.lire('checklist_groupes', cible);
    if (!g || g.checklist_id !== checklist_id) return refus('GROUPE_INVALIDE', 'Groupe introuvable dans cette check-list.');
    nom = g.nom;
  }
  const aDeplacer = lignes.filter((b) => (b.groupe_id ?? null) !== cible);
  for (const b of aDeplacer) tx.put('checklist_besoins', { ...b, groupe_id: cible });
  return termine(tx, { groupe_id: cible, nom: nom || NOM_HORS_GROUPE, deplaces: aDeplacer.length });
}

// Note facultative d'une ligne (vide = pas de note).
export function modifierNote(etat, { besoin_id, note }) {
  const tx = new Tx(etat);
  const b = tx.lire('checklist_besoins', besoin_id);
  if (!b) return refus('INTROUVABLE', 'Ligne introuvable.');
  const inactif = checklistActive(tx, b.checklist_id); if (inactif) return inactif;
  if (note !== null && note !== undefined && typeof note !== 'string') return refus('NOTE_INVALIDE', 'La note est invalide.');
  const n = note === null || note === undefined || note.trim() === '' ? null : note.trim();
  if (n !== null && n.length > LIMITES.note) return refus('NOTE_INVALIDE', 'La note est trop longue.');
  tx.put('checklist_besoins', { ...b, note: n });
  return termine(tx);
}

// ---------- « Enregistrer comme modèle personnel » ----------
function nomDisponible(existants, base) {
  const pris = new Set(existants.map(norm));
  const racine = base.trim().slice(0, LIMITES.nom - 8);
  let nom = racine; let k = 2;
  while (pris.has(norm(nom))) { nom = racine + ' (' + k + ')'; k++; }
  return nom;
}
// Copie indépendante de la check-list en modèle (tout est « Indispensable » : dans une check-list, tout est obligatoire).
// Sport du modèle : le premier sport de l'événement connu de la liste (à modifier ensuite). Nom : celui de l'événement, avec (2), (3)… si pris.
export function modeleDepuisChecklist(etat, { checklist_id, nom = null, sports }) {
  if (!Array.isArray(sports)) throw new Error('Liste des sports obligatoire');
  if (!etat.profilId) throw new Error('Aucun profil actif');
  const tx = new Tx(etat);
  if (!tx.lire('checklists', checklist_id)) return refus('INTROUVABLE', 'Check-list introuvable.');
  const ev = C.evenementDeChecklist(tx, checklist_id);
  const besoins = C.besoinsDeChecklist(tx, checklist_id);
  if (!besoins.length) return refus('CHECKLIST_VIDE', 'La check-list est vide : il n\'y a rien à enregistrer.');
  const sport_id = (ev.sport_ids || ['multisports']).find((id) => sports.some((s) => s.id === id));
  if (!sport_id) return refus('SPORT_INCONNU', 'Aucun sport connu pour cet événement.');
  // Le modèle reste générique (décision du 10/12) : une variante redevient l'article de la bibliothèque dont elle dérive ;
  // deux lignes qui deviennent le même article dans un groupe (ex. G10 × 1 + générique × 1) se regroupent en une seule.
  const refModele = (b) => (b.ref.source === 'perso' ? C.refGenerique(tx, b.ref) : null) || b.ref;
  const lignesDe = (liste) => {
    const out = []; const parCle = new Map();
    for (const b of liste) {
      const ref = refModele(b);
      const contenant = !!(tx.article(ref) || {}).peut_etre_contenant;
      const k = cleRef(ref);
      const deja = !contenant && parCle.get(k);
      if (deja) {
        deja.quantite += b.quantite_requise;
        if (b.note) { const j = deja.note ? (deja.note === b.note ? deja.note : deja.note + ' ; ' + b.note) : b.note; if (j.length <= LIMITES.note) deja.note = j; }
        continue;
      }
      const l = { id: nouvelId(), ref, quantite: b.quantite_requise, statut: 'Indispensable', note: b.note || null };
      out.push(l); if (!contenant) parCle.set(k, l);
    }
    return out;
  };
  const groupes = tx.lister('checklist_groupes', (g) => g.checklist_id === checklist_id).sort((a, b) => a.ordre - b.ordre)
    .map((g, i) => ({ id: nouvelId(), nom: g.nom, ordre: i + 1, lignes: lignesDe(besoins.filter((b) => b.groupe_id === g.id)) }));
  const sansGroupe = besoins.filter((b) => (b.groupe_id ?? null) === null);
  if (sansGroupe.length) groupes.push({ id: nouvelId(), nom: NOM_HORS_GROUPE, hors_groupe: true, ordre: groupes.length + 1, lignes: lignesDe(sansGroupe) });
  const nomFinal = nomDisponible(tx.lister('modeles_perso').map((m) => m.nom), nom || ev.nom);
  const brouillon = { id: 'nouveau', nom: nomFinal, sport_id, description: '', groupes };
  const v = validerModele(tx, brouillon, { sports }); if (!v.ok) return v;
  const date = maintenant();
  const m = tx.put('modeles_perso', { id: nouvelId(), profil_id: etat.profilId, nom: nomFinal, sport_id, description: '', favori: false, origine: 'depuis_checklist', groupes, cree_le: date, modifie_le: date, dernier_usage: null });
  return termine(tx, { id: m.id, nom: nomFinal });
}

// ---------- Vue pour l'écran ----------
// Groupes dans l'ordre, chacun avec ses lignes dans l'ordre de la check-list ; les lignes sans groupe terminent la liste.
// Articles à préparer et exemplaires cochés d'un groupe (les lignes « contenant » ne comptent pas : elles ne se cochent jamais).
const totauxGroupe = (g) => {
  const ls = g.lignes.filter((l) => !l.est_contenant);
  return { ...g, requis: ls.reduce((n, l) => n + l.u_requis, 0), cochees: ls.reduce((n, l) => n + l.u_coche, 0) }; // une ligne en case unique compte pour 1 article
};
export function checklistAffichable(vue, checklist_id) {
  const besoins = C.besoinsDeChecklist(vue, checklist_id).slice().sort((a, b) => a.ordre - b.ordre);
  const ligne = (b) => {
    const a = vue.article(b.ref);
    const contenant = a && a.peut_etre_contenant;
    const c = contenant && b.contenant_associe_id ? vue.lire('contenants', b.contenant_associe_id) : null;
    const cochees = contenant ? 0 : C.placementsDeBesoin(vue, b.id).reduce((n, p) => n + p.quantite_cochee, 0);
    const iv = C.infoVariantes(vue, b.ref);
    const u = contenant ? { requis: 0, coche: 0 } : unitesLigne(a ? a.unite : null, b.quantite_requise, C.placementsDeBesoin(vue, b.id));
    return { case_unique: !contenant && caseUnique(a ? a.unite : null, b.quantite_requise), u_requis: u.requis, u_coche: u.coche, besoin_id: b.id, ref: b.ref, nom: a ? a.nom : '(article inconnu)', unite: a ? a.unite : null, quantite: b.quantite_requise, cochees, note: b.note || null,
      est_variante: iv.est_variante, generique_nom: iv.generique_nom, nb_variantes: iv.nb_variantes,
      provenance: b.provenance || null, est_contenant: !!contenant, contenant_associe_id: contenant ? (b.contenant_associe_id || null) : null, contenant_associe_nom: c ? c.nom : null };
  };
  const groupes = vue.lister('checklist_groupes', (g) => g.checklist_id === checklist_id).sort((a, b) => a.ordre - b.ordre)
    .map((g) => ({ id: g.id, nom: g.nom, hors_groupe: false, lignes: besoins.filter((b) => b.groupe_id === g.id).map(ligne) }))
    .map(totauxGroupe);
  const sans = besoins.filter((b) => (b.groupe_id ?? null) === null).map(ligne);
  if (sans.length) groupes.push(totauxGroupe({ id: null, nom: NOM_HORS_GROUPE, hors_groupe: true, lignes: sans }));
  return { groupes, nb_lignes: besoins.length };
}

// ---------- « Choisir mon article » (lot des variantes) ----------
// Ce qu'on peut choisir pour une ligne : les variantes de son article (sauf celle déjà utilisée) et l'article de la bibliothèque lui-même
// (`dans_inventaire` dit s'il est dans l'inventaire : l'écran décide quoi montrer). Chaque option indique le stock réel et le nombre d'exemplaires
// déjà demandés dans cette check-list. Les exemplaires non cochés de la ligne sont ceux que l'on peut remplacer.
export function optionsChoisirArticle(vue, besoin_id) {
  const b = vue.lire('checklist_besoins', besoin_id);
  if (!b) return refus('INTROUVABLE', 'Besoin introuvable.');
  const G = C.refGenerique(vue, b.ref);
  const lib = G ? vue.bib.get(G.id) : null;
  if (!G || !lib || lib.peut_etre_contenant) return refus('PAS_DE_VARIANTE', 'Cette ligne n\'a pas de variantes.');
  const dansCl = (ref) => { const x = C.besoinsDeChecklist(vue, b.checklist_id).find((y) => y.id !== b.id && cleRef(y.ref) === cleRef(ref)); return x ? x.quantite_requise : 0; };
  const option = (ref, nom, generique) => { const inv = C.trouverInventaire(vue, ref); return { ref, nom, est_generique: generique, dans_inventaire: !!inv, stock_reel: inv ? inv.stock_reel : null, deja_dans_la_checklist: dansCl(ref) }; };
  const options = [];
  for (const v of C.variantesEnInventaire(vue, G.id).sort((x, y) => x.nom.localeCompare(y.nom, 'fr'))) {
    const ref = { source: 'perso', id: v.id };
    if (cleRef(ref) !== cleRef(b.ref)) options.push(option(ref, v.nom, false));
  }
  if (cleRef(G) !== cleRef(b.ref)) options.push(option(G, lib.nom, true));
  const ps = C.placementsDeBesoin(vue, b.id);
  return { ok: true, generique: { ref: G, nom: lib.nom }, courant: b.ref, quantite: b.quantite_requise, remplacables: ps.reduce((n, p) => n + (p.quantite - p.quantite_cochee), 0), options };
}

// ---------- Manques prévisionnels (4c-4) : ce que les écrans affichent ----------
// Pour un événement actif : un objet par article en risque de manque, avec les noms des événements qui consomment le stock avant lui et ceux à égalité.
export function manquesPourEvenement(vue, evenement_id) {
  const nomEv = (id) => { const x = vue.lire('evenements', id); return x ? { id, nom: x.nom, date: x.date_debut, heure: x.heure_debut || null } : { id, nom: '(événement inconnu)', date: null, heure: null }; };
  return C.manquePrevisionnel(vue).filter((a) => a.evenement_id === evenement_id).map((a) => {
    const art = vue.article(a.ref);
    return { cle: cleRef(a.ref), ref: a.ref, nom: art ? art.nom : '(article inconnu)', unite: art ? art.unite : null, requis: a.requis, disponible: a.disponible, manque: a.manque,
      avant: a.avant.map((x) => ({ ...nomEv(x.evenement_id), quantite: x.quantite })), ex_aequo: a.ex_aequo, egaux: a.egaux.map(nomEv) };
  }).sort((x, y) => x.nom.localeCompare(y.nom, 'fr'));
}
// Identifiants des événements actifs qui ont au moins un manque prévu (pastille de la liste des événements).
export function evenementsEnManque(vue) { return new Set(C.manquePrevisionnel(vue).map((a) => a.evenement_id)); }
