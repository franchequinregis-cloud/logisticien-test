// Écran de modification d'un modèle personnel (étape 3c). Tout se passe sur un BROUILLON : rien n'est enregistré avant « Valider ».
// Quitter avec des changements non validés demande confirmation (bouton Annuler, onglets du bas, retour arrière du téléphone).
// Réordonner : glisser-déposer par poignée ⠿ (groupes repliés ou ouverts, lignes d'un groupe ouvert) ; les autres blocs s'écartent pour ouvrir la place.
// Il n'y a plus de boutons ↑ ↓ (retirés à la demande de Régis : trop lourds visuellement).
import { etatDeplacement, zoneDeplacement } from './deplacer-lignes.js';
import * as M from '../src/modeles.js';
import { cleRef } from '../src/ids.js';
import { champRecherche, champTexte, champSelect } from './champs.js';
import { brancherGlisser } from './glisser.js';
import { planifierReperes } from './repere.js';
import { champPhoto, fermerCadrage } from './photo-formulaire.js';
import { RAPPORT_MODELE } from '../src/cadrage.js';
import { picto } from './pictos.js';

const HORS = '__hors__';

// Textes de la suppression d'un groupe non vide, accordés au nombre de ses lignes (4g-0.46).
export function textesSuppressionGroupe(n) {
  return n === 1
    ? { question: 'Ce groupe contient 1 ligne. Où la déplacer ?', libelle: 'Destination de la ligne', bouton: 'Déplacer la ligne et supprimer' }
    : { question: 'Ce groupe contient ' + n + ' lignes. Où les déplacer ?', libelle: 'Destination des lignes', bouton: 'Déplacer les lignes et supprimer' };
}
export function demarrerEdition(V, modele) {
  V.edition = { id: modele.id, b: M.brouillonDe(modele), ligne: null, ajout: null, ouvertes: new Set(), erreurs: new Map(), global: null,
    confirmSuppr: null, destSuppr: '', abandon: false, quitter: null, nomGroupe: '', cibleLignes: new Set(), cibleGroupe: null, repereNoeuds: [], actuelle: modele.photo_id || null, octets: undefined };
  V.confirmer = false;
}
// Vrai si on édite un modèle dont le brouillon diffère de l'enregistré (il faut alors confirmer avant de quitter).
export function brouillonEnCours(V, etat) {
  if (!V.edition) return false;
  const m = etat.lire('modeles_perso', V.edition.id);
  return !!m && (V.edition.octets !== undefined || M.brouillonModifie(m, V.edition.b));
}

// Libère l'image en attente de cadrage et l'aperçu : à appeler dès que le formulaire est abandonné.
export function fermerEdition(V, outils) {
  const E = V.edition; if (!E) return;
  fermerCadrage(E);
  if (E.photo && E.photo.url) { if (outils) outils.libererUrl(E.photo.url); E.photo.url = null; }
  V.edition = null;
}

export function pageEdition(ctx) {
  const { el, S } = ctx;
  const V = S.mod; const E = V.edition; const b = E.b;
  const sports = ctx.donnees.sports || [];
  const nomArticle = (l) => { const a = S.etat.article(l.ref); return a ? a.nom : '(article introuvable)'; };
  const estContenant = (l) => { const a = S.etat.article(l.ref); return !!(a && a.peut_etre_contenant); };
  const uniteArticle = (l) => { const a = S.etat.article(l.ref); return a ? a.unite : ''; };
  const quantiteTexte = (l) => (['g', 'ml', 'L'].includes(uniteArticle(l)) ? `${l.quantite} ${uniteArticle(l)}` : `× ${l.quantite}`);
  const erreur = (cle, m) => { if (m) E.erreurs.set(cle, m); else E.erreurs.delete(cle); };
  const noeudErreur = (cle) => el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-edition-' + cle }, E.erreurs.get(cle) || '');

  // ---------- Bannière FIXE : « Valider » / « Annuler » (4g-0.77, une seule paire), confirmation d'abandon et erreur de Valider ----------
  // La bannière est collée au-dessus des onglets : elle reste visible où qu'on soit dans un long modèle (haut ou bas de page).
  const bandeau = el('div', { 'data-id': 'bandeau-edition' });
  let boutons = null; let cochees = 0; // pendant un déplacement, la barre « Déplacer » prend la place de la nôtre
  const effacerGlobal = () => { if (E.global) { E.global = null; majBarre(); } };
  async function valider() {
    if (E.photo && E.photo.enCours) { E.global = 'Patiente : la photo est en cours de préparation.'; return majBarre(); }
    const r = await ctx.ecrire((etat) => M.enregistrerModele(etat, { id: E.id, brouillon: b, sports, photo: E.octets }));
    if (!r.ok) { E.global = r.message; return majBarre(); }
    V.message = r.inchange ? 'Aucun changement à enregistrer.' : 'Modèle enregistré.';
    fermerEdition(V, ctx.outils); ctx.rendre();
  }
  function annuler() {
    if (!brouillonEnCours(V, S.etat)) { fermerEdition(V, ctx.outils); return ctx.rendre(); }
    E.abandon = true; majBarre();
  }
  function majBarre() {
    const confirme = E.abandon || E.quitter;
    const avecBoutons = boutons && !confirme && !cochees;
    bandeau.setAttribute('class', avecBoutons ? 'bandeau-fixe barre-formulaire' : E.global || confirme ? 'bandeau-fixe' : '');
    bandeau.replaceChildren(...[
      E.global ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-edition-globale' }, E.global,
        el('button', { class: 'lien', 'data-id': 'fermer-erreur-edition', onclick: () => { E.global = null; majBarre(); } }, 'OK')) : null,
      confirme
        ? el('div', { class: 'confirm', 'data-id': 'confirmation-abandon', role: 'alert' }, 'Abandonner les changements non enregistrés ? ',
            el('button', { class: 'danger', 'data-id': 'confirmer-abandon', onclick: () => { const vers = E.quitter; fermerEdition(V, ctx.outils); if (vers) ctx.aller(vers); else ctx.rendre(); } }, 'Oui, abandonner'),
            el('button', { class: 'sec', 'data-id': 'continuer-edition', onclick: () => { E.abandon = false; E.quitter = null; majBarre(); } }, 'Continuer à modifier'))
        : null,
      avecBoutons ? boutons : null].filter(Boolean)); // replaceChildren n'accepte pas null (un navigateur écrirait « null »)
  }

  const photo = champPhoto(ctx, E, { suffixe: 'mod', bouton: 'photo-modele', rapport: RAPPORT_MODELE, alt: 'Photo du modèle', question: 'Retirer la photo de ce modèle ?', aideRepliee: true,
    note: 'Format 3:2 : une photo d’un autre format se cadre à la main. Elle est enregistrée quand tu valides le modèle. Elle n’est pas envoyée quand tu partages le modèle.',
    ouvert: () => V.edition === E, surChange: effacerGlobal });
  if (E.cadrage) {
    majBarre(); // la confirmation d'abandon doit rester visible si on touche un onglet pendant le cadrage
    return el('div', {}, el('h1', {}, 'Modifier le modèle'), photo.pageCadrage(), bandeau);
  }

  // ---------- Groupes et lignes ----------
  const zone = el('div', { 'data-id': 'zone-edition' });
  const ordinaires = () => b.groupes.filter((g) => !g.hors_groupe);
  const idCible = (g) => (g.hors_groupe ? null : g.id);

  const cartes = new Map(); // id de groupe -> son bloc affiché (en-tête + contenu), déplacé et mesuré pendant le glissement
  // replaceChildren n'accepte pas null (un navigateur écrirait « null ») : on filtre.
  const remplir = (n, ...fils) => { n.replaceChildren(...fils.flat().filter(Boolean)); return n; };
  let blocGroupes = null; // redessiné seul pendant un ajout sans groupe : le panneau de recherche garde le clavier
  const majGroupes = () => { cartes.clear(); blocGroupes.replaceChildren(...b.groupes.map(carteGroupe)); };
  function majZone() {
    cartes.clear(); E.repereNoeuds = [];
    cochees = 0; majBarre();
    const nbLignes = b.groupes.reduce((n, g) => n + g.lignes.length, 0);
    const basculer = nbLignes ? el('div', { class: 'actions empile' }, el('button', { class: 'sec', 'data-id': 'modele-deplacer', 'aria-pressed': E.depl ? 'true' : 'false',
      onclick: () => { E.depl = E.depl ? null : etatDeplacement(); E.ajout = null; E.ligne = null; E.confirmSuppr = null; majZone(); } }, E.depl ? 'Terminer le déplacement' : 'Déplacer des lignes')) : null;
    if (E.depl && !nbLignes) E.depl = null;
    if (E.depl) return remplir(zone, basculer, zoneDeplacement(el, E.depl, {
      groupes: b.groupes.map((g) => ({ id: g.hors_groupe ? null : g.id, nom: g.nom, lignes: g.lignes.map((l) => ({ id: l.id, nom: nomArticle(l), detail: quantiteTexte(l) })) })),
      surAnnuler: () => { E.depl = null; majZone(); },
      surSelection: (n) => { cochees = n; majBarre(); },
      surDeplacer: ({ ids, groupe_id, nouveau_nom }) => {
        const r = M.deplacerLignes(b, { ligne_ids: ids, vers_groupe_id: groupe_id === undefined ? null : groupe_id, nouveau_nom: nouveau_nom === undefined ? null : nouveau_nom });
        if (!r.ok) return r.message;
        if (r.groupe_id) E.ouvertes.add(r.groupe_id);
        E.cibleLignes = new Set(ids); E.depl = null; majZone(); return null;
      } }));
    blocGroupes = el('div', {}, b.groupes.map(carteGroupe));
    zone.replaceChildren(el('div', {}, basculer, blocGroupes, ajoutLibre(),
      el('section', { class: 'carte' }, el('h2', {}, 'Nouveau groupe'),
        el('input', { type: 'text', maxlength: 200, value: E.nomGroupe, placeholder: 'Nom du groupe (ex. Vêtements, Nutrition)', 'aria-label': 'Nom du nouveau groupe', 'data-id': 'nouveau-groupe-nom',
          oninput: (e) => { E.nomGroupe = e.target.value; erreur('nouveau-groupe'); } }),
        noeudErreur('nouveau-groupe'),
        el('button', { class: 'sec', 'data-id': 'ajouter-groupe', onclick: () => {
          const r = M.ajouterGroupe(b, { nom: E.nomGroupe });
          if (!r.ok) { erreur('nouveau-groupe', r.message); return majZone(); }
          erreur('nouveau-groupe'); E.nomGroupe = ''; E.ouvertes.add(r.groupe_id); E.cibleGroupe = r.groupe_id; majZone(); } }, 'Ajouter le groupe'))));
    // Repère (4c-3f) : le groupe créé, ou les lignes ajoutées au « Terminé » du panneau d'ajout, sont centrés et surlignés une seule fois.
    if (E.repereNoeuds.length) planifierReperes(E.repereNoeuds, ctx.outils);
    E.cibleLignes = new Set(); E.cibleGroupe = null; E.repereNoeuds = [];
  }

  // Un groupe = un en-tête compact TOUJOURS visible (titre qui ouvre / ferme, poignée ⠿) et un contenu qui n'apparaît que s'il est ouvert :
  // on peut donc réordonner tous les groupes sans en ouvrir un seul.
  function carteGroupe(g) {
    const ord = ordinaires();
    const ouvert = E.ouvertes.has(g.id);
    const texteTitre = () => g.nom + ' (' + M.compterArticles(S.etat, g.lignes) + ')'; // nombre réel d'articles
    const titre = el('button', { class: 'lien titre-groupe', 'data-id': 'groupe-titre-' + g.id, 'aria-expanded': ouvert ? 'true' : 'false',
      onclick: () => { if (ouvert) E.ouvertes.delete(g.id); else E.ouvertes.add(g.id); majZone(); } }, texteTitre());
    const apres = (r, cle) => { erreur(cle, r.ok ? null : r.message); majZone(); };
    const poignee = !g.hors_groupe && ord.length > 1
      ? el('button', { class: 'poignee', type: 'button', 'data-id': 'groupe-poignee-' + g.id, 'aria-label': 'Glisser pour déplacer le groupe ' + g.nom }, '⠿') : null;
    const entete = el('div', { class: 'groupe-entete' }, poignee, titre);
    const carte = el('div', { class: 'carte groupe-edition' + (ouvert ? ' ouvert' : ''), 'data-id': 'groupe-edition-' + g.id }); // le bloc entier est déplacé : en-tête + contenu
    cartes.set(g.id, carte);
    if (E.cibleGroupe && E.cibleGroupe === g.id) E.repereNoeuds.push(carte);
    if (poignee) brancherGlisser(poignee, { courant: carte, elements: () => ord.map((x) => cartes.get(x.id)).filter(Boolean),
      surDepot: (vers) => apres(M.deplacerGroupe(b, { groupe_id: g.id, vers }), g.id) });
    if (!ouvert) return remplir(carte, entete);

    const corpsLignes = el('div', { 'data-id': 'lignes-' + g.id });
    const rangees = new Map(); // id de ligne -> sa rangée affichée (pour mesurer le glissement)
    const majLignes = () => { rangees.clear(); titre.textContent = texteTitre(); corpsLignes.replaceChildren(...(g.lignes.length ? g.lignes.map((l, i) => carteLigne(g, l, i, majLignes, rangees)) : [el('p', { class: 'note' }, 'Ce groupe est vide.')])); };
    majLignes();

    const outils = g.hors_groupe ? el('p', { class: 'note' }, 'Articles sans groupe.') : el('div', {},
      el('input', { type: 'text', maxlength: 200, value: g.nom, 'aria-label': 'Nom du groupe', 'data-id': 'groupe-nom-' + g.id,
        onchange: (e) => { const r = M.renommerGroupe(b, { groupe_id: g.id, nom: e.target.value }); apres(r, g.id); } }),
      el('div', { class: 'actions deux' },
        el('button', { class: 'sec', 'data-id': 'groupe-dupliquer-' + g.id, onclick: () => { const r = M.dupliquerGroupe(b, { groupe_id: g.id }); if (r.ok) E.ouvertes.add(r.groupe_id); apres(r, g.id); } }, 'Dupliquer'),
        el('button', { class: 'sec rouge', 'data-id': 'groupe-supprimer-' + g.id, onclick: () => {
          if (!g.lignes.length) return apres(M.supprimerGroupe(b, { groupe_id: g.id }), g.id);
          E.confirmSuppr = g.id; E.destSuppr = ''; majZone(); } }, 'Supprimer')));

    const panneauSuppr = E.confirmSuppr === g.id ? (() => {
      const options = [...ord.filter((x) => x !== g).map((x) => ({ v: x.id, l: x.nom })), { v: HORS, l: 'Hors groupe de matériel' }];
      if (!options.some((o) => o.v === E.destSuppr)) E.destSuppr = options[0].v;
      const textes = textesSuppressionGroupe(g.lignes.length);
      return el('div', { class: 'confirm suppr', 'data-id': 'suppression-groupe-' + g.id },
        el('p', {}, textes.question + ' '),
        champSelect(el, E, 'destSuppr', options, { libelle: textes.libelle, id: 'destination-' + g.id }),
        el('div', { class: 'bts col' },
        el('button', { class: 'danger', 'data-id': 'confirmer-suppression-groupe-' + g.id, onclick: () => {
          const r = M.supprimerGroupe(b, { groupe_id: g.id, vers_groupe_id: E.destSuppr === HORS ? null : E.destSuppr });
          E.confirmSuppr = null; apres(r, g.id); } }, textes.bouton),
        el('button', { class: 'sec', 'data-id': 'annuler-suppression-groupe-' + g.id, onclick: () => { E.confirmSuppr = null; majZone(); } }, 'Annuler')));
    })() : null;

    return remplir(carte, entete,
      el('div', { class: 'groupe-corps' }, outils, noeudErreur(g.id), panneauSuppr, corpsLignes, g.hors_groupe ? null : panneauAjout(g.id, majLignes)));
  }

  // Une ligne : résumé compact (nom, quantité, pastilles à droite) ; toucher le nom ouvre ses réglages.
  function carteLigne(g, l, i, majLignes, rangees) {
    const ouverte = E.ligne === l.id;
    const pastilles = l.statut === 'Indispensable' || estContenant(l)
      ? el('div', { class: 'pastilles' }, l.statut === 'Indispensable' ? el('span', { class: 'badge indispensable' }, 'Indispensable') : null,
          estContenant(l) ? el('span', { class: 'badge mobilise' }, 'Contenant') : null) : null;
    const poignee = g.lignes.length > 1
      ? el('button', { class: 'poignee', type: 'button', 'data-id': 'ligne-poignee-' + l.id, 'aria-label': 'Glisser pour déplacer ' + nomArticle(l) }, '⠿') : null;
    const entete = el('div', { class: 'ligne-article' }, poignee, picto(el, S.etat, l.ref, 'edit-picto-' + l.id, 'encadre'),
      el('div', { class: 'ligne-corps' },
        el('button', { class: 'lien nom-ligne', 'data-id': 'ligne-nom-' + l.id, 'aria-expanded': ouverte ? 'true' : 'false', onclick: () => { E.ligne = ouverte ? null : l.id; majZone(); } },
          nomArticle(l) + '  ' + quantiteTexte(l)),
        l.note ? el('div', { class: 'note' }, l.note) : null),
      pastilles);
    const rangee = el('div', { class: 'article' + (ouverte ? ' en-edition' : ''), 'data-id': 'ligne-edition-' + l.id }); // le bloc entier est déplacé
    rangees.set(l.id, rangee);
    if (E.cibleLignes.has(l.id)) E.repereNoeuds.push(rangee);
    if (poignee) brancherGlisser(poignee, { courant: rangee, elements: () => g.lignes.map((x) => rangees.get(x.id)).filter(Boolean),
      surDepot: (vers) => { const r = M.deplacerLigne(b, { ligne_id: l.id, vers_groupe_id: idCible(g), vers }); erreur(l.id, r.ok ? null : r.message); majLignes(); } });
    if (!ouverte) return remplir(rangee, entete);

    const modifier = (champs) => { const r = M.modifierLigne(b, { ligne_id: l.id, ...champs }); erreur(l.id, r.ok ? null : r.message); majZone(); };
    const cibles = [...ordinaires().filter((x) => x !== g).map((x) => ({ v: x.id, l: x.nom })), ...(g.hors_groupe ? [] : [{ v: HORS, l: 'Hors groupe de matériel' }])];
    const sel = { statut: l.statut, vers: '' };
    return remplir(rangee, entete,
      el('div', { class: 'stepper' },
        el('button', { class: 'pm', 'data-id': 'qte-moins-' + l.id, 'aria-label': 'Diminuer la quantité', disabled: l.quantite <= 1, onclick: () => modifier({ quantite: l.quantite - 1 }) }, '−'),
        el('input', { type: 'text', inputmode: 'numeric', value: String(l.quantite), 'aria-label': 'Quantité', 'data-id': 'qte-' + l.id,
          onchange: (e) => { const t = String(e.target.value).trim(); if (!/^\d+$/.test(t)) { erreur(l.id, 'La quantité doit être un nombre entier d\'au moins 1.'); return majZone(); } modifier({ quantite: Number(t) }); } }),
        el('button', { class: 'pm', 'data-id': 'qte-plus-' + l.id, 'aria-label': 'Augmenter la quantité', onclick: () => modifier({ quantite: l.quantite + 1 }) }, '+')),
      champSelect(el, sel, 'statut', [{ v: 'Indispensable', l: 'Indispensable' }, { v: 'Facultatif', l: 'Facultatif' }], { libelle: 'Statut', id: 'statut-' + l.id, surChangement: () => modifier({ statut: sel.statut }) }),
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Note (facultative)'),
        el('input', { type: 'text', maxlength: 500, value: l.note || '', 'aria-label': 'Note', 'data-id': 'note-' + l.id, onchange: (e) => modifier({ note: e.target.value }) })),
      cibles.length ? champSelect(el, sel, 'vers', [{ v: '', l: 'Déplacer vers…' }, ...cibles], { libelle: 'Déplacer dans un autre groupe', id: 'vers-' + l.id, surChangement: () => {
        if (!sel.vers) return;
        const tg = sel.vers === HORS ? b.groupes.find((x) => x.hors_groupe) : b.groupes.find((x) => x.id === sel.vers);
        const r = M.deplacerLigne(b, { ligne_id: l.id, vers_groupe_id: sel.vers === HORS ? null : sel.vers, vers: tg ? tg.lignes.length : 0 });
        if (r.ok) { E.ligne = null; E.ouvertes.add(sel.vers === HORS ? b.groupes.find((x) => x.hors_groupe).id : sel.vers); } // le groupe d'arrivée s'ouvre : on voit où la ligne est allée
        erreur(l.id, r.ok ? null : r.message); majZone(); } }) : null,
      noeudErreur(l.id),
      el('div', { class: 'actions deux' },
        el('button', { class: 'sec', 'data-id': 'ligne-dupliquer-' + l.id, onclick: () => { const r = M.dupliquerLigne(b, { ligne_id: l.id }); erreur(l.id, r.ok ? null : r.message); majZone(); } }, 'Dupliquer'),
        el('button', { class: 'sec rouge', 'data-id': 'ligne-retirer-' + l.id, onclick: () => { M.retirerLigne(b, { ligne_id: l.id }); E.ligne = null; majZone(); } }, 'Retirer')));
  }

  // Ajout d'articles dans un groupe : recherche (bibliothèque + articles perso), un bouton Ajouter par résultat ; le panneau reste ouvert pour en ajouter plusieurs.
  // Sans groupe (4g-0.75) : aucun groupe à créer d'abord, l'article va dans « Hors groupe de matériel ».
  function ajoutLibre() {
    return panneauAjout(null, () => { const h = b.groupes.find((x) => x.hors_groupe); if (h) E.ouvertes.add(h.id); majGroupes(); });
  }
  function panneauAjout(groupeId, majLignes) {
    const cle = groupeId || 'libre';
    if (!E.ajout || E.ajout.groupe_id !== groupeId) return el('button', { class: 'ajouter-article', 'data-id': 'ajouter-article-' + cle, onclick: () => { E.ajout = { groupe_id: groupeId, q: '', dernier: null }; majZone(); } }, 'Ajouter un article');
    const A = E.ajout;
    const info = el('p', { class: 'ok', 'data-id': 'ajout-confirmation', role: 'status' }, A.dernier || '');
    if (!A.dernier) info.textContent = '';
    const resultats = el('div', { 'data-id': 'resultats-ajout' });
    const majResultats = () => {
      const { resultats: l, total } = M.rechercherArticles(S.etat, A.q);
      if (String(A.q).trim().length < 2) return resultats.replaceChildren(el('p', { class: 'note' }, 'Tape au moins deux lettres (ex. gants, sac, gel).'));
      if (!total) return resultats.replaceChildren(el('p', { class: 'note', 'data-id': 'aucun-article' }, 'Aucun article ne correspond.'));
      resultats.replaceChildren(el('div', {}, l.map((r) => el('div', { class: 'ligne-ajout', 'data-id': 'resultat-' + cleRef(r.ref) },
        picto(el, S.etat, r.ref, 'ajout-picto-' + cleRef(r.ref), 'encadre'),
        el('div', { class: 'ajout-texte' }, el('div', { class: 'article-nom' }, r.nom, r.perso ? el('span', { class: 'badge' }, 'Personnel') : null, r.contenant ? el('span', { class: 'badge mobilise' }, 'Contenant') : null),
          el('div', { class: 'note' }, r.categorie)),
        el('button', { class: 'sec', 'data-id': 'ajouter-' + cleRef(r.ref), onclick: () => {
          const res = M.ajouterLigne(S.etat, b, { groupe_id: groupeId, ref: r.ref });
          if (!res.ok) { info.className = 'erreur-champ'; info.textContent = res.message; return; }
          (A.ajouts || (A.ajouts = [])).push(res.ligne_id);
          info.className = 'ok'; A.dernier = 'Ajouté : ' + r.nom; info.textContent = A.dernier; majLignes(); } }, 'Ajouter'))),
        total > l.length ? el('p', { class: 'note' }, total + ' résultats : affine ta recherche pour voir les autres.') : null));
    };
    majResultats();
    return el('div', { class: 'carte', 'data-id': 'panneau-ajout-' + cle }, el('h2', {}, 'Ajouter un article'),
      champRecherche(el, { value: A.q, placeholder: 'Rechercher un article', 'aria-label': 'Rechercher un article à ajouter', 'data-id': 'recherche-article' }, (t) => { A.q = t; majResultats(); }).bloc,
      info, resultats,
      el('button', { class: 'terminer', 'data-id': 'terminer-ajout', onclick: () => { E.cibleLignes = new Set(A.ajouts || []); E.ajout = null; majZone(); } }, 'Terminé'));
  }

  boutons = el('div', { class: 'actions deux', 'data-id': 'barre-edition' },
    el('button', { 'data-id': 'valider-modele', onclick: valider }, 'Valider'),
    el('button', { class: 'sec', 'data-id': 'annuler-modele', onclick: annuler }, 'Annuler'));
  majBarre(); majZone();
  const optionsSport = sports.map((s) => ({ v: s.id, l: s.nom }));
  return el('div', {}, el('h1', {}, 'Modifier le modèle'),
    el('section', { class: 'carte' },
      champTexte(el, b, 'nom', { libelle: 'Nom du modèle', id: 'edit-nom', maxlength: 200, surChangement: effacerGlobal }),
      champSelect(el, b, 'sport_id', optionsSport, { libelle: 'Sport', id: 'edit-sport', surChangement: effacerGlobal }),
      champTexte(el, b, 'description', { libelle: 'Description (facultative)', id: 'edit-description', maxlength: 2000, multiligne: true, surChangement: effacerGlobal })),
    photo.carte(), zone, el('div', { class: 'espace-barre', 'aria-hidden': 'true' }), bandeau);
}
