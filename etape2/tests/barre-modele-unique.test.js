// 4g-0.77 : une seule paire « Valider » / « Annuler », en barre fixe ; elle s'efface quand des lignes sont cochées pour un déplacement.
import { test, egal, vrai } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { monter } from '../ui/app-ui.js';
import { reinitialiserIds } from '../src/ids.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';

test('modèle : barre unique, remplacée par la barre de déplacement puis rendue', async () => {
  reinitialiserIds();
  const racine = nouvelleRacine();
  const ui = monter(racine, fauxDocument(), { db: new DbMemoire(), donnees: { bib: bibliotheque, references: modelesReference.modeles, sports: sports.sports }, version: 't', nomBase: 'b', outils: { dureeGuide: 0 } });
  await ui.demarrer(); await attendre();
  const clic = async (id) => { const n = chercher(racine, id); vrai(n, 'introuvable : ' + id); await n.cliquer(); await attendre(); };
  chercher(racine, 'nom-profil').value = 'Régis'; await clic('creer-profil');
  await clic('nav-modeles'); await clic('nouveau-modele');
  const nom = chercher(racine, 'creation-nom'); nom.value = 'M'; await nom.declencher('input');
  const sport = chercher(racine, 'creation-sport'); sport.value = sports.sports[0].id; await sport.declencher('change');
  await clic('creer-modele');
  await clic('ajouter-article-libre');
  const q = chercher(racine, 'recherche-article'); q.value = 'gant'; await q.declencher('input');
  const article = bibliotheque.articles.find((a) => a.nom.toLowerCase().includes('gant') && !a.retire);
  await clic('ajouter-bibliotheque:' + article.id); await clic('terminer-ajout');
  const barre = () => chercher(racine, 'bandeau-edition');
  vrai(chercher(barre(), 'valider-modele') && chercher(barre(), 'annuler-modele'), 'dans la barre fixe');
  vrai(!chercher(racine, 'valider-modele-bas'));
  await clic('modele-deplacer');
  vrai(chercher(barre(), 'valider-modele'), 'rien de coché : la barre reste');
  const id = ui.S.mod.edition.b.groupes[0].lignes[0].id;
  const c = chercher(racine, 'depl-case-' + id); c.checked = true; await c.declencher('change');
  vrai(!chercher(racine, 'valider-modele'), 'une ligne cochée : la barre de déplacement la remplace');
  await clic('depl-annuler');
  vrai(chercher(barre(), 'valider-modele'), 'de retour');
  await clic('annuler-modele');
  vrai(chercher(racine, 'confirmation-abandon') && !chercher(racine, 'valider-modele'), 'la confirmation remplace les boutons');
  egal(chercher(racine, 'barre-edition'), null);
});
