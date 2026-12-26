// Sauvegarde et restauration JSON (schéma §5). Format :
// { format, schema_version, bibliotheque_version, cree_le, profils:[{ profil, tables:{ table:[enregistrements] } }] }
import { STORES_PORTEE, STORES_SAUVEGARDE, STORE_FICHIERS, STORE_PHOTOS } from './db.js';
import { VERSION_SAUVEGARDE, FORMAT_SAUVEGARDE, TAILLE_MAX_SAUVEGARDE } from './constantes.js';
import { maintenant, nomCle } from './ids.js';

const taille = (t) => new TextEncoder().encode(t).length;
const refus = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });

// Relations qui doivent pointer vers un enregistrement existant (champ -> table cible, facultatif ou non).
const RELATIONS = [
  ['documents', 'evenement_id', 'evenements', false],
  ['checklists', 'evenement_id', 'evenements', false],
  ['checklist_groupes', 'checklist_id', 'checklists', false],
  ['checklist_contenants', 'checklist_id', 'checklists', false],
  ['checklist_contenants', 'contenant_id', 'contenants', false],
  ['checklist_contenants', 'parent_id', 'checklist_contenants', true],
  ['checklist_besoins', 'checklist_id', 'checklists', false],
  ['checklist_besoins', 'groupe_id', 'checklist_groupes', true],
  ['checklist_besoins', 'contenant_associe_id', 'contenants', true],
  ['checklist_placements', 'besoin_id', 'checklist_besoins', false],
  ['checklist_placements', 'checklist_contenant_id', 'checklist_contenants', true],
];

export function verifierIntegrite(tables) {
  const problemes = [];
  const ids = {};
  for (const s of STORES_PORTEE) {
    ids[s] = new Set();
    for (const r of tables[s] || []) {
      if (ids[s].has(r.id)) problemes.push(`Identifiant en double dans ${s} : ${r.id}`);
      ids[s].add(r.id);
    }
  }
  for (const [s, champ, cible, facultatif] of RELATIONS) {
    for (const r of tables[s] || []) {
      const v = r[champ];
      if (v === null || v === undefined) { if (!facultatif) problemes.push(`${s} ${r.id} : ${champ} manquant`); continue; }
      if (!ids[cible].has(v)) problemes.push(`${s} ${r.id} : ${champ} pointe vers un enregistrement absent de ${cible}`);
    }
  }
  return problemes;
}

// Les contenus de documents sont écrits en base64 dans le fichier .json (un contenu binaire y serait perdu sans erreur).
export function enBase64(octets) {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
  return btoa(s);
}
export function depuisBase64(texte) {
  const s = atob(texte);
  const o = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
  return o;
}
const base64Valide = (t) => typeof t === 'string' && t.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(t);

// Lit un ou plusieurs profils dans la base (sans rien modifier).
export async function lireProfilsBruts(db, profilIds = null) {
  const profils = (await db.listerProfils()).filter((p) => !profilIds || profilIds.includes(p.id));
  const res = [];
  for (const p of profils) {
    const tables = await db.lireProfil(p.id);
    const fichiers = await db.lireFichiers(p.id);
    if (fichiers.length) tables[STORE_FICHIERS] = fichiers.map((f) => ({ id: f.id, profil_id: f.profil_id, base64: enBase64(f.octets) }));
    const photos = await db.lirePhotos(p.id);
    if (photos.length) tables[STORE_PHOTOS] = photos.map((f) => ({ id: f.id, profil_id: f.profil_id, mime: f.mime, base64: enBase64(f.octets) }));
    res.push({ profil: p, tables });
  }
  return res;
}

export function construireSauvegarde(profils, { bibliothequeVersion, creeLe } = {}) {
  return { format: FORMAT_SAUVEGARDE, schema_version: VERSION_SAUVEGARDE, bibliotheque_version: bibliothequeVersion || null, cree_le: creeLe || maintenant(), profils };
}

// Crée la sauvegarde : date de sauvegarde inscrite d'abord dans les préférences, PUIS export (le fichier la contient).
export async function exporterSauvegarde(db, { profilIds = null, bibliothequeVersion, creeLe } = {}) {
  const date = creeLe || maintenant();
  const profils = (await db.listerProfils()).filter((p) => !profilIds || profilIds.includes(p.id));
  for (const p of profils) {
    const tables = await db.lireProfil(p.id);
    const prefs = (tables.preferences || [])[0] || { aide_discrete: true, recents: [] };
    await db.ecrire(p.id, [{ store: 'preferences', op: 'put', rec: { ...prefs, id: p.id, profil_id: p.id, derniere_sauvegarde: date } }]);
  }
  const brut = await lireProfilsBruts(db, profilIds);
  return { objet: construireSauvegarde(brut, { bibliothequeVersion, creeLe: date }), texte: null };
}
export function versTexte(objet) { return JSON.stringify(objet); }

// Règle validée le 22/12 (protection contre les erreurs, pas une sécurité) : profil du fichier présent et actif = restauration ; présent mais
// non actif = refus ; absent de l'appareil = création. Sans profil actif indiqué, aucun profil présent ne peut être remplacé.
export const messageProfilNonActif = (nom) => `Ce fichier appartient au profil « ${nom} ». Passe sur ce profil pour le restaurer.`;
const messageNomPris = (nom) => `Un autre profil de ce téléphone s'appelle déjà « ${nom} » : cette sauvegarde ne peut pas être restaurée ici.`;

// Analyse d'un fichier : rien n'est écrit. Retourne un aperçu de ce qui sera remplacé ou créé.
export function analyserSauvegarde(texte, { profilsExistants = [], profilActifId = null } = {}) {
  if (typeof texte !== 'string' || !texte.trim()) return refus('FICHIER_VIDE', 'Le fichier est vide.');
  if (taille(texte) > TAILLE_MAX_SAUVEGARDE) return refus('TROP_GROS', 'Le fichier est trop volumineux.');
  let o;
  try { o = JSON.parse(texte); } catch (e) { return refus('JSON_INVALIDE', 'Ce fichier n\'est pas un fichier JSON lisible.'); }
  if (!o || typeof o !== 'object' || o.format !== FORMAT_SAUVEGARDE) return refus('FORMAT_INCONNU', 'Ce fichier n\'est pas une sauvegarde #LOGISTICIEN.');
  if (!Number.isInteger(o.schema_version)) return refus('VERSION_INVALIDE', 'Version du schéma illisible.');
  if (o.schema_version > VERSION_SAUVEGARDE) return refus('VERSION_TROP_RECENTE', 'Cette sauvegarde vient d\'une version plus récente de l\'application : mets l\'application à jour d\'abord.');
  if (o.schema_version < 1) return refus('VERSION_TROP_ANCIENNE', 'Cette sauvegarde est trop ancienne pour être restaurée.');
  if (!Array.isArray(o.profils) || !o.profils.length) return refus('AUCUN_PROFIL', 'La sauvegarde ne contient aucun profil.');
  const vus = new Set();
  const lignes = [];
  const avertissements = [];
  for (const it of o.profils) {
    if (!it || !it.profil || typeof it.profil.id !== 'string' || !it.profil.id || typeof it.profil.nom !== 'string' || !it.profil.nom.trim()) return refus('PROFIL_INVALIDE', 'Un profil de la sauvegarde est illisible.');
    const pid = it.profil.id;
    if (vus.has(pid)) return refus('PROFIL_EN_DOUBLE', 'Le même profil apparaît deux fois dans la sauvegarde.');
    vus.add(pid);
    const tables = it.tables;
    if (!tables || typeof tables !== 'object' || Array.isArray(tables)) return refus('TABLES_INVALIDES', `Profil « ${it.profil.nom} » : tables illisibles.`);
    const propres = {};
    for (const [s, recs] of Object.entries(tables)) {
      if (!STORES_SAUVEGARDE.includes(s)) return refus('TABLE_INCONNUE', `Profil « ${it.profil.nom} » : table inconnue « ${s} ».`);
      if (!Array.isArray(recs)) return refus('TABLES_INVALIDES', `Profil « ${it.profil.nom} » : table « ${s} » illisible.`);
      for (const r of recs) {
        if (!r || typeof r !== 'object' || Array.isArray(r) || (typeof r.id !== 'string' && typeof r.id !== 'number') || r.id === '') return refus('ENREGISTREMENT_INVALIDE', `Profil « ${it.profil.nom} » : enregistrement sans identifiant dans « ${s} ».`);
        if (r.profil_id !== undefined && r.profil_id !== pid) return refus('PROFIL_MELANGE', `Profil « ${it.profil.nom} » : la table « ${s} » contient des données d'un autre profil. Restauration refusée.`);
      }
      propres[s] = recs;
    }
    const pb = verifierIntegrite(propres);
    const fiches = new Set((propres.documents || []).map((r) => r.id));
    const contenus = new Set();
    for (const r of propres[STORE_FICHIERS] || []) {
      if (!base64Valide(r.base64)) pb.push(`${STORE_FICHIERS} ${r.id} : contenu illisible`);
      if (!fiches.has(r.id)) pb.push(`${STORE_FICHIERS} ${r.id} : contenu sans document`);
      if (contenus.has(r.id)) pb.push(`Identifiant en double dans ${STORE_FICHIERS} : ${r.id}`);
      contenus.add(r.id);
    }
    const sansContenu = [...fiches].filter((id) => !contenus.has(id)).length;
    if (sansContenu) avertissements.push(`Profil « ${it.profil.nom} » : ${sansContenu} document(s) sans leur fichier dans cette sauvegarde.`);
    const attendues = new Set([...(propres.contenants || []), ...(propres.articles_perso || []), ...(propres.evenements || []), ...(propres.modeles_perso || [])].map((r) => r.photo_id).filter(Boolean));
    const lues = new Set();
    for (const r of propres[STORE_PHOTOS] || []) {
      if (!base64Valide(r.base64) || r.mime !== 'image/jpeg') pb.push(`${STORE_PHOTOS} ${r.id} : image illisible`);
      if (!attendues.has(r.id)) pb.push(`${STORE_PHOTOS} ${r.id} : image sans fiche associée`);
      if (lues.has(r.id)) pb.push(`Identifiant en double dans ${STORE_PHOTOS} : ${r.id}`);
      lues.add(r.id);
    }
    const sansImage = [...attendues].filter((id) => !lues.has(id)).length;
    if (sansImage) avertissements.push(`Profil « ${it.profil.nom} » : ${sansImage} photo(s) absente(s) de cette sauvegarde.`);
    if (pb.length) return refus('INTEGRITE', `Profil « ${it.profil.nom} » : données incohérentes (${pb.length} problème(s)). Exemple : ${pb[0]}. Restauration refusée.`, { problemes: pb.slice(0, 10) });
    const existant = profilsExistants.find((p) => p.id === pid);
    if (existant && pid !== profilActifId) return refus('PROFIL_NON_ACTIF', messageProfilNonActif(existant.nom));
    const memeNom = profilsExistants.find((p) => p.id !== pid && nomCle(p.nom) === nomCle(it.profil.nom));
    if (memeNom) return refus('NOM_EN_CONFLIT', messageNomPris(it.profil.nom));
    const n = (s) => (propres[s] || []).length;
    lignes.push({ id: pid, nom: it.profil.nom, action: existant ? 'remplacer' : 'creer', nom_actuel: existant ? existant.nom : null,
      compteurs: { inventaire: n('inventaire_articles'), contenants: n('contenants'), modeles: n('modeles_perso'), evenements: n('evenements'), documents: n(STORE_FICHIERS), photos: n(STORE_PHOTOS) } });
    it.tables = propres;
  }
  return { ok: true, sauvegarde: o, apercu: { cree_le: o.cree_le || null, bibliotheque_version: o.bibliotheque_version || null, profils: lignes, avertissements } };
}

// Documents présents sur le téléphone que la restauration effacerait (fichier absent de la sauvegarde). Rien n'est modifié.
export async function documentsPerdus(db, analyse) {
  const perdus = [];
  for (const p of analyse.apercu.profils) {
    if (p.action !== 'remplacer') continue;
    const item = analyse.sauvegarde.profils.find((x) => x.profil.id === p.id);
    const gardes = new Set((item.tables[STORE_FICHIERS] || []).map((r) => r.id));
    for (const d of (await db.lireProfil(p.id)).documents || []) if (!gardes.has(d.id)) perdus.push(d.nom);
  }
  return perdus;
}

// Contenants, variantes, événements et modèles dont la photo présente sur le téléphone serait effacée par la restauration. Rien n'est modifié.
export async function photosPerdues(db, analyse) {
  const perdues = [];
  for (const p of analyse.apercu.profils) {
    if (p.action !== 'remplacer') continue;
    const item = analyse.sauvegarde.profils.find((x) => x.profil.id === p.id);
    const gardees = new Set((item.tables[STORE_PHOTOS] || []).map((r) => r.id));
    const tables = await db.lireProfil(p.id);
    for (const c of [...(tables.contenants || []), ...(tables.articles_perso || []), ...(tables.evenements || []), ...(tables.modeles_perso || [])]) if (c.photo_id && !gardees.has(c.photo_id)) perdues.push(c.nom);
  }
  return perdues;
}

// Restaure : copie automatique des profils remplacés, PUIS remplacement en une seule transaction.
// La règle est revérifiée sur la base au moment d'écrire : entre l'aperçu et la confirmation, rien ne doit avoir changé.
export async function restaurer(db, analyse, { creeLe, profilActifId = null } = {}) {
  if (!analyse || !analyse.ok) throw new Error('Analyse invalide');
  const date = creeLe || maintenant();
  const presents = await db.listerProfils();
  for (const l of analyse.apercu.profils) {
    const existant = presents.find((p) => p.id === l.id);
    if (existant && l.id !== profilActifId) throw new Error(messageProfilNonActif(existant.nom));
    if (!!existant !== (l.action === 'remplacer')) throw new Error('Les profils ont changé depuis l\'aperçu : choisis de nouveau le fichier.');
    if (presents.some((p) => p.id !== l.id && nomCle(p.nom) === nomCle(l.nom))) throw new Error(messageNomPris(l.nom));
  }
  const aRemplacer = analyse.apercu.profils.filter((p) => p.action === 'remplacer').map((p) => p.id);
  let copieAuto = null;
  if (aRemplacer.length) {
    const brut = await lireProfilsBruts(db, aRemplacer);
    copieAuto = { id: 'auto-' + date, cree_le: date, raison: 'avant restauration', contenu: construireSauvegarde(brut, { creeLe: date }) };
    await db.ajouterSauvegardeAuto(copieAuto);
  }
  const binaire = (profil, recs) => recs.map(({ base64, ...r }) => ({ ...r, profil_id: profil, octets: depuisBase64(base64) }));
  await db.remplacerProfils(analyse.sauvegarde.profils.map((it) => {
    const tables = { ...it.tables };
    for (const s of [STORE_FICHIERS, STORE_PHOTOS]) if (tables[s]) tables[s] = binaire(it.profil.id, tables[s]);
    return { profil: it.profil, tables };
  }));
  return { ok: true, copie_auto: copieAuto ? copieAuto.id : null };
}
