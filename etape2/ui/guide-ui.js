// Guide pas à pas (4g-0.74) : bandeau au-dessus de la barre du bas, invitation de l'Accueil, carte de la page Aide, « M'y emmener ».
// Son état est rangé par profil dans « meta » (réglage de ce téléphone, hors sauvegarde).
import { NB_ETAPES, demarrerGuide, evaluerGuide, resteDeLEssai } from '../src/guide.js';
import { ouvrirCreation } from './evenements-ui.js';
import { etatChecklistInitial } from './checklist-ui.js';

export const ETAPES = [
  ['Ton matériel d\'essai', 'Inventaire > « Créer un article perso » : « Essai gourde ». Puis « Contenants » > « Ajouter un contenant » : « Essai sac ».'],
  ['Ton modèle d\'essai', 'Copie un modèle de référence avec « Copier dans Mes modèles », ou touche « Nouveau modèle ».'],
  ['Ajoute ta gourde', 'Ouvre ton modèle, « Modifier ». S\'il est vide, ajoute d\'abord un groupe. Puis « Ajouter un article » : « Essai gourde », et « Valider ».'],
  ['Ton événement d\'essai', '« Créer un événement » : « Essai », une date, un sport, puis « Valider ».'],
  ['Ta check-list', 'Vue « Par groupe » : « Ajouter un modèle », choisis le tien. Puis change la quantité d\'une ligne.'],
  ['Range', '« Préparation par contenant » : « Ajouter un contenant » : « Essai sac ». Puis « Déplacer des lignes » et mets la gourde dedans.'],
  ['Coche', 'Coche seulement « Essai gourde ».'],
  ['Charge', '« Chargement » : touche seulement « Essai sac ». S\'il reste des articles à cocher, l\'événement n\'est pas « Prêt » : c\'est normal.'],
  ['Tu as fait le tour', 'Tes éléments « essai » sont encore là. Tu peux les garder ; l\'effacement en un bouton arrivera plus tard.']];
const cleMeta = (profilId) => 'guide_' + profilId;

// hote : élément vide posé au-dessus de la barre du bas ; il se redessine seul, sans toucher à la page.
export function creerGuide(ctx) {
  let g = null; let profil = null; let vue = null; let fete = null; let minuterie = null;
  const duree = () => ctx().outils.dureeGuide !== undefined ? ctx().outils.dureeGuide : 1500;
  const hote = () => ctx().hoteGuide;
  const enregistrer = () => ctx().db.ecrireMeta(cleMeta(profil), g);
  const calmer = () => { if (minuterie) clearTimeout(minuterie); minuterie = null; fete = null; };

  async function charger(profilId) {
    calmer(); profil = profilId; vue = null;
    g = (await ctx().db.lireMeta(cleMeta(profilId))) || null;
  }
  // Recalcule l'étape ; appelé après chaque écriture et à chaque dessin de l'écran.
  async function suivre({ sansFete = false } = {}) {
    const { S } = ctx();
    if (!g || !g.actif || !S.etat || S.etat.profilId !== profil) return dessiner();
    const r = evaluerGuide(S.etat, g);
    const change = JSON.stringify(r.ids) !== JSON.stringify(g.ids);
    const faite = vue && r.etape > vue.etape ? vue.etape : null;
    vue = r;
    if (faite && !sansFete && !g.masque && duree() > 0) {
      calmer(); fete = faite;
      minuterie = setTimeout(() => { fete = null; minuterie = null; dessiner(); }, duree());
    }
    if (change) { g = { ...g, ids: r.ids }; await enregistrer(); }
    dessiner();
  }
  function dessiner() {
    const h = hote(); if (!h) return;
    const { el, S } = ctx();
    const visible = g && g.actif && !g.masque && vue && S.etat && S.etat.profilId === profil && !(S.route === 'evenements' && S.evt.impression);
    if (!visible) return h.replaceChildren();
    const n = fete || vue.etape;
    const [titre, texte] = ETAPES[n - 1];
    h.replaceChildren(el('div', { class: 'guide-bandeau' + (fete ? ' faite' : ''), role: 'status', 'data-id': 'guide-bandeau' },
      el('p', { class: 'guide-num', 'data-id': 'guide-num' }, fete ? 'Étape ' + n + ' faite' : 'Étape ' + n + ' sur ' + NB_ETAPES + (vue.total > 1 ? ' · ' + vue.faits + ' sur ' + vue.total : '')),
      el('span', { class: 'ev-barre', 'aria-hidden': 'true' }, el('span', { style: 'width:' + Math.round((fete ? n : n - 1) * 100 / NB_ETAPES) + '%' })),
      el('p', { class: 'guide-texte', 'data-id': 'guide-texte' }, el('strong', {}, titre + '. '), texte),
      fete ? null : el('div', { class: 'guide-actions' },
        n < NB_ETAPES ? el('button', { 'data-id': 'guide-emmener', onclick: emmener }, 'M\'y emmener')
          : el('button', { 'data-id': 'guide-terminer', onclick: terminer }, 'Terminer'),
        n < NB_ETAPES ? el('button', { class: 'lien', 'data-id': 'guide-masquer', onclick: masquer }, 'Masquer le guide') : null)));
  }
  async function lancer() {
    const { S } = ctx();
    calmer(); g = demarrerGuide(S.etat, g); vue = null; await enregistrer(); await suivre(); ctx().rendre();
  }
  async function reprendre() { g = { ...g, masque: false }; await enregistrer(); await suivre({ sansFete: true }); ctx().rendre(); }
  async function masquer() { calmer(); g = { ...g, masque: true }; await enregistrer(); ctx().rendre(); }
  async function plusTard() { g = { actif: false, masque: false, fini: false, depart: [], ids: {}, plusTard: true }; await enregistrer(); ctx().rendre(); }
  async function terminer() { calmer(); g = { ...g, actif: false, fini: true }; await enregistrer(); ctx().rendre(); }

  // Ouvre l'écran où se fait l'étape. aller() refuse de partir si une saisie n'est pas validée : on ne force rien.
  function emmener() {
    const { S, aller, versEvenement, rendre } = ctx(); const r = vue; if (!r) return;
    const { ids } = r;
    if (r.etape === 1) {
      if (aller('inventaire') === false) return;
      if (ids.article) S.inv.vue = 'contenants';
      else { S.inv.vue = 'articles'; S.inv.mode = 'creation'; S.inv.formArticle.nom = 'Essai gourde'; }
    } else if (r.etape === 2 || r.etape === 3) {
      if (aller('modeles') === false) return;
      if (r.etape === 3 && ids.modele) S.mod.detail = { source: 'perso', id: ids.modele };
    } else if (r.etape === 4) {
      if (aller('evenements') === false) return;
      ouvrirCreation(S.evt); S.evt.edition.b.nom = 'Essai';
    } else {
      versEvenement(ids.evenement, 'checklists');
      if (S.route !== 'evenements' || S.evt.detail !== ids.evenement) return;
      S.evt.cl = { ...etatChecklistInitial(), evenement_id: ids.evenement, vue: r.etape === 5 ? 'groupe' : r.etape === 8 ? 'chargement' : 'preparation' };
      // Le sac d'essai est ouvert d'office : la gourde à cocher se voit tout de suite.
      for (const x of S.etat.stores.checklist_contenants.values()) if (x.contenant_id === ids.contenant) S.evt.cl.prep.deplies.add(x.id);
    }
    rendre(); ctx().enHaut();
  }

  // Accueil : proposé tant qu'aucun événement n'existe et que le guide n'a jamais été lancé ni repoussé.
  function invitation() {
    const { el, S } = ctx();
    if (g || S.etat.stores.evenements.size) return null;
    return el('section', { class: 'carte', 'data-id': 'guide-invitation' }, el('h2', {}, 'Essaie avec un faux événement'),
      el('p', { class: 'note' }, NB_ETAPES + ' étapes. Tu peux arrêter à tout moment.'),
      el('div', { class: 'actions' }, el('button', { 'data-id': 'guide-commencer', onclick: lancer }, 'Commencer'),
        el('button', { class: 'sec', 'data-id': 'guide-plus-tard', onclick: plusTard }, 'Plus tard')));
  }
  function carteAide() {
    const { el, S } = ctx();
    const enCours = !!(g && g.actif);
    const bloque = !!(g && g.fini && resteDeLEssai(S.etat, g));
    return el('section', { class: 'carte', 'data-id': 'guide-aide' }, el('h2', {}, 'Guide pas à pas'),
      el('p', { class: 'note' }, bloque ? 'Guide terminé. Pour le refaire, supprime d\'abord les éléments « essai » (annule l\'événement, puis supprime-le des archives).'
        : 'Un faux événement, ' + NB_ETAPES + ' étapes, de l\'inventaire au chargement.'),
      bloque ? null : el('button', { 'data-id': 'guide-lancer', onclick: enCours ? reprendre : lancer }, enCours ? 'Reprendre le guide' : g && g.fini ? 'Recommencer' : 'Commencer'));
  }
  return { charger, suivre, invitation, carteAide };
}
