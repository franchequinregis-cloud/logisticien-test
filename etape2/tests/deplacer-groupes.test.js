// 4g-0.76 : déplacer plusieurs lignes entre groupes, dans un modèle et dans « Par groupe ».
import { test, egal, vrai } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { monter } from '../ui/app-ui.js';
import { executer } from '../src/session.js';
import * as M from '../src/modeles.js';
import * as K from '../src/checklist.js';
import * as Ops from '../src/operations.js';
import { reinitialiserIds } from '../src/ids.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';

const donnees = { bib: bibliotheque, references: modelesReference.modeles, sports: sports.sports };
async function ouvrir() {
  reinitialiserIds();
  const c = { racine: nouvelleRacine(), db: new DbMemoire() };
  c.ui = monter(c.racine, fauxDocument(), { db: c.db, donnees, version: 't', nomBase: 'b', outils: { dureeGuide: 0, aujourdhui: () => '2026-12-30' } });
  await c.ui.demarrer(); await attendre();
  c.clic = async (id) => { const n = chercher(c.racine, id); vrai(n, 'introuvable : ' + id); await n.cliquer(); await attendre(); };
  c.cocher = async (id) => { const n = chercher(c.racine, 'depl-case-' + id); vrai(n, 'case ' + id); n.checked = true; await n.declencher('change'); };
  c.choisir = async (v) => { const n = chercher(c.racine, 'depl-destination'); n.value = v; await n.declencher('change'); };
  c.nommer = async (v) => { const n = chercher(c.racine, 'depl-nom'); n.value = v; await n.declencher('input'); };
  c.faire = async (op) => { const r = await executer(c.db, c.ui.S.etat, op(c.ui.S.etat)); vrai(r.ok, r.message); return r; };
  chercher(c.racine, 'nom-profil').value = 'Régis'; await c.clic('creer-profil');
  return c;
}
const articles = bibliotheque.articles.filter((a) => !a.peut_etre_contenant && !a.retire).slice(0, 3);

test('modèle : deux lignes cochées vers « Nouveau groupe… », puis retour hors groupe', async () => {
  const c = await ouvrir();
  const r = await c.faire((e) => M.creerModele(e, { nom: 'M', sport_id: sports.sports[0].id, sports: sports.sports }));
  const br = M.brouillonDe(c.ui.S.etat.lire('modeles_perso', r.id));
  for (const a of articles) vrai(M.ajouterLigne(c.ui.S.etat, br, { ref: { source: 'bibliotheque', id: a.id } }).ok);
  await c.faire((e) => M.enregistrerModele(e, { id: r.id, brouillon: br, sports: sports.sports }));
  await c.clic('nav-modeles'); await c.clic('ouvrir-perso-' + r.id); await c.clic('modifier-modele');
  const lignes = () => c.ui.S.mod.edition.b.groupes.flatMap((g) => g.lignes);
  const [l1, l2] = lignes();
  await c.clic('modele-deplacer'); await c.cocher(l1.id); await c.cocher(l2.id);
  await c.choisir('__nouveau'); await c.clic('depl-valider');
  vrai(chercher(c.racine, 'depl-erreur').textContent.includes('nom'));
  await c.nommer('Vêtements'); await c.clic('depl-valider');
  let g = c.ui.S.mod.edition.b.groupes;
  egal(g.map((x) => [x.nom, x.lignes.length]), [['Vêtements', 2], ['Hors groupe de matériel', 1]]);
  await c.clic('modele-deplacer'); await c.cocher(l1.id); await c.cocher(l2.id); await c.choisir('__hors'); await c.clic('depl-valider');
  g = c.ui.S.mod.edition.b.groupes;
  egal(g.map((x) => [x.nom, x.lignes.length]), [['Vêtements', 0], ['Hors groupe de matériel', 3]], 'le groupe vidé reste');
  await c.clic('valider-modele');
  egal(c.ui.S.etat.lire('modeles_perso', r.id).groupes.length, 2);
});
test('par groupe : déplacement vers un nouveau groupe, nom existant sans doublon, rien d’autre ne change', async () => {
  const c = await ouvrir();
  const ev = (await c.faire((e) => Ops.creerEvenement(e, { nom: 'Sortie', date_debut: '2027-01-09' }))).evenement_id;
  const cl = [...c.ui.S.etat.stores.checklists.values()][0].id;
  for (const a of articles) await c.faire((e) => K.ajouterArticle(e, { checklist_id: cl, ref: { source: 'bibliotheque', id: a.id }, quantite: 2 }));
  await c.clic('nav-evenements'); await c.clic('ouvrir-evenement-' + ev); await c.clic('onglet-evt-checklists'); await c.clic('cl-vue-groupe');
  const ids = [...c.ui.S.etat.stores.checklist_besoins.keys()];
  const placements = JSON.stringify([...c.ui.S.etat.stores.checklist_placements.values()]);
  await c.clic('cl-deplacer'); await c.cocher(ids[0]); await c.cocher(ids[1]); await c.choisir('__nouveau'); await c.nommer('Soins'); await c.clic('depl-valider');
  const groupes = () => [...c.ui.S.etat.stores.checklist_groupes.values()];
  const de = (i) => c.ui.S.etat.lire('checklist_besoins', ids[i]).groupe_id ?? null;
  egal(groupes().map((g) => g.nom), ['Soins']); egal([de(0), de(1), de(2)], [groupes()[0].id, groupes()[0].id, null]);
  await c.clic('cl-deplacer'); await c.cocher(ids[2]); await c.choisir('__nouveau'); await c.nommer('soins'); await c.clic('depl-valider');
  egal(groupes().length, 1); egal(de(2), groupes()[0].id);
  egal(JSON.stringify([...c.ui.S.etat.stores.checklist_placements.values()]), placements);
});
test('par groupe : refusé sur un événement annulé, sans rien écrire', async () => {
  const c = await ouvrir();
  const ev = (await c.faire((e) => Ops.creerEvenement(e, { nom: 'Sortie', date_debut: '2027-01-09' }))).evenement_id;
  const cl = [...c.ui.S.etat.stores.checklists.values()][0].id;
  await c.faire((e) => K.ajouterArticle(e, { checklist_id: cl, ref: { source: 'bibliotheque', id: articles[0].id }, quantite: 1 }));
  await c.faire((e) => Ops.annulerEvenement(e, { evenement_id: ev }));
  const r = K.deplacerBesoinsDansGroupe(c.ui.S.etat, { checklist_id: cl, besoin_ids: [...c.ui.S.etat.stores.checklist_besoins.keys()], nouveau_nom: 'X' });
  egal(r.ok, false); egal(r.code, 'EVENEMENT_NON_ACTIF');
});
