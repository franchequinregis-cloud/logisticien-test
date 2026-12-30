// Faux DOM minimal pour tester les écrans sous Node (pas de navigateur). Ne couvre QUE ce qu'utilisent les écrans.
class Noeud {
  constructor(tag) { this.tag = tag; this.attrs = {}; this.enfants = []; this.ecouteurs = {}; this.value = ''; this._texte = null; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'disabled') this.disabled = true; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'disabled') this.disabled = false; }
  async declencher(ev, donnees = {}) { for (const f of this.ecouteurs[ev] || []) await f({ target: this, preventDefault() {}, ...donnees }); }
  get style() { return this._style || (this._style = {}); }
  get classList() {
    const self = this;
    const liste = () => (self.attrs.class || '').split(/\s+/).filter(Boolean);
    return { add: (c) => { const l = liste(); if (!l.includes(c)) { l.push(c); self.attrs.class = l.join(' '); } },
      remove: (c) => { self.attrs.class = liste().filter((x) => x !== c).join(' '); }, contains: (c) => liste().includes(c) };
  }
  getBoundingClientRect() { return this.rect || { top: 0, height: 0 }; }
  setPointerCapture() {}
  releasePointerCapture() {}
  // Comme un vrai navigateur : seuls des noeuds (ou, pour replaceChildren, du texte) sont acceptés. Un tableau lève une erreur.
  appendChild(n) { verifierNoeud(n, 'appendChild'); this.enfants.push(n); return n; }
  replaceChildren(...ns) { for (const n of ns) { if (typeof n !== 'string') verifierNoeud(n, 'replaceChildren'); } this.enfants = ns.map((n) => (typeof n === 'string' ? new Texte(n) : n)); }
  addEventListener(ev, f) { (this.ecouteurs[ev] = this.ecouteurs[ev] || []).push(f); }
  get textContent() { return this._texte !== null ? this._texte : this.enfants.map((e) => e.textContent).join(''); }
  set textContent(t) { this._texte = t; this.enfants = []; }
  async cliquer() {
    if (this.disabled) return;
    for (const f of this.ecouteurs.click || []) await f({ target: this });
  }
}
function verifierNoeud(n, ou) {
  if (!(n instanceof Noeud) && !(n instanceof Texte)) throw new TypeError("Échec de '" + ou + "' : le paramètre n'est pas de type 'Node' (reçu : " + (Array.isArray(n) ? 'un tableau' : typeof n) + ').');
}
class Texte { constructor(t) { this.t = t; } get textContent() { return this.t; } }
export function fauxDocument() {
  return { createElement: (t) => new Noeud(t), createTextNode: (t) => new Texte(t) };
}
export function chercher(n, id) {
  if (n.attrs && n.attrs['data-id'] === id) return n;
  for (const e of n.enfants || []) { const r = e.attrs ? chercher(e, id) : null; if (r) return r; }
  return null;
}
export const nouvelleRacine = () => new Noeud('div');
// Laisse les promesses en attente se terminer.
export const attendre = () => new Promise((r) => setTimeout(r, 0));

// 4g-0.29 : « Par groupe » arrive replié. Les tests écrits pour les lignes affichées déplient comme l'utilisateur, avec « Tout déplier ».
export async function deplierGroupes(racine) {
  const b = chercher(racine, 'cl-tout-plier');
  if (b && b.textContent === 'Tout déplier') { await b.cliquer(); await attendre(); }
}
