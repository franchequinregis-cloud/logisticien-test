// Écran Inventaire (étape 2c, v0.2) : affichage informatif par défaut ; bouton « Modifier » pour changer les stocks
// (brouillon, enregistré seulement par « Valider », abandonné par « Annuler »). Erreurs affichées dans la carte de l'article.
import * as Ops from '../src/operations.js';
import { UNITES } from '../src/unites.js';
import { champRecherche, champTexte, champSelect, champStock, champCategorie, categorieFinale } from './champs.js';
import { pageContenants, etatContenantsInitial, reinitContenants } from './contenants-ui.js';
import { cleRef } from '../src/ids.js';
import { definirPhotoVariante, retirerPhotoVariante } from '../src/photos.js';
import { vignettePhoto, panneauPhoto } from './photos-ui.js';
import { cadrageInitial, zoomer, deplacer, carre, coteSortie, ZOOM_MAX } from '../src/cadrage.js';
import { planifierRepere } from './repere.js';
import { groupesInventaire, groupesBibliotheque, appliquerBouton, lireSaisie, formaterQuantite, messageAjout } from '../src/inventaire-vue.js';
import { picto } from './pictos.js';
import { champPicto } from './choix-picto-ui.js';
import { titreCategorie } from './cartes-categories.js';

const nouveauFormArticle = () => ({ nom: '', categorie: '', categorieNouvelle: '', type: '', unite: '', description: '', famille: null, stock_reel: '', stock_souhaite: '' });
// Vrai s'il y a une sélection d'articles de la bibliothèque non validée (il faut alors confirmer avant de quitter).
export const brouillonAjoutEnCours = (V) => (V.mode === 'ajout' || V.mode === 'ajout-page') && V.sel.size > 0;
export function reinitialiserBrouillons(V) {
  V.edition.clear(); V.brouillons.clear(); V.erreurCarte = null; V.confirmer = null; V.ajoutesCles = []; V.formArticle = nouveauFormArticle(); reinitContenants(V.cont);
  // étape 3 des variantes : la sélection non validée est abandonnée en quittant l'écran (la confirmation a eu lieu avant)
  V.sel.clear(); V.abandon = false; V.quitter = null; V.erreurAjout = null; V.depuisCarte = false;
  if (V.mode === 'ajout-page') V.mode = 'liste';
  // 4c-3d : en quittant l'onglet, les catégories se replient (elles s'ouvrent seules pour montrer un article ajouté ou une recherche)
  V.ouvertes.clear(); V.ouvertesAjout.clear();
  fermerCadrage(V); V.photo = null; V.retirerPhoto = false; V.photoEnCours = null;
  if (V.mode === 'creation') V.mode = 'liste';
}
export const etatInventaireInitial = () => ({
  mode: 'liste', q: '', qa: '', aReperer: null, repereEl: null, ouvertes: new Set(), ouvertesAjout: new Set(), confirmer: null, ajoutes: 0,
  edition: new Set(), brouillons: new Map(), erreurCarte: null, ajoutesCles: [],
  photo: null, retirerPhoto: false, photoEnCours: null, cadrage: null,
  sel: new Map(), depuisCarte: false, abandon: false, quitter: null, erreurAjout: null, bandeau: null, bandeauProg: null, bandeauEl: null,
  vue: 'articles', formArticle: nouveauFormArticle(), message: null, cont: etatContenantsInitial() });

// Abandonne le cadrage en cours et libère l'image.
export function fermerCadrage(V) {
  if (V.cadrage) V.cadrage.image.fermer();
  V.cadrage = null;
  if (V.mode === 'cadrage') V.mode = 'liste';
}
const texteStock = (v) => (v === null ? '' : String(v).replace('.', ','));

// ctx : { el, S, ecrire(fabrique) -> Promise<resultat>, rendre() }
export function pageInventaire(ctx) {
  const { el, S } = ctx;
  const V = S.inv;
  const zone = el('div', { 'data-id': 'zone-liste' });

  function ligneStockInfo(ligne, champ, libelle) {
    return el('div', { class: 'stock-info' }, el('span', { class: 'stock-titre' }, libelle + ' : '),
      el('strong', { 'data-id': 'valeur-' + champ + '-' + ligne.cle }, formaterQuantite(ligne[champ], ligne.unite)));
  }

  function carteArticle(ligne) {
    const k = ligne.cle;
    const enEdition = V.edition.has(k);
    const erreurNode = el('div', { class: 'erreur-champ' + (V.photo === k ? ' bloc-erreur' : ''), role: 'alert', 'data-id': 'erreur-' + k });
    const montrer = (m) => { V.erreurCarte = m ? { cle: k, message: m } : null; erreurNode.textContent = m || ''; };
    if (V.erreurCarte && V.erreurCarte.cle === k) erreurNode.textContent = V.erreurCarte.message;
    const nom = el('div', { class: 'article-nom' }, ligne.nom, ligne.perso ? el('span', { class: 'badge' }, 'Personnel') : null);
    const nv = (ligne.variantes_noms || []).length;
    const mentionVariantes = nv ? el('div', { class: 'note', 'data-id': 'variantes-' + k }, nv + ' variante' + (nv > 1 ? 's' : '') + ' : ' + (nv > 5 ? ligne.variantes_noms.slice(0, 5).join(', ') + ' et ' + (nv - 5) + ' autre' + (nv - 5 > 1 ? 's' : '') : ligne.variantes_noms.join(', '))) : null;
    const mentionVariante = ligne.variante_de_nom ? el('div', { class: 'note', 'data-id': 'variante-de-' + k }, 'variante de ' + ligne.variante_de_nom) : null;

    if (!enEdition) {
      const confirmation = V.confirmer === k;
      const estVariante = !!ligne.variante_de_nom;
      const titre = ligne.photo_id
        ? el('div', { class: 'ligne-contenant' }, vignettePhoto(ctx, ligne.photo_id, 'Photo de ' + ligne.nom, 'vignette-' + k), el('div', { class: 'ligne-corps' }, nom, mentionVariante))
        : el('div', { class: 'ligne-contenant' }, picto(el, S.etat, ligne.ref, 'inv-picto-' + k, 'encadre'), el('div', { class: 'ligne-corps' }, nom, mentionVariante));
      return el('div', { class: 'article', 'data-id': 'article-' + k }, titre, mentionVariantes,
        ligne.perso && ligne.description ? el('div', { class: 'note' }, ligne.description) : null,
        ligne.manque > 0 ? el('div', { class: 'alerte', 'data-id': 'alerte-' + k }, 'Sous le stock souhaité : il manque ' + formaterQuantite(ligne.manque, ligne.unite)) : null,
        el('div', { class: 'stock-cases' }, ligneStockInfo(ligne, 'stock_reel', 'Stock réel'), ligneStockInfo(ligne, 'stock_souhaite', 'Stock souhaité')),
        erreurNode,
        confirmation
          ? el('div', { class: 'confirm suppr', role: 'alert' }, el('p', {}, ligne.perso ? 'Supprimer cet article personnel ? Il disparaît de ton inventaire. ' : 'Retirer cet article de ton inventaire ? '), el('div', { class: 'bts' },
              el('button', { class: 'danger', 'data-id': 'confirmer-retrait-' + k, onclick: async () => {
                V.confirmer = null;
                const r = await ctx.ecrire((etat) => (ligne.perso ? Ops.supprimerArticlePerso(etat, { id: ligne.id }) : Ops.retirerDeInventaire(etat, { ref: ligne.ref })));
                if (!r.ok) V.erreurCarte = { cle: k, message: r.message };
                majZone(); } }, ligne.perso ? 'Oui, supprimer' : 'Oui, retirer'),
              el('button', { class: 'sec', 'data-id': 'annuler-retrait-' + k, onclick: () => { V.confirmer = null; majZone(); } }, 'Annuler')))
          : el('div', { class: 'actions inv-bts' },
              el('button', { class: 'sec', 'data-id': 'modifier-' + k, onclick: () => { V.erreurCarte = null; V.confirmer = null; V.edition.add(k); majZone(); } }, 'Modifier'),
              !ligne.perso && ligne.ref && ligne.ref.source === 'bibliotheque'
                ? el('button', { class: 'sec', 'data-id': 'creer-variante-' + k, onclick: () => {
                    V.sel = new Map([[k, nouveauBloc(ligne.ref, true)]]); V.mode = 'ajout-page'; V.depuisCarte = true; V.abandon = false; V.quitter = null; V.erreurAjout = null; ctx.rendre(); } }, 'Créer une variante')
                : null,
              estVariante ? el('button', { class: 'sec', 'data-id': 'photo-article-' + k, onclick: () => { V.erreurCarte = null; V.retirerPhoto = false; V.photo = V.photo === k ? null : k; majZone(); } }, ligne.photo_id ? 'Gérer la photo' : 'Ajouter une photo') : null,
              el('button', { class: 'lien', 'data-id': 'retirer-' + k, onclick: () => { V.erreurCarte = null; V.confirmer = k; majZone(); } }, ligne.perso ? 'Supprimer l\'article' : 'Retirer de l\'inventaire')),
        estVariante && V.photo === k && !confirmation ? choixPhoto(ligne) : null);
    }

    // ----- mode modification : les valeurs vivent dans le brouillon, rien n'est enregistré avant « Valider » -----
    if (!V.brouillons.has(k)) V.brouillons.set(k, { stock_reel: texteStock(ligne.stock_reel), stock_souhaite: texteStock(ligne.stock_souhaite),
      f: ligne.perso ? { nom: ligne.nom, categorie: ligne.categorie, categorieNouvelle: '', type: ligne.type, unite: ligne.unite, description: ligne.description, famille: ligne.famille } : null });
    const b = V.brouillons.get(k);
    const uniteCourante = () => (ligne.perso ? b.f.unite : ligne.unite);
    const champEdition = (champ, libelle) => {
      const id = champ + '-' + k;
      const legende = el('div', { class: 'legende', 'data-id': 'legende-' + id });
      const input = el('input', { type: 'text', inputmode: 'decimal', value: b[champ], placeholder: 'Non renseigné', 'aria-label': libelle + ' : ' + ligne.nom, 'data-id': 'champ-' + id });
      const maj = () => { const r = lireSaisie(b[champ], uniteCourante()); legende.textContent = r.ok ? formaterQuantite(r.valeur, uniteCourante()) : 'Valeur à corriger'; };
      const saisie = (e) => { b[champ] = e.target.value; montrer(null); maj(); };
      input.addEventListener('input', saisie); input.addEventListener('change', saisie);
      const pas = (sens) => {
        montrer(null);
        const r = lireSaisie(b[champ], uniteCourante());
        if (!r.ok) return montrer(libelle + ' : ' + r.message);
        b[champ] = texteStock(appliquerBouton(r.valeur, sens)); input.value = b[champ]; maj();
      };
      maj();
      return el('div', { class: 'stock' }, el('div', { class: 'stock-titre' }, libelle),
        el('div', { class: 'stepper' },
          el('button', { class: 'pm', 'aria-label': 'Moins', 'data-id': 'moins-' + id, onclick: () => pas(-1) }, '−'),
          input,
          el('button', { class: 'pm', 'aria-label': 'Plus', 'data-id': 'plus-' + id, onclick: () => pas(+1) }, '+')),
        legende,
        el('button', { class: 'lien', 'data-id': 'vider-' + id, onclick: () => { montrer(null); b[champ] = ''; input.value = ''; maj(); } }, 'Non renseigné'));
    };
    const ficheChamps = () => {
      const unites = UNITES.includes(b.f.unite) ? UNITES : [...UNITES, b.f.unite];
      const eff = () => montrer(null);
      // Une variante garde l'icône de son article d'origine : pas de choix.
      const icone = ligne.variante_de_nom ? null : champPicto(el, S.etat, b.f, { id: 'fiche-' + k, categorie: () => categorieFinale(b.f), surChangement: eff });
      return el('div', { class: 'fiche' },
        champTexte(el, b.f, 'nom', { libelle: 'Nom', id: 'fiche-nom-' + k, surChangement: eff }),
        champCategorie(el, S.etat, b.f, { id: 'fiche-' + k, surChangement: () => { eff(); if (icone) icone.rafraichir(); }, redessiner: majZone }),
        icone,
        champSelect(el, b.f, 'type', [{ v: 'Réutilisable', l: 'Réutilisable' }, { v: 'Consommable', l: 'Consommable' }], { libelle: 'Type', id: 'fiche-type-' + k, desactive: ligne.fige, surChangement: eff }),
        champSelect(el, b.f, 'unite', unites.map((u) => ({ v: u, l: u })), { libelle: 'Unité', id: 'fiche-unite-' + k, desactive: ligne.fige, surChangement: () => { eff(); majZone(); } }),
        champTexte(el, b.f, 'description', { libelle: 'Description (facultative)', id: 'fiche-description-' + k, maxlength: 2000, multiligne: true, surChangement: eff }),
        ligne.fige ? el('p', { class: 'note', 'data-id': 'fige-' + k }, ligne.variante_de_nom ? 'Type et unité figés : ce sont ceux de « ' + ligne.variante_de_nom + ' ».' : 'Type et unité figés : cet article sert déjà dans une check-list ou un modèle.') : null);
    };
    const valider = async () => {
      const r1 = lireSaisie(b.stock_reel, uniteCourante()), r2 = lireSaisie(b.stock_souhaite, uniteCourante());
      if (!r1.ok) return montrer('Stock réel : ' + r1.message);
      if (!r2.ok) return montrer('Stock souhaité : ' + r2.message);
      if (ligne.perso || r1.valeur !== ligne.stock_reel || r2.valeur !== ligne.stock_souhaite) {
        const fabrique = ligne.perso
          ? (etat) => Ops.modifierArticlePersoEtStock(etat, { id: ligne.id, nom: b.f.nom, categorie: categorieFinale(b.f), type: b.f.type, unite: b.f.unite,
              description: b.f.description.trim() || null, famille: b.f.famille, stock_reel: r1.valeur, stock_souhaite: r2.valeur })
          : (etat) => Ops.definirStock(etat, { ref: ligne.ref, stock_reel: r1.valeur, stock_souhaite: r2.valeur });
        const r = await ctx.ecrire(fabrique);
        if (!r.ok) return montrer(r.message);
      }
      V.edition.delete(k); V.brouillons.delete(k); V.erreurCarte = null; majZone();
    };
    return el('div', { class: 'article en-edition', 'data-id': 'article-' + k }, nom, mentionVariante, mentionVariantes,
      ligne.perso ? ficheChamps() : null,
      el('div', { class: 'stocks' }, champEdition('stock_reel', 'Stock réel'), champEdition('stock_souhaite', 'Stock souhaité')),
      erreurNode,
      el('div', { class: 'actions deux' },
        el('button', { 'data-id': 'valider-' + k, onclick: valider }, 'Valider'),
        el('button', { class: 'sec', 'data-id': 'annuler-' + k, onclick: () => { V.edition.delete(k); V.brouillons.delete(k); V.erreurCarte = null; majZone(); } }, 'Annuler')));
  }

  // ---------- Photo d'une variante (4g-0.18) : choix de l'image, puis cadrage carré ----------
  const choixPhoto = (ligne) => panneauPhoto(ctx, { cle: ligne.cle, aPhoto: !!ligne.photo_id, enCours: V.photoEnCours === ligne.cle, retirer: V.retirerPhoto,
    question: 'Retirer la photo de cet article ?', surFichier: (f) => choisirImage(ligne, f),
    demanderRetrait: () => { V.retirerPhoto = true; majZone(); }, garder: () => { V.retirerPhoto = false; majZone(); },
    fermer: () => { V.photo = null; V.retirerPhoto = false; V.erreurCarte = null; majZone(); },
    confirmer: async () => {
      V.retirerPhoto = false;
      const r = await ctx.ecrire((etat) => retirerPhotoVariante(etat, { id: ligne.id }));
      if (!r.ok) V.erreurCarte = { cle: ligne.cle, message: r.message }; else V.photo = null;
      majZone(); } });
  async function choisirImage(ligne, fichier) {
    if (!fichier || V.photoEnCours) return;
    V.photoEnCours = ligne.cle; V.erreurCarte = null; V.retirerPhoto = false; majZone();
    try {
      const image = await ctx.outils.ouvrirCadrage(fichier);
      // L'écran a pu être quitté pendant la lecture de l'image.
      if (V.photoEnCours !== ligne.cle || S.inv !== V) { image.fermer(); return; }
      V.cadrage = { id: ligne.id, cle: ligne.cle, nom: ligne.nom, image, c: cadrageInitial(image.largeur, image.hauteur), erreur: null, enCours: false };
      V.photoEnCours = null; V.mode = 'cadrage'; ctx.rendre();
    } catch (e) { V.photoEnCours = null; V.erreurCarte = { cle: ligne.cle, message: (e && e.message) || String(e) }; majZone(); }
  }
  function retourCarte() {
    const k = V.cadrage.cle;
    fermerCadrage(V); V.aReperer = k; ctx.rendre();
  }
  function pageCadrage() {
    const C = V.cadrage;
    const toile = el('canvas', { class: 'cadre-photo', width: 640, height: 640, 'data-id': 'cadrage-cadre', role: 'img', 'aria-label': 'Partie de la photo qui sera gardée' });
    const peindre = () => C.image.dessiner(toile, carre(C.c));
    let doigt = null;
    toile.addEventListener('pointerdown', (ev) => { doigt = { x: ev.clientX, y: ev.clientY }; if (toile.setPointerCapture) toile.setPointerCapture(ev.pointerId); });
    toile.addEventListener('pointermove', (ev) => {
      if (!doigt) return;
      C.c = deplacer(C.c, ev.clientX - doigt.x, ev.clientY - doigt.y, toile.clientWidth || 320);
      doigt = { x: ev.clientX, y: ev.clientY }; peindre();
    });
    for (const t of ['pointerup', 'pointercancel']) toile.addEventListener(t, () => { doigt = null; });
    const zoom = el('input', { type: 'range', min: 1, max: ZOOM_MAX, step: 0.05, value: String(C.c.zoom), 'aria-label': 'Zoom', 'data-id': 'cadrage-zoom' });
    zoom.addEventListener('input', (ev) => { C.c = zoomer(C.c, Number(ev.target.value)); peindre(); });
    const valider = async () => {
      if (C.enCours) return;
      C.enCours = true; C.erreur = null; ctx.rendre();
      try {
        const octets = await C.image.exporter(carre(C.c), coteSortie(C.c));
        if (V.cadrage !== C) return;
        const r = await ctx.ecrire((etat) => definirPhotoVariante(etat, { id: C.id, octets }));
        if (r.ok) { V.photo = null; return retourCarte(); }
        C.erreur = r.message;
      } catch (e) { if (V.cadrage !== C) return; C.erreur = (e && e.message) || String(e); }
      C.enCours = false; ctx.rendre();
    };
    peindre();
    return el('section', { class: 'carte', 'data-id': 'page-cadrage' }, el('h2', {}, 'Cadrer la photo'),
      el('p', { class: 'note' }, '« ' + C.nom + ' » : fais glisser la photo et règle le zoom. Seul le carré est gardé.'),
      toile,
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Zoom'), zoom),
      el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'cadrage-erreur' }, C.erreur || ''),
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'cadrage-valider', disabled: C.enCours ? true : null, onclick: valider }, C.enCours ? 'Enregistrement…' : 'Valider'),
        el('button', { class: 'sec', 'data-id': 'cadrage-annuler', onclick: retourCarte }, 'Annuler')));
  }

  function zoneListe() {
    const groupes = groupesInventaire(S.etat, V.q);
    const total = groupes.reduce((n, g) => n + g.lignes.length, 0);
    if (!total) {
      V.aReperer = null; // rien à repérer (liste vide ou recherche sans résultat) : on n'y revient pas plus tard
      return el('p', { class: 'note', 'data-id': 'vide' }, V.q ? 'Aucun article ne correspond à cette recherche.'
        : 'Ton inventaire est vide. Ajoute des articles depuis la bibliothèque, puis renseigne tes quantités.');
    }
    // L'élément qu'on vient de créer est repéré (défilement + surbrillance) une seule fois, après son insertion dans la page.
    const resultat = el('div', {}, groupes.map((g) => {
      // Replié par défaut ; pendant une recherche, les catégories qui contiennent un résultat sont ouvertes (sans toucher à l'état mémorisé).
      const d = el('details', { class: 'categorie', open: V.q.trim() !== '' || V.ouvertes.has(g.categorie), 'data-id': 'cat-' + g.categorie },
        titreCategorie(el, g.categorie, g.lignes.length, true), ...g.lignes.map((l) => { const n = carteArticle(l); if (V.aReperer === l.cle) V.repereEl = n; return n; }));
      d.addEventListener('toggle', (e) => { if (V.q.trim() !== '') return; if (e.target.hasAttribute('open')) V.ouvertes.add(g.categorie); else V.ouvertes.delete(g.categorie); });
      return d;
    }));
    if (V.repereEl) planifierRepere(V.repereEl, ctx.outils);
    V.repereEl = null; V.aReperer = null;
    return resultat;
  }
  function zoneAjout() {
    const groupes = groupesBibliotheque(S.etat, V.qa);
    const total = groupes.reduce((n, g) => n + g.lignes.length, 0);
    const recherche = V.qa.trim() !== '';
    if (!total) return el('p', { class: 'note', 'data-id': 'vide-ajout' }, recherche ? 'Aucun article de la bibliothèque ne correspond (ou il est déjà dans ton inventaire).' : 'Tous les articles de la bibliothèque sont déjà dans ton inventaire.');
    return el('div', {}, groupes.map((g) => {
      const d = el('details', { class: 'categorie', open: recherche || V.ouvertesAjout.has(g.categorie), 'data-id': 'cat-ajout-' + g.categorie },
        titreCategorie(el, g.categorie, g.lignes.length, true),
        ...g.lignes.map((l) => el('div', { class: 'ligne-ajout', 'data-id': 'ligne-ajout-' + l.cle },
          picto(el, S.etat, l.ref, 'ajout-picto-' + l.cle, 'encadre'), el('span', { class: 'ligne-ajout-nom' }, l.nom),
          el('button', { class: V.sel.has(l.cle) ? '' : 'sec', 'data-id': 'ajouter-' + l.cle, 'aria-pressed': V.sel.has(l.cle) ? 'true' : 'false', 'aria-label': (V.sel.has(l.cle) ? 'Retirer de la sélection : ' : 'Sélectionner : ') + l.nom,
            onclick: () => { if (V.sel.has(l.cle)) V.sel.delete(l.cle); else V.sel.set(l.cle, nouveauBloc(l.ref, false)); majZone(); majFixe(); } },
            V.sel.has(l.cle) ? '✓ Sélectionné' : 'Sélectionner'))));
      d.addEventListener('toggle', (e) => { if (recherche) return; if (e.target.hasAttribute('open')) V.ouvertesAjout.add(g.categorie); else V.ouvertesAjout.delete(g.categorie); });
      return d;
    }));
  }
  // ---------- Ajouter depuis la bibliothèque (étape 3 des variantes) : sélection, puis page unique, puis une seule écriture ----------
  function nouveauBloc(ref, force) {
    const a = S.etat.article(ref);
    return { cle: cleRef(ref), ref, id: ref.id, nom: a.nom, categorie: a.categorie, type: a.type, unite: a.unite,
      stock_reel: '', stock_souhaite: '', perso: !!force, force: !!force, nomVar: '', desc: '' };
  }
  const remplir = (n, ...fils) => { n.replaceChildren(...fils.flat(Infinity).filter(Boolean)); return n; }; // replaceChildren n'accepte pas null
  const bandeauAjout = el('div', { 'data-id': 'bandeau-ajout' });
  const barreAjout = el('div', { 'data-id': 'barre-ajout' });
  function abandonner() {
    const vers = V.quitter;
    V.sel.clear(); V.abandon = false; V.quitter = null; V.erreurAjout = null; V.mode = 'liste'; V.depuisCarte = false; V.qa = '';
    if (vers && ctx.aller) ctx.aller(vers); else ctx.rendre();
  }
  function demanderAbandon() {
    if (!V.sel.size) { V.mode = 'liste'; V.depuisCarte = false; V.qa = ''; return ctx.rendre(); }
    V.abandon = true; majFixe();
  }
  function versPageUnique() { if (!V.sel.size) return; V.mode = 'ajout-page'; V.abandon = false; V.erreurAjout = null; ctx.rendre(); }
  async function validerAjout() {
    const lignes = [];
    for (const b of V.sel.values()) {
      const r1 = lireSaisie(b.stock_reel, b.unite), r2 = lireSaisie(b.stock_souhaite, b.unite);
      if (!r1.ok) { V.erreurAjout = '« ' + b.nom + ' » : stock réel : ' + r1.message; return majFixe(); }
      if (!r2.ok) { V.erreurAjout = '« ' + b.nom + ' » : stock souhaité : ' + r2.message; return majFixe(); }
      const l = { id: b.id, stock_reel: r1.valeur, stock_souhaite: r2.valeur };
      if (b.perso) l.variante = { nom: b.nomVar, description: b.desc.trim() || null };
      lignes.push(l);
    }
    const r = await ctx.ecrire((etat) => Ops.ajouterArticlesInventaire(etat, { lignes }));
    if (!r.ok) { V.erreurAjout = r.message; return majFixe(); }
    V.bandeau = messageAjout(r.crees.map((c) => c.nom));
    V.sel.clear(); V.abandon = false; V.quitter = null; V.erreurAjout = null; V.mode = 'liste'; V.depuisCarte = false; V.qa = '';
    ctx.rendre(); // aucune catégorie ni article n'est ouvert : seul le bandeau confirme
  }
  // Bannière fixe (confirmation d'abandon, erreur de Valider) et barre fixe (sélection, ou Valider / Annuler), collées au-dessus des onglets.
  function majFixe() {
    const confirme = V.abandon || V.quitter;
    const alerte = V.erreurAjout;
    const bandeauAffiche = !!(confirme || alerte);
    bandeauAjout.setAttribute('class', bandeauAffiche ? 'bandeau-fixe' : '');
    remplir(bandeauAjout,
      alerte ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-ajout' }, alerte,
        el('button', { class: 'lien', 'data-id': 'fermer-erreur-ajout', onclick: () => { V.erreurAjout = null; majFixe(); } }, 'OK')) : null,
      confirme ? el('div', { class: 'confirm', role: 'alert', 'data-id': 'confirmation-abandon-ajout' }, 'Abandonner la sélection ? Rien n\'a été ajouté à ton inventaire. ',
        el('button', { class: 'danger', 'data-id': 'confirmer-abandon-ajout', onclick: abandonner }, 'Oui, abandonner'),
        el('button', { class: 'sec', 'data-id': 'continuer-ajout', onclick: () => { V.abandon = false; V.quitter = null; majFixe(); } }, 'Continuer')) : null);
    barreAjout.setAttribute('class', bandeauAffiche ? '' : 'barre-selection');
    const n = V.sel.size;
    remplir(barreAjout, bandeauAffiche ? null : V.mode === 'ajout-page'
      ? [el('button', { 'data-id': 'valider-ajout', onclick: validerAjout }, 'Valider (' + n + ')'),
         el('button', { class: 'sec', 'data-id': 'annuler-ajout-page', onclick: demanderAbandon }, 'Annuler')]
      : [el('span', { class: 'barre-compte', 'data-id': 'compte-selection' }, n ? n + ' article' + (n > 1 ? 's' : '') + ' sélectionné' + (n > 1 ? 's' : '') : 'Aucun article sélectionné'),
         el('button', { 'data-id': 'terminer-ajout', disabled: n === 0, onclick: versPageUnique }, 'Terminer')]);
  }
  // Bandeau de confirmation après l'ajout : texte seul, disparaît au toucher ou après 8 s ; il ne déplace rien (position fixe).
  function toastAjout() {
    if (!V.bandeau) return null;
    const t = V.bandeau;
    const n = el('div', { class: 'toast-info', role: 'status', 'data-id': 'bandeau-ajout-ok', onclick: () => cacherToast(t) }, t);
    V.bandeauEl = n;
    if (V.bandeauProg !== t) { V.bandeauProg = t; setTimeout(() => cacherToast(t), (ctx.outils && ctx.outils.dureeBandeau) || 8000); }
    return n;
  }
  function cacherToast(t) {
    if (V.bandeau !== t) return;
    V.bandeau = null; V.bandeauProg = null;
    const n = V.bandeauEl; V.bandeauEl = null;
    if (n) { n.setAttribute('hidden', 'hidden'); n.style.display = 'none'; } // sans redessiner : on ne perd ni le défilement ni la saisie
  }
  function pageRenseigner() {
    const conteneurs = new Map();
    const contenuBloc = (b) => {
      const eff = () => { if (V.erreurAjout) { V.erreurAjout = null; majFixe(); } };
      const erreur = (m) => { V.erreurAjout = m ? '« ' + b.nom + ' » : ' + m : null; majFixe(); };
      return [
        el('h2', { class: 'titre-ajout' }, picto(el, S.etat, b.ref, 'bloc-picto-' + b.cle, 'encadre'), el('span', {}, b.nom)),
        el('p', { class: 'note', 'data-id': 'infos-' + b.cle }, b.categorie + ' · ' + b.type + ' · unité : ' + b.unite),
        champStock(el, b, 'stock_reel', { libelle: 'Stock réel (vide = Non renseigné)', id: 'ajout-stock_reel-' + b.cle, unite: () => b.unite, surChangement: eff, erreur }),
        champStock(el, b, 'stock_souhaite', { libelle: 'Stock souhaité (facultatif)', id: 'ajout-stock_souhaite-' + b.cle, unite: () => b.unite, surChangement: eff, erreur }),
        b.perso ? el('div', { class: 'fiche' },
          champTexte(el, b, 'nomVar', { libelle: 'Nom précis (marque, modèle…)', id: 'ajout-nom-' + b.cle, placeholder: 'Par exemple : Salomon G10', surChangement: eff }),
          champTexte(el, b, 'desc', { libelle: 'Description (facultative)', id: 'ajout-description-' + b.cle, maxlength: 2000, multiligne: true, surChangement: eff }),
          el('p', { class: 'note', 'data-id': 'note-variante-' + b.cle }, 'Ton article sera une variante de « ' + b.nom + ' » : même catégorie, type et unité. « ' + b.nom + ' » lui-même n\'est pas ajouté à ton inventaire.')) : null,
        el('div', { class: 'actions' },
          b.force ? null : el('button', { class: 'sec', 'data-id': 'personnaliser-' + b.cle, 'aria-pressed': b.perso ? 'true' : 'false',
            onclick: () => { b.perso = !b.perso; eff(); remplir(conteneurs.get(b.cle), contenuBloc(b)); } }, b.perso ? 'Ne pas personnaliser' : 'Personnaliser'),
          el('button', { class: 'lien', 'data-id': 'retirer-sel-' + b.cle, onclick: () => {
            V.sel.delete(b.cle); V.erreurAjout = null;
            if (!V.sel.size) { V.mode = V.depuisCarte ? 'liste' : 'ajout'; V.depuisCarte = false; }
            ctx.rendre(); } }, 'Retirer de la sélection'))];
    };
    const blocs = [...V.sel.values()].map((b) => {
      const c = el('section', { class: 'carte bloc-ajout', 'data-id': 'bloc-' + b.cle });
      conteneurs.set(b.cle, c); remplir(c, contenuBloc(b)); return c;
    });
    majFixe();
    return el('div', {}, el('h1', {}, V.depuisCarte ? 'Nouvelle variante' : 'Renseigner mes articles'),
      el('p', { class: 'note' }, 'Rien n\'entre dans ton inventaire avant « Valider ». « Personnaliser » crée ton propre article (par exemple ta marque) rattaché à celui de la bibliothèque.'),
      V.depuisCarte ? null : el('div', { class: 'ligne-actions' }, el('button', { class: 'sec', 'data-id': 'retour-selection', onclick: () => { V.mode = 'ajout'; V.abandon = false; V.erreurAjout = null; ctx.rendre(); } }, 'Modifier la sélection')),
      ...blocs, el('div', { class: 'espace-barre' }), bandeauAjout, barreAjout);
  }
  function majZone() { zone.replaceChildren(V.mode === 'ajout' ? zoneAjout() : zoneListe()); }

  const recherche = champRecherche(el, { value: V.mode === 'ajout' ? V.qa : V.q, placeholder: 'Rechercher un article', 'aria-label': 'Rechercher', 'data-id': 'recherche' },
    (t) => { if (V.mode === 'ajout') V.qa = t; else V.q = t; majZone(); });
  majZone();

  const onglets = el('div', { class: 'segment' },
    el('button', { class: 'seg' + (V.vue === 'articles' ? ' actif' : ''), 'data-id': 'onglet-articles', onclick: () => { V.vue = 'articles'; V.mode = 'liste'; ctx.rendre(); } }, 'Articles'),
    el('button', { class: 'seg' + (V.vue === 'contenants' ? ' actif' : ''), 'data-id': 'onglet-contenants', onclick: () => { V.vue = 'contenants'; ctx.rendre(); } }, 'Contenants'));

  function pageCreation() {
    const f = V.formArticle;
    const erreurNode = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-formulaire' });
    const montrer = (m) => { erreurNode.textContent = m || ''; };
    const choix = (liste) => [{ v: '', l: 'Choisir…' }, ...liste.map((x) => ({ v: x, l: x }))];
    const icone = champPicto(el, S.etat, f, { id: 'creation', categorie: () => categorieFinale(f) });
    return el('section', { class: 'carte', 'data-id': 'creation-article' }, el('h2', {}, 'Nouvel article personnel'),
      el('p', { class: 'note' }, 'Pour un article absent de la bibliothèque. Il n\'existe que dans ton profil.'),
      champTexte(el, f, 'nom', { libelle: 'Nom', id: 'creation-nom', surChangement: () => montrer(null) }),
      champCategorie(el, S.etat, f, { id: 'creation', surChangement: () => { montrer(null); icone.rafraichir(); }, redessiner: () => ctx.rendre() }),
      icone,
      champSelect(el, f, 'type', choix(['Réutilisable', 'Consommable']), { libelle: 'Type', id: 'creation-type', surChangement: () => montrer(null) }),
      champSelect(el, f, 'unite', choix(UNITES), { libelle: 'Unité', id: 'creation-unite', surChangement: () => montrer(null) }),
      champTexte(el, f, 'description', { libelle: 'Description (facultative)', id: 'creation-description', maxlength: 2000, multiligne: true, surChangement: () => montrer(null) }),
      champStock(el, f, 'stock_reel', { libelle: 'Stock réel (facultatif, vide = Non renseigné)', id: 'creation-stock_reel', unite: () => f.unite, surChangement: () => montrer(null), erreur: montrer }),
      champStock(el, f, 'stock_souhaite', { libelle: 'Stock souhaité (facultatif)', id: 'creation-stock_souhaite', unite: () => f.unite, surChangement: () => montrer(null), erreur: montrer }),
      erreurNode,
      el('div', { class: 'actions empile' },
        el('button', { 'data-id': 'creer-article', onclick: async () => {
          if (!f.type) return montrer('Choisis le type : Réutilisable ou Consommable.');
          if (!f.unite) return montrer('Choisis une unité.');
          const r1 = lireSaisie(f.stock_reel, f.unite), r2 = lireSaisie(f.stock_souhaite, f.unite);
          if (!r1.ok) return montrer('Stock réel : ' + r1.message);
          if (!r2.ok) return montrer('Stock souhaité : ' + r2.message);
          const r = await ctx.ecrire((etat) => Ops.creerArticlePerso(etat, { nom: f.nom, categorie: categorieFinale(f), type: f.type, unite: f.unite,
            description: f.description.trim() || null, famille: f.famille, stock_reel: r1.valeur, stock_souhaite: r2.valeur }));
          if (!r.ok) return montrer(r.message);
          V.ouvertes.add(categorieFinale(f)); V.aReperer = cleRef(r.ref); // la catégorie de l'article créé s'ouvre et on défile jusqu'à lui
          V.message = 'Article « ' + f.nom.trim() + ' » créé.'; V.mode = 'liste'; V.formArticle = nouveauFormArticle(); ctx.rendre(); } }, 'Créer l\'article'),
        el('button', { class: 'sec', 'data-id': 'annuler-creation', onclick: () => { V.mode = 'liste'; V.formArticle = nouveauFormArticle(); ctx.rendre(); } }, 'Annuler')));
  }

  if (V.mode === 'cadrage' && V.cadrage) return el('div', {}, el('h1', {}, 'Inventaire'), pageCadrage());
  if (V.vue === 'contenants') return el('div', {}, el('h1', {}, 'Inventaire'), onglets, pageContenants(ctx));
  if (V.mode === 'creation') return el('div', {}, el('h1', {}, 'Nouvel article'), pageCreation());
  if (V.mode === 'ajout-page') return pageRenseigner();
  if (V.mode === 'ajout') {
    majFixe();
    // Lot E1 : le mode d'emploi est derrière le ⓘ.
    const aide = el('p', { class: 'note', 'data-id': 'aide-ajout', hidden: V.aide ? null : true }, 'Touche « Sélectionner » sur les articles voulus (tu peux chercher et changer de catégorie), puis « Terminer » : tu renseigneras tes quantités sur une seule page. Rien n\'entre dans ton inventaire avant « Valider ». Les sacs, valises et autres contenants se gèrent à part (onglet Contenants).');
    const info = el('button', { class: 'charg-info' + (V.aide ? ' ouvert' : ''), 'data-id': 'info-ajout', 'aria-label': 'Aide de l\'ajout', 'aria-expanded': V.aide ? 'true' : 'false',
      onclick: () => { V.aide = !V.aide; ctx.rendre(); } }, el('span', {}, 'i'));
    return el('div', {}, el('h1', {}, 'Ajouter à mon inventaire'),
      el('div', { class: 'ligne-actions ajout-tete' }, el('button', { class: 'sec', 'data-id': 'annuler-ajout', onclick: demanderAbandon }, 'Annuler'), info),
      aide,
      recherche.bloc, zone, el('div', { class: 'espace-barre' }), bandeauAjout, barreAjout);
  }
  const msg = V.message; V.message = null;
  return el('div', {}, el('h1', {}, 'Inventaire'), onglets, toastAjout(), msg ? el('p', { class: 'ok', 'data-id': 'message-article' }, msg) : null,
    el('div', { class: 'ligne-actions actions empile' },
      el('button', { 'data-id': 'ouvrir-ajout', onclick: () => { V.mode = 'ajout'; V.ajoutes = 0; V.ajoutesCles = []; V.qa = ''; V.sel.clear(); V.abandon = false; V.quitter = null; V.erreurAjout = null; ctx.rendre(); } }, 'Ajouter depuis la bibliothèque'),
      el('button', { class: 'sec', 'data-id': 'ouvrir-creation', onclick: () => { V.mode = 'creation'; ctx.rendre(); } }, 'Créer un article perso')),
    recherche.bloc, zone);
}
