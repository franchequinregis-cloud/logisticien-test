// Barres d'onglets (4g-0.54) : on change d'onglet par un appui, ou par un glissement horizontal sur la barre elle-même.
// La pastille suit le doigt : vers la droite, l'onglet de droite. Un défilement vertical de la page ne change rien.
export const SEUIL = 30; // px

// Rang de l'onglet à ouvrir, ou null. bords : [gauche, droite] de chaque onglet ; x : position du doigt au lâcher.
export function ongletVise(bords, actif, dx, dy, x) {
  if (Math.abs(dx) < SEUIL || Math.abs(dx) < 1.5 * Math.abs(dy) || actif < 0) return null;
  const sens = dx > 0 ? 1 : -1;
  const sous = bords.findIndex(([g, d]) => x >= g && x <= d);
  const cible = sous >= 0 && (sous - actif) * sens > 0 ? sous : actif + sens;
  return cible >= 0 && cible < bords.length ? cible : null;
}

// Écoute posée une fois sur la racine : elle vaut pour toutes les barres, même redessinées.
export function activerBarres(racine) {
  if (!racine || !racine.addEventListener) return;
  let depart = null; let avaler = false;
  racine.addEventListener('pointerdown', (e) => {
    const barre = e.target && e.target.closest ? e.target.closest('.segment') : null;
    depart = barre && e.isPrimary !== false && !e.button ? { barre, x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  });
  racine.addEventListener('pointercancel', () => { depart = null; });
  racine.addEventListener('pointerup', (e) => {
    const d = depart; depart = null;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x; const dy = e.clientY - d.y;
    if (Math.abs(dx) < SEUIL) return; // simple appui : le bouton fait son travail
    const onglets = [...d.barre.querySelectorAll('.seg')];
    const i = ongletVise(onglets.map((b) => { const r = b.getBoundingClientRect(); return [r.left, r.right]; }),
      onglets.findIndex((b) => b.classList.contains('actif')), dx, dy, e.clientX);
    // Un glissement ne doit pas aussi compter comme un appui sur l'onglet de départ.
    avaler = true;
    setTimeout(() => { avaler = false; if (i !== null) onglets[i].click(); }, 0);
  });
  racine.addEventListener('click', (e) => { if (avaler) { e.preventDefault(); e.stopPropagation(); } }, true);
}
