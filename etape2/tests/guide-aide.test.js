// Guide et aide (4g-0.73) : page Menu > « Aide » et carte « Premiers pas » de l'Accueil.
import { test, egal, vrai } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { monter } from '../ui/app-ui.js';
import { executer } from '../src/session.js';
import * as Ops from '../src/operations.js';
import { SUJETS_AIDE } from '../ui/aide-ui.js';
import { reinitialiserIds } from '../src/ids.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';

const donnees = { bib: bibliotheque, references: modelesReference.modeles, sports: sports.sports };
async function ouvrir() {
  reinitialiserIds();
  const c = { racine: nouvelleRacine(), db: new DbMemoire() };
  c.ui = monter(c.racine, fauxDocument(), { db: c.db, donnees, version: 't', nomBase: 'b', outils: { aujourdhui: () => '2026-12-30' } });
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
test('premiers pas : présente sans événement, avec ses quatre destinations', async () => {
  for (const [n, vue] of [[1, 'inventaire'], [2, 'evenements'], [3, 'evenements'], [4, 'evenements']]) {
    const c = await ouvrir();
    vrai(chercher(c.racine, 'premiers-pas'));
    await c.clic('pas-' + n);
    egal(c.ui.S.route, vue);
  }
});
test('premiers pas : disparaît dès qu’un événement existe, même annulé', async () => {
  const c = await ouvrir();
  const faire = async (op) => { const r = await executer(c.db, c.ui.S.etat, op(c.ui.S.etat)); vrai(r.ok, r.message); return r; };
  const id = (await faire((e) => Ops.creerEvenement(e, { nom: 'Sortie', date_debut: '2027-01-09' }))).evenement_id;
  await c.clic('nav-accueil'); egal(chercher(c.racine, 'premiers-pas'), null);
  await faire((e) => Ops.annulerEvenement(e, { evenement_id: id }));
  await c.clic('nav-accueil'); egal(chercher(c.racine, 'premiers-pas'), null);
  vrai(chercher(c.racine, 'accueil-aucun'));
});
