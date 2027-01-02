// Point d'entrée de l'application (étape 2b). Ouvre la base réelle, charge les données livrées, monte l'écran.
import { DbIndexedDB } from './src/db.js';
import { monter } from './ui/app-ui.js';
import { suivreMiseAJour } from './src/miseajour.js';

const VERSION = '4g-0.94 (02/01/2027)';
const NOM_BASE = 'logisticien-v1';   // base réelle depuis la 4g-0.94 ; l'ancienne « logisticien-v2-test » n'est ni lue ni effacée
const racine = document.getElementById('racine');

// Téléchargement d'un fichier (même méthode que la page de test 1c, validée sur le realme).
function telecharger(nom, texte, mime) {
  const url = URL.createObjectURL(new Blob([texte], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Envoi par le menu Partager d'Android (un fichier .txt : le .json est refusé par Chrome, testé sur le realme) ; sinon téléchargement.
// Renvoie 'partage' | 'annule' (l'utilisateur a fermé le menu) | 'telechargement'.
async function partagerFichier(nom, texte, mime, titre) {
  try {
    const fichier = new File([texte], nom, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [fichier] })) {
      await navigator.share({ files: [fichier], title: titre });
      return 'partage';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'annule';
    // toute autre erreur (NotAllowedError…) : on retombe sur le téléchargement
  }
  telecharger(nom, texte, mime);
  return 'telechargement';
}

async function lire(f) {
  const r = await fetch('./data/' + f + new URL(import.meta.url).search); // même numéro de version que app.js
  if (!r.ok) throw new Error('Données introuvables : ' + f);
  return r.json();
}
const miseAJour = suivreMiseAJour({ nav: navigator, doc: document, recharger: () => location.reload() });
try {
  const db = await new DbIndexedDB(NOM_BASE).ouvrir();
  const bib = await lire('bibliotheque.json');
  const references = (await lire('modeles_reference.json')).modeles;
  const sports = (await lire('sports.json')).sports;
  const ui = monter(racine, document, { db, donnees: { bib, references, sports }, version: VERSION, nomBase: NOM_BASE, outils: { telecharger, partagerFichier, miseAJour } });
  await ui.demarrer();
  miseAJour.surPrete(ui.signalerMiseAJour);
} catch (e) {
  racine.textContent = 'Impossible de démarrer : ' + ((e && e.message) || e);
  racine.className = 'erreur';
}
