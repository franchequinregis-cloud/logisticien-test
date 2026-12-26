// Géométrie du cadrage carré (4g-0.18), sans navigateur : le carré gardé est décrit en pixels de l'image d'origine.
export const ZOOM_MAX = 4;
export const COTE_VIGNETTE = 640;
const borner = (v, min, max) => Math.min(max, Math.max(min, v));

export const cadrageInitial = (largeur, hauteur) => ({ largeur, hauteur, zoom: 1, cx: largeur / 2, cy: hauteur / 2 });
// Ramène le zoom et le centre dans les limites : le carré ne sort jamais de l'image.
function contraindre(c) {
  const zoom = borner(Number(c.zoom) || 1, 1, ZOOM_MAX);
  const demi = Math.min(c.largeur, c.hauteur) / zoom / 2;
  return { ...c, zoom, cx: borner(c.cx, demi, c.largeur - demi), cy: borner(c.cy, demi, c.hauteur - demi) };
}
export const zoomer = (c, zoom) => contraindre({ ...c, zoom });
// La photo suit le doigt : glisser vers la droite montre ce qui est plus à gauche. coteEcran = côté affiché du cadre.
export function deplacer(c, dx, dy, coteEcran) {
  if (!(coteEcran > 0)) return c;
  const k = Math.min(c.largeur, c.hauteur) / c.zoom / coteEcran;
  return contraindre({ ...c, cx: c.cx - dx * k, cy: c.cy - dy * k });
}
export function carre(c) {
  const cote = Math.min(c.largeur, c.hauteur) / c.zoom;
  return { x: c.cx - cote / 2, y: c.cy - cote / 2, cote };
}
// Côté de l'image gardée : jamais agrandie au-delà de ce que la photo contient.
export const coteSortie = (c) => Math.max(1, Math.min(COTE_VIGNETTE, Math.round(carre(c).cote)));

// Photo d'événement : format 4:3, 1280 px de large au plus, jamais agrandie.
export const RAPPORT_EVENEMENT = 4 / 3;
export const LARGEUR_EVENEMENT = 1280;

// Cadrage à la main en 4:3 (4g-0.23). Fonctions séparées : le cadrage carré des variantes reste tel quel.
export const RAPPORT_MODELE = 3 / 2; // format des aquarelles des modèles (4g-0.24)
export const estAuFormat = (largeur, hauteur, rapport = RAPPORT_EVENEMENT) => Math.abs(largeur / hauteur / rapport - 1) <= 0.01; // à 1 % près : rien à choisir
const rapportDe = (c) => c.rapport || RAPPORT_EVENEMENT;
function contraindreEvt(c) {
  const zoom = borner(Number(c.zoom) || 1, 1, ZOOM_MAX);
  const demiL = Math.min(c.largeur, c.hauteur * rapportDe(c)) / zoom / 2; const demiH = demiL / rapportDe(c);
  return { ...c, zoom, cx: borner(c.cx, demiL, c.largeur - demiL), cy: borner(c.cy, demiH, c.hauteur - demiH) };
}
export const zoomerEvt = (c, zoom) => contraindreEvt({ ...c, zoom });
export function rectangle(c) {
  const l = Math.min(c.largeur, c.hauteur * rapportDe(c)) / c.zoom; const h = l / rapportDe(c);
  return { x: c.cx - l / 2, y: c.cy - h / 2, l, h };
}
export function deplacerEvt(c, dx, dy, largeurEcran) {
  if (!(largeurEcran > 0)) return c;
  const k = rectangle(c).l / largeurEcran;
  return contraindreEvt({ ...c, cx: c.cx - dx * k, cy: c.cy - dy * k });
}
export function sortieEvt(r, rapport = RAPPORT_EVENEMENT) {
  const l = Math.max(1, Math.min(LARGEUR_EVENEMENT, Math.round(r.l)));
  return { l, h: Math.max(1, Math.round(l / rapport)) };
}
