// Suppression d'un profil (4g-0.12). Décision de Régis (23/12) : la sauvegarde est prouvée en resélectionnant le fichier, dont le contenu
// doit être identique à ce qu'il y a sur le téléphone. Seul le profil actif peut être supprimé, après saisie de son nom.
import { STORES_SAUVEGARDE } from './db.js';
import { analyserSauvegarde, lireProfilsBruts } from './sauvegarde.js';
import { nomCle } from './ids.js';

const refus = (code, message) => ({ ok: false, code, message });

function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v);
}
// Forme comparable d'un profil : ordre indifférent, tables vides ignorées, date de la dernière sauvegarde ignorée
// (refaire une sauvegarde sans rien changer ne périme pas la précédente).
function comparable(item) {
  const copie = JSON.parse(JSON.stringify(item));
  const tables = [];
  for (const s of STORES_SAUVEGARDE) {
    const recs = copie.tables[s] || [];
    if (s === 'preferences') for (const r of recs) delete r.derniere_sauvegarde;
    if (recs.length) tables.push([s, recs.map(stable).sort()]);
  }
  return stable({ profil: copie.profil, tables });
}

export async function verifierPreuve(db, profilId, texte) {
  const profils = await db.listerProfils();
  const p = profils.find((x) => x.id === profilId);
  if (!p) return refus('INTROUVABLE', 'Ce profil n\'existe plus.');
  const pasLeBon = () => refus('AUTRE_PROFIL', 'Ce n\'est pas la sauvegarde du profil « ' + p.nom + ' ».');
  const a = analyserSauvegarde(texte, { profilsExistants: profils, profilActifId: profilId });
  if (!a.ok) return a.code === 'PROFIL_NON_ACTIF' || a.code === 'NOM_EN_CONFLIT' ? pasLeBon() : refus(a.code, a.message);
  const items = a.sauvegarde.profils;
  if (items.length !== 1 || items[0].profil.id !== profilId) return pasLeBon();
  const [actuel] = await lireProfilsBruts(db, [profilId]);
  if (comparable(items[0]) !== comparable(actuel)) return refus('DIFFERENTE', 'Cette sauvegarde n\'est pas à jour : son contenu diffère de ce qu\'il y a sur le téléphone. Refais une sauvegarde, puis choisis ce nouveau fichier.');
  return { ok: true };
}

export const nomConfirme = (saisie, nom) => nomCle(saisie) === nomCle(nom);

// Tout est revérifié au moment de supprimer : les données ont pu changer depuis le choix du fichier.
export async function supprimerProfilVerifie(db, { profilId, texte, nomSaisi }) {
  const p = (await db.listerProfils()).find((x) => x.id === profilId);
  if (!p) return refus('INTROUVABLE', 'Ce profil n\'existe plus.');
  if (!nomConfirme(nomSaisi, p.nom)) return refus('NOM_DIFFERENT', 'Le nom tapé n\'est pas celui du profil.');
  const preuve = await verifierPreuve(db, profilId, texte);
  if (!preuve.ok) return preuve;
  await db.supprimerProfil(profilId);
  return { ok: true, nom: p.nom };
}
