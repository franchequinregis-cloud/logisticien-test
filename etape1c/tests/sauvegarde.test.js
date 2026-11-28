import { test, vrai, egal } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { chargerEtat, empreinte } from '../src/session.js';
import * as S from '../src/sauvegarde.js';
import { bibliotheque } from './donnees.js';
import { creerProfilEtCharger, scenario } from './db.test.js';

async function leve(fn) { try { await fn(); } catch (e) { return e; } return null; }
async function baseAvecScenario(nom = 'Régis') {
  const db = new DbMemoire();
  const etat = await creerProfilEtCharger(db, nom);
  await scenario(db, etat);
  return { db, etat };
}
const refusAvec = (r, code) => vrai(!r.ok && r.code === code, 'attendu ' + code + ', obtenu ' + JSON.stringify(r));

test('sauvegarde : export puis restauration dans une base vide = état identique', async () => {
  const { db, etat } = await baseAvecScenario();
  const { objet } = await S.exporterSauvegarde(db, { bibliothequeVersion: 'v1' });
  const texte = S.versTexte(objet);
  const db2 = new DbMemoire();
  const a = S.analyserSauvegarde(texte, { profilsExistants: [] });
  vrai(a.ok, JSON.stringify(a)); egal(a.apercu.profils[0].action, 'creer');
  await S.restaurer(db2, a);
  const e2 = await chargerEtat(db2, bibliotheque.articles, etat.profilId);
  egal(empreinte(e2).compteurs, empreinte(await chargerEtat(db, bibliotheque.articles, etat.profilId)).compteurs);
  egal(empreinte(e2).hash, empreinte(await chargerEtat(db, bibliotheque.articles, etat.profilId)).hash);
});
test('sauvegarde : le fichier contient la date de sauvegarde dans les préférences', async () => {
  const { db, etat } = await baseAvecScenario();
  const { objet } = await S.exporterSauvegarde(db, { creeLe: '2026-11-28T09:00:00.000Z' });
  egal(objet.profils[0].tables.preferences[0].derniere_sauvegarde, '2026-11-28T09:00:00.000Z');
  egal((await chargerEtat(db, bibliotheque.articles, etat.profilId)).lire('preferences', etat.profilId).derniere_sauvegarde, '2026-11-28T09:00:00.000Z');
});
test('restauration : remplacement d\'un profil existant, copie automatique, autre profil intact', async () => {
  const db = new DbMemoire();
  await db.ecrire(null, [{ store: 'profils', op: 'put', rec: { id: 'pA', nom: 'Régis', cree_le: '2026-10-01T00:00:00.000Z' } }, { store: 'profils', op: 'put', rec: { id: 'pB', nom: 'Clara', cree_le: '2026-10-01T00:00:00.000Z' } }]);
  await db.ecrire('pA', [{ store: 'contenants', op: 'put', rec: { id: 'a1', profil_id: 'pA', nom: 'Sac A' } }]);
  await db.ecrire('pB', [{ store: 'contenants', op: 'put', rec: { id: 'b1', profil_id: 'pB', nom: 'Sac B' } }]);
  const { objet } = await S.exporterSauvegarde(db, { profilIds: ['pA'] });
  await db.ecrire('pA', [{ store: 'contenants', op: 'put', rec: { id: 'a2', profil_id: 'pA', nom: 'Ajouté après' } }]);
  const a = S.analyserSauvegarde(S.versTexte(objet), { profilsExistants: await db.listerProfils() });
  egal(a.apercu.profils.map((p) => p.action), ['remplacer']);
  const r = await S.restaurer(db, a, { creeLe: '2026-11-28T10:00:00.000Z' });
  vrai(r.copie_auto);
  egal((await db.lireProfil('pA')).contenants.map((c) => c.id).sort(), ['a1']);
  egal((await db.lireProfil('pB')).contenants.map((c) => c.id), ['b1']);
  const copies = await db.listerSauvegardesAuto();
  egal(copies.length, 1);
  egal(copies[0].contenu.profils[0].tables.contenants.map((c) => c.id).sort(), ['a1', 'a2']);
});
test('restauration : un fichier refusé ne change rien', async () => {
  const { db, etat } = await baseAvecScenario();
  const avant = empreinte(await chargerEtat(db, bibliotheque.articles, etat.profilId)).hash;
  const a = S.analyserSauvegarde('{"format":"autre"}', { profilsExistants: await db.listerProfils() });
  vrai(!a.ok);
  vrai(await leve(() => S.restaurer(db, a)), 'restaurer doit refuser une analyse invalide');
  egal(empreinte(await chargerEtat(db, bibliotheque.articles, etat.profilId)).hash, avant);
});
test('analyse : refus pour fichier vide, JSON illisible, mauvais format, versions', () => {
  refusAvec(S.analyserSauvegarde(''), 'FICHIER_VIDE');
  refusAvec(S.analyserSauvegarde('{pas du json'), 'JSON_INVALIDE');
  refusAvec(S.analyserSauvegarde('{"format":"autre"}'), 'FORMAT_INCONNU');
  refusAvec(S.analyserSauvegarde(JSON.stringify({ format: 'logisticien-sauvegarde', schema_version: 99, profils: [] })), 'VERSION_TROP_RECENTE');
  refusAvec(S.analyserSauvegarde(JSON.stringify({ format: 'logisticien-sauvegarde', schema_version: 1, profils: [] })), 'AUCUN_PROFIL');
});
const base = () => ({ format: 'logisticien-sauvegarde', schema_version: 1, profils: [{ profil: { id: 'p1', nom: 'A' }, tables: {} }] });
test('analyse : table inconnue, données d\'un autre profil, intégrité, conflit de nom', () => {
  let o = base(); o.profils[0].tables = { n_importe_quoi: [] };
  refusAvec(S.analyserSauvegarde(JSON.stringify(o)), 'TABLE_INCONNUE');
  o = base(); o.profils[0].tables = { contenants: [{ id: 'c1', profil_id: 'p2', nom: 'X' }] };
  refusAvec(S.analyserSauvegarde(JSON.stringify(o)), 'PROFIL_MELANGE');
  o = base(); o.profils[0].tables = { checklist_placements: [{ id: 'x', besoin_id: 'absent', checklist_contenant_id: null }] };
  refusAvec(S.analyserSauvegarde(JSON.stringify(o)), 'INTEGRITE');
  o = base(); o.profils[0].tables = { contenants: [{ id: 'c1', profil_id: 'p1' }, { id: 'c1', profil_id: 'p1' }] };
  refusAvec(S.analyserSauvegarde(JSON.stringify(o)), 'INTEGRITE');
  o = base();
  refusAvec(S.analyserSauvegarde(JSON.stringify(o), { profilsExistants: [{ id: 'pZ', nom: 'a' }] }), 'NOM_EN_CONFLIT');
});
test('analyse : l\'aperçu annonce remplacer / créer avec les compteurs', () => {
  const o = base(); o.profils[0].tables = { contenants: [{ id: 'c1', profil_id: 'p1', nom: 'Sac' }] };
  const a = S.analyserSauvegarde(JSON.stringify(o), { profilsExistants: [{ id: 'p1', nom: 'A' }] });
  vrai(a.ok); egal(a.apercu.profils[0].action, 'remplacer'); egal(a.apercu.profils[0].compteurs.contenants, 1);
});
