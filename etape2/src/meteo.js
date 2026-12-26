// Météo d'un événement (4g-3) : service Open-Meteo (données CC BY 4.0). Seule partie qui connaît ce service.
// La lecture ne part que sur un appui : seules les coordonnées de l'événement sont envoyées à api.open-meteo.com.
// Forme rangée dans l'événement : { lu_le, lat, lon, jours: [{ date, code, tmin, tmax, pluie, proba, vent }] }.
export const URL_METEO = 'https://api.open-meteo.com/v1/forecast';
export const NB_JOURS = 16; // aujourd'hui compris
export const DELAI_MAX_MS = 8000;
const CHAMPS = { code: 'weather_code', tmax: 'temperature_2m_max', tmin: 'temperature_2m_min', pluie: 'precipitation_sum', proba: 'precipitation_probability_max', vent: 'wind_speed_10m_max' };

export function urlMeteo({ lat, lon }) {
  return URL_METEO + '?latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4) + '&daily=' + Object.values(CHAMPS).join(',') + '&timezone=auto&forecast_days=' + NB_JOURS;
}
export function ajouterJours(iso, n) {
  const [a, m, j] = String(iso).split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10);
}
const dateValide = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
const nombre = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const jourPropre = (j) => ({ date: j.date, code: nombre(j.code), tmin: nombre(j.tmin), tmax: nombre(j.tmax), pluie: nombre(j.pluie), proba: nombre(j.proba), vent: nombre(j.vent) });
const vide = (j) => Object.keys(CHAMPS).every((k) => j[k] === null);

// Réponse du service : une liste par donnée, dans l'ordre des dates. Un jour sans aucune valeur est écarté.
export function lireJours(json) {
  const d = json && json.daily;
  if (!d || !Array.isArray(d.time)) return [];
  return d.time.map((date, i) => jourPropre({ date, ...Object.fromEntries(Object.entries(CHAMPS).map(([k, c]) => [k, Array.isArray(d[c]) ? d[c][i] : null])) }))
    .filter((j) => dateValide(j.date) && !vide(j));
}

// Ce que la météo peut couvrir pour un événement du `debut` au `fin` :
//  - 'passe'    : la date de fin est passée ;
//  - 'trop_tot' : aucun jour n'est encore prévisible (`des` = premier jour où ça le sera) ;
//  - 'ouverte'  : jours de `du` à `au` prévisibles ; `suite` = date à partir de laquelle un jour de plus le sera (null si tout est couvert).
export function periodeMeteo(debut, fin, aujourdhui) {
  if (fin < aujourdhui) return { etat: 'passe' };
  const horizon = ajouterJours(aujourdhui, NB_JOURS - 1);
  if (debut > horizon) return { etat: 'trop_tot', des: ajouterJours(debut, -(NB_JOURS - 1)) };
  const au = fin < horizon ? fin : horizon;
  return { etat: 'ouverte', du: debut > aujourdhui ? debut : aujourdhui, au, suite: fin > horizon ? ajouterJours(au, -(NB_JOURS - 2)) : null };
}
// Une lecture faite pour un autre endroit ne doit plus être montrée.
export const memeEndroit = (meteo, loc) => !!meteo && !!loc && Number(meteo.lat).toFixed(4) === loc.lat.toFixed(4) && Number(meteo.lon).toFixed(4) === loc.lon.toFixed(4);

// Contrôle et normalise avant enregistrement. { ok, valeur } ou { ok:false }.
export function validerMeteo(m) {
  if (!m || typeof m !== 'object' || typeof m.lu_le !== 'string' || Number.isNaN(Date.parse(m.lu_le))) return { ok: false };
  if (nombre(m.lat) === null || nombre(m.lon) === null || !Array.isArray(m.jours) || !m.jours.length || m.jours.length > NB_JOURS) return { ok: false };
  if (m.jours.some((j) => !j || !dateValide(j.date))) return { ok: false };
  return { ok: true, valeur: { lu_le: m.lu_le, lat: m.lat, lon: m.lon, jours: m.jours.map(jourPropre) } };
}

// Codes météo de l'Organisation météorologique mondiale utilisés par Open-Meteo.
const CIELS = [[[0], '☀️', 'Ciel clair'], [[1], '🌤️', 'Plutôt clair'], [[2], '⛅', 'Partiellement nuageux'], [[3], '☁️', 'Couvert'], [[45, 48], '🌫️', 'Brouillard'],
  [[51, 53, 55], '🌦️', 'Bruine'], [[56, 57], '🌧️', 'Bruine verglaçante'], [[61], '🌧️', 'Pluie faible'], [[63], '🌧️', 'Pluie'], [[65], '🌧️', 'Forte pluie'],
  [[66, 67], '🌧️', 'Pluie verglaçante'], [[71], '🌨️', 'Neige faible'], [[73], '🌨️', 'Neige'], [[75], '❄️', 'Forte neige'], [[77], '🌨️', 'Neige en grains'],
  [[80], '🌦️', 'Averses faibles'], [[81], '🌦️', 'Averses'], [[82], '🌧️', 'Fortes averses'], [[85, 86], '🌨️', 'Averses de neige'], [[95], '⛈️', 'Orage'], [[96, 99], '⛈️', 'Orage avec grêle']];
export function ciel(code) {
  const c = CIELS.find((x) => x[0].includes(code));
  return c ? { icone: c[1], texte: c[2] } : { icone: '', texte: 'Ciel non précisé' };
}

const HORS_LIGNE = 'Pas de connexion : la météo ne peut pas être actualisée.';
const INDISPONIBLE = 'Le service météo ne répond pas pour le moment : réessaie plus tard.';

// { ok:true, jours } ou { ok:false, message }. Ne lève jamais d'erreur.
export async function chercherMeteo(point, { fetch = globalThis.fetch, enLigne = () => !(globalThis.navigator && globalThis.navigator.onLine === false), delai = DELAI_MAX_MS } = {}) {
  if (!enLigne()) return { ok: false, message: HORS_LIGNE };
  const arret = typeof AbortController === 'function' ? new AbortController() : null;
  let minuterie = null;
  const appel = async () => {
    const r = await fetch(urlMeteo(point), arret ? { signal: arret.signal } : {});
    if (!r.ok) return { ok: false, message: INDISPONIBLE };
    const jours = lireJours(await r.json());
    return jours.length ? { ok: true, jours } : { ok: false, message: INDISPONIBLE };
  };
  try {
    const limite = new Promise((resoudre) => { minuterie = setTimeout(() => { if (arret) arret.abort(); resoudre({ ok: false, message: INDISPONIBLE }); }, delai); });
    return await Promise.race([appel(), limite]);
  } catch (e) {
    return { ok: false, message: enLigne() ? INDISPONIBLE : HORS_LIGNE };
  } finally { clearTimeout(minuterie); }
}
