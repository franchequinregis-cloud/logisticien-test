// Étape 3a — logique des modèles (maître §8, schéma §2-3). Aucun écran, aucune base : testable sous Node.
// Deux familles de fonctions :
//  1. ÉDITION D'UN BROUILLON (fonctions pures sur un objet modèle copié) : rien n'est enregistré avant « Valider ».
//     Chacune modifie le brouillon seulement si elle réussit, et renvoie { ok:true, ... } ou un refus.
//  2. OPÉRATIONS SUR L'ÉTAT (comme operations.js) : renvoient { ok, changements } sans modifier l'état.
// Décisions de Régis du 01/12 : Modifier / Valider avec confirmation avant d'abandonner (brouillonModifie sert à ça).
// Choix de Claude à confirmer : voir RAPPORT_etape3a.md.
import { Tx } from './etat.js';
import { nouvelId, maintenant, nomCle } from './ids.js';
import { lirePrefs } from './prefs.js';
import { correspond } from './inventaire-vue.js';
import { uniteEntiere } from './unites.js';
import { photoModeleTx } from './photos.js';

const refus = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const termine = (tx, extra = {}) => ({ ok: true, changements: tx.changements(), ...extra });
const norm = nomCle;
const entier = (n) => Number.isInteger(n);

export const NOM_HORS_GROUPE = 'Hors groupe de matériel';
export const STATUTS = ['Indispensable', 'Facultatif'];
export const NB_RECENTS = 5;
// Mêmes limites que l'import de partage : un modèle qu'on peut créer doit pouvoir être partagé.
export const LIMITES = { groupes: 100, lignes: 2000, nom: 200, note: 500, description: 2000, quantite: 100000 };

const refDeLigne = (l) => l.ref || { source: 'bibliotheque', id: l.article_id };
// Nombre RÉEL d'articles : une ligne « unité » ou « paire » de quantité 3 compte pour 3 ; une ligne en g, ml ou L (250 g) compte pour 1.
export const poidsArticles = (unite, quantite) => (uniteEntiere(unite) ? quantite : 1);
export function compterArticles(etat, lignes) {
  let n = 0;
  for (const l of lignes) { const a = etat.article(refDeLigne(l)); n += a ? poidsArticles(a.unite, l.quantite) : 1; }
  return n;
}
const nbArticlesModele = (etat, m) => m.groupes.reduce((n, g) => n + compterArticles(etat, g.lignes), 0);
const nbLignes = (m) => m.groupes.reduce((n, g) => n + g.lignes.length, 0);
function exigerProfil(etat) { if (!etat.profilId) throw new Error('Aucun profil actif'); return etat.profilId; }
function exigerSports(sports) { if (!Array.isArray(sports)) throw new Error('Liste des sports obligatoire'); }

// ---------- Contrôles élémentaires (partagés par l'édition et l'enregistrement) ----------
function verifNom(nom, quoi = 'modèle') {
  if (typeof nom !== 'string' || !nom.trim()) return refus('NOM_VIDE', `Le nom du ${quoi} est obligatoire.`);
  if (nom.trim().length > LIMITES.nom) return refus('NOM_TROP_LONG', `Le nom du ${quoi} est trop long (${LIMITES.nom} caractères au plus).`);
  return null;
}
function verifSport(sport_id, sports) {
  exigerSports(sports);
  return sports.some((s) => s.id === sport_id) ? null : refus('SPORT_INCONNU', 'Choisis un sport (ou la famille Vacances, séjours et week-ends) dans la liste.');
}
function verifDescription(d) {
  if (d === undefined || d === null) return null;
  return typeof d === 'string' && d.length <= LIMITES.description ? null : refus('DESCRIPTION_INVALIDE', 'La description est trop longue.');
}
function verifQuantite(q) {
  return entier(q) && q >= 1 && q <= LIMITES.quantite ? null : refus('QUANTITE_INVALIDE', 'La quantité doit être un nombre entier d\'au moins 1.');
}
function verifStatut(s) { return STATUTS.includes(s) ? null : refus('STATUT_INVALIDE', 'Le statut doit être Indispensable ou Facultatif.'); }
function verifNote(n) {
  if (n === undefined || n === null || n === '') return null;
  return typeof n === 'string' && n.length <= LIMITES.note ? null : refus('NOTE_INVALIDE', 'La note est trop longue.');
}
function nomDisponible(existants, base) {
  const pris = new Set(existants.map(norm));
  let nom = base.trim(); let k = 2;
  while (pris.has(norm(nom))) { nom = `${base.trim()} (${k})`; k++; }
  return nom;
}

// ---------- 1. Édition d'un brouillon ----------
// Le brouillon ne contient que ce que l'écran modifie : en-tête, groupes, lignes. Jamais favori, origine ni dates.
export function brouillonDe(modele) {
  return structuredClone({
    id: modele.id, nom: modele.nom, sport_id: modele.sport_id, description: modele.description || '',
    groupes: [...modele.groupes].sort((a, b) => (a.ordre || 0) - (b.ordre || 0)).map((g, i) => ({
      id: g.id, nom: g.nom, ordre: i + 1, ...(g.hors_groupe ? { hors_groupe: true } : {}),
      lignes: g.lignes.map((l) => ({ id: l.id, ref: refDeLigne(l), quantite: l.quantite, statut: l.statut, note: l.note || null })),
    })),
  });
}
// Vrai si le brouillon diffère du modèle enregistré : déclenche la confirmation « Abandonner les changements ? ».
export function brouillonModifie(modele, brouillon) {
  const a = JSON.stringify(brouillonDe(modele));
  const b = JSON.stringify(normaliser(structuredClone(brouillon)));
  return a !== b;
}
function normaliser(m) { // retire le groupe « hors groupe » vide, remet les numéros d'ordre à la suite
  m.groupes = m.groupes.filter((g) => !(g.hors_groupe && g.lignes.length === 0));
  m.groupes.forEach((g, i) => { g.ordre = i + 1; });
  return m;
}
const trouverGroupe = (m, id) => m.groupes.find((g) => g.id === id) || null;
function trouverLigne(m, id) {
  for (const g of m.groupes) { const i = g.lignes.findIndex((l) => l.id === id); if (i >= 0) return { g, i, l: g.lignes[i] }; }
  return null;
}
const groupesOrdinaires = (m) => m.groupes.filter((g) => !g.hors_groupe);
const horsGroupe = (m) => m.groupes.find((g) => g.hors_groupe) || null;
function reordonner(m, ordinaires) { // les groupes ordinaires d'abord, le « hors groupe » toujours en dernier
  const h = horsGroupe(m);
  m.groupes = h ? [...ordinaires, h] : [...ordinaires];
  normaliser(m);
}
function verifNomGroupe(m, nom, ignorerId = null) {
  const e = verifNom(nom, 'groupe'); if (e) return e;
  if (norm(nom) === norm(NOM_HORS_GROUPE)) return refus('NOM_RESERVE', `« ${NOM_HORS_GROUPE} » est un nom réservé.`);
  if (m.groupes.some((g) => g.id !== ignorerId && norm(g.nom) === norm(nom))) return refus('NOM_EXISTANT', 'Un groupe porte déjà ce nom dans ce modèle.');
  return null;
}

export function definirEntete(m, { nom, sport_id, description, sports }) {
  if (nom !== undefined) { const e = verifNom(nom); if (e) return e; }
  if (sport_id !== undefined) { const e = verifSport(sport_id, sports); if (e) return e; }
  if (description !== undefined) { const e = verifDescription(description); if (e) return e; }
  if (nom !== undefined) m.nom = nom.trim();
  if (sport_id !== undefined) m.sport_id = sport_id;
  if (description !== undefined) m.description = description === null ? '' : description;
  return { ok: true };
}

export function ajouterGroupe(m, { nom }) {
  const e = verifNomGroupe(m, nom); if (e) return e;
  if (m.groupes.length >= LIMITES.groupes) return refus('TROP_DE_GROUPES', 'Ce modèle a déjà le maximum de groupes.');
  const g = { id: nouvelId(), nom: nom.trim(), ordre: 0, lignes: [] };
  reordonner(m, [...groupesOrdinaires(m), g]);
  return { ok: true, groupe_id: g.id };
}
export function renommerGroupe(m, { groupe_id, nom }) {
  const g = trouverGroupe(m, groupe_id);
  if (!g) return refus('GROUPE_INCONNU', 'Groupe introuvable.');
  if (g.hors_groupe) return refus('GROUPE_RESERVE', `Le groupe « ${NOM_HORS_GROUPE} » ne se renomme pas.`);
  const e = verifNomGroupe(m, nom, groupe_id); if (e) return e;
  g.nom = nom.trim();
  return { ok: true };
}
export function dupliquerGroupe(m, { groupe_id }) {
  const g = trouverGroupe(m, groupe_id);
  if (!g) return refus('GROUPE_INCONNU', 'Groupe introuvable.');
  if (g.hors_groupe) return refus('GROUPE_RESERVE', `Le groupe « ${NOM_HORS_GROUPE} » ne se duplique pas.`);
  if (m.groupes.length >= LIMITES.groupes) return refus('TROP_DE_GROUPES', 'Ce modèle a déjà le maximum de groupes.');
  if (nbLignes(m) + g.lignes.length > LIMITES.lignes) return refus('TROP_DE_LIGNES', 'Ce modèle aurait trop de lignes.');
  const copie = { id: nouvelId(), nom: nomDisponible(m.groupes.map((x) => x.nom).concat(NOM_HORS_GROUPE), g.nom), ordre: 0,
    lignes: g.lignes.map((l) => ({ ...structuredClone(l), id: nouvelId() })) };
  const ord = groupesOrdinaires(m); ord.splice(ord.indexOf(g) + 1, 0, copie);
  reordonner(m, ord);
  return { ok: true, groupe_id: copie.id };
}
// Un groupe non vide ne se supprime qu'après réaffectation de ses lignes : vers_groupe_id = un autre groupe, ou null = « Hors groupe de matériel ».
export function supprimerGroupe(m, { groupe_id, vers_groupe_id }) {
  const g = trouverGroupe(m, groupe_id);
  if (!g) return refus('GROUPE_INCONNU', 'Groupe introuvable.');
  if (g.lignes.length) {
    if (vers_groupe_id === undefined) return refus('GROUPE_NON_VIDE', 'Ce groupe contient des lignes : choisis où les déplacer avant de le supprimer.');
    if (vers_groupe_id === groupe_id) return refus('DESTINATION_INVALIDE', 'La destination doit être un autre groupe.');
    if (vers_groupe_id === null && g.hors_groupe) return refus('DESTINATION_INVALIDE', 'La destination doit être un autre groupe.');
    if (vers_groupe_id !== null && !trouverGroupe(m, vers_groupe_id)) return refus('GROUPE_INCONNU', 'Groupe de destination introuvable.');
    let cible = vers_groupe_id === null ? horsGroupe(m) : trouverGroupe(m, vers_groupe_id);
    if (!cible) { cible = { id: nouvelId(), nom: NOM_HORS_GROUPE, ordre: 0, hors_groupe: true, lignes: [] }; m.groupes.push(cible); }
    cible.lignes.push(...g.lignes);
  }
  m.groupes = m.groupes.filter((x) => x !== g);
  normaliser(m);
  return { ok: true };
}
// vers = position (à partir de 0) parmi les groupes ordinaires ; le « hors groupe » reste en dernier.
export function deplacerGroupe(m, { groupe_id, vers }) {
  const g = trouverGroupe(m, groupe_id);
  if (!g) return refus('GROUPE_INCONNU', 'Groupe introuvable.');
  if (g.hors_groupe) return refus('GROUPE_RESERVE', `Le groupe « ${NOM_HORS_GROUPE} » reste en dernier.`);
  const ord = groupesOrdinaires(m);
  if (!entier(vers) || vers < 0 || vers >= ord.length) return refus('POSITION_INVALIDE', 'Position impossible.');
  ord.splice(ord.indexOf(g), 1); ord.splice(vers, 0, g);
  reordonner(m, ord);
  return { ok: true };
}

// groupe_id null (ou absent) = « Hors groupe de matériel ». Les articles retirés de la bibliothèque ne sont plus proposés.
export function ajouterLigne(etat, m, { groupe_id = null, ref, quantite = 1, statut = 'Indispensable', note = null }) {
  if (!ref || !['bibliotheque', 'perso'].includes(ref.source)) return refus('ARTICLE_INCONNU', 'Article inconnu.');
  const a = etat.article(ref);
  if (!a) return refus('ARTICLE_INCONNU', 'Article inconnu.');
  if (a.retire) return refus('ARTICLE_RETIRE', 'Cet article n\'est plus proposé par la bibliothèque.');
  const e = verifQuantite(quantite) || verifStatut(statut) || verifNote(note); if (e) return e;
  if (nbLignes(m) >= LIMITES.lignes) return refus('TROP_DE_LIGNES', 'Ce modèle a déjà le maximum de lignes.');
  let g = groupe_id === null ? horsGroupe(m) : trouverGroupe(m, groupe_id);
  if (groupe_id !== null && !g) return refus('GROUPE_INCONNU', 'Groupe introuvable.');
  if (!g && m.groupes.length >= LIMITES.groupes) return refus('TROP_DE_GROUPES', 'Ce modèle a déjà le maximum de groupes.');
  if (!g) { g = { id: nouvelId(), nom: NOM_HORS_GROUPE, ordre: 0, hors_groupe: true, lignes: [] }; m.groupes.push(g); }
  const l = { id: nouvelId(), ref: { source: ref.source, id: ref.id }, quantite, statut, note: note || null };
  g.lignes.push(l);
  normaliser(m);
  return { ok: true, ligne_id: l.id };
}
export function modifierLigne(m, { ligne_id, quantite, statut, note }) {
  const t = trouverLigne(m, ligne_id);
  if (!t) return refus('LIGNE_INCONNUE', 'Ligne introuvable.');
  const e = (quantite !== undefined && verifQuantite(quantite)) || (statut !== undefined && verifStatut(statut)) || (note !== undefined && verifNote(note));
  if (e) return e;
  if (quantite !== undefined) t.l.quantite = quantite;
  if (statut !== undefined) t.l.statut = statut;
  if (note !== undefined) t.l.note = note || null;
  return { ok: true };
}
export function retirerLigne(m, { ligne_id }) {
  const t = trouverLigne(m, ligne_id);
  if (!t) return refus('LIGNE_INCONNUE', 'Ligne introuvable.');
  t.g.lignes.splice(t.i, 1);
  normaliser(m);
  return { ok: true };
}
export function dupliquerLigne(m, { ligne_id }) {
  const t = trouverLigne(m, ligne_id);
  if (!t) return refus('LIGNE_INCONNUE', 'Ligne introuvable.');
  if (nbLignes(m) >= LIMITES.lignes) return refus('TROP_DE_LIGNES', 'Ce modèle a déjà le maximum de lignes.');
  const copie = { ...structuredClone(t.l), id: nouvelId() };
  t.g.lignes.splice(t.i + 1, 0, copie);
  return { ok: true, ligne_id: copie.id };
}
// Une seule opération pour réordonner ET réaffecter : vers_groupe_id (null = hors groupe), vers = position finale dans ce groupe.
// Plusieurs lignes d'un coup (4g-0.76), à la fin du groupe choisi ; un nom de groupe déjà pris désigne ce groupe.
export function deplacerLignes(m, { ligne_ids, vers_groupe_id = null, nouveau_nom = null }) {
  if (!ligne_ids.length || ligne_ids.some((id) => !trouverLigne(m, id))) return refus('LIGNE_INCONNUE', 'Ligne introuvable.');
  let cibleId = vers_groupe_id;
  if (nouveau_nom !== null) {
    const existant = m.groupes.find((g) => !g.hors_groupe && norm(g.nom) === norm(nouveau_nom));
    if (existant) cibleId = existant.id;
    else { const r = ajouterGroupe(m, { nom: nouveau_nom }); if (!r.ok) return r; cibleId = r.groupe_id; }
  }
  let deplaces = 0;
  for (const id of ligne_ids) {
    const source = trouverLigne(m, id).g;
    if (cibleId === null ? source.hors_groupe : source.id === cibleId) continue;
    const cible = m.groupes.find((g) => (cibleId === null ? g.hors_groupe : g.id === cibleId));
    const r = deplacerLigne(m, { ligne_id: id, vers_groupe_id: cibleId, vers: cible ? cible.lignes.length : 0 });
    if (!r.ok) return r;
    deplaces++;
  }
  const g = cibleId === null ? m.groupes.find((x) => x.hors_groupe) : m.groupes.find((x) => x.id === cibleId);
  return { ok: true, groupe_id: g ? g.id : null, deplaces };
}
export function deplacerLigne(m, { ligne_id, vers_groupe_id, vers }) {
  const t = trouverLigne(m, ligne_id);
  if (!t) return refus('LIGNE_INCONNUE', 'Ligne introuvable.');
  let cible = vers_groupe_id === null ? horsGroupe(m) : trouverGroupe(m, vers_groupe_id);
  if (vers_groupe_id !== null && !cible) return refus('GROUPE_INCONNU', 'Groupe de destination introuvable.');
  const creer = !cible;
  if (creer && m.groupes.length >= LIMITES.groupes) return refus('TROP_DE_GROUPES', 'Ce modèle a déjà le maximum de groupes.');
  const tailleApres = creer ? 0 : cible.lignes.length - (cible === t.g ? 1 : 0);
  if (!entier(vers) || vers < 0 || vers > tailleApres) return refus('POSITION_INVALIDE', 'Position impossible.');
  t.g.lignes.splice(t.i, 1);
  if (creer) { cible = { id: nouvelId(), nom: NOM_HORS_GROUPE, ordre: 0, hors_groupe: true, lignes: [] }; m.groupes.push(cible); }
  cible.lignes.splice(vers, 0, t.l);
  normaliser(m);
  return { ok: true };
}

// ---------- Validation complète (avant tout enregistrement) ----------
export function validerModele(etat, m, { sports, ignorerId = null }) {
  exigerSports(sports);
  let e = verifNom(m.nom) || verifSport(m.sport_id, sports) || verifDescription(m.description);
  if (e) return e;
  const vue = etat instanceof Tx ? etat : new Tx(etat);
  if (vue.lister('modeles_perso', (x) => x.id !== ignorerId && norm(x.nom) === norm(m.nom)).length) return refus('NOM_EXISTANT', 'Un modèle porte déjà ce nom dans Mes modèles.');
  if (!Array.isArray(m.groupes) || m.groupes.length > LIMITES.groupes) return refus('TROP_DE_GROUPES', 'Trop de groupes dans ce modèle.');
  const noms = new Set(); const idsG = new Set(); const idsL = new Set(); let n = 0; let nbHors = 0;
  for (const g of m.groupes) {
    e = verifNom(g.nom, 'groupe'); if (e) return e;
    if (!g.id || idsG.has(g.id)) return refus('STRUCTURE_INVALIDE', 'Identifiant de groupe invalide.');
    idsG.add(g.id);
    if (noms.has(norm(g.nom))) return refus('NOM_EXISTANT', 'Deux groupes portent le même nom.');
    noms.add(norm(g.nom));
    if (g.hors_groupe) { nbHors++; if (g.nom !== NOM_HORS_GROUPE) return refus('STRUCTURE_INVALIDE', 'Groupe « hors groupe » mal nommé.'); }
    else if (norm(g.nom) === norm(NOM_HORS_GROUPE)) return refus('NOM_RESERVE', `« ${NOM_HORS_GROUPE} » est un nom réservé.`);
    if (!Array.isArray(g.lignes)) return refus('STRUCTURE_INVALIDE', 'Groupe illisible.');
    for (const l of g.lignes) {
      n++;
      if (n > LIMITES.lignes) return refus('TROP_DE_LIGNES', 'Trop de lignes dans ce modèle.');
      if (!l.id || idsL.has(l.id)) return refus('STRUCTURE_INVALIDE', 'Identifiant de ligne invalide.');
      idsL.add(l.id);
      const ref = l.ref;
      if (!ref || !['bibliotheque', 'perso'].includes(ref.source) || typeof ref.id !== 'string' || !etat.article(ref)) return refus('ARTICLE_INCONNU', 'Une ligne renvoie à un article inconnu.');
      e = verifQuantite(l.quantite) || verifStatut(l.statut) || verifNote(l.note); if (e) return e;
    }
  }
  if (nbHors > 1) return refus('STRUCTURE_INVALIDE', 'Un seul groupe « hors groupe » est permis.');
  return { ok: true };
}

// ---------- 2. Opérations sur l'état ----------
export function creerModele(etat, { nom, sport_id, description = '', sports }) {
  exigerProfil(etat);
  const e = verifNom(nom) || verifSport(sport_id, sports) || verifDescription(description); if (e) return e;
  const tx = new Tx(etat);
  if (tx.lister('modeles_perso', (x) => norm(x.nom) === norm(nom)).length) return refus('NOM_EXISTANT', 'Un modèle porte déjà ce nom dans Mes modèles.');
  const date = maintenant();
  const m = tx.put('modeles_perso', { id: nouvelId(), profil_id: etat.profilId, nom: nom.trim(), sport_id, description: description || '', favori: false, origine: 'vierge', groupes: [], cree_le: date, modifie_le: date, dernier_usage: null });
  return termine(tx, { id: m.id });
}

// Copie indépendante d'un modèle de référence (le modèle de base ne change jamais). Nom : « Copie de X » (voir nomDeCopie).
export function copierModeleReference(etat, { modele, sports }) {
  exigerProfil(etat);
  exigerSports(sports);
  if (!modele || !Array.isArray(modele.groupes)) return refus('MODELE_INCONNU', 'Modèle de référence introuvable.');
  const tx = new Tx(etat);
  const groupes = [...modele.groupes].sort((a, b) => (a.ordre || 0) - (b.ordre || 0)).map((g, i) => ({
    id: nouvelId(), nom: g.nom, ordre: i + 1,
    lignes: g.lignes.map((l) => ({ id: nouvelId(), ref: { source: 'bibliotheque', id: l.article_id }, quantite: l.quantite, statut: l.statut, note: l.note || null })),
  }));
  const nom = nomDeCopie(etat, modele.nom);
  const brouillon = { id: 'nouveau', nom, sport_id: modele.sport_id, description: modele.description || '', groupes };
  const v = validerModele(tx, brouillon, { sports }); if (!v.ok) return v;
  const date = maintenant();
  const m = tx.put('modeles_perso', { id: nouvelId(), profil_id: etat.profilId, nom, sport_id: modele.sport_id, description: modele.description || '', favori: false, origine: 'copie_reference', copie_de: modele.id, groupes, cree_le: date, modifie_le: date, dernier_usage: null });
  return termine(tx, { id: m.id });
}

// Nom d'une copie (4g-0.36, « Partir de » et « Copier dans Mes modèles ») : « Copie de X », sans répéter « Copie de » ;
// « Copie de X (2) » si le nom est pris. Le numéro de la source n'est retiré que si elle est elle-même une copie (« Stage (2026) » reste entier).
export function nomDeCopie(etat, nomSource) {
  const source = String(nomSource).trim();
  let base = source.replace(/^(copie de )+/i, '');
  if (base !== source) base = base.replace(/ \(\d+\)$/, '');
  const nom = ('Copie de ' + base.trim()).slice(0, LIMITES.nom - 6).trim(); // place gardée pour « (999) »
  const pris = new Set(etat.lister('modeles_perso').map((x) => norm(x.nom)));
  let propose = nom;
  for (let k = 2; pris.has(norm(propose)); k++) propose = `${nom} (${k})`;
  return propose;
}
// « Nouveau modèle » parti d'un autre (4g-0.31) : groupes et articles recopiés avec de nouveaux identifiants ; nom, sport et description
// viennent de l'écran. La source (un de mes modèles) ne change pas ; une référence se copie depuis sa fiche. Favori et date de réception ne sont pas repris.
// `photo` : octets de la photo du modèle personnel d'origine (facultatif), écrits dans la même transaction (tout ou rien).
export function copierModele(etat, { modele, nom, sport_id, description = '', sports, photo }) {
  exigerProfil(etat);
  exigerSports(sports);
  if (!modele || !Array.isArray(modele.groupes)) return refus('MODELE_INCONNU', 'Le modèle de départ n\'existe plus.');
  const e = verifNom(nom) || verifSport(sport_id, sports) || verifDescription(description); if (e) return e;
  const tx = new Tx(etat);
  const groupes = [...modele.groupes].sort((a, b) => (a.ordre || 0) - (b.ordre || 0)).map((g, i) => ({
    id: nouvelId(), nom: g.nom, ordre: i + 1, ...(g.hors_groupe ? { hors_groupe: true } : {}),
    lignes: g.lignes.map((l) => ({ id: nouvelId(), ref: { ...refDeLigne(l) }, quantite: l.quantite, statut: l.statut, note: l.note || null })),
  }));
  const propre = { nom: nom.trim(), sport_id, description: description || '', groupes };
  const v = validerModele(tx, { id: 'nouveau', ...propre }, { sports }); if (!v.ok) return v;
  const date = maintenant();
  const m = tx.put('modeles_perso', { id: nouvelId(), profil_id: etat.profilId, ...propre, favori: false,
    origine: 'copie_perso', copie_de: modele.id, cree_le: date, modifie_le: date, dernier_usage: null });
  const p = photoModeleTx(etat, tx, m.id, photo); if (!p.ok) return p;
  return termine(tx, { id: m.id, fichiers: p.fichiers });
}

// « Valider » : remplace l'en-tête et le contenu du modèle par le brouillon, en une seule écriture.
// Favori, origine, dates de création / réception et dernier usage viennent toujours du modèle enregistré.
export function enregistrerModele(etat, { id, brouillon, sports, photo }) {
  exigerProfil(etat);
  const tx = new Tx(etat);
  const cur = tx.lire('modeles_perso', id);
  if (!cur) return refus('MODELE_INCONNU', 'Ce modèle n\'existe plus.');
  if (!brouillon || brouillon.id !== id) return refus('BROUILLON_INVALIDE', 'Le brouillon ne correspond pas à ce modèle.');
  const m = normaliser(structuredClone(brouillon));
  const v = validerModele(tx, m, { sports, ignorerId: id }); if (!v.ok) return v;
  const propre = {
    nom: m.nom.trim(), sport_id: m.sport_id, description: m.description || '',
    groupes: m.groupes.map((g) => ({ id: g.id, nom: g.nom.trim(), ordre: g.ordre, ...(g.hors_groupe ? { hors_groupe: true } : {}),
      lignes: g.lignes.map((l) => ({ id: l.id, ref: { source: l.ref.source, id: l.ref.id }, quantite: l.quantite, statut: l.statut, note: l.note || null })) })),
  };
  const contenu = brouillonModifie(cur, { id, ...propre });
  if (!contenu && (photo === undefined || (photo === null && !cur.photo_id))) return termine(tx, { id, inchange: true });
  tx.put('modeles_perso', { ...cur, ...propre, modifie_le: maintenant() });
  const p = photoModeleTx(etat, tx, id, photo); if (!p.ok) return p; // refus : rien n'est écrit
  return termine(tx, { id, fichiers: p.fichiers });
}

function sansRecent(recents, source, id) { return recents.filter((r) => !(r.source === source && r.id === id)); }

export function supprimerModele(etat, { id }) {
  exigerProfil(etat);
  const tx = new Tx(etat);
  const m = tx.lire('modeles_perso', id);
  if (!m) return refus('MODELE_INCONNU', 'Modèle introuvable.');
  tx.delete('modeles_perso', id);
  const fichiers = m.photo_id ? [{ store: 'photos', op: 'delete', id: m.photo_id }] : [];
  const prefs = lirePrefs(etat);
  if (prefs.recents.some((r) => r.source === 'perso' && r.id === id)) {
    tx.put('preferences', { ...prefs, recents: sansRecent(prefs.recents, 'perso', id), id: etat.profilId, profil_id: etat.profilId });
  }
  return termine(tx, { fichiers });
}

export function definirFavoriPerso(etat, { id, favori }) {
  exigerProfil(etat);
  const tx = new Tx(etat);
  const m = tx.lire('modeles_perso', id);
  if (!m) return refus('MODELE_INCONNU', 'Modèle introuvable.');
  tx.put('modeles_perso', { ...m, favori: !!favori });
  return termine(tx);
}
export const idFavoriReference = (profilId, modeleRefId) => `fav:${profilId}:${modeleRefId}`;
export function definirFavoriReference(etat, { modele_ref_id, favori, references }) {
  exigerProfil(etat);
  if (!Array.isArray(references) || !references.some((r) => r.id === modele_ref_id)) return refus('MODELE_INCONNU', 'Modèle de référence introuvable.');
  const tx = new Tx(etat);
  const id = idFavoriReference(etat.profilId, modele_ref_id);
  if (favori) tx.put('favoris_reference', { id, profil_id: etat.profilId, modele_ref_id });
  else if (tx.lire('favoris_reference', id)) tx.delete('favoris_reference', id);
  return termine(tx);
}

// « Récemment utilisés » : cinq au plus, du plus récent au plus ancien, sans doublon. Le déclencheur réel (ajout à une check-list) arrive à l'étape 4.
export function marquerUtilise(etat, { source, id, references }) {
  exigerProfil(etat);
  const tx = new Tx(etat);
  let cur = null;
  if (source === 'perso') { cur = tx.lire('modeles_perso', id); if (!cur) return refus('MODELE_INCONNU', 'Modèle introuvable.'); }
  else if (source === 'reference') { if (!Array.isArray(references) || !references.some((r) => r.id === id)) return refus('MODELE_INCONNU', 'Modèle de référence introuvable.'); }
  else return refus('MODELE_INCONNU', 'Source de modèle inconnue.');
  const prefs = lirePrefs(etat);
  const recents = [{ source, id }, ...sansRecent(prefs.recents, source, id)].slice(0, NB_RECENTS);
  tx.put('preferences', { ...prefs, recents, id: etat.profilId, profil_id: etat.profilId });
  if (cur) tx.put('modeles_perso', { ...cur, dernier_usage: maintenant() });
  return termine(tx, { recents });
}

// ---------- 3. Vues pour l'écran (calculs purs) ----------
const nomSport = (sports, id) => (sports.find((s) => s.id === id) || {}).nom || '';
function trier(liste, sports) { // favoris d'abord, puis par sport (ordre de la liste des sports), puis alphabétique
  const rang = (id) => { const i = sports.findIndex((s) => s.id === id); return i < 0 ? 999 : i; };
  return liste.sort((a, b) => (b.favori - a.favori) || (rang(a.sport_id) - rang(b.sport_id)) || a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
}
const resume = (etat, m, sports, extra) => ({ id: m.id, nom: m.nom, sport_id: m.sport_id, sport_nom: nomSport(sports, m.sport_id), nb_groupes: m.groupes.length, nb_lignes: nbLignes(m), nb_articles: nbArticlesModele(etat, m), ...extra });

export function listerMesModeles(etat, { sports, requete = '', sport_id = null }) {
  const l = etat.lister('modeles_perso', (m) => (!sport_id || m.sport_id === sport_id) && correspond(m.nom, requete))
    .map((m) => resume(etat, m, sports, { favori: !!m.favori, origine: m.origine, recu_le: m.recu_le || null }));
  return trier(l, sports);
}
export function listerReferences(etat, { references, sports, requete = '', sport_id = null }) {
  const favs = new Set(etat.lister('favoris_reference').map((f) => f.modele_ref_id));
  const l = references.filter((m) => (!sport_id || m.sport_id === sport_id) && correspond(m.nom, requete))
    .map((m) => resume(etat, m, sports, { favori: favs.has(m.id) }));
  return trier(l, sports);
}
// Les modèles supprimés ne figurent plus dans les récents.
export function listerRecents(etat, { references, sports }) {
  const res = [];
  for (const r of lirePrefs(etat).recents) {
    const m = r.source === 'perso' ? etat.lire('modeles_perso', r.id) : references.find((x) => x.id === r.id);
    if (m) res.push(resume(etat, m, sports, { source: r.source }));
  }
  return res;
}
// Lignes lisibles d'un modèle (de référence ou personnel) : nom, unité, statut, quantité, note ; « contenant » = ligne à associer plus tard.
export function lignesAffichables(etat, modele) {
  return [...modele.groupes].sort((a, b) => (a.ordre || 0) - (b.ordre || 0)).map((g) => ({
    id: g.id, nom: g.nom, hors_groupe: !!g.hors_groupe, nb_articles: compterArticles(etat, g.lignes),
    lignes: g.lignes.map((l) => {
      const a = etat.article(refDeLigne(l));
      return { id: l.id, ref: refDeLigne(l), nom: a ? a.nom : '(article introuvable)', categorie: a ? a.categorie : '', unite: a ? a.unite : '', contenant: !!(a && a.peut_etre_contenant),
        introuvable: !a, retire: !!(a && a.retire), quantite: l.quantite, statut: l.statut, note: l.note || null };
    }),
  }));
}

// ---------- Recherche d'articles à ajouter dans un modèle (étape 3c) ----------
// Bibliothèque (hors articles retirés) + articles personnels du profil, contenants compris. Deux lettres au moins ; `limite` résultats affichés.
export const LIMITE_RECHERCHE = 40;
export function rechercherArticles(etat, requete, limite = LIMITE_RECHERCHE) {
  if (String(requete || '').trim().length < 2) return { resultats: [], total: 0 };
  const tous = [];
  for (const a of etat.bib.values()) {
    if (a.retire || !correspond(a.nom, requete)) continue;
    tous.push({ ref: { source: 'bibliotheque', id: a.id }, nom: a.nom, categorie: a.categorie, unite: a.unite, perso: false, contenant: !!a.peut_etre_contenant });
  }
  for (const a of etat.lister('articles_perso')) {
    if (!correspond(a.nom, requete)) continue;
    tous.push({ ref: { source: 'perso', id: a.id }, nom: a.nom, categorie: a.categorie, unite: a.unite, perso: true, contenant: false });
  }
  tous.sort((x, y) => x.nom.localeCompare(y.nom, 'fr', { sensitivity: 'base' }));
  return { resultats: tous.slice(0, limite), total: tous.length };
}
