// Mini-harnais de tests, identique dans Node et dans le navigateur (aucune dépendance).
const tests = [];
export function test(nom, fn) { tests.push({ nom, fn }); }
export function vrai(cond, msg = 'condition fausse') { if (!cond) throw new Error(msg); }
export function egal(reel, attendu, msg = '') {
  const a = JSON.stringify(reel); const b = JSON.stringify(attendu);
  if (a !== b) throw new Error((msg ? msg + ' : ' : '') + 'attendu ' + b + ', obtenu ' + a);
}
export async function lancer(sortie = console.log) {
  let ok = 0; const echecs = [];
  for (const t of tests) {
    try { await t.fn(); ok++; } catch (e) { echecs.push({ nom: t.nom, erreur: e.message }); }
  }
  for (const e of echecs) sortie('ÉCHEC : ' + e.nom + '\n   ' + e.erreur);
  sortie(`${ok} test(s) réussi(s), ${echecs.length} échec(s), ${tests.length} au total.`);
  return echecs.length === 0;
}
