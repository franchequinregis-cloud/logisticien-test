// Écran maintenu allumé (lot ergonomie) : verrou d'écran du navigateur (Screen Wake Lock) tant que l'écran affiché le demande,
// relâché après 5 minutes sans toucher. Ce module est seul à connaître l'interface du navigateur ; il ignore tout des écrans.
export const DELAI_INACTIVITE = 5 * 60 * 1000;

// verrou : navigator.wakeLock (ou null si l'appareil ne sait pas faire) ; doc : document (gestes et retour au premier plan).
export function creerEcranAllume({ verrou, doc, delai = DELAI_INACTIVITE }) {
  const disponible = !!(verrou && typeof verrou.request === 'function');
  let voulu = false; let expire = false; let tenu = null; let enDemande = false; let minuteur = null; let refuse = false;
  const visible = () => !doc || doc.visibilityState !== 'hidden';
  const arreterMinuteur = () => { if (minuteur !== null) { clearTimeout(minuteur); minuteur = null; } };
  function lacher() {
    const v = tenu; tenu = null;
    if (v) Promise.resolve(v.release()).catch(() => {});
  }
  async function ajuster() {
    if (!voulu || !visible()) return lacher();
    if (tenu || enDemande) return;
    enDemande = true;
    try {
      const v = await verrou.request('screen');
      refuse = false; tenu = v;
      // Le navigateur relâche de lui-même quand l'application passe au second plan : on le note, sans redemander en boucle.
      if (v.addEventListener) v.addEventListener('release', () => { if (tenu === v) tenu = null; });
    } catch (_) { refuse = true; } // refus de l'appareil (économie d'énergie…) : on retentera au prochain geste
    enDemande = false;
    if (!voulu || expire || !visible()) lacher(); // la situation a changé pendant la demande
  }
  function relancer() {
    arreterMinuteur(); expire = false;
    minuteur = setTimeout(() => { minuteur = null; expire = true; lacher(); }, delai);
    ajuster();
  }
  // Appelé à chaque affichage. Le délai démarre à l'arrivée sur l'écran ; un simple réaffichage ne le relance pas.
  function definir(oui) {
    if (!disponible || !!oui === voulu) return;
    voulu = !!oui;
    if (voulu) relancer(); else { arreterMinuteur(); lacher(); }
  }
  const geste = () => { if (voulu) relancer(); };
  if (disponible && doc && doc.addEventListener) {
    for (const t of ['pointerdown', 'keydown', 'wheel']) doc.addEventListener(t, geste, { capture: true, passive: true });
    doc.addEventListener('visibilitychange', () => { if (visible()) geste(); else lacher(); });
  }
  return { definir, disponible, refuse: () => refuse };
}
