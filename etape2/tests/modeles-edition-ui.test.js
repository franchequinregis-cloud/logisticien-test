// Étape 3c : modification d'un modèle sous faux DOM (prouve la logique d'écran, PAS l'affichage réel ni le tactile).
import { test, egal, vrai } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { monter } from '../ui/app-ui.js';
import * as M from '../src/modeles.js';
import { reinitialiserIds } from '../src/ids.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';

const REFS = modelesReference.modeles;
const S = sports.sports;
const donnees = { bib: bibliotheque, references: REFS, sports: S };

async function lancer(db = new DbMemoire(), { avecProfil = true } = {}) {
  reinitialiserIds();
  const racine = nouvelleRacine();
  const ui = monter(racine, fauxDocument(), { db, donnees, version: 't', nomBase: 'b' });
  await ui.demarrer(); await attendre();
  if (avecProfil) { chercher(racine, 'nom-profil').value = 'Régis'; await chercher(racine, 'creer-profil').cliquer(); await attendre(); }
  await chercher(racine, 'nav-modeles').cliquer(); await attendre();
  return { db, racine, ui };
}
const clic = async (r, id) => { const n = chercher(r, id); vrai(n, 'introuvable : ' + id); await n.cliquer(); await attendre(); };
const saisir = async (r, id, t, ev = 'input') => { const n = chercher(r, id); vrai(n, 'introuvable : ' + id); n.value = t; await n.declencher(ev); await attendre(); };
const texte = (r, id) => { const n = chercher(r, id); vrai(n, 'introuvable : ' + id); return n.textContent; };
function tous(n, pred, res = []) { if (n.attrs && pred(n)) res.push(n); for (const e of n.enfants || []) if (e.attrs) tous(e, pred, res); return res; }
const brouillon = (ui) => ui.S.mod.edition.b;
const stocke = (ui, id) => ui.S.etat.lire('modeles_perso', id);
const groupe = (b, nom) => b.groupes.find((g) => g.nom === nom);

// Crée un modèle vierge « Mon modèle » (trail), et ouvre son écran de modification.
async function nouveauModele(racine, nom = 'Mon modèle', sport = 'trail') {
  await clic(racine, 'nouveau-modele');
  await saisir(racine, 'creation-nom', nom); await saisir(racine, 'creation-sport', sport, 'change');
  await clic(racine, 'creer-modele');
}
async function groupes(racine, ...noms) { for (const n of noms) { await saisir(racine, 'nouveau-groupe-nom', n); await clic(racine, 'ajouter-groupe'); } }
async function ajouterArticle(racine, g, requete, ref) {
  if (!chercher(racine, 'panneau-ajout-' + g.id)) await clic(racine, 'ajouter-article-' + g.id);
  await saisir(racine, 'recherche-article', requete);
  await clic(racine, 'ajouter-' + ref);
}
const idBib = (id) => 'bibliotheque:' + id; // cleRef d'une référence de bibliothèque
const premiersArticles = bibliotheque.articles.filter((a) => !a.retire && !a.peut_etre_contenant).slice(0, 6);
const refDe = (a) => ({ source: 'bibliotheque', id: a.id });

test('création : nom et sport obligatoires, nom unique ; puis on enchaîne sur la modification du modèle vide', async () => {
  const { racine, ui, db } = await lancer();
  await clic(racine, 'nouveau-modele');
  await clic(racine, 'creer-modele');
  vrai(texte(racine, 'erreur-creation-modele').includes('nom'));
  await saisir(racine, 'creation-nom', 'Mon modèle');
  await clic(racine, 'creer-modele');
  vrai(texte(racine, 'erreur-creation-modele').includes('sport'));
  await saisir(racine, 'creation-sport', 'trail', 'change');
  await clic(racine, 'creer-modele');
  vrai(chercher(racine, 'edit-nom') && texte(racine, 'barre-edition').includes('Valider'), 'écran de modification');
  const m = ui.S.etat.lister('modeles_perso');
  egal([m.length, m[0].nom, m[0].sport_id, m[0].origine, m[0].groupes.length], [1, 'Mon modèle', 'trail', 'vierge', 0]);
  egal((await db.lireProfil(ui.S.etat.profilId)).modeles_perso.length, 1);
  await clic(racine, 'annuler-modele'); // aucun changement : sortie directe
  await clic(racine, 'retour-modeles');
  await clic(racine, 'nouveau-modele'); await saisir(racine, 'creation-nom', 'mon MODÈLE'); await saisir(racine, 'creation-sport', 'football', 'change');
  await clic(racine, 'creer-modele');
  vrai(texte(racine, 'erreur-creation-modele').includes('déjà'));
  await clic(racine, 'annuler-creation-modele');
  vrai(chercher(racine, 'nouveau-modele'));
});
test('création : le bouton « Nouveau modèle » n\'existe que dans Mes modèles', async () => {
  const { racine } = await lancer();
  vrai(chercher(racine, 'nouveau-modele'));
  await clic(racine, 'onglet-reference');
  vrai(!chercher(racine, 'nouveau-modele'));
});
test('modification : l\'en-tête est un brouillon ; rien n\'est enregistré avant Valider', async () => {
  const { racine, ui, db } = await lancer();
  await nouveauModele(racine);
  const id = ui.S.mod.edition.id;
  await saisir(racine, 'edit-nom', 'Nom modifié'); await saisir(racine, 'edit-sport', 'football', 'change'); await saisir(racine, 'edit-description', 'Ma description');
  egal(stocke(ui, id).nom, 'Mon modèle', 'rien en mémoire');
  egal((await db.lireProfil(ui.S.etat.profilId)).modeles_perso[0].nom, 'Mon modèle', 'rien sur le disque');
  await clic(racine, 'valider-modele');
  egal([stocke(ui, id).nom, stocke(ui, id).sport_id, stocke(ui, id).description], ['Nom modifié', 'football', 'Ma description']);
  vrai(texte(racine, 'message-modeles').includes('enregistré'));
  egal(texte(racine, 'detail-titre'), 'Nom modifié');
  vrai(!chercher(racine, 'edit-nom'));
});
test('modification : Valider sans changement le dit, sans écrire', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine);
  const avant = stocke(ui, ui.S.mod.edition.id).modifie_le;
  await clic(racine, 'valider-modele');
  vrai(texte(racine, 'message-modeles').includes('Aucun changement'));
  egal(stocke(ui, ui.S.etat.lister('modeles_perso')[0].id).modifie_le, avant);
});
test('modification : le bouton Modifier existe pour une copie, pas pour un modèle de référence', async () => {
  const { racine } = await lancer();
  await clic(racine, 'onglet-reference'); await clic(racine, 'ouvrir-reference-ref-football');
  vrai(!chercher(racine, 'modifier-modele'));
  await clic(racine, 'copier-reference');
  vrai(chercher(racine, 'modifier-modele'));
  await clic(racine, 'modifier-modele');
  vrai(chercher(racine, 'edit-nom'));
  egal(tous(racine, (n) => (n.attrs['data-id'] || '').startsWith('groupe-edition-')).length, REFS.find((x) => x.id === 'ref-football').groupes.length);
});
test('abandon : Annuler avec changements demande confirmation ; Continuer garde le brouillon ; Oui abandonne', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine);
  const id = ui.S.mod.edition.id;
  await saisir(racine, 'edit-nom', 'Brouillon');
  await clic(racine, 'annuler-modele');
  vrai(chercher(racine, 'confirmation-abandon'));
  await clic(racine, 'continuer-edition');
  vrai(!chercher(racine, 'confirmation-abandon') && ui.S.mod.edition.b.nom === 'Brouillon');
  await clic(racine, 'annuler-modele');
  vrai(chercher(racine, 'confirmation-abandon'), 'le bouton du bas fait la même chose');
  await clic(racine, 'confirmer-abandon');
  vrai(!chercher(racine, 'edit-nom'));
  egal(stocke(ui, id).nom, 'Mon modèle');
});
test('abandon : changer d\'onglet avec des changements non validés demande confirmation ; sans changement, on part directement', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine);
  await clic(racine, 'nav-inventaire'); // aucun changement : on part
  vrai(chercher(racine, 'ouvrir-ajout'), 'écran Inventaire');
  await clic(racine, 'nav-modeles');
  await clic(racine, 'ouvrir-perso-' + ui.S.etat.lister('modeles_perso')[0].id); await clic(racine, 'modifier-modele');
  await groupes(racine, 'Vêtements');
  await clic(racine, 'nav-inventaire');
  vrai(chercher(racine, 'confirmation-abandon') && !chercher(racine, 'ouvrir-ajout'), 'on reste sur place');
  await clic(racine, 'continuer-edition');
  vrai(!chercher(racine, 'confirmation-abandon'), 'la confirmation disparaît');
  egal(brouillon(ui).groupes.length, 1, 'le brouillon est intact');
  await clic(racine, 'nav-menu'); await clic(racine, 'continuer-edition'); // Continuer puis reprendre : la destination n'est pas gardée
  await clic(racine, 'annuler-modele');
  await clic(racine, 'continuer-edition');
  await clic(racine, 'nav-menu');
  await clic(racine, 'confirmer-abandon');
  vrai(chercher(racine, 'ouvrir-achats'), 'on arrive sur le Menu après confirmation');
  egal(ui.S.etat.lister('modeles_perso')[0].groupes.length, 0, 'rien n\'a été enregistré');
  egal(ui.S.mod.edition, null);
});
test('abandon : retoucher l\'onglet Modèles pendant une modification avec changements demande aussi confirmation', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'A');
  await clic(racine, 'nav-modeles');
  vrai(chercher(racine, 'confirmation-abandon'));
  egal(brouillon(ui).groupes.length, 1);
});
test('groupes : ajouter (nom vide, doublon, nom réservé refusés), renommer, dupliquer', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine);
  await clic(racine, 'ajouter-groupe');
  vrai(texte(racine, 'erreur-edition-nouveau-groupe').includes('nom'));
  await groupes(racine, 'A', 'B', 'C');
  egal(brouillon(ui).groupes.map((g) => g.nom), ['A', 'B', 'C']);
  await groupes(racine, 'a');
  vrai(texte(racine, 'erreur-edition-nouveau-groupe').includes('déjà'));
  await saisir(racine, 'nouveau-groupe-nom', 'Hors groupe de matériel'); await clic(racine, 'ajouter-groupe');
  vrai(texte(racine, 'erreur-edition-nouveau-groupe').includes('réservé'));
  const [a, b, c] = brouillon(ui).groupes.map((g) => g.id);
  vrai(!chercher(racine, 'groupe-haut-' + b) && !chercher(racine, 'groupe-bas-' + b), 'plus de flèches ↑ ↓ : on glisse la poignée');
  fauxEnvGlisser();
  empiler(entetesGroupes(racine, brouillon(ui)));
  await glisser(racine, 'groupe-poignee-' + a, 25, 160); // A lâché entre B (milieu 125) et C (milieu 225)
  egal(brouillon(ui).groupes.map((g) => g.nom), ['B', 'A', 'C']);
  empiler(entetesGroupes(racine, brouillon(ui)));
  await glisser(racine, 'groupe-poignee-' + c, 225, 110); // C lâché entre B et A
  egal(brouillon(ui).groupes.map((g) => g.nom), ['B', 'C', 'A']);
  await saisir(racine, 'groupe-nom-' + c, 'B', 'change');
  vrai(texte(racine, 'erreur-edition-' + c).includes('déjà'));
  egal(groupe(brouillon(ui), 'C') !== undefined, true, 'le nom refusé n\'est pas appliqué');
  await saisir(racine, 'groupe-nom-' + c, 'Nutrition', 'change');
  egal(brouillon(ui).groupes.map((g) => g.nom), ['B', 'Nutrition', 'A']);
  await clic(racine, 'groupe-dupliquer-' + a);
  egal(brouillon(ui).groupes.map((g) => g.nom), ['B', 'Nutrition', 'A', 'A (2)']);
  await clic(racine, 'groupe-supprimer-' + a); // vide : supprimé directement
  egal(brouillon(ui).groupes.map((g) => g.nom), ['B', 'Nutrition', 'A (2)']);
});
test('lignes : ajout par recherche (deux lettres, sans accents), le panneau reste ouvert, compteur à jour', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'Mon groupe');
  const g = brouillon(ui).groupes[0];
  await clic(racine, 'ajouter-article-' + g.id);
  vrai(texte(racine, 'resultats-ajout').includes('deux lettres'));
  await saisir(racine, 'recherche-article', 'z');
  vrai(texte(racine, 'resultats-ajout').includes('deux lettres'));
  await saisir(racine, 'recherche-article', 'zzzzzz');
  vrai(chercher(racine, 'aucun-article'));
  const [a1, a2] = premiersArticles;
  await saisir(racine, 'recherche-article', a1.nom);
  await clic(racine, 'ajouter-' + 'bibliotheque:' + a1.id);
  vrai(texte(racine, 'ajout-confirmation').includes('Ajouté : ' + a1.nom));
  vrai(chercher(racine, 'panneau-ajout-' + g.id), 'le panneau reste ouvert');
  await saisir(racine, 'recherche-article', a2.nom);
  await clic(racine, 'ajouter-' + 'bibliotheque:' + a2.id);
  egal(g.lignes.map((l) => l.ref.id), [a1.id, a2.id]);
  egal(g.lignes[0].quantite, 1);
  vrai(texte(racine, 'groupe-edition-' + g.id).includes('Mon groupe (2)'), 'compteur du groupe à jour');
  await clic(racine, 'terminer-ajout');
  vrai(!chercher(racine, 'panneau-ajout-' + g.id));
  egal(ui.S.etat.lister('modeles_perso')[0].groupes.length, 0, 'brouillon : rien d\'enregistré');
});
test('lignes : un contenant de la bibliothèque est proposé, repéré « Contenant » puis « Contenant » sur la ligne', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'G');
  const cont = bibliotheque.articles.find((a) => a.peut_etre_contenant && !a.retire);
  const g = brouillon(ui).groupes[0];
  await clic(racine, 'ajouter-article-' + g.id);
  await saisir(racine, 'recherche-article', cont.nom);
  vrai(texte(racine, 'resultat-bibliotheque:' + cont.id).includes('Contenant'));
  await clic(racine, 'ajouter-bibliotheque:' + cont.id);
  vrai(tous(chercher(racine, 'ligne-edition-' + g.lignes[0].id), (n) => n.attrs.class === 'badge mobilise' && n.textContent === 'Contenant').length === 1);
  vrai(!texte(racine, 'ligne-edition-' + g.lignes[0].id).includes('à associer'));
});
test('lignes : réglages — quantité − / + / saisie, statut, note ; refus de saisie invalide', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'G');
  const g = brouillon(ui).groupes[0]; const a = premiersArticles[0];
  await ajouterArticle(racine, g, a.nom, 'bibliotheque:' + a.id); await clic(racine, 'terminer-ajout');
  const l = g.lignes[0];
  vrai(!chercher(racine, 'qte-plus-' + l.id), 'réglages fermés au départ');
  await clic(racine, 'ligne-nom-' + l.id);
  vrai(chercher(racine, 'qte-plus-' + l.id) && chercher(racine, 'qte-moins-' + l.id).disabled, 'pas de − à 1');
  await clic(racine, 'qte-plus-' + l.id); await clic(racine, 'qte-plus-' + l.id);
  egal(l.quantite, 3);
  await clic(racine, 'qte-moins-' + l.id);
  egal(l.quantite, 2);
  await saisir(racine, 'qte-' + l.id, '12', 'change');
  egal(l.quantite, 12);
  vrai(texte(racine, 'ligne-edition-' + l.id).includes('× 12'));
  for (const mauvais of ['0', '-3', '2,5', 'abc', '', '3.0', '1e1', '0x10']) {
    await saisir(racine, 'qte-' + l.id, mauvais, 'change');
    vrai(texte(racine, 'erreur-edition-' + l.id).includes('entier'), 'refusé : ' + mauvais);
    egal(l.quantite, 12);
  }
  await saisir(racine, 'qte-' + l.id, '3', 'change');
  egal(texte(racine, 'erreur-edition-' + l.id), '', 'l\'erreur disparaît à la correction');
  await saisir(racine, 'statut-' + l.id, 'Facultatif', 'change');
  egal(l.statut, 'Facultatif');
  const sel = chercher(racine, 'statut-' + l.id);
  egal(sel.enfants.filter((o) => o.hasAttribute('selected')).map((o) => o.attrs.value), ['Facultatif'], 'la liste reflète le statut');
  egal(tous(racine, (n) => n.attrs.class === 'badge indispensable').length, 0, 'plus de pastille Indispensable sur la ligne');
  await saisir(racine, 'note-' + l.id, 'au cas où', 'change');
  egal(l.note, 'au cas où');
  await saisir(racine, 'note-' + l.id, '', 'change');
  egal(l.note, null);
});
test('lignes : réordonner par glisser, déplacer vers un autre groupe ou « Hors groupe », dupliquer, retirer', async () => {
  fauxEnvGlisser();
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'G1', 'G2');
  const [g1, g2] = brouillon(ui).groupes;
  const [a, b, c] = premiersArticles;
  for (const x of [a, b, c]) await ajouterArticle(racine, g1, x.nom, 'bibliotheque:' + x.id);
  await clic(racine, 'terminer-ajout');
  const [la, lb, lc] = g1.lignes;
  empiler(rangeesLignes(racine, g1));
  await glisser(racine, 'ligne-poignee-' + la.id, 25, 260); // la première tout en bas
  egal(g1.lignes.map((l) => l.ref.id), [b.id, c.id, a.id]);
  empiler(rangeesLignes(racine, g1));
  await glisser(racine, 'ligne-poignee-' + la.id, 225, 110); // remontée entre b et c
  egal(g1.lignes.map((l) => l.ref.id), [b.id, a.id, c.id]);
  await clic(racine, 'ligne-nom-' + la.id);
  await saisir(racine, 'vers-' + la.id, g2.id, 'change');
  egal([g1.lignes.map((l) => l.ref.id), g2.lignes.map((l) => l.ref.id)], [[b.id, c.id], [a.id]]);
  await clic(racine, 'ligne-nom-' + lb.id);
  await saisir(racine, 'vers-' + lb.id, '__hors__', 'change');
  const hors = brouillon(ui).groupes.find((g) => g.hors_groupe);
  vrai(hors && hors.lignes.length === 1 && hors.nom === 'Hors groupe de matériel');
  vrai(chercher(racine, 'groupe-edition-' + hors.id) && !chercher(racine, 'groupe-nom-' + hors.id) && !chercher(racine, 'groupe-supprimer-' + hors.id) && !chercher(racine, 'ajouter-article-' + hors.id),
    'le groupe « hors groupe » n\'a ni renommage, ni suppression, ni ajout direct');
  await clic(racine, 'ligne-nom-' + lc.id); await clic(racine, 'ligne-dupliquer-' + lc.id);
  egal(g1.lignes.length, 2);
  egal(g1.lignes[0].ref.id, g1.lignes[1].ref.id);
  vrai(chercher(racine, 'ligne-retirer-' + lc.id), 'les réglages de la ligne restent ouverts après Dupliquer');
  await clic(racine, 'ligne-retirer-' + lc.id);
  egal(g1.lignes.length, 1);
  await clic(racine, 'ligne-nom-' + lb.id); await clic(racine, 'ligne-retirer-' + lb.id);
  vrai(!brouillon(ui).groupes.some((g) => g.hors_groupe), 'le groupe « hors groupe » disparaît quand il est vide');
});
test('groupes : supprimer un groupe non vide demande où déplacer ses lignes ; rien ne se perd', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'G1', 'G2');
  const [g1, g2] = brouillon(ui).groupes;
  for (const x of premiersArticles.slice(0, 2)) await ajouterArticle(racine, g1, x.nom, 'bibliotheque:' + x.id);
  await clic(racine, 'terminer-ajout');
  await clic(racine, 'groupe-supprimer-' + g1.id);
  vrai(chercher(racine, 'suppression-groupe-' + g1.id) && brouillon(ui).groupes.length === 2, 'rien n\'est supprimé avant le choix');
  await clic(racine, 'annuler-suppression-groupe-' + g1.id);
  vrai(!chercher(racine, 'suppression-groupe-' + g1.id));
  await clic(racine, 'groupe-supprimer-' + g1.id);
  await clic(racine, 'confirmer-suppression-groupe-' + g1.id); // destination par défaut : G2
  egal(brouillon(ui).groupes.map((g) => g.nom), ['G2']);
  egal(g2.lignes.length, 2);
  // vers « Hors groupe »
  await clic(racine, 'groupe-supprimer-' + g2.id);
  await saisir(racine, 'destination-' + g2.id, '__hors__', 'change');
  await clic(racine, 'confirmer-suppression-groupe-' + g2.id);
  egal(brouillon(ui).groupes.map((g) => g.nom), ['Hors groupe de matériel']);
  egal(brouillon(ui).groupes[0].lignes.length, 2);
});
test('enregistrement : tout le travail est écrit d\'un coup par Valider, retrouvé après redémarrage', async () => {
  const { racine, ui, db } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'Vélo', 'Nutrition');
  const [g1, g2] = brouillon(ui).groupes;
  const [a, b] = premiersArticles;
  await ajouterArticle(racine, g1, a.nom, 'bibliotheque:' + a.id); await ajouterArticle(racine, g2, b.nom, 'bibliotheque:' + b.id);
  await clic(racine, 'ligne-nom-' + g1.lignes[0].id); await clic(racine, 'qte-plus-' + g1.lignes[0].id);
  await saisir(racine, 'note-' + g1.lignes[0].id, 'rechange', 'change');
  const id = ui.S.mod.edition.id;
  egal(stocke(ui, id).groupes.length, 0);
  await clic(racine, 'valider-modele');
  const m = stocke(ui, id);
  egal(m.groupes.map((g) => [g.nom, g.lignes.map((l) => [l.ref.id, l.quantite, l.statut, l.note])]),
    [['Vélo', [[a.id, 2, 'Indispensable', 'rechange']]], ['Nutrition', [[b.id, 1, 'Indispensable', null]]]]);
  // la fiche affiche le contenu enregistré
  vrai(chercher(racine, 'detail-titre') && texte(racine, 'detail-resume').includes('2 groupes'));
  const l2 = await lancer(db, { avecProfil: false });
  await clic(l2.racine, 'ouvrir-perso-' + id);
  const attendu = m.groupes.reduce((n, g) => n + M.compterArticles(l2.ui.S.etat, g.lignes), 0);
  vrai(texte(l2.racine, 'detail-resume').includes('2 groupes · ' + attendu + ' articles'), texte(l2.racine, 'detail-resume'));
});
test('enregistrement refusé : l\'erreur s\'affiche, le brouillon reste, rien n\'est écrit ; elle disparaît à la correction', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine, 'Premier');
  await clic(racine, 'annuler-modele'); await clic(racine, 'retour-modeles');
  await nouveauModele(racine, 'Second', 'football');
  const id = ui.S.mod.edition.id;
  await saisir(racine, 'edit-nom', 'premier'); // déjà pris
  await groupes(racine, 'Travail perdu ?');
  await clic(racine, 'valider-modele');
  vrai(texte(racine, 'erreur-edition-globale').includes('déjà'));
  egal(brouillon(ui).groupes.length, 1, 'brouillon conservé');
  egal(stocke(ui, id).groupes.length, 0);
  await saisir(racine, 'edit-nom', 'Second bis');
  vrai(!chercher(racine, 'erreur-edition-globale'), 'l\'erreur disparaît quand on corrige');
  await clic(racine, 'valider-modele');
  egal(stocke(ui, id).groupes.length, 1);
});
test('erreur d\'écriture : message affiché, brouillon intact, on peut réessayer', async () => {
  const { racine, ui, db } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'G');
  const id = ui.S.mod.edition.id;
  const ecrire = db.ecrire.bind(db);
  db.ecrire = async () => { throw new Error('Disque plein (simulé)'); };
  await clic(racine, 'valider-modele');
  vrai(texte(racine, 'erreur-edition-globale').includes('Disque plein'));
  egal([stocke(ui, id).groupes.length, brouillon(ui).groupes.length], [0, 1]);
  db.ecrire = ecrire;
  await clic(racine, 'valider-modele');
  egal(stocke(ui, id).groupes.length, 1);
});
test('modification d\'une copie de référence : la référence ne change jamais', async () => {
  const { racine, ui } = await lancer();
  const avant = JSON.stringify(REFS);
  await clic(racine, 'onglet-reference'); await clic(racine, 'ouvrir-reference-ref-trail'); await clic(racine, 'copier-reference');
  await clic(racine, 'modifier-modele');
  const g = brouillon(ui).groupes[0];
  await clic(racine, 'groupe-titre-' + g.id); // les groupes d'une copie sont repliés
  await clic(racine, 'groupe-supprimer-' + g.id); await clic(racine, 'confirmer-suppression-groupe-' + g.id);
  await clic(racine, 'valider-modele');
  vrai(stocke(ui, ui.S.etat.lister('modeles_perso')[0].id).groupes.length === REFS.find((x) => x.id === 'ref-trail').groupes.length - 1);
  egal(JSON.stringify(REFS), avant);
});

test('lignes : déplacer vers un groupe qui contient déjà des lignes les place à la fin', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'G1', 'G2');
  const [g1, g2] = brouillon(ui).groupes;
  const [a, b, c] = premiersArticles;
  await ajouterArticle(racine, g1, a.nom, 'bibliotheque:' + a.id);
  await ajouterArticle(racine, g2, b.nom, 'bibliotheque:' + b.id); await ajouterArticle(racine, g2, c.nom, 'bibliotheque:' + c.id);
  await clic(racine, 'terminer-ajout');
  await clic(racine, 'ligne-nom-' + g1.lignes[0].id);
  await saisir(racine, 'vers-' + g1.lignes[0].id, g2.id, 'change');
  egal(g2.lignes.map((l) => l.ref.id), [b.id, c.id, a.id]);
  egal(g1.lignes.length, 0);
});

// ---------- Corrections après test sur le realme (3c-0.2) ----------
const art = (pred) => bibliotheque.articles.find((a) => !a.retire && !a.peut_etre_contenant && pred(a));
test('compteur : un groupe compte le nombre RÉEL d\'articles (quantités), les g / ml / L comptent pour un', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'Mon groupe');
  const g = brouillon(ui).groupes[0];
  const entier = art((a) => a.unite === 'unité'); const poids = art((a) => a.unite === 'g');
  vrai(entier && poids, 'le jeu de données contient les deux unités');
  await ajouterArticle(racine, g, entier.nom, 'bibliotheque:' + entier.id);
  vrai(texte(racine, 'groupe-titre-' + g.id).includes('Mon groupe (1)'));
  await clic(racine, 'ligne-nom-' + g.lignes[0].id);
  await saisir(racine, 'qte-' + g.lignes[0].id, '3', 'change');
  vrai(texte(racine, 'groupe-titre-' + g.id).includes('Mon groupe (3)'), 'trois exemplaires = 3 articles : ' + texte(racine, 'groupe-titre-' + g.id));
  await ajouterArticle(racine, g, poids.nom, 'bibliotheque:' + poids.id);
  const lg = g.lignes[1];
  await clic(racine, 'ligne-nom-' + lg.id);
  await saisir(racine, 'qte-' + lg.id, '250', 'change');
  vrai(texte(racine, 'groupe-titre-' + g.id).includes('Mon groupe (4)'), '250 g = 1 article : ' + texte(racine, 'groupe-titre-' + g.id));
  await clic(racine, 'ligne-nom-' + g.lignes[0].id);
  await clic(racine, 'ligne-dupliquer-' + g.lignes[0].id); // une ligne en double : ses exemplaires s'ajoutent
  vrai(texte(racine, 'groupe-titre-' + g.id).includes('Mon groupe (7)'), texte(racine, 'groupe-titre-' + g.id));
  await clic(racine, 'valider-modele');
  vrai(texte(racine, 'detail-resume').includes('1 groupe · 7 articles'), texte(racine, 'detail-resume'));
  vrai(texte(racine, 'detail-resume').includes('dont 7 indispensables'), 'indispensables pondérés par les quantités : ' + texte(racine, 'detail-resume'));
  vrai(texte(racine, 'groupe-' + g.id).includes('Mon groupe7'), 'compteur du groupe dans la fiche : ' + texte(racine, 'groupe-' + g.id));
  await clic(racine, 'retour-modeles');
  vrai(texte(racine, 'ouvrir-perso-' + ui.S.etat.lister('modeles_perso')[0].id).includes('7 articles'));
});
test('bannière : la confirmation d\'abandon est dans une bannière FIXE, aussi après un changement d\'onglet', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'A');
  const b1 = chercher(racine, 'bandeau-edition');
  egal(b1.attrs.class, 'bandeau-fixe barre-formulaire', 'sans message : les boutons seuls');
  await clic(racine, 'annuler-modele');
  egal(chercher(racine, 'bandeau-edition').attrs.class, 'bandeau-fixe');
  vrai(chercher(racine, 'bandeau-edition').textContent.includes('Abandonner les changements non enregistrés'));
  vrai(!chercher(racine, 'valider-modele'), 'la confirmation remplace les boutons');
  await clic(racine, 'continuer-edition');
  egal(chercher(racine, 'bandeau-edition').attrs.class, 'bandeau-fixe barre-formulaire');
  await clic(racine, 'nav-inventaire'); // onglet du bas
  egal(chercher(racine, 'bandeau-edition').attrs.class, 'bandeau-fixe');
  vrai(chercher(racine, 'confirmation-abandon'));
  await clic(racine, 'continuer-edition');
  vrai(ui.S.mod.edition);
});
test('bannière : l\'erreur de « Valider » s\'affiche dans la bannière fixe et se ferme avec OK', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine, 'Premier'); await clic(racine, 'annuler-modele'); await clic(racine, 'retour-modeles');
  await nouveauModele(racine, 'Second', 'football');
  await saisir(racine, 'edit-nom', 'premier');
  await clic(racine, 'valider-modele');
  egal(chercher(racine, 'bandeau-edition').attrs.class, 'bandeau-fixe barre-formulaire');
  vrai(chercher(racine, 'bandeau-edition').textContent.includes('déjà'));
  await clic(racine, 'fermer-erreur-edition');
  egal(chercher(racine, 'bandeau-edition').attrs.class, 'bandeau-fixe barre-formulaire');
  egal(ui.S.mod.edition.b.nom, 'premier', 'le brouillon est conservé');
});
// ---------- Glisser-déposer (3d) : événements simulés ; le vrai tactile ne se teste que sur le téléphone ----------
import { env } from '../ui/glisser.js';
function fauxEnvGlisser() {
  env.raf = () => 1; env.annuler = () => {}; env.defilement = () => 0; env.defiler = () => {}; env.hauteur = () => 800;
}
// Place les éléments dans une colonne : rangée i en haut = i * 100, hauteur 50.
function empiler(noeuds) { noeuds.forEach((n, i) => { n.rect = { top: i * 100, height: 50 }; }); }
async function glisser(racine, idPoignee, depuisY, versY) {
  const p = chercher(racine, idPoignee); vrai(p, 'poignée introuvable : ' + idPoignee);
  await p.declencher('pointerdown', { clientY: depuisY, pointerId: 1, pointerType: 'touch', button: 0 });
  await p.declencher('pointermove', { clientY: versY });
  await p.declencher('pointerup', { clientY: versY });
  await attendre();
}
const entetesGroupes = (racine, b) => b.groupes.filter((g) => !g.hors_groupe).map((g) => chercher(racine, 'groupe-edition-' + g.id)); // le bloc entier du groupe
const rangeesLignes = (racine, g) => g.lignes.map((l) => chercher(racine, 'ligne-edition-' + l.id)); // le bloc entier de la ligne

test('glisser (groupes) : poignée sur chaque groupe REPLIÉ, pas de flèches, on place le premier groupe en dernier sans en ouvrir aucun', async () => {
  fauxEnvGlisser();
  const { racine, ui } = await lancer();
  await clic(racine, 'onglet-reference'); await clic(racine, 'ouvrir-reference-ref-week-end-neige'); await clic(racine, 'copier-reference');
  await clic(racine, 'modifier-modele');
  const b = brouillon(ui);
  const noms0 = b.groupes.map((g) => g.nom);
  vrai(noms0.length >= 4);
  for (const g of b.groupes) {
    vrai(chercher(racine, 'groupe-poignee-' + g.id), 'poignée sur ' + g.nom);
    vrai(!chercher(racine, 'groupe-haut-' + g.id) && !chercher(racine, 'groupe-bas-' + g.id), 'pas de flèches sur un groupe replié');
  }
  vrai(tous(racine, (n) => (n.attrs['data-id'] || '').startsWith('ligne-edition-')).length === 0, 'aucun groupe ouvert');
  empiler(entetesGroupes(racine, b));
  await glisser(racine, 'groupe-poignee-' + b.groupes[0].id, 25, 100 * noms0.length + 50);
  egal(b.groupes.map((g) => g.nom), [...noms0.slice(1), noms0[0]], 'le premier groupe est passé en dernier');
  vrai(tous(racine, (n) => (n.attrs['data-id'] || '').startsWith('ligne-edition-')).length === 0, 'toujours aucun groupe ouvert');
  // et on le remet en tête
  const dernier = b.groupes[b.groupes.length - 1];
  empiler(entetesGroupes(racine, b));
  await glisser(racine, 'groupe-poignee-' + dernier.id, 100 * (noms0.length - 1) + 25, 0);
  egal(b.groupes.map((g) => g.nom), noms0, 'remis en tête');
  egal(ui.S.etat.lister('modeles_perso')[0].groupes.map((g) => g.nom), noms0, 'brouillon : rien d\'enregistré avant Valider');
});
test('glisser (groupes) : un groupe déposé au milieu prend la bonne place, l\'ordre est enregistré par Valider', async () => {
  fauxEnvGlisser();
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'A', 'B', 'C', 'D');
  const b = brouillon(ui); const id = ui.S.mod.edition.id;
  empiler(entetesGroupes(racine, b));
  await glisser(racine, 'groupe-poignee-' + b.groupes[3].id, 325, 100); // D lâché entre A (milieu 25) et B (milieu 125) : position 1
  egal(b.groupes.map((g) => g.nom), ['A', 'D', 'B', 'C']);
  await clic(racine, 'valider-modele');
  egal(stocke(ui, id).groupes.map((g) => g.nom), ['A', 'D', 'B', 'C']);
  egal(stocke(ui, id).groupes.map((g) => g.ordre), [1, 2, 3, 4]);
});
test('glisser (groupes) : pas de poignée sur « Hors groupe de matériel » ni quand il n\'y a qu\'un groupe ordinaire ; il reste en dernier', async () => {
  fauxEnvGlisser();
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'A');
  vrai(!chercher(racine, 'groupe-poignee-' + brouillon(ui).groupes[0].id), 'un seul groupe : rien à réordonner');
  await groupes(racine, 'B');
  const [a, bb] = brouillon(ui).groupes;
  await ajouterArticle(racine, a, premiersArticles[0].nom, 'bibliotheque:' + premiersArticles[0].id); await clic(racine, 'terminer-ajout');
  await clic(racine, 'ligne-nom-' + a.lignes[0].id);
  await saisir(racine, 'vers-' + a.lignes[0].id, '__hors__', 'change');
  const b = brouillon(ui); const hors = b.groupes.find((g) => g.hors_groupe);
  vrai(hors && !chercher(racine, 'groupe-poignee-' + hors.id), 'pas de poignée sur « Hors groupe de matériel »');
  empiler(entetesGroupes(racine, b));
  await glisser(racine, 'groupe-poignee-' + a.id, 25, 9000);
  egal(b.groupes.map((g) => g.nom), ['B', 'A', 'Hors groupe de matériel'], 'le « hors groupe » reste en dernier');
});
test('glisser (lignes) : poignée sur chaque ligne d\'un groupe ouvert, sans flèches ni réglages ; on réordonne par glisser', async () => {
  fauxEnvGlisser();
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'G');
  const g = brouillon(ui).groupes[0];
  const [a, b, c] = premiersArticles;
  for (const x of [a, b, c]) await ajouterArticle(racine, g, x.nom, 'bibliotheque:' + x.id);
  await clic(racine, 'terminer-ajout');
  for (const l of g.lignes) vrai(chercher(racine, 'ligne-poignee-' + l.id) && !chercher(racine, 'ligne-haut-' + l.id) && !chercher(racine, 'ligne-bas-' + l.id), 'poignée seule, pas de flèches');
  vrai(!chercher(racine, 'qte-plus-' + g.lignes[0].id), 'réglages fermés');
  empiler(rangeesLignes(racine, g));
  await glisser(racine, 'ligne-poignee-' + g.lignes[0].id, 25, 260); // la première tout en bas
  egal(g.lignes.map((l) => l.ref.id), [b.id, c.id, a.id]);
  const affichees = () => tous(racine, (n) => (n.attrs['data-id'] || '').startsWith('ligne-nom-')).map((n) => n.textContent.split('  ')[0]);
  egal(affichees(), [b.nom, c.nom, a.nom], 'l\'écran est redessiné dans le nouvel ordre');
  empiler(rangeesLignes(racine, g));
  await glisser(racine, 'ligne-poignee-' + g.lignes[2].id, 225, 10); // la dernière en tête
  egal(g.lignes.map((l) => l.ref.id), [a.id, b.id, c.id]);
  vrai(!chercher(racine, 'qte-plus-' + g.lignes[0].id), 'réglages toujours fermés');
  egal(stocke(ui, ui.S.mod.edition.id).groupes.length, 0, 'brouillon : rien n\'est enregistré avant Valider');
});
test('glisser (lignes) : une ligne seule dans son groupe n\'a pas de poignée ; glisser ne change ni quantité, ni statut, ni note', async () => {
  fauxEnvGlisser();
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'G');
  const g = brouillon(ui).groupes[0];
  await ajouterArticle(racine, g, premiersArticles[0].nom, 'bibliotheque:' + premiersArticles[0].id);
  vrai(!chercher(racine, 'ligne-poignee-' + g.lignes[0].id), 'une seule ligne : rien à réordonner');
  await ajouterArticle(racine, g, premiersArticles[1].nom, 'bibliotheque:' + premiersArticles[1].id); await clic(racine, 'terminer-ajout');
  await clic(racine, 'ligne-nom-' + g.lignes[0].id);
  await saisir(racine, 'qte-' + g.lignes[0].id, '4', 'change'); await saisir(racine, 'note-' + g.lignes[0].id, 'rechange', 'change'); await saisir(racine, 'statut-' + g.lignes[0].id, 'Facultatif', 'change');
  empiler(rangeesLignes(racine, g));
  await glisser(racine, 'ligne-poignee-' + g.lignes[0].id, 25, 500);
  const l = g.lignes[1];
  egal([l.ref.id, l.quantite, l.note, l.statut], [premiersArticles[0].id, 4, 'rechange', 'Facultatif']);
});
test('glisser : la poignée ne bouge rien tant qu\'on ne lâche pas ; un lâcher sur place ne change pas le brouillon', async () => {
  fauxEnvGlisser();
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'A', 'B');
  const b = brouillon(ui);
  empiler(entetesGroupes(racine, b));
  const p = chercher(racine, 'groupe-poignee-' + b.groupes[0].id);
  await p.declencher('pointerdown', { clientY: 25, pointerId: 1, pointerType: 'touch', button: 0 });
  await p.declencher('pointermove', { clientY: 400 });
  egal(b.groupes.map((g) => g.nom), ['A', 'B'], 'rien ne change pendant le geste');
  await p.declencher('pointerup', { clientY: 30 }); // revenu sur place
  egal(b.groupes.map((g) => g.nom), ['A', 'B']);
});
test('plus de flèches ↑ ↓ nulle part : ni sur les groupes (repliés ou ouverts), ni sur les lignes, ni dans leurs réglages', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'A', 'B');
  const [a] = brouillon(ui).groupes;
  const [x, y] = premiersArticles;
  await ajouterArticle(racine, a, x.nom, 'bibliotheque:' + x.id); await ajouterArticle(racine, a, y.nom, 'bibliotheque:' + y.id); await clic(racine, 'terminer-ajout');
  await clic(racine, 'ligne-nom-' + a.lignes[0].id); // réglages ouverts
  const fleches = () => tous(racine, (n) => /^(groupe|ligne)-(haut|bas)-/.test(n.attrs['data-id'] || '')).length;
  egal(fleches(), 0, 'aucun bouton de flèche');
  vrai(!racine.textContent.includes('↑') && !racine.textContent.includes('↓'), 'aucun symbole de flèche à l\'écran');
  await clic(racine, 'groupe-titre-' + a.id); // groupe replié
  egal(fleches(), 0);
});
test('glisser (écran) : pendant le geste les autres groupes s\'écartent et le groupe saisi suit le doigt ; tout est remis en place au lâcher', async () => {
  const frames = [];
  env.raf = (f) => { frames.push(f); return frames.length; }; env.annuler = () => {}; env.defilement = () => 0; env.defiler = () => {}; env.hauteur = () => 800;
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'A', 'B', 'C', 'D');
  const b = brouillon(ui);
  const cartes = entetesGroupes(racine, b);
  empiler(cartes);
  const p = chercher(racine, 'groupe-poignee-' + b.groupes[3].id);
  await p.declencher('pointerdown', { clientY: 325, pointerId: 1, pointerType: 'touch', button: 0 });
  vrai(cartes[3].classList.contains('glisse'), 'le groupe saisi est mis en évidence (et replié par le style)');
  vrai(cartes[0].classList.contains('deplace') && cartes[1].classList.contains('deplace') && !cartes[3].classList.contains('deplace'), 'les AUTRES groupes peuvent glisser');
  await p.declencher('pointermove', { clientY: 100 }); frames.pop()();
  egal(cartes.map((c) => c.style.transform), ['', 'translateY(100px)', 'translateY(100px)', 'translateY(-225px)'], 'B et C s\'écartent vers le bas, D suit le doigt');
  await p.declencher('pointermove', { clientY: 10 }); frames.pop()();
  egal(cartes.map((c) => c.style.transform), ['translateY(100px)', 'translateY(100px)', 'translateY(100px)', 'translateY(-315px)'], 'tout le monde s\'écarte quand on vise la tête');
  await p.declencher('pointermove', { clientY: 325 }); frames.pop()();
  egal(cartes.slice(0, 3).map((c) => c.style.transform), ['', '', ''], 'revenu sur place : plus aucun écart');
  await p.declencher('pointermove', { clientY: 100 }); frames.pop()();
  await p.declencher('pointerup', { clientY: 100 }); await attendre();
  egal(b.groupes.map((g) => g.nom), ['A', 'D', 'B', 'C']);
  const apres = entetesGroupes(racine, b);
  vrai(apres.every((c) => !c.style.transform && !c.classList.contains('glisse') && !c.classList.contains('deplace')), 'plus aucune trace du geste après le lâcher');
});
test('lignes : déplacer vers un autre groupe ouvre le groupe d\'arrivée', async () => {
  const { racine, ui } = await lancer();
  await nouveauModele(racine); await groupes(racine, 'G1', 'G2');
  const [g1, g2] = brouillon(ui).groupes;
  await ajouterArticle(racine, g1, premiersArticles[0].nom, 'bibliotheque:' + premiersArticles[0].id); await clic(racine, 'terminer-ajout');
  await clic(racine, 'groupe-titre-' + g2.id); // referme G2
  vrai(!ui.S.mod.edition.ouvertes.has(g2.id));
  await clic(racine, 'ligne-nom-' + g1.lignes[0].id);
  await saisir(racine, 'vers-' + g1.lignes[0].id, g2.id, 'change');
  vrai(ui.S.mod.edition.ouvertes.has(g2.id), 'le groupe d\'arrivée s\'ouvre');
  vrai(chercher(racine, 'lignes-' + g2.id).textContent.includes(premiersArticles[0].nom));
});
