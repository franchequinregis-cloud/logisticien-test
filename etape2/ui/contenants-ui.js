// Écran Contenants (étape 2d) : fiches individuelles (nom unique, type), sans stock. Modification en brouillon, validée par « Valider ».
import * as Ops from '../src/operations.js';
import { planifierRepere } from './repere.js';
import { listeContenants, groupesContenants, typesContenants } from '../src/inventaire-vue.js';
import { champRecherche, champTexte, champSelectFiltrable } from './champs.js';
import { definirPhotoContenant, retirerPhotoContenant } from '../src/photos.js';
import { vignettePhoto, panneauPhoto } from './photos-ui.js';
import { dessinContenant } from './dessins-contenants.js';
import { titreCategorie, adresseImageCategorie } from './cartes-categories.js';

// Image d'un groupe de type (4g-0.62) : le dessin du type ; « Type non précisé » : l'image « Sacs et contenants ».
const imageGroupe = (g) => dessinContenant(g.lignes[0].ref_type) || adresseImageCategorie('Sacs et contenants');

export const etatContenantsInitial = () => ({ q: '', ouvertes: new Set(), aOuvrir: null, repereEl: null, mode: 'liste', form: { nom: '', type: '' }, edition: new Map(), confirmer: null, erreur: null, message: null, photo: null, retirer: false, enCours: null });
export function reinitContenants(C) { C.ouvertes.clear(); C.aOuvrir = null; C.q = ''; C.mode = 'liste'; C.form = { nom: '', type: '' }; C.edition.clear(); C.confirmer = null; C.erreur = null; C.photo = null; C.retirer = false; }
const refType = (v) => (v === 'AUCUN' ? null : v);

export function pageContenants(ctx) {
  const { el, S } = ctx;
  const C = S.inv.cont;
  const zone = el('div', { 'data-id': 'zone-contenants' });
  const optionsType = (avecChoisir) => [...(avecChoisir ? [{ v: '', l: 'Choisir…' }] : []),
    ...typesContenants(S.etat).map((t) => ({ v: t.id, l: t.nom })), { v: 'AUCUN', l: 'Autre (type non précisé)' }];

  async function ajouterPhoto(c, fichier) {
    if (!fichier || C.enCours) return;
    C.enCours = c.id; C.erreur = null; C.retirer = false; majZone();
    try {
      const octets = await ctx.outils.reduirePhoto(fichier);
      const r = await ctx.ecrire((etat) => definirPhotoContenant(etat, { id: c.id, octets }));
      if (!r.ok) C.erreur = { id: c.id, message: r.message }; else C.photo = null;
    } catch (e) { C.erreur = { id: c.id, message: (e && e.message) || String(e) }; }
    C.enCours = null; majZone();
  }
  const choixPhoto = (c) => panneauPhoto(ctx, { cle: c.id, aPhoto: !!c.photo_id, enCours: C.enCours === c.id, retirer: C.retirer,
    question: 'Retirer la photo de ce contenant ?', surFichier: (f) => ajouterPhoto(c, f),
    demanderRetrait: () => { C.retirer = true; majZone(); }, garder: () => { C.retirer = false; majZone(); },
    fermer: () => { C.photo = null; C.retirer = false; C.erreur = null; majZone(); },
    confirmer: async () => {
      C.retirer = false;
      const r = await ctx.ecrire((etat) => retirerPhotoContenant(etat, { id: c.id }));
      if (!r.ok) C.erreur = { id: c.id, message: r.message }; else C.photo = null;
      majZone(); } });

  function carte(c) {
    const erreurNode = el('div', { class: 'erreur-champ' + (C.photo === c.id ? ' bloc-erreur' : ''), role: 'alert', 'data-id': 'erreur-contenant-' + c.id });
    const montrer = (m) => { C.erreur = m ? { id: c.id, message: m } : null; erreurNode.textContent = m || ''; };
    if (C.erreur && C.erreur.id === c.id) erreurNode.textContent = C.erreur.message;
    const enEdition = C.edition.has(c.id);
    if (!enEdition) {
      return el('div', { class: 'article', 'data-id': 'contenant-' + c.id },
        el('div', { class: 'ligne-contenant' },
          c.photo_id ? vignettePhoto(ctx, c.photo_id, 'Photo de ' + c.nom, 'vignette-' + c.id)
            : el('span', { class: 'cont-dessin', 'data-id': 'dessin-contenant-' + c.id }, dessinContenant(c.ref_type) ? el('img', { src: dessinContenant(c.ref_type), alt: '' }) : null),
          el('div', { class: 'ligne-corps' },
            el('div', { class: 'article-nom' }, c.nom, el('span', { class: 'badge' + (c.mobilise ? ' mobilise' : ' disponible'), 'data-id': 'etat-contenant-' + c.id }, c.mobilise ? 'Mobilisé' : 'Disponible')),
            el('div', { class: 'note' }, c.typeNom))),
        erreurNode,
        C.confirmer === c.id
          ? el('div', { class: 'confirm suppr', role: 'alert' }, el('p', {}, 'Supprimer ce contenant de ton inventaire ? '), el('div', { class: 'bts' },
              el('button', { class: 'danger', 'data-id': 'confirmer-suppression-' + c.id, onclick: async () => {
                C.confirmer = null;
                const r = await ctx.ecrire((etat) => Ops.supprimerContenant(etat, { id: c.id }));
                if (!r.ok) C.erreur = { id: c.id, message: r.message };
                majZone(); } }, 'Oui, supprimer'),
              el('button', { class: 'sec', 'data-id': 'annuler-suppression-' + c.id, onclick: () => { C.confirmer = null; majZone(); } }, 'Annuler')))
          : el('div', { class: 'actions inv-bts' },
              el('button', { class: 'sec', 'data-id': 'modifier-contenant-' + c.id, onclick: () => { C.erreur = null; C.confirmer = null; C.edition.set(c.id, { nom: c.nom, type: c.ref_type ? c.ref_type.id : 'AUCUN' }); majZone(); } }, 'Modifier'),
              el('button', { class: 'sec', 'data-id': 'photo-contenant-' + c.id, onclick: () => { C.erreur = null; C.retirer = false; C.photo = C.photo === c.id ? null : c.id; majZone(); } }, c.photo_id ? 'Gérer la photo' : 'Ajouter une photo'),
              el('button', { class: 'lien', 'data-id': 'supprimer-contenant-' + c.id, onclick: () => { C.erreur = null; C.confirmer = c.id; majZone(); } }, 'Supprimer')),
        C.photo === c.id && C.confirmer !== c.id ? choixPhoto(c) : null);
    }
    const b = C.edition.get(c.id);
    return el('div', { class: 'article en-edition', 'data-id': 'contenant-' + c.id },
      champTexte(el, b, 'nom', { libelle: 'Nom du contenant', id: 'nom-contenant-' + c.id, maxlength: 100, surChangement: () => montrer(null) }),
      champSelectFiltrable(el, b, 'type', optionsType(false), { libelle: 'Type', id: 'type-contenant-' + c.id, fixes: ['AUCUN'], surChangement: () => montrer(null) }),
      erreurNode,
      el('div', { class: 'actions deux' },
        el('button', { 'data-id': 'valider-contenant-' + c.id, onclick: async () => {
          const r = await ctx.ecrire((etat) => Ops.modifierContenant(etat, { id: c.id, nom: b.nom, ref_type: refType(b.type) }));
          if (!r.ok) return montrer(r.message);
          C.edition.delete(c.id); C.erreur = null; majZone(); } }, 'Valider'),
        el('button', { class: 'sec', 'data-id': 'annuler-contenant-' + c.id, onclick: () => { C.edition.delete(c.id); C.erreur = null; majZone(); } }, 'Annuler')));
  }
  function majZone() {
    if (!listeContenants(S.etat).length) C.aOuvrir = null;
    if (!listeContenants(S.etat).length) return zone.replaceChildren(el('p', { class: 'note', 'data-id': 'aucun-contenant' }, 'Aucun contenant. Ajoute ton premier sac, ta valise ou ta housse.'));
    const groupes = groupesContenants(S.etat, C.q);
    const total = groupes.reduce((n, g) => n + g.lignes.length, 0);
    if (!total) { C.aOuvrir = null; return zone.replaceChildren(el('p', { class: 'note', 'data-id': 'aucun-resultat-contenants' }, 'Aucun contenant ne correspond à cette recherche.')); }
    const recherche = C.q.trim() !== '';
    zone.replaceChildren(el('div', {}, groupes.map((g) => {
      if (C.aOuvrir && g.lignes.some((l) => l.id === C.aOuvrir)) C.ouvertes.add(g.titre); // le groupe du contenant qu'on vient de créer s'ouvre
      const d = el('details', { class: 'categorie', open: recherche || C.ouvertes.has(g.titre), 'data-id': 'groupe-contenants-' + g.titre },
        titreCategorie(el, g.titre, g.lignes.length, false, imageGroupe(g)), ...g.lignes.map((l) => { const n = carte(l); if (C.aOuvrir === l.id) C.repereEl = n; return n; }));
      d.addEventListener('toggle', (e) => { if (recherche) return; if (e.target.hasAttribute('open')) C.ouvertes.add(g.titre); else C.ouvertes.delete(g.titre); });
      return d;
    })));
    if (C.repereEl) planifierRepere(C.repereEl, ctx.outils);
    C.repereEl = null; C.aOuvrir = null;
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
      el('div', { class: 'actions empile' },
        el('button', { 'data-id': 'creer-contenant', onclick: async () => {
          if (f.type === '') return montrer('Choisis un type de contenant, ou « Autre ».');
          const r = await ctx.ecrire((etat) => Ops.creerContenant(etat, { nom: f.nom, ref_type: refType(f.type) }));
          if (!r.ok) return montrer(r.message);
          C.aOuvrir = r.id; C.message = 'Contenant « ' + f.nom.trim() + ' » ajouté.'; C.mode = 'liste'; C.form = { nom: '', type: '' }; ctx.rendre(); } }, 'Créer le contenant'),
        el('button', { class: 'sec', 'data-id': 'annuler-creation-contenant', onclick: () => { C.mode = 'liste'; C.form = { nom: '', type: '' }; ctx.rendre(); } }, 'Annuler'))));
  }
  const msg = C.message; C.message = null;
  const controles = listeContenants(S.etat).length
    ? champRecherche(el, { value: C.q, placeholder: 'Rechercher un contenant (nom ou type)', 'aria-label': 'Rechercher un contenant', 'data-id': 'recherche-contenants' },
        (t) => { C.q = t; majZone(); }).bloc : null;
  return el('div', {}, msg ? el('p', { class: 'ok', 'data-id': 'message-contenant' }, msg) : null,
    el('div', { class: 'ligne-actions actions empile' }, el('button', { 'data-id': 'ouvrir-creation-contenant', onclick: () => { C.mode = 'creation'; ctx.rendre(); } }, 'Ajouter un contenant')),
    controles, zone);
}
