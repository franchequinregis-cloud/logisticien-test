// Écran Contenants (étape 2d) : fiches individuelles (nom unique, type), sans stock. Modification en brouillon, validée par « Valider ».
import * as Ops from '../src/operations.js';
import { listeContenants, groupesContenants, typesContenants } from '../src/inventaire-vue.js';
import { champTexte, champSelectFiltrable } from './champs.js';

export const etatContenantsInitial = () => ({ q: '', tri: 'type', fermees: new Set(), mode: 'liste', form: { nom: '', type: '' }, edition: new Map(), confirmer: null, erreur: null, message: null });
export function reinitContenants(C) { C.q = ''; C.mode = 'liste'; C.form = { nom: '', type: '' }; C.edition.clear(); C.confirmer = null; C.erreur = null; }
const refType = (v) => (v === 'AUCUN' ? null : v);

export function pageContenants(ctx) {
  const { el, S } = ctx;
  const C = S.inv.cont;
  const zone = el('div', { 'data-id': 'zone-contenants' });
  const optionsType = (avecChoisir) => [...(avecChoisir ? [{ v: '', l: 'Choisir…' }] : []),
    ...typesContenants(S.etat).map((t) => ({ v: t.id, l: t.nom })), { v: 'AUCUN', l: 'Autre (type non précisé)' }];

  function carte(c) {
    const erreurNode = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-contenant-' + c.id });
    const montrer = (m) => { C.erreur = m ? { id: c.id, message: m } : null; erreurNode.textContent = m || ''; };
    if (C.erreur && C.erreur.id === c.id) erreurNode.textContent = C.erreur.message;
    const enEdition = C.edition.has(c.id);
    if (!enEdition) {
      return el('div', { class: 'article', 'data-id': 'contenant-' + c.id },
        el('div', { class: 'article-nom' }, c.nom, el('span', { class: 'badge' + (c.mobilise ? ' mobilise' : ''), 'data-id': 'etat-contenant-' + c.id }, c.mobilise ? 'Mobilisé' : 'Disponible')),
        el('div', { class: 'note' }, c.typeNom), erreurNode,
        C.confirmer === c.id
          ? el('div', { class: 'confirm' }, 'Supprimer ce contenant de ton inventaire ? ',
              el('button', { class: 'danger', 'data-id': 'confirmer-suppression-' + c.id, onclick: async () => {
                C.confirmer = null;
                const r = await ctx.ecrire((etat) => Ops.supprimerContenant(etat, { id: c.id }));
                if (!r.ok) C.erreur = { id: c.id, message: r.message };
                majZone(); } }, 'Oui, supprimer'),
              el('button', { class: 'sec', 'data-id': 'annuler-suppression-' + c.id, onclick: () => { C.confirmer = null; majZone(); } }, 'Annuler'))
          : el('div', { class: 'actions' },
              el('button', { 'data-id': 'modifier-contenant-' + c.id, onclick: () => { C.erreur = null; C.confirmer = null; C.edition.set(c.id, { nom: c.nom, type: c.ref_type ? c.ref_type.id : 'AUCUN' }); majZone(); } }, 'Modifier'),
              el('button', { class: 'lien', 'data-id': 'supprimer-contenant-' + c.id, onclick: () => { C.erreur = null; C.confirmer = c.id; majZone(); } }, 'Supprimer')));
    }
    const b = C.edition.get(c.id);
    return el('div', { class: 'article en-edition', 'data-id': 'contenant-' + c.id },
      champTexte(el, b, 'nom', { libelle: 'Nom du contenant', id: 'nom-contenant-' + c.id, maxlength: 100, surChangement: () => montrer(null) }),
      champSelectFiltrable(el, b, 'type', optionsType(false), { libelle: 'Type', id: 'type-contenant-' + c.id, fixes: ['AUCUN'], surChangement: () => montrer(null) }),
      erreurNode,
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'valider-contenant-' + c.id, onclick: async () => {
          const r = await ctx.ecrire((etat) => Ops.modifierContenant(etat, { id: c.id, nom: b.nom, ref_type: refType(b.type) }));
          if (!r.ok) return montrer(r.message);
          C.edition.delete(c.id); C.erreur = null; majZone(); } }, 'Valider'),
        el('button', { class: 'sec', 'data-id': 'annuler-contenant-' + c.id, onclick: () => { C.edition.delete(c.id); C.erreur = null; majZone(); } }, 'Annuler')));
  }
  function majZone() {
    if (!listeContenants(S.etat).length) return zone.replaceChildren(el('p', { class: 'note', 'data-id': 'aucun-contenant' }, 'Aucun contenant. Ajoute ton premier sac, ta valise ou ta housse.'));
    const groupes = groupesContenants(S.etat, C.q, C.tri);
    const total = groupes.reduce((n, g) => n + g.lignes.length, 0);
    if (!total) return zone.replaceChildren(el('p', { class: 'note', 'data-id': 'aucun-resultat-contenants' }, 'Aucun contenant ne correspond à cette recherche.'));
    const recherche = C.q.trim() !== '';
    zone.replaceChildren(el('div', {},
      el('p', { class: 'note', 'data-id': 'compte-contenants' }, total + ' contenant' + (total > 1 ? 's' : '') + (recherche ? (total > 1 ? ' trouvés' : ' trouvé') : '')),
      groupes.map((g) => {
        if (g.titre === null) return g.lignes.map(carte);
        const d = el('details', { class: 'categorie', open: recherche || !C.fermees.has(g.titre), 'data-id': 'groupe-contenants-' + g.titre },
          el('summary', {}, g.titre + ' (' + g.lignes.length + ')'), ...g.lignes.map(carte));
        d.addEventListener('toggle', (e) => { if (recherche) return; if (e.target.hasAttribute('open')) C.fermees.delete(g.titre); else C.fermees.add(g.titre); });
        return d;
      })));
  }
  majZone();

  if (C.mode === 'creation') {
    const f = C.form;
    const erreurNode = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-formulaire-contenant' });
    const montrer = (m) => { erreurNode.textContent = m || ''; };
    return el('div', {}, el('section', { class: 'carte' }, el('h2', {}, 'Nouveau contenant'),
      champTexte(el, f, 'nom', { libelle: 'Nom (unique dans ton profil)', id: 'nom-nouveau-contenant', maxlength: 100, surChangement: () => montrer(null) }),
      champSelectFiltrable(el, f, 'type', optionsType(true), { libelle: 'Type', id: 'type-nouveau-contenant', fixes: ['AUCUN'], surChangement: () => montrer(null) }),
      erreurNode,
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'creer-contenant', onclick: async () => {
          if (f.type === '') return montrer('Choisis un type de contenant, ou « Autre ».');
          const r = await ctx.ecrire((etat) => Ops.creerContenant(etat, { nom: f.nom, ref_type: refType(f.type) }));
          if (!r.ok) return montrer(r.message);
          C.message = 'Contenant « ' + f.nom.trim() + ' » ajouté.'; C.mode = 'liste'; C.form = { nom: '', type: '' }; ctx.rendre(); } }, 'Créer le contenant'),
        el('button', { class: 'sec', 'data-id': 'annuler-creation-contenant', onclick: () => { C.mode = 'liste'; C.form = { nom: '', type: '' }; ctx.rendre(); } }, 'Annuler'))));
  }
  const msg = C.message; C.message = null;
  const controles = listeContenants(S.etat).length ? el('div', {},
    el('div', { class: 'segment' },
      el('button', { class: 'seg' + (C.tri === 'type' ? ' actif' : ''), 'data-id': 'tri-type', onclick: () => { C.tri = 'type'; ctx.rendre(); } }, 'Par type'),
      el('button', { class: 'seg' + (C.tri === 'nom' ? ' actif' : ''), 'data-id': 'tri-nom', onclick: () => { C.tri = 'nom'; ctx.rendre(); } }, 'Par nom')),
    el('input', { type: 'text', value: C.q, placeholder: 'Rechercher un contenant (nom ou type)', 'aria-label': 'Rechercher un contenant', 'data-id': 'recherche-contenants',
      oninput: (e) => { C.q = e.target.value; majZone(); } })) : null;
  return el('div', {}, msg ? el('p', { class: 'ok', 'data-id': 'message-contenant' }, msg) : null,
    el('div', { class: 'ligne-actions' }, el('button', { 'data-id': 'ouvrir-creation-contenant', onclick: () => { C.mode = 'creation'; ctx.rendre(); } }, 'Ajouter un contenant')),
    controles, zone);
}
