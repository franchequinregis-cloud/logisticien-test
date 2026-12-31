// 4g-0.31 : « Nouveau modèle » avec « Partir de » (vide ou un de mes modèles ; les références en sont retirées en 4g-0.32). Faux navigateur.
import { existsSync } from 'node:fs';
import { test, egal, vrai } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { monter } from '../ui/app-ui.js';
import { executer } from '../src/session.js';
import * as M from '../src/modeles.js';
import { reinitialiserIds } from '../src/ids.js';
import { TAILLE_MAX_PHOTOS_PROFIL } from '../src/constantes.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';

const REFS = modelesReference.modeles;
const donnees = { bib: bibliotheque, references: REFS, sports: sports.sports };

async function lancer() {
  reinitialiserIds();
  const racine = nouvelleRacine(); const db = new DbMemoire();
  const ui = monter(racine, fauxDocument(), { db, donnees, version: 't', nomBase: 'b', outils: { urlFichier: () => 'blob:x', libererUrl: () => {} } });
  await ui.demarrer(); await attendre();
  await saisir(racine, 'nom-profil', 'Test'); await clic(racine, 'creer-profil'); await clic(racine, 'nav-modeles');
  return { racine, ui, db };
}
const clic = async (r, id) => { const n = chercher(r, id); vrai(n, 'introuvable : ' + id); await n.cliquer(); await attendre(); };
const optionsDepart = (r) => { const res = []; const voir = (n, groupe) => { for (const e of n.enfants || []) { if (!e.attrs) continue; if ('src' in e.attrs || e.tagName === 'LEGEND' || e.tag === 'legend') continue; if ('label' in e.attrs) voir(e, e.attrs.label); else res.push([groupe, e.attrs.value, e.textContent]); } }; voir(chercher(r, 'creation-depart'), ''); return res; };
const saisir = async (r, id, v, ev = 'input') => { const n = chercher(r, id); vrai(n, 'introuvable : ' + id); n.value = v; await n.declencher(ev); await attendre(); };
const texte = (r, id) => { const n = chercher(r, id); vrai(n, 'introuvable : ' + id); return n.textContent; };
const partirDe = (r, v) => saisir(r, 'creation-depart', v, 'change');
const champs = (ui) => [ui.S.mod.creation.nom, ui.S.mod.creation.sport_id, ui.S.mod.creation.description];
const mesModeles = (ui) => ui.S.etat.lister('modeles_perso');
const contenu = (m) => m.groupes.map((g) => [g.nom, !!g.hors_groupe, g.lignes.map((l) => [(l.ref || {}).id || l.article_id, l.quantite, l.statut, l.note || null])]);
async function ecrire(l, fabrique) { const r = await executer(l.db, l.ui.S.etat, fabrique(l.ui.S.etat)); vrai(r.ok, r.message); return r; }
// Un modèle personnel « Sortie » avec un groupe, une ligne hors groupe, une note, favori et photo.
async function modelePerso(l, { octets = new Uint8Array([1, 2, 3]).buffer, nom = 'Sortie' } = {}) {
  const { id } = await ecrire(l, (e) => M.creerModele(e, { nom, sport_id: 'trail', description: 'Mes sorties', sports: sports.sports }));
  const b = M.brouillonDe(l.ui.S.etat.lire('modeles_perso', id));
  const a = bibliotheque.articles.filter((x) => !x.retire && !x.peut_etre_contenant);
  const g = M.ajouterGroupe(b, { nom: 'Vêtements' });
  M.ajouterLigne(l.ui.S.etat, b, { groupe_id: g.groupe_id, ref: { source: 'bibliotheque', id: a[0].id }, quantite: 3, statut: 'Facultatif', note: 'les bleus' });
  M.ajouterLigne(l.ui.S.etat, b, { ref: { source: 'bibliotheque', id: a[1].id } });
  await ecrire(l, (e) => M.enregistrerModele(e, { id, brouillon: b, sports: sports.sports, photo: octets }));
  await ecrire(l, (e) => M.definirFavoriPerso(e, { id, favori: true }));
  await clic(l.racine, 'nav-inventaire'); await clic(l.racine, 'nav-modeles');
  return id;
}

test('partir de : « Un modèle vide » puis mes modèles rangés par sport ; aucune référence ; la phrase renvoie vers elles', async () => {
  const l = await lancer();
  await clic(l.racine, 'nouveau-modele');
  egal(optionsDepart(l.racine), [['', '', 'Un modèle vide']]);
  vrai(texte(l.racine, 'creation-vers-references').includes('Copier dans Mes modèles'));
  await clic(l.racine, 'annuler-creation-modele');
  const b = await ecrire(l, (e) => M.creerModele(e, { nom: 'Zèbre', sport_id: 'trail', sports: sports.sports }));
  const a = await ecrire(l, (e) => M.creerModele(e, { nom: 'Match', sport_id: 'football', sports: sports.sports }));
  const c = await ecrire(l, (e) => M.creerModele(e, { nom: 'Abeille', sport_id: 'trail', sports: sports.sports }));
  await clic(l.racine, 'nouveau-modele');
  egal(l.ui.S.mod.creation.depart, '');
  vrai(texte(l.racine, 'creation-aide').includes('sont facultatifs'));
  const nom = (id) => sports.sports.find((x) => x.id === id).nom;
  const ordre = sports.sports.map((x) => x.id).filter((x) => x === 'trail' || x === 'football');
  const trail = [[nom('trail'), c.id, 'Abeille'], [nom('trail'), b.id, 'Zèbre']]; const foot = [[nom('football'), a.id, 'Match']];
  egal(optionsDepart(l.racine), [['', '', 'Un modèle vide'], ...ordre.flatMap((x) => (x === 'trail' ? trail : foot))]);
});

test('partir de un de mes modèles : groupes, quantités, notes et photo copiés ; pas le favori ; l\'original ne change pas', async () => {
  const l = await lancer();
  const id = await modelePerso(l);
  const original = l.ui.S.etat.lire('modeles_perso', id);
  const avant = JSON.stringify(original);
  await clic(l.racine, 'nouveau-modele');
  await partirDe(l.racine, id);
  egal(champs(l.ui), ['Copie de Sortie', 'trail', 'Mes sorties']);
  await clic(l.racine, 'creer-modele');
  const c = mesModeles(l.ui).find((m) => m.id !== id);
  egal([c.nom, c.origine, c.copie_de, c.favori], ['Copie de Sortie', 'copie_perso', id, false]);
  egal(contenu(c), contenu(original));
  vrai(c.groupes[0].id !== original.groupes[0].id && c.groupes[0].lignes[0].id !== original.groupes[0].lignes[0].id, 'nouveaux identifiants');
  vrai(c.photo_id && c.photo_id !== original.photo_id, 'photo à soi');
  const p = await l.db.lirePhoto(l.ui.S.etat.profilId, c.photo_id);
  egal([...new Uint8Array(p.octets)], [1, 2, 3]);
  egal(JSON.stringify(l.ui.S.etat.lire('modeles_perso', id)), avant);
  await ecrire(l, (e) => M.supprimerModele(e, { id }));
  vrai(await l.db.lirePhoto(l.ui.S.etat.profilId, c.photo_id), 'la photo de la copie reste');
});

test('copie : « Copie de X », sans le répéter ; (2) puis (3) si le nom est pris ; longueur respectée', async () => {
  const l = await lancer();
  const nom = (n) => M.nomDeCopie(l.ui.S.etat, n);
  egal([nom('Sortie'), nom('Sortie (2)'), nom('Stage (2026)'), nom('Copie de Sortie'), nom('copie de Copie de Sortie (3)')],
    ['Copie de Sortie', 'Copie de Sortie (2)', 'Copie de Stage (2026)', 'Copie de Sortie', 'Copie de Sortie']);
  await ecrire(l, (e) => M.creerModele(e, { nom: 'Copie de Sortie', sport_id: 'trail', sports: sports.sports }));
  egal([nom('Sortie'), nom('Copie de Sortie')], ['Copie de Sortie (2)', 'Copie de Sortie (2)']);
  await ecrire(l, (e) => M.creerModele(e, { nom: 'copie de sortie (2)', sport_id: 'trail', sports: sports.sports }));
  egal([nom('Sortie'), nom('Copie de Sortie (2)')], ['Copie de Sortie (3)', 'Copie de Sortie (3)']);
  const long = nom('x'.repeat(400));
  vrai(long.startsWith('Copie de x'), long);
  await ecrire(l, (e) => M.creerModele(e, { nom: long, sport_id: 'trail', sports: sports.sports }));
  const suivant = nom('x'.repeat(400)); egal(suivant, long + ' (2)');
  await ecrire(l, (e) => M.creerModele(e, { nom: suivant, sport_id: 'trail', sports: sports.sports }));
});

test('partir de : ce qui est saisi à la main reste ; revenir à « vide » retire ce qui avait été prérempli', async () => {
  const l = await lancer();
  const { id: trailId } = await ecrire(l, (e) => M.creerModele(e, { nom: 'T', sport_id: 'trail', sports: sports.sports }));
  const { id: footId } = await ecrire(l, (e) => M.creerModele(e, { nom: 'F', sport_id: 'football', sports: sports.sports }));
  await clic(l.racine, 'nouveau-modele');
  await saisir(l.racine, 'creation-nom', 'Mon nom à moi');
  await partirDe(l.racine, trailId);
  egal(champs(l.ui).slice(0, 2), ['Mon nom à moi', 'trail']);
  await partirDe(l.racine, footId);
  egal(champs(l.ui).slice(0, 2), ['Mon nom à moi', 'football']);
  await partirDe(l.racine, '');
  egal(champs(l.ui), ['Mon nom à moi', '', '']);
  vrai(chercher(l.racine, 'creation-aide'));
});

test('partir de : nom déjà pris ou photos pleines = refus affiché, rien de créé, on peut réessayer', async () => {
  const l = await lancer();
  const id = await modelePerso(l, { octets: new Uint8Array(200000).buffer });
  await clic(l.racine, 'nouveau-modele'); await partirDe(l.racine, id);
  await saisir(l.racine, 'creation-nom', 'SORTIE');
  await clic(l.racine, 'creer-modele');
  vrai(texte(l.racine, 'erreur-creation-modele').includes('déjà'));
  await saisir(l.racine, 'creation-nom', 'Nouvelle');
  const m = l.ui.S.etat.lire('modeles_perso', id); const taille = m.photo_taille;
  m.photo_taille = TAILLE_MAX_PHOTOS_PROFIL - 100;
  await clic(l.racine, 'creer-modele');
  vrai(texte(l.racine, 'erreur-creation-modele').includes('photos'));
  egal(mesModeles(l.ui).length, 1);
  egal((await l.db.lirePhotos(l.ui.S.etat.profilId)).length, 1);
  m.photo_taille = taille;
  await clic(l.racine, 'creer-modele');
  egal(mesModeles(l.ui).length, 2);
});

test('partir de : photo d\'origine illisible = la copie est créée sans photo, et c\'est dit', async () => {
  const l = await lancer();
  const id = await modelePerso(l);
  l.db.lirePhoto = async () => null;
  await clic(l.racine, 'nouveau-modele'); await partirDe(l.racine, id);
  await clic(l.racine, 'creer-modele');
  egal(mesModeles(l.ui).length, 2);
  egal(mesModeles(l.ui).find((m) => m.id !== id).photo_id, undefined);
  vrai(texte(l.racine, 'message-modeles').includes('pas pu être copiée'));
});

test('partir de : deux appuis rapprochés sur « Créer le modèle » ne créent qu\'un modèle', async () => {
  const l = await lancer();
  const id = await modelePerso(l);
  await clic(l.racine, 'nouveau-modele'); await partirDe(l.racine, id);
  const b = chercher(l.racine, 'creer-modele');
  await Promise.all([b.cliquer(), b.cliquer()]); await attendre(); await attendre();
  egal(mesModeles(l.ui).length, 2);
  vrai(!chercher(l.racine, 'erreur-creation-modele'));
});

test('4g-0.40 partir de : chaque sport a son intertitre avec pictogramme, et le fichier existe', async () => {
  const l = await lancer();
  for (const sp of sports.sports) await ecrire(l, (e) => M.creerModele(e, { nom: 'M ' + sp.id, sport_id: sp.id, sports: sports.sports }));
  await clic(l.racine, 'nouveau-modele');
  const groupes = chercher(l.racine, 'creation-depart').enfants.filter((e) => e.attrs && 'label' in e.attrs);
  egal(groupes.length, sports.sports.length);
  for (const sp of sports.sports) {
    const g = groupes.find((x) => x.attrs.label === sp.nom);
    const legende = g.enfants[0];
    egal(legende.textContent, sp.nom);
    egal(legende.enfants[0].attrs.src, './images/sport/' + sp.id + '.png');
    vrai(existsSync(new URL('../images/sport/' + sp.id + '.png', import.meta.url)), 'image manquante : ' + sp.id);
  }
});
