// Écran « Check-list » d'un événement (étape 4b-2) : lignes par groupe, ajout d'un modèle (avec choix des lignes), ajout d'un article,
// groupes, quantité, note, déplacement, retrait, association d'un contenant, « Enregistrer comme modèle ».
// Chaque action s'enregistre aussitôt (maître §8.4) : pas de brouillon ici. Seule la zone de la check-list est redessinée.
// Les coches, le rangement et le chargement arrivent en 4c et 4d.
import { etatDeplacement, zoneDeplacement } from './deplacer-lignes.js';
import * as Ops from '../src/operations.js';
import * as K from '../src/checklist.js';
import * as V from '../src/evenements.js';
import * as M from '../src/modeles.js';
import { avecVignette } from './modeles-ui.js';
import { cleRef, nomCle } from '../src/ids.js';
import { vignettePhoto } from './photos-ui.js';
import { dessinContenant } from './dessins-contenants.js';
import { picto } from './pictos.js';
import { formaterQuantite, listeContenants, groupesContenants, typesContenants } from '../src/inventaire-vue.js';
import { champRecherche, champSelectFiltrable } from './champs.js';
import { vuePreparation, etatPreparationInitial } from './preparation-ui.js';
import { vueChargement } from './chargement-ui.js';
import { texteExemplaires } from './accords.js';
import { planifierReperes } from './repere.js';
import { vueChoisirArticle, ouvrirChoisirArticle } from './variante-ui.js';
import { panneauManques, alerteLigne } from './manques-ui.js';

export const etatChecklistInitial = () => ({
  evenement_id: null, mode: 'liste', vue: 'preparation', prep: etatPreparationInitial(), ouvert: null, message: null, erreur: null,
  // Repère (4c-3f) : éléments à localiser à la prochaine apparition de la liste ; `repereNoeuds` : leurs noeuds, collectés pendant le dessin.
  cibles: { besoins: new Set(), groupe: null, contenants: new Set() }, repereNoeuds: [], listeAffichee: false,
  modele: { onglet: null, q: '', choisi: null, cles: null, doublons: null, erreur: null },
  article: { q: '', groupe_id: '', dernier: null, erreur: null, doublon: null },
  groupe: { nouveau: false, nom: '', renommer: null, erreur: null },
  deplies: new Set(), // 4g-0.29 : groupes dépliés dans « Par groupe » ; repliés à l'ouverture, sans mémoire
  ligne: { retirer: null, erreur: null, associer: null },
  enreg: null, choisir: null,
  depl: null, // 4g-0.76 : « Déplacer des lignes » dans « Par groupe »
  recherche: '', // 4g-0.34 : recherche d'un article de la check-list dans « Par groupe »
  charg: { erreur: null, signal: null, signalEl: null, aide: false }, // 4d-2 : vue « Chargement »
  manques: { ouvert: false, prio: null }, // 4c-4 : panneau des manques prévisionnels replié par défaut ; `prio` : article dont on choisit la priorité
});
const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');

export function pageChecklist(ctx, e) {
  const { el, S } = ctx; const E = S.evt;
  if (!E.cl || E.cl.evenement_id !== e.id) {
    E.cl = { ...etatChecklistInitial(), evenement_id: e.id };
    // Vue ouverte par défaut : « Préparation par contenant » ; check-list vide : « Par groupe » (rien à montrer par contenant).
    if (!K.checklistAffichable(S.etat, V.checklistDeEvenement(S.etat, e.id).id).nb_lignes) E.cl.vue = 'groupe';
  }
  const CL = E.cl; const actif = e.statut === 'actif';
  const racine = el('div', { 'data-id': 'zone-checklist' });
  const sports = ctx.donnees.sports || []; const references = ctx.donnees.references || [];
  const idChecklist = () => V.checklistDeEvenement(S.etat, e.id).id;
  let manques = [];
  const dessiner = () => {
    CL.repereNoeuds = []; CL.listeAffichee = false;
    manques = actif ? K.manquesPourEvenement(S.etat, e.id) : []; // alertes prévisionnelles (4c-4), recalculées à chaque affichage
    if (!manques.length) { CL.manques.prio = null; CL.manques.ouvert = false; }
    racine.replaceChildren(...[contenu()].flat(Infinity).filter(Boolean)); // à plat : un navigateur refuse un tableau comme enfant
    // Repère : une fois la liste affichée, on centre l'écran sur ce qui vient d'arriver (une seule fois) et on le surligne.
    if (CL.listeAffichee) {
      if (CL.repereNoeuds.length) planifierReperes(CL.repereNoeuds, ctx.outils);
      CL.cibles = { besoins: new Set(), groupe: null, contenants: new Set() }; CL.repereNoeuds = [];
    }
    if (ctx.majEcran) ctx.majEcran(); // on change de vue sans réafficher toute l'application
  };
  // Besoins de la check-list avec leur quantité : sert à repérer ce qu'un ajout a créé ou augmenté.
  const besoinsQ = () => new Map(S.etat.lister('checklist_besoins', (b) => b.checklist_id === idChecklist()).map((b) => [b.id, b.quantite_requise]));
  const reperesDepuis = (avant) => { for (const [id, q] of besoinsQ()) if (!avant.has(id) || avant.get(id) !== q) CL.cibles.besoins.add(id); };
  const ouvrirMode = (mode) => { CL.mode = mode; CL.message = null; CL.erreur = null; dessiner(); };
  const retourListe = () => { CL.mode = 'liste'; CL.modele = etatChecklistInitial().modele; CL.article = etatChecklistInitial().article; CL.choisir = null; dessiner(); };

  // Bannière fixe au-dessus des onglets du bas (confirmations), comme pour les modèles et les événements.
  const bandeauConfirm = (id, texte, ...boutons) => el('div', { class: 'bandeau-fixe bandeau-doublon', 'data-id': 'bandeau-' + id },
    el('div', { class: 'confirm', role: 'alert', 'data-id': id }, texte, el('div', { class: 'deux-boutons' }, ...boutons)));

  // Exécute une écriture et revient sur l'écran : message de succès ou message d'erreur de la logique.
  async function agir(fn, succes) {
    const r = await ctx.ecrire(fn);
    if (!r.ok) CL.erreur = r.message; else { CL.erreur = null; if (succes) CL.message = succes(r); }
    dessiner(); return r;
  }
  const texteQuantite = (l) => formaterQuantite(l.quantite, l.unite || 'unité');

  // ---------- Liste ----------
  function pastilleContenant(l) {
    return l.est_contenant ? el('span', { class: 'badge mobilise', 'data-id': 'pastille-contenant-' + l.besoin_id }, l.contenant_associe_nom ? 'Contenant : ' + l.contenant_associe_nom : 'Choisis ton contenant') : null;
  }
  // 4g-0.26 : la photo du contenant ; sans photo, le dessin de son type ; type sans dessin : case vide, pour garder l'alignement.
  function imageContenant(c) {
    if (c.photo_id) return vignettePhoto(ctx, c.photo_id, '', 'assoc-photo-' + c.id, 'vignette petite');
    const src = dessinContenant(c.ref_type);
    return src ? el('img', { class: 'vignette petite dessin', src, alt: '', 'data-id': 'assoc-dessin-' + c.id }) : el('span', { class: 'vignette petite vide', 'aria-hidden': 'true' });
  }
  function panneauAssocier(l, vue) {
    const A = CL.ligne.associer;
    const erreur = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'assoc-erreur-' + l.besoin_id });
    const montrer = (m) => { erreur.textContent = m || ''; };
    if (A.mode === 'choisir') {
      // Contenants non déjà utilisés par une autre ligne de cette check-list ; recherche par mots clés dans le nom ET dans le type,
      // résultats rangés par type comme dans l'Inventaire. La liste seule est redessinée pendant la frappe.
      const pris = new Set(vue.groupes.flatMap((g) => g.lignes).filter((x) => x.besoin_id !== l.besoin_id && x.contenant_associe_id).map((x) => x.contenant_associe_id));
      const libres = listeContenants(S.etat).filter((c) => !pris.has(c.id));
      const nomChoisi = () => { const c = libres.find((x) => x.id === A.choix); return c ? c.nom + ' (' + c.typeNom + ')' : null; };
      const selection = el('p', { class: 'note', role: 'status', 'data-id': 'assoc-selection-' + l.besoin_id });
      const majSelection = () => { selection.textContent = nomChoisi() ? 'Sélection : ' + nomChoisi() : 'Aucun contenant sélectionné.'; };
      const zone = el('div', { class: 'assoc-liste', 'data-id': 'assoc-liste-' + l.besoin_id });
      const majListe = () => {
        const ids = new Set(libres.map((c) => c.id));
        const groupes = groupesContenants(S.etat, A.q).map((g) => ({ ...g, lignes: g.lignes.filter((c) => ids.has(c.id)) })).filter((g) => g.lignes.length);
        if (!groupes.length) return zone.replaceChildren(el('p', { class: 'note', 'data-id': 'assoc-aucun-resultat-' + l.besoin_id }, 'Aucun contenant ne correspond à ta recherche.'));
        zone.replaceChildren(...groupes.map((g) => el('div', {}, el('h2', {}, g.titre),
          g.lignes.map((c) => el('button', { class: 'ligne assoc' + (A.choix === c.id ? ' choisi' : ''), 'data-id': 'assoc-choisir-' + c.id, 'aria-pressed': A.choix === c.id ? 'true' : 'false',
            onclick: () => { A.choix = c.id; montrer(null); majSelection(); majListe(); } }, imageContenant(c), el('span', { class: 'article-nom' }, c.nom), A.choix === c.id ? el('span', { class: 'badge' }, 'Sélectionné') : null)))));
      };
      majSelection(); majListe();
      const recherche = champRecherche(el, { value: A.q || '', placeholder: 'Rechercher un contenant (nom ou type)', 'aria-label': 'Rechercher un contenant', 'data-id': 'assoc-recherche-' + l.besoin_id },
        (t) => { A.q = t; majListe(); }).bloc;
      return el('div', { class: 'carte', 'data-id': 'assoc-panneau-' + l.besoin_id },
        el('h2', { class: 'titre-contenants' }, 'Associer un de mes contenants'),
        libres.length ? el('div', {}, recherche, selection, zone) : el('p', { class: 'note', 'data-id': 'assoc-aucun-' + l.besoin_id }, 'Aucun contenant disponible : crées-en un.'),
        erreur,
        el('div', { class: 'actions empile' },
          libres.length ? el('button', { 'data-id': 'assoc-valider-' + l.besoin_id, onclick: async () => {
            if (!A.choix || !nomChoisi()) return montrer('Choisis un contenant.');
            const r = await agir((etat) => Ops.associerContenant(etat, { besoin_id: l.besoin_id, contenant_id: A.choix }), () => 'Contenant associé à « ' + l.nom + ' ».');
            if (r.ok) CL.ligne.associer = null; dessiner(); } }, 'Associer') : null,
          el('button', { class: 'sec', 'data-id': 'assoc-creer-' + l.besoin_id, onclick: () => { A.mode = 'creer'; dessiner(); } }, 'Créer un nouveau contenant'),
          el('button', { class: 'lien', 'data-id': 'assoc-annuler-' + l.besoin_id, onclick: () => { CL.ligne.associer = null; dessiner(); } }, 'Annuler')));
    }
    const types = typesContenants(S.etat);
    const optionsType = [{ v: '', l: 'Choisir…' }, ...types.map((t) => ({ v: t.id, l: t.nom })), { v: 'AUCUN', l: 'Autre (type non précisé)' }];
    const nomInput = el('input', { type: 'text', maxlength: 100, value: A.nom, placeholder: 'Nom du contenant', 'aria-label': 'Nom du nouveau contenant', 'data-id': 'assoc-nom-' + l.besoin_id });
    const saisie = (ev) => { A.nom = ev.target.value; montrer(null); };
    nomInput.addEventListener('input', saisie); nomInput.addEventListener('change', saisie);
    return el('div', { class: 'carte', 'data-id': 'assoc-panneau-' + l.besoin_id },
      el('h2', { class: 'titre-contenants' }, 'Nouveau contenant'),
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Nom (unique dans ton profil)'), nomInput),
      champSelectFiltrable(el, A, 'type', optionsType, { libelle: 'Type', id: 'assoc-type-' + l.besoin_id, fixes: ['AUCUN'], surChangement: () => montrer(null) }),
      erreur,
      el('div', { class: 'actions empile' },
        el('button', { 'data-id': 'assoc-creer-valider-' + l.besoin_id, onclick: async () => {
          if (!String(A.nom).trim()) return montrer('Le nom du contenant est obligatoire.');
          if (A.type === '') return montrer('Choisis un type de contenant, ou « Autre ».');
          const c = await ctx.ecrire((etat) => Ops.creerContenant(etat, { nom: A.nom, ref_type: A.type === 'AUCUN' ? null : A.type }));
          if (!c.ok) return montrer(c.message);
          const r = await ctx.ecrire((etat) => Ops.associerContenant(etat, { besoin_id: l.besoin_id, contenant_id: c.id }));
          CL.ligne.associer = null;
          if (!r.ok) CL.erreur = 'Contenant « ' + A.nom.trim() + ' » créé dans ton inventaire, mais pas associé : ' + r.message;
          else CL.message = 'Contenant « ' + A.nom.trim() + ' » créé et associé à « ' + l.nom + ' ».';
          dessiner(); } }, 'Créer et associer'),
        el('button', { class: 'sec', 'data-id': 'assoc-retour-' + l.besoin_id, onclick: () => { A.mode = 'choisir'; dessiner(); } }, 'Retour'),
        el('button', { class: 'lien', 'data-id': 'assoc-annuler-' + l.besoin_id, onclick: () => { CL.ligne.associer = null; dessiner(); } }, 'Annuler')));
  }
  function detailLigne(l, vue) {
    const erreur = CL.ligne.erreur && CL.ligne.erreur.besoin_id === l.besoin_id ? CL.ligne.erreur.message : null;
    const changerQuantite = async (q) => {
      CL.ligne.erreur = null;
      const r = await ctx.ecrire((etat) => Ops.modifierQuantiteBesoin(etat, { besoin_id: l.besoin_id, quantite: q }));
      if (!r.ok) CL.ligne.erreur = { besoin_id: l.besoin_id, message: r.message };
      else signalerRangement(l.nom, r.range_dans);
      dessiner();
    };
    const champQ = el('input', { type: 'text', inputmode: 'numeric', value: String(l.quantite), 'aria-label': 'Quantité de ' + l.nom, 'data-id': 'ligne-quantite-' + l.besoin_id });
    champQ.addEventListener('change', (ev) => {
      const t = String(ev.target.value).trim();
      if (!/^\d+$/.test(t) || Number(t) < 1) { CL.ligne.erreur = { besoin_id: l.besoin_id, message: 'La quantité doit être un nombre entier d\'au moins 1.' }; return dessiner(); }
      if (Number(t) !== l.quantite) changerQuantite(Number(t));
    });
    const champNote = el('input', { type: 'text', maxlength: 500, value: l.note || '', placeholder: 'Note (facultative)', 'aria-label': 'Note de ' + l.nom, 'data-id': 'ligne-note-' + l.besoin_id });
    champNote.addEventListener('change', async (ev) => {
      const r = await ctx.ecrire((etat) => K.modifierNote(etat, { besoin_id: l.besoin_id, note: ev.target.value }));
      if (!r.ok) CL.ligne.erreur = { besoin_id: l.besoin_id, message: r.message };
      dessiner();
    });
    const optionsGroupe = [{ v: '', l: 'Hors groupe de matériel' }, ...vue.groupes.filter((g) => g.id).map((g) => ({ v: g.id, l: g.nom }))];
    const groupeActuel = vue.groupes.find((g) => g.lignes.some((x) => x.besoin_id === l.besoin_id));
    const selGroupe = el('select', { 'data-id': 'ligne-groupe-' + l.besoin_id, 'aria-label': 'Groupe de ' + l.nom },
      optionsGroupe.map((o) => el('option', { value: o.v, selected: (groupeActuel && groupeActuel.id ? groupeActuel.id : '') === o.v }, o.l)));
    selGroupe.addEventListener('change', async (ev) => {
      const r = await ctx.ecrire((etat) => K.deplacerBesoinDansGroupe(etat, { besoin_id: l.besoin_id, groupe_id: ev.target.value === '' ? null : ev.target.value }));
      if (r.ok) CL.deplies.add(ev.target.value || 'hors');
      if (!r.ok) CL.ligne.erreur = { besoin_id: l.besoin_id, message: r.message };
      dessiner();
    });
    const confirmerRetrait = CL.ligne.retirer === l.besoin_id;
    return el('div', { class: 'detail-ligne', 'data-id': 'detail-' + l.besoin_id },
      el('div', { class: 'qte-ligne' },
        el('button', { class: 'sec', 'data-id': 'ligne-moins-' + l.besoin_id, 'aria-label': 'Moins', disabled: l.quantite <= 1, onclick: () => changerQuantite(l.quantite - 1) }, '−'),
        champQ,
        el('button', { class: 'sec', 'data-id': 'ligne-plus-' + l.besoin_id, 'aria-label': 'Plus', onclick: () => changerQuantite(l.quantite + 1) }, '+')),
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Groupe'), selGroupe),
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Note'), champNote),
      !l.est_contenant && (l.nb_variantes > 0 || l.est_variante) ? el('div', { class: 'actions empile' }, el('button', { class: 'sec', 'data-id': 'ligne-choisir-' + l.besoin_id, onclick: () => { ouvrirChoisirArticle(CL, S, l.besoin_id); dessiner(); } }, 'Choisir mon article')) : null,
      l.est_contenant ? el('div', { class: 'actions empile' }, el('button', { class: 'sec', 'data-id': 'ligne-associer-' + l.besoin_id,
        onclick: () => { CL.ligne.associer = { besoin_id: l.besoin_id, mode: 'choisir', choix: '', q: '', nom: '', type: l.ref.source === 'bibliotheque' && typesContenants(S.etat).some((t) => t.id === l.ref.id) ? l.ref.id : '' }; dessiner(); } },
        l.contenant_associe_id ? 'Changer de contenant' : 'Associer un de mes contenants')) : null,
      CL.ligne.associer && CL.ligne.associer.besoin_id === l.besoin_id ? panneauAssocier(l, vue) : null,
      erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-ligne-' + l.besoin_id }, erreur) : null,
      confirmerRetrait
        ? el('div', { class: 'confirm suppr', role: 'alert', 'data-id': 'confirmation-retrait-' + l.besoin_id }, el('p', {}, 'Retirer « ' + l.nom + ' » de la check-list ? '), el('div', { class: 'bts' },
            el('button', { class: 'danger', 'data-id': 'ligne-retirer-confirmer-' + l.besoin_id, onclick: async () => {
              CL.ligne.retirer = null; CL.ouvert = null;
              await agir((etat) => Ops.retirerBesoin(etat, { besoin_id: l.besoin_id }), () => '« ' + l.nom + ' » retiré de la check-list.'); } }, 'Oui, retirer'),
            el('button', { class: 'sec', 'data-id': 'ligne-retirer-annuler-' + l.besoin_id, onclick: () => { CL.ligne.retirer = null; dessiner(); } }, 'Non')))
        : el('div', { class: 'actions empile' }, el('button', { class: 'lien retirer', 'data-id': 'ligne-retirer-' + l.besoin_id, onclick: () => { CL.ligne.retirer = l.besoin_id; dessiner(); } }, 'Retirer de la check-list')));
  }
  // « dans » : où la ligne est rangée, montré dans la ligne par la recherche seulement (4g-0.38).
  function ligneEl(l, vue, dans = null) {
    const ouvert = CL.ouvert === l.besoin_id;
    const racineLigne = el('div', { class: 'article', 'data-id': 'ligne-' + l.besoin_id },
      el('button', { class: 'ligne avec-picto', 'data-id': 'ligne-ouvrir-' + l.besoin_id, 'aria-expanded': ouvert ? 'true' : 'false', disabled: !actif ? true : null,
        onclick: () => { CL.ouvert = ouvert ? null : l.besoin_id; CL.ligne.retirer = null; CL.ligne.erreur = null; CL.ligne.associer = null; dessiner(); } },
        picto(el, S.etat, l.ref, 'ligne-picto-' + l.besoin_id), el('span', { class: 'ligne-texte' }, el('span', { class: 'article-nom' }, l.nom), pastilleContenant(l), el('br'),
        el('span', { class: 'note', 'data-id': 'ligne-quantite-texte-' + l.besoin_id }, texteQuantite(l) + (l.case_unique ? (l.cochees >= l.quantite ? ' · coché' : '') : (l.cochees > 0 ? ' · ' + texteExemplaires(l.cochees, l.quantite) : '')) + (l.est_variante ? ' · variante de ' + l.generique_nom : '') + (l.note ? ' · ' + l.note : '')),
        dans ? el('br') : null, dans ? el('strong', { class: 'note rangement', 'data-id': 'rangement-' + l.besoin_id }, dans) : null)),
      (() => { const m = manques.find((x) => x.cle === cleRef(l.ref)); return m && !l.est_contenant ? alerteLigne(el, m, l.besoin_id) : null; })(),
      ouvert && actif ? detailLigne(l, vue) : null);
    if (CL.cibles.besoins.has(l.besoin_id)) CL.repereNoeuds.push(racineLigne);
    return racineLigne;
  }
  function groupeEl(g, vue) {
    const idg = g.id || 'hors';
    const renom = CL.groupe.renommer && CL.groupe.renommer.id === g.id ? CL.groupe.renommer : null;
    const erreurG = CL.groupe.erreur && CL.groupe.erreur.id === idg ? CL.groupe.erreur.message : null;
    // Ce qui vient d'arriver dans un groupe (ajout, nouveau groupe) le déplie, pour que le repère reste visible.
    if (g.lignes.some((l) => CL.cibles.besoins.has(l.besoin_id)) || (g.id && CL.cibles.groupe === g.id)) CL.deplies.add(idg);
    const deplie = CL.deplies.has(idg);
    let entete;
    if (renom) {
      const inp = el('input', { type: 'text', maxlength: 200, value: renom.nom, 'aria-label': 'Nouveau nom du groupe', 'data-id': 'groupe-renommer-nom' });
      const saisie = (ev) => { renom.nom = ev.target.value; };
      inp.addEventListener('input', saisie); inp.addEventListener('change', saisie);
      entete = el('div', { class: 'champ' }, inp, el('div', { class: 'actions empile' },
        el('button', { 'data-id': 'groupe-renommer-valider', onclick: async () => {
          const r = await ctx.ecrire((etat) => K.renommerGroupe(etat, { groupe_id: g.id, nom: renom.nom }));
          if (!r.ok) CL.groupe.erreur = { id: idg, message: r.message }; else { CL.groupe.renommer = null; CL.groupe.erreur = null; }
          dessiner(); } }, 'Enregistrer'),
        el('button', { class: 'sec', 'data-id': 'groupe-renommer-annuler', onclick: () => { CL.groupe.renommer = null; CL.groupe.erreur = null; dessiner(); } }, 'Annuler')));
    } else {
      const manque = g.lignes.some((l) => !l.est_contenant && manques.some((m) => m.cle === cleRef(l.ref)));
      const sansContenant = g.lignes.some((l) => l.est_contenant && !l.contenant_associe_nom);
      entete = el('div', { class: 'entete-groupe' },
        el('div', { class: 'titre-groupe' },
          el('h2', { class: g.id && g.lignes.length && g.lignes.every((l) => l.est_contenant) ? 'titre-contenants' : null }, el('button', { class: 'repli', type: 'button', 'data-id': 'groupe-plier-' + idg, 'aria-expanded': deplie ? 'true' : 'false',
            onclick: () => { if (deplie) { CL.deplies.delete(idg); CL.ouvert = null; } else CL.deplies.add(idg); dessiner(); } }, g.nom + ' (' + g.lignes.length + ')')),
          g.requis ? el('span', { class: 'note', 'data-id': 'groupe-progression-' + idg }, texteExemplaires(g.cochees, g.requis)) : null,
          !deplie && manque ? el('span', { class: 'badge indispensable', 'data-id': 'groupe-manque-' + idg }, 'Manque prévu') : null,
          !deplie && sansContenant ? el('span', { class: 'badge mobilise', 'data-id': 'groupe-choisir-' + idg }, 'Choisis ton contenant') : null),
        el('span', { class: 'chevron' + (deplie ? ' ouvert' : ''), 'aria-hidden': 'true', 'data-id': 'groupe-chevron-' + idg }));
    }
    const actionsGroupe = deplie && !renom && actif && g.id ? el('div', { class: 'actions actions-groupe' },
          el('button', { class: 'lien', 'data-id': 'groupe-renommer-' + g.id, onclick: () => { CL.groupe.renommer = { id: g.id, nom: g.nom }; CL.groupe.erreur = null; dessiner(); } }, 'Renommer'),
          el('button', { class: 'lien', 'data-id': 'groupe-supprimer-' + g.id, onclick: async () => {
            const r = await ctx.ecrire((etat) => K.supprimerGroupe(etat, { groupe_id: g.id }));
            if (!r.ok) CL.groupe.erreur = { id: idg, message: r.message }; else { CL.groupe.erreur = null; CL.deplies.delete(g.id); if (g.lignes.length) CL.deplies.add('hors'); CL.message = 'Groupe « ' + g.nom + ' » supprimé.'; }
            dessiner(); } }, 'Supprimer')) : null;
    const sectionGroupe = el('section', { class: 'carte', 'data-id': 'groupe-' + idg }, entete,
      erreurG ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-groupe-' + idg }, erreurG) : null,
      actionsGroupe || null,
      !deplie ? null : g.lignes.length ? g.lignes.map((l) => ligneEl(l, vue)) : el('p', { class: 'note' }, 'Aucune ligne dans ce groupe.'));
    if (CL.cibles.groupe && CL.cibles.groupe === g.id) CL.repereNoeuds.push(sectionGroupe);
    return sectionGroupe;
  }
  function panneauGroupeNouveau() {
    const inp = el('input', { type: 'text', maxlength: 200, value: CL.groupe.nom, placeholder: 'Nom du groupe (ex. Vélo, Soins)', 'aria-label': 'Nom du nouveau groupe', 'data-id': 'groupe-nom' });
    const saisie = (ev) => { CL.groupe.nom = ev.target.value; };
    inp.addEventListener('input', saisie); inp.addEventListener('change', saisie);
    const erreurG = CL.groupe.erreur && CL.groupe.erreur.id === 'nouveau' ? CL.groupe.erreur.message : null;
    return el('section', { class: 'carte', 'data-id': 'panneau-groupe' }, el('h2', {}, 'Nouveau groupe'), inp,
      erreurG ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-groupe-nouveau' }, erreurG) : null,
      el('div', { class: 'actions empile' },
        el('button', { 'data-id': 'groupe-creer', onclick: async () => {
          const r = await ctx.ecrire((etat) => K.ajouterGroupe(etat, { checklist_id: idChecklist(), nom: CL.groupe.nom }));
          if (!r.ok) { CL.groupe.erreur = { id: 'nouveau', message: r.message }; return dessiner(); }
          CL.cibles.groupe = r.groupe_id; // à repérer dans la vue par groupe
          CL.message = 'Groupe « ' + CL.groupe.nom.trim() + ' » créé.'; CL.groupe.nouveau = false; CL.groupe.nom = ''; CL.groupe.erreur = null; dessiner(); } }, 'Créer le groupe'),
        el('button', { class: 'sec', 'data-id': 'groupe-annuler', onclick: () => { CL.groupe.nouveau = false; CL.groupe.nom = ''; CL.groupe.erreur = null; dessiner(); } }, 'Annuler')));
  }
  function panneauEnregistrer() {
    const inp = el('input', { type: 'text', maxlength: 200, value: CL.enreg.nom, 'aria-label': 'Nom du modèle', 'data-id': 'enreg-nom' });
    const saisie = (ev) => { CL.enreg.nom = ev.target.value; };
    inp.addEventListener('input', saisie); inp.addEventListener('change', saisie);
    return el('section', { class: 'carte', 'data-id': 'panneau-enregistrer' }, el('h2', {}, 'Enregistrer comme modèle'),
      el('p', { class: 'note' }, 'Une copie indépendante de cette check-list sera ajoutée à « Mes modèles » (tous les articles y sont « Indispensable »).'),
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Nom du modèle'), inp),
      el('div', { class: 'actions empile' },
        el('button', { 'data-id': 'enreg-valider', onclick: async () => {
          const r = await ctx.ecrire((etat) => K.modeleDepuisChecklist(etat, { checklist_id: idChecklist(), nom: CL.enreg.nom, sports }));
          CL.enreg = null;
          if (!r.ok) CL.erreur = r.message; else { CL.erreur = null; CL.message = 'Modèle « ' + r.nom + ' » enregistré dans Mes modèles.'; }
          dessiner(); } }, 'Enregistrer'),
        el('button', { class: 'sec', 'data-id': 'enreg-annuler', onclick: () => { CL.enreg = null; dessiner(); } }, 'Annuler')));
  }
  function boutonToutPlier(vue) {
    const cles = vue.groupes.map((g) => g.id || 'hors');
    const toutOuvert = cles.every((k) => CL.deplies.has(k));
    return el('button', { class: 'lien', 'data-id': 'cl-tout-plier', onclick: () => {
      if (toutOuvert) { CL.deplies.clear(); CL.ouvert = null; CL.groupe.renommer = null; } else for (const k of cles) CL.deplies.add(k);
      dessiner(); } }, toutOuvert ? 'Tout replier' : 'Tout déplier');
  }
  // ---------- Recherche dans « Par groupe » (4g-0.34) ----------
  // À partir de deux lettres : seuls les articles trouvés restent, sous le nom de leur groupe, avec le contenant où ils sont rangés.
  // La ligne trouvée s'ouvre et se modifie comme d'habitude. Les groupes dépliés avant la recherche ne sont pas touchés.
  const chercheActive = () => CL.recherche.trim().length >= 2;
  function rangement(l) {
    const ps = S.etat.lister('checklist_placements', (p) => p.besoin_id === l.besoin_id);
    const nom = (p) => { const cc = p.checklist_contenant_id ? S.etat.lire('checklist_contenants', p.checklist_contenant_id) : null;
      const c = cc ? S.etat.lire('contenants', cc.contenant_id) : null; return c ? c.nom : 'Hors contenant'; };
    if (ps.length === 1) return ps[0].checklist_contenant_id ? 'Dans : ' + nom(ps[0]) : 'Hors contenant';
    return 'Dans : ' + ps.map((p) => nom(p) + ' (' + p.quantite + ')').join(', ');
  }
  function resultatsRecherche(vue) {
    const mots = nomCle(CL.recherche).split(/\s+/).filter(Boolean);
    const trouve = (l) => { const t = nomCle(l.nom + ' ' + (l.generique_nom || '')); return mots.every((m) => t.includes(m)); };
    const groupes = vue.groupes.map((g) => ({ ...g, lignes: g.lignes.filter(trouve) })).filter((g) => g.lignes.length);
    if (!groupes.length) return [el('p', { class: 'note', 'data-id': 'cl-recherche-aucun' }, 'Aucun article de la check-list ne correspond.')];
    return groupes.map((g) => el('section', { class: 'carte', 'data-id': 'trouve-' + (g.id || 'hors') }, el('h2', {}, g.nom),
      g.lignes.map((l) => ligneEl(l, vue, l.est_contenant ? null : rangement(l)))));
  }
  function zoneGroupes(vue) {
    if (chercheActive()) return resultatsRecherche(vue);
    return [vue.groupes.length ? el('div', { class: 'ligne-actions' }, boutonToutPlier(vue)) : null,
      vue.groupes.length ? vue.groupes.map((g) => groupeEl(g, vue))
        : (actif ? el('p', { class: 'note', 'data-id': 'checklist-vide' }, 'Ajoute un modèle pour partir d\'une liste toute prête, ou des articles un par un.') : null)];
  }
  function vueListe() {
    const vue = K.checklistAffichable(S.etat, idChecklist());
    if (!vue.nb_lignes) CL.recherche = '';
    const zone = el('div', { 'data-id': 'cl-zone-groupes' });
    if (CL.depl && (!actif || !vue.nb_lignes)) CL.depl = null;
    const boutonDeplacer = actif && vue.nb_lignes ? el('button', { class: 'sec', 'data-id': 'cl-deplacer', 'aria-pressed': CL.depl ? 'true' : 'false',
      onclick: () => { CL.depl = CL.depl ? null : etatDeplacement(); CL.recherche = ''; CL.ouvert = null; CL.message = null; CL.erreur = null; CL.enreg = null; CL.groupe.nouveau = false; CL.groupe.renommer = null; dessiner(); } },
      CL.depl ? 'Terminer le déplacement' : 'Déplacer des lignes') : null;
    if (CL.depl) return [el('div', { class: 'actions empile' }, boutonDeplacer), zoneDeplacement(el, CL.depl, {
      groupes: vue.groupes.map((g) => ({ id: g.id || null, nom: g.nom, lignes: g.lignes.map((l) => ({ id: l.besoin_id, nom: l.nom, detail: texteQuantite(l) })) })),
      surAnnuler: () => { CL.depl = null; dessiner(); },
      surDeplacer: async ({ ids, groupe_id, nouveau_nom }) => {
        const r = await ctx.ecrire((etat) => K.deplacerBesoinsDansGroupe(etat, { checklist_id: idChecklist(), besoin_ids: ids, groupe_id: groupe_id === undefined ? null : groupe_id, nouveau_nom: nouveau_nom === undefined ? null : nouveau_nom }));
        if (!r.ok) return r.message;
        CL.depl = null; CL.deplies.add(r.groupe_id || 'hors'); for (const id of ids) CL.cibles.besoins.add(id);
        CL.message = r.deplaces ? pluriel(r.deplaces, 'ligne') + ' déplacée' + (r.deplaces > 1 ? 's' : '') + ' vers « ' + r.nom + ' ».' : 'Ces lignes sont déjà dans « ' + r.nom + ' ».';
        dessiner(); return null;
      } })];
    let boutons = null; // masqués pendant la recherche : les résultats arrivent juste sous le champ
    const remplir = () => { if (boutons) boutons.hidden = chercheActive(); zone.replaceChildren(...zoneGroupes(vue).flat(Infinity).filter(Boolean)); };
    // Pendant la frappe, seule la liste est redessinée : le clavier reste ouvert.
    const { champ, bloc } = champRecherche(el, { value: CL.recherche, placeholder: 'Rechercher un article', 'aria-label': 'Rechercher un article de la check-list', 'data-id': 'cl-recherche' },
      (t) => { CL.recherche = t; CL.ouvert = null; CL.repereNoeuds = []; remplir(); });
    champ.addEventListener('focus', () => { if (champ.scrollIntoView) champ.scrollIntoView({ block: 'start' }); });
    const page = [
      el('p', { class: 'note', 'data-id': 'checklist-resume' }, vue.nb_lignes ? pluriel(vue.nb_lignes, 'ligne') + ' dans la check-list.' : 'La check-list est vide.'),
      toast(),
      CL.erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-checklist' }, CL.erreur) : null,
      vue.nb_lignes ? el('div', { class: 'champ recherche-groupe' }, bloc) : null,
      actif ? (boutons = el('div', { class: 'actions boutons-liste' },
        el('button', { 'data-id': 'cl-ajouter-modele', onclick: () => { CL.modele = etatChecklistInitial().modele; CL.recherche = ''; ouvrirMode('modele'); } }, 'Ajouter un modèle'),
        el('button', { class: 'sec', 'data-id': 'cl-ajouter-article', onclick: () => { CL.article = etatChecklistInitial().article; CL.recherche = ''; ouvrirMode('article'); } }, 'Ajouter un article'),
        el('button', { class: 'sec', 'data-id': 'cl-ajouter-groupe', onclick: () => { CL.groupe.nouveau = true; CL.groupe.erreur = null; dessiner(); } }, 'Ajouter un groupe')))
        : el('p', { class: 'note', 'data-id': 'checklist-lecture-seule' }, 'Événement ' + (e.statut === 'annule' ? 'annulé' : 'terminé') + ' : la check-list est en lecture seule.'),
      actif && CL.groupe.nouveau ? panneauGroupeNouveau() : null,
      boutonDeplacer ? el('div', { class: 'actions empile' }, boutonDeplacer) : null,
      zone,
      vue.nb_lignes ? el('div', { class: 'ligne-actions' }, CL.enreg ? null : el('button', { class: 'lien', 'data-id': 'cl-enregistrer-modele', onclick: () => { CL.enreg = { nom: e.nom }; CL.message = null; CL.erreur = null; dessiner(); } }, 'Enregistrer comme modèle')) : null,
      CL.enreg ? panneauEnregistrer() : null,
    ];
    remplir(); // après la construction : les boutons existent
    return page;
  }

  // ---------- Ajout d'un modèle ----------
  function vueModele() {
    const Mo = CL.modele;
    const entete = [el('button', { class: 'lien', 'data-id': Mo.choisi ? 'modele-retour-choix' : 'modele-retour-liste', onclick: () => { if (Mo.choisi) { Mo.choisi = null; Mo.cles = null; Mo.doublons = null; Mo.erreur = null; dessiner(); } else retourListe(); } },
      Mo.choisi ? '← Choisir un autre modèle' : '← Retour à la check-list'), el('h2', {}, 'Ajouter un modèle')];
    if (!Mo.choisi) return [...entete, el('div', { class: 'carte', 'data-id': 'panneau-modele' }, choixModele())];
    return [...entete, selectionModele()];
  }
  function choixModele() {
    const recents = M.listerRecents(S.etat, { references, sports });
    if (!Mo().onglet) Mo().onglet = recents.length ? 'recents' : (S.etat.lister('modeles_perso').length ? 'perso' : 'reference');
    const Mo_ = Mo();
    const zone = el('div', { 'data-id': 'liste-modeles' });
    const onglet = (id, lib) => el('button', { class: 'seg' + (Mo_.onglet === id ? ' actif' : ''), 'data-id': 'modele-onglet-' + id, 'aria-pressed': Mo_.onglet === id ? 'true' : 'false', onclick: () => { Mo_.onglet = id; dessiner(); } }, lib);
    const liste = () => {
      let l;
      if (Mo_.onglet === 'recents') l = recents;
      else if (Mo_.onglet === 'perso') l = M.listerMesModeles(S.etat, { sports, requete: Mo_.q }).map((m) => ({ ...m, source: 'perso' }));
      else l = M.listerReferences(S.etat, { references, sports, requete: Mo_.q }).map((m) => ({ ...m, source: 'reference' }));
      if (!l.length) return zone.replaceChildren(el('p', { class: 'note', 'data-id': 'aucun-modele' }, Mo_.onglet === 'recents' ? 'Aucun modèle récent.' : 'Aucun modèle ne correspond.'));
      zone.replaceChildren(el('div', {}, l.map((m) => el('button', { class: 'ligne', 'data-id': 'modele-choisir-' + m.source + '-' + m.id,
        onclick: () => { Mo_.choisi = { source: m.source, id: m.id }; Mo_.cles = null; Mo_.doublons = null; Mo_.erreur = null; dessiner(); } },
        avecVignette(ctx, m.source, m, 'photo-choix-' + m.source + '-' + m.id, [el('span', { class: 'article-nom' }, m.nom), el('span', { class: 'note' }, pluriel(m.nb_articles, 'article'))])))));
    };
    liste();
    const recherche = Mo_.onglet !== 'recents' ? champRecherche(el, { value: Mo_.q, placeholder: 'Rechercher un modèle', 'aria-label': 'Rechercher un modèle', 'data-id': 'modele-recherche' },
      (t) => { Mo_.q = t; liste(); }).bloc : null;
    return el('div', {}, el('div', { class: 'segment' }, recents.length ? onglet('recents', 'Récents') : null, onglet('perso', 'Mes modèles'), onglet('reference', 'Référence')), recherche, zone);
  }
  const Mo = () => CL.modele;
  function modeleChoisi() {
    const c = Mo().choisi;
    return c.source === 'perso' ? S.etat.lire('modeles_perso', c.id) : references.find((m) => m.id === c.id);
  }
  function selectionModele() {
    const Mo_ = Mo(); const modele = modeleChoisi();
    if (!modele) { Mo_.choisi = null; return choixModele(); }
    const lignes = K.lignesDuModele(S.etat, modele);
    if (!Mo_.cles) Mo_.cles = new Set(K.clesParDefaut(S.etat, modele));
    const compteur = el('p', { class: 'note', 'data-id': 'modele-compteur', role: 'status' });
    const majCompteur = () => { compteur.textContent = Mo_.cles.size + ' ligne' + (Mo_.cles.size > 1 ? 's' : '') + ' cochée' + (Mo_.cles.size > 1 ? 's' : '') + ' sur ' + lignes.length; };
    majCompteur();
    const groupes = []; // dans l'ordre d'apparition
    for (const l of lignes) { let g = groupes.find((x) => x.nom === l.groupe_nom && x.hors === l.hors_groupe); if (!g) { g = { nom: l.groupe_nom, hors: l.hors_groupe, lignes: [] }; groupes.push(g); } g.lignes.push(l); }
    const erreur = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'modele-erreur' }, Mo_.erreur || '');
    async function ajouter(fusion) {
      const cles = [...Mo_.cles];
      if (!cles.length) { Mo_.erreur = 'Coche au moins une ligne à ajouter.'; erreur.textContent = Mo_.erreur; return; }
      if (!fusion) {
        const d = K.doublonsSelection(S.etat, { checklist_id: idChecklist(), modele, cles });
        if (d.length) { Mo_.doublons = d.map((r) => (S.etat.article(r) || { nom: cleRef(r) }).nom); return dessiner(); }
      }
      Mo_.doublons = null;
      const avant = besoinsQ();
      const r = await ctx.ecrire((etat) => K.ajouterModele(etat, { checklist_id: idChecklist(), modele, source: Mo_.choisi.source, cles, references }));
      if (!r.ok) { Mo_.erreur = r.message; return dessiner(); }
      reperesDepuis(avant); // lignes ajoutées ou dont la quantité a augmenté
      CL.mode = 'liste'; CL.modele = etatChecklistInitial().modele;
      CL.message = '« ' + modele.nom + ' » ajouté : ' + pluriel(r.ajoutes, 'ligne') + ' ajoutée' + (r.ajoutes > 1 ? 's' : '')
        + (r.fusionnes ? ', ' + pluriel(r.fusionnes, 'quantité') + ' augmentée' + (r.fusionnes > 1 ? 's' : '') : '') + '.';
      dessiner();
    }
    const bandeau = Mo_.doublons ? bandeauConfirm('confirmation-doublons',
      (Mo_.doublons.length > 1 ? Mo_.doublons.length + ' articles de ta sélection sont déjà dans la check-list' : '« ' + Mo_.doublons[0] + ' » est déjà dans la check-list')
        + ' (' + Mo_.doublons.slice(0, 4).join(', ') + (Mo_.doublons.length > 4 ? '…' : '') + ') : leur quantité augmentera.',
      el('button', { 'data-id': 'doublons-ajouter', onclick: () => ajouter(true) }, 'Ajouter'),
      el('button', { class: 'sec', 'data-id': 'doublons-annuler', onclick: () => { Mo_.doublons = null; dessiner(); } }, 'Annuler')) : null;
    return el('div', { 'data-id': 'selection-modele' },
      el('p', { class: 'article-nom' }, modele.nom),
      el('div', { class: 'actions deux' },
        el('button', { class: 'sec', 'data-id': 'modele-tout-cocher', onclick: () => { Mo_.cles = new Set(lignes.map((l) => l.cle)); dessiner(); } }, 'Tout cocher'),
        el('button', { class: 'sec', 'data-id': 'modele-tout-decocher', onclick: () => { Mo_.cles = new Set(); dessiner(); } }, 'Tout décocher')),
      groupes.map((g) => el('section', { class: 'carte groupe-modele' }, el('h2', { class: g.lignes.every((l) => l.contenant) ? 'titre-contenants' : null }, g.nom),
        g.lignes.map((l) => el('label', { class: 'case ligne-modele' },
          el('input', { type: 'checkbox', checked: Mo_.cles.has(l.cle), 'data-id': 'modele-ligne-' + l.cle, onchange: (ev) => { if (ev.target.checked) Mo_.cles.add(l.cle); else Mo_.cles.delete(l.cle); Mo_.erreur = null; erreur.textContent = ''; majCompteur(); } }),
          picto(el, S.etat, l.ref, 'modele-picto-' + l.cle),
          el('span', { class: 'ligne-texte' }, el('span', { class: 'article-nom' }, l.nom), el('br'), el('span', { class: 'note' }, formaterQuantite(l.quantite, l.unite || 'unité')),
            el('span', { class: 'pastilles' }, l.statut === 'Indispensable' ? el('span', { class: 'badge indispensable' }, 'Indispensable') : null,
              l.contenant ? el('span', { class: 'badge mobilise' }, 'Contenant') : null),
            l.note ? el('div', { class: 'note' }, l.note) : null))))),
      el('div', { class: 'actions empile' },
        el('button', { class: 'sec', 'data-id': 'modele-annuler', onclick: () => retourListe() }, 'Annuler')),
      // Compteur et « Ajouter » restent à l'écran (4g-0.25) ; l'espace évite de cacher les derniers articles. La confirmation de doublon prend leur place.
      el('div', { class: 'espace-barre haute' }),
      bandeau || el('div', { class: 'barre-selection barre-modele', 'data-id': 'barre-modele' }, compteur, erreur,
        el('button', { 'data-id': 'modele-ajouter', onclick: () => ajouter(false) }, 'Ajouter à la check-list')));
  }

  // ---------- Ajout d'un article ----------
  function vueArticle() {
    const A = CL.article;
    const vue = K.checklistAffichable(S.etat, idChecklist());
    const info = el('p', { role: 'status', 'data-id': 'article-confirmation', class: A.erreur ? 'erreur-champ' : 'ok' }, A.erreur || A.dernier || '');
    const resultats = el('div', { 'data-id': 'resultats-article' });
    async function ajouter(r, fusionner) {
      const groupe_id = A.groupe_id === '' ? null : A.groupe_id;
      const avant = besoinsQ();
      const res = await ctx.ecrire((etat) => K.ajouterArticle(etat, { checklist_id: idChecklist(), ref: r.ref, quantite: 1, groupe_id, fusionner }));
      if (!res.ok && res.code === 'DOUBLON') { A.doublon = { ref: r.ref, nom: r.nom, quantite: res.quantite_actuelle }; A.erreur = null; return dessiner(); }
      A.doublon = null;
      if (res.ok) reperesDepuis(avant); // repérés au retour sur la liste (« Terminé » ou « Retour »)
      if (!res.ok) { A.erreur = res.message; A.dernier = null; } else { A.erreur = null; A.dernier = res.range_dans ? texteRangement(r.nom, res.range_dans) : fusionner ? 'Quantité augmentée : ' + r.nom : 'Ajouté : ' + r.nom; }
      dessiner();
    }
    const majResultats = () => {
      const { resultats: l, total } = M.rechercherArticles(S.etat, A.q);
      if (String(A.q).trim().length < 2) return resultats.replaceChildren(el('p', { class: 'note' }, 'Tape au moins deux lettres (ex. gants, sac, gel).'));
      if (!total) return resultats.replaceChildren(el('p', { class: 'note', 'data-id': 'aucun-article' }, 'Aucun article ne correspond.'));
      resultats.replaceChildren(el('div', {}, l.map((r) => el('div', { class: 'ligne-ajout', 'data-id': 'resultat-' + cleRef(r.ref) },
        picto(el, S.etat, r.ref, 'resultat-picto-' + cleRef(r.ref)),
        el('div', { class: 'resultat-texte' }, el('div', { class: 'article-nom' }, r.nom, r.perso ? el('span', { class: 'badge' }, 'Personnel') : null, r.contenant ? el('span', { class: 'badge mobilise' }, 'Contenant') : null),
          el('div', { class: 'note' }, r.categorie)),
        el('button', { class: 'sec', 'data-id': 'article-ajouter-' + cleRef(r.ref), onclick: () => ajouter(r, false) }, 'Ajouter'))),
        total > l.length ? el('p', { class: 'note' }, total + ' résultats : affine ta recherche pour voir les autres.') : null));
    };
    majResultats();
    const selGroupe = el('select', { 'data-id': 'article-groupe', 'aria-label': 'Groupe de destination' },
      [{ v: '', l: 'Hors groupe de matériel' }, ...vue.groupes.filter((g) => g.id).map((g) => ({ v: g.id, l: g.nom }))].map((o) => el('option', { value: o.v, selected: A.groupe_id === o.v }, o.l)));
    selGroupe.addEventListener('change', (ev) => { A.groupe_id = ev.target.value; });
    const bandeau = A.doublon ? bandeauConfirm('confirmation-article-doublon',
      '« ' + A.doublon.nom + ' » est déjà dans la check-list (quantité ' + A.doublon.quantite + '). Ajouter 1 de plus ?',
      el('button', { 'data-id': 'article-doublon-ajouter', onclick: () => ajouter({ ref: A.doublon.ref, nom: A.doublon.nom }, true) }, 'Ajouter'),
      el('button', { class: 'sec', 'data-id': 'article-doublon-annuler', onclick: () => { A.doublon = null; dessiner(); } }, 'Annuler')) : null;
    return [
      el('button', { class: 'lien', 'data-id': 'article-retour', onclick: () => retourListe() }, '← Retour à la check-list'),
      el('section', { class: 'carte', 'data-id': 'panneau-article' }, el('h2', {}, 'Ajouter un article'),
        el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Ajouter dans'), selGroupe),
        champRecherche(el, { value: A.q, placeholder: 'Rechercher un article', 'aria-label': 'Rechercher un article à ajouter', 'data-id': 'article-recherche' }, (t) => { A.q = t; majResultats(); }).bloc,
        info, resultats,
        el('div', { class: 'actions empile' }, el('button', { class: 'sec', 'data-id': 'article-termine', onclick: () => retourListe() }, 'Terminé'))),
      bandeau];
  }

  // Deux vues de la même check-list : « Par groupe » (composer la liste) et « Préparation par contenant » (cocher, ranger).
  function selecteurVue() {
    const bouton = (id, libelle, cle) => el('button', { class: 'seg' + (CL.vue === cle ? ' actif' : ''), 'data-id': id, 'aria-pressed': CL.vue === cle ? 'true' : 'false',
      onclick: () => { CL.vue = cle; CL.recherche = ''; CL.message = null; CL.erreur = null; CL.ouvert = null; CL.enreg = null; CL.prep.selection = null; CL.prep.ajout = null; CL.prep.options = null; CL.depl = null; dessiner(); } }, libelle);
    const segment = el('div', { class: 'segment', 'data-id': 'cl-selecteur-vue' }, bouton('cl-vue-groupe', 'Par groupe', 'groupe'), bouton('cl-vue-preparation', 'Préparation par contenant', 'preparation'), bouton('cl-vue-chargement', 'Chargement', 'chargement'));
    // 4f : la feuille imprimable de la check-list (quelle que soit la vue et l'état de l'événement)
    return el('div', {}, segment, el('div', { class: 'actions' }, el('button', { class: 'pastille-imprimer', 'data-id': 'imprimer-checklist', onclick: () => { ctx.S.evt.impression = true; ctx.rendre(); } }, el('span', {}, 'Imprimer la check-list'))));
  }
  // Message d'information : bandeau fixe discret en haut de l'écran (il ne déplace rien), qui disparaît seul après quelques secondes
  // (4 s par défaut ; `outils.dureeMessage` pour les tests) ou au toucher. Les refus restent sous la ligne concernée.
  const dureeMessage = (ctx.outils && ctx.outils.dureeMessage) || 4000;
  // 4g-0.35 : quand le supplément part dans un contenant, on dit lequel ; s'il est déjà chargé, le message reste deux fois plus longtemps.
  function texteRangement(nom, r) {
    const cc = S.etat.lire('checklist_contenants', r.checklist_contenant_id);
    const debut = '« ' + nom + ' » : +' + r.ajoute + ' dans « ' + S.etat.lire('contenants', cc.contenant_id).nom + ' »';
    return r.charge ? debut + ', déjà chargé : pense à l\'y mettre.' : debut + ', à cocher.';
  }
  function signalerRangement(nom, r) {
    CL.message = r ? texteRangement(nom, r) : null;
    CL.messageLong = r && r.charge ? CL.message : null;
    CL.messageProgramme = null; // deux « + » de suite : le délai repart
  }
  function toast() {
    if (!CL.message) { CL.messageProgramme = null; return null; }
    const texteMsg = CL.message;
    const n = el('div', { class: 'toast-info', role: 'status', 'data-id': 'message-checklist', onclick: () => masquer(texteMsg, CL.messageNo) }, texteMsg);
    CL.toastEl = n;
    // Chaque affichage a son numéro : l'ancien minuteur d'un message déjà effacé ne doit pas masquer un message identique réaffiché plus tard.
    if (CL.messageProgramme !== texteMsg) { CL.messageProgramme = texteMsg; const no = CL.messageNo = (CL.messageNo || 0) + 1; setTimeout(() => masquer(texteMsg, no), CL.messageLong === texteMsg ? dureeMessage * 2 : dureeMessage); }
    return n;
  }
  function masquer(texteMsg, no) {
    if (CL.message !== texteMsg || CL.messageNo !== no) return;
    CL.message = null; CL.messageProgramme = null;
    const n = CL.toastEl; CL.toastEl = null;
    if (n) { n.setAttribute('hidden', 'hidden'); n.style.display = 'none'; } // sans redessiner : on ne perd ni le champ en cours ni le défilement
  }
  const messages = () => [
    toast(),
    CL.erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-checklist' }, CL.erreur) : null,
  ];
  function contenu() {
    if (CL.mode === 'modele' && actif) return vueModele();
    if (CL.mode === 'article' && actif) return vueArticle();
    if (CL.mode === 'choisir' && actif && CL.choisir) return vueChoisirArticle({ ctx, CL, dessiner, retourListe, idChecklist });
    const synthese = () => panneauManques({ ctx, e, CL, actif, dessiner, manques });
    if (CL.vue === 'chargement') return [selecteurVue(), vueChargement({ ctx, e, CL, actif, dessiner, idChecklist, messages })];
    if (CL.vue === 'preparation') { CL.listeAffichee = true; return [selecteurVue(), synthese(), vuePreparation({ ctx, e, CL, actif, dessiner, idChecklist, bandeauConfirm, messages })]; }
    CL.listeAffichee = true;
    return [selecteurVue(), synthese(), vueListe()];
  }
  dessiner();
  return racine;
}
