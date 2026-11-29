// Point d'entrée de l'application (étape 2b). Ouvre la base de TEST, charge les données livrées, monte l'écran.
import { DbIndexedDB } from './src/db.js';
import { monter } from './ui/app-ui.js';

const VERSION = '2c-0.1 (29/11/2026)';
const NOM_BASE = 'logisticien-v2-test';
const racine = document.getElementById('racine');

async function lire(f) {
  const r = await fetch('./data/' + f);
  if (!r.ok) throw new Error('Données introuvables : ' + f);
  return r.json();
}
try {
  const db = await new DbIndexedDB(NOM_BASE).ouvrir();
  const bib = await lire('bibliotheque.json');
  const ui = monter(racine, document, { db, donnees: { bib }, version: VERSION, nomBase: NOM_BASE });
  await ui.demarrer();
} catch (e) {
  racine.textContent = 'Impossible de démarrer : ' + ((e && e.message) || e);
  racine.className = 'erreur';
}
