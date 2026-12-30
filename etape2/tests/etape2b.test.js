// Étape 2b : choix du profil (logique pure) et écrans (faux DOM, sous Node).
import { test, egal, vrai } from './harnais.js';
import { profilAOuvrir, profilsTries } from '../src/profils.js';
import { DbMemoire } from '../src/db.js';
import { monter, ROUTES } from '../ui/app-ui.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';
import { bibliotheque } from './donnees.js';
import { chargerEtat, executer } from '../src/session.js';
import * as Ops from '../src/operations.js';
import { reinitialiserIds } from '../src/ids.js';

const P = (id, nom) => ({ id, nom, cree_le: '2026-11-29T10:00:00.000Z' });

test('profils : aucun profil = création ; un seul = ouverture ; plusieurs sans mémoire = choix', () => {
  egal(profilAOuvrir([]), { mode: 'creer', id: null });
  egal(profilAOuvrir([P('a', 'Régis')]), { mode: 'ouvrir', id: 'a' });
  egal(profilAOuvrir([P('a', 'Régis'), P('b', 'Clara')]), { mode: 'choisir', id: null });
});
test('profils : le profil mémorisé est rouvert, mais un identifiant disparu n\'est pas deviné', () => {
  const l = [P('a', 'Régis'), P('b', 'Clara')];
  egal(profilAOuvrir(l, 'b'), { mode: 'ouvrir', id: 'b' });
  egal(profilAOuvrir(l, 'zzz'), { mode: 'choisir', id: null });
  egal(profilAOuvrir(null), { mode: 'creer', id: null });
});
test('profils : tri alphabétique sans accents ni casse', () => {
  egal(profilsTries([P('1', 'Léane'), P('2', 'aurélie'), P('3', 'Clara'), P('4', 'Hugo')]).map((p) => p.nom), ['aurélie', 'Clara', 'Hugo', 'Léane']);
});

async function lancer() {
  reinitialiserIds();
  const db = new DbMemoire();
  const racine = nouvelleRacine();
  const ui = monter(racine, fauxDocument(), { db, donnees: { bib: bibliotheque }, version: 'test', nomBase: 'base-test' });
  await ui.demarrer(); await attendre();
  return { db, racine, ui };
}
const saisir = (racine, id, texte) => { chercher(racine, id).value = texte; };
const clic = async (racine, id) => { const n = chercher(racine, id); vrai(n, 'élément introuvable : ' + id); await n.cliquer(); await attendre(); };

test('écran : premier lancement = création du profil, puis accueil sans événement', async () => {
  const { racine } = await lancer();
  vrai(chercher(racine, 'nom-profil'), 'le formulaire de création doit s\'afficher');
  saisir(racine, 'nom-profil', 'Régis'); await clic(racine, 'creer-profil');
  vrai(racine.textContent.includes('Bonjour Régis'));
  vrai(racine.textContent.includes('Aucun événement programmé'));
  egal(ROUTES.map((r) => r.id), ['accueil', 'evenements', 'inventaire', 'modeles', 'menu']);
  for (const r of ROUTES) vrai(chercher(racine, 'nav-' + r.id), 'onglet manquant : ' + r.id);
});
test('écran : un nom vide ou déjà pris est refusé avec un message, sans rien créer', async () => {
  const { racine, db } = await lancer();
  saisir(racine, 'nom-profil', '   '); await clic(racine, 'creer-profil');
  vrai(chercher(racine, 'erreur'), 'message attendu'); egal((await db.listerProfils()).length, 0);
  saisir(racine, 'nom-profil', 'Clara'); await clic(racine, 'creer-profil');
  await clic(racine, 'nav-menu');
  saisir(racine, 'nom-nouveau', ' clara '); await clic(racine, 'ajouter-profil');
  vrai(chercher(racine, 'erreur'), 'doublon de nom attendu'); egal((await db.listerProfils()).length, 1);
});
test('écran : navigation, onglets en attente honnêtes, informations de diagnostic', async () => {
  const { racine } = await lancer();
  saisir(racine, 'nom-profil', 'Régis'); await clic(racine, 'creer-profil');
  await clic(racine, 'nav-inventaire'); vrai(chercher(racine, 'ouvrir-ajout'), 'l\'écran Inventaire remplace la page d\'attente');
  await clic(racine, 'nav-modeles'); vrai(chercher(racine, 'onglet-reference'), 'l\'écran Modèles (étape 3b) remplace la page d\'attente');
  await clic(racine, 'nav-evenements'); vrai(chercher(racine, 'nouvel-evenement'), 'l\'écran Événements (étape 4a) remplace la page d\'attente');
  await clic(racine, 'nav-menu');
  vrai(chercher(racine, 'infos').textContent.includes(bibliotheque.articles.length + ' articles'));
  vrai(chercher(racine, 'creer-evenement') === null);
});
test('écran : changer de profil recharge SES données ; l\'autre profil reste étanche', async () => {
  const { racine, db, ui } = await lancer();
  saisir(racine, 'nom-profil', 'Régis'); await clic(racine, 'creer-profil');
  const idRegis = ui.S.etat.profilId;
  // une donnée propre à Régis
  await executer(db, ui.S.etat, Ops.definirStock(ui.S.etat, { ref: { source: 'bibliotheque', id: bibliotheque.articles[0].id }, stock_reel: 5, stock_souhaite: null }));
  await clic(racine, 'nav-menu');
  saisir(racine, 'nom-nouveau', 'Clara'); await clic(racine, 'ajouter-profil');
  vrai(ui.S.etat.profilId !== idRegis, 'le profil actif doit être Clara');
  egal(ui.S.etat.lister('inventaire_articles').length, 0, 'Clara ne voit rien de Régis');
  egal((await db.lireMeta('profil_actif')), ui.S.etat.profilId);
  await clic(racine, 'nav-menu'); await clic(racine, 'profil-Régis'); await clic(racine, 'confirmer-profil');
  egal(ui.S.etat.profilId, idRegis);
  egal(ui.S.etat.lister('inventaire_articles').length, 1, 'Régis retrouve son stock');
});
test('écran : relancer l\'application rouvre le profil mémorisé ; deux profils sans mémoire = choix', async () => {
  const { racine, db } = await lancer();
  saisir(racine, 'nom-profil', 'Régis'); await clic(racine, 'creer-profil');
  await clic(racine, 'nav-menu'); saisir(racine, 'nom-nouveau', 'Clara'); await clic(racine, 'ajouter-profil');
  // « redémarrage » : nouvel écran sur la même base
  const r2 = nouvelleRacine(); const ui2 = monter(r2, fauxDocument(), { db, donnees: { bib: bibliotheque }, version: 't', nomBase: 'b' });
  await ui2.demarrer(); await attendre();
  vrai(r2.textContent.includes('Bonjour Clara'), 'Clara était le dernier profil actif');
  // mémoire effacée : l'utilisateur doit choisir
  await db.ecrireMeta('profil_actif', null);
  const r3 = nouvelleRacine(); const ui3 = monter(r3, fauxDocument(), { db, donnees: { bib: bibliotheque }, version: 't', nomBase: 'b' });
  await ui3.demarrer(); await attendre();
  vrai(chercher(r3, 'choix-Régis') && chercher(r3, 'choix-Clara'), 'les deux profils doivent être proposés');
  await clic(r3, 'choix-Régis'); vrai(r3.textContent.includes('Bonjour Régis'));
});
test('écran : un nom de profil piégé s\'affiche comme texte, jamais comme HTML', async () => {
  const { racine } = await lancer();
  saisir(racine, 'nom-profil', '<img src=x onerror=alert(1)>'); await clic(racine, 'creer-profil');
  vrai(racine.textContent.includes('<img src=x onerror=alert(1)>'));
  // Les seules images admises sont celles de l'application (logo, 4g-0.70).
  const sienne = (n) => String((n.attrs && n.attrs.src) || n.src || '').startsWith('./images/') && !(n.attrs && n.attrs.onerror);
  const cherchePiege = (n) => (n.tag === 'img' && !sienne(n)) || (n.enfants || []).some((e) => e.tag !== undefined && cherchePiege(e));
  vrai(!cherchePiege(racine), 'aucune balise img ne doit exister');
});
