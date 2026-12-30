// Photo facultative d'un formulaire sur brouillon : événements (4g-0.22, 0.23) et modèles personnels (4g-0.24).
// La photo reste dans le formulaire (X.octets) et n'est écrite que par son « Valider ». X.octets : undefined = inchangée, null = retirée.
// X.actuelle : identifiant de la photo déjà enregistrée. X.cadrage : image en attente sur l'écran « Cadrer la photo ».
import { vignettePhoto, panneauPhoto } from './photos-ui.js';
import { cadrageInitial, estAuFormat, zoomerEvt, deplacerEvt, rectangle, sortieEvt, ZOOM_MAX } from '../src/cadrage.js';
import { planifierRepere } from './repere.js';

export function fermerCadrage(X) { if (X && X.cadrage) { X.cadrage.image.fermer(); X.cadrage = null; } }

// o : suffixe (repères des boutons), rapport, note, alt, question, ouvert() = le formulaire est toujours là, surChange(marque).
// o.sansPhoto() (facultatif) : ce qui est montré au-dessus du bouton tant qu'il n'y a pas de photo personnelle (4g-0.37).
export function champPhoto(ctx, X, o) {
  const { el } = ctx;
  const P = X.photo || (X.photo = { ouvert: false, retirer: false, enCours: false, erreur: null, url: null, n: 0, reperer: false });
  const classe = 'vignette ' + o.suffixe + ' grand';
  const liberer = () => { if (P.url) { ctx.outils.libererUrl(P.url); P.url = null; } };
  function garder(octets) { liberer(); X.octets = octets; P.ouvert = false; o.surChange('nouvelle-' + (++P.n)); }

  // « Valider » le cadrage revient au formulaire : rien n'est encore enregistré.
  function retourFormulaire() { fermerCadrage(X); P.reperer = true; ctx.rendre(); }
  function pageCadrage() {
    const C = X.cadrage;
    const toile = el('canvas', { class: 'cadre-photo ' + o.suffixe, width: 640, height: Math.round(640 / o.rapport), 'data-id': 'cadrage-cadre', role: 'img', 'aria-label': 'Partie de la photo qui sera gardée' });
    const peindre = () => C.image.dessiner(toile, rectangle(C.c));
    let doigt = null;
    toile.addEventListener('pointerdown', (ev) => { doigt = { x: ev.clientX, y: ev.clientY }; if (toile.setPointerCapture) toile.setPointerCapture(ev.pointerId); });
    toile.addEventListener('pointermove', (ev) => {
      if (!doigt) return;
      C.c = deplacerEvt(C.c, ev.clientX - doigt.x, ev.clientY - doigt.y, toile.clientWidth || 320);
      doigt = { x: ev.clientX, y: ev.clientY }; peindre();
    });
    for (const t of ['pointerup', 'pointercancel']) toile.addEventListener(t, () => { doigt = null; });
    const zoom = el('input', { type: 'range', min: 1, max: ZOOM_MAX, step: 0.05, value: String(C.c.zoom), 'aria-label': 'Zoom', 'data-id': 'cadrage-zoom' });
    zoom.addEventListener('input', (ev) => { C.c = zoomerEvt(C.c, Number(ev.target.value)); peindre(); });
    const valider = async () => {
      if (C.enCours) return;
      C.enCours = true; C.erreur = null; ctx.rendre();
      try {
        const r = rectangle(C.c);
        const octets = await C.image.exporter(r, sortieEvt(r, o.rapport));
        if (!o.ouvert() || X.cadrage !== C) return;
        garder(octets); return retourFormulaire();
      } catch (e) { if (!o.ouvert() || X.cadrage !== C) return; C.erreur = (e && e.message) || String(e); }
      C.enCours = false; ctx.rendre();
    };
    peindre();
    return el('section', { class: 'carte', 'data-id': 'page-cadrage' }, el('h2', {}, 'Cadrer la photo'),
      el('p', { class: 'note' }, 'Fais glisser la photo et règle le zoom. Seul le cadre est gardé.'),
      toile,
      el('div', { class: 'champ' }, el('label', { class: 'champ-lib' }, 'Zoom'), zoom),
      el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'cadrage-erreur' }, C.erreur || ''),
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'cadrage-valider', disabled: C.enCours ? true : null, onclick: valider }, C.enCours ? 'Préparation…' : 'Valider'),
        el('button', { class: 'sec', 'data-id': 'cadrage-annuler', onclick: retourFormulaire }, 'Annuler')));
  }

  const zone = el('div', { 'data-id': 'zone-photo-' + o.suffixe });
  function maj() {
    const aPhoto = X.octets ? true : (X.octets === null ? false : !!X.actuelle);
    const dataId = 'apercu-photo-' + o.suffixe;
    let apercu = null;
    if (X.octets) {
      if (!P.url) P.url = ctx.outils.urlFichier(X.octets, 'image/jpeg');
      apercu = el('img', { class: classe, alt: 'Aperçu de la photo', src: P.url, 'data-id': dataId });
    } else if (aPhoto) apercu = vignettePhoto(ctx, X.actuelle, o.alt, dataId, classe);
    zone.replaceChildren(...[apercu, !aPhoto && o.sansPhoto ? o.sansPhoto() : null,
      P.erreur ? el('div', { class: 'erreur-champ bloc-erreur', role: 'alert', 'data-id': 'erreur-photo-' + o.suffixe }, P.erreur) : null,
      P.ouvert ? panneauPhoto(ctx, { cle: o.suffixe, aPhoto, enCours: P.enCours, retirer: P.retirer, question: o.question, surFichier: choisir,
        demanderRetrait: () => { P.retirer = true; maj(); }, garder: () => { P.retirer = false; maj(); },
        confirmer: () => { liberer(); X.octets = X.actuelle ? null : undefined; P.ouvert = false; P.retirer = false; P.erreur = null; o.surChange(X.actuelle ? 'retiree' : ''); maj(); },
        fermer: () => { P.ouvert = false; P.retirer = false; P.erreur = null; maj(); } })
        : el('button', { class: 'sec', 'data-id': o.bouton, onclick: () => { P.ouvert = true; maj(); } }, aPhoto ? 'Gérer la photo' : 'Ajouter une photo')].filter(Boolean));
  }
  // Photo déjà au format : gardée telle quelle. Sinon, écran « Cadrer la photo ».
  async function choisir(fichier) {
    if (!fichier || P.enCours) return;
    P.enCours = true; P.erreur = null; maj();
    let image = null;
    try {
      image = await ctx.outils.ouvrirCadrageEvenement(fichier);
      if (!o.ouvert()) { image.fermer(); return; } // formulaire fermé entre-temps
      const c = { ...cadrageInitial(image.largeur, image.hauteur), rapport: o.rapport };
      if (!estAuFormat(image.largeur, image.hauteur, o.rapport)) {
        X.cadrage = { image, c, erreur: null, enCours: false }; P.enCours = false; P.ouvert = false;
        return ctx.rendre();
      }
      const r = rectangle(c);
      const octets = await image.exporter(r, sortieEvt(r, o.rapport));
      image.fermer();
      if (!o.ouvert()) return;
      garder(octets);
    } catch (e) { if (image) image.fermer(); P.erreur = (e && e.message) || String(e); }
    P.enCours = false; X.majPhoto(); // le formulaire a pu être redessiné pendant l'attente
  }
  X.majPhoto = maj;
  maj();
  const carte = () => {
    // aideRepliee (4g-0.65, éditeur de modèle) : la note est derrière un ⓘ.
    const note = el('p', { class: 'note', 'data-id': 'aide-photo-' + o.suffixe, hidden: o.aideRepliee && !X.aidePhoto ? 'hidden' : null }, o.note);
    const bouton = o.aideRepliee ? el('button', { class: 'charg-info' + (X.aidePhoto ? ' ouvert' : ''), type: 'button', 'data-id': 'info-photo-' + o.suffixe, 'aria-label': 'Aide de la photo', 'aria-expanded': X.aidePhoto ? 'true' : 'false',
      onclick: () => { X.aidePhoto = !X.aidePhoto; if (X.aidePhoto) note.removeAttribute('hidden'); else note.setAttribute('hidden', 'hidden');
        bouton.setAttribute('class', 'charg-info' + (X.aidePhoto ? ' ouvert' : '')); bouton.setAttribute('aria-expanded', X.aidePhoto ? 'true' : 'false'); } }, el('span', {}, 'i')) : null;
    const titre = el('h2', { class: o.classeTitre || null }, 'Photo (facultative)');
    const n = el('section', { class: 'carte', 'data-id': 'photo-' + o.suffixe }, bouton ? el('div', { class: 'titre-aide' }, titre, bouton) : titre, note, zone);
    if (P.reperer) { P.reperer = false; planifierRepere(n, ctx.outils); }
    return n;
  };
  return { P, liberer, pageCadrage, carte };
}
