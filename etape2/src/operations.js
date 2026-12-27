// Opérations : chacune lit l'état, vérifie les règles et renvoie { ok, changements } ou { ok:false, code, message }.
// Rien n'est écrit tant que l'appelant n'applique pas les changements (jouer) puis ne les enregistre pas en base.
import { Tx } from './etat.js';
import { caseUnique } from './caseunique.js';
import { uniteEntiere } from './unites.js';
import { nouvelId, maintenant, cleRef, refPerso, nomCle } from './ids.js';
import * as C from './calculs.js';
import { validerLocalisation, localisationEffective } from './localisation.js';
import { validerMeteo } from './meteo.js';
import { photoEvenementTx } from './photos.js';

const refus = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const termine = (tx, extra = {}) => ({ ok: true, changements: tx.changements(), ...extra });
const entier = (n) => Number.isInteger(n);
const nomNorm = nomCle; // unicité des noms : sans accents ni casse
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_QUANTITE = 100000; // même limite que dans les modèles
const MAX_NOTE = 500;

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

// Renomme le profil ACTIF, et lui seul (même règle que la restauration). Changer seulement la casse ou les accents est permis.
export function renommerProfil(etat, { nom }) {
  const pid = exigerProfil(etat);
  const n = String(nom || '').trim();
  if (!n) return refus('NOM_VIDE', 'Le nom du profil est obligatoire.');
  const tx = new Tx(etat);
  const p = tx.lire('profils', pid);
  if (!p) return refus('INTROUVABLE', 'Profil introuvable.');
  if (p.nom === n) return refus('NOM_INCHANGE', 'C\'est déjà le nom de ce profil.');
  if (tx.lister('profils', (x) => x.id !== pid && nomNorm(x.nom) === nomNorm(n)).length) return refus('NOM_EXISTANT', 'Un autre profil porte déjà ce nom.');
  tx.put('profils', { ...p, nom: n });
  return termine(tx, { ancien: p.nom, nom: n });
}

// Crée ou met à jour la ligne d'inventaire. undefined = inchangé ; null = non renseigné.
export function definirStock(etat, { ref, stock_reel, stock_souhaite }) {
  const pid = exigerProfil(etat);
  const tx = new Tx(etat);
  const a = tx.article(ref);
  if (!a) return refus('ARTICLE_INCONNU', 'Article introuvable.');
  if (a.peut_etre_contenant) return refus('CONTENANT', 'Un contenant se gère comme une fiche individuelle, sans stock.');
  for (const v of [stock_reel, stock_souhaite]) if (v !== undefined && !nombreOuNull(v)) return refus('STOCK_INVALIDE', 'Le stock doit être un nombre positif ou nul, ou « non renseigné ».');
  for (const v of [stock_reel, stock_souhaite]) if (typeof v === 'number' && uniteEntiere(a.unite) && !Number.isInteger(v)) return refus('STOCK_ENTIER', 'Cet article se compte en nombre entier.');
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
  const a = tx.article(ref);
  if (a && uniteEntiere(a.unite) && !Number.isInteger(quantite)) return refus('QUANTITE_ENTIERE', 'Cet article s\'achète en nombre entier.');
  tx.put('inventaire_articles', { ...inv, stock_reel: Math.round((inv.stock_reel + quantite) * 1e6) / 1e6 });
  return termine(tx);
}

export function creerContenant(etat, { nom, ref_type = null }) {
  const pid = exigerProfil(etat);
  const n = String(nom || '').trim();
  if (!n) return refus('NOM_VIDE', 'Le nom du contenant est obligatoire.');
  const tx = new Tx(etat);
  if (tx.lister('contenants', (c) => nomNorm(c.nom) === nomNorm(n)).length) return refus('NOM_EXISTANT', 'Un contenant porte déjà ce nom.');
  const t = verifierTypeContenant(tx, ref_type);
  if (!t.ok) return t;
  const c = tx.put('contenants', { id: nouvelId(), profil_id: pid, nom: n, ref_type: t.ref });
  return termine(tx, { id: c.id });
}

// ---------- Événements et check-lists ----------
// ---------- Événements (étape 4a) ----------
const LIMITES_EVENEMENT = { nom: 200, lieu: 200, adresse: 300, participant: 80, participants: 30 };
const SPORT_PAR_DEFAUT = 'multisports'; // « Autre / multisports » : aucun événement n'est bloqué faute de sport

// Date réelle du calendrier (refuse 2026-02-30), pas seulement la forme AAAA-MM-JJ.
function dateValide(s) {
  if (typeof s !== 'string' || !DATE.test(s)) return false;
  const [a, m, j] = s.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j));
  return d.getUTCFullYear() === a && d.getUTCMonth() === m - 1 && d.getUTCDate() === j;
}
const texteOuNull = (v) => (v === null || v === undefined || String(v).trim() === '' ? null : String(v).trim());

// Participants : simple liste de noms (sans lien entre appareils). Exportée pour que l'écran applique la même règle à l'ajout.
export function validerParticipants(liste) {
  if (!Array.isArray(liste)) return refus('PARTICIPANTS_INVALIDES', 'Liste de participants invalide.');
  if (liste.length > LIMITES_EVENEMENT.participants) return refus('TROP_DE_PARTICIPANTS', 'Trop de participants (' + LIMITES_EVENEMENT.participants + ' au maximum).');
  const participants = []; const vus = new Set();
  for (const brut of liste) {
    const n = typeof brut === 'string' ? brut.trim() : '';
    if (!n) return refus('PARTICIPANT_VIDE', 'Un nom de participant est vide.');
    if (n.length > LIMITES_EVENEMENT.participant) return refus('PARTICIPANT_TROP_LONG', 'Un nom de participant est trop long.');
    const k = nomNorm(n);
    if (vus.has(k)) return refus('PARTICIPANT_EN_DOUBLE', 'Le participant « ' + n + ' » est en double.');
    vus.add(k); participants.push(n);
  }
  return { ok: true, participants };
}

// Contrôle et normalise l'ensemble des champs modifiables d'un événement.
function validerChampsEvenement(c, sports) {
  const nom = String(c.nom || '').trim();
  if (!nom) return refus('NOM_VIDE', 'Le nom de l\'événement est obligatoire.');
  if (nom.length > LIMITES_EVENEMENT.nom) return refus('NOM_TROP_LONG', 'Le nom de l\'événement est trop long.');
  if (!dateValide(c.date_debut)) return refus('DATE_INVALIDE', 'Date de début invalide.');
  if (c.heure_debut !== null && !(typeof c.heure_debut === 'string' && HEURE.test(c.heure_debut))) return refus('HEURE_INVALIDE', 'Heure de début invalide.');
  if (c.date_fin !== null && !dateValide(c.date_fin)) return refus('DATE_FIN_INVALIDE', 'Date de fin invalide.');
  if (c.heure_fin !== null && !(typeof c.heure_fin === 'string' && HEURE.test(c.heure_fin))) return refus('HEURE_FIN_INVALIDE', 'Heure de fin invalide.');
  if (c.date_fin !== null && c.date_fin < c.date_debut) return refus('FIN_AVANT_DEBUT', 'La date de fin ne peut pas précéder la date de début.');
  const memeJour = c.date_fin === null || c.date_fin === c.date_debut;
  if (memeJour && c.heure_debut !== null && c.heure_fin !== null && c.heure_fin <= c.heure_debut) {
    return refus('FIN_AVANT_DEBUT', 'L\'heure de fin doit suivre l\'heure de début (pour un événement de nuit, indique la date de fin du lendemain).');
  }
  // Sports : au moins un, tous connus, sans doublon.
  if (!Array.isArray(c.sport_ids)) return refus('SPORT_MANQUANT', 'Choisis au moins un sport.');
  const sport_ids = [...new Set(c.sport_ids)];
  if (sport_ids.length === 0) return refus('SPORT_MANQUANT', 'Choisis au moins un sport.');
  // `sports` absent = liste non contrôlée (sports par défaut ou déjà enregistrés) ; présent = chaque sport doit y figurer.
  if (sports !== undefined && sport_ids.some((id) => !sports.some((s) => s.id === id))) return refus('SPORT_INCONNU', 'Sport inconnu : choisis dans la liste.');
  const lieu = texteOuNull(c.lieu);
  if (lieu !== null && lieu.length > LIMITES_EVENEMENT.lieu) return refus('LIEU_TROP_LONG', 'Le lieu est trop long.');
  const adresse = texteOuNull(c.adresse);
  if (adresse !== null && adresse.length > LIMITES_EVENEMENT.adresse) return refus('ADRESSE_TROP_LONGUE', 'L\'adresse est trop longue.');
  const vp = validerParticipants(c.participants);
  if (!vp.ok) return vp;
  const participants = vp.participants;
  const vl = validerLocalisation(c.localisation);
  if (!vl.ok) return refus('LOCALISATION_INVALIDE', 'Localisation invalide.');
  const localisation = localisationEffective(vl.valeur, adresse, lieu); // un résultat de recherche ne survit pas à un changement d'adresse
  return { ok: true, valeurs: { nom, date_debut: c.date_debut, heure_debut: c.heure_debut, date_fin: c.date_fin, heure_fin: c.heure_fin, sport_ids, lieu, adresse, participants, localisation } };
}

// Création : nom et date de début obligatoires ; fin, horaires, lieu, adresse et participants facultatifs.
// Sans sport fourni, « Autre / multisports » est retenu. Une check-list vide est créée avec l'événement.
export function creerEvenement(etat, args) {
  const pid = exigerProfil(etat);
  const tx = new Tx(etat);
  const r = creerEvenementTx(tx, pid, args);
  if (!r.ok) return r;
  const ph = photoEvenementTx(etat, tx, r.evenement_id, args.photo);
  return ph.ok ? termine(tx, { evenement_id: r.evenement_id, checklist_id: r.checklist_id, fichiers: ph.fichiers }) : ph;
}
// Version « transaction » : permet d'enchaîner d'autres écritures dans la même opération (copie d'une check-list, 4e-2).
function creerEvenementTx(tx, pid, { nom, date_debut, heure_debut = null, date_fin = null, heure_fin = null, sport_ids, sports, lieu = null, adresse = null, participants = [], localisation = null }) {
  if (sport_ids !== undefined && !Array.isArray(sports)) throw new Error('Liste des sports obligatoire');
  const v = validerChampsEvenement({ nom, date_debut, heure_debut, date_fin, heure_fin, sport_ids: sport_ids === undefined ? [SPORT_PAR_DEFAUT] : sport_ids, lieu, adresse, participants, localisation },
    sport_ids === undefined ? undefined : sports);
  if (!v.ok) return v;
  const e = tx.put('evenements', { id: nouvelId(), profil_id: pid, ...v.valeurs, statut: 'actif', priorite: null, cloture_le: null, consommations: [] });
  const cl = tx.put('checklists', { id: nouvelId(), profil_id: pid, evenement_id: e.id });
  return { ok: true, evenement_id: e.id, checklist_id: cl.id };
}

// « Créer un événement à partir de celui-ci » (4e-2) : seulement depuis un événement terminé ou annulé. Les informations viennent du formulaire (pré-rempli
// par l'écran) ; la check-list d'origine est recopiée en UNE écriture (tout ou rien) : groupes, lignes (quantités, notes, provenance, variantes), contenants
// associés avec leur imbrication, rangement des articles dans les contenants. Coches, présences de sous-contenants, chargement, statut et priorité
// repartent à zéro. La copie est indépendante de l'origine, qui n'est jamais modifiée. Une ligne dont l'article n'existe plus n'est pas reprise (comptée) ;
// un contenant disparu de l'inventaire n'est pas repris et ses articles passent « Hors contenant ».
export function creerEvenementDepuis(etat, { source_id, ...args }) {
  const pid = exigerProfil(etat);
  const tx = new Tx(etat);
  const src = tx.lire('evenements', source_id);
  if (!src) return refus('INTROUVABLE', 'Événement d\'origine introuvable.');
  if (src.statut === 'actif') return refus('SOURCE_ACTIVE', 'On ne crée un événement à partir d\'un autre que s\'il est terminé ou annulé.');
  const r = creerEvenementTx(tx, pid, args);
  if (!r.ok) return r;
  const ph = photoEvenementTx(etat, tx, r.evenement_id, args.photo); // la photo d'origine n'est pas reprise
  if (!ph.ok) return ph;
  const clSrc = tx.lister('checklists', (c) => c.evenement_id === source_id)[0];
  let copiees = 0; let ignorees = 0;
  if (clSrc) {
    const nouvelle = r.checklist_id;
    const groupes = new Map();
    for (const g of tx.lister('checklist_groupes', (x) => x.checklist_id === clSrc.id).sort((x, y) => (x.ordre || 0) - (y.ordre || 0))) {
      groupes.set(g.id, tx.put('checklist_groupes', { ...g, id: nouvelId(), checklist_id: nouvelle }).id);
    }
    const ccs = tx.lister('checklist_contenants', (x) => x.checklist_id === clSrc.id);
    const idCc = new Map(ccs.map((x) => [x.id, nouvelId()]));
    const ccValides = new Set(ccs.filter((x) => tx.lire('contenants', x.contenant_id)).map((x) => x.id));
    for (const x of ccs) {
      if (!ccValides.has(x.id)) continue;
      const { present: _p, charge: _c, ...reste } = x; // présence et chargement repartent à zéro
      tx.put('checklist_contenants', { ...reste, id: idCc.get(x.id), checklist_id: nouvelle, parent_id: x.parent_id && ccValides.has(x.parent_id) ? idCc.get(x.parent_id) : null });
    }
    for (const b of tx.lister('checklist_besoins', (y) => y.checklist_id === clSrc.id).sort((x, y) => x.ordre - y.ordre)) {
      if (!tx.article(b.ref)) { ignorees += 1; continue; }
      const nid = nouvelId();
      const copie = { ...b, id: nid, checklist_id: nouvelle, groupe_id: b.groupe_id ? (groupes.get(b.groupe_id) ?? null) : null };
      if (b.contenant_associe_id && !tx.lire('contenants', b.contenant_associe_id)) copie.contenant_associe_id = null;
      tx.put('checklist_besoins', copie);
      for (const p of C.placementsDeBesoin(tx, b.id)) {
        const { quantite_chargee: _q, ordre_coche: _o, ...rp } = p;
        tx.put('checklist_placements', { ...rp, id: nouvelId(), besoin_id: nid, quantite_cochee: 0,
          checklist_contenant_id: p.checklist_contenant_id && ccValides.has(p.checklist_contenant_id) ? idCc.get(p.checklist_contenant_id) : null });
      }
      copiees += 1;
    }
  }
  return termine(tx, { evenement_id: r.evenement_id, checklist_id: r.checklist_id, lignes_copiees: copiees, lignes_ignorees: ignorees, fichiers: ph.fichiers });
}

// Modification : seulement un événement actif. Un champ non fourni (undefined) reste inchangé ; null efface
// date_fin, heures, lieu et adresse. Changer la date ou l'heure de début efface le choix de priorité
// (l'égalité éventuelle n'est plus forcément la même).
export function modifierEvenement(etat, { evenement_id, sports, photo, ...champs }) {
  if (champs.sport_ids !== undefined && !Array.isArray(sports)) throw new Error('Liste des sports obligatoire');
  const tx = new Tx(etat);
  const e = tx.lire('evenements', evenement_id);
  if (!e) return refus('INTROUVABLE', 'Événement introuvable.');
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_MODIFIABLE', 'Un événement terminé ou annulé n\'est plus modifiable.');
  const fusion = {
    nom: champs.nom !== undefined ? champs.nom : e.nom,
    date_debut: champs.date_debut !== undefined ? champs.date_debut : e.date_debut,
    heure_debut: champs.heure_debut !== undefined ? champs.heure_debut : (e.heure_debut ?? null),
    date_fin: champs.date_fin !== undefined ? champs.date_fin : (e.date_fin ?? null),
    heure_fin: champs.heure_fin !== undefined ? champs.heure_fin : (e.heure_fin ?? null),
    sport_ids: champs.sport_ids !== undefined ? champs.sport_ids : (e.sport_ids ?? [SPORT_PAR_DEFAUT]),
    lieu: champs.lieu !== undefined ? champs.lieu : (e.lieu ?? null),
    adresse: champs.adresse !== undefined ? champs.adresse : (e.adresse ?? null),
    participants: champs.participants !== undefined ? champs.participants : (e.participants ?? []),
    localisation: champs.localisation !== undefined ? champs.localisation : (e.localisation ?? null),
  };
  const v = validerChampsEvenement(fusion, champs.sport_ids !== undefined ? sports : undefined);
  if (!v.ok) return v;
  const debutChange = v.valeurs.date_debut !== e.date_debut || v.valeurs.heure_debut !== (e.heure_debut ?? null);
  tx.put('evenements', { ...e, ...v.valeurs, priorite: debutChange ? null : e.priorite });
  const ph = photoEvenementTx(etat, tx, evenement_id, photo);
  return ph.ok ? termine(tx, { evenement_id, fichiers: ph.fichiers }) : ph;
}

// Dernière lecture météo (4g-3) : rangée dans l'événement, donc sauvegardée, restaurée et supprimée avec lui. Rien d'autre n'est touché.
export function enregistrerMeteo(etat, { evenement_id, meteo }) {
  const tx = new Tx(etat);
  const e = tx.lire('evenements', evenement_id);
  if (!e) return refus('INTROUVABLE', 'Événement introuvable.');
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  const v = validerMeteo(meteo);
  if (!v.ok) return refus('METEO_INVALIDE', 'La météo reçue est illisible.');
  tx.put('evenements', { ...e, meteo: v.valeur });
  return termine(tx);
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

// Fixe l'ordre de priorité d'événements à égalité exacte (4c-4) : le premier de la liste est prioritaire (0), puis 1, 2…
// Une seule opération pour tous, tout ou rien ; seuls des événements actifs sont acceptés.
export function ordonnerPriorites(etat, { evenement_ids }) {
  if (!Array.isArray(evenement_ids) || evenement_ids.length < 2) return refus('PRIORITE_INVALIDE', 'Il faut au moins deux événements à départager.');
  if (new Set(evenement_ids).size !== evenement_ids.length) return refus('PRIORITE_INVALIDE', 'Un événement figure deux fois.');
  const tx = new Tx(etat);
  const evs = [];
  for (const id of evenement_ids) {
    const e = tx.lire('evenements', id);
    if (!e) return refus('INTROUVABLE', 'Événement introuvable.');
    if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
    evs.push(e);
  }
  evs.forEach((e, i) => tx.put('evenements', { ...e, priorite: i }));
  return termine(tx);
}

export function ajouterContenantChecklist(etat, { checklist_id, contenant_id, parent_id = null }) {
  const tx = new Tx(etat);
  if (tx.lister('checklists', (c) => c.id === checklist_id).length && C.evenementDeChecklist(tx, checklist_id).statut !== 'actif') {
    return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  }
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

// Chargement (4d-1) : seuls les contenants du premier niveau portent un champ `charge`. Un contenant est « chargé » s'il l'est lui-même ou si le\n// contenant racine qui le porte l'est.
export function chargeEffective(tx, cc) {
  const vus = new Set(); let c = cc;
  while (c && c.parent_id && !vus.has(c.id)) { vus.add(c.id); c = tx.lire('checklist_contenants', c.parent_id); }
  return !!(c && c.charge);
}

// Imbrication : placer un contenant de la check-list dans un autre (sous-contenant) ou à la racine.
export function imbriquerContenant(etat, { checklist_contenant_id, parent_id }) {
  const tx = new Tx(etat);
  const x = tx.lire('checklist_contenants', checklist_contenant_id);
  if (!x) return refus('INTROUVABLE', 'Contenant introuvable.');
  if (C.evenementDeChecklist(tx, x.checklist_id).statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  if (parent_id !== null) {
    const p = tx.lire('checklist_contenants', parent_id);
    if (!p || p.checklist_id !== x.checklist_id) return refus('PARENT_INVALIDE', 'Contenant parent invalide.');
    for (let c = p; c; c = c.parent_id ? tx.lire('checklist_contenants', c.parent_id) : null) {
      if (c.id === x.id) return refus('CYCLE', 'Un contenant ne peut pas être placé dans lui-même.');
    }
  }
  // Changer de parent remet à zéro la présence (4c-3c) : « présent dans son parent » ne vaut que pour le parent où il a été coché.
  const change = (x.parent_id ?? null) !== parent_id;
  // 4d-1 : un contenant qui entre dans un parent perd son propre « chargé » (c'est le parent qui le porte) ; un sous-contenant qui passe à la racine garde l'état de chargement du contenant qui le portait.
  const nouvelleCharge = change ? (parent_id === null ? chargeEffective(tx, x) : false) : !!x.charge;
  tx.put('checklist_contenants', { ...x, parent_id, ...((x.present && change) ? { present: false } : {}), ...(nouvelleCharge !== !!x.charge ? { charge: nouvelleCharge } : {}) });
  return termine(tx);
}

// Présence d'un sous-contenant dans son parent (4c-3c) : une case « rangé dans le sac de voyage », cochable à tout moment (non bloquant si le
// sous-contenant est incomplet : l'avertissement est affiché par l'écran). Un contenant sans parent n'a pas de présence. Cocher est refusé si le
// contenant (ou celui qui le porte) est déjà utilisé pour un autre événement actif, comme pour les articles ; décocher est toujours permis.
export function marquerContenantPresent(etat, { checklist_contenant_id, present }) {
  const tx = new Tx(etat);
  const x = tx.lire('checklist_contenants', checklist_contenant_id);
  if (!x) return refus('INTROUVABLE', 'Contenant introuvable.');
  if (typeof present !== 'boolean') return refus('PRESENCE_INVALIDE', 'Valeur de présence invalide.');
  const e = C.evenementDeChecklist(tx, x.checklist_id);
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  if (!x.parent_id) return refus('SANS_PARENT', 'Ce contenant n\'est rangé dans aucun autre contenant.');
  if (present && !x.present) {
    const vus = new Set();
    for (let cc = x; cc && !vus.has(cc.id); cc = cc.parent_id ? tx.lire('checklist_contenants', cc.parent_id) : null) {
      vus.add(cc.id);
      const utilise = C.contenantUtilisePar(tx, cc.contenant_id, e.id);
      if (utilise.length) {
        const ct = tx.lire('contenants', cc.contenant_id);
        return refus('CONTENANT_UTILISE_AILLEURS', 'Le contenant « ' + (ct ? ct.nom : '') + ' » est déjà utilisé pour ' + utilise.map((u) => '« ' + u.nom + ' »').join(', ') + '.',
          { contenant_id: cc.contenant_id, evenements: utilise });
      }
    }
  }
  if (!!x.present === present) return termine(tx, { present, aucun_changement: true });
  tx.put('checklist_contenants', { ...x, present });
  return termine(tx, { present });
}

function creerBesoinTx(tx, { checklist_id, ref, quantite, groupe_id = null, provenance = { type: 'perso' }, note = null }) {
  if (!entier(quantite) || quantite < 1) return refus('QUANTITE_INVALIDE', 'La quantité doit être un nombre entier d\'au moins 1.');
  if (quantite > MAX_QUANTITE) return refus('QUANTITE_TROP_GRANDE', 'La quantité est trop grande.');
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

// Depuis « Préparation par contenant » (4g-0.33) : un exemplaire de plus ou de moins sur la ligne touchée, donc dans le contenant où l'on est.
// « − » ne retire ni un exemplaire coché ni la ligne : retirer une ligne reste dans « Par groupe ».
export function ajusterPlacement(etat, { placement_id, delta }) {
  const tx = new Tx(etat);
  const p = tx.lire('checklist_placements', placement_id);
  if (!p) return refus('INTROUVABLE', 'Ligne introuvable.');
  const b = tx.lire('checklist_besoins', p.besoin_id);
  if (C.evenementDeChecklist(tx, b.checklist_id).statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  if (delta !== 1 && delta !== -1) return refus('QUANTITE_INVALIDE', 'La quantité se change un exemplaire à la fois.');
  if (b.quantite_requise + delta > MAX_QUANTITE) return refus('QUANTITE_TROP_GRANDE', 'La quantité est trop grande.');
  if (delta < 0 && p.quantite <= 1) return refus('MINIMUM', 'Pour retirer la ligne, passe par « Par groupe ».');
  if (delta < 0 && p.quantite_cochee >= p.quantite) return refus('TOUT_COCHE', 'Tout est coché : décoche d\'abord un exemplaire (appui long sur la case).');
  const q = p.quantite + delta;
  tx.put('checklist_besoins', { ...b, quantite_requise: b.quantite_requise + delta });
  tx.put('checklist_placements', { ...p, quantite: q, ...(p.quantite_chargee > q ? { quantite_chargee: q } : {}) });
  return termine(tx);
}

// Article oublié, ajouté directement dans un contenant (4g-0.33). Nouvel article : ligne « hors groupe de matériel ». Article déjà dans la
// check-list : refus « DOUBLON » (l'écran demande), puis avec `fusionner` la quantité augmente et le supplément va dans ce contenant.
export function ajouterDansContenant(etat, { checklist_id, checklist_contenant_id, ref, quantite = 1, fusionner = false }) {
  const tx = new Tx(etat);
  if (!tx.lister('checklists', (c) => c.id === checklist_id).length) return refus('INTROUVABLE', 'Check-list introuvable.');
  if (C.evenementDeChecklist(tx, checklist_id).statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  const cible = tx.lire('checklist_contenants', checklist_contenant_id);
  if (!cible || cible.checklist_id !== checklist_id) return refus('CONTENANT_INVALIDE', 'Contenant introuvable dans cette check-list.');
  const a = tx.article(ref);
  if (!a) return refus('ARTICLE_INCONNU', 'Article introuvable : ' + cleRef(ref));
  if (a.peut_etre_contenant) return refus('EST_CONTENANT', 'Un contenant s\'ajoute avec « Ajouter un contenant ».');
  if (!entier(quantite) || quantite < 1) return refus('QUANTITE_INVALIDE', 'La quantité doit être un nombre entier d\'au moins 1.');
  const b = besoinFusionnable(tx, checklist_id, ref);
  if (!b) {
    const r = creerBesoinTx(tx, { checklist_id, ref, quantite, groupe_id: null });
    if (!r.ok) return r;
    tx.delete('checklist_placements', r.placement_id);
    const id = fusionnerOuCreer(tx, r.besoin_id, cible.id, quantite, 0);
    return termine(tx, { besoin_id: r.besoin_id, placement_id: id });
  }
  const total = b.quantite_requise + quantite;
  if (total > MAX_QUANTITE) return refus('QUANTITE_TROP_GRANDE', 'La quantité est trop grande.');
  // Case unique (grosse quantité) : la ligne reste en un seul morceau, on ne la coupe pas entre deux endroits.
  if (caseUnique(a.unite, total) && C.placementsDeBesoin(tx, b.id).some((p) => p.checklist_contenant_id !== cible.id)) {
    return refus('CASE_UNIQUE_AILLEURS', 'Cette ligne se range en un seul bloc et elle est ailleurs : déplace-la avec « Déplacer des lignes », ou change sa quantité là où elle est.');
  }
  if (!fusionner) return refus('DOUBLON', 'Cet article est déjà dans la check-list.', { besoin_id: b.id, quantite_actuelle: b.quantite_requise });
  tx.put('checklist_besoins', { ...b, quantite_requise: total });
  const id = fusionnerOuCreer(tx, b.id, cible.id, quantite, 0);
  return termine(tx, { besoin_id: b.id, placement_id: id });
}

// Articles du modèle déjà présents dans la check-list (pour l'avertissement Ajouter / Annuler).
// Besoin existant de même article vers lequel on fusionne (jamais pour un contenant : chaque ligne « contenant » reste distincte).
function besoinFusionnable(tx, checklist_id, ref) {
  const k = cleRef(ref);
  return C.besoinsDeChecklist(tx, checklist_id).find((b) => cleRef(b.ref) === k && !(tx.article(b.ref) || {}).peut_etre_contenant) || null;
}
const refDeLigneModele = (l) => l.ref || { source: 'bibliotheque', id: l.article_id };
function fusionNote(a, b) {
  const x = a || null; const y = b || null;
  if (!y || x === y) return x;
  if (!x) return y;
  const j = x + ' ; ' + y;
  return j.length > MAX_NOTE ? x : j;
}

// Articles du modèle déjà présents dans la check-list (une seule fois chacun, contenants exclus) : l'écran demande « Ajouter » ou « Annuler ».
export function doublonsAvecModele(etat, { checklist_id, modele }) {
  const vue = etat instanceof Tx ? etat : new Tx(etat);
  const vus = new Set(); const res = [];
  for (const g of modele.groupes) for (const l of g.lignes) {
    const ref = refDeLigneModele(l);
    const k = cleRef(ref);
    if (vus.has(k)) continue;
    if (besoinFusionnable(vue, checklist_id, ref)) { vus.add(k); res.push(ref); }
  }
  return res;
}

// Ajoute les lignes d'un modèle (ou d'une partie de modèle déjà filtrée par l'appelant). Un article déjà présent n'est pas dupliqué :
// sa quantité augmente (y compris quand le même article figure deux fois dans l'ajout). Les lignes « contenant » restent séparées.
// Un groupe « hors groupe » du modèle donne des lignes sans groupe. Rien n'est coché ni réservé.
export function composerDepuisModele(etat, { checklist_id, modele }) {
  const tx = new Tx(etat);
  if (!tx.lister('checklists', (c) => c.id === checklist_id).length) return refus('INTROUVABLE', 'Check-list introuvable.');
  const e = C.evenementDeChecklist(tx, checklist_id);
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  let ajoutes = 0; let fusionnes = 0;
  for (const g of modele.groupes) {
    if (!g.lignes.length) continue;
    // Le groupe n'est créé que si au moins une ligne y est réellement ajoutée (pas si tout fusionne dans des lignes existantes).
    let groupe_id; // undefined = pas encore résolu
    const groupeCible = () => {
      if (g.hors_groupe) return null;
      if (groupe_id !== undefined) return groupe_id;
      let groupe = tx.lister('checklist_groupes', (x) => x.checklist_id === checklist_id && nomNorm(x.nom) === nomNorm(g.nom))[0];
      if (!groupe) {
        const ordre = tx.lister('checklist_groupes', (x) => x.checklist_id === checklist_id).reduce((m, x) => Math.max(m, x.ordre), 0) + 1;
        groupe = tx.put('checklist_groupes', { id: nouvelId(), checklist_id, nom: g.nom, ordre });
      }
      groupe_id = groupe.id;
      return groupe_id;
    };
    for (const l of g.lignes) {
      const ref = refDeLigneModele(l);
      const existant = entier(l.quantite) && l.quantite >= 1 ? besoinFusionnable(tx, checklist_id, ref) : null;
      if (existant) {
        const q = existant.quantite_requise + l.quantite;
        if (q > MAX_QUANTITE) return refus('QUANTITE_TROP_GRANDE', 'La quantité serait trop grande.');
        fusionnerOuCreer(tx, existant.id, null, l.quantite, 0);
        tx.put('checklist_besoins', { ...tx.lire('checklist_besoins', existant.id), quantite_requise: q, note: fusionNote(existant.note, l.note) });
        fusionnes++;
        continue;
      }
      const r = creerBesoinTx(tx, { checklist_id, ref, quantite: l.quantite, groupe_id: groupeCible(), provenance: { type: 'modele', modele_id: modele.id }, note: l.note || null });
      if (!r.ok) return r;
      ajoutes++;
    }
  }
  return termine(tx, { ajoutes, fusionnes });
}
// Contenant de la check-list sans aucun contenu (ni article rangé, ni sous-contenant) : il peut disparaître sans rien déplacer.
function contenantChecklistVide(tx, cc) {
  return !tx.lister('checklist_placements', (p) => p.checklist_contenant_id === cc.id).length
    && !tx.lister('checklist_contenants', (y) => y.parent_id === cc.id).length;
}
// Associe un contenant de l'inventaire à une ligne « contenant ». Un contenant ne sert qu'à une ligne par check-list. Associer un autre
// contenant à une ligne déjà associée remplace l'association : l'ancien contenant quitte la check-list s'il est vide, sinon il y reste.
export function associerContenant(etat, { besoin_id, contenant_id }) {
  const tx = new Tx(etat);
  const b = tx.lire('checklist_besoins', besoin_id);
  if (!b) return refus('INTROUVABLE', 'Besoin introuvable.');
  if (C.evenementDeChecklist(tx, b.checklist_id).statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  const a = tx.article(b.ref);
  if (!a || !a.peut_etre_contenant) return refus('PAS_UN_CONTENANT', 'Cette ligne n\'est pas un contenant.');
  if (tx.lister('checklist_besoins', (y) => y.checklist_id === b.checklist_id && y.id !== b.id && y.contenant_associe_id === contenant_id).length) {
    return refus('CONTENANT_DEJA_ASSOCIE', 'Ce contenant est déjà associé à une autre ligne de cette check-list.');
  }
  const ancien = b.contenant_associe_id && b.contenant_associe_id !== contenant_id ? b.contenant_associe_id : null;
  const r = ajouterContenantTx(tx, b.checklist_id, contenant_id, null);
  if (!r.ok) return r;
  tx.put('checklist_besoins', { ...b, contenant_associe_id: contenant_id });
  if (ancien) {
    const cc = tx.lister('checklist_contenants', (x) => x.checklist_id === b.checklist_id && x.contenant_id === ancien)[0];
    if (cc && contenantChecklistVide(tx, cc)) tx.delete('checklist_contenants', cc.id);
  }
  return termine(tx, { checklist_contenant_id: r.id });
}

// ---------- Placements : déplacer, cocher ----------
// `chargees` (4d-1) : exemplaires déjà chargés dans le véhicule ; ne vaut que pour « Hors contenant » (cibleId null), ignoré sinon.
// `ordreCoche` (4g-0.20) : rang de la dernière coche complète ; il suit la ligne quand on la déplace (le plus récent en cas de fusion).
function fusionnerOuCreer(tx, besoin_id, cibleId, quantite, cochees, ordre, chargees = 0, ordreCoche = 0) {
  const ch = cibleId === null ? chargees : 0;
  const existant = tx.lister('checklist_placements', (p) => p.besoin_id === besoin_id && p.checklist_contenant_id === cibleId)[0];
  if (existant) {
    const rang = Math.max(existant.ordre_coche || 0, ordreCoche);
    tx.put('checklist_placements', { ...existant, quantite: existant.quantite + quantite, quantite_cochee: existant.quantite_cochee + cochees, ...(rang ? { ordre_coche: rang } : {}), ...(ch ? { quantite_chargee: (existant.quantite_chargee || 0) + ch } : {}) });
    return existant.id;
  }
  const o = ordre || (tx.lister('checklist_placements', (p) => p.checklist_contenant_id === cibleId).reduce((m, p) => Math.max(m, p.ordre), 0) + 1);
  return tx.put('checklist_placements', { id: nouvelId(), besoin_id, checklist_contenant_id: cibleId, quantite, quantite_cochee: cochees, ordre: o, ...(ordreCoche ? { ordre_coche: ordreCoche } : {}), ...(ch ? { quantite_chargee: ch } : {}) }).id;
}

// Déplacer tout ou partie d'un placement vers un contenant (null = Hors contenant).
// La coche est conservée. Si seule une partie est déplacée, le placement est scindé.
// `cochees` : combien d'exemplaires cochés sont déplacés (par défaut : les cochés d'abord).
// Déplace tout ou partie d'un placement vers un contenant de la check-list (vers = null : « Hors contenant »). Les exemplaires cochés partent
// en premier (sauf `cochees` explicite). Version « transaction » : la même écriture peut enchaîner plusieurs déplacements.
export function deplacerPlacementTx(tx, { placement_id, vers, quantite, cochees }) {
  const p = tx.lire('checklist_placements', placement_id);
  if (!p) return refus('INTROUVABLE', 'Placement introuvable.');
  const b = tx.lire('checklist_besoins', p.besoin_id);
  const e = C.evenementDeChecklist(tx, b.checklist_id);
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  const q = quantite === undefined ? p.quantite : quantite;
  if (!entier(q) || q < 1 || q > p.quantite) return refus('QUANTITE_INVALIDE', 'Quantité à déplacer invalide.');
  const artD = tx.article(b.ref);
  if (caseUnique(artD ? artD.unite : null, b.quantite_requise) && q !== p.quantite) return refus('CASE_UNIQUE_EN_BLOC', 'Cette ligne se déplace en bloc (une seule case).');
  if (vers !== null) {
    const cible = tx.lire('checklist_contenants', vers);
    if (!cible || cible.checklist_id !== b.checklist_id) return refus('CONTENANT_INVALIDE', 'Contenant introuvable dans cette check-list.');
  }
  if (vers === p.checklist_contenant_id) return { ok: true, aucun_changement: true };
  const c = cochees === undefined ? Math.min(p.quantite_cochee, q) : cochees;
  if (!entier(c) || c < 0 || c > Math.min(p.quantite_cochee, q) || (q - c) > (p.quantite - p.quantite_cochee)) {
    return refus('COCHEES_INVALIDES', 'Répartition des exemplaires cochés impossible.');
  }
  // 4d-1 : le chargement suit la physique. Un article qui quitte « Hors contenant » pour un contenant n'est plus chargé « en direct » (c'est le contenant qui porte
  // l'état) ; les exemplaires non chargés partent en premier. Un article qui quitte un contenant chargé pour « Hors contenant » reste chargé.
  const chargeesP = p.checklist_contenant_id === null ? (p.quantite_chargee || 0) : 0;
  const chargeesRestantes = chargeesP - Math.max(0, q - (p.quantite - chargeesP));
  let chargeesArrivee = 0;
  if (vers === null && p.checklist_contenant_id !== null && chargeEffective(tx, tx.lire('checklist_contenants', p.checklist_contenant_id))) chargeesArrivee = q;
  if (q === p.quantite) {
    tx.delete('checklist_placements', p.id);
    fusionnerOuCreer(tx, p.besoin_id, vers, q, c, p.ordre, chargeesArrivee, p.ordre_coche);
  } else {
    tx.put('checklist_placements', { ...p, quantite: p.quantite - q, quantite_cochee: p.quantite_cochee - c, ...(chargeesP ? { quantite_chargee: chargeesRestantes } : {}) });
    fusionnerOuCreer(tx, p.besoin_id, vers, q, c, undefined, chargeesArrivee, p.ordre_coche);
  }
  return { ok: true };
}
export function deplacerPlacement(etat, args) {
  const tx = new Tx(etat);
  const r = deplacerPlacementTx(tx, args);
  if (!r.ok) return r;
  return termine(tx, r.aucun_changement ? { aucun_changement: true } : {});
}

// ---------- Substitution : « Choisir mon article » (lot des variantes, 10/12) ----------
// Remplace `quantite` exemplaires d'une ligne par une variante du même article (ou par l'article générique lui-même, pour revenir en arrière).
// - Seuls des exemplaires NON cochés sont remplacés (sinon : « décoche d'abord »).
// - Les exemplaires remplacés sont pris d'abord « Hors contenant », puis dans les contenants dans l'ordre de la check-list ; ils restent dans le même contenant.
// - La ligne se scinde si seule une partie est remplacée ; si la variante est déjà dans la check-list, sa quantité augmente (jamais de doublon).
// - Rien n'est modifié dans le modèle d'origine ; la ligne créée porte la provenance « substitution ».
export function substituerBesoin(etat, { besoin_id, ref_cible, quantite }) {
  const tx = new Tx(etat);
  const b = tx.lire('checklist_besoins', besoin_id);
  if (!b) return refus('INTROUVABLE', 'Besoin introuvable.');
  if (C.evenementDeChecklist(tx, b.checklist_id).statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  const G = C.refGenerique(tx, b.ref);
  const lib = G ? tx.base.bib.get(G.id) : null;
  if (!G || !lib || lib.peut_etre_contenant) return refus('PAS_DE_VARIANTE', 'Cette ligne n\'a pas de variantes.');
  if (!ref_cible || typeof ref_cible !== 'object') return refus('CIBLE_INVALIDE', 'Choisis un article.');
  if (cleRef(ref_cible) === cleRef(b.ref)) return refus('MEME_ARTICLE', 'Cette ligne utilise déjà cet article.');
  let cible = null;
  if (cleRef(ref_cible) === cleRef(G)) cible = G;
  else if (ref_cible.source === 'perso') {
    const v = tx.lire('articles_perso', ref_cible.id);
    if (v && v.variante_de === G.id) cible = { source: 'perso', id: v.id };
  }
  if (!cible) return refus('CIBLE_INVALIDE', 'Cet article n\'est pas une variante de « ' + lib.nom + ' ».');
  if (cible.source === 'perso' && !C.trouverInventaire(tx, cible)) return refus('HORS_INVENTAIRE', 'Cet article n\'est plus dans ton inventaire.');
  const k = quantite === undefined ? b.quantite_requise : quantite;
  if (!entier(k) || k < 1 || k > b.quantite_requise) return refus('QUANTITE_INVALIDE', 'Quantité à remplacer invalide.');
  const ps = C.placementsDeBesoin(tx, b.id).map((p) => ({ ...p }));
  const ordreContenant = (p) => { const x = p.checklist_contenant_id ? tx.lire('checklist_contenants', p.checklist_contenant_id) : null; return x ? x.ordre : -1; };
  ps.sort((x, y) => (x.checklist_contenant_id === null ? 0 : 1) - (y.checklist_contenant_id === null ? 0 : 1) || ordreContenant(x) - ordreContenant(y) || x.ordre - y.ordre);
  const libres = ps.reduce((n, p) => n + (p.quantite - p.quantite_cochee), 0);
  if (libres < k) return refus('EXEMPLAIRES_COCHES', 'Des exemplaires sont déjà cochés : décoche-les d\'abord (' + libres + ' exemplaire(s) non coché(s) seulement).', { non_coches: libres });
  let reste = k; const prises = [];
  for (const p of ps) {
    if (reste === 0) break;
    const t = Math.min(reste, p.quantite - p.quantite_cochee);
    if (t > 0) { prises.push({ vers: p.checklist_contenant_id, q: t }); p.quantite -= t; reste -= t; if (p.quantite_chargee > p.quantite) p.quantite_chargee = p.quantite; }
  }
  for (const p of ps) { if (p.quantite === 0) tx.delete('checklist_placements', p.id); else tx.put('checklist_placements', p); }
  const existant = C.besoinsDeChecklist(tx, b.checklist_id).find((x) => x.id !== b.id && cleRef(x.ref) === cleRef(cible));
  let cibleId;
  if (existant) {
    if (existant.quantite_requise + k > MAX_QUANTITE) return refus('QUANTITE_TROP_GRANDE', 'La quantité serait trop grande.');
    cibleId = existant.id;
    tx.put('checklist_besoins', { ...existant, quantite_requise: existant.quantite_requise + k, note: fusionNote(existant.note, b.note) });
  } else {
    const entiere = k === b.quantite_requise;
    const ordre = entiere ? b.ordre : C.besoinsDeChecklist(tx, b.checklist_id).reduce((m, x) => Math.max(m, x.ordre), 0) + 1;
    cibleId = nouvelId();
    tx.put('checklist_besoins', { id: cibleId, checklist_id: b.checklist_id, ref: cible, quantite_requise: k, groupe_id: b.groupe_id ?? null, provenance: { type: 'substitution' }, note: b.note || null, ordre });
  }
  for (const x of prises) fusionnerOuCreer(tx, cibleId, x.vers, x.q, 0);
  if (k === b.quantite_requise) tx.delete('checklist_besoins', b.id);
  else tx.put('checklist_besoins', { ...b, quantite_requise: b.quantite_requise - k });
  return termine(tx, { besoin_id: cibleId, besoin_source_supprime: k === b.quantite_requise });
}

// Cocher / décocher : fixe le nombre d'exemplaires cochés d'un placement.
// Un article réservé par un autre événement reste dans la check-list mais n'est pas cochable.
export function cocher(etat, args) {
  const tx = new Tx(etat);
  const r = cocherTx(tx, args);
  if (!r.ok) return r;
  const { ok: _ok, ...extra } = r;
  return termine(tx, extra);
}
// Version « transaction » : la coche peut être enchaînée à d'autres écritures (chargement d'un article hors contenant, 4d-1).
export function cocherTx(tx, { placement_id, quantite_cochee }) {
  const p = tx.lire('checklist_placements', placement_id);
  if (!p) return refus('INTROUVABLE', 'Placement introuvable.');
  const q = quantite_cochee;
  if (!entier(q) || q < 0 || q > p.quantite) return refus('QUANTITE_INVALIDE', 'Nombre d\'exemplaires coché invalide.');
  const b = tx.lire('checklist_besoins', p.besoin_id);
  const cl = tx.lister('checklists', (c) => c.id === b.checklist_id)[0];
  const e = tx.lire('evenements', cl.evenement_id);
  if (e.statut !== 'actif') return refus('EVENEMENT_NON_ACTIF', 'Cet événement n\'est plus modifiable.');
  const a = tx.article(b.ref);
  let inventaireAjoute = false; let stockNonRenseigne = false; let variantesDisponibles = 0;
  if (q > p.quantite_cochee && p.checklist_contenant_id) {
    // On ne coche pas dans un contenant (ni dans celui qui le porte) déjà utilisé, c'est-à-dire déjà garni de matériel coché, pour un autre événement actif.
    const vus = new Set();
    for (let cc = tx.lire('checklist_contenants', p.checklist_contenant_id); cc && !vus.has(cc.id); cc = cc.parent_id ? tx.lire('checklist_contenants', cc.parent_id) : null) {
      vus.add(cc.id);
      const utilise = C.contenantUtilisePar(tx, cc.contenant_id, e.id);
      if (utilise.length) {
        const ct = tx.lire('contenants', cc.contenant_id);
        return refus('CONTENANT_UTILISE_AILLEURS', 'Le contenant « ' + (ct ? ct.nom : '') + ' » est déjà utilisé pour ' + utilise.map((x) => '« ' + x.nom + ' »').join(', ') + '.',
          { contenant_id: cc.contenant_id, evenements: utilise });
      }
    }
  }
  if (q > p.quantite_cochee && a && !a.peut_etre_contenant) {
    let inv = C.trouverInventaire(tx, b.ref);
    if (!inv) {
      // Variantes (décision du 10/12) : si le profil possède déjà au moins une variante de cet article, on n'ajoute pas le générique à l'inventaire
      // (il ferait doublon avec ses vraies variantes) : la coche passe, sans contrôle de stock, et l'écran propose « Choisir mon article ».
      if (b.ref.source === 'bibliotheque') variantesDisponibles = C.variantesEnInventaire(tx, b.ref.id).length;
      if (!variantesDisponibles) { // règle A : l'article est ajouté à l'inventaire, stock « non renseigné », sans blocage
        inv = tx.put('inventaire_articles', { id: nouvelId(), profil_id: tx.profilId, ref: b.ref, stock_reel: null, stock_souhaite: null });
        inventaireAjoute = true;
      }
    }
    if (!inv || inv.stock_reel === null) {
      stockNonRenseigne = true;
      // Générique sans stock connu (absent de l'inventaire, ou présent en « non renseigné ») : on signale les variantes (décision du 10/12).
      if (!variantesDisponibles && b.ref.source === 'bibliotheque') variantesDisponibles = C.variantesEnInventaire(tx, b.ref.id).length;
    }
    else {
      const ailleurs = C.cocheesAilleurs(tx, b.ref, e.id);
      const dejaIci = C.cocheesParEvenement(tx, b.ref).get(e.id) || 0;
      const total = dejaIci - p.quantite_cochee + q;
      if (total > inv.stock_reel) return refus('STOCK_INSUFFISANT', 'Le stock réel (' + inv.stock_reel + ') ne permet pas de cocher davantage.', { disponible: Math.max(0, inv.stock_reel - ailleurs.total) });
      if (total > inv.stock_reel - ailleurs.total) {
        const noms = ailleurs.evenements.map((x) => '« ' + x.nom + ' »').join(', ');
        return refus('RESERVE_AUTRE_EVENEMENT', 'Déjà réservé pour ' + noms + '.', { evenements: ailleurs.evenements, disponible: Math.max(0, inv.stock_reel - ailleurs.total) });
      }
    }
  }
  // 4g-0.20 : quand la ligne devient entièrement cochée, elle prend le rang le plus récent (les cochées s'affichent de la dernière à la première).
  const devientComplete = q >= p.quantite && p.quantite_cochee < p.quantite;
  const rang = devientComplete ? tx.lister('checklist_placements').reduce((m, x) => Math.max(m, x.ordre_coche || 0), 0) + 1 : null;
  tx.put('checklist_placements', { ...p, quantite_cochee: q, ...(rang ? { ordre_coche: rang } : {}) });
  return { ok: true, inventaire_ajoute: inventaireAjoute, stock_non_renseigne: stockNonRenseigne, variantes_disponibles: variantesDisponibles };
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
  if (quantite > MAX_QUANTITE) return refus('QUANTITE_TROP_GRANDE', 'La quantité est trop grande.');
  const delta = quantite - b.quantite_requise;
  if (delta === 0) return termine(tx, { aucun_changement: true });
  const artQ = tx.article(b.ref); const enBloc = caseUnique(artQ ? artQ.unite : null, quantite);
  if (delta > 0) {
    // Case unique : la ligne reste en un seul morceau, la quantité de plus s'ajoute au premier placement (et la ligne n'est plus entièrement cochée).
    const premier = enBloc ? C.placementsDeBesoin(tx, b.id).slice().sort((x, y) => x.ordre - y.ordre)[0] : null;
    if (premier) tx.put('checklist_placements', { ...premier, quantite: premier.quantite + delta });
    else fusionnerOuCreer(tx, b.id, null, delta, 0);
  } else if (enBloc) {
    // Case unique : réduire une ligne cochée ne demande pas de confirmation (rien n'est « exemplaire par exemplaire »), la coche est plafonnée.
    let reste = -delta;
    const ps = C.placementsDeBesoin(tx, b.id).map((p) => ({ ...p })).sort((x, y) => (x.checklist_contenant_id === null ? 0 : 1) - (y.checklist_contenant_id === null ? 0 : 1));
    for (const p of ps) {
      if (reste === 0) break;
      const r = Math.min(reste, p.quantite); p.quantite -= r; reste -= r;
      if (p.quantite_cochee > p.quantite) p.quantite_cochee = p.quantite;
    }
    for (const p of ps) {
      if (p.quantite === 0) tx.delete('checklist_placements', p.id);
      else { if (p.quantite_chargee > p.quantite) p.quantite_chargee = p.quantite; tx.put('checklist_placements', p); }
    }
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
      if (p.quantite === 0) tx.delete('checklist_placements', p.id);
      else { if (p.quantite_chargee > p.quantite) p.quantite_chargee = p.quantite; tx.put('checklist_placements', p); }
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
  if (b.contenant_associe_id) { // le contenant associé quitte la check-list s'il est vide (sinon il y reste, avec son contenu)
    const cc = tx.lister('checklist_contenants', (x) => x.checklist_id === b.checklist_id && x.contenant_id === b.contenant_associe_id)[0];
    if (cc && contenantChecklistVide(tx, cc)) tx.delete('checklist_contenants', cc.id);
  }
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
  const etaitCharge = chargeEffective(tx, x); // 4d-1 : le contenu d'un contenant chargé reste chargé quand le contenant quitte la check-list
  for (const p of contenus) {
    tx.delete('checklist_placements', p.id);
    fusionnerOuCreer(tx, p.besoin_id, null, p.quantite, p.quantite_cochee, undefined, etaitCharge ? p.quantite : 0);
  }
  for (const f of tx.lister('checklist_contenants', (y) => y.parent_id === x.id)) tx.put('checklist_contenants', { ...f, parent_id: x.parent_id, ...(f.present ? { present: false } : {}), ...((x.parent_id === null && etaitCharge) ? { charge: true } : {}) }); // les sous-contenants changent de parent : présence remise à zéro ; à la racine, ils gardent l'état chargé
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
    const art = tx.article(x.ref);
    if (art && uniteEntiere(art.unite) && !Number.isInteger(x.quantite)) return refus('QUANTITE_ENTIERE', '« ' + art.nom + ' » se compte en nombre entier.', { article: art.nom });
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

// ---------- Suppression des archives (4g-0.6, validée le 22/12) ----------
// Seulement des événements terminés ou annulés, un ou plusieurs, en UNE écriture : l'événement, sa check-list (groupes, contenants, besoins,
// placements) et ses documents (fiche et fichier). Un seul événement refusé = rien n'est supprimé. Le stock n'est pas modifié.
export function supprimerEvenements(etat, { evenement_ids }) {
  exigerProfil(etat);
  const tx = new Tx(etat);
  const ids = new Set(evenement_ids || []);
  if (!ids.size) return refus('AUCUNE_SELECTION', 'Choisis au moins un événement.');
  for (const id of ids) {
    const e = tx.lire('evenements', id);
    if (!e) return refus('INTROUVABLE', 'Événement introuvable.');
    if (e.statut === 'actif') return refus('EVENEMENT_ACTIF', '« ' + e.nom + ' » n\'est ni terminé ni annulé : il ne peut pas être supprimé.');
  }
  const cls = new Set(tx.lister('checklists', (c) => ids.has(c.evenement_id)).map((c) => c.id));
  const besoins = new Set(tx.lister('checklist_besoins', (b) => cls.has(b.checklist_id)).map((b) => b.id));
  const documents = tx.lister('documents', (d) => ids.has(d.evenement_id)).map((d) => d.id);
  const photos = [...ids].map((id) => tx.lire('evenements', id).photo_id).filter(Boolean);
  for (const p of tx.lister('checklist_placements', (x) => besoins.has(x.besoin_id))) tx.delete('checklist_placements', p.id);
  for (const id of besoins) tx.delete('checklist_besoins', id);
  for (const s of ['checklist_contenants', 'checklist_groupes']) for (const r of tx.lister(s, (x) => cls.has(x.checklist_id))) tx.delete(s, r.id);
  for (const id of cls) tx.delete('checklists', id);
  for (const id of documents) tx.delete('documents', id);
  for (const id of ids) tx.delete('evenements', id);
  return termine(tx, { supprimes: ids.size, documents_supprimes: documents.length, fichiers: [...documents.map((id) => ({ store: 'fichiers', op: 'delete', id })), ...photos.map((id) => ({ store: 'photos', op: 'delete', id }))] });
}

// ---------- Étape 2a : articles personnels, lignes d'inventaire, fiches de contenants ----------
const TYPES_ARTICLE = ['Réutilisable', 'Consommable'];
const LIMITES = { nom: 200, categorie: 200, unite: 50, description: 2000 };
const cle = nomCle;
const texte = (v, max) => typeof v === 'string' && v.trim() !== '' && v.trim().length <= max;

// Catégories connues : les catégories communes de la bibliothèque, puis celles que le profil a créées.
export function categoriesConnues(vue) {
  const communes = [...new Set([...vue.bib.values()].map((a) => a.categorie))].sort((a, b) => a.localeCompare(b, 'fr'));
  const vues = new Set(communes.map(cle));
  const perso = [];
  for (const a of vue.lister('articles_perso')) {
    if (!vues.has(cle(a.categorie))) { vues.add(cle(a.categorie)); perso.push(a.categorie); }
  }
  perso.sort((a, b) => a.localeCompare(b, 'fr'));
  return { communes, perso };
}
// Une catégorie saisie à la main reprend l'orthographe d'une catégorie existante (sans accent ni casse).
function categorieCanonique(vue, saisie) {
  const { communes, perso } = categoriesConnues(vue);
  return [...communes, ...perso].find((c) => cle(c) === cle(saisie)) || saisie.trim();
}
// Un article déjà en bibliothèque (même nom, type, unité) ne se recrée pas : on l'utilise.
function doublon(tx, { nom, type, unite }, sauf = null) {
  const k = (a) => cle(a.nom) === cle(nom) && a.type === type && cle(a.unite) === cle(unite);
  if (tx.lister('articles_perso', (a) => a.id !== sauf && k(a)).length) return refus('DOUBLON_PERSO', 'Tu as déjà un article personnel identique (même nom, type et unité).');
  const b = [...tx.base.bib.values()].find((a) => !a.retire && k(a));
  if (b) return refus('DOUBLON_BIBLIOTHEQUE', 'Cet article existe déjà dans la bibliothèque : « ' + b.nom + ' ».', { id_bibliotheque: b.id });
  return null;
}
function verifierTypeContenant(tx, ref_type) {
  if (ref_type === null || ref_type === undefined) return { ok: true, ref: null };
  const ref = typeof ref_type === 'string' ? { source: 'bibliotheque', id: ref_type } : ref_type;
  const a = ref && ref.source === 'bibliotheque' ? tx.base.bib.get(ref.id) : null;
  if (!a || !a.peut_etre_contenant) return refus('TYPE_CONTENANT_INVALIDE', 'Ce type n\'est pas un type de contenant de la bibliothèque.');
  return { ok: true, ref: { source: 'bibliotheque', id: ref.id } };
}
// Modifie la fiche d'un article perso ET ses stocks en une seule opération (tout ou rien). Le contrôle « entier » des stocks
// s'applique à l'unité APRÈS modification (sinon changer d'unité et de stock en même temps serait jugé sur l'ancienne unité).
export function modifierArticlePersoEtStock(etat, { id, nom, categorie, type, unite, description, stock_reel, stock_souhaite }) {
  const o1 = modifierArticlePerso(etat, { id, nom, categorie, type, unite, description });
  if (!o1.ok) return o1;
  const a = etat.lire('articles_perso', id);
  const inv = C.trouverInventaire(etat, refPerso(id));
  if (!inv) return refus('ABSENT_INVENTAIRE', 'Cet article n\'est pas dans l\'inventaire.');
  const u = unite !== undefined ? unite : a.unite;
  for (const v of [stock_reel, stock_souhaite]) {
    if (!nombreOuNull(v)) return refus('STOCK_INVALIDE', 'Le stock doit être un nombre positif ou nul, ou « non renseigné ».');
    if (typeof v === 'number' && uniteEntiere(u) && !Number.isInteger(v)) return refus('STOCK_ENTIER', 'Cet article se compte en nombre entier.');
  }
  const tx = new Tx(etat);
  tx.put('inventaire_articles', { ...inv, stock_reel, stock_souhaite });
  const o2 = termine(tx);
  return { ok: true, changements: [...o1.changements, ...o2.changements] };
}
export function articleUtiliseDansEtat(etat, ref) { return articleUtilise(new Tx(etat), ref); }
function articleUtilise(tx, ref) {
  const k = cleRef(ref);
  if (tx.lister('checklist_besoins', (b) => cleRef(b.ref) === k).length) return true;
  return tx.lister('modeles_perso').some((m) => (m.groupes || []).some((g) => (g.lignes || []).some((l) => l.ref && cleRef(l.ref) === k)));
}
function reserve(tx, ref) {
  let total = 0;
  for (const q of C.cocheesParEvenement(tx, ref).values()) total += q;
  return total;
}

// Crée un article personnel ET sa ligne d'inventaire (stock « non renseigné » par défaut).
export function creerArticlePerso(etat, params) {
  const pid = exigerProfil(etat);
  const tx = new Tx(etat);
  const r = creerArticlePersoDansTx(tx, pid, params);
  if (!r.ok) return r;
  return termine(tx, { id: r.id, ref: r.ref });
}
// Corps de la création, dans une transaction fournie : permet de créer plusieurs articles en un seul tout-ou-rien (3a, 11/12/2026).
function creerArticlePersoDansTx(tx, pid, { nom, categorie, type, unite, description = null, stock_reel = null, stock_souhaite = null, variante_de = null }) {
  const etat = tx.base;
  if (variante_de !== null) { // variante d'un article de la bibliothèque : catégorie, type et unité sont hérités et figés
    const lib = etat.bib.get(variante_de);
    if (!lib || lib.retire) return refus('VARIANTE_INVALIDE', 'Cet article de la bibliothèque est introuvable.');
    if (lib.peut_etre_contenant) return refus('VARIANTE_CONTENANT', 'Les contenants se gèrent à part : une variante n\'est pas possible pour un contenant.');
    if (typeof nom === 'string' && nomNorm(nom) === nomNorm(lib.nom)) return refus('VARIANTE_NOM', 'Donne un nom plus précis que « ' + lib.nom + ' » (par exemple la marque ou le modèle).');
    categorie = lib.categorie; type = lib.type; unite = lib.unite;
  }
  if (!texte(nom, LIMITES.nom)) return refus('NOM_VIDE', 'Le nom de l\'article est obligatoire.');
  if (!texte(categorie, LIMITES.categorie)) return refus('CATEGORIE_VIDE', 'Choisis une catégorie.');
  if (!TYPES_ARTICLE.includes(type)) return refus('TYPE_INVALIDE', 'Le type est Réutilisable ou Consommable.');
  if (!texte(unite, LIMITES.unite)) return refus('UNITE_VIDE', 'L\'unité est obligatoire.');
  if (description !== null && (typeof description !== 'string' || description.length > LIMITES.description)) return refus('DESCRIPTION_INVALIDE', 'Description trop longue.');
  if (!nombreOuNull(stock_reel) || !nombreOuNull(stock_souhaite)) return refus('STOCK_INVALIDE', 'Le stock doit être un nombre positif ou nul, ou « non renseigné ».');
  for (const v of [stock_reel, stock_souhaite]) if (typeof v === 'number' && uniteEntiere(unite) && !Number.isInteger(v)) return refus('STOCK_ENTIER', 'Cet article se compte en nombre entier.');
  const d = doublon(tx, { nom, type, unite });
  if (d) return d;
  const id = nouvelId();
  tx.put('articles_perso', { id, profil_id: pid, nom: nom.trim(), categorie: categorieCanonique(tx.base, categorie), type, unite: unite.trim(), description: description && description.trim() ? description.trim() : null,
    ...(variante_de !== null ? { variante_de } : {}) });
  tx.put('inventaire_articles', { id: nouvelId(), profil_id: pid, ref: refPerso(id), stock_reel, stock_souhaite });
  return { ok: true, id, ref: refPerso(id) };
}

// Crée une variante (article personnel rattaché à un article de la bibliothèque) et sa ligne d'inventaire.
export function creerVariante(etat, { variante_de, nom, description = null, stock_reel = null, stock_souhaite = null }) {
  if (typeof variante_de !== 'string' || !variante_de) return refus('VARIANTE_INVALIDE', 'Cet article de la bibliothèque est introuvable.');
  return creerArticlePerso(etat, { nom, description, stock_reel, stock_souhaite, variante_de });
}

// Ajoute plusieurs articles à l'inventaire en UNE opération, tout ou rien (étape 3 des variantes, 11/12/2026).
// lignes : [{ id (article de la bibliothèque), stock_reel?, stock_souhaite?, variante?: { nom, description? } }]
//  - sans variante : l'article de la bibliothèque entre dans l'inventaire (refusé s'il y est déjà) ;
//  - avec variante : une variante est créée (mêmes règles que creerVariante) et le générique n'est PAS ajouté à l'inventaire.
// Une erreur nomme l'article fautif et n'écrit rien. Un même article de la bibliothèque ne peut figurer qu'une fois dans le lot.
export const LIMITE_LOT_AJOUT = 200;
export function ajouterArticlesInventaire(etat, { lignes }) {
  const pid = exigerProfil(etat);
  if (!Array.isArray(lignes) || !lignes.length) return refus('LOT_VIDE', 'Aucun article à ajouter.');
  if (lignes.length > LIMITE_LOT_AJOUT) return refus('LOT_TROP_GRAND', 'Trop d\'articles d\'un coup (' + LIMITE_LOT_AJOUT + ' au plus).');
  const tx = new Tx(etat);
  const vus = new Set(); const crees = [];
  for (const l of lignes) {
    const lib = l && typeof l.id === 'string' ? etat.bib.get(l.id) : null;
    if (!lib || lib.retire) return refus('ARTICLE_INCONNU', 'Un article de la liste est introuvable dans la bibliothèque.');
    const nom = '« ' + lib.nom + ' » : ';
    if (lib.peut_etre_contenant) return refus('CONTENANT', nom + 'un contenant se gère à part (onglet Contenants).', { article: lib.nom });
    if (vus.has(lib.id)) return refus('DOUBLON_LOT', nom + 'cet article figure deux fois dans la sélection.', { article: lib.nom });
    vus.add(lib.id);
    const stock_reel = l.stock_reel === undefined ? null : l.stock_reel;
    const stock_souhaite = l.stock_souhaite === undefined ? null : l.stock_souhaite;
    if (l.variante) {
      const r = creerArticlePersoDansTx(tx, pid, { nom: l.variante.nom, description: l.variante.description ?? null, stock_reel, stock_souhaite, variante_de: lib.id });
      if (!r.ok) return refus(r.code, nom + r.message, { article: lib.nom });
      crees.push({ nom: l.variante.nom.trim(), ref: r.ref, variante: true });
      continue;
    }
    for (const v of [stock_reel, stock_souhaite]) {
      if (!nombreOuNull(v)) return refus('STOCK_INVALIDE', nom + 'le stock doit être un nombre positif ou nul, ou « non renseigné ».', { article: lib.nom });
      if (typeof v === 'number' && uniteEntiere(lib.unite) && !Number.isInteger(v)) return refus('STOCK_ENTIER', nom + 'cet article se compte en nombre entier.', { article: lib.nom });
    }
    const ref = { source: 'bibliotheque', id: lib.id };
    if (C.trouverInventaire(tx, ref)) return refus('DEJA_INVENTAIRE', nom + 'cet article est déjà dans ton inventaire.', { article: lib.nom });
    tx.put('inventaire_articles', { id: nouvelId(), profil_id: pid, ref, stock_reel, stock_souhaite });
    crees.push({ nom: lib.nom, ref, variante: false });
  }
  return termine(tx, { crees });
}

// Modifie un article personnel (undefined = inchangé). Le type et l'unité ne changent plus dès que l'article sert quelque part.
export function modifierArticlePerso(etat, { id, nom, categorie, type, unite, description }) {
  exigerProfil(etat);
  const tx = new Tx(etat);
  const a = tx.lire('articles_perso', id);
  if (!a) return refus('ARTICLE_INCONNU', 'Article personnel introuvable.');
  const n = { ...a };
  if (nom !== undefined) { if (!texte(nom, LIMITES.nom)) return refus('NOM_VIDE', 'Le nom de l\'article est obligatoire.'); n.nom = nom.trim(); }
  if (categorie !== undefined) { if (!texte(categorie, LIMITES.categorie)) return refus('CATEGORIE_VIDE', 'Choisis une catégorie.'); n.categorie = categorieCanonique(tx.base, categorie); }
  if (type !== undefined) { if (!TYPES_ARTICLE.includes(type)) return refus('TYPE_INVALIDE', 'Le type est Réutilisable ou Consommable.'); n.type = type; }
  if (unite !== undefined) { if (!texte(unite, LIMITES.unite)) return refus('UNITE_VIDE', 'L\'unité est obligatoire.'); n.unite = unite.trim(); }
  if (description !== undefined) {
    if (description !== null && (typeof description !== 'string' || description.length > LIMITES.description)) return refus('DESCRIPTION_INVALIDE', 'Description trop longue.');
    n.description = description && description.trim() ? description.trim() : null;
  }
  if (a.variante_de && (n.type !== a.type || cle(n.unite) !== cle(a.unite))) return refus('VARIANTE_FIGEE', 'Le type et l\'unité d\'une variante sont ceux de l\'article de la bibliothèque : ils ne changent pas.');
  if ((n.type !== a.type || cle(n.unite) !== cle(a.unite)) && articleUtilise(tx, refPerso(id))) return refus('ARTICLE_UTILISE', 'Cet article sert déjà dans une check-list ou un modèle : son type et son unité ne peuvent plus changer.');
  if (uniteEntiere(n.unite) && cle(n.unite) !== cle(a.unite)) {
    const inv = C.trouverInventaire(tx, refPerso(id));
    if (inv && [inv.stock_reel, inv.stock_souhaite].some((v) => typeof v === 'number' && !Number.isInteger(v))) return refus('STOCK_DECIMAL', 'Cet article a un stock décimal : corrige-le avant de passer en unité ou en paire.');
  }
  const d = doublon(tx, n, id);
  if (d) return d;
  tx.put('articles_perso', n);
  return termine(tx, { id });
}

// Supprime un article personnel (et sa ligne d'inventaire) s'il ne sert nulle part.
export function supprimerArticlePerso(etat, { id }) {
  exigerProfil(etat);
  const tx = new Tx(etat);
  const a = tx.lire('articles_perso', id);
  if (!a) return refus('ARTICLE_INCONNU', 'Article personnel introuvable.');
  if (articleUtilise(tx, refPerso(id))) return refus('ARTICLE_UTILISE', 'Cet article sert dans une check-list ou un modèle : retire-le d\'abord de ces endroits.');
  const inv = C.trouverInventaire(tx, refPerso(id));
  if (inv) tx.delete('inventaire_articles', inv.id);
  tx.delete('articles_perso', id);
  return termine(tx, a.photo_id ? { fichiers: [{ store: 'photos', op: 'delete', id: a.photo_id }] } : {});
}

// Retire un article de l'inventaire (je ne le possède plus). Refusé tant qu'il est coché pour un événement actif.
export function retirerDeInventaire(etat, { ref }) {
  exigerProfil(etat);
  const tx = new Tx(etat);
  const inv = C.trouverInventaire(tx, ref);
  if (!inv) return refus('ABSENT_INVENTAIRE', 'Cet article n\'est pas dans l\'inventaire.');
  if (reserve(tx, ref) > 0) return refus('RESERVE', 'Cet article est coché pour un événement actif : décoche-le d\'abord.');
  tx.delete('inventaire_articles', inv.id);
  return termine(tx);
}

// Renomme un contenant ou change son type : identité, contenu et associations ne bougent pas (maître §7.1).
export function modifierContenant(etat, { id, nom, ref_type }) {
  exigerProfil(etat);
  const tx = new Tx(etat);
  const c = tx.lire('contenants', id);
  if (!c) return refus('CONTENANT_INCONNU', 'Contenant introuvable.');
  const n = { ...c };
  if (nom !== undefined) {
    const v = String(nom || '').trim();
    if (!v) return refus('NOM_VIDE', 'Le nom du contenant est obligatoire.');
    if (tx.lister('contenants', (x) => x.id !== id && nomNorm(x.nom) === nomNorm(v)).length) return refus('NOM_EXISTANT', 'Un contenant porte déjà ce nom.');
    n.nom = v;
  }
  if (ref_type !== undefined) {
    const t = verifierTypeContenant(tx, ref_type);
    if (!t.ok) return t;
    n.ref_type = t.ref;
  }
  tx.put('contenants', n);
  return termine(tx, { id });
}

// Supprime un contenant de l'inventaire : seulement s'il n'apparaît dans aucune check-list.
// (Un événement terminé garde des liens vers lui : les supprimer casserait l'historique et la sauvegarde.)
export function supprimerContenant(etat, { id }) {
  exigerProfil(etat);
  const tx = new Tx(etat);
  const c = tx.lire('contenants', id);
  if (!c) return refus('CONTENANT_INCONNU', 'Contenant introuvable.');
  const lignes = tx.lister('checklist_contenants', (x) => x.contenant_id === id);
  const assoc = tx.lister('checklist_besoins', (b) => b.contenant_associe_id === id);
  if (lignes.length || assoc.length) {
    const checklists = new Set([...lignes.map((x) => x.checklist_id), ...assoc.map((b) => b.checklist_id)]);
    const actif = [...checklists].some((cid) => { const ev = C.evenementDeChecklist(tx, cid); return ev && ev.statut === 'actif'; });
    return actif
      ? refus('CONTENANT_ACTIF', 'Ce contenant est utilisé dans un événement actif.')
      : refus('CONTENANT_HISTORIQUE', 'Ce contenant figure dans un événement terminé ou annulé : supprime d\'abord cet événement des Archives.');
  }
  tx.delete('contenants', id);
  return termine(tx, c.photo_id ? { fichiers: [{ store: 'photos', op: 'delete', id: c.photo_id }] } : {});
}
