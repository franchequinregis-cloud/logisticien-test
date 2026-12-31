// Guide et aide (4g-0.73) : page Menu > « Aide » et guide pas à pas (4g-0.74).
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
  c.ui = monter(c.racine, fauxDocument(), { db: c.db, donnees, version: 't', nomBase: 'b', outils: { aujourdhui: () => '2026-12-31' } });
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
const marques = (n, l = []) => { if (n.attrs && 'data-guide' in n.attrs) l.push(n.attrs['data-id']); for (const e of n.enfants || []) if (e.attrs) marques(e, l); return l; };
// Le geste demandé : numéro attendu, un seul élément surligné ; c'est toujours l'utilisateur qui le fait.
async function geste(c, n, cible) {
  await c.ui.actualiserGuide();
  egal(num(c), 'Parcours 1 · ' + n + ' sur 17');
  const l = marques(c.racine); egal(l.length, 1, 'un seul halo : ' + l);
  if (cible) egal(l[0], cible);
  return l[0];
}
const ecrire = async (c, id, v, ev = 'input') => { const n = chercher(c.racine, id); vrai(n, id); n.value = v; await n.declencher(ev); await attendre(); };

test('guide : proposé sans événement, « Plus tard » le retire, il reste dans l’Aide', async () => {
  const c = await ouvrir();
  vrai(chercher(c.racine, 'guide-invitation'));
  const ordre = []; (function lire(n) { if (n.attrs && ['guide-invitation', 'accueil-aucun'].includes(n.attrs['data-id'])) ordre.push(n.attrs['data-id']); for (const e of n.enfants || []) if (e.attrs) lire(e); })(c.racine);
  egal(ordre, ['guide-invitation', 'accueil-aucun']);
  egal(chercher(c.racine, 'creer-evenement').attrs.class, 'creer-evt sec');
  await c.clic('guide-plus-tard');
  egal(chercher(c.racine, 'guide-invitation'), null); egal(num(c), null);
  await c.clic('nav-menu'); await c.clic('ouvrir-aide'); await c.clic('guide-lancer');
  await geste(c, 1, 'nav-evenements');
});
test('guide : non proposé quand un événement existe', async () => {
  const c = await ouvrir();
  await faire(c, (e) => Ops.creerEvenement(e, { nom: 'Sortie', date_debut: '2027-01-09' }));
  await c.clic('nav-accueil');
  egal(chercher(c.racine, 'guide-invitation'), null);
});
test('guide : les dix-sept gestes, en touchant à chaque fois l’élément surligné', async () => {
  const c = await ouvrir();
  await c.clic('guide-commencer');
  await c.clic(await geste(c, 1, 'nav-evenements'));
  await c.clic(await geste(c, 2, 'nouvel-evenement'));
  await geste(c, 3, 'evt-nom'); await ecrire(c, 'evt-nom', 'Essai 1');
  await geste(c, 4, 'evt-date-debut'); await ecrire(c, 'evt-date-debut', '2027-01-09', 'change');
  await geste(c, 5, 'evt-sports-rubrique');
  const s = chercher(c.racine, 'evt-sport-trail'); s.checked = true; await s.declencher('change'); await attendre();
  await c.clic(await geste(c, 6, 'valider-evenement'));
  await c.clic(await geste(c, 7, 'onglet-evt-checklists'));
  await c.clic(await geste(c, 8, 'cl-ajouter-article'));
  await geste(c, 9, 'article-recherche'); await ecrire(c, 'article-recherche', 'gourde');
  await c.clic(await geste(c, 10));
  await geste(c, 11, 'article-recherche'); await ecrire(c, 'article-recherche', 'bonnet');
  await c.clic(await geste(c, 12));
  await c.clic(await geste(c, 13, 'article-termine'));
  await c.clic(await geste(c, 14, 'cl-vue-preparation'));
  await c.clic(await geste(c, 15, 'hors-plier'));
  await c.clic(await geste(c, 16));
  await c.clic(await geste(c, 17));
  await c.ui.actualiserGuide();
  egal(num(c), 'Parcours 1 terminé'); egal(marques(c.racine), []);
  const noms = seul(c, 'checklist_besoins').map((b) => bibliotheque.articles.find((a) => a.id === b.ref.id).nom).sort();
  egal(noms, ['Bonnet', 'Gourde']);
  await c.clic('guide-terminer'); egal(num(c), null);
  await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  egal(chercher(c.racine, 'guide-lancer').textContent, 'Recommencer', 'toujours relançable');
  await c.clic('guide-lancer'); await geste(c, 1, 'nav-evenements');
});
test('guide : un appui ailleurs ne bloque rien, le halo ramène ; « Quitter » éteint tout', async () => {
  const c = await ouvrir();
  await faire(c, (e) => Ops.creerEvenement(e, { nom: 'Ancien', date_debut: '2027-01-09' })); // antérieur au guide : ne compte pas
  await c.clic('nav-menu'); await c.clic('ouvrir-aide'); await c.clic('guide-lancer');
  await c.clic('nav-evenements'); await c.clic('nouvel-evenement');
  await ecrire(c, 'evt-nom', 'Brouillon');
  await c.clic('nav-inventaire');
  await geste(c, 3, 'continuer-evenement');
  await c.clic('continuer-evenement'); await geste(c, 3, 'evt-nom');
  await c.clic('guide-quitter');
  egal(num(c), null); egal(marques(c.racine), []);
});

test('aide « ? » : s’ouvre par-dessus l’écran sans toucher à la saisie, puis se ferme', async () => {
  const c = await ouvrir();
  await c.clic('nav-evenements'); await c.clic('nouvel-evenement');
  const nom = chercher(c.racine, 'evt-nom'); nom.value = 'Saisie en cours';
  await c.clic('aide-rapide');
  vrai(chercher(c.racine, 'aide-volet')); vrai(chercher(c.racine, 'aide-sujet-profils'));
  await c.clic('retour-aide');
  egal(chercher(c.racine, 'aide-volet'), null);
  vrai(chercher(c.racine, 'evt-nom') === nom, 'le formulaire n’est pas redessiné');
  egal(nom.value, 'Saisie en cours');
});
test('aide « ? » : le guide se lance depuis le volet ; pas de bouton sur la page Aide', async () => {
  const c = await ouvrir();
  await c.clic('nav-inventaire'); await c.clic('aide-rapide'); await c.clic('guide-lancer');
  egal(chercher(c.racine, 'aide-volet'), null);
  egal(c.ui.S.route, 'accueil');
  await geste(c, 1, 'nav-evenements');
  await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  egal(chercher(c.racine, 'aide-rapide'), null);
});

test('guide : un contenant ajouté ne compte pas comme article et ne bloque pas le parcours', async () => {
  const c = await ouvrir();
  await c.clic('guide-commencer'); await c.clic('nav-evenements'); await c.clic('nouvel-evenement');
  await ecrire(c, 'evt-nom', 'Essai 1'); await ecrire(c, 'evt-date-debut', '2027-01-09', 'change');
  const sport = chercher(c.racine, 'evt-sport-trail'); sport.checked = true; await sport.declencher('change'); await attendre();
  await c.clic('valider-evenement'); await c.clic('onglet-evt-checklists'); await c.clic('cl-ajouter-article');
  const premier = async (mot) => {
    await ecrire(c, 'article-recherche', mot);
    const ids = []; (function lire(n) { if (n.attrs && String(n.attrs['data-id'] || '').startsWith('article-ajouter-')) ids.push(n.attrs['data-id']); for (const e of n.enfants || []) if (e.attrs) lire(e); })(c.racine);
    await c.clic(ids[0]); await c.ui.actualiserGuide();
  };
  await premier('gourde'); await premier('sac de voyage');
  egal(num(c), 'Parcours 1 · 11 sur 17');
  vrai(chercher(c.racine, 'guide-texte').textContent.startsWith('Un contenant ne se coche pas.'));
  await premier('bonnet');
  await geste(c, 13, 'article-termine'); await c.clic('article-termine');
  await c.clic('cl-vue-preparation'); await c.clic('hors-plier');
  await c.clic(await geste(c, 16)); await c.clic(await geste(c, 17));
  await c.ui.actualiserGuide();
  egal(num(c), 'Parcours 1 terminé');
});
