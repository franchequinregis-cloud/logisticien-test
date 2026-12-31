// 4g-0.75 : un article s'ajoute à un modèle sans créer de groupe.
import { test, egal, vrai } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { monter } from '../ui/app-ui.js';
import { executer } from '../src/session.js';
import * as M from '../src/modeles.js';
import { reinitialiserIds } from '../src/ids.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';

const donnees = { bib: bibliotheque, references: modelesReference.modeles, sports: sports.sports };
test('modèle : « Ajouter un article » sans aucun groupe, enregistré « Hors groupe de matériel »', async () => {
  reinitialiserIds();
  const c = { racine: nouvelleRacine(), db: new DbMemoire() };
  c.ui = monter(c.racine, fauxDocument(), { db: c.db, donnees, version: 't', nomBase: 'b', outils: { dureeGuide: 0 } });
  await c.ui.demarrer(); await attendre();
  const clic = async (id) => { const n = chercher(c.racine, id); vrai(n, 'introuvable : ' + id); await n.cliquer(); await attendre(); };
  chercher(c.racine, 'nom-profil').value = 'Régis'; await clic('creer-profil');
  const r = await executer(c.db, c.ui.S.etat, M.creerModele(c.ui.S.etat, { nom: 'Libre', sport_id: sports.sports[0].id, sports: sports.sports }));
  vrai(r.ok, r.message);
  await clic('nav-modeles'); await clic('ouvrir-perso-' + r.id); await clic('modifier-modele');
  await clic('ajouter-article-libre');
  const champ = chercher(c.racine, 'recherche-article'); champ.value = 'gant'; await champ.declencher('input'); await attendre();
  const { resultats } = M.rechercherArticles(c.ui.S.etat, 'gant');
  const k = resultats[0].ref.source + ':' + resultats[0].ref.id;
  await clic('ajouter-' + k); await clic('terminer-ajout'); await clic('valider-modele');
  const g = c.ui.S.etat.lire('modeles_perso', r.id).groupes;
  egal(g.length, 1); egal(g[0].hors_groupe, true); egal(g[0].lignes.length, 1);
});
