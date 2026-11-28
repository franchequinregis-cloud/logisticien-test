// Sauvegarde et restauration JSON (schéma §5). Format :
// { format, schema_version, bibliotheque_version, cree_le, profils:[{ profil, tables:{ table:[enregistrements] } }] }
import { STORES_PORTEE } from './db.js';
import { SCHEMA_VERSION, FORMAT_SAUVEGARDE, TAILLE_MAX_SAUVEGARDE } from './constantes.js';
import { maintenant } from './ids.js';

const taille = (t) => new TextEncoder().encode(t).length;
const refus = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });

// Relations qui doivent pointer vers un enregistrement existant (champ -> table cible, facultatif ou non).
const RELATIONS = [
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

// Lit un ou plusieurs profils dans la base (sans rien modifier).
export async function lireProfilsBruts(db, profilIds = null) {
  const profils = (await db.listerProfils()).filter((p) => !profilIds || profilIds.includes(p.id));
  const res = [];
  for (const p of profils) res.push({ profil: p, tables: await db.lireProfil(p.id) });
  return res;
}

export function construireSauvegarde(profils, { bibliothequeVersion, creeLe } = {}) {
  return { format: FORMAT_SAUVEGARDE, schema_version: SCHEMA_VERSION, bibliotheque_version: bibliothequeVersion || null, cree_le: creeLe || maintenant(), profils };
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

// Analyse d'un fichier : rien n'est écrit. Retourne un aperçu de ce qui sera remplacé ou créé.
export function analyserSauvegarde(texte, { profilsExistants = [] } = {}) {
  if (typeof texte !== 'string' || !texte.trim()) return refus('FICHIER_VIDE', 'Le fichier est vide.');
  if (taille(texte) > TAILLE_MAX_SAUVEGARDE) return refus('TROP_GROS', 'Le fichier est trop volumineux.');
  let o;
  try { o = JSON.parse(texte); } catch (e) { return refus('JSON_INVALIDE', 'Ce fichier n\'est pas un fichier JSON lisible.'); }
  if (!o || typeof o !== 'object' || o.format !== FORMAT_SAUVEGARDE) return refus('FORMAT_INCONNU', 'Ce fichier n\'est pas une sauvegarde #LOGISTICIEN.');
  if (!Number.isInteger(o.schema_version)) return refus('VERSION_INVALIDE', 'Version du schéma illisible.');
  if (o.schema_version > SCHEMA_VERSION) return refus('VERSION_TROP_RECENTE', 'Cette sauvegarde vient d\'une version plus récente de l\'application : mets l\'application à jour d\'abord.');
  if (o.schema_version < SCHEMA_VERSION) return refus('VERSION_TROP_ANCIENNE', 'Cette sauvegarde est trop ancienne pour être restaurée.');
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
      if (!STORES_PORTEE.includes(s)) return refus('TABLE_INCONNUE', `Profil « ${it.profil.nom} » : table inconnue « ${s} ».`);
      if (!Array.isArray(recs)) return refus('TABLES_INVALIDES', `Profil « ${it.profil.nom} » : table « ${s} » illisible.`);
      for (const r of recs) {
        if (!r || typeof r !== 'object' || Array.isArray(r) || (typeof r.id !== 'string' && typeof r.id !== 'number') || r.id === '') return refus('ENREGISTREMENT_INVALIDE', `Profil « ${it.profil.nom} » : enregistrement sans identifiant dans « ${s} ».`);
        if (r.profil_id !== undefined && r.profil_id !== pid) return refus('PROFIL_MELANGE', `Profil « ${it.profil.nom} » : la table « ${s} » contient des données d'un autre profil. Restauration refusée.`);
      }
      propres[s] = recs;
    }
    const pb = verifierIntegrite(propres);
    if (pb.length) return refus('INTEGRITE', `Profil « ${it.profil.nom} » : données incohérentes (${pb.length} problème(s)). Exemple : ${pb[0]}. Restauration refusée.`, { problemes: pb.slice(0, 10) });
    const existant = profilsExistants.find((p) => p.id === pid);
    const memeNom = profilsExistants.find((p) => p.id !== pid && p.nom.trim().toLocaleLowerCase('fr') === it.profil.nom.trim().toLocaleLowerCase('fr'));
    if (memeNom) return refus('NOM_EN_CONFLIT', `Un autre profil local s'appelle déjà « ${it.profil.nom} ». Renomme-le d'abord, puis recommence.`);
    const n = (s) => (propres[s] || []).length;
    lignes.push({ id: pid, nom: it.profil.nom, action: existant ? 'remplacer' : 'creer', nom_actuel: existant ? existant.nom : null,
      compteurs: { inventaire: n('inventaire_articles'), contenants: n('contenants'), modeles: n('modeles_perso'), evenements: n('evenements') } });
    it.tables = propres;
  }
  return { ok: true, sauvegarde: o, apercu: { cree_le: o.cree_le || null, bibliotheque_version: o.bibliotheque_version || null, profils: lignes, avertissements } };
}

// Restaure : copie automatique des profils remplacés, PUIS remplacement en une seule transaction.
export async function restaurer(db, analyse, { creeLe } = {}) {
  if (!analyse || !analyse.ok) throw new Error('Analyse invalide');
  const date = creeLe || maintenant();
  const aRemplacer = analyse.apercu.profils.filter((p) => p.action === 'remplacer').map((p) => p.id);
  let copieAuto = null;
  if (aRemplacer.length) {
    const brut = await lireProfilsBruts(db, aRemplacer);
    copieAuto = { id: 'auto-' + date, cree_le: date, raison: 'avant restauration', contenu: construireSauvegarde(brut, { creeLe: date }) };
    await db.ajouterSauvegardeAuto(copieAuto);
  }
  await db.remplacerProfils(analyse.sauvegarde.profils.map((it) => ({ profil: it.profil, tables: it.tables })));
  return { ok: true, copie_auto: copieAuto ? copieAuto.id : null };
}
