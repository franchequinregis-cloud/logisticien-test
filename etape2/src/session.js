// Liaison base de données <-> état en mémoire.
import { Etat } from './etat.js';

// Charge l'état d'UN profil (plus la liste des profils, nécessaire à l'unicité des noms).
export async function chargerEtat(db, bibliotheque, profilId) {
  const etat = new Etat({ bibliotheque, profilId });
  for (const p of await db.listerProfils()) etat.stores.profils.set(p.id, p);
  if (profilId) {
    const tables = await db.lireProfil(profilId);
    for (const [s, recs] of Object.entries(tables)) for (const r of recs) etat.stores[s].set(r.id, r);
  }
  return etat;
}

// Exécute le résultat d'une opération : on écrit sur le disque D'ABORD, puis on met l'état en mémoire à jour.
// Si l'écriture échoue, la mémoire reste identique au disque et l'erreur remonte.
export async function executer(db, etat, resultat) {
  if (!resultat.ok) return resultat;
  // `fichiers` : contenus de documents, écrits dans la même transaction que leurs fiches, mais jamais gardés en mémoire.
  await db.ecrire(etat.profilId, [...resultat.changements, ...(resultat.fichiers || [])]);
  etat.appliquer(resultat.changements);
  return resultat;
}

// Empreinte stable de l'état (sert à comparer avant / après redémarrage).
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}
function stable(v) {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
export function empreinte(etat) {
  const parts = {};
  const compteurs = {};
  for (const [s, m] of Object.entries(etat.stores)) {
    const recs = [...m.values()].sort((a, b) => String(a.id) < String(b.id) ? -1 : 1);
    parts[s] = recs; compteurs[s] = recs.length;
  }
  return { hash: cyrb53(stable(parts)), compteurs };
}
