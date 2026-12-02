// Glisser-déposer par POIGNÉE (étape 3d). Évènements « pointer » : une seule logique pour le doigt et la souris.
// La poignée a `touch-action: none` (voir index.html) : le défilement de la page ne se mélange pas au geste de glissement.
// Rien n'est modifié pendant le glissement ; au lâcher, `surDepot(position)` reçoit la position finale parmi les AUTRES éléments
// (la même convention que `vers` des opérations « déplacer » de src/modeles.js).

export const MARGE_HAUT = 90;   // px depuis le haut de l'écran où le défilement automatique démarre
export const MARGE_BAS = 150;   // px depuis le bas (au-dessus des onglets du bas)
export const VITESSE_MAX = 18;  // px par image

// Fonctions du navigateur, remplaçables dans les tests.
export const env = {
  raf: (f) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(f) : setTimeout(f, 16)),
  annuler: (id) => (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame(id) : clearTimeout(id)),
  defilement: () => (typeof window !== 'undefined' ? window.scrollY : 0),
  defiler: (dy) => { if (typeof window !== 'undefined') window.scrollBy(0, dy); },
  hauteur: () => (typeof window !== 'undefined' ? window.innerHeight : 800),
};

// Position d'insertion = nombre d'éléments (hors celui qu'on tient) dont le milieu est au-dessus du doigt.
export function positionCible(milieux, y) {
  let n = 0;
  for (const m of milieux) if (m < y) n++;
  return n;
}
// Défilement automatique : négatif près du haut, positif près du bas, 0 ailleurs ; plus on s'approche du bord, plus c'est rapide.
export function vitesseDefilement(y, hauteur) {
  if (y < MARGE_HAUT) return -Math.max(2, Math.round(VITESSE_MAX * Math.min(1, (MARGE_HAUT - y) / MARGE_HAUT)));
  if (y > hauteur - MARGE_BAS) return Math.max(2, Math.round(VITESSE_MAX * Math.min(1, (y - (hauteur - MARGE_BAS)) / MARGE_BAS)));
  return 0;
}

// poignee : l'élément qu'on saisit. courant : l'élément déplacé (ligne ou en-tête). elements() : tous les éléments de la liste, dans l'ordre,
// courant compris. surDepot(position) : appelé au lâcher si la position a changé.
export function brancherGlisser(poignee, { courant, elements, surDepot }) {
  let actif = null;
  const marquer = () => {
    actif.autres.forEach((x) => { x.classList.remove('depot-avant'); x.classList.remove('depot-fin'); });
    if (actif.cible < actif.autres.length) actif.autres[actif.cible].classList.add('depot-avant');
    else actif.autres[actif.autres.length - 1].classList.add('depot-fin');
  };
  const mesurer = () => {
    const milieux = actif.autres.map((x) => { const r = x.getBoundingClientRect(); return r.top + r.height / 2; });
    actif.cible = positionCible(milieux, actif.y);
    courant.style.transform = 'translateY(' + (actif.y - actif.depart + (env.defilement() - actif.defilement0)) + 'px)';
    marquer();
  };
  const image = () => {
    if (!actif) return;
    const v = vitesseDefilement(actif.y, env.hauteur());
    if (v) env.defiler(v);
    mesurer();
    actif.raf = env.raf(image);
  };
  const nettoyer = () => {
    if (!actif) return;
    env.annuler(actif.raf);
    actif.autres.forEach((x) => { x.classList.remove('depot-avant'); x.classList.remove('depot-fin'); });
    courant.classList.remove('glisse'); courant.style.transform = '';
    actif = null;
  };
  poignee.addEventListener('pointerdown', (e) => {
    if (actif) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const tous = elements();
    const index = tous.indexOf(courant);
    if (index < 0 || tous.length < 2) return;
    e.preventDefault();
    try { poignee.setPointerCapture(e.pointerId); } catch (_) { /* navigateur sans capture : on suit quand même */ }
    actif = { index, autres: tous.filter((x) => x !== courant), y: e.clientY, depart: e.clientY, defilement0: env.defilement(), cible: index, raf: 0 };
    courant.classList.add('glisse');
    image();
  });
  poignee.addEventListener('pointermove', (e) => { if (actif) actif.y = e.clientY; });
  poignee.addEventListener('pointerup', (e) => {
    if (!actif) return;
    if (typeof e.clientY === 'number') actif.y = e.clientY;
    mesurer();
    const { cible, index } = actif;
    nettoyer();
    if (cible !== index) surDepot(cible);
  });
  poignee.addEventListener('pointercancel', nettoyer);
  poignee.addEventListener('contextmenu', (e) => e.preventDefault()); // appui long : pas de menu du navigateur
}
