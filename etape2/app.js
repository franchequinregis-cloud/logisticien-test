// Point d'entrée de l'application (étape 2b). Ouvre la base de TEST, charge les données livrées, monte l'écran.
import { DbIndexedDB } from './src/db.js';
import { monter } from './ui/app-ui.js';

const VERSION = '3b-0.1 (01/12/2026)';
const NOM_BASE = 'logisticien-v2-test';
const racine = document.getElementById('racine');

// Téléchargement d'un fichier (même méthode que la page de test 1c, validée sur le realme).
function telecharger(nom, texte, mime) {
  const url = URL.createObjectURL(new Blob([texte], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function lire(f) {
  const r = await fetch('./data/' + f);
  if (!r.ok) throw new Error('Données introuvables : ' + f);
  return r.json();
}
try {
  const db = await new DbIndexedDB(NOM_BASE).ouvrir();
  const bib = await lire('bibliotheque.json');
  const references = (await lire('modeles_reference.json')).modeles;
  const sports = (await lire('sports.json')).sports;
  const ui = monter(racine, document, { db, donnees: { bib, references, sports }, version: VERSION, nomBase: NOM_BASE, outils: { telecharger } });
  await ui.demarrer();
} catch (e) {
  racine.textContent = 'Impossible de démarrer : ' + ((e && e.message) || e);
  racine.className = 'erreur';
}
