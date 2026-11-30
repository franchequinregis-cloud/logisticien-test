// Petite aide pour construire l'écran sans innerHTML : les textes (noms de profils, etc.) ne sont jamais interprétés comme du HTML.
export function h(doc, tag, attrs = {}, ...enfants) {
  const el = doc.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const e of enfants.flat(Infinity)) { // à plat sur tous les niveaux : un navigateur refuse un tableau comme enfant
    if (e === null || e === undefined || e === false) continue;
    el.appendChild(typeof e === 'string' ? doc.createTextNode(e) : e);
  }
  return el;
}
