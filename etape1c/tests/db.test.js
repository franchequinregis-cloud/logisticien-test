// Contrat commun des bases de données. Exécuté sur DbMemoire dans Node, et sur DbIndexedDB dans la page de test du téléphone.
import { test, vrai, egal } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { Etat } from '../src/etat.js';
import * as Ops from '../src/operations.js';
import { chargerEtat, executer, empreinte } from '../src/session.js';
import { refBib, reinitialiserIds } from '../src/ids.js';
import { bibliotheque, modelesReference } from './donnees.js';

async function leve(fn) { try { await fn(); } catch (e) { return e; } return null; }
const put = (store, rec) => ({ store, op: 'put', rec });

export async function creerProfilEtCharger(db, nom = 'Régis') {
  reinitialiserIds();
  const e0 = new Etat({ bibliotheque: bibliotheque.articles, profilId: null });
  const r = await executer(db, e0, Ops.creerProfil(e0, { nom }));
  if (!r.ok) throw new Error(r.message);
  return chargerEtat(db, bibliotheque.articles, r.id);
}
export async function scenario(db, etat) {
  const x = async (r) => { if (!r.ok) throw new Error('refusé : ' + r.code + ' ' + r.message); return executer(db, etat, r); };
  const m = modelesReference.modeles[0];
  const lignes = m.groupes.flatMap((g) => g.lignes).slice(0, 6);
  for (const l of lignes) await x(Ops.definirStock(etat, { ref: refBib(l.article_id), stock_reel: 10, stock_souhaite: 4 }));
  await x(Ops.creerContenant(etat, { nom: 'Sac test' }));
  const ev = await x(Ops.creerEvenement(etat, { nom: 'Course test', date_debut: '2026-12-20', heure_debut: '08:00' }));
  await x(Ops.composerDepuisModele(etat, { checklist_id: ev.checklist_id, modele: m }));
  const placements = etat.lister('checklist_placements').slice(0, 4);
  for (const p of placements) await x(Ops.cocher(etat, { placement_id: p.id, quantite_cochee: 1 }));
  await x(Ops.cloturerEvenement(etat, { evenement_id: ev.evenement_id }));
  return ev;
}

export function contratDb(nomImpl, fabrique) {
  const T = (nom, fn) => test(`[base ${nomImpl}] ${nom}`, async () => { const db = await fabrique(); await db.toutVider(); try { await fn(db); } finally { if (db.fermer) await db.fermer(); } });

  T('écrire puis lire un profil (la marque interne n\'apparaît pas)', async (db) => {
    await db.ecrire(null, [put('profils', { id: 'p1', nom: 'A', cree_le: 'x' })]);
    await db.ecrire('p1', [put('contenants', { id: 'c1', profil_id: 'p1', nom: 'Sac' })]);
    const t = await db.lireProfil('p1');
    egal(t.contenants, [{ id: 'c1', profil_id: 'p1', nom: 'Sac' }]);
    egal((await db.listerProfils()).map((p) => p.id), ['p1']);
  });
  T('deux profils ne se voient pas', async (db) => {
    await db.ecrire(null, [put('profils', { id: 'p1', nom: 'A' }), put('profils', { id: 'p2', nom: 'B' })]);
    await db.ecrire('p1', [put('contenants', { id: 'c1', profil_id: 'p1', nom: 'Sac' })]);
    await db.ecrire('p2', [put('contenants', { id: 'c2', profil_id: 'p2', nom: 'Valise' })]);
    egal((await db.lireProfil('p1')).contenants.map((c) => c.id), ['c1']);
    egal((await db.lireProfil('p2')).contenants.map((c) => c.id), ['c2']);
  });
  T('écriture refusée si l\'enregistrement porte un autre profil', async (db) => {
    const e = await leve(() => db.ecrire('p1', [put('contenants', { id: 'c1', profil_id: 'p2', nom: 'Sac' })]));
    vrai(e, 'aurait dû refuser');
    egal((await db.lireProfil('p1')).contenants, []);
  });
  T('écriture refusée sans profil actif pour une table de profil', async (db) => {
    vrai(await leve(() => db.ecrire(null, [put('contenants', { id: 'c1', nom: 'Sac' })])), 'aurait dû refuser');
  });
  T('tout ou rien : panne au milieu, rien n\'est écrit', async (db) => {
    const ch = [put('contenants', { id: 'c1', profil_id: 'p1', nom: 'A' }), put('contenants', { id: 'c2', profil_id: 'p1', nom: 'B' }), put('contenants', { id: 'c3', profil_id: 'p1', nom: 'C' })];
    vrai(await leve(() => db.ecrire('p1', ch, { _panneApres: 2 })), 'la panne simulée aurait dû remonter');
    egal((await db.lireProfil('p1')).contenants, []);
  });
  T('tout ou rien : un enregistrement invalide en fin de liste annule tout', async (db) => {
    const ch = [put('contenants', { id: 'c1', profil_id: 'p1', nom: 'A' }), put('contenants', { nom: 'sans id' })];
    vrai(await leve(() => db.ecrire('p1', ch)), 'aurait dû refuser');
    egal((await db.lireProfil('p1')).contenants, []);
  });
  T('suppression', async (db) => {
    await db.ecrire('p1', [put('contenants', { id: 'c1', profil_id: 'p1', nom: 'A' })]);
    await db.ecrire('p1', [{ store: 'contenants', op: 'delete', id: 'c1' }]);
    egal((await db.lireProfil('p1')).contenants, []);
  });
  T('remplacer un profil : anciens enregistrements retirés, autre profil intact', async (db) => {
    await db.ecrire(null, [put('profils', { id: 'p1', nom: 'A' }), put('profils', { id: 'p2', nom: 'B' })]);
    await db.ecrire('p1', [put('contenants', { id: 'old1', profil_id: 'p1', nom: 'Ancien' }), put('contenants', { id: 'commun', profil_id: 'p1', nom: 'Avant' })]);
    await db.ecrire('p2', [put('contenants', { id: 'b1', profil_id: 'p2', nom: 'Autre' })]);
    await db.remplacerProfils([{ profil: { id: 'p1', nom: 'A2' }, tables: { contenants: [{ id: 'commun', profil_id: 'p1', nom: 'Après' }, { id: 'new1', profil_id: 'p1', nom: 'Neuf' }] } }]);
    const c = (await db.lireProfil('p1')).contenants.map((x) => x.id + ':' + x.nom).sort();
    egal(c, ['commun:Après', 'new1:Neuf']);
    egal((await db.lireProfil('p2')).contenants.map((x) => x.id), ['b1']);
    egal((await db.listerProfils()).find((p) => p.id === 'p1').nom, 'A2');
  });
  T('remplacer un profil : panne en cours, l\'ancien profil reste intact', async (db) => {
    await db.ecrire(null, [put('profils', { id: 'p1', nom: 'A' })]);
    await db.ecrire('p1', [put('contenants', { id: 'old1', profil_id: 'p1', nom: 'Ancien' })]);
    const e = await leve(() => db.remplacerProfils([{ profil: { id: 'p1', nom: 'A2' }, tables: { contenants: [{ id: 'n1', profil_id: 'p1', nom: 'N1' }, { id: 'n2', profil_id: 'p1', nom: 'N2' }] } }], { _panneApres: 1 }));
    vrai(e, 'la panne aurait dû remonter');
    egal((await db.lireProfil('p1')).contenants.map((x) => x.id), ['old1']);
    egal((await db.listerProfils())[0].nom, 'A');
  });
  T('remplacer un profil : un enregistrement d\'un autre profil est refusé, rien ne change', async (db) => {
    await db.ecrire(null, [put('profils', { id: 'p1', nom: 'A' })]);
    await db.ecrire('p1', [put('contenants', { id: 'old1', profil_id: 'p1', nom: 'Ancien' })]);
    const e = await leve(() => db.remplacerProfils([{ profil: { id: 'p1', nom: 'A' }, tables: { contenants: [{ id: 'x', profil_id: 'p2', nom: 'Intrus' }] } }]));
    vrai(e, 'aurait dû refuser');
    egal((await db.lireProfil('p1')).contenants.map((x) => x.id), ['old1']);
  });
  T('méta : écrire / relire', async (db) => {
    egal(await db.lireMeta('absent'), null);
    await db.ecrireMeta('k', { a: 1, b: [2] });
    egal(await db.lireMeta('k'), { a: 1, b: [2] });
  });
  T('copies automatiques : seules les 3 dernières sont gardées', async (db) => {
    for (let i = 1; i <= 5; i++) await db.ajouterSauvegardeAuto({ id: 'auto-' + i, cree_le: '2026-11-2' + i, contenu: { n: i } });
    egal((await db.listerSauvegardesAuto()).map((r) => r.id), ['auto-5', 'auto-4', 'auto-3']);
  });
  T('scénario complet écrit, puis rechargé : état identique', async (db) => {
    const etat = await creerProfilEtCharger(db);
    await scenario(db, etat);
    const avant = empreinte(etat);
    const apres = empreinte(await chargerEtat(db, bibliotheque.articles, etat.profilId));
    egal(apres, avant);
    vrai(avant.compteurs.checklist_besoins > 50, 'le scénario devrait créer de nombreux besoins');
    vrai([...etat.stores.evenements.values()][0].statut === 'termine', 'événement clôturé');
  });
  T('executer : si l\'écriture échoue, la mémoire reste identique au disque', async (db) => {
    const etat = await creerProfilEtCharger(db);
    const avant = empreinte(etat);
    const cassee = { ecrire: async () => { throw new Error('disque plein'); } };
    const e = await leve(() => executer(cassee, etat, Ops.creerContenant(etat, { nom: 'Sac' })));
    vrai(e && /disque plein/.test(e.message), 'l\'erreur doit remonter');
    egal(empreinte(etat), avant);
  });
}

contratDb('mémoire', async () => new DbMemoire());
