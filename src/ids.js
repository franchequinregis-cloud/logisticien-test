// Identifiants, horloge et petites aides communes. Tout est remplaçable pour les tests.
let generateur = () => (globalThis.crypto && globalThis.crypto.randomUUID)
  ? globalThis.crypto.randomUUID()
  : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
let horloge = () => new Date().toISOString();

export function reinitialiserIds() {
  generateur = () => (globalThis.crypto && globalThis.crypto.randomUUID)
    ? globalThis.crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  horloge = () => new Date().toISOString();
}
export function nouvelId() { return generateur(); }
export function fixerGenerateur(f) { generateur = f; }
export function maintenant() { return horloge(); }
export function fixerHorloge(f) { horloge = f; }
export function cleRef(ref) { return ref.source + ':' + ref.id; }
// Clé de comparaison des noms (unicité, doublons) : ni majuscules, ni accents, ni espaces autour — comme la recherche (décision du 04/12).
export const nomCle = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('fr');
export function refBib(id) { return { source: 'bibliotheque', id }; }
export function refPerso(id) { return { source: 'perso', id }; }
