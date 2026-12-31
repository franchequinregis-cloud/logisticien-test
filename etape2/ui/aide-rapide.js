// Bouton « ? » de l'en-tête (4g-0.80, sous le profil depuis la 4g-0.81) : l'Aide s'ouvre par-dessus l'écran en cours, sans le redessiner.
// Rien de ce qui est en train d'être saisi n'est touché ; « ‹ » ou le retour du téléphone ramène au même endroit.
import { pageAide } from './aide-ui.js';

export function creerAideRapide(ctx) {
  let hote = null; let attente = null;
  const win = () => (typeof window !== 'undefined' && window.addEventListener ? window : null);
  const element = () => hote || (hote = ctx().el('div', { class: 'aide-hote' }));
  const ouverte = () => element().hasAttribute('data-ouverte');
  function retirer() {
    element().replaceChildren(); element().removeAttribute('data-ouverte');
    const fin = attente; attente = null; if (fin) fin();
  }
  // Se ferme en dépilant l'entrée d'historique posée à l'ouverture (le retour du téléphone fait de même).
  function fermer() {
    if (!ouverte()) return Promise.resolve();
    const w = win();
    if (w && w.history && w.history.state && w.history.state.aide) return new Promise((r) => { attente = r; w.history.back(); });
    retirer(); return Promise.resolve();
  }
  // Lancer le guide quitte l'écran : on passe par « aller », qui demande confirmation si une saisie est en cours.
  async function versGuide(action) {
    await fermer();
    if (ctx().aller('accueil') !== false) await action();
  }
  function ouvrir() {
    const { el, S } = ctx();
    S.aideQ = '';
    element().replaceChildren(el('div', { class: 'aide-volet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Aide', 'data-id': 'aide-volet' },
      pageAide(ctx(), { retour: fermer, libelleRetour: 'Fermer l\'aide', surGuide: versGuide })));
    element().setAttribute('data-ouverte', '1');
    const w = win();
    if (w && w.history && w.history.pushState) w.history.pushState({ aide: 1 }, '');
  }
  const w = win();
  if (w) w.addEventListener('popstate', () => { if (ouverte()) retirer(); });
  const bouton = () => ctx().el('button', { class: 'aide-bouton', 'data-id': 'aide-rapide', 'aria-label': 'Aide', onclick: ouvrir }, ctx().el('span', { 'aria-hidden': 'true' }, '?'));
  return { element, bouton, fermer };
}
