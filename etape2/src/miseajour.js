// 4g-0.91 : copie de l'application sur l'appareil (sw.js) et arrivée d'une nouvelle version.
// La page ne fait qu'enregistrer sw.js, signaler qu'une version attend et demander sa mise en service.
export function suivreMiseAJour({ nav, recharger, doc = null, adresse = './sw.js' }) {
  const sw = nav && nav.serviceWorker;
  let enAttente = null; let demande = false; let avertir = () => {};
  const api = {
    prete: () => !!enAttente,
    surPrete(f) { avertir = f; if (enAttente) f(); },
    appliquer() { if (!enAttente) return; demande = true; enAttente.postMessage('activer'); },
  };
  if (!sw) return api; // navigateur sans cette possibilité : l'application reste en ligne, comme avant
  // Rechargement seulement après l'appui sur « Mettre à jour » : jamais au milieu d'une saisie.
  sw.addEventListener('controllerchange', () => { if (demande) { demande = false; recharger(); } });
  // Sans version déjà en service (première installation), il n'y a rien à mettre à jour.
  const signaler = (w) => { if (!w || !sw.controller) return; enAttente = w; avertir(); };
  const guetter = (w) => { if (!w) return; if (w.state === 'installed') return signaler(w); w.addEventListener('statechange', () => { if (w.state === 'installed') signaler(w); }); };
  Promise.resolve(sw.register(adresse)).then((reg) => {
    signaler(reg.waiting); guetter(reg.installing);
    reg.addEventListener('updatefound', () => guetter(reg.installing));
    // Une application installée reste longtemps en mémoire : on revérifie à chaque retour à l'écran.
    if (doc && doc.addEventListener) doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') Promise.resolve(reg.update()).catch(() => {}); });
  }).catch(() => {}); // échec d'enregistrement : aucune conséquence sur l'utilisation en ligne
  return api;
}
