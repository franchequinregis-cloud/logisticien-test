// Guide et aide (4g-0.73) : page Menu > « Aide » et guide pas à pas (4g-0.74).
import { test, egal, vrai } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { monter } from '../ui/app-ui.js';
import { executer } from '../src/session.js';
import * as Ops from '../src/operations.js';
import { RUBRIQUES } from '../ui/aide-ui.js';
import { reinitialiserIds } from '../src/ids.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';

const donnees = { bib: bibliotheque, references: modelesReference.modeles, sports: sports.sports };
async function ouvrir() {
  reinitialiserIds();
  const c = { racine: nouvelleRacine(), db: new DbMemoire() };
  c.ui = monter(c.racine, fauxDocument(), { db: c.db, donnees, version: 't', nomBase: 'b', outils: { aujourdhui: () => '2026-12-31', dureeAppuiLong: 15 } });
  await c.ui.demarrer(); await attendre();
  c.clic = async (id) => { const n = chercher(c.racine, id); vrai(n, 'introuvable : ' + id); await n.cliquer(); await attendre(); };
  chercher(c.racine, 'nom-profil').value = 'Régis'; await c.clic('creer-profil');
  return c;
}

const TOUTES = RUBRIQUES.flatMap((r) => r.fiches);
const taper = async (c, v) => { const n = chercher(c.racine, 'aide-recherche'); n.value = v; await n.declencher('input'); };
const vue = (c, id) => !chercher(c.racine, id).hidden;
const visibles = (c) => RUBRIQUES.flatMap((r) => r.fiches.filter((f) => vue(c, 'aide-rubrique-' + r.id) && vue(c, 'aide-fiche-' + f.id))).map((f) => f.id);

test('aide : des fiches complètes, identifiants distincts', () => {
  egal(TOUTES.length, 87);
  egal(new Set(TOUTES.map((f) => f.id)).size, TOUTES.length);
  for (const f of TOUTES) vrai(f.titre && f.mots && f.texte.length > 0, f.id);
});
const ouvertes = (c) => [...RUBRIQUES.map((r) => 'aide-rubrique-' + r.id), ...TOUTES.map((f) => 'aide-fiche-' + f.id)].filter((id) => chercher(c.racine, id).hasAttribute('open'));
const deplier = (c, id) => chercher(c.racine, id).setAttribute('open', '');

test('aide : Menu > « Ouvrir l’aide » montre principes, guide et rubriques repliés, puis retour au Menu', async () => {
  const c = await ouvrir();
  await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  for (const id of ['aide-principes', 'aide-guide']) vrai(!chercher(c.racine, id).hasAttribute('open'), id);
  vrai(chercher(chercher(c.racine, 'aide-guide'), 'guide-lancer'), 'le guide est dans le bloc replié');
  egal(ouvertes(c), []);
  for (const id of ['aide-aucun', 'aide-compte', 'aide-voir-principes']) vrai(chercher(c.racine, id).hidden, id);
  await c.clic('retour-aide');
  vrai(chercher(c.racine, 'carte-aide'));
  await c.clic('ouvrir-aide'); await c.clic('nav-accueil'); await c.clic('nav-menu');
  vrai(chercher(c.racine, 'carte-aide'), 'le Menu revient sur sa page principale');
});
test('aide : la recherche ignore accents et casse, exige tous les mots, ouvre les rubriques trouvées', async () => {
  const c = await ouvrir();
  await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  await taper(c, 'CLOTURER evenement'); vrai(visibles(c).includes('cloturer-l-evenement'));
  await taper(c, 'whatsapp'); egal(visibles(c), ['partager-ce-modele']); egal(ouvertes(c), ['aide-rubrique-r6']);
  egal(chercher(c.racine, 'aide-compte').textContent, '1 résultat dans 1 rubrique');
  await taper(c, 'sac'); egal(chercher(c.racine, 'aide-compte').textContent, '16 résultats dans 6 rubriques'); egal(ouvertes(c).length, 6);
  await taper(c, 'whatsapp gourde'); egal(visibles(c), []); vrai(vue(c, 'aide-aucun')); egal(ouvertes(c), []);
  await taper(c, 'l’aide'); vrai(visibles(c).includes('ouvrir-l-aide'));
  await taper(c, 'z'); egal(visibles(c).length, TOUTES.length); egal(ouvertes(c), []);
});
test('aide : un mot des grands principes propose « Voir aussi », qui les déplie', async () => {
  const c = await ouvrir();
  await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  await taper(c, 'confidentialité'); egal(visibles(c), []); vrai(vue(c, 'aide-voir-principes')); vrai(!vue(c, 'aide-aucun')); vrai(!vue(c, 'aide-compte'));
  await c.clic('aide-voir-principes'); vrai(chercher(c.racine, 'aide-principes').hasAttribute('open'));
});
test('aide : « × » referme tout, une fiche dépliée ne se rouvre pas (retour wz)', async () => {
  const c = await ouvrir();
  await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  await taper(c, 'sac'); deplier(c, 'aide-fiche-articles-contenants');
  await c.clic('aide-recherche-effacer'); egal(ouvertes(c), []); egal(visibles(c).length, TOUTES.length);
  await taper(c, 'sac'); vrai(!chercher(c.racine, 'aide-fiche-articles-contenants').hasAttribute('open'));
  deplier(c, 'aide-fiche-articles-contenants'); await taper(c, ''); egal(ouvertes(c), []);
  deplier(c, 'aide-rubrique-r1'); await taper(c, 'a'); egal(ouvertes(c), ['aide-rubrique-r1'], 'une seule lettre ne referme rien');
});
test('aide : la recherche repart vide à chaque ouverture (Menu et « ? »)', async () => {
  const c = await ouvrir();
  await c.clic('nav-menu'); await c.clic('ouvrir-aide'); await taper(c, 'sac'); await c.clic('retour-aide');
  await c.clic('ouvrir-aide'); egal(chercher(c.racine, 'aide-recherche').value, ''); egal(visibles(c).length, TOUTES.length);
  await taper(c, 'sac'); await c.clic('nav-accueil'); await c.clic('aide-rapide');
  egal(chercher(c.racine, 'aide-recherche').value || '', ''); egal(visibles(c).length, TOUTES.length);
});
const faire = async (c, op) => { const r = await executer(c.db, c.ui.S.etat, op(c.ui.S.etat)); vrai(r.ok, r.message); return r; };
const num = (c) => { const n = chercher(c.racine, 'guide-num'); return n ? n.textContent : null; };
const seul = (c, table) => [...c.ui.S.etat.stores[table].values()];
const marques = (n, l = []) => { if (n.attrs && 'data-guide' in n.attrs) l.push(n.attrs['data-id']); for (const e of n.enfants || []) if (e.attrs) marques(e, l); return l; };
// Le geste demandé : numéro attendu, un seul élément surligné ; c'est toujours l'utilisateur qui le fait.
async function geste(c, n, cible) {
  await c.ui.actualiserGuide();
  egal(num(c), 'Mon premier événement · ' + n + ' sur 17');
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
  egal(num(c), 'Mon premier événement\u00a0: terminé'); egal(marques(c.racine), []);
  const noms = seul(c, 'checklist_besoins').map((b) => bibliotheque.articles.find((a) => a.id === b.ref.id).nom).sort();
  egal(noms, ['Bonnet', 'Gourde']);
  await c.clic('guide-terminer'); egal(num(c), null);
  await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  egal(chercher(c.racine, 'guide-lancer').textContent, '1. Recommencer : Mon premier événement', 'toujours relançable');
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
  vrai(chercher(c.racine, 'aide-volet')); vrai(chercher(c.racine, 'aide-principes'));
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
  egal(num(c), 'Mon premier événement · 11 sur 17');
  vrai(chercher(c.racine, 'guide-texte').textContent.startsWith('C\'est un contenant : il sert à ranger des articles'));
  await premier('bonnet');
  await geste(c, 13, 'article-termine'); await c.clic('article-termine');
  await c.clic('cl-vue-preparation'); await c.clic('hors-plier');
  await c.clic(await geste(c, 16)); await c.clic(await geste(c, 17));
  await c.ui.actualiserGuide();
  egal(num(c), 'Mon premier événement\u00a0: terminé');
});

// Parcours 2 : on n'agit que sur l'élément surligné.
async function geste2(c, n, cible) {
  await c.ui.actualiserGuide();
  egal(num(c), 'Mon modèle · ' + n + ' sur 29');
  const l = marques(c.racine); egal(l.length, 1, 'un seul halo au geste ' + n + ' : ' + l);
  if (cible) egal(l[0].startsWith(cible) ? cible : l[0], cible, 'geste ' + n);
  return l[0];
}
async function parcours2(c, nomModele = 'Mon essai', nomEvt = 'Essai 2') {
  const toucher = async (n, cible) => c.clic(await geste2(c, n, cible));
  const saisir = async (n, cible, v, ev) => ecrire(c, await geste2(c, n, cible), v, ev);
  await toucher(1, 'nav-modeles'); await toucher(2, 'nouveau-modele');
  await saisir(3, 'creation-nom', nomModele); await saisir(4, 'creation-sport', 'trail', 'change');
  await toucher(5, 'creer-modele'); await toucher(6, 'ajouter-article-libre');
  await saisir(7, 'recherche-article', 'gourde'); await toucher(8, 'ajouter-bibliotheque:');
  await saisir(9, 'recherche-article', 'bonnet'); await toucher(10, 'ajouter-bibliotheque:');
  await toucher(11, 'terminer-ajout'); await toucher(12, 'ligne-nom-'); await toucher(13, 'qte-plus-');
  await toucher(14, 'modele-deplacer');
  const caseB = chercher(c.racine, await geste2(c, 15, 'depl-case-')); caseB.checked = true; await caseB.declencher('change'); await attendre();
  await saisir(16, 'depl-destination', '__nouveau', 'change'); await saisir(17, 'depl-nom', 'Vêtements');
  await toucher(18, 'depl-valider'); await toucher(19, 'valider-modele');
  await toucher(20, 'nav-evenements'); await toucher(21, 'nouvel-evenement');
  await saisir(22, 'evt-nom', nomEvt); await saisir(23, 'evt-date-debut', '2027-01-10', 'change');
  await geste2(c, 24, 'evt-sports-rubrique');
  const sport = chercher(c.racine, 'evt-sport-trail'); sport.checked = true; await sport.declencher('change'); await attendre();
  await toucher(25, 'valider-evenement'); await toucher(26, 'onglet-evt-checklists'); await toucher(27, 'cl-ajouter-modele');
  await toucher(28, 'modele-choisir-perso-'); await toucher(29, 'modele-ajouter');
  await c.ui.actualiserGuide(); egal(num(c), 'Mon modèle\u00a0: terminé');
}
test('guide, parcours 2 : les vingt-neuf gestes, puis relançable avec des noms libres', async () => {
  const c = await ouvrir();
  await c.clic('guide-plus-tard'); await c.clic('nav-menu'); await c.clic('ouvrir-aide'); await c.clic('guide-lancer-2');
  await parcours2(c);
  const m = seul(c, 'modeles_perso')[0];
  egal(m.groupes.flatMap((g) => g.lignes).length, 2);
  vrai(m.groupes.some((g) => g.nom === 'Vêtements'));
  egal(seul(c, 'checklist_besoins').length, 2);
  await c.clic('guide-terminer'); await c.clic('nav-menu');
  if (!chercher(c.racine, 'guide-lancer-2')) await c.clic('ouvrir-aide');
  await c.clic('guide-lancer-2');
  await c.clic(await geste2(c, 1, 'nav-modeles'));
  if (chercher(c.racine, 'retour-modeles')) await c.clic(await geste2(c, 1, 'retour-modeles'));
  await c.clic(await geste2(c, 2, 'nouveau-modele'));
  await ecrire(c, 'creation-nom', 'Mon essai'); await c.ui.actualiserGuide();
  vrai(chercher(c.racine, 'guide-texte').textContent.includes('Mon essai 2'), 'nom libre proposé');
});

async function gestesSac(c, K) {
  const g3 = (n, cible) => geste3(c, n + K, cible, 23 + K);
  const toucher = async (n, cible) => c.clic(await g3(n, cible));
  const saisir = async (n, cible, v, ev) => ecrire(c, await g3(n, cible), v, ev);
  await toucher(1, 'nav-inventaire'); if (!K) await toucher(2, 'onglet-contenants'); await toucher(3, 'ouvrir-creation-contenant');
  await saisir(4, 'nom-nouveau-contenant', K ? 'Sac essai 2' : 'Sac essai');
  await g3(5, 'type-nouveau-contenant');
  const type = chercher(c.racine, 'type-nouveau-contenant');
  const option = type.enfants.find((o) => String(o.textContent).includes('Sac de voyage'));
  await ecrire(c, 'type-nouveau-contenant', option.attrs.value, 'change');
  await toucher(6, 'creer-contenant'); await toucher(7, 'nav-evenements'); await toucher(8, 'ouvrir-evenement-');
  await toucher(9, 'onglet-evt-checklists'); await toucher(10, 'prep-ajouter-contenant');
  await toucher(11, 'prep-ajout-choisir-'); await toucher(12, 'prep-ajout-valider'); await toucher(13, 'prep-deplacer');
  await cocher(c, await g3(14, 'sel-')); await cocher(c, await g3(15, 'sel-'));
  const sacId = seul(c, 'checklist_contenants').at(-1).id;
  await saisir(16, 'sel-destination', sacId, 'change'); await toucher(17, 'sel-deplacer');
  await toucher(18, 'coche-'); await toucher(18, 'coche-'); await toucher(19, 'coche-');
  const gourdes = chercher(c.racine, await g3(20, 'coche-'));
  await gourdes.declencher('pointerdown'); await new Promise((r) => setTimeout(r, 60)); await attendre();
  await toucher(21, 'coche-');
  await toucher(22, 'cl-vue-chargement'); await toucher(23, 'charge-contenant-');
}
async function geste3(c, n, cible, total = 23) {
  await c.ui.actualiserGuide();
  egal(num(c), 'Mon sac et le chargement · ' + n + ' sur ' + total);
  const l = marques(c.racine); egal(l.length, 1, 'un seul halo au geste ' + n + ' : ' + l);
  if (cible) egal(l[0].startsWith(cible) ? cible : l[0], cible, 'geste ' + n);
  return l[0];
}
const cocher = async (c, id) => { const n = chercher(c.racine, id); n.checked = true; await n.declencher('change'); await attendre(); };
test('guide, parcours 3 : sans événement d’essai, il renvoie à « Mon modèle »', async () => {
  const c = await ouvrir();
  await c.clic('guide-plus-tard'); await c.clic('nav-menu'); await c.clic('ouvrir-aide'); await c.clic('guide-lancer-3');
  await c.ui.actualiserGuide();
  vrai(chercher(c.racine, 'guide-texte').textContent.includes('Mon modèle'));
  await c.clic('guide-suite'); egal(num(c), 'Mon modèle · 1 sur 29');
});
test('guide, parcours 3 : les vingt-trois gestes après le parcours 2', async () => {
  const c = await ouvrir();
  await c.clic('guide-plus-tard'); await c.clic('nav-menu'); await c.clic('ouvrir-aide'); await c.clic('guide-lancer-2');
  await parcours2(c);
  await c.clic('guide-suite');
  await gestesSac(c, 0);
  await c.ui.actualiserGuide(); egal(num(c), 'Mon sac et le chargement\u00a0: terminé');
  vrai(seul(c, 'checklist_contenants')[0].charge);
  await c.clic('essai-effacer'); await c.ui.actualiserGuide();
  vrai(chercher(c.racine, 'essai-confirm').textContent.includes('Sac : Sac essai'));
  await c.clic('essai-confirmer'); await attendre(); await c.ui.actualiserGuide();
  for (const t of ['evenements', 'modeles_perso', 'contenants', 'checklist_placements']) egal(seul(c, t).length, 0);
  egal(chercher(c.racine, 'guide-texte').textContent, '3 éléments d\'essai supprimés.');
});

test('guide : « Effacer l’essai » supprime ce que le guide a fait créer, sauf ce qu’on décoche', async () => {
  const c = await ouvrir();
  await c.clic('guide-plus-tard'); await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  vrai(!chercher(c.racine, 'essai-effacer'), 'rien à effacer sur un profil neuf');
  await c.clic('guide-lancer-2'); await parcours2(c);
  await c.clic('guide-terminer'); await c.clic('nav-menu'); await c.clic('ouvrir-aide');
  await c.clic('essai-effacer');
  const lignes = () => chercher(c.racine, 'essai-confirm').textContent;
  vrai(lignes().includes('Événement : Essai 2') && lignes().includes('Modèle : Mon essai'), lignes());
  await c.clic('essai-annuler'); egal(seul(c, 'evenements').length, 1);
  await c.clic('essai-effacer');
  const garde = chercher(c.racine, 'essai-choix-' + seul(c, 'modeles_perso')[0].id);
  garde.checked = false; await garde.declencher('change');
  await c.clic('essai-confirmer'); await attendre(); await c.ui.actualiserGuide();
  egal(seul(c, 'evenements').length, 0); egal(seul(c, 'checklists').length, 0); egal(seul(c, 'modeles_perso').length, 1);
  egal(chercher(c.racine, 'guide-texte').textContent, '1 élément d’essai supprimé.'.replace('’', '\''));
});

test('guide, parcours 3 relancé : sans événement neuf, il en fait créer un avec le modèle d’essai', async () => {
  const c = await ouvrir();
  await c.clic('guide-plus-tard'); await c.clic('nav-menu'); await c.clic('ouvrir-aide'); await c.clic('guide-lancer-2');
  await parcours2(c); await c.clic('guide-suite'); await gestesSac(c, 0);
  await c.clic('guide-terminer'); await c.clic('nav-menu'); await c.clic('ouvrir-aide'); await c.clic('guide-lancer-3');
  const g = async (n) => geste3(c, n, null, 33);
  const toucher = async (n) => c.clic(await g(n));
  let n = 1;
  await c.ui.actualiserGuide();
  // liste des événements, puis création
  if (marques(c.racine)[0] === 'nav-evenements') await toucher(1);
  if (marques(c.racine)[0] === 'retour-evenements') { await toucher(1); await c.ui.actualiserGuide(); }
  await toucher(2);
  await ecrire(c, await g(3), 'Essai 3');
  await ecrire(c, await g(4), '2027-01-10', 'change');
  await g(5);
  const sport = chercher(c.racine, 'evt-sport-trail'); sport.checked = true; await sport.declencher('change'); await attendre();
  await toucher(6); await toucher(7); await toucher(8); await toucher(9); await toucher(10);
  await c.ui.actualiserGuide(); egal(num(c), 'Mon sac et le chargement · 11 sur 33');
  await gestesSac(c, 10);
  await c.ui.actualiserGuide(); egal(num(c), 'Mon sac et le chargement\u00a0: terminé');
  egal(seul(c, 'evenements').length, 2); egal(seul(c, 'contenants').length, 2);
  await c.clic('essai-effacer'); await c.clic('essai-confirmer'); await attendre(); await c.ui.actualiserGuide();
  for (const table of ['evenements', 'modeles_perso', 'contenants']) egal(seul(c, table).length, 0);
});
