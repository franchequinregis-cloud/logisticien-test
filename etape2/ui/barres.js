// Barres d'onglets (4g-0.55) : la pastille accompagne le doigt, ou glisse jusqu'à l'onglet touché ; la page change à l'arrivée.
// Le contenu sous la barre ne bouge pas. Un défilement vertical de la page ne change rien.
export const SEUIL = 30;   // px : longueur d'un coup de doigt vif
export const VIF = 300;    // ms : durée au-dessous de laquelle un coup de doigt passe à l'onglet voisin
export const DUREE = 200;  // ms : glissement de la pastille
const DEPART = 8;          // px avant que la pastille ne suive

// Rang de l'onglet où la pastille se cale au lâcher. centres : milieux des onglets ; centre : milieu de la pastille.
export function ongletVise(centres, actif, centre, dx, duree) {
  let cible = 0;
  for (let i = 1; i < centres.length; i++) if (Math.abs(centres[i] - centre) < Math.abs(centres[cible] - centre)) cible = i;
  if (cible === actif && duree < VIF && Math.abs(dx) >= SEUIL) {
    const voisin = actif + (dx > 0 ? 1 : -1);
    if (voisin >= 0 && voisin < centres.length) cible = voisin;
  }
  return cible;
}

const sansAnimation = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const ongletsDe = (barre) => [...barre.querySelectorAll(':scope > .seg')];

// La pastille porte une copie blanche des libellés, fixe par rapport à la barre : le texte blanchit là où elle passe.
function poserPastille(barre) {
  const onglets = ongletsDe(barre);
  const i = onglets.findIndex((b) => b.classList.contains('actif'));
  if (i < 0 || !onglets[i].offsetWidth) return null;
  const doc = barre.ownerDocument;
  // Mesures exactes : une largeur arrondie au pixel couperait les libellés longs autrement que dans la barre.
  const bord = barre.getBoundingClientRect().left;
  const places = onglets.map((o) => { const r = o.getBoundingClientRect(); return { g: r.left - bord, l: r.width }; });
  const pastille = doc.createElement('div'); pastille.className = 'pastille'; pastille.setAttribute('aria-hidden', 'true');
  const textes = doc.createElement('div'); textes.className = 'pastille-textes';
  onglets.forEach((b, k) => {
    const c = b.cloneNode(true);
    c.removeAttribute('data-id'); c.removeAttribute('aria-pressed'); c.tabIndex = -1; c.classList.add('actif');
    Object.assign(c.style, { left: places[k].g + 'px', width: places[k].l + 'px', height: b.offsetHeight + 'px' });
    textes.appendChild(c);
  });
  pastille.appendChild(textes);
  Object.assign(pastille.style, { top: onglets[i].offsetTop + 'px', height: onglets[i].offsetHeight + 'px' });
  const placer = (g, l, anime) => {
    const t = anime ? 'left ' + DUREE + 'ms ease-out' : 'none';
    pastille.style.transition = t; textes.style.transition = t;
    pastille.style.left = g + 'px'; pastille.style.width = l + 'px'; textes.style.left = -g + 'px';
  };
  placer(places[i].g, places[i].l, false);
  barre.appendChild(pastille); barre.classList.add('en-mouvement');
  void pastille.offsetWidth; // le navigateur retient la position de départ avant d'animer
  return { barre, onglets, places, actif: i, placer, retirer: () => { pastille.remove(); barre.classList.remove('en-mouvement'); } };
}

// Écoute posée une fois sur la racine : elle vaut pour toutes les barres, même redessinées.
export function activerBarres(racine) {
  if (!racine || !racine.addEventListener) return;
  let geste = null; let avaler = false; let passer = false; let occupe = false;

  // Amène la pastille sur l'onglet voulu, puis l'ouvre.
  const arriver = (p, cible) => {
    occupe = true;
    p.placer(p.places[cible].g, p.places[cible].l, !sansAnimation());
    setTimeout(() => {
      occupe = false; p.retirer();
      if (cible !== p.actif) { passer = true; p.onglets[cible].click(); passer = false; }
    }, sansAnimation() ? 0 : DUREE);
  };

  racine.addEventListener('pointerdown', (e) => {
    const barre = !occupe && e.target && e.target.closest ? e.target.closest('.segment') : null;
    geste = barre && e.isPrimary !== false && !e.button ? { barre, x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, p: null } : null;
  });
  racine.addEventListener('pointermove', (e) => {
    const g = geste;
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x; const dy = e.clientY - g.y;
    if (!g.p) {
      if (Math.abs(dx) < DEPART && Math.abs(dy) < DEPART) return;
      if (Math.abs(dx) < 1.5 * Math.abs(dy)) { geste = null; return; } // geste vertical : la page défile
      g.p = poserPastille(g.barre);
      if (!g.p) { geste = null; return; }
    }
    const { places, actif } = g.p;
    const gauche = Math.min(places[places.length - 1].g, Math.max(places[0].g, places[actif].g + dx));
    g.gauche = gauche; g.p.placer(gauche, places[actif].l, false);
  });
  racine.addEventListener('pointercancel', () => {
    const g = geste; geste = null;
    if (g && g.p) arriver(g.p, g.p.actif);
  });
  racine.addEventListener('pointerup', (e) => {
    const g = geste; geste = null;
    if (!g || e.pointerId !== g.id || !g.p) return; // simple appui : traité au clic
    const { places, actif } = g.p;
    const centres = places.map((o) => o.g + o.l / 2);
    avaler = true; setTimeout(() => { avaler = false; }, 0); // un glissement ne compte pas aussi comme un appui
    arriver(g.p, ongletVise(centres, actif, g.gauche + places[actif].l / 2, e.clientX - g.x, e.timeStamp - g.t));
  });
  racine.addEventListener('click', (e) => {
    if (passer) return;
    const bouton = e.target && e.target.closest ? e.target.closest('.segment > .seg') : null;
    if (avaler || (occupe && bouton)) { e.preventDefault(); e.stopPropagation(); return; }
    if (!bouton || bouton.classList.contains('actif') || sansAnimation()) return;
    const p = poserPastille(bouton.parentNode);
    if (!p) return; // pas de mise en page mesurable : le bouton fait son travail
    e.preventDefault(); e.stopPropagation();
    arriver(p, p.onglets.indexOf(bouton));
  }, true);
}
