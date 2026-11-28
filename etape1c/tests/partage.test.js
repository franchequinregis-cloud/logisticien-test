import { test, vrai, egal } from './harnais.js';
import { etatNeuf, ok } from './fabrique.js';
import * as Op from '../src/operations.js';
import * as Pa from '../src/partage.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';

const S = sports.sports;
const velo = () => modelesReference.modeles[0];
const nbLignes = (m) => m.groupes.reduce((n, g) => n + g.lignes.length, 0);
const refusAvec = (r, code) => vrai(!r.ok && r.code === code, 'attendu ' + code + ', obtenu ' + JSON.stringify(r).slice(0, 300));
const texteDe = (etat, m) => Pa.exporterModele(etat, m, { bibliothequeVersion: bibliotheque.version });
function modifier(texte, f) { const o = JSON.parse(texte); f(o); return JSON.stringify(o); }

test('partage : un modèle de référence exporté puis importé devient une copie personnelle indépendante', () => {
  const etat = etatNeuf();
  const texte = texteDe(etat, velo());
  const r = ok(etat, Pa.importerModele(etat, texte, { sports: S, recuLe: '2026-11-28T10:00:00.000Z' }));
  const m = etat.lire('modeles_perso', r.modele_id);
  egal(m.origine, 'importe'); egal(m.nom, velo().nom); egal(m.favori, false); egal(m.recu_le, '2026-11-28T10:00:00.000Z');
  egal(nbLignes(m), nbLignes(velo()));
  vrai(m.id !== velo().id && m.profil_id === 'p1');
  vrai(m.groupes[0].lignes[0].ref.source === 'bibliotheque');
  vrai(velo().groupes[0].lignes[0].article_id, 'le modèle de référence n\'est pas modifié');
});
test('partage : le texte ne contient ni inventaire ni nom d\'expéditeur ni photo', () => {
  const etat = etatNeuf();
  const o = JSON.parse(texteDe(etat, velo()));
  egal(Object.keys(o).sort(), ['articles_perso', 'bibliotheque_version', 'format', 'modele', 'schema_version']);
});
test('partage : un nom déjà pris reçoit (2), puis (3)', () => {
  const etat = etatNeuf();
  const t = texteDe(etat, velo());
  const a = ok(etat, Pa.importerModele(etat, t, { sports: S }));
  const b = ok(etat, Pa.importerModele(etat, t, { sports: S }));
  const c = ok(etat, Pa.importerModele(etat, t, { sports: S }));
  egal([a, b, c].map((r) => etat.lire('modeles_perso', r.modele_id).nom), ['Vélo de route', 'Vélo de route (2)', 'Vélo de route (3)']);
});
test('partage : le modèle importé s\'utilise dans une check-list (lignes en double conservées)', () => {
  const etat = etatNeuf();
  const m0 = JSON.parse(JSON.stringify(velo()));
  m0.groupes[0].lignes.push({ id: 'dup', article_id: m0.groupes[0].lignes[0].article_id, quantite: 1, statut: 'Facultatif', note: 'rechange' });
  const r = ok(etat, Pa.importerModele(etat, texteDe(etat, m0), { sports: S }));
  const m = etat.lire('modeles_perso', r.modele_id);
  egal(nbLignes(m), nbLignes(m0));
  const ev = ok(etat, Op.creerEvenement(etat, { nom: 'E', date_debut: '2026-12-01' }));
  const c = ok(etat, Op.composerDepuisModele(etat, { checklist_id: ev.checklist_id, modele: m }));
  egal(c.ajoutes, nbLignes(m0));
});
test('partage : article de bibliothèque inconnu -> refus complet, rien n\'est créé', () => {
  const etat = etatNeuf();
  const t = modifier(texteDe(etat, velo()), (o) => { o.modele.groupes[0].lignes[0].article.id = 'ZZZ-999'; o.modele.groupes[0].lignes[1].article.id = 'ZZZ-998'; });
  const r = Pa.importerModele(etat, t, { sports: S });
  refusAvec(r, 'ARTICLES_MANQUANTS'); egal(r.manquants, ['ZZZ-999', 'ZZZ-998']);
  vrai(/ZZZ-999/.test(r.message));
  egal(etat.lister('modeles_perso').length, 0);
});
test('partage : plus de 1 Mo -> refus', () => {
  const etat = etatNeuf();
  const t = modifier(texteDe(etat, velo()), (o) => { o.modele.description = 'x'.repeat(1100000); });
  refusAvec(Pa.analyserImport(t, etat, { sports: S }), 'TROP_GROS');
});
test('partage : fichier vide, JSON illisible, mauvais format, version trop récente', () => {
  const etat = etatNeuf();
  refusAvec(Pa.analyserImport('', etat), 'FICHIER_VIDE');
  refusAvec(Pa.analyserImport('pas du json', etat), 'JSON_INVALIDE');
  refusAvec(Pa.analyserImport('{"format":"autre"}', etat), 'FORMAT_INCONNU');
  refusAvec(Pa.analyserImport(modifier(texteDe(etat, velo()), (o) => { o.schema_version = 5; }), etat), 'VERSION_TROP_RECENTE');
});
test('partage : valeurs invalides refusées (quantité, statut, structure)', () => {
  const etat = etatNeuf();
  const t = texteDe(etat, velo());
  refusAvec(Pa.analyserImport(modifier(t, (o) => { o.modele.groupes[0].lignes[0].quantite = 0; }), etat, { sports: S }), 'STRUCTURE_INVALIDE');
  refusAvec(Pa.analyserImport(modifier(t, (o) => { o.modele.groupes[0].lignes[0].quantite = 1.5; }), etat, { sports: S }), 'STRUCTURE_INVALIDE');
  refusAvec(Pa.analyserImport(modifier(t, (o) => { o.modele.groupes[0].lignes[0].statut = 'Obligatoire'; }), etat, { sports: S }), 'STRUCTURE_INVALIDE');
  refusAvec(Pa.analyserImport(modifier(t, (o) => { o.modele.nom = '   '; }), etat, { sports: S }), 'STRUCTURE_INVALIDE');
  refusAvec(Pa.analyserImport(modifier(t, (o) => { o.modele.groupes = 'non'; }), etat, { sports: S }), 'STRUCTURE_INVALIDE');
});
test('partage : sport inconnu -> « Autre / multisports » avec avertissement', () => {
  const etat = etatNeuf();
  const a = Pa.analyserImport(modifier(texteDe(etat, velo()), (o) => { o.modele.sport_id = 'curling'; }), etat, { sports: S });
  vrai(a.ok); egal(a.apercu.sport_id, 'multisports'); vrai(a.apercu.avertissements.length === 1);
});
test('partage : articles perso embarqués, créés s\'ils sont absents puis réutilisés ensuite', () => {
  const emetteur = etatNeuf();
  emetteur.stores.articles_perso.set('px', { id: 'px', profil_id: 'p1', nom: 'Sac Reebok bleu marine', categorie: 'Sacs et contenants', type: 'Réutilisable', unite: 'unité', description: null });
  const m = { id: 'mp', nom: 'Perso', sport_id: 'football', description: 'd', groupes: [{ id: 'g', nom: 'Sacs', ordre: 1, lignes: [{ id: 'l', ref: { source: 'perso', id: 'px' }, quantite: 1, statut: 'Indispensable', note: null }] }] };
  const t = Pa.exporterModele(emetteur, m, { bibliothequeVersion: 'v' });
  const dest = etatNeuf();
  const a = Pa.analyserImport(t, dest, { sports: S });
  egal(a.apercu.articles_perso_crees, ['Sac Reebok bleu marine']);
  const r1 = ok(dest, Pa.importerModele(dest, t, { sports: S }));
  egal(dest.lister('articles_perso').length, 1);
  const idLocal = dest.lister('articles_perso')[0].id;
  vrai(idLocal !== 'px', 'nouvel identifiant local');
  egal(dest.lire('modeles_perso', r1.modele_id).groupes[0].lignes[0].ref, { source: 'perso', id: idLocal });
  const r2 = ok(dest, Pa.importerModele(dest, t, { sports: S }));
  egal(dest.lister('articles_perso').length, 1); // réutilisé, pas dupliqué
  egal(dest.lire('modeles_perso', r2.modele_id).groupes[0].lignes[0].ref.id, idLocal);
});
test('partage : un article perso embarqué identique à une fiche de bibliothèque la réutilise', () => {
  const art = bibliotheque.articles.find((a) => !a.retire && !a.peut_etre_contenant);
  const emetteur = etatNeuf();
  emetteur.stores.articles_perso.set('px', { id: 'px', profil_id: 'p1', nom: art.nom.toUpperCase(), categorie: 'Autre', type: art.type, unite: art.unite });
  const m = { id: 'mp', nom: 'P', sport_id: null, description: '', groupes: [{ id: 'g', nom: 'G', ordre: 1, lignes: [{ id: 'l', ref: { source: 'perso', id: 'px' }, quantite: 2, statut: 'Facultatif' }] }] };
  const dest = etatNeuf();
  const r = ok(dest, Pa.importerModele(dest, Pa.exporterModele(emetteur, m), { sports: S }));
  egal(dest.lister('articles_perso').length, 0);
  egal(dest.lire('modeles_perso', r.modele_id).groupes[0].lignes[0].ref, { source: 'bibliotheque', id: art.id });
});
test('partage : le contenu du fichier n\'est jamais exécuté ni ne pollue les objets (__proto__)', () => {
  const etat = etatNeuf();
  const t = texteDe(etat, velo()).replace('"modele":{', '"modele":{"__proto__":{"pollue":1},"constructor":{"x":1},');
  const a = Pa.analyserImport(t, etat, { sports: S });
  vrai(a.ok || a.code); vrai(({}).pollue === undefined, 'prototype pollué');
  const r = ok(etat, Pa.importerModele(etat, t, { sports: S }));
  vrai(etat.lire('modeles_perso', r.modele_id).pollue === undefined);
});
test('partage : les 14 modèles de référence passent tous l\'aller-retour export / import', () => {
  const etat = etatNeuf();
  for (const m of modelesReference.modeles) {
    const r = ok(etat, Pa.importerModele(etat, texteDe(etat, m), { sports: S }));
    egal(nbLignes(etat.lire('modeles_perso', r.modele_id)), nbLignes(m), m.nom);
  }
  egal(etat.lister('modeles_perso').length, 14);
});
