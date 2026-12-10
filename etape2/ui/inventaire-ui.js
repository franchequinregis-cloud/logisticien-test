// Écran Inventaire (étape 2c, v0.2) : affichage informatif par défaut ; bouton « Modifier » pour changer les stocks
// (brouillon, enregistré seulement par « Valider », abandonné par « Annuler »). Erreurs affichées dans la carte de l'article.
import * as Ops from '../src/operations.js';
import { UNITES } from '../src/unites.js';
import { champTexte, champSelect, champStock, champCategorie, categorieFinale } from './champs.js';
import { pageContenants, etatContenantsInitial, reinitContenants } from './contenants-ui.js';
import { cleRef } from '../src/ids.js';
import { planifierRepere } from './repere.js';
import { groupesInventaire, groupesBibliotheque, appliquerBouton, lireSaisie, formaterQuantite } from '../src/inventaire-vue.js';

const nouveauFormArticle = () => ({ nom: '', categorie: '', categorieNouvelle: '', type: '', unite: '', description: '', stock_reel: '', stock_souhaite: '' });
export function reinitialiserBrouillons(V) {
  V.edition.clear(); V.brouillons.clear(); V.erreurCarte = null; V.confirmer = null; V.ajoutesCles = []; V.formArticle = nouveauFormArticle(); reinitContenants(V.cont);
  // 4c-3d : en quittant l'onglet, les catégories se replient (elles s'ouvrent seules pour montrer un article ajouté ou une recherche)
  V.ouvertes.clear(); V.ouvertesAjout.clear();
  if (V.mode === 'creation') V.mode = 'liste';
}
export const etatInventaireInitial = () => ({
  mode: 'liste', q: '', qa: '', aReperer: null, repereEl: null, ouvertes: new Set(), ouvertesAjout: new Set(), confirmer: null, ajoutes: 0,
  edition: new Set(), brouillons: new Map(), erreurCarte: null, ajoutesCles: [],
  vue: 'articles', formArticle: nouveauFormArticle(), message: null, cont: etatContenantsInitial() });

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
    const erreurNode = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-' + k });
    const montrer = (m) => { V.erreurCarte = m ? { cle: k, message: m } : null; erreurNode.textContent = m || ''; };
    if (V.erreurCarte && V.erreurCarte.cle === k) erreurNode.textContent = V.erreurCarte.message;
    const nom = el('div', { class: 'article-nom' }, ligne.nom, ligne.perso ? el('span', { class: 'badge' }, 'Personnel') : null);
    const nv = (ligne.variantes_noms || []).length;
    const mentionVariantes = nv ? el('div', { class: 'note', 'data-id': 'variantes-' + k }, nv + ' variante' + (nv > 1 ? 's' : '') + ' : ' + (nv > 5 ? ligne.variantes_noms.slice(0, 5).join(', ') + ' et ' + (nv - 5) + ' autre' + (nv - 5 > 1 ? 's' : '') : ligne.variantes_noms.join(', '))) : null;
    const mentionVariante = ligne.variante_de_nom ? el('div', { class: 'note', 'data-id': 'variante-de-' + k }, 'variante de ' + ligne.variante_de_nom) : null;

    if (!enEdition) {
      const confirmation = V.confirmer === k;
      return el('div', { class: 'article', 'data-id': 'article-' + k }, nom, mentionVariante, mentionVariantes,
        ligne.perso && ligne.description ? el('div', { class: 'note' }, ligne.description) : null,
        ligne.manque > 0 ? el('div', { class: 'alerte', 'data-id': 'alerte-' + k }, 'Sous le stock souhaité : il manque ' + formaterQuantite(ligne.manque, ligne.unite)) : null,
        ligneStockInfo(ligne, 'stock_reel', 'Stock réel'), ligneStockInfo(ligne, 'stock_souhaite', 'Stock souhaité'),
        erreurNode,
        confirmation
          ? el('div', { class: 'confirm' }, (ligne.perso ? 'Supprimer cet article personnel ? Il disparaît de ton inventaire. ' : 'Retirer cet article de ton inventaire ? '),
              el('button', { class: 'danger', 'data-id': 'confirmer-retrait-' + k, onclick: async () => {
                V.confirmer = null;
                const r = await ctx.ecrire((etat) => (ligne.perso ? Ops.supprimerArticlePerso(etat, { id: ligne.id }) : Ops.retirerDeInventaire(etat, { ref: ligne.ref })));
                if (!r.ok) V.erreurCarte = { cle: k, message: r.message };
                majZone(); } }, ligne.perso ? 'Oui, supprimer' : 'Oui, retirer'),
              el('button', { class: 'sec', 'data-id': 'annuler-retrait-' + k, onclick: () => { V.confirmer = null; majZone(); } }, 'Annuler'))
          : el('div', { class: 'actions' },
              el('button', { 'data-id': 'modifier-' + k, onclick: () => { V.erreurCarte = null; V.confirmer = null; V.edition.add(k); majZone(); } }, 'Modifier'),
              el('button', { class: 'lien', 'data-id': 'retirer-' + k, onclick: () => { V.erreurCarte = null; V.confirmer = k; majZone(); } }, ligne.perso ? 'Supprimer l\'article' : 'Retirer de l\'inventaire')));
    }

    // ----- mode modification : les valeurs vivent dans le brouillon, rien n'est enregistré avant « Valider » -----
    if (!V.brouillons.has(k)) V.brouillons.set(k, { stock_reel: texteStock(ligne.stock_reel), stock_souhaite: texteStock(ligne.stock_souhaite),
      f: ligne.perso ? { nom: ligne.nom, categorie: ligne.categorie, categorieNouvelle: '', type: ligne.type, unite: ligne.unite, description: ligne.description } : null });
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
      return el('div', { class: 'fiche' },
        champTexte(el, b.f, 'nom', { libelle: 'Nom', id: 'fiche-nom-' + k, surChangement: eff }),
        champCategorie(el, S.etat, b.f, { id: 'fiche-' + k, surChangement: eff, redessiner: majZone }),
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
              description: b.f.description.trim() || null, stock_reel: r1.valeur, stock_souhaite: r2.valeur })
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
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'valider-' + k, onclick: valider }, 'Valider'),
        el('button', { class: 'sec', 'data-id': 'annuler-' + k, onclick: () => { V.edition.delete(k); V.brouillons.delete(k); V.erreurCarte = null; majZone(); } }, 'Annuler')));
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
        el('summary', {}, g.categorie + ' (' + g.lignes.length + ')'), ...g.lignes.map((l) => { const n = carteArticle(l); if (V.aReperer === l.cle) V.repereEl = n; return n; }));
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
        el('summary', {}, g.categorie + ' (' + g.lignes.length + ')'),
        ...g.lignes.map((l) => el('div', { class: 'ligne-ajout', 'data-id': 'ligne-ajout-' + l.cle },
          el('span', {}, l.nom), el('button', { class: 'sec', 'data-id': 'ajouter-' + l.cle, 'aria-label': 'Ajouter ' + l.nom,
            onclick: async () => {
              const r = await ctx.ecrire((etat) => Ops.definirStock(etat, { ref: l.ref }));
              if (!r.ok) { S.erreur = r.message; return ctx.rendre(); }
              V.ajoutes += 1; V.ajoutesCles.push(l.cle); majZone(); } }, 'Ajouter'))));
      d.addEventListener('toggle', (e) => { if (recherche) return; if (e.target.hasAttribute('open')) V.ouvertesAjout.add(g.categorie); else V.ouvertesAjout.delete(g.categorie); });
      return d;
    }));
  }
  function majZone() { zone.replaceChildren(V.mode === 'ajout' ? zoneAjout() : zoneListe()); }

  const champRecherche = el('input', { type: 'text', value: V.mode === 'ajout' ? V.qa : V.q, placeholder: 'Rechercher un article', 'aria-label': 'Rechercher', 'data-id': 'recherche',
    oninput: (e) => { if (V.mode === 'ajout') V.qa = e.target.value; else V.q = e.target.value; majZone(); } });
  majZone();

  const onglets = el('div', { class: 'segment' },
    el('button', { class: 'seg' + (V.vue === 'articles' ? ' actif' : ''), 'data-id': 'onglet-articles', onclick: () => { V.vue = 'articles'; V.mode = 'liste'; ctx.rendre(); } }, 'Articles'),
    el('button', { class: 'seg' + (V.vue === 'contenants' ? ' actif' : ''), 'data-id': 'onglet-contenants', onclick: () => { V.vue = 'contenants'; ctx.rendre(); } }, 'Contenants'));

  function pageCreation() {
    const f = V.formArticle;
    const erreurNode = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-formulaire' });
    const montrer = (m) => { erreurNode.textContent = m || ''; };
    const choix = (liste) => [{ v: '', l: 'Choisir…' }, ...liste.map((x) => ({ v: x, l: x }))];
    return el('section', { class: 'carte' }, el('h2', {}, 'Nouvel article personnel'),
      el('p', { class: 'note' }, 'Pour un article absent de la bibliothèque. Il n\'existe que dans ton profil.'),
      champTexte(el, f, 'nom', { libelle: 'Nom', id: 'creation-nom', surChangement: () => montrer(null) }),
      champCategorie(el, S.etat, f, { id: 'creation', surChangement: () => montrer(null), redessiner: () => ctx.rendre() }),
      champSelect(el, f, 'type', choix(['Réutilisable', 'Consommable']), { libelle: 'Type', id: 'creation-type', surChangement: () => montrer(null) }),
      champSelect(el, f, 'unite', choix(UNITES), { libelle: 'Unité', id: 'creation-unite', surChangement: () => montrer(null) }),
      champTexte(el, f, 'description', { libelle: 'Description (facultative)', id: 'creation-description', maxlength: 2000, multiligne: true, surChangement: () => montrer(null) }),
      champStock(el, f, 'stock_reel', { libelle: 'Stock réel (facultatif, vide = Non renseigné)', id: 'creation-stock_reel', unite: () => f.unite, surChangement: () => montrer(null), erreur: montrer }),
      champStock(el, f, 'stock_souhaite', { libelle: 'Stock souhaité (facultatif)', id: 'creation-stock_souhaite', unite: () => f.unite, surChangement: () => montrer(null), erreur: montrer }),
      erreurNode,
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'creer-article', onclick: async () => {
          if (!f.type) return montrer('Choisis le type : Réutilisable ou Consommable.');
          if (!f.unite) return montrer('Choisis une unité.');
          const r1 = lireSaisie(f.stock_reel, f.unite), r2 = lireSaisie(f.stock_souhaite, f.unite);
          if (!r1.ok) return montrer('Stock réel : ' + r1.message);
          if (!r2.ok) return montrer('Stock souhaité : ' + r2.message);
          const r = await ctx.ecrire((etat) => Ops.creerArticlePerso(etat, { nom: f.nom, categorie: categorieFinale(f), type: f.type, unite: f.unite,
            description: f.description.trim() || null, stock_reel: r1.valeur, stock_souhaite: r2.valeur }));
          if (!r.ok) return montrer(r.message);
          V.ouvertes.add(categorieFinale(f)); V.aReperer = cleRef(r.ref); // la catégorie de l'article créé s'ouvre et on défile jusqu'à lui
          V.message = 'Article « ' + f.nom.trim() + ' » créé.'; V.mode = 'liste'; V.formArticle = nouveauFormArticle(); ctx.rendre(); } }, 'Créer l\'article'),
        el('button', { class: 'sec', 'data-id': 'annuler-creation', onclick: () => { V.mode = 'liste'; V.formArticle = nouveauFormArticle(); ctx.rendre(); } }, 'Annuler')));
  }

  if (V.vue === 'contenants') return el('div', {}, el('h1', {}, 'Inventaire'), onglets, pageContenants(ctx));
  if (V.mode === 'creation') return el('div', {}, el('h1', {}, 'Nouvel article'), pageCreation());
  if (V.mode === 'ajout') {
    return el('div', {}, el('h1', {}, 'Ajouter à mon inventaire'),
      el('p', { class: 'note' }, 'Appuie sur « Ajouter » : l\'article rejoint ton inventaire avec un stock « Non renseigné ». En appuyant sur « Terminé », les articles ajoutés s\'ouvrent en modification pour saisir tes quantités (« Annuler » les laisse en « Non renseigné »). Les sacs, valises et autres contenants se gèrent à part (sous-étape 2d).'),
      el('div', { class: 'ligne-actions' }, el('button', { 'data-id': 'terminer-ajout', onclick: () => { V.mode = 'liste'; V.qa = ''; /* les articles ajoutés s'ouvrent en modification : leur catégorie aussi */ for (const c of V.ajoutesCles) { const inv = S.etat.lister('inventaire_articles').find((i) => cleRef(i.ref) === c); if (inv) { V.edition.add(c); const a = S.etat.article(inv.ref); if (a) V.ouvertes.add(a.categorie); } } V.ajoutesCles = []; ctx.rendre(); } }, 'Terminé' + (V.ajoutes ? ' (' + V.ajoutes + ' ajouté' + (V.ajoutes > 1 ? 's' : '') + ')' : ''))),
      champRecherche, zone);
  }
  const msg = V.message; V.message = null;
  return el('div', {}, el('h1', {}, 'Inventaire'), onglets, msg ? el('p', { class: 'ok', 'data-id': 'message-article' }, msg) : null,
    el('div', { class: 'ligne-actions actions' },
      el('button', { 'data-id': 'ouvrir-ajout', onclick: () => { V.mode = 'ajout'; V.ajoutes = 0; V.ajoutesCles = []; V.qa = ''; ctx.rendre(); } }, 'Ajouter depuis la bibliothèque'),
      el('button', { class: 'sec', 'data-id': 'ouvrir-creation', onclick: () => { V.mode = 'creation'; ctx.rendre(); } }, 'Créer un article perso')),
    champRecherche, zone);
}
