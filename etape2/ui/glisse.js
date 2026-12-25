// Glissement des lignes de la préparation (4g-0.20). Utilise le navigateur : il ne se prouve pas dans les tests Node.
const lignes = () => (typeof document !== 'undefined' && document.querySelectorAll ? [...document.querySelectorAll('[data-id^="prepligne-"]')] : []);

export function mesurer() {
  return new Map(lignes().map((n) => [n.getAttribute('data-id'), n.getBoundingClientRect().top]));
}

// Chaque ligne part de son ancienne position et rejoint la nouvelle ; celle qu'on vient de cocher ou décocher passe au-dessus.
export function animer(avant, placement_id, duree) {
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const n of lignes()) {
    const haut = avant.get(n.getAttribute('data-id'));
    if (haut === undefined || !n.animate) continue;
    const ecart = haut - n.getBoundingClientRect().top;
    if (!ecart) continue;
    if (n.getAttribute('data-id') === 'prepligne-' + placement_id) { n.classList.add('en-glissement'); setTimeout(() => n.classList.remove('en-glissement'), duree); }
    n.animate([{ transform: 'translateY(' + ecart + 'px)' }, { transform: 'none' }], { duration: duree, easing: 'ease-in-out' });
  }
}

// Après un repli : si le haut du contenant est sorti de l'écran, on le ramène.
export function montrer(dataId) {
  if (typeof document === 'undefined' || !document.querySelector) return;
  const n = document.querySelector('[data-id="' + dataId + '"]');
  if (n && n.getBoundingClientRect && n.getBoundingClientRect().top < 0) n.scrollIntoView({ block: 'start' });
}
