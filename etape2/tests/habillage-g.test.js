// Lot G (4g-0.70) : Accueil (planche 1), premier lancement et choix du profil (planche 19).
import { test, vrai, egal } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { monter } from '../ui/app-ui.js';
import { reinitialiserIds } from '../src/ids.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';

const donnees = { bib: bibliotheque, references: modelesReference.modeles, sports: sports.sports };
const clic = async (r, id) => { const n = chercher(r, id); vrai(n, 'introuvable : ' + id); await n.cliquer(); await attendre(); };
async function lancer() {
  reinitialiserIds(); const r = nouvelleRacine();
  const ui = monter(r, fauxDocument(), { db: new DbMemoire(), donnees, version: 't', nomBase: 'b', outils: { aujourdhui: () => '2026-12-03' } });
  await ui.demarrer(); await attendre();
  return { r, ui };
}
async function avecEvenement() {
  const c = await lancer(); const { r } = c;
  chercher(r, 'nom-profil').value = 'Régis'; await clic(r, 'creer-profil'); await clic(r, 'creer-evenement');
  const nom = chercher(r, 'evt-nom'); nom.value = 'Stage'; await nom.declencher('input');
  const d = chercher(r, 'evt-date-debut'); d.value = '2026-12-10'; await d.declencher('input'); await d.declencher('change');
  const s = chercher(r, 'evt-sport-trail'); s.checked = true; await s.declencher('change');
  await clic(r, 'valider-evenement'); await clic(r, 'nav-accueil');
  return c;
}

test('G : « Ouvrir la préparation » ouvre l\'onglet « Check-lists », la carte ouvre « Informations »', async () => {
  const { r, ui } = await avecEvenement();
  await clic(r, 'accueil-preparation');
  egal(ui.S.route, 'evenements'); egal(ui.S.evt.onglet, 'checklists');
  await clic(r, 'nav-accueil'); await clic(r, 'accueil-principal');
  egal(ui.S.evt.onglet, 'infos');
});
test('G : la carte du prochain événement montre la date courte et la progression', async () => {
  const { r } = await avecEvenement();
  const t = chercher(r, 'accueil-principal').textContent;
  vrai(t.includes('Jeu. 10 déc.'), t); vrai(t.includes('Check-list vide'), t);
});
test('G : premier lancement, le bouton « Choisir un fichier » est habillé', async () => {
  const { r } = await lancer();
  vrai(chercher(r, 'section-restauration').textContent.includes('Choisir un fichier'));
  vrai(chercher(r, 'fichier-sauvegarde'));
});
