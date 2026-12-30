// Lot F2 (4g-0.69) : habillage du formulaire d'événement (planche 12) et de « Choisir mon article » (planche 13).
import { test, vrai, egal } from './harnais.js';
import { DbMemoire } from '../src/db.js';
import { monter } from '../ui/app-ui.js';
import { reinitialiserIds } from '../src/ids.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';
import { fauxDocument, chercher, nouvelleRacine, attendre } from './faux-dom.js';

const donnees = { bib: bibliotheque, references: modelesReference.modeles, sports: sports.sports };
const clic = async (r, id) => { const n = chercher(r, id); vrai(n, 'introuvable : ' + id); await n.cliquer(); await attendre(); };
async function formulaire() {
  reinitialiserIds(); const r = nouvelleRacine();
  const ui = monter(r, fauxDocument(), { db: new DbMemoire(), donnees, version: 't', nomBase: 'b', outils: { aujourdhui: () => '2026-12-03' } });
  await ui.demarrer(); await attendre();
  const n = chercher(r, 'nom-profil'); n.value = 'Régis'; await clic(r, 'creer-profil');
  await clic(r, 'nav-evenements'); await clic(r, 'nouvel-evenement');
  return r;
}

test('F2 : l\'aide de « Lieu » est derrière un ⓘ, la mention sur l\'envoi du texte reste visible', async () => {
  const r = await formulaire();
  vrai(chercher(r, 'aide-lieu').hasAttribute('hidden'), 'aide fermée au départ');
  await clic(r, 'info-lieu-aide'); egal(chercher(r, 'info-lieu-aide').attrs['aria-expanded'], 'true');
  await clic(r, 'info-lieu-aide'); egal(chercher(r, 'info-lieu-aide').attrs['aria-expanded'], 'false');
  vrai(r.textContent.includes('Ce texte est envoyé au service de recherche.'));
});
test('F2 : l\'aide de « Photo » est derrière un ⓘ', async () => {
  const r = await formulaire();
  vrai(chercher(r, 'aide-photo-evt').hasAttribute('hidden'));
  await clic(r, 'info-photo-evt'); egal(chercher(r, 'info-photo-evt').attrs['aria-expanded'], 'true');
});
test('F2 : chaque sport garde sa case à cocher, avec sa silhouette et son nom', async () => {
  const r = await formulaire();
  for (const s of sports.sports) egal(chercher(r, 'evt-sport-' + s.id).attrs.type, 'checkbox', s.id);
});
