// Recherche d'adresses et de lieux (4g-1) : service Photon (données OpenStreetMap). Seule partie qui connaît ce service.
// La recherche ne part que sur un appui : le texte saisi est envoyé à photon.komoot.io, rien d'autre.
export const URL_PHOTON = 'https://photon.komoot.io/api/';
export const NB_RESULTATS = 5;
export const DELAI_MAX_MS = 8000;

export function urlRecherche(texte, { langue = 'fr' } = {}) {
  return URL_PHOTON + '?q=' + encodeURIComponent(texte) + '&limit=' + NB_RESULTATS + (langue ? '&lang=' + langue : '');
}

function libelleDe(p) {
  const rue = [p.housenumber, p.street].filter(Boolean).join(' ');
  const ville = [p.postcode, p.city].filter(Boolean).join(' ');
  const morceaux = [p.name, rue, ville, p.county || p.state, p.country].map((x) => String(x || '').trim()).filter(Boolean);
  return morceaux.filter((x, i) => morceaux.indexOf(x) === i).join(', ');
}
// Réponse GeoJSON : coordonnées dans l'ordre [longitude, latitude].
export function lireResultats(json) {
  const res = []; const vus = new Set();
  for (const f of (json && Array.isArray(json.features) ? json.features : [])) {
    const c = f && f.geometry && f.geometry.coordinates;
    if (!Array.isArray(c) || !Number.isFinite(c[0]) || !Number.isFinite(c[1]) || Math.abs(c[1]) > 90 || Math.abs(c[0]) > 180) continue;
    const libelle = libelleDe(f.properties || {});
    const cle = libelle + '|' + c[1].toFixed(4) + '|' + c[0].toFixed(4);
    if (!libelle || vus.has(cle)) continue;
    vus.add(cle); res.push({ lat: c[1], lon: c[0], libelle });
  }
  return res;
}

const HORS_LIGNE = 'Pas de connexion : ta saisie est conservée, tu pourras localiser plus tard.';
const INDISPONIBLE = 'La recherche ne répond pas pour le moment : ta saisie est conservée, réessaie plus tard.';

// { ok:true, resultats } ou { ok:false, message }. Ne lève jamais d'erreur.
export async function chercherLieux(texte, { fetch = globalThis.fetch, enLigne = () => !(globalThis.navigator && globalThis.navigator.onLine === false), delai = DELAI_MAX_MS } = {}) {
  if (!enLigne()) return { ok: false, message: HORS_LIGNE };
  const arret = typeof AbortController === 'function' ? new AbortController() : null;
  let minuterie = null;
  const appel = async () => {
    const options = arret ? { signal: arret.signal } : {};
    let r = await fetch(urlRecherche(texte), options);
    if (r.status === 400) r = await fetch(urlRecherche(texte, { langue: null }), options); // langue refusée par le serveur
    if (!r.ok) return { ok: false, message: INDISPONIBLE };
    return { ok: true, resultats: lireResultats(await r.json()) };
  };
  try {
    const limite = new Promise((resoudre) => { minuterie = setTimeout(() => { if (arret) arret.abort(); resoudre({ ok: false, message: INDISPONIBLE }); }, delai); });
    return await Promise.race([appel(), limite]);
  } catch (e) {
    return { ok: false, message: enLigne() ? INDISPONIBLE : HORS_LIGNE };
  } finally { clearTimeout(minuterie); }
}
