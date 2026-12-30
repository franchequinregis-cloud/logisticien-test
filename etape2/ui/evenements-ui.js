// Écrans des événements (étape 4a-2) : liste avec Archives repliées, fiche (Informations / Check-lists), formulaire de création et de
// modification sur BROUILLON (rien n'est enregistré avant « Valider », confirmation avant d'abandonner), annulation avec confirmation,
// bloc des événements de l'accueil. La check-list de l'événement est dans checklist-ui.js (4b) ; les documents (dont GPX) dans documents-ui.js (4g-2) ; la météo dans meteo-ui.js (4g-3).
import { vignettePhoto } from './photos-ui.js';
import { PHOTO_PAR_DEFAUT, estPhotoFournie, adressePhotoFournie, photosDesSports } from '../src/photos-fournies.js';
import { champPhoto, fermerCadrage } from './photo-formulaire.js';
import { RAPPORT_EVENEMENT } from '../src/cadrage.js';
import * as Ops from '../src/operations.js';
import * as V from '../src/evenements.js';
import * as K from '../src/checklist.js';
import { pageChecklist } from './checklist-ui.js';
import { pageDocuments } from './documents-ui.js';
import { texteArticlesCoches } from './accords.js';
import { statutEvenement } from '../src/chargement.js';
import { badgeStatut, texteChargementStatut } from './statut-ui.js';
import { pageCloture, ouvrirCloture } from './cloture-ui.js';
import { pageImpression } from './impression-ui.js';
import { faireSauvegarde } from './sauvegarde-ui.js';
import * as L from '../src/localisation.js';
import { carteMeteo } from './meteo-ui.js';

const PAS_ARCHIVES = 10; // archives affichées d'emblée, puis à chaque « Voir plus »
export const etatEvenementsInitial = () => ({ detail: null, onglet: 'infos', edition: null, archives: false, confirmAnnul: false, message: null, erreur: null, cl: null, cloture: null, impression: false, nbArch: PAS_ARCHIVES, selArch: null });
export function reinitEvenements(E) { fermerCadrage(E.edition); E.detail = null; E.onglet = 'infos'; E.edition = null; E.archives = false; E.confirmAnnul = false; E.erreur = null; E.cl = null; E.cloture = null; E.impression = false; E.nbArch = PAS_ARCHIVES; E.selArch = null; E.meteo = null; if (E.doc) E.doc.supprimer = null; }
// Vrai si le formulaire ouvert contient des changements non validés (il faut alors confirmer avant de quitter).
export function brouillonEvenementEnCours(E) { return !!E.edition && JSON.stringify(E.edition.b) !== E.edition.initial; }

// ---------- Textes ----------
export const dateFr = (iso) => { const [a, m, j] = String(iso).split('-'); return `${j}/${m}/${a}`; };
export function texteDates(e) {
  let t = dateFr(e.date_debut) + (e.heure_debut ? ' à ' + e.heure_debut : '');
  if (e.date_fin && e.date_fin !== e.date_debut) t += ' → ' + dateFr(e.date_fin) + (e.heure_fin ? ' à ' + e.heure_fin : '');
  else if (e.heure_fin) t += ' → ' + e.heure_fin;
  return t;
}
export function nomsSports(e, sports) { return e.sport_ids.map((id) => { const s = sports.find((x) => x.id === id); return s ? s.nom : id; }); }
export function texteProgression(p) { return p.requis === 0 ? 'Check-list vide' : texteArticlesCoches(p.coche, p.requis) + ' (' + p.pourcentage + ' %)'; }
const STATUT_TEXTE = { termine: 'Terminé', annule: 'Annulé' };

// ---------- Formulaire : brouillon ----------
function brouillonVide() { return { photo: '', fournie: null, nom: '', date_debut: '', heure_debut: '', date_fin: '', heure_fin: '', sport_ids: [], lieu: '', adresse: '', participants: [], saisieParticipant: '', gps: '', loc: null }; }
function brouillonDe(e) {
  return { photo: '', fournie: e.photo_fournie || '', nom: e.nom, date_debut: e.date_debut, heure_debut: e.heure_debut || '', date_fin: e.date_fin || '', heure_fin: e.heure_fin || '',
    sport_ids: [...e.sport_ids], lieu: e.lieu || '', adresse: e.adresse || '', participants: [...e.participants], saisieParticipant: '',
    gps: e.localisation && e.localisation.source === 'gps' ? L.texteCoordonnees(e.localisation) : '',
    loc: e.localisation ? { ...e.localisation } : null };
}
// 4e-2 : formulaire de création pré-rempli depuis un événement terminé ou annulé (dates à saisir) ; la check-list est recopiée à la validation.
function ouvrirCreationDepuis(E, e) {
  const b = brouillonDe(e); b.date_debut = ''; b.date_fin = ''; b.fournie = null; // ni l'une ni l'autre photo n'est reprise
  E.edition = { id: null, depuis: e.id, depuisNom: e.nom, b, initial: JSON.stringify(b), global: null, abandon: false, quitter: null, erreurParticipant: null }; E.detail = null;
}
export function ouvrirCreation(E) { const b = brouillonVide(); E.edition = { id: null, b, initial: JSON.stringify(b), global: null, abandon: false, quitter: null, erreurParticipant: null }; E.detail = null; }
function ouvrirModification(E, e) { const b = brouillonDe(e); E.edition = { id: e.id, actuelle: e.photo_id || null, b, initial: JSON.stringify(b), global: null, abandon: false, quitter: null, erreurParticipant: null }; }
const videVersNull = (v) => (String(v || '').trim() === '' ? null : v);

export function pageEvenements(ctx) {
  const E = ctx.S.evt;
  if (E.edition) return pageFormulaire(ctx);
  if (E.selArch && E.selArch.confirme) return pageSuppression(ctx);
  if (E.detail) {
    const brut = ctx.S.etat.lire('evenements', E.detail);
    if (brut && E.cloture && E.cloture.id === brut.id && brut.statut === 'actif') {
      const e = V.lireEvenement(brut);
      return pageCloture(ctx, e, (retour) => enteteFiche(ctx, e, { retour, idRetour: 'retour-cloture', libelleRetour: 'Retour à l\'événement', idNom: 'cloture-nom' }));
    }
    if (brut && E.impression) return pageImpression(ctx, V.lireEvenement(brut));
    if (brut) return pageFiche(ctx, V.lireEvenement(brut));
    E.detail = null;
  }
  return pageListe(ctx);
}

// ---------- Photo de l'événement (4g-0.22) ----------
// Sans photo, rien ne change à l'écran (les icônes de sport viendront avec le graphisme).
// La photo personnelle passe avant la photo fournie (4g-0.37). Un nom inconnu n'affiche rien.
const aUnePhoto = (e) => !!e.photo_id || estPhotoFournie(e.photo_fournie);
function vignetteEvenement(ctx, e, dataId, classe) {
  if (e.photo_id) return vignettePhoto(ctx, e.photo_id, '', dataId, classe);
  return ctx.el('img', { class: classe, alt: '', src: adressePhotoFournie(e.photo_fournie), 'data-id': dataId });
}
function avecPhoto(ctx, e, dataId, contenu) {
  if (!aUnePhoto(e)) return contenu;
  const { el } = ctx;
  return el('span', { class: 'evt-avec-photo' }, vignetteEvenement(ctx, e, dataId, 'vignette evt'), el('span', { class: 'evt-texte' }, ...contenu));
}

// Choix affiché dans le formulaire. b.fournie : null = rien choisi, '' = « Aucune », sinon le nom de l'image.
// Rien choisi : seule la photo générique d'« Autre / multisports » est proposée d'office, et à la création seulement.
function fournieChoisie(X) {
  const b = X.b;
  if (b.fournie !== null) return b.fournie;
  return X.id === null && b.sport_ids.includes('multisports') ? PHOTO_PAR_DEFAUT : '';
}

// ---------- Liste ----------
const JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const jour = (iso) => new Date(iso + 'T00:00:00Z');
const heureCourte = (h) => h ? h.replace(/^0?(\d{1,2}):(\d{2})$/, '$1 h $2') : '';
// Ligne sous la case date (4g-0.26) : les heures seules ; pour plusieurs jours, la date de fin.
export function texteHeures(e) {
  const d = heureCourte(e.heure_debut); const f = heureCourte(e.heure_fin);
  if (!e.date_fin || e.date_fin === e.date_debut) return d && f ? d + ' → ' + f : d || (f ? '→ ' + f : '');
  const x = jour(e.date_fin); const fin = x.getUTCDate() + ' ' + MOIS[x.getUTCMonth()] + (f ? ' · ' + f : '');
  return d ? d + ' → ' + fin : 'jusqu\'au ' + fin;
}
// Case date : jour, numéro, mois, année si ce n'est pas l'année en cours ; « J-n » pour un événement actif qui n'a pas commencé.
function caseDate(el, e, aujourdhui) {
  const d = jour(e.date_debut); const n = Math.round((d - jour(aujourdhui)) / 86400000);
  return el('span', { class: 'case-date', 'data-id': 'case-date-' + e.id },
    el('span', { class: 'cd-jour' }, JOURS[d.getUTCDay()]), el('span', { class: 'cd-num' }, String(d.getUTCDate())), el('span', { class: 'cd-mois' }, MOIS[d.getUTCMonth()]),
    e.date_debut.slice(0, 4) !== aujourdhui.slice(0, 4) ? el('span', { class: 'cd-an', 'data-id': 'annee-' + e.id }, e.date_debut.slice(0, 4)) : null,
    e.statut === 'actif' && n >= 0 ? el('span', { class: 'cd-jmoins', 'data-id': 'jmoins-' + e.id }, 'J-' + n) : null);
}
// ---------- En-tête de la fiche (4g-0.51) ----------
const imageSport = (id) => './images/sport/' + id + '.png';
// Sans photo, l'illustration est la silhouette du sport seule, sans cercle (planche 18).
const silhouetteSport = (id) => './images/sport/grand/' + id + '.png';
// Date de l'en-tête : un jour → « Dim. 14 févr. 2027 · 8 h 30 → 16 h 00 » ; plusieurs jours → « 1 mars → 5 mars 2027 » (les heures restent sur « Informations »).
export function texteDateTitre(e) {
  const d = jour(e.date_debut);
  const debut = heureCourte(e.heure_debut); const fin = heureCourte(e.heure_fin);
  const heures = debut && fin ? debut + ' → ' + fin : debut || (fin ? '→ ' + fin : '');
  if (e.date_fin && e.date_fin !== e.date_debut) {
    const f = jour(e.date_fin);
    return { date: d.getUTCDate() + ' ' + MOIS[d.getUTCMonth()] + (d.getUTCFullYear() !== f.getUTCFullYear() ? ' ' + d.getUTCFullYear() : '') + ' → ' + f.getUTCDate() + ' ' + MOIS[f.getUTCMonth()] + ' ' + f.getUTCFullYear(), heures, plusieursJours: true };
  }
  return { date: JOURS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MOIS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(), heures, plusieursJours: false };
}
// Si les heures ne tiennent pas sur une ligne, la coupure se fait avant la flèche.
function coupeAvantFleche(el, texte) {
  const i = texte.indexOf(' → ');
  return i < 0 ? el('span', {}, texte) : el('span', {}, el('span', { class: 'insecable' }, texte.slice(0, i)), ' ', el('span', { class: 'insecable' }, texte.slice(i + 1)));
}
// Silhouette et nom de chaque sport, un par ligne.
function lignesSports(ctx, e, classe) {
  const { el } = ctx; const sports = ctx.donnees.sports || [];
  return e.sport_ids.map((id) => el('span', { class: classe }, el('img', { src: imageSport(id), alt: '' }), el('span', {}, nomsSports({ sport_ids: [id] }, sports)[0])));
}
function enteteFiche(ctx, e, { retour, badge = null, grande = false, avecHeures = false, idRetour = 'retour-evenements', libelleRetour = 'Tous les événements', idNom = null }) {
  const { el } = ctx;
  const premier = e.sport_ids[0];
  // Sur « Informations », la photo est montrée en grand sous les onglets : pas de vignette dans l'en-tête.
  const vignette = aUnePhoto(e) ? (grande ? null : vignetteEvenement(ctx, e, 'fiche-photo', 'vignette evt titre'))
    : (premier ? el('span', { class: 'vignette-sport', 'data-id': 'fiche-sport' }, el('img', { src: silhouetteSport(premier), alt: '' })) : null);
  const quand = texteDateTitre(e);
  // Heures sur « Informations » seulement, et pour un seul jour : à la suite de la date, elles passent ensemble à la ligne.
  const heures = avecHeures && !quand.plusieursJours ? quand.heures : '';
  const autres = e.sport_ids.length - 1;
  return el('div', { class: 'zone-titre' },
    el('button', { class: 'rond-retour', 'data-id': idRetour, 'aria-label': libelleRetour, onclick: retour }, '‹'),
    vignette,
    el('div', { class: 'zt-texte' }, el('h1', { class: e.nom.length > 26 ? 'long' : null, 'data-id': idNom }, e.nom, badge),
      el('p', { class: 'zt-date', 'data-id': 'titre-date' }, el('span', {}, quand.date, heures ? ' ' : null, heures ? el('span', { class: 'insecable' }, '· ' + heures) : null)),
      e.lieu ? el('p', { class: 'zt-lieu', 'data-id': 'titre-lieu' }, el('span', {}, e.lieu)) : null,
      premier ? el('p', { class: 'zt-sport', 'data-id': 'titre-sports' }, el('img', { src: imageSport(premier), alt: '' }),
        el('span', {}, nomsSports({ sport_ids: [premier] }, ctx.donnees.sports || [])[0], autres ? ' ' : null, autres ? el('b', { class: 'insecable' }, '+' + autres) : null)) : null));
}
function grandePhoto(ctx, e) {
  const { el, S } = ctx;
  return el('div', { class: 'grande-photo', 'data-id': 'grande-photo' }, vignetteEvenement(ctx, e, 'fiche-photo', 'vignette evt heros'),
    caseDate(el, e, ctx.outils.aujourdhui()),
    e.statut === 'actif' ? el('span', { class: 'gp-statut' }, badgeStatut(el, statutEvenement(S.etat, e.id).statut, 'photo-statut')) : null);
}
function carteEvenement(ctx, e, { aCloturer = false, manque = false, choix = null } = {}) {
  const { el, S } = ctx;
  const badge = e.statut !== 'actif' ? STATUT_TEXTE[e.statut] : (aCloturer ? 'À clôturer' : null);
  const actif = e.statut === 'actif';
  const heures = texteHeures(e);
  const statut = actif ? statutEvenement(S.etat, e.id) : null;
  const progres = actif ? V.progressionEvenement(S.etat, e.id) : null;
  const charge = actif ? texteChargementStatut(statut) : '';
  const image = aUnePhoto(e) ? vignetteEvenement(ctx, e, 'liste-photo-' + e.id, 'vignette evt carre')
    : el('span', { class: 'sans-photo', 'data-id': 'liste-sport-' + e.id }, e.sport_ids[0] ? el('img', { src: silhouetteSport(e.sport_ids[0]), alt: '' }) : null);
  const ouvrir = () => { S.evt.detail = e.id; S.evt.onglet = 'infos'; S.evt.confirmAnnul = false; S.evt.cl = null; S.evt.cloture = null; S.evt.impression = false; ctx.rendre(); };
  const choisi = choix ? choix.has(e.id) : false;
  return el('button', { class: 'ligne evenement datee' + (choisi ? ' choisi' : ''), 'data-id': (choix ? 'choisir-archive-' : 'ouvrir-evenement-') + e.id,
    'aria-pressed': choix ? (choisi ? 'true' : 'false') : null,
    onclick: choix ? () => { if (choisi) choix.delete(e.id); else choix.add(e.id); ctx.rendre(); } : ouvrir },
    el('span', { class: 'ev-haut' }, image,
      el('span', { class: 'evt-texte' },
        el('span', { class: 'ev-pastilles' },
          badge ? el('span', { class: 'badge ' + (!actif ? e.statut : 'a-cloturer'), 'data-id': 'badge-' + e.id }, badge) : null,
          manque ? el('span', { class: 'badge a-cloturer', 'data-id': 'badge-manque-' + e.id }, 'Manque prévu') : null,
          actif ? badgeStatut(el, statut.statut, 'statut-' + e.id) : null),
        el('span', { class: 'article-nom' }, (choix ? (choisi ? '☑ ' : '☐ ') : '') + e.nom),
        ...lignesSports(ctx, e, 'ev-ligne ev-sport'),
        heures ? el('span', { class: 'ev-ligne ev-heure', 'data-id': 'heures-' + e.id }, coupeAvantFleche(el, heures)) : null,
        e.lieu ? el('span', { class: 'ev-ligne ev-lieu' }, e.lieu) : null),
      caseDate(el, e, ctx.outils.aujourdhui())),
    actif ? el('span', { class: 'ev-progres' },
      el('span', {}, texteProgression(progres)),
      charge ? el('span', { 'data-id': 'chargement-' + e.id }, ' · ' + charge) : null,
      el('span', { class: 'ev-barre' + (statut.statut === 'pret' ? ' pleine' : ''), 'aria-hidden': 'true' }, el('span', { style: 'width:' + progres.pourcentage + '%' }))) : null);
}
function pageListe(ctx) {
  const { el, S } = ctx; const E = S.evt;
  const msg = E.message; E.message = null;
  const actifs = V.evenementsActifs(S.etat);
  const aClore = new Set(V.aCloturer(S.etat, ctx.outils.aujourdhui()).map((e) => e.id));
  const arch = V.archives(S.etat);
  const enManque = K.evenementsEnManque(S.etat);
  return el('div', {}, el('h1', {}, 'Événements'),
    msg ? el('p', { class: 'ok', 'data-id': 'message-evenements' }, msg) : null,
    el('div', { class: 'segment' },
      bascule(ctx, false, 'onglet-avenir', 'À venir (' + actifs.length + ')'),
      bascule(ctx, true, 'archives-bascule', 'Archives (' + arch.length + ')')),
    E.archives ? (arch.length ? sectionArchives(ctx, arch) : el('p', { class: 'note', 'data-id': 'aucune-archive' }, 'Aucune archive.'))
      : el('div', {},
        el('button', { class: 'creer-evt', 'data-id': 'nouvel-evenement', onclick: () => { E.selArch = null; ouvrirCreation(E); ctx.rendre(); } }, el('span', { class: 'plus', 'aria-hidden': 'true' }, '+ '), 'Créer un événement'),
        actifs.length ? el('div', { 'data-id': 'liste-evenements' }, actifs.map((e) => carteEvenement(ctx, e, { aCloturer: aClore.has(e.id), manque: enManque.has(e.id) })))
          : el('p', { class: 'note', 'data-id': 'aucun-evenement' }, 'Aucun événement programmé.')),
    E.archives && E.selArch ? barreArchives(ctx) : null);
}

// ---------- Archives et suppression ----------
function bascule(ctx, archives, dataId, libelle) {
  const { el, S } = ctx; const E = S.evt; const actif = E.archives === archives;
  return el('button', { class: 'seg' + (actif ? ' actif' : ''), 'data-id': dataId, 'aria-pressed': actif ? 'true' : 'false',
    onclick: () => { E.archives = archives; E.selArch = null; ctx.rendre(); } }, libelle);
}
function sectionArchives(ctx, arch) {
  const { el, S } = ctx; const E = S.evt;
  const reste = arch.length - E.nbArch;
  return el('section', { 'data-id': 'archives' },
    el('div', { 'data-id': 'liste-archives' },
      E.selArch ? el('p', { class: 'note' }, 'Touche les événements à supprimer.')
        : el('div', { class: 'ligne-actions' }, el('button', { class: 'sec', 'data-id': 'supprimer-archives', onclick: () => { E.selArch = { ids: new Set(), confirme: false, erreur: null }; ctx.rendre(); } }, 'Supprimer des archives')),
      arch.slice(0, E.nbArch).map((e) => carteEvenement(ctx, e, { choix: E.selArch ? E.selArch.ids : null })),
      reste > 0 ? el('button', { class: 'lien', 'data-id': 'archives-voir-plus', onclick: () => { E.nbArch += PAS_ARCHIVES; ctx.rendre(); } }, 'Voir plus (' + reste + ')') : null,
      E.selArch ? el('div', { class: 'espace-barre' }) : null));
}
function barreArchives(ctx) {
  const { el, S } = ctx; const E = S.evt; const n = E.selArch.ids.size;
  return el('div', { class: 'barre-selection', 'data-id': 'barre-archives' },
    el('span', { class: 'barre-compte', 'data-id': 'archives-compte' }, n + (n > 1 ? ' sélectionnés' : ' sélectionné')),
    el('div', { class: 'actions' },
      el('button', { class: 'sec', 'data-id': 'archives-annuler', onclick: () => { E.selArch = null; ctx.rendre(); } }, 'Annuler'),
      el('button', { class: 'danger', 'data-id': 'archives-supprimer', disabled: n === 0, onclick: () => { E.selArch.confirme = true; ctx.rendre(); } }, 'Supprimer')));
}
function pageSuppression(ctx) {
  const { el, S } = ctx; const E = S.evt; const X = E.selArch;
  const choisis = V.archives(S.etat).filter((e) => X.ids.has(e.id));
  const nb = choisis.length; const nbDocs = S.etat.lister('documents', (d) => X.ids.has(d.evenement_id)).length;
  const retour = () => { X.confirme = false; X.erreur = null; ctx.rendre(); };
  const msg = S.sauv.message; S.sauv.message = null;
  const erreur = X.erreur || S.sauv.erreur; S.sauv.erreur = null;
  async function confirmer() {
    if (X.enCours) return; // deuxième appui pendant l'écriture
    X.enCours = true;
    const r = await ctx.ecrire((etat) => Ops.supprimerEvenements(etat, { evenement_ids: [...X.ids] }));
    X.enCours = false;
    if (!r.ok) { X.erreur = r.message; return ctx.rendre(); }
    E.selArch = null; E.message = r.supprimes + (r.supprimes > 1 ? ' événements supprimés.' : ' événement supprimé.');
    ctx.rendre();
  }
  return el('div', { class: 'page-suppr', 'data-id': 'page-suppression' },
    el('h1', {}, nb > 1 ? 'Supprimer ' + nb + ' événements ?' : 'Supprimer cet événement ?'),
    el('button', { class: 'lien', 'data-id': 'retour-suppression', onclick: retour }, '← Retour à la sélection'),
    el('section', { class: 'carte' },
      el('ul', { 'data-id': 'liste-suppression' }, choisis.map((e) => el('li', {}, e.nom + ' (' + texteDates(e) + ', ' + STATUT_TEXTE[e.statut].toLowerCase() + ')'))),
      el('p', { 'data-id': 'documents-suppression' }, nbDocs === 0 ? 'Aucun document joint.' : nbDocs + (nbDocs > 1 ? ' documents joints seront supprimés aussi.' : ' document joint sera supprimé aussi.')),
      el('p', { class: 'alerte', role: 'alert' }, 'La suppression est définitive : check-lists et documents ne pourront pas être récupérés depuis l\'application. Ton stock ne change pas.')),
    msg ? el('p', { class: 'ok', 'data-id': 'message-suppression' }, msg) : null,
    erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-suppression' }, erreur) : null,
    el('div', { class: 'actions' },
      el('button', { class: 'sec', 'data-id': 'sauvegarder-avant', onclick: () => faireSauvegarde(ctx) }, 'Sauvegarder ce profil d\'abord'),
      el('button', { class: 'danger', 'data-id': 'confirmer-suppression', onclick: confirmer }, 'Supprimer définitivement'),
      el('button', { class: 'sec', 'data-id': 'annuler-suppression', onclick: retour }, 'Annuler')));
}

// ---------- Fiche ----------
function lienVerifier(el, loc, nom, id) { return el('a', { class: 'lien', 'data-id': id, href: L.lienCarte(loc, nom) }, 'Vérifier sur la carte'); }
// Mention discrète « Localisé » (les coordonnées ne s'affichent que s'il n'y a aucun texte) ; sinon « Non localisé » avec « Localiser ».
function ligneLocalisation(ctx, e) {
  const { el, S } = ctx; const E = S.evt;
  const loc = L.localisationEffective(e.localisation, e.adresse, e.lieu);
  const reference = L.texteReference(e.adresse, e.lieu);
  if (loc) return el('div', { 'data-id': 'info-localisation' }, // la carte s'ouvre par « Itinéraire » (4g-0.9)
    reference ? el('p', { class: 'bloc-ok' }, 'Localisé ✓') : [el('span', { class: 'champ-lib' }, 'Point GPS'), el('p', {}, L.texteCoordonnees(loc))]);
  if (!reference || e.statut !== 'actif') return null;
  return el('p', { 'data-id': 'info-localisation' }, el('span', { class: 'note' }, 'Non localisé. '),
    el('button', { class: 'lien', 'data-id': 'localiser-fiche', onclick: () => { ouvrirModification(E, e); E.edition.lancerRecherche = true; ctx.rendre(); } }, 'Localiser'));
}
// ---------- « Informations » en blocs à icône (4g-0.56, planches 3 et 18) ----------
function bloc(el, sorte, titre, dataId, ...contenu) {
  return el('section', { class: 'carte bloc', 'data-id': dataId }, el('h2', { class: 'bloc-titre' + (sorte ? ' ic-' + sorte : '') }, titre), ...contenu);
}
// Une date du bloc « Dates » : « Dim. 14 févr. 2027 · 8 h 30 ».
export function texteJourHeure(iso, heure) {
  const d = jour(iso); const h = heureCourte(heure);
  return JOURS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MOIS[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + (h ? ' · ' + h : '');
}
function blocsInformations(ctx, e, passe) {
  const { el, S } = ctx; const actif = e.statut === 'actif';
  const progres = V.progressionEvenement(S.etat, e.id);
  const statut = actif ? statutEvenement(S.etat, e.id) : null;
  const charge = actif ? texteChargementStatut(statut) : '';
  const itineraire = boutonItineraire(el, e);
  const lieu = e.lieu || e.adresse || ligneLocalisation(ctx, e) || itineraire;
  return el('div', { 'data-id': 'infos-evenement' },
    // Un seul jour : la date et les heures sont dans l'en-tête. Plusieurs jours : bloc « Dates ».
    e.date_fin && e.date_fin !== e.date_debut ? bloc(el, 'dates', 'Dates', 'info-dates',
      el('p', {}, texteJourHeure(e.date_debut, e.heure_debut)), el('p', {}, '→ ' + texteJourHeure(e.date_fin, e.heure_fin))) : null,
    // Plusieurs sports : l'en-tête n'en montre qu'un (« +n »), la liste complète est ici, un par ligne.
    e.sport_ids.length > 1 ? bloc(el, '', 'Sports', 'info-sports', lignesSports(ctx, e, 'bloc-sport')) : null,
    lieu ? bloc(el, 'lieu', 'Lieu', 'bloc-lieu',
      e.lieu ? el('p', { 'data-id': 'info-lieu' }, e.lieu) : null,
      e.adresse ? el('p', { 'data-id': 'info-adresse' }, e.adresse) : null,
      ligneLocalisation(ctx, e), itineraire) : null,
    e.participants.length ? bloc(el, 'participants', 'Participants (' + e.participants.length + ')', 'info-participants',
      el('p', {}, e.participants.join(', '))) : null,
    bloc(el, 'checklist', 'Check-list', 'bloc-checklist',
      el('p', { 'data-id': 'info-progression' }, texteProgression(progres)),
      progres.requis ? el('span', { class: 'ev-barre' + (progres.coche === progres.requis ? ' pleine' : ''), 'aria-hidden': 'true' }, el('span', { style: 'width:' + progres.pourcentage + '%' })) : null,
      actif ? el('p', { 'data-id': 'info-statut' }, badgeStatut(el, statut.statut, 'info-statut-badge')) : null,
      charge ? el('p', { class: 'note', 'data-id': 'info-chargement' }, 'Chargement : ' + charge) : null,
      e.statut === 'annule' ? el('p', { class: 'note' }, 'Événement annulé : il n\'est plus modifiable et ne réserve plus de matériel.') : null,
      e.statut === 'termine' ? el('p', { class: 'note' }, 'Événement terminé : il n\'est plus modifiable.') : null),
    passe ? el('p', { class: 'alerte', 'data-id': 'note-a-cloturer' }, 'La date de cet événement est passée et il n\'est pas encore clôturé : son matériel reste réservé. Clôture-le pour le libérer.') : null);
}
// Proposé sur tous les événements, même passés, terminés ou annulés (validé le 23/12).
function boutonItineraire(el, e) {
  const href = L.lienItineraire(e.localisation, e.adresse, e.lieu, e.nom);
  return href ? el('a', { class: 'bouton sec', 'data-id': 'itineraire', href }, 'Itinéraire') : null;
}
function pageFiche(ctx, e) {
  const { el, S } = ctx; const E = S.evt;
  const msg = E.message; E.message = null;
  const actif = e.statut === 'actif';
  const passe = actif && V.jourFin(e) < ctx.outils.aujourdhui();
  const onglet = (id, lib) => el('button', { class: 'seg' + (E.onglet === id ? ' actif' : ''), 'data-id': 'onglet-evt-' + id, 'aria-pressed': E.onglet === id ? 'true' : 'false', onclick: () => { E.onglet = id; ctx.rendre(); } }, lib);

  const checklists = el('section', { class: 'carte', 'data-id': 'checklists-evenement' }, E.onglet === 'checklists' ? pageChecklist(ctx, e) : null);

  const bandeau = E.confirmAnnul ? el('div', { class: 'bandeau-fixe', 'data-id': 'bandeau-annulation' },
    el('div', { class: 'confirm', role: 'alert', 'data-id': 'confirmation-annulation' },
      'Annuler « ' + e.nom + ' » ? Il ne sera plus modifiable, son matériel réservé sera libéré et il restera dans les Archives. ',
      el('button', { class: 'danger', 'data-id': 'confirmer-annulation', onclick: async () => {
        const r = await ctx.ecrire((etat) => Ops.annulerEvenement(etat, { evenement_id: e.id }));
        E.confirmAnnul = false;
        if (!r.ok) E.erreur = r.message; else E.message = 'Événement annulé.';
        ctx.rendre(); } }, 'Oui, annuler l\'événement'),
      el('button', { class: 'sec', 'data-id': 'garder-evenement', onclick: () => { E.confirmAnnul = false; ctx.rendre(); } }, 'Non, le garder'))) : null;
  const documents = E.onglet === 'documents' ? el('div', { 'data-id': 'documents-evenement' }, pageDocuments(ctx, e)) : null;
  const erreur = E.erreur; E.erreur = null;
  return el('div', {},
    enteteFiche(ctx, e, { grande: E.onglet === 'infos' && aUnePhoto(e), avecHeures: E.onglet === 'infos',
      retour: () => { E.detail = null; E.confirmAnnul = false; if (E.meteo && !E.meteo.enCours) E.meteo = null; ctx.rendre(); },
      badge: e.statut !== 'actif' ? el('span', { class: 'badge ' + e.statut }, STATUT_TEXTE[e.statut]) : (passe ? el('span', { class: 'badge a-cloturer', 'data-id': 'badge-fiche' }, 'À clôturer') : null) }),
    msg ? el('p', { class: 'ok', 'data-id': 'message-evenement' }, msg) : null,
    erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-evenement' }, erreur) : null,
    el('div', { class: 'segment' }, onglet('infos', 'Informations'), onglet('checklists', 'Check-lists'), onglet('documents', 'Documents')),
    E.onglet === 'infos' && aUnePhoto(e) ? grandePhoto(ctx, e) : null,
    E.onglet === 'checklists' ? checklists : E.onglet === 'documents' ? documents : blocsInformations(ctx, e, passe),
    E.onglet === 'infos' ? carteMeteo(ctx, e) : null,
    actif && E.onglet === 'infos' ? el('div', { class: 'actions actions-fiche' },
      el('button', { 'data-id': 'modifier-evenement', onclick: () => { ouvrirModification(E, e); ctx.rendre(); } }, 'Modifier'),
      el('button', { class: 'sec', 'data-id': 'cloturer-evenement', onclick: () => { ouvrirCloture(E, S.etat, e.id); ctx.rendre(); } }, 'Clôturer l\'événement'),
      el('button', { class: 'lien risque', 'data-id': 'annuler-evenement', onclick: () => { E.confirmAnnul = true; ctx.rendre(); } }, 'Annuler l\'événement')) : null,
    !actif && E.onglet === 'infos' ? el('div', { class: 'actions actions-fiche' },
      el('button', { 'data-id': 'creer-depuis', onclick: () => { ouvrirCreationDepuis(E, e); ctx.rendre(); } }, 'Créer un événement à partir de celui-ci')) : null,
    bandeau);
}

// ---------- Formulaire ----------
const MESSAGE_GPS = 'Point GPS illisible : écris deux nombres en degrés décimaux, par exemple 46.95200, 6.31200.';
// Un point GPS saisi l'emporte ; sinon le résultat de recherche, s'il correspond toujours au texte.
function localisationDuBrouillon(b) {
  const p = L.analyserPointGps(b.gps);
  if (p) return { ...p, source: 'gps', libelle: null, texte: null };
  if (String(b.gps || '').trim() || !b.loc || b.loc.source !== 'recherche') return null;
  return L.localisationEffective(b.loc, b.adresse, b.lieu);
}
function pageFormulaire(ctx) {
  const { el, S } = ctx; const E = S.evt; const X = E.edition; const b = X.b; const sports = ctx.donnees.sports || [];
  const creation = X.id === null;

  // Bannière FIXE (erreur de Valider, confirmation d'abandon) collée au-dessus des onglets : visible où qu'on soit dans le formulaire.
  // 4g-0.28 : le même bloc fixe porte aussi « Valider » et « Annuler » (sauf pendant le cadrage, qui a ses propres boutons).
  const bandeau = el('div', { 'data-id': 'bandeau-formulaire-evenement' });
  let boutons = null;
  function majBarre() {
    const confirme = X.abandon || X.quitter;
    bandeau.setAttribute('class', boutons && !confirme ? 'bandeau-fixe barre-formulaire' : X.global || confirme ? 'bandeau-fixe' : '');
    bandeau.replaceChildren(...[
      X.global ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-formulaire-evenement' }, X.global,
        el('button', { class: 'lien', 'data-id': 'fermer-erreur-evenement', onclick: () => { X.global = null; majBarre(); } }, 'OK')) : null,
      confirme ? el('div', { class: 'confirm', role: 'alert', 'data-id': 'confirmation-abandon-evenement' }, el('p', {}, 'Abandonner les changements non enregistrés ?'),
        el('button', { class: 'danger', 'data-id': 'confirmer-abandon-evenement', onclick: () => { const vers = X.quitter; liberer(); fermerCadrage(X); E.edition = null; if (vers) ctx.aller(vers); else ctx.rendre(); } }, 'Oui, abandonner'),
        el('button', { class: 'sec', 'data-id': 'continuer-evenement', onclick: () => { X.abandon = false; X.quitter = null; majBarre(); } }, 'Continuer à modifier')) : null,
      confirme ? null : boutons].filter(Boolean)); // pendant la question d'abandon, seuls « Oui » et « Continuer » restent
  }
  const toucher = () => { if (X.global) { X.global = null; majBarre(); } };
  if (X.fournieInitiale === undefined) X.fournieInitiale = b.fournie;
  function photosFournies() {
    const noms = photosDesSports(b.sport_ids);
    if (!noms.length) return el('p', { class: 'note', 'data-id': 'fournies-aide' }, 'Coche un sport pour voir les photos fournies.');
    const choisie = fournieChoisie(X);
    const choix = (nom, contenu, libelle) => el('button', { type: 'button', class: 'fournie' + (choisie === nom ? ' choisie' : ''), 'data-id': 'fournie-' + (nom || 'aucune'),
      'aria-pressed': choisie === nom ? 'true' : 'false', 'aria-label': libelle, onclick: () => { b.fournie = nom; toucher(); X.majPhoto(); } }, contenu);
    return el('div', { class: 'fournies', 'data-id': 'photos-fournies' },
      noms.map((nom, i) => choix(nom, el('img', { alt: '', src: adressePhotoFournie(nom) }), 'Photo fournie ' + (i + 1))),
      choix('', 'Aucune', 'Aucune photo'));
  }
  const photo = champPhoto(ctx, X, { suffixe: 'evt', bouton: 'photo-evenement', rapport: RAPPORT_EVENEMENT, alt: 'Photo de l\'événement', question: 'Retirer la photo de cet événement ?',
    note: 'Format 4:3 : une photo d’un autre format se cadre à la main. Elle est enregistrée quand tu valides l’événement.',
    sansPhoto: photosFournies,
    aideRepliee: true, classeTitre: 'titre-icone ic-photo',
    ouvert: () => E.edition === X, surChange: (marque) => {
      b.photo = marque;
      // Photo personnelle ajoutée ou retirée : le choix d'une photo fournie repart de zéro.
      b.fournie = creation ? (marque === '' || marque === 'retiree' ? null : '') : (marque === '' ? X.fournieInitiale : '');
      toucher(); } });
  const P = photo.P; const liberer = photo.liberer;
  if (X.cadrage) {
    majBarre(); // la confirmation d'abandon doit rester visible si on touche un onglet pendant le cadrage
    return el('div', {}, el('h1', {}, creation ? 'Nouvel événement' : 'Modifier l\'événement'), photo.pageCadrage(), bandeau);
  }
  boutons = el('div', { class: 'actions', 'data-id': 'barre-formulaire-evenement' },
    el('button', { 'data-id': 'valider-evenement', onclick: valider }, 'Valider'),
    el('button', { class: 'sec', 'data-id': 'annuler-formulaire-evenement', onclick: annuler }, 'Annuler'));
  majBarre();

  async function valider() {
    if (P.enCours) { X.global = 'Patiente : la photo est en cours de préparation.'; return majBarre(); }
    if (String(b.nom).trim() !== '' && !b.date_debut) { X.global = 'Indique la date de début.'; return majBarre(); }
    const saisieGps = String(b.gps || '').trim();
    if (saisieGps && !L.analyserPointGps(saisieGps)) { X.global = MESSAGE_GPS; return majBarre(); }
    const champs = { localisation: localisationDuBrouillon(b), nom: b.nom, date_debut: b.date_debut, heure_debut: videVersNull(b.heure_debut), date_fin: videVersNull(b.date_fin), heure_fin: videVersNull(b.heure_fin),
      sport_ids: b.sport_ids, sports, lieu: b.lieu, adresse: b.adresse, participants: b.participants, photo: X.octets, photo_fournie: fournieChoisie(X) };
    const r = await ctx.ecrire((etat) => (creation ? (X.depuis ? Ops.creerEvenementDepuis(etat, { source_id: X.depuis, ...champs }) : Ops.creerEvenement(etat, champs)) : Ops.modifierEvenement(etat, { evenement_id: X.id, ...champs })));
    if (!r.ok) { X.global = r.message; return majBarre(); }
    liberer(); E.edition = null; E.detail = creation ? r.evenement_id : X.id; E.onglet = 'infos';
    E.message = creation ? (X.depuis ? 'Événement créé à partir de « ' + X.depuisNom + ' ».' + (r.lignes_ignorees ? ' ' + r.lignes_ignorees + ' ligne' + (r.lignes_ignorees > 1 ? 's' : '') + ' non reprise' + (r.lignes_ignorees > 1 ? 's' : '') + ' (article introuvable).' : '') : 'Événement créé.') : 'Événement modifié.';
    ctx.rendre();
  }
  function annuler() {
    if (!brouillonEvenementEnCours(E)) { liberer(); E.edition = null; return ctx.rendre(); }
    X.abandon = true; majBarre();
  }

  const texte = (cle, libelle, id, maxlength) => {
    const inp = el('input', { type: 'text', maxlength, value: b[cle], 'data-id': id, 'aria-label': libelle });
    const saisie = (ev) => { b[cle] = ev.target.value; toucher(); };
    inp.addEventListener('input', saisie); inp.addEventListener('change', saisie);
    if (cle === 'adresse' || cle === 'lieu') { inp.addEventListener('input', referenceChangee); inp.addEventListener('change', referenceChangee); }
    return el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, libelle), inp);
  };
  const dateOuHeure = (cle, libelle, id, type) => {
    const inp = el('input', { type, value: b[cle], 'data-id': id, 'aria-label': libelle });
    const saisie = (ev) => { b[cle] = ev.target.value; toucher(); };
    inp.addEventListener('input', saisie); inp.addEventListener('change', saisie);
    return el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, libelle), inp);
  };
  // Heure en deux listes (heure, minutes) plutôt que le sélecteur d'heure d'Android : ce dernier est un composant du système dont le bouton
  // « Définir » peut sortir de l'écran (constaté sur le realme, 03/12). Minutes par pas de 5 ; une minute déjà enregistrée hors pas est conservée.
  const heureEnListes = (cle, libelle, id) => {
    const p2 = (n) => String(n).padStart(2, '0');
    const [hh, mm] = b[cle] ? String(b[cle]).split(':') : ['', ''];
    const minutes = Array.from({ length: 12 }, (_, i) => p2(i * 5));
    if (mm && !minutes.includes(mm)) { minutes.push(mm); minutes.sort(); }
    const option = (v, l, choisi) => el('option', { value: v, selected: choisi }, l);
    const listeH = el('select', { 'data-id': id + '-h', 'aria-label': libelle + ' : heure' },
      option('', '--', hh === ''), Array.from({ length: 24 }, (_, i) => option(p2(i), p2(i), p2(i) === hh)));
    const listeM = el('select', { 'data-id': id + '-m', 'aria-label': libelle + ' : minutes', disabled: hh === '' },
      option('', '--', mm === ''), minutes.map((m) => option(m, m, m === mm)));
    const maj = () => {
      if (listeH.value === '') { listeM.value = ''; listeM.disabled = true; b[cle] = ''; }
      else { if (listeM.value === '') listeM.value = '00'; listeM.disabled = false; b[cle] = listeH.value + ':' + listeM.value; }
      toucher();
    };
    listeH.addEventListener('change', maj); listeM.addEventListener('change', maj);
    return el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, libelle),
      el('div', { class: 'heure-ligne' }, listeH, el('span', { 'aria-hidden': 'true' }, ':'), listeM));
  };
  const basculerSport = (id, coche) => {
    const s = new Set(b.sport_ids); if (coche) s.add(id); else s.delete(id);
    b.sport_ids = sports.map((x) => x.id).filter((x) => s.has(x));
    if (b.fournie && !photosDesSports(b.sport_ids).includes(b.fournie)) b.fournie = null; // sport décoché : sa photo part avec lui
    toucher(); X.majPhoto();
  };

  // Localisation : seule cette zone est redessinée. La recherche en cours est gardée dans X (le formulaire peut être redessiné pendant l'attente).
  const zoneLocalisation = el('div', { 'data-id': 'zone-localisation' });
  function majLocalisation() {
    const R = X.recherche; const loc = localisationDuBrouillon(b);
    const saisieGps = String(b.gps || '').trim();
    let etat;
    if (loc) etat = el('div', { class: 'ok', 'data-id': 'etat-localisation' },
      el('div', {}, loc.source === 'gps' ? 'Point GPS : ' + L.texteCoordonnees(loc) : 'Localisé : ' + (loc.libelle || L.texteCoordonnees(loc))),
      lienVerifier(el, loc, b.nom, 'carte-formulaire'),
      el('button', { class: 'lien', 'data-id': 'retirer-localisation', onclick: () => { b.loc = null; b.gps = ''; champGps.value = ''; X.recherche = null; toucher(); majLocalisation(); } }, 'Retirer'));
    else if (saisieGps) etat = el('p', { class: 'note', 'data-id': 'gps-incomplet' }, 'Point GPS pas encore lisible (exemple : 46.95200, 6.31200).');
    else etat = el('p', { class: b.loc ? 'alerte' : 'note', 'data-id': 'non-localise' }, b.loc ? 'L\'adresse a changé : relance la recherche.' : 'Non localisé.');
    zoneLocalisation.replaceChildren(...[etat,
      R && R.enCours ? el('p', { class: 'note', 'data-id': 'recherche-en-cours' }, 'Recherche…') : null,
      R && R.message ? el('div', { class: 'alerte', role: 'status', 'data-id': 'message-recherche' }, R.message) : null,
      R && R.resultats && R.resultats.length ? el('div', { 'data-id': 'resultats-recherche' },
        el('p', { class: 'note' }, 'Choisis le bon endroit (ton texte ne change pas) :'),
        R.resultats.map((x, i) => el('button', { class: 'ligne', 'data-id': 'resultat-' + i, onclick: () => {
          b.loc = { lat: x.lat, lon: x.lon, source: 'recherche', libelle: x.libelle, texte: R.texte };
          b.gps = ''; champGps.value = ''; X.recherche = null; toucher(); majLocalisation(); } }, x.libelle)),
        el('p', { class: 'note' }, 'Données © contributeurs OpenStreetMap.')) : null].filter(Boolean));
  }
  function referenceChangee() {
    if (X.recherche && X.recherche.texte !== L.texteReference(b.adresse, b.lieu)) X.recherche = null; // résultats d'un ancien texte
    majLocalisation();
  }
  async function chercher() {
    const texte = L.texteReference(b.adresse, b.lieu);
    if (!texte) { X.recherche = { texte, message: 'Écris d\'abord une adresse ou un lieu.' }; return majLocalisation(); }
    const R = { texte, enCours: true };
    X.recherche = R; majLocalisation();
    const r = await ctx.outils.chercherLieux(texte);
    if (E.edition !== X || X.recherche !== R) return; // formulaire fermé ou texte modifié entre-temps
    R.enCours = false;
    if (!r.ok) R.message = r.message;
    else if (!r.resultats.length) R.message = 'Aucun endroit trouvé. Précise l\'adresse (commune, code postal) ou saisis un point GPS.';
    else R.resultats = r.resultats;
    X.majLocalisation();
  }
  X.majLocalisation = majLocalisation;
  const champGps = el('input', { type: 'text', maxlength: 60, placeholder: 'Ex. 46.95200, 6.31200', value: b.gps, 'data-id': 'evt-gps', 'aria-label': 'Point GPS' });
  const saisieGpsChamp = (ev) => { b.gps = ev.target.value; if (b.loc && b.loc.source === 'gps') b.loc = null; toucher(); majLocalisation(); };
  champGps.addEventListener('input', saisieGpsChamp); champGps.addEventListener('change', saisieGpsChamp);
  majLocalisation();
  if (X.lancerRecherche) { X.lancerRecherche = false; chercher(); }

  // Participants : un champ, « Ajouter », et la liste avec « Retirer ». Seule cette zone est redessinée (la frappe ailleurs n'est pas perdue).
  const zoneParticipants = el('div', { 'data-id': 'zone-participants' });
  function majParticipants() {
    zoneParticipants.replaceChildren(...[
      b.participants.length ? el('div', {}, b.participants.map((p, i) => el('div', { class: 'ligne-ajout', 'data-id': 'participant-' + i },
        el('span', {}, p), el('button', { class: 'lien', 'data-id': 'retirer-participant-' + i, 'aria-label': 'Retirer ' + p, onclick: () => { b.participants.splice(i, 1); toucher(); majParticipants(); } }, 'Retirer'))))
        : el('p', { class: 'note' }, 'Aucun participant.'),
      X.erreurParticipant ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-participant' }, X.erreurParticipant) : null].filter(Boolean));
  }
  function ajouterParticipant() {
    const nom = String(b.saisieParticipant || '').trim();
    if (!nom) { X.erreurParticipant = 'Écris un nom avant d\'ajouter.'; return majParticipants(); }
    const r = Ops.validerParticipants([...b.participants, nom]);
    if (!r.ok) { X.erreurParticipant = r.message; return majParticipants(); }
    b.participants = r.participants; b.saisieParticipant = ''; X.erreurParticipant = null; toucher();
    champParticipant.value = ''; majParticipants();
  }
  const champParticipant = el('input', { type: 'text', maxlength: 80, placeholder: 'Nom du participant', value: b.saisieParticipant, 'data-id': 'participant-saisie', 'aria-label': 'Nom du participant' });
  const saisieP = (ev) => { b.saisieParticipant = ev.target.value; };
  champParticipant.addEventListener('input', saisieP); champParticipant.addEventListener('change', saisieP);
  majParticipants(); majBarre();

  // 4g-0.69 (planche 12) : l'aide de « Lieu » est derrière un ⓘ ; la mention sur l'envoi du texte reste visible sous « Localiser ».
  const aideLieu = el('p', { class: 'note', 'data-id': 'aide-lieu', hidden: X.aideLieu ? null : 'hidden' }, 'Cherche l\'adresse (ou, à défaut, le lieu). Il faut une connexion.');
  const infoLieu = el('button', { class: 'charg-info' + (X.aideLieu ? ' ouvert' : ''), type: 'button', 'data-id': 'info-lieu-aide', 'aria-label': 'Aide du lieu', 'aria-expanded': X.aideLieu ? 'true' : 'false',
    onclick: () => { X.aideLieu = !X.aideLieu; if (X.aideLieu) aideLieu.removeAttribute('hidden'); else aideLieu.setAttribute('hidden', 'hidden');
      infoLieu.setAttribute('class', 'charg-info' + (X.aideLieu ? ' ouvert' : '')); infoLieu.setAttribute('aria-expanded', X.aideLieu ? 'true' : 'false'); } }, el('span', {}, 'i'));
  const titreCarte = (sorte, libelle) => el('h2', { class: 'titre-icone ic-' + sorte }, libelle);

  return el('div', { class: 'form-evt' }, el('h1', {}, creation ? (X.depuis ? 'Nouvel événement d\'après « ' + X.depuisNom + ' »' : 'Nouvel événement') : 'Modifier l\'événement'),
    X.depuis ? el('p', { class: 'note', 'data-id': 'note-depuis' }, 'La check-list d\'origine sera recopiée quand tu valides, rangement dans les contenants compris. Les coches et le chargement repartent à zéro. Indique les dates.') : null,
    el('section', { class: 'carte' }, titreCarte('evenement', 'Événement'), texte('nom', 'Nom de l\'événement', 'evt-nom', 200),
      dateOuHeure('date_debut', 'Date de début', 'evt-date-debut', 'date'), heureEnListes('heure_debut', 'Heure de début (facultative)', 'evt-heure-debut'),
      dateOuHeure('date_fin', 'Date de fin (facultative, vide = même jour)', 'evt-date-fin', 'date'), heureEnListes('heure_fin', 'Heure de fin (facultative)', 'evt-heure-fin')),
    el('section', { class: 'carte' }, titreCarte('sports', 'Sports'),
      el('div', { class: 'sports-grille' }, sports.map((s) => el('label', { class: 'case-sport' },
        el('input', { type: 'checkbox', checked: b.sport_ids.includes(s.id), 'data-id': 'evt-sport-' + s.id, onchange: (ev) => basculerSport(s.id, ev.target.checked) }),
        el('img', { src: imageSport(s.id), alt: '' }), el('span', {}, s.nom))))),
    photo.carte(),
    el('section', { class: 'carte' }, el('div', { class: 'titre-aide' }, titreCarte('lieu', 'Lieu'), infoLieu), aideLieu,
      texte('lieu', 'Lieu (facultatif)', 'evt-lieu', 200), texte('adresse', 'Adresse (facultative)', 'evt-adresse', 300),
      el('button', { class: 'sec', 'data-id': 'chercher-adresse', onclick: chercher }, 'Localiser'),
      el('p', { class: 'note' }, 'Ce texte est envoyé au service de recherche.'),
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Ou point GPS (facultatif, degrés décimaux)'), champGps),
      zoneLocalisation),
    el('section', { class: 'carte' }, titreCarte('participants', 'Participants'), zoneParticipants, champParticipant,
      el('button', { class: 'sec', 'data-id': 'ajouter-participant', onclick: ajouterParticipant }, 'Ajouter')),
    el('div', { class: 'espace-barre', 'aria-hidden': 'true' }),
    bandeau);
}

// ---------- Accueil (4g-0.70, planche 1) ----------
// « Dim. 14 févr. · 8 h 30 » ; l'année seulement si ce n'est pas l'année en cours ; plusieurs jours : « → 16 févr. ».
export function texteDateAccueil(e, aujourdhui) {
  const court = (iso) => { const x = jour(iso); return x.getUTCDate() + ' ' + MOIS[x.getUTCMonth()] + (iso.slice(0, 4) !== aujourdhui.slice(0, 4) ? ' ' + iso.slice(0, 4) : ''); };
  let t = JOURS[jour(e.date_debut).getUTCDay()] + ' ' + court(e.date_debut);
  if (e.date_fin && e.date_fin !== e.date_debut) return t + ' → ' + court(e.date_fin);
  return e.heure_debut ? t + ' ·\u00a0' + heureCourte(e.heure_debut).replace(/ /g, '\u00a0') : t;
}
// « Premiers pas » (4g-0.73) : quatre étapes touchables, tant qu'aucun événement n'existe (archives comprises).
const PREMIERS_PAS = [
  ['Ajoute ton matériel', 'Inventaire : tes articles et tes sacs', 'inventaire'],
  ['Crée un événement', 'Un nom, une date, un sport', 'evenements'],
  ['Compose la check-list', 'À partir d\'un modèle ou à la main', 'evenements'],
  ['Prépare et charge', 'Coche en rangeant, puis en chargeant', 'evenements']];
const cartePremiersPas = (ctx) => {
  const { el } = ctx;
  return el('section', { class: 'carte premiers-pas', 'data-id': 'premiers-pas' }, el('h2', {}, 'Premiers pas'),
    PREMIERS_PAS.map(([titre, detail, route], i) => el('button', { class: 'ligne pas', 'data-id': 'pas-' + (i + 1), onclick: () => ctx.aller(route) },
      el('span', { class: 'pas-num', 'aria-hidden': 'true' }, String(i + 1)),
      el('span', { class: 'evt-texte' }, el('span', { class: 'article-nom' }, titre), el('span', { class: 'note' }, detail)),
      el('span', { class: 'acc-chevron', 'aria-hidden': 'true' }, '›'))));
};

export function blocAccueilEvenements(ctx, rappel = null) {
  const { el, S } = ctx; const sports = ctx.donnees.sports || [];
  const aujourdhui = ctx.outils.aujourdhui();
  const a = V.accueilEvenements(S.etat, aujourdhui);
  // Photo avec la pastille du sport ; sans photo, la silhouette du sport dans le cadre (planche 18).
  const image = (e, dataId) => {
    const premier = e.sport_ids[0];
    return el('span', { class: 'acc-image' },
      aUnePhoto(e) ? vignetteEvenement(ctx, e, dataId, 'vignette evt acc') : el('span', { class: 'sans-photo' }, premier ? el('img', { src: silhouetteSport(premier), alt: nomsSports(e, sports).join(', ') }) : null),
      aUnePhoto(e) && premier ? el('img', { class: 'acc-sport', src: imageSport(premier), alt: nomsSports(e, sports).join(', ') }) : null);
  };
  const ligne = (e, id, statut) => el('button', { class: 'ligne acc-ligne', 'data-id': id, onclick: () => ctx.versEvenement(e.id) },
    image(e, id + '-photo'),
    el('span', { class: 'evt-texte' }, el('span', { class: 'article-nom' }, e.nom), el('span', { class: 'note' }, texteDateAccueil(e, aujourdhui))),
    statut, el('span', { class: 'acc-chevron', 'aria-hidden': 'true' }, '›'));
  const creer = el('button', { class: 'creer-evt', 'data-id': 'creer-evenement', onclick: () => ctx.versNouvelEvenement() }, el('span', { class: 'plus', 'aria-hidden': 'true' }, '+ '), 'Créer un événement');
  const principal = () => {
    const e = a.principal;
    const p = V.progressionEvenement(S.etat, e.id); const st = statutEvenement(S.etat, e.id);
    const charge = texteChargementStatut(st);
    return el('section', { class: 'carte acc-principal', 'data-id': 'accueil-evenement' }, el('h2', { class: 'pour-lecteur' }, a.enCours ? 'Événement en cours' : 'Prochain événement'),
      el('button', { class: 'ligne acc-tete', 'data-id': 'accueil-principal', onclick: () => ctx.versEvenement(e.id) },
        image(e, 'accueil-photo'),
        el('span', { class: 'evt-texte' },
          badgeStatut(el, st.statut, 'accueil-statut'),
          el('span', { class: 'article-nom' }, e.nom),
          el('span', { class: 'note' }, texteDateAccueil(e, aujourdhui)),
          e.lieu ? el('span', { class: 'note' }, e.lieu) : null,
          charge ? el('span', { class: 'note', 'data-id': 'accueil-chargement' }, charge) : null,
          el('span', { class: p.requis ? 'pour-lecteur' : 'note', 'data-id': 'accueil-progression' }, texteProgression(p))),
        p.requis ? el('span', { class: 'acc-anneau' + (st.statut === 'pret' ? ' plein' : ''), 'aria-hidden': 'true', style: '--pct:' + p.pourcentage },
          el('span', {}, p.pourcentage + ' %', el('small', {}, p.coche + ' / ' + p.requis))) : null),
      el('button', { class: 'acc-preparer', 'data-id': 'accueil-preparation', onclick: () => ctx.versEvenement(e.id, 'checklists') }, 'Ouvrir la préparation ›'));
  };
  // Le rappel de sauvegarde suit les lignes, avant le lien : il doit rester visible sans défiler (planche 1).
  return [
    a.principal ? principal()
      : el('section', { class: 'carte', 'data-id': 'accueil-aucun' }, el('h2', {}, 'Aucun événement programmé'),
        el('p', { class: 'note' }, 'Crée ton premier événement pour préparer ton matériel.'), creer),
    S.etat.stores.evenements.size === 0 ? cartePremiersPas(ctx) : null,
    a.suivants.length ? el('section', { class: 'acc-liste', 'data-id': 'accueil-suivants' }, el('h2', { class: 'titre-icone ic-suivants' }, 'Événements suivants'),
      a.suivants.slice(0, 3).map((e) => ligne(e, 'accueil-suivant-' + e.id, badgeStatut(el, statutEvenement(S.etat, e.id).statut, 'accueil-statut-' + e.id))),
      rappel,
      a.suivants.length > 3 ? el('button', { class: 'lien', 'data-id': 'accueil-tous-evenements', onclick: () => ctx.aller('evenements') }, 'Tous les événements (' + a.suivants.length + ' à venir)') : null) : null,
    a.suivants.length ? null : rappel,
    a.aCloturer.length ? el('section', { class: 'acc-liste', 'data-id': 'accueil-a-cloturer' }, el('h2', {}, 'À clôturer'),
      el('p', { class: 'note' }, 'Ces événements sont passés mais pas encore clôturés : leur matériel reste réservé.'),
      a.aCloturer.map((e) => ligne(e, 'accueil-a-cloturer-' + e.id, el('span', { class: 'badge a-cloturer' }, 'À clôturer')))) : null,
    a.principal ? el('div', { class: 'acc-creer' }, creer) : null];
}
