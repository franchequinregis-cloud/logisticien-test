// Localisation d'un évènement (4g-1) : coordonnées GPS enregistrées À CÔTÉ du texte saisi, qui n'est jamais modifié.
// Forme enregistrée : { lat, lon, source: 'recherche' | 'gps', libelle, texte }.
//  - 'recherche' : résultat choisi dans l'assistant ; `texte` = ce qui a été cherché. Il ne vaut que tant que l'adresse (ou, sans adresse, le lieu) est la même.
//  - 'gps'       : point saisi par l'utilisateur ; il reste valable même si l'adresse change.

export const texteReference = (adresse, lieu) => String(adresse || '').trim() || String(lieu || '').trim();

const dansLesBornes = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

// Degrés décimaux : « 46.9520, 6.3120 », « 46.9520 6.3120 » ou avec virgules décimales « 46,9520 ; 6,3120 ».
// Chaque nombre doit avoir des décimales : « 46,95 » seul ne doit pas devenir « latitude 46, longitude 95 ».
export function analyserPointGps(saisie) {
  const t = String(saisie || '').trim().replace(/^\((.*)\)$/, '$1').trim();
  const m = t.match(/^([+-]?\d{1,3}\.\d+)(?:\s*[,;]\s*|\s+)([+-]?\d{1,3}\.\d+)$/)
    || t.match(/^([+-]?\d{1,3},\d+)(?:\s*;\s*|,?\s+)([+-]?\d{1,3},\d+)$/);
  if (!m) return null;
  const lat = Number(m[1].replace(',', '.')); const lon = Number(m[2].replace(',', '.'));
  return dansLesBornes(lat, lon) ? { lat, lon } : null;
}
// Toujours 5 décimales (environ 1 m) : le texte affiché reste relisible par analyserPointGps, même pour un point « rond ».
export const texteCoordonnees = (l) => l.lat.toFixed(5) + ', ' + l.lon.toFixed(5);

// La localisation qui vaut pour ce texte (null si elle ne correspond plus).
export function localisationEffective(loc, adresse, lieu) {
  if (!loc) return null;
  if (loc.source === 'gps') return loc;
  return loc.texte === texteReference(adresse, lieu) ? loc : null;
}

// Contrôle et normalise avant enregistrement. { ok, valeur } ou { ok:false }.
export function validerLocalisation(loc) {
  if (loc === null || loc === undefined) return { ok: true, valeur: null };
  if (typeof loc !== 'object' || typeof loc.lat !== 'number' || typeof loc.lon !== 'number' || !dansLesBornes(loc.lat, loc.lon)) return { ok: false };
  if (loc.source !== 'recherche' && loc.source !== 'gps') return { ok: false };
  const court = (v) => String(v || '').trim().slice(0, 300) || null;
  return { ok: true, valeur: { lat: loc.lat, lon: loc.lon, source: loc.source, libelle: court(loc.libelle), texte: court(loc.texte) } };
}

// « Itinéraire » (4g-4) : les coordonnées si l'évènement est localisé, sinon le texte de l'adresse, à défaut le lieu ; null s'il n'y a rien.
export function lienItineraire(localisation, adresse, lieu, nom = '') {
  const loc = localisationEffective(localisation, adresse, lieu);
  if (loc) return lienCarte(loc, nom);
  const texte = texteReference(adresse, lieu);
  return texte ? 'geo:0,0?q=' + encodeURIComponent(texte) : null;
}

// Lien « geo: » : Android propose les applications de carte installées. Les parenthèses délimitent l'étiquette : on les retire du nom.
export function lienCarte(loc, nom = '') {
  const p = loc.lat.toFixed(6) + ',' + loc.lon.toFixed(6);
  const etiquette = String(nom || '').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  return 'geo:' + p + '?q=' + p + (etiquette ? '(' + encodeURIComponent(etiquette) + ')' : '');
}
