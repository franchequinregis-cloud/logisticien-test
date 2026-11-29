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
export function refBib(id) { return { source: 'bibliotheque', id }; }
export function refPerso(id) { return { source: 'perso', id }; }
