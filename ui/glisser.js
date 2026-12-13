// Glisser-déposer par POIGNÉE (étape 3d). Évènements « pointer » : une seule logique pour le doigt et la souris.
// La poignée a `touch-action: none` (voir index.html) : le défilement de la page ne se mélange pas au geste de glissement.
// Pendant le glissement : l'élément saisi suit le doigt, et les autres éléments S'ÉCARTENT (translation) pour ouvrir la place où il tombera.
// Rien n'est modifié dans les données pendant le glissement ; au lâcher, `surDepot(position)` reçoit la position finale parmi les AUTRES éléments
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
// Décalage de chaque AUTRE élément pour ouvrir la place : ceux que l'élément saisi « enjambe » remontent (ou descendent) de sa hauteur.
// index = place de départ de l'élément saisi, cible = place d'arrivée (toutes deux comptées parmi les AUTRES, voir positionCible).
export function decalages(nbAutres, index, cible, h) {
  return Array.from({ length: nbAutres }, (_, j) => {
    if (cible > index && j >= index && j < cible) return -h;
    if (cible < index && j >= cible && j < index) return h;
    return 0;
  });
}

// poignee : l'élément qu'on saisit. courant : le BLOC déplacé (ligne entière, groupe entier). elements() : tous les blocs de la liste, dans l'ordre,
// courant compris. surDepot(position) : appelé au lâcher si la position a changé.
export function brancherGlisser(poignee, { courant, elements, surDepot }) {
  let actif = null;
  const mesurer = () => {
    actif.cible = positionCible(actif.milieux, actif.y + env.defilement());
    courant.style.transform = 'translateY(' + (actif.y - actif.depart + (env.defilement() - actif.defilement0)) + 'px)';
    const d = decalages(actif.autres.length, actif.index, actif.cible, actif.h);
    actif.autres.forEach((x, j) => { x.style.transform = d[j] ? 'translateY(' + d[j] + 'px)' : ''; });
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
    actif.autres.forEach((x) => { x.style.transform = ''; x.classList.remove('deplace'); });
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
    courant.classList.add('glisse'); // peut replier le bloc (voir index.html) : on mesure donc APRÈS
    const defilement0 = env.defilement();
    const rects = tous.map((x) => x.getBoundingClientRect());
    const moi = rects[index];
    const suivant = rects[index + 1]; const precedent = rects[index - 1];
    const ecart = suivant ? suivant.top - (moi.top + moi.height) : precedent ? moi.top - (precedent.top + precedent.height) : 0;
    const autres = tous.filter((x) => x !== courant);
    // Milieux au repos, en coordonnées de PAGE : ils ne bougent pas quand les autres blocs s'écartent (sinon la mesure tremblerait).
    const milieux = rects.filter((_, i) => i !== index).map((r) => r.top + r.height / 2 + defilement0);
    autres.forEach((x) => x.classList.add('deplace'));
    actif = { index, autres, milieux, h: moi.height + Math.max(0, ecart), y: e.clientY, depart: e.clientY, defilement0, cible: index, raf: 0 };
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
