// Vue « Préparation par contenant » d'un événement (étape 4c-2) : cases à cocher (un appui = un exemplaire, appui long = en retirer un),
// contenants et sous-contenants, lignes « Hors contenant », déplacement de plusieurs lignes à la fois, ajout et retrait de contenants.
// On ne coche que dans cette vue (décision du 06/12). Chaque action s'enregistre aussitôt ; seule la zone de la check-list est redessinée.
import * as Ops from '../src/operations.js';
import * as P from '../src/preparation.js';
import { nomCle } from '../src/ids.js';
import { formaterQuantite } from '../src/inventaire-vue.js';
import { texteArticlesCoches } from './accords.js';
import { vignettePhoto, vignetteContenant, dessinsParContenant, photosParContenant, photosParVariante } from './photos-ui.js';
import { cleRef } from '../src/ids.js';
import { rechercherArticles } from '../src/modeles.js';
import { ouvrirChoisirArticle } from './variante-ui.js';
import * as GL from './glisse.js';

// `deplies` : contenants dépliés (vide = tout est replié à l'ouverture de l'événement) ; `horsDeplie` : la rubrique « Hors contenant ».
export const etatPreparationInitial = () => ({ deplies: new Set(), horsDeplie: false, selection: null, destination: '', erreurSelection: null, ajout: null, ouverte: null, article: null, options: null, retrait: null, erreur: null,
  tenues: new Map(), replis: new Map(), bloque: null, appuiLong: null }); // 4g-0.20 : lignes éclairées avant de glisser, replis à venir, appuis suspendus
const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');

export function vuePreparation(h) {
  const { ctx, e, CL, actif, dessiner, idChecklist, bandeauConfirm, messages } = h;
  const { el, S } = ctx; const PR = CL.prep;
  const delaiLong = (ctx.outils && ctx.outils.dureeAppuiLong) || 500;
  const data = P.preparationAffichable(S.etat, idChecklist());
  const texteLigne = (l) => formaterQuantite(l.quantite, l.unite || 'unité') + (l.est_variante ? ' · variante de ' + l.generique_nom : '') + (l.note ? ' · ' + l.note : '');
  const aplatir = (noeuds, niveau = 0) => noeuds.flatMap((n) => [{ ...n, niveau }, ...aplatir(n.sous, niveau + 1)]);
  const tous = aplatir(data.contenants);
  const photos = photosParContenant(S.etat);
  const dessins = dessinsParContenant(S.etat);
  const photosArticles = photosParVariante(S.etat);
  const toutesLignes = [...tous.flatMap((n) => n.lignes), ...data.hors.flatMap((g) => g.lignes)];
  const nomDestination = (v) => (v === '__hors' ? 'Hors contenant' : (tous.find((n) => n.id === v) || {}).nom);

  // ---------- Lignes cochées en bas (4g-0.20) ----------
  // Une ligne entièrement cochée descend en bas de son contenant (ou de « Hors contenant »), grisée, la dernière cochée en tête. Décochée, elle
  // reprend sa place. Dans les deux sens : éclairée environ 0,5 s à son ancienne place, puis elle glisse ; les appuis sont suspendus pendant le glissement.
  const dureeEclat = (ctx.outils && ctx.outils.dureeEclat) ?? 500;
  const dureeGlisse = (ctx.outils && ctx.outils.dureeGlisse) ?? 400;
  const dureeRepli = (ctx.outils && ctx.outils.dureeRepli) ?? 600;
  const glissement = (ctx.outils && ctx.outils.glissement) || GL;
  // Le redessin remplace les cases : un appui long commencé sur l'ancienne case ne doit plus se déclencher.
  if (PR.appuiLong) { clearTimeout(PR.appuiLong); PR.appuiLong = null; }
  // La ligne ouverte (quantité) ne bouge pas tant qu'elle reste ouverte.
  const enBas = (l) => (PR.ouverte && PR.ouverte.id === l.placement_id ? PR.ouverte.bas : PR.tenues.has(l.placement_id) ? PR.tenues.get(l.placement_id).bas : l.complete);
  const aFaire = (ls) => ls.filter((l) => !enBas(l));
  const faites = (ls) => ls.filter(enBas).sort((a, b) => b.ordre_coche - a.ordre_coche);
  function suspendre() {
    clearTimeout(PR.bloque);
    PR.bloque = setTimeout(() => { PR.bloque = null; }, dureeGlisse);
  }
  // Un redessin différé ne doit pas tomber sur un autre écran ni sur une saisie en cours (le clavier se fermerait).
  const visible = () => CL.vue === 'preparation' && CL.mode === 'liste' && !PR.ajout && !PR.article;
  function lacher(id) {
    PR.tenues.delete(id);
    if (!visible()) return;
    const avant = glissement.mesurer();
    suspendre(); dessiner();
    glissement.animer(avant, id, dureeGlisse);
  }
  // « Hors contenant » se replie comme un contenant quand toutes ses lignes sont cochées (4g-0.21).
  const HORS = '__hors';
  const prets = (donnees) => {
    const p = new Set(aplatir(donnees.contenants).filter((n) => n.pret).map((n) => n.id));
    const libres = donnees.hors.flatMap((g) => g.lignes);
    if (libres.length && libres.every((l) => l.complete)) p.add(HORS);
    return p;
  };
  const ouvert = (id) => (id === HORS ? PR.horsDeplie : PR.deplies.has(id));
  // Un contenant (ou « Hors contenant ») qui vient d'être terminé se replie, une fois la ligne arrivée en bas. Une seule fois : on peut le rouvrir ensuite.
  function prevoirReplis(avant, delai) {
    const apres = prets(P.preparationAffichable(S.etat, idChecklist()));
    for (const id of apres) {
      if (avant.has(id) || !ouvert(id)) continue;
      clearTimeout(PR.replis.get(id));
      const profil = S.etat.profilId; const cl = idChecklist();
      PR.replis.set(id, setTimeout(() => {
        PR.replis.delete(id);
        if (S.etat.profilId !== profil || PR.selection || !prets(P.preparationAffichable(S.etat, cl)).has(id)) return;
        if (id === HORS) PR.horsDeplie = false; else PR.deplies.delete(id);
        if (!visible()) return;
        suspendre(); dessiner(); glissement.montrer(id === HORS ? 'hors-plier' : 'contenant-' + id);
      }, delai + dureeRepli));
    }
  }
  // Après une écriture sur une ligne : si elle doit changer de côté, on la garde un instant à sa place.
  function suivreLigne(l, readyAvant) {
    const id = l.placement_id;
    const tenue = PR.tenues.get(id);
    const affichee = tenue ? tenue.bas : l.complete;
    if (tenue) { clearTimeout(tenue.minuteur); PR.tenues.delete(id); }
    const p = S.etat.lire('checklist_placements', id);
    const complete = !!p && p.quantite_cochee >= p.quantite;
    const bouge = complete !== affichee && !PR.selection;
    if (bouge) PR.tenues.set(id, { bas: affichee, minuteur: setTimeout(() => lacher(id), dureeEclat) });
    prevoirReplis(readyAvant, bouge ? dureeEclat + dureeGlisse : 0);
  }

  // ---------- Coche ----------
  async function appui(l) {
    if (PR.bloque) return;
    PR.erreur = null;
    const avant = prets(data);
    const r = await ctx.ecrire((etat) => P.cocherSuivant(etat, { placement_id: l.placement_id }));
    if (!r.ok) { PR.erreur = { id: l.placement_id, message: r.message }; CL.message = null; }
    else {
      CL.erreur = null; suivreLigne(l, avant);
      // Générique coché alors que le profil a des variantes : on propose de préciser l'article (la coche est passée, rien n'a été ajouté à l'inventaire).
      CL.message = r.inventaire_ajoute ? '« ' + l.nom + ' » a été ajouté à ton inventaire (stock non renseigné) : renseigne son stock pour activer le contrôle de réservation.'
        : (r.variantes_disponibles > 0 ? 'Tu as ' + pluriel(r.variantes_disponibles, 'variante') + ' de « ' + l.nom + ' » : touche « Choisir mon article » sous la ligne pour préciser laquelle tu emportes.' : null);
    }
    dessiner();
  }
  // Signe visible de l'appui long (décision du 07/12) : surbrillance brève de la case + vibration quand le téléphone le permet.
  // La surbrillance est reportée sur la case redessinée après l'écriture (la case d'origine est remplacée).
  const dureeSignal = (ctx.outils && ctx.outils.dureeSignal) || 300;
  const vibrer = (ctx.outils && ctx.outils.vibrer) || (() => { try { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(30); } catch (_) { /* vibration indisponible ou désactivée */ } });
  function signalerAppuiLong(l) {
    PR.signal = l.placement_id; vibrer();
    setTimeout(() => { PR.signal = null; if (PR.signalEl) { PR.signalEl.classList.remove('appui-long'); PR.signalEl = null; } }, dureeSignal);
  }
  async function retirerUn(l) {
    if (l.cochees <= 0 || PR.bloque) return;
    const avant = prets(data);
    signalerAppuiLong(l);
    PR.erreur = null; CL.message = null;
    const r = await ctx.ecrire((etat) => Ops.cocher(etat, { placement_id: l.placement_id, quantite_cochee: l.cochees - 1 }));
    if (!r.ok) PR.erreur = { id: l.placement_id, message: r.message }; else suivreLigne(l, avant);
    dessiner();
  }
  function caseCoche(l) {
    // Grosse quantité (case unique) : tout ou rien, ni compteur « x/y » ni appui long.
    const b = el('button', { class: 'case-coche' + (l.complete ? ' complete' : (!l.case_unique && l.cochees > 0 ? ' partielle' : '')), 'data-id': 'coche-' + l.placement_id,
      'aria-label': (l.complete ? 'Décocher ' : 'Cocher ') + l.nom + (l.case_unique ? ' (' + formaterQuantite(l.quantite, l.unite || 'unité') + ')' : ' (' + l.cochees + ' sur ' + l.quantite + ')'), 'aria-pressed': l.complete ? 'true' : 'false', disabled: actif ? null : true },
      l.complete ? '✓' : (!l.case_unique && l.quantite > 1 ? l.cochees + '/' + l.quantite : ''));
    if (PR.signal === l.placement_id) { b.classList.add('appui-long'); PR.signalEl = b; }
    let minuteur = null; let long = false;
    const annuler = () => { if (minuteur) { clearTimeout(minuteur); minuteur = null; } };
    if (!l.case_unique) b.addEventListener('pointerdown', () => { long = false; annuler(); minuteur = PR.appuiLong = setTimeout(() => { minuteur = PR.appuiLong = null; long = true; retirerUn(l); }, delaiLong); });
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, annuler);
    b.addEventListener('contextmenu', (ev) => { if (ev.preventDefault) ev.preventDefault(); });
    b.addEventListener('click', () => { if (long) { long = false; return; } appui(l); });
    return b;
  }
  // ---------- Quantité d'une ligne (4g-0.33) ----------
  function fermerLigne() {
    const o = PR.ouverte; if (!o) return;
    PR.ouverte = null; prevoirReplis(o.prets, 0);
  }
  function basculerLigne(l) {
    const deja = PR.ouverte && PR.ouverte.id === l.placement_id;
    const bas = enBas(l);
    fermerLigne();
    if (!deja) PR.ouverte = { id: l.placement_id, bas, prets: prets(data), erreur: null };
    dessiner();
  }
  async function ajuster(l, delta) {
    const r = await ctx.ecrire((etat) => Ops.ajusterPlacement(etat, { placement_id: l.placement_id, delta }));
    if (PR.ouverte) PR.ouverte.erreur = r.ok ? null : r.message;
    if (r.ok) { CL.message = null; CL.erreur = null; }
    dessiner();
  }
  function panneauQuantite(l) {
    return el('div', { class: 'detail-ligne', 'data-id': 'prep-detail-' + l.placement_id },
      el('div', { class: 'qte-ligne' },
        el('button', { class: 'sec', type: 'button', 'data-id': 'prep-moins-' + l.placement_id, 'aria-label': 'Un de moins : ' + l.nom, disabled: l.quantite <= 1, onclick: () => ajuster(l, -1) }, '−'),
        el('span', { class: 'article-nom', role: 'status', 'data-id': 'prep-qte-' + l.placement_id }, formaterQuantite(l.quantite, l.unite || 'unité')),
        el('button', { class: 'sec', type: 'button', 'data-id': 'prep-plus-' + l.placement_id, 'aria-label': 'Un de plus : ' + l.nom, onclick: () => ajuster(l, 1) }, '+')),
      PR.ouverte.erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'prep-erreur-qte-' + l.placement_id }, PR.ouverte.erreur) : null);
  }
  function ligneEl(l) {
    const erreur = PR.erreur && PR.erreur.id === l.placement_id ? PR.erreur.message : null;
    const sel = PR.selection;
    const choisie = sel && sel.has(l.placement_id);
    const choix = sel ? el('input', { type: 'checkbox', checked: !!choisie, 'aria-label': 'Sélectionner ' + l.nom, 'data-id': 'sel-' + l.placement_id,
      onchange: (ev) => { if (ev.target.checked) sel.set(l.placement_id, l.quantite); else sel.delete(l.placement_id); PR.erreurSelection = null; dessiner(); } }) : null;
    const qte = sel && choisie && l.quantite > 1 && !l.case_unique ? el('input', { type: 'text', inputmode: 'numeric', value: String(sel.get(l.placement_id)), 'aria-label': 'Quantité à déplacer de ' + l.nom, 'data-id': 'sel-qte-' + l.placement_id,
      onchange: (ev) => { const t = String(ev.target.value).trim(); if (/^\d+$/.test(t)) sel.set(l.placement_id, Number(t)); else { PR.erreurSelection = 'Quantité à déplacer : un nombre entier d\'au moins 1.'; dessiner(); } } }) : null;
    const tenue = PR.tenues.has(l.placement_id);
    const depliee = actif && !sel && PR.ouverte && PR.ouverte.id === l.placement_id;
    const rangee = el('div', { class: 'prep-ligne' + (tenue ? ' eclat' : (l.complete ? ' faite' : '')), 'data-id': 'prepligne-' + l.placement_id },
      choix, caseCoche(l),
      photosArticles[cleRef(l.ref)] ? vignettePhoto(ctx, photosArticles[cleRef(l.ref)], 'Photo de ' + l.nom, 'prep-vphoto-' + l.placement_id, 'vignette petite') : null,
      el('div', { class: 'prep-texte' }, actif && !sel
          ? el('button', { class: 'nom-qte article-nom', type: 'button', 'data-id': 'prep-ouvrir-' + l.placement_id, 'aria-expanded': depliee ? 'true' : 'false', onclick: () => basculerLigne(l) }, l.nom)
          : el('span', { class: 'article-nom' }, l.nom), el('br'), el('span', { class: 'note' }, texteLigne(l)), qte ? el('div', {}, el('span', { class: 'note' }, 'Déplacer : '), qte) : null,
        actif && (l.nb_variantes > 0 || l.est_variante) && !sel ? el('div', {}, el('button', { class: 'lien', 'data-id': 'prep-choisir-' + l.placement_id, onclick: () => { ouvrirChoisirArticle(CL, S, l.besoin_id); dessiner(); } }, 'Choisir mon article')) : null,
        erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-coche-' + l.placement_id }, erreur) : null));
    return depliee ? el('div', {}, rangee, panneauQuantite(l)) : rangee;
  }

  // ---------- Contenants ----------
  function panneauOptions(n) {
    const descendants = new Set(aplatir(n.sous).map((x) => x.id));
    const parents = tous.filter((x) => x.id !== n.id && !descendants.has(x.id));
    const sel = el('select', { 'data-id': 'cc-parent-' + n.id, 'aria-label': 'Ranger ' + n.nom + ' dans' },
      [{ v: '', l: 'Au premier niveau (pas dans un autre contenant)' }, ...parents.map((x) => ({ v: x.id, l: '— '.repeat(x.niveau) + x.nom }))]
        .map((o) => el('option', { value: o.v, selected: (n.parent_id || '') === o.v }, o.l)));
    sel.addEventListener('change', async (ev) => {
      const r = await ctx.ecrire((etat) => Ops.imbriquerContenant(etat, { checklist_contenant_id: n.id, parent_id: ev.target.value === '' ? null : ev.target.value }));
      if (!r.ok) CL.erreur = r.message; else { CL.erreur = null; CL.message = ev.target.value === '' ? '« ' + n.nom + ' » est au premier niveau.' : '« ' + n.nom + ' » est rangé dans « ' + nomDestination(ev.target.value) + ' ».'; }
      PR.options = null; dessiner();
    });
    const aDuContenu = n.requis > 0 || n.sous.length > 0;
    return el('div', { class: 'detail-ligne', 'data-id': 'cc-panneau-' + n.id },
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Ranger dans'), sel),
      PR.retrait === n.id
        ? el('div', { class: 'confirm', role: 'alert', 'data-id': 'confirmation-retrait-contenant-' + n.id },
            'Retirer « ' + n.nom + ' » de la check-list ? Ses ' + pluriel(n.lignes.length + aplatir(n.sous).reduce((s, x) => s + x.lignes.length, 0), 'ligne') + ' passeront dans « Hors contenant » (coches conservées).',
            el('button', { class: 'danger', 'data-id': 'cc-retirer-confirmer-' + n.id, onclick: () => retirer(n) }, 'Oui, retirer'),
            el('button', { class: 'sec', 'data-id': 'cc-retirer-annuler-' + n.id, onclick: () => { PR.retrait = null; dessiner(); } }, 'Non'))
        : el('div', { class: 'actions' }, el('button', { class: 'lien', 'data-id': 'cc-retirer-' + n.id, onclick: () => { if (aDuContenu) { PR.retrait = n.id; dessiner(); } else retirer(n); } }, 'Retirer de la check-list')));
  }
  async function retirer(n) {
    PR.retrait = null; PR.options = null;
    const r = await ctx.ecrire((etat) => Ops.supprimerContenantChecklist(etat, { checklist_contenant_id: n.id }));
    if (!r.ok) CL.erreur = r.message; else { CL.erreur = null; CL.message = '« ' + n.nom + ' » retiré de la check-list' + (r.etait_vide ? '.' : ' : ses lignes sont dans « Hors contenant ».'); }
    dessiner();
  }
  // Case de présence d'un sous-contenant dans son parent (4c-3c) : un appui coche ou décoche ; cocher un sous-contenant incomplet reste permis,
  // avec un message d'avertissement (non bloquant).
  async function basculerPresence(n) {
    const veut = !n.present;
    const r = await ctx.ecrire((etat) => Ops.marquerContenantPresent(etat, { checklist_contenant_id: n.id, present: veut }));
    if (!r.ok) { CL.erreur = r.message; CL.message = null; dessiner(); return; }
    CL.erreur = null; prevoirReplis(prets(data), 0);
    if (veut) {
      const reste = [];
      if (n.requis > n.cochees) reste.push(texteArticlesCoches(n.cochees, n.requis));
      if (n.presences_manquantes > 0) reste.push(pluriel(n.presences_manquantes, 'sous-contenant') + ' à cocher');
      CL.message = reste.length ? '« ' + n.nom + ' » est coché présent, mais incomplet : ' + reste.join(' ; ') + '.' : null;
    } else CL.message = null;
    dessiner();
  }
  // Repli (4c-3d) : tous les contenants arrivent repliés ; on déplie celui dans lequel on travaille. Le déplacement de lignes montre tout (il faut voir les lignes pour les choisir).
  const estDeplie = (id) => !!PR.selection || PR.deplies.has(id);
  const basculerPli = (id) => { if (PR.deplies.has(id)) PR.deplies.delete(id); else PR.deplies.add(id); dessiner(); };
  function noeudEl(n) {
    const ouvert = PR.options === n.id; const deplie = estDeplie(n.id);
    const sectionContenant = el('section', { class: 'carte contenant-prep', 'data-id': 'contenant-' + n.id },
      el('div', { class: 'entete-groupe' },
        el('div', { class: 'titre-photo' },
          vignetteContenant(ctx, photos[n.contenant_id], dessins[n.contenant_id], 'Photo de ' + n.nom, 'prep-photo-' + n.id, 'prep-dessin-' + n.id),
          el('h2', {}, el('button', { class: 'repli', type: 'button', 'data-id': 'cc-plier-' + n.id, 'aria-expanded': deplie ? 'true' : 'false', disabled: !!PR.selection, onclick: () => basculerPli(n.id) },
            (deplie ? '▾ ' : '▸ ') + n.nom))),
        el('div', {}, n.pret ? el('span', { class: 'badge ok', 'data-id': 'contenant-pret-' + n.id }, 'Prêt à être chargé') : null,
          n.utilise_par.length ? el('span', { class: 'badge indispensable', 'data-id': 'cc-utilise-' + n.id }, 'Utilisé pour ' + n.utilise_par.map((u) => '« ' + u.nom + ' »').join(', ')) : null)),
      el('p', { class: 'note', 'data-id': 'contenant-compteur-' + n.id }, n.requis ? texteArticlesCoches(n.cochees, n.requis) : 'Vide'),
      n.presences_manquantes > 0 ? el('p', { class: 'note', 'data-id': 'contenant-presences-' + n.id }, pluriel(n.presences_manquantes, 'sous-contenant') + ' à cocher') : null,
      n.parent_id ? el('button', { class: 'case-presence' + (n.present ? ' coche' : ''), type: 'button', 'data-id': 'cc-present-' + n.id, 'aria-pressed': n.present ? 'true' : 'false', disabled: !actif,
        onclick: () => basculerPresence(n) }, (n.present ? '✓ ' : '☐ ') + 'Dans « ' + nomDestination(n.parent_id) + ' »') : null,
      deplie ? [
        actif ? el('div', { class: 'actions' }, el('button', { class: 'lien', 'data-id': 'cc-options-' + n.id, 'aria-expanded': ouvert ? 'true' : 'false', onclick: () => { PR.options = ouvert ? null : n.id; PR.retrait = null; dessiner(); } }, ouvert ? 'Fermer les options' : 'Options du contenant')) : null,
        ouvert && actif ? panneauOptions(n) : null,
        aFaire(n.lignes).map(ligneEl),
        !n.lignes.length && !n.sous.length ? el('p', { class: 'note' }, 'Aucune ligne dans ce contenant.') : null,
        n.sous.map(noeudEl),
        faites(n.lignes).map(ligneEl),
        blocArticle(n)] : null);
    if (CL.cibles.contenants.has(n.id)) CL.repereNoeuds.push(sectionContenant); // 4c-3f : contenant qu'on vient d'ajouter
    return sectionContenant;
  }

  // ---------- Article oublié, ajouté dans un contenant (4g-0.33) ----------
  function panneauArticle(n) {
    const A = PR.article;
    const zone = el('div', { 'data-id': 'prep-article-resultats' });
    async function ajouter(r, fusionner) {
      const res = await ctx.ecrire((etat) => Ops.ajouterDansContenant(etat, { checklist_id: idChecklist(), checklist_contenant_id: n.id, ref: r.ref, fusionner }));
      A.doublon = null; A.erreur = null; A.dernier = null;
      if (!res.ok && res.code === 'DOUBLON') A.doublon = { ref: r.ref, nom: r.nom, quantite: res.quantite_actuelle };
      else if (!res.ok) A.erreur = '« ' + r.nom + ' » : ' + res.message;
      else { A.dernier = 'Ajouté dans « ' + n.nom + ' » : ' + r.nom; CL.message = null; CL.erreur = null; }
      dessiner();
    }
    const majResultats = () => {
      const { resultats, total } = rechercherArticles(S.etat, A.q);
      if (String(A.q).trim().length < 2) return zone.replaceChildren(el('p', { class: 'note' }, 'Tape au moins deux lettres (ex. gants, gel).'));
      const l = resultats.filter((r) => !r.contenant);
      if (!l.length) return zone.replaceChildren(el('p', { class: 'note', 'data-id': 'prep-article-aucun' }, 'Aucun article ne correspond.'));
      zone.replaceChildren(el('div', {}, l.map((r) => el('div', { class: 'ligne-ajout', 'data-id': 'prep-resultat-' + cleRef(r.ref) },
        el('div', {}, el('div', { class: 'article-nom' }, r.nom, r.perso ? el('span', { class: 'badge' }, 'Personnel') : null), el('div', { class: 'note' }, r.categorie)),
        el('button', { type: 'button', 'data-id': 'prep-article-ajouter-' + cleRef(r.ref), onclick: () => ajouter(r, false) }, 'Ajouter'))),
        total > resultats.length ? el('p', { class: 'note' }, total + ' résultats : affine ta recherche pour voir les autres.') : null));
    };
    majResultats();
    return el('div', { class: 'detail-ligne', 'data-id': 'prep-article-' + n.id },
      el('input', { type: 'text', value: A.q, placeholder: 'Rechercher un article', 'aria-label': 'Rechercher un article à ajouter dans ' + n.nom, 'data-id': 'prep-article-recherche',
        oninput: (ev) => { A.q = ev.target.value; majResultats(); } }),
      (A.erreur || A.dernier) ? el('p', { role: 'status', class: A.erreur ? 'erreur-champ' : 'ok', 'data-id': 'prep-article-info' }, A.erreur || A.dernier) : null,
      zone,
      el('button', { class: 'sec', type: 'button', 'data-id': 'prep-article-termine', onclick: () => { PR.article = null; dessiner(); } }, 'Terminé'),
      A.doublon ? bandeauConfirm('confirmation-prep-doublon', '« ' + A.doublon.nom + ' » est déjà dans la check-list (quantité ' + A.doublon.quantite + '). En ajouter 1 dans « ' + n.nom + ' » ?',
        el('button', { class: 'danger', type: 'button', 'data-id': 'prep-doublon-ajouter', onclick: () => ajouter(A.doublon, true) }, 'Ajouter'),
        el('button', { class: 'sec', type: 'button', 'data-id': 'prep-doublon-annuler', onclick: () => { A.doublon = null; dessiner(); } }, 'Annuler')) : null);
  }
  function blocArticle(n) {
    if (!actif || PR.selection) return null;
    if (PR.article && PR.article.cc === n.id) return panneauArticle(n);
    return el('div', { class: 'actions' }, el('button', { class: 'sec', type: 'button', 'data-id': 'prep-article-ici-' + n.id,
      onclick: () => { fermerLigne(); PR.article = { cc: n.id, q: '', doublon: null, erreur: null, dernier: null }; dessiner(); } }, 'Ajouter un article dans « ' + n.nom + ' »'));
  }

  // ---------- Ajouter un contenant ----------
  function panneauAjout() {
    const A = PR.ajout;
    const ajoutables = P.contenantsAjoutables(S.etat, idChecklist());
    const zone = el('div', { 'data-id': 'prep-ajout-liste' });
    const selection = el('p', { class: 'note', role: 'status', 'data-id': 'prep-ajout-selection' });
    const alerte = el('p', { class: 'erreur-champ', role: 'alert', 'data-id': 'prep-ajout-alerte' });
    const choisi = () => ajoutables.find((c) => c.id === A.choix) || null;
    const majSelection = () => {
      const c = choisi();
      selection.textContent = c ? 'Sélection : ' + c.nom + ' (' + c.typeNom + ')' : 'Aucun contenant sélectionné.';
      alerte.textContent = c && c.mobilise_ailleurs.length ? 'Attention : « ' + c.nom + ' » est déjà utilisé pour ' + c.mobilise_ailleurs.map((u) => '« ' + u.nom + ' »').join(', ')
        + '. Tu peux l\'ajouter, mais tu ne pourras pas y cocher d\'article tant que cet événement n\'est pas clôturé.' : '';
    };
    const majListe = () => {
      const q = nomCle(A.q || '');
      const l = ajoutables.filter((c) => !q || q.split(/\s+/).every((m) => nomCle(c.nom + ' ' + c.typeNom).includes(m)));
      if (!ajoutables.length) return zone.replaceChildren(el('p', { class: 'note', 'data-id': 'prep-ajout-aucun' }, 'Tous tes contenants sont déjà dans cette check-list. Crée-en un dans l\'Inventaire.'));
      if (!l.length) return zone.replaceChildren(el('p', { class: 'note', 'data-id': 'prep-ajout-aucun-resultat' }, 'Aucun contenant ne correspond à ta recherche.'));
      zone.replaceChildren(el('div', {}, l.map((c) => el('button', { class: 'ligne' + (A.choix === c.id ? ' choisi' : ''), 'data-id': 'prep-ajout-choisir-' + c.id, 'aria-pressed': A.choix === c.id ? 'true' : 'false',
        onclick: () => { A.choix = c.id; majSelection(); majListe(); } },
        el('span', { class: 'article-nom' }, c.nom), el('span', { class: 'note' }, ' · ' + c.typeNom),
        c.mobilise_ailleurs.length ? el('span', { class: 'badge indispensable' }, 'Utilisé ailleurs') : null, A.choix === c.id ? el('span', { class: 'badge' }, 'Sélectionné') : null))));
    };
    majSelection(); majListe();
    const erreur = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'prep-ajout-erreur' });
    const parent = el('select', { 'data-id': 'prep-ajout-parent', 'aria-label': 'Ranger dans' },
      [{ v: '', l: 'Au premier niveau' }, ...tous.map((x) => ({ v: x.id, l: 'Dans « ' + x.nom + ' »' }))].map((o) => el('option', { value: o.v, selected: A.parent === o.v }, o.l)));
    parent.addEventListener('change', (ev) => { A.parent = ev.target.value; });
    return el('section', { class: 'carte', 'data-id': 'prep-ajout' }, el('h2', {}, 'Ajouter un contenant'),
      ajoutables.length ? el('input', { type: 'text', value: A.q || '', placeholder: 'Rechercher un contenant (nom ou type)', 'aria-label': 'Rechercher un contenant', 'data-id': 'prep-ajout-recherche',
        oninput: (ev) => { A.q = ev.target.value; majListe(); } }) : null,
      selection, zone, alerte,
      ajoutables.length && tous.length ? el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Où le ranger ?'), parent) : null,
      erreur,
      el('div', { class: 'actions' },
        ajoutables.length ? el('button', { 'data-id': 'prep-ajout-valider', onclick: async () => {
          const c = choisi(); if (!c) { erreur.textContent = 'Choisis un contenant.'; return; }
          const r = await ctx.ecrire((etat) => Ops.ajouterContenantChecklist(etat, { checklist_id: idChecklist(), contenant_id: c.id, parent_id: A.parent === '' ? null : A.parent }));
          if (!r.ok) { erreur.textContent = r.message; return; }
          PR.deplies.add(r.id); CL.cibles.contenants.add(r.id); if (A.parent) PR.deplies.add(A.parent); // le contenant ajouté (et celui qui le reçoit) s'ouvrent : on vient pour le remplir
          PR.ajout = null; CL.erreur = null; CL.message = 'Contenant « ' + c.nom + ' » ajouté à la check-list.'; dessiner(); } }, 'Ajouter') : null,
        el('button', { class: 'sec', 'data-id': 'prep-ajout-annuler', onclick: () => { PR.ajout = null; dessiner(); } }, 'Annuler')));
  }

  // ---------- Déplacer des lignes ----------
  function barreDeplacement() {
    const sel = PR.selection; if (!sel || !sel.size) return null;
    const liste = el('select', { 'data-id': 'sel-destination', 'aria-label': 'Destination' },
      [{ v: '', l: 'Choisir la destination…' }, { v: '__hors', l: 'Hors contenant' }, ...tous.map((x) => ({ v: x.id, l: '— '.repeat(x.niveau) + x.nom }))].map((o) => el('option', { value: o.v, selected: PR.destination === o.v }, o.l)));
    const erreur = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'sel-erreur' }, PR.erreurSelection || '');
    liste.addEventListener('change', (ev) => { PR.destination = ev.target.value; PR.erreurSelection = null; erreur.textContent = ''; });
    return el('div', { class: 'bandeau-fixe', 'data-id': 'barre-deplacement' }, el('div', { class: 'confirm' },
      pluriel(sel.size, 'ligne') + ' sélectionnée' + (sel.size > 1 ? 's' : '') + ' ', liste, erreur,
      el('button', { 'data-id': 'sel-deplacer', onclick: async () => {
        if (PR.destination === '') { PR.erreurSelection = 'Choisis une destination.'; erreur.textContent = PR.erreurSelection; return; }
        const hors = [...sel.entries()].find(([placement_id, q]) => { const l = toutesLignes.find((x) => x.placement_id === placement_id); return !l || q < 1 || q > l.quantite; });
        if (hors) { const l = toutesLignes.find((x) => x.placement_id === hors[0]); PR.erreurSelection = 'Quantité à déplacer invalide pour « ' + (l ? l.nom : '') + ' » : de 1 à ' + (l ? l.quantite : 0) + '.'; erreur.textContent = PR.erreurSelection; return; }
        const deplacements = [...sel.entries()].map(([placement_id, q]) => { const l = toutesLignes.find((x) => x.placement_id === placement_id); return q < l.quantite ? { placement_id, quantite: q } : { placement_id }; });
        const vers = PR.destination === '__hors' ? null : PR.destination; const nom = nomDestination(PR.destination);
        const r = await ctx.ecrire((etat) => P.deplacerPlusieurs(etat, { deplacements, vers }));
        if (!r.ok) { PR.erreurSelection = r.message; erreur.textContent = r.message; return; }
        CL.erreur = null; CL.message = r.aucun_changement ? 'Ces lignes sont déjà dans « ' + nom + ' ».' : pluriel(r.deplaces, 'ligne') + ' déplacée' + (r.deplaces > 1 ? 's' : '') + ' vers « ' + nom + ' ».';
        if (vers) PR.deplies.add(vers); else PR.horsDeplie = true; // la destination s'ouvre pour montrer le résultat
        PR.selection = null; PR.destination = ''; PR.erreurSelection = null; dessiner(); } }, 'Déplacer'),
      el('button', { class: 'sec', 'data-id': 'sel-annuler', onclick: () => { PR.selection = null; PR.destination = ''; PR.erreurSelection = null; dessiner(); } }, 'Annuler')));
  }

  // ---------- Assemblage ----------
  const { requis, coche } = data.progression;
  return [
    el('p', { class: 'note', 'data-id': 'prep-progression' }, requis ? texteArticlesCoches(coche, requis) : 'Aucun article à préparer pour l\'instant.'),
    actif && requis ? el('p', { class: 'note', 'data-id': 'indication-coche' }, 'Appui court sur une case : cocher un exemplaire de plus. Appui long : en décocher un.' + (toutesLignes.some((x) => x.case_unique) ? ' Les grosses quantités (g, ml, L, ou plus de 20 unités ou paires) se cochent d\'un seul appui.' : '')) : null,
    ...messages(),
    actif ? el('div', { class: 'actions' },
      el('button', { 'data-id': 'prep-ajouter-contenant', onclick: () => { PR.ajout = { q: '', choix: '', parent: '' }; PR.selection = null; dessiner(); } }, 'Ajouter un contenant'),
      toutesLignes.length ? el('button', { class: 'sec', 'data-id': 'prep-deplacer', 'aria-pressed': PR.selection ? 'true' : 'false', onclick: () => { fermerLigne(); PR.article = null; PR.selection = PR.selection ? null : new Map(); PR.destination = ''; PR.erreurSelection = null; PR.ajout = null; dessiner(); } },
        PR.selection ? 'Terminer le déplacement' : 'Déplacer des lignes') : null) : null,
    actif && PR.ajout ? panneauAjout() : null,
    (tous.length || data.hors.length) ? el('div', { class: 'actions' },
      el('button', { class: 'lien', 'data-id': 'prep-tout-plier', disabled: !!PR.selection, onclick: () => {
        const toutOuvert = tous.every((n) => PR.deplies.has(n.id)) && (!data.hors.length || PR.horsDeplie);
        if (toutOuvert) { PR.deplies.clear(); PR.horsDeplie = false; } else { for (const n of tous) PR.deplies.add(n.id); PR.horsDeplie = true; }
        dessiner(); } }, (tous.every((n) => PR.deplies.has(n.id)) && (!data.hors.length || PR.horsDeplie)) ? 'Tout replier' : 'Tout déplier')) : null,
    data.a_associer.length ? el('p', { class: 'note', 'data-id': 'prep-a-associer' }, pluriel(data.a_associer.length, 'contenant') + ' à associer (' + data.a_associer.map((x) => x.nom).join(', ') + ') : fais-le dans la vue « Par groupe ». ',
      el('button', { class: 'lien', 'data-id': 'prep-vers-groupe', onclick: () => { CL.vue = 'groupe'; dessiner(); } }, 'Aller à la vue par groupe')) : null,
    data.contenants.map(noeudEl),
    data.hors.length ? el('section', { class: 'carte', 'data-id': 'prep-hors' },
      el('h2', {}, el('button', { class: 'repli', type: 'button', 'data-id': 'hors-plier', 'aria-expanded': (PR.selection || PR.horsDeplie) ? 'true' : 'false', disabled: !!PR.selection,
        onclick: () => { PR.horsDeplie = !PR.horsDeplie; dessiner(); } }, ((PR.selection || PR.horsDeplie) ? '▾ ' : '▸ ') + 'Hors contenant')),
      el('p', { class: 'note', 'data-id': 'prep-hors-compteur' }, texteArticlesCoches(data.hors_cochees, data.hors_requis)),
      (PR.selection || PR.horsDeplie) ? [
        data.hors.filter((g) => aFaire(g.lignes).length).map((g) => el('div', { 'data-id': 'prep-hors-groupe-' + (g.groupe_id || 'sans') }, data.hors.length > 1 || !g.hors_groupe ? el('p', { class: 'note' }, g.nom) : null, aFaire(g.lignes).map(ligneEl))),
        faites(data.hors.flatMap((g) => g.lignes)).map(ligneEl)] : null)
      : (data.contenants.length && requis ? el('p', { class: 'note', 'data-id': 'prep-tout-range' }, 'Tout est rangé dans un contenant.') : null),
    !data.contenants.length && !data.hors.length && !data.a_associer.length ? el('p', { class: 'note', 'data-id': 'prep-vide' }, 'La check-list est vide : ajoute des articles ou un modèle dans la vue « Par groupe ».') : null,
    barreDeplacement(),
    // Le bandeau fixe du bas ne doit jamais masquer la dernière ligne : tant qu'il est affiché, on laisse de la place pour défiler plus bas.
    PR.selection && PR.selection.size ? el('div', { class: 'espace-deplacement', 'data-id': 'espace-deplacement', 'aria-hidden': 'true' }) : null,
  ];
}
