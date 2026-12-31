// Guide pas à pas (4g-0.78) : halo sur l'élément à toucher, bulle avec une seule consigne, « Quitter » toujours visible.
// La bulle se place à l'opposé de l'élément visé. Son état est rangé par profil dans « meta » (hors sauvegarde).
import { demarrerGuide, essaisDe, evenementEssai, listeEssais, majSac, modeleEssai, nbGestes, prochainGeste, sacEssai } from '../src/guide.js';

import * as Ops from '../src/operations.js';
import { supprimerModele } from '../src/modeles.js';

const cleMeta = (profilId) => 'guide_' + profilId;
const PAUSE_SAISIE = 1500; // un nom est considéré écrit quand on quitte le champ, ou après cette pause (fermer le clavier ne quitte pas le champ)

export function creerGuide(ctx) {
  let g = null; let profil = null; let cible = null; let signature = ''; let racine = null; let doc = null;
  let demande = false; // confirmation d'effacement ouverte dans la bulle de fin
  let derniereSaisie = 0; let champSaisi = null; let attente = null; let prevu = null;
  const hote = () => ctx().hoteGuide;
  const enregistrer = () => ctx().db.ecrireMeta(cleMeta(profil), g);

  async function charger(profilId) {
    profil = profilId; signature = ''; demande = false; eteindre();
    const lu = await ctx().db.lireMeta(cleMeta(profilId));
    // Un état de l'ancien guide est gardé comme « déjà vu » : on ne repropose pas l'invitation.
    g = !lu ? null : lu.v === 2 ? lu : { v: 2, actif: false, fini: false, depart: [], ev: null };
  }

  // ---------- Lecture de l'écran ----------
  const marche = (n, test) => { if (n.attrs && test(n)) return n; for (const e of n.enfants || []) { const r = e.attrs ? marche(e, test) : null; if (r) return r; } return null; };
  const tous = (prefixe) => {
    if (racine.querySelectorAll) return [...racine.querySelectorAll('[data-id^="' + prefixe + '"]')];
    const l = []; marche(racine, (n) => { if (String(n.attrs['data-id'] || '').startsWith(prefixe)) l.push(n); return false; }); return l;
  };
  const trouver = (id) => (racine.querySelector ? racine.querySelector('[data-id="' + id + '"]') : marche(racine, (n) => n.attrs['data-id'] === id));
  function vueEcran() {
    const { S, donnees } = ctx();
    return {
      route: S.route, detail: S.evt.detail, trouver,
      attribut: (id, nom) => { const n = trouver(id); return !n ? null : n.getAttribute ? n.getAttribute(nom) : n.attrs[nom]; },
      edition: S.mod.edition, modeleChoisi: ((S.evt.cl && S.evt.cl.modele && S.evt.cl.modele.choisi) || {}).id || null,
      nomSport: (id) => ((donnees.sports || []).find((x) => x.id === id) || {}).nom || '',
      valeur: (id) => String((trouver(id) || {}).value || ''),
      coche: (prefixe) => tous(prefixe).some((n) => n.checked),
      enSaisie: (id) => { const n = trouver(id); return !!n && !!doc && doc.activeElement === n && champSaisi === n && Date.now() - derniereSaisie < PAUSE_SAISIE; },
      // Le bouton « Ajouter » de l'article suggéré (nom exact), sinon le premier résultat.
      suggestion: (nom, prefixe = 'article-ajouter-') => {
        const art = donnees.bib.articles.find((x) => !x.retire && x.nom.toLowerCase() === nom);
        const exact = art && trouver(prefixe + 'bibliotheque:' + art.id) ? prefixe + 'bibliotheque:' + art.id : null;
        if (exact) return exact;
        // Jamais un contenant : il ne se coche pas.
        const id = (n) => (n.getAttribute ? n.getAttribute('data-id') : n.attrs['data-id']);
        const article = (x) => { const [source, ref] = x.slice(prefixe.length).split(':'); return !(S.etat.article({ source, id: ref }) || {}).peut_etre_contenant; };
        return tous(prefixe).map(id).filter((x) => /^(bibliotheque|perso):/.test(x.slice(prefixe.length))).find(article) || null;
      },
    };
  }

  // ---------- Halo et bulle ----------
  function eteindre() { if (cible) cible.removeAttribute('data-guide'); cible = null; }
  function eclairer(id) {
    let n = id ? trouver(id) : null;
    if (n !== cible) { eteindre(); cible = n; }
    if (cible && !cible.hasAttribute('data-guide')) cible.setAttribute('data-guide', '');
    return cible;
  }
  // Où est la cible ? Décide de la place de la bulle et, si la cible est hors de l'écran, du sens de la flèche.
  function placement(n) {
    if (!n || typeof window === 'undefined' || !n.getBoundingClientRect || !window.innerHeight) return { pos: 'bas', fleche: '' };
    const r = n.getBoundingClientRect(); const h = window.innerHeight;
    let bas = h; // bas de la zone réellement visible : au-dessus des onglets et d'une éventuelle barre fixe
    for (const x of racine.querySelectorAll('nav.barre, .bandeau-fixe, .barre-selection')) { if (!x.contains(n)) { const b = x.getBoundingClientRect(); if (b.height) bas = Math.min(bas, b.top); } else return { pos: 'haut', fleche: '' }; }
    if (n.closest('nav.barre')) return { pos: 'haut', fleche: '' };
    if (r.top >= bas - 8) return { pos: 'haut', fleche: '↓ Fais défiler vers le bas' };
    if (r.bottom <= 8) return { pos: 'bas', fleche: '↑ Fais défiler vers le haut' };
    return { pos: r.top > bas - r.bottom ? 'haut' : 'bas', fleche: '' };
  }
  function effacer() { eteindre(); const h = hote(); if (h && signature !== '') h.replaceChildren(); signature = ''; }

  // Recalcule la consigne ; appelé après chaque écriture, chaque dessin, chaque saisie et chaque défilement.
  async function suivre() {
    const { S, el } = ctx();
    if (!g || (!g.actif && !g.bilan) || !S.etat || S.etat.profilId !== profil || !racine || (S.route === 'evenements' && S.evt.impression)) return effacer();
    if (g.bilan) return montrerBilan();
    let changer = false;
    const ev = g.parcours === 3 || g.fini ? null : evenementEssai(S.etat, g);
    if (ev && g.ev !== ev.id) { g = { ...g, ev: ev.id }; changer = true; }
    const modele = g.parcours === 2 && !g.fini ? modeleEssai(S.etat, g) : null;
    if (modele && g.modele !== modele.id) { g = { ...g, modele: modele.id }; changer = true; }
    const sac = g.parcours === 3 && !g.fini ? sacEssai(S.etat, g) : null;
    if (sac && g.sac !== sac.id) { g = { ...g, sac: sac.id }; changer = true; }
    if (g.parcours === 3) { const suite = majSac(S.etat, g); if (suite !== g) { g = suite; changer = true; } }
    const p = g.parcours || 1;
    const geste = g.fini ? { n: nbGestes(g), cible: null, texte: prochainGeste(S.etat, g, vueEcran()).texte, fini: true } : prochainGeste(S.etat, g, vueEcran());
    if (geste.fini && !g.fini) { g = { ...g, fini: true }; changer = true; }
    const n = eclairer(geste.cible);
    const { pos, fleche } = placement(n);
    const effacable = geste.fini && p === 3 && listeEssais(S.etat, g).length > 0;
    const cle = [p, geste.n, geste.texte, geste.fini, pos, fleche, demande].join('|');
    if (cle !== signature) {
      signature = cle;
      hote().replaceChildren(el('div', { class: 'guide-bandeau' + (geste.fini ? ' faite' : ''), role: 'status', 'data-id': 'guide-bandeau', 'data-pos': pos },
        el('div', { class: 'guide-tete' },
          el('p', { class: 'guide-num', 'data-id': 'guide-num' }, geste.fini ? 'Parcours ' + p + ' terminé' : geste.manque ? 'Parcours ' + p : 'Parcours ' + p + ' · ' + geste.n + ' sur ' + nbGestes(g)),
          geste.fini ? null : el('button', { class: 'lien', 'data-id': 'guide-quitter', onclick: quitter }, 'Quitter')),
        el('p', { class: 'guide-texte', 'data-id': 'guide-texte' }, geste.texte),
        fleche ? el('p', { class: 'guide-fleche', 'data-id': 'guide-fleche' }, fleche) : null,
        geste.manque ? el('div', { class: 'actions' }, el('button', { 'data-id': 'guide-suite', onclick: () => versGuide(2) }, 'Parcours 2')) : null,
        geste.fini ? el('div', { class: 'actions' }, p < 3 ? el('button', { 'data-id': 'guide-suite', onclick: () => versGuide(p + 1) }, 'Parcours ' + (p + 1)) : null,
          el('button', { class: p < 3 ? 'sec' : '', 'data-id': 'guide-terminer', onclick: quitter }, 'Terminer')) : null,
        !effacable ? null : demande ? confirmation(null, () => { demande = false; signature = ''; suivre(); })
          : el('div', { class: 'actions' }, el('button', { class: 'sec rouge', 'data-id': 'essai-effacer', onclick: () => { demande = true; suivre(); } }, 'Effacer l\'essai'))));
    }
    if (changer) await enregistrer();
  }
  // ---------- « Effacer l'essai » (4g-0.85) ----------
  // Rien n'est supprimé sans cette liste, cochée, et le bouton rouge.
  function confirmation(passer, annuler) {
    const { el, S } = ctx();
    const liste = listeEssais(S.etat, g);
    const coches = new Set(liste.map((x) => x.id));
    const agir = () => effacerEssai(liste.filter((x) => coches.has(x.id)));
    return el('div', { class: 'essai-confirm', 'data-id': 'essai-confirm' },
      el('p', {}, 'Ces éléments créés pendant le guide seront supprimés définitivement. Décoche ce que tu veux garder.'),
      liste.map((x) => el('label', { class: 'essai-ligne' },
        el('input', { type: 'checkbox', checked: true, 'data-id': 'essai-choix-' + x.id, onchange: (ev) => { if (ev.target.checked) coches.add(x.id); else coches.delete(x.id); } }),
        el('span', {}, x.type + ' : ' + x.nom))),
      el('div', { class: 'actions' },
        el('button', { class: 'danger', 'data-id': 'essai-confirmer', onclick: () => (passer ? passer(agir) : agir()) }, 'Supprimer'),
        el('button', { class: 'sec', 'data-id': 'essai-annuler', onclick: annuler }, 'Annuler')));
  }
  async function effacerEssai(choix) {
    const { S, ecrire } = ctx();
    if (!choix.length || ctx().aller('accueil') === false) return;
    const ids = (table) => choix.filter((x) => x.table === table).map((x) => x.id);
    const essais = essaisDe(S.etat, g);
    const restes = [];
    const faire = async (op, nom) => { const r = await ecrire(op); if (!r.ok) restes.push('« ' + nom + ' » est conservé. ' + r.message); return r.ok; };
    const evs = [];
    for (const x of choix.filter((c) => c.table === 'evenements')) {
      if (S.etat.lire('evenements', x.id).statut !== 'actif' || await faire((e) => Ops.annulerEvenement(e, { evenement_id: x.id }), x.nom)) evs.push(x.id);
    }
    if (evs.length) await faire((e) => Ops.supprimerEvenements(e, { evenement_ids: evs }), 'Événements d\'essai');
    for (const x of choix.filter((c) => c.table === 'modeles_perso')) await faire((e) => supprimerModele(e, { id: x.id }), x.nom);
    for (const id of ids('contenants')) await faire((e) => Ops.supprimerContenant(e, { id }), choix.find((x) => x.id === id).nom);
    for (const table of Object.keys(essais)) essais[table] = essais[table].filter((id) => S.etat.lire(table, id));
    const n = choix.filter((x) => !S.etat.lire(x.table, x.id)).length;
    g = { v: 2, actif: false, fini: false, depart: [], ev: null, essais,
      bilan: [(n > 1 ? n + ' éléments d\'essai supprimés.' : n + ' élément d\'essai supprimé.'), ...restes].join(' ') };
    demande = false; signature = ''; S.evt.detail = null;
    await enregistrer(); ctx().rendre(); await suivre();
  }
  function montrerBilan() {
    const { el } = ctx();
    eteindre();
    if (signature === g.bilan) return undefined;
    signature = g.bilan;
    hote().replaceChildren(el('div', { class: 'guide-bandeau faite', role: 'status', 'data-id': 'guide-bandeau', 'data-pos': 'bas' },
      el('p', { class: 'guide-texte', 'data-id': 'guide-texte' }, g.bilan),
      el('div', { class: 'actions' }, el('button', { 'data-id': 'guide-terminer', onclick: quitter }, 'Terminer'))));
    return undefined;
  }
  // Une seule mise à jour à la fois, juste après que l'écran a bougé.
  function bientot() { if (prevu) return; prevu = setTimeout(() => { prevu = null; suivre().catch(() => {}); }, 30); }
  function brancher(element, document_) {
    racine = element; doc = document_;
    if (typeof window === 'undefined' || typeof MutationObserver === 'undefined') return; // tests : mise à jour demandée à la main
    new MutationObserver(bientot).observe(racine, { childList: true, subtree: true });
    racine.addEventListener('input', (ev) => { champSaisi = ev.target; derniereSaisie = Date.now(); clearTimeout(attente); attente = setTimeout(bientot, PAUSE_SAISIE + 50); bientot(); }, true);
    for (const t of ['change', 'click', 'focusout']) racine.addEventListener(t, bientot, true);
    window.addEventListener('scroll', bientot, { passive: true });
    window.addEventListener('resize', bientot);
  }

  async function lancer(parcours = 1) {
    const { S, rendre } = ctx();
    g = demarrerGuide(S.etat, parcours, g); signature = ''; await enregistrer(); rendre(); await suivre(); ctx().enHaut();
  }
  // Enchaîner depuis la bulle de fin : « aller » demande confirmation si une saisie est en cours.
  async function versGuide(parcours) { if (ctx().aller('accueil') !== false) await lancer(parcours); }
  async function quitter() { g = { ...g, actif: false, bilan: null }; demande = false; effacer(); await enregistrer(); ctx().rendre(); }
  async function plusTard() { g = { v: 2, actif: false, fini: false, depart: [], ev: null }; await enregistrer(); ctx().rendre(); }

  // Accueil : proposé tant qu'aucun événement n'existe et que le guide n'a jamais été lancé ni repoussé.
  function invitation() {
    const { el, S } = ctx();
    if (g || S.etat.stores.evenements.size) return null;
    return el('section', { class: 'carte guide-phare', 'data-id': 'guide-invitation' }, el('h2', {}, 'Guide pas à pas'),
      el('p', { class: 'note' }, 'Crée ton premier événement, un appui à la fois. Tu retrouveras ce guide à tout moment avec le bouton « ? », en haut de l\'écran.'),
      el('div', { class: 'actions' }, el('button', { 'data-id': 'guide-commencer', onclick: () => lancer(1) }, 'Commencer'),
        el('button', { class: 'sec', 'data-id': 'guide-plus-tard', onclick: plusTard }, 'Plus tard')));
  }
  // Aide : toujours relançable, même après une première fois.
  // « passer » : depuis le volet d'aide, referme et revient à l'Accueil avant d'agir.
  function carteAide(passer = null) {
    const { el } = ctx();
    const bouton = (p, titre) => {
      const sien = !!g && (g.parcours || 1) === p;
      const enCours = sien && g.actif && !g.fini;
      const agir = () => (enCours ? undefined : lancer(p));
      return el('button', { class: p === 1 ? '' : 'sec', 'data-id': p === 1 ? 'guide-lancer' : 'guide-lancer-' + p,
        onclick: passer ? () => passer(agir) : enCours ? () => { ctx().aller('accueil'); } : agir },
      (enCours ? 'Reprendre : ' : sien && g.fini ? 'Recommencer : ' : '') + titre);
    };
    const zone = el('div', { 'data-id': 'essai-zone' });
    const proposer = () => {
      const { S } = ctx();
      zone.replaceChildren(...(listeEssais(S.etat, g).length ? [el('div', { class: 'actions' },
        el('button', { class: 'sec rouge', 'data-id': 'essai-effacer', onclick: () => zone.replaceChildren(confirmation(passer, proposer)) }, 'Effacer l\'essai'))] : []));
    };
    proposer();
    return el('section', { class: 'carte', 'data-id': 'guide-aide' }, el('h2', {}, 'Guide pas à pas'),
      el('p', { class: 'note' }, 'C\'est toi qui fais tous les appuis. Commence par le parcours 1.'),
      el('div', { class: 'actions empile' }, bouton(1, 'Mon premier événement'), bouton(2, 'Mon modèle'), bouton(3, 'Mon sac et le chargement')), zone);
  }
  return { charger, suivre, brancher, invitation, carteAide };
}
