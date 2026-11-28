import { test, vrai, egal } from './harnais.js';
import { etatNeuf, ok } from './fabrique.js';
import * as P from '../src/prefs.js';
import * as Ops from '../src/operations.js';

function avecProfil() {
  const etat = etatNeuf();
  etat.stores.profils.set('p1', { id: 'p1', nom: 'Régis', cree_le: '2026-10-01T10:00:00.000Z' });
  return etat;
}
test('rappel : jamais sauvegardé, profil créé il y a 31 jours -> rappel', () => {
  const r = P.rappelSauvegarde(avecProfil(), { maintenantIso: '2026-11-01T10:00:00.000Z' });
  vrai(r.afficher && r.jamais && r.jours === 31);
});
test('rappel : exactement 30 jours -> pas encore de rappel', () => {
  vrai(!P.rappelSauvegarde(avecProfil(), { maintenantIso: '2026-10-31T10:00:00.000Z' }).afficher);
});
test('rappel : une sauvegarde récente le fait disparaître, puis il revient après plus de 30 jours', () => {
  const etat = avecProfil();
  ok(etat, P.marquerSauvegarde(etat, { date: '2026-11-20T10:00:00.000Z' }));
  vrai(!P.rappelSauvegarde(etat, { maintenantIso: '2026-11-28T10:00:00.000Z' }).afficher);
  vrai(P.rappelSauvegarde(etat, { maintenantIso: '2026-12-21T10:00:00.000Z' }).afficher);
});
test('préférences : valeurs par défaut et aide discrète', () => {
  const etat = avecProfil();
  vrai(P.lirePrefs(etat).aide_discrete === true);
  ok(etat, P.definirAide(etat, { active: false }));
  vrai(P.lirePrefs(etat).aide_discrete === false);
  egal(etat.lire('preferences', 'p1').profil_id, 'p1');
});
