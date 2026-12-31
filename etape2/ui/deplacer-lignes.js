// « Déplacer des lignes » entre groupes (4g-0.76), commun à l'éditeur de modèle et à la vue « Par groupe » :
// une case par ligne, puis une barre du bas avec la destination (un groupe, hors groupe, ou un nouveau groupe nommé sur place).
export const etatDeplacement = () => ({ sel: new Set(), destination: '', nom: '', erreur: null });
const HORS = '__hors'; const NOUVEAU = '__nouveau';

// groupes : [{ id (null = hors groupe), nom, lignes: [{ id, nom, detail }] }].
// surDeplacer({ ids, groupe_id } ou { ids, nouveau_nom }) renvoie un message d'erreur, ou rien si c'est fait.
export function zoneDeplacement(el, D, { groupes, surDeplacer, surAnnuler, surSelection = () => {} }) {
  const presentes = new Set(groupes.flatMap((g) => g.lignes.map((l) => l.id)));
  for (const id of D.sel) if (!presentes.has(id)) D.sel.delete(id);
  const compte = el('p', { class: 'depl-compte', 'data-id': 'depl-compte' });
  const erreur = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'depl-erreur' }, D.erreur || '');
  const montrer = (m) => { D.erreur = m || null; erreur.textContent = m || ''; };
  const champ = el('input', { type: 'text', maxlength: 200, value: D.nom, placeholder: 'Nom du nouveau groupe', 'aria-label': 'Nom du nouveau groupe', 'data-id': 'depl-nom' });
  champ.addEventListener('input', (ev) => { D.nom = ev.target.value; montrer(null); });
  const blocNom = el('div', { class: 'depl-nom' }, champ);
  const liste = el('select', { 'data-id': 'depl-destination', 'aria-label': 'Destination' },
    [{ v: '', l: 'Choisir la destination…' }, { v: HORS, l: 'Hors groupe de matériel' }, ...groupes.filter((g) => g.id).map((g) => ({ v: g.id, l: g.nom })), { v: NOUVEAU, l: 'Nouveau groupe…' }]
      .map((o) => el('option', { value: o.v, selected: D.destination === o.v }, o.l)));
  liste.addEventListener('change', (ev) => { D.destination = ev.target.value; montrer(null); majNom(); });
  const majNom = () => { blocNom.hidden = D.destination !== NOUVEAU; };
  const barre = el('div', { 'data-id': 'depl-barre' }, el('div', { class: 'confirm' }, compte, liste, blocNom, erreur,
    el('div', { class: 'bts-depl' },
      el('button', { 'data-id': 'depl-valider', onclick: async () => {
        if (D.destination === '') return montrer('Choisis une destination.');
        if (D.destination === NOUVEAU && !D.nom.trim()) return montrer('Donne un nom au nouveau groupe.');
        const ids = [...D.sel];
        const m = await surDeplacer(D.destination === NOUVEAU ? { ids, nouveau_nom: D.nom.trim() } : { ids, groupe_id: D.destination === HORS ? null : D.destination });
        if (m) montrer(m);
      } }, 'Déplacer'),
      el('button', { class: 'sec', 'data-id': 'depl-annuler', onclick: surAnnuler }, 'Annuler'))));
  const espace = el('div', { class: 'espace-deplacement', 'aria-hidden': 'true' });
  // La barre n'apparaît qu'avec au moins une ligne cochée.
  const majBarre = () => {
    const n = D.sel.size;
    compte.textContent = n + ' ligne' + (n > 1 ? 's' : '') + ' sélectionnée' + (n > 1 ? 's' : '');
    barre.setAttribute('class', n ? 'bandeau-fixe' : ''); barre.hidden = !n; espace.hidden = !n;
    surSelection(n);
  };
  const rangee = (l) => {
    const c = el('input', { type: 'checkbox', checked: D.sel.has(l.id), 'data-id': 'depl-case-' + l.id });
    c.addEventListener('change', (ev) => { if (ev.target.checked) D.sel.add(l.id); else D.sel.delete(l.id); montrer(null); majBarre(); });
    return el('label', { class: 'depl-ligne' }, c, el('span', { class: 'depl-texte' }, el('span', { class: 'article-nom' }, l.nom), el('span', { class: 'note' }, l.detail)));
  };
  majNom(); majBarre();
  return el('div', { 'data-id': 'zone-deplacement' },
    el('p', { class: 'note' }, 'Coche les articles à déplacer.'),
    groupes.filter((g) => g.lignes.length).map((g) => el('section', { class: 'carte', 'data-id': 'depl-groupe-' + (g.id || 'hors') }, el('h2', {}, g.nom), g.lignes.map(rangee))),
    barre, espace);
}
