// Guide et aide (4g-0.73) : page Menu > « Aide » et guide pas à pas (4g-0.74).
import { test, egal, vrai } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { monter } from '../ui/app-ui.js';
import { executer } from '../src/session.js';
import * as Ops from '../src/operations.js';
import { SUJETS_AIDE } from '../ui/aide-ui.js';
import { reinitialiserIds } from '../src/ids.js';
import * as M from '../src/modeles.js';
import * as K from '../src/checklist.js';
import * as Ch from '../src/chargement.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';

const donnees = { bib: bibliotheque, references: modelesReference.modeles, sports: sports.sports };
async function ouvrir() {
  reinitialiserIds();
  const c = { racine: nouvelleRacine(), db: new DbMemoire() };
  c.ui = monter(c.racine, fauxDocument(), { db: c.db, donnees, version: 't', nomBase: 'b', outils: { aujourdhui: () => '2026-12-30', dureeGuide: 0 } });
  await c.ui.demarrer(); await attendre();
  c.clic = async (id) => { const n = chercher(c.racine, id); vrai(n, 'introuvable : ' + id); await n.cliquer(); await attendre(); };
  chercher(c.racine, 'nom-profil').value = 'Régis'; await c.clic('creer-profil');
  return c;
}

test('aide : quinze sujets, chacun avec « Bon à savoir », identifiants distincts', () => {
  egal(SUJETS_AIDE.length, 15);
  egal(new Set(SUJETS_AIDE.map((s) => s.id)).size, 15);
  for (const s of SUJETS_AIDE) vrai(s.bon.length > 0, s.id);
});
test('aide : Menu > « Ouvrir l’aide » montre les sujets repliés, puis retour au Menu', async () => {
  const c = await ouvrir();
  await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  for (const s of SUJETS_AIDE) { const d = chercher(c.racine, 'aide-sujet-' + s.id); vrai(d, s.id); vrai(!d.hasAttribute('open'), s.id); }
  await c.clic('retour-aide');
  vrai(chercher(c.racine, 'carte-aide'));
  await c.clic('ouvrir-aide'); await c.clic('nav-accueil'); await c.clic('nav-menu');
  vrai(chercher(c.racine, 'carte-aide'), 'le Menu revient sur sa page principale');
});
const faire = async (c, op) => { const r = await executer(c.db, c.ui.S.etat, op(c.ui.S.etat)); vrai(r.ok, r.message); return r; };
const num = (c) => { const n = chercher(c.racine, 'guide-num'); return n ? n.textContent : null; };
const seul = (c, table) => [...c.ui.S.etat.stores[table].values()];

test('guide : proposé sans événement, « Plus tard » le retire, il reste dans l’Aide', async () => {
  const c = await ouvrir();
  vrai(chercher(c.racine, 'guide-invitation'));
  await c.clic('guide-plus-tard');
  egal(chercher(c.racine, 'guide-invitation'), null); egal(num(c), null);
  await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  await c.clic('guide-lancer');
  egal(num(c), 'Étape 1 sur 9 · 0 sur 2');
});
test('guide : non proposé quand un événement existe', async () => {
  const c = await ouvrir();
  await faire(c, (e) => Ops.creerEvenement(e, { nom: 'Sortie', date_debut: '2027-01-09' }));
  await c.clic('nav-accueil');
  egal(chercher(c.racine, 'guide-invitation'), null);
});
// Parcours complet : chaque action du profil fait avancer d'une étape ; l'étape se déduit des données.
test('guide : les neuf étapes avancent avec les actions réelles', async () => {
  const c = await ouvrir();
  await faire(c, (e) => Ops.creerContenant(e, { nom: 'Sac habituel' })); // antérieur au guide : ne compte pas
  await c.clic('guide-commencer');
  egal(num(c), 'Étape 1 sur 9 · 0 sur 2');
  const suivre = async () => { await c.clic('nav-accueil'); return num(c); };
  const art = await faire(c, (e) => Ops.creerArticlePerso(e, { nom: 'Essai gourde', categorie: 'Divers', type: 'Réutilisable', unite: 'pièce' }));
  egal(await suivre(), 'Étape 1 sur 9 · 1 sur 2');
  const sac = await faire(c, (e) => Ops.creerContenant(e, { nom: 'Essai sac' }));
  egal(await suivre(), 'Étape 2 sur 9');
  await c.clic('guide-masquer'); egal(num(c), null);
  await c.clic('nav-menu'); await c.clic('ouvrir-aide'); await c.clic('guide-lancer');
  egal(num(c), 'Étape 2 sur 9');
  await c.clic('guide-emmener'); egal(c.ui.S.route, 'modeles');
  // 2 : modèle créé ; 3 : la gourde est dans le modèle
  const mod = await faire(c, (e) => M.creerModele(e, { nom: 'Essai', sport_id: sports.sports[0].id, sports: sports.sports }));
  egal(await suivre(), 'Étape 3 sur 9');
  const brouillon = M.brouillonDe(c.ui.S.etat.lire('modeles_perso', mod.id));
  const gr = M.ajouterGroupe(brouillon, { nom: 'Eau' }); vrai(gr.ok, gr.message);
  vrai(M.ajouterLigne(c.ui.S.etat, brouillon, { groupe_id: gr.groupe_id, ref: art.ref, quantite: 1 }).ok);
  await faire(c, (e) => M.enregistrerModele(e, { id: mod.id, brouillon, sports: sports.sports }));
  egal(await suivre(), 'Étape 4 sur 9');
  await c.clic('guide-emmener');
  egal(c.ui.S.evt.edition.b.nom, 'Essai');
  c.ui.S.evt.edition = null;
  const ev = await faire(c, (e) => Ops.creerEvenement(e, { nom: 'Essai', date_debut: '2027-01-09' }));
  egal(await suivre(), 'Étape 5 sur 9 · 0 sur 2');
  await c.clic('guide-emmener');
  vrai(chercher(c.racine, 'cl-ajouter-modele'), 'vue « Par groupe »');
  const cl = seul(c, 'checklists')[0].id;
  await faire(c, (e) => K.ajouterModele(e, { checklist_id: cl, modele: e.lire('modeles_perso', mod.id), source: 'perso', cles: K.clesParDefaut(e, e.lire('modeles_perso', mod.id)), references: donnees.references }));
  egal(await suivre(), 'Étape 5 sur 9 · 1 sur 2');
  const besoin = seul(c, 'checklist_besoins')[0];
  await faire(c, (e) => Ops.modifierQuantiteBesoin(e, { besoin_id: besoin.id, quantite: 2 }));
  egal(await suivre(), 'Étape 6 sur 9 · 0 sur 2');
  await c.clic('guide-emmener'); vrai(chercher(c.racine, 'prep-ajouter-contenant'), 'vue « Préparation »');
  const cc = await faire(c, (e) => Ops.ajouterContenantChecklist(e, { checklist_id: cl, contenant_id: sac.id }));
  egal(await suivre(), 'Étape 6 sur 9 · 1 sur 2');
  const pl = seul(c, 'checklist_placements')[0];
  await faire(c, (e) => Ops.deplacerPlacement(e, { placement_id: pl.id, vers: cc.id }));
  egal(await suivre(), 'Étape 7 sur 9');
  await faire(c, (e) => Ops.cocher(e, { placement_id: seul(c, 'checklist_placements')[0].id, quantite_cochee: 2 }));
  egal(await suivre(), 'Étape 8 sur 9');
  await c.clic('guide-emmener'); egal(c.ui.S.evt.cl.vue, 'chargement');
  await faire(c, (e) => Ch.marquerContenantCharge(e, { checklist_contenant_id: cc.id, charge: true }));
  egal(await suivre(), 'Étape 9 sur 9');
  await c.clic('guide-terminer'); egal(num(c), null);
  await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  egal(chercher(c.racine, 'guide-lancer'), null, 'pas de relance tant qu’il reste des éléments d’essai');
  egal(seul(c, 'evenements').length, 1); egal(seul(c, 'contenants').length, 2);
});
test('guide : l’état est gardé par profil, et l’écriture faite par l’écran fait avancer sans changer de page', async () => {
  const c = await ouvrir();
  await c.clic('guide-commencer');
  await c.clic('nav-inventaire'); await c.clic('onglet-contenants'); await c.clic('ouvrir-creation-contenant');
  const champ = chercher(c.racine, 'nom-nouveau-contenant'); champ.value = 'Essai sac'; await champ.declencher('input');
  c.ui.S.inv.cont.form.type = 'AUCUN';
  await c.clic('creer-contenant');
  egal(num(c), 'Étape 1 sur 9 · 1 sur 2');
  egal((await c.db.lireMeta('guide_' + c.ui.S.etat.profilId)).ids.contenant, seul(c, 'contenants')[0].id);
  await c.clic('nav-menu'); chercher(c.racine, 'nom-nouveau').value = 'Léa'; await c.clic('ajouter-profil');
  egal(num(c), null);
});
