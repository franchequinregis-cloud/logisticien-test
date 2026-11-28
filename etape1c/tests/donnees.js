// Chargement des données JSON : fonctionne dans Node (lecture de fichier) et dans le navigateur (fetch).
const estNode = typeof process !== 'undefined' && !!(process.versions && process.versions.node);
async function lire(f) {
  const url = new URL('../data/' + f, import.meta.url);
  if (estNode) { const { readFileSync } = await import('node:fs'); return JSON.parse(readFileSync(url, 'utf-8')); }
  const r = await fetch(url); if (!r.ok) throw new Error('Données introuvables : ' + f); return r.json();
}
export const bibliotheque = await lire('bibliotheque.json');
export const modelesReference = await lire('modeles_reference.json');
export const sports = await lire('sports.json');
