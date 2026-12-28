// Vue « Chargement » d'un événement (étape 4d-2) : une case « chargé » par contenant du premier niveau et par exemplaire d'article « Hors contenant ».
// Un contenant se charge d'un appui (même incomplet : avertissement non bloquant). Un article hors contenant se charge exemplaire par exemplaire
// (appui court : un de plus, appui long : un de moins) ; le charger le coche aussi dans la préparation. Décharger ne décoche rien.
import * as G from '../src/chargement.js';
import { formaterQuantite } from '../src/inventaire-vue.js';
import { texteArticlesCoches, texteExemplaires, texteElementsCharges, accordCoche } from './accords.js';
import { badgeStatut, texteChargementStatut } from './statut-ui.js';
import { vignettePhoto, vignetteContenant, dessinsParContenant, photosParContenant, photosParVariante } from './photos-ui.js';
import { cleRef } from '../src/ids.js';
import { picto } from './pictos.js';

const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');

export function vueChargement(h) {
  const { ctx, e, CL, actif, dessiner, idChecklist, messages } = h;
  const { el, S } = ctx; const CH = CL.charg;
  const data = G.chargementDeChecklist(S.etat, idChecklist());
  const st = G.statutEvenement(S.etat, e.id);
  const delaiLong = (ctx.outils && ctx.outils.dureeAppuiLong) || 500;
  const dureeSignal = (ctx.outils && ctx.outils.dureeSignal) || 300;
  const vibrer = (ctx.outils && ctx.outils.vibrer) || (() => { try { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(30); } catch (_) { /* vibration indisponible ou désactivée */ } });
  const photos = photosParContenant(S.etat);
  const dessins = dessinsParContenant(S.etat);
  const photosArticles = photosParVariante(S.etat);
  const horsLignes = data.hors.flatMap((g) => g.lignes);
  const texteLigne = (l) => formaterQuantite(l.quantite, l.unite || 'unité') + (l.est_variante ? ' · variante de ' + l.generique_nom : '') + (l.note ? ' · ' + l.note : '');

  // ---------- Contenant ----------
  async function basculerContenant(n) {
    const veut = !n.charge;
    CH.erreur = null;
    const r = await ctx.ecrire((etat) => G.marquerContenantCharge(etat, { checklist_contenant_id: n.id, charge: veut }));
    if (!r.ok) { CL.erreur = r.message; CL.message = null; dessiner(); return; }
    CL.erreur = null;
    if (veut) { // chargement permis même incomplet : simple avertissement
      const reste = [];
      if (n.requis > n.cochees) reste.push(texteArticlesCoches(n.cochees, n.requis));
      if (n.presences_manquantes > 0) reste.push(pluriel(n.presences_manquantes, 'sous-contenant') + ' à cocher');
      CL.message = reste.length ? '« ' + n.nom + ' » est chargé, mais incomplet : ' + reste.join(' ; ') + '.' : null;
    } else CL.message = null;
    dessiner();
  }
  function ligneContenant(n) {
    const b = el('button', { class: 'case-coche' + (n.charge ? ' chargee' : ''), 'data-id': 'charge-contenant-' + n.id, 'aria-label': (n.charge ? 'Décharger ' : 'Charger ') + n.nom,
      'aria-pressed': n.charge ? 'true' : 'false', disabled: actif ? null : true, onclick: () => basculerContenant(n) }, n.charge ? '✓' : '');
    // Point 26 : fond de ligne une fois chargé. Un contenant sans article prévu est complet (décision du 28/12).
    const fond = !n.charge ? '' : (n.pret || n.vide ? ' charg-complet' : ' charg-incomplet');
    return el('div', { class: 'prep-ligne' + fond, 'data-id': 'chargligne-' + n.id }, b,
      vignetteContenant(ctx, photos[n.contenant_id], dessins[n.contenant_id], 'Photo de ' + n.nom, 'charg-photo-' + n.id, 'charg-dessin-' + n.id),
      el('div', { class: 'prep-texte' }, el('span', { class: 'article-nom' }, n.nom),
        n.pret ? el('span', { class: 'badge ok', 'data-id': 'charg-pret-' + n.id }, 'Prêt à être chargé') : null, el('br'),
        el('span', { class: 'note' + (n.charge && n.cochees < n.requis ? ' compte-incomplet' : ''), 'data-id': 'charg-compteur-' + n.id }, n.vide ? 'Vide' : (n.requis ? texteArticlesCoches(n.cochees, n.requis) : 'Aucun article') + (n.sous_contenants ? ' · avec ' + pluriel(n.sous_contenants, 'sous-contenant') : '')),
        n.presences_manquantes > 0 ? el('div', { class: 'charg-a-cocher', 'data-id': 'charg-presences-' + n.id }, pluriel(n.presences_manquantes, 'sous-contenant') + ' à cocher') : null));
  }

  // ---------- Article hors contenant ----------
  async function appui(l) {
    CH.erreur = null;
    const r = await ctx.ecrire((etat) => G.chargerSuivant(etat, { placement_id: l.placement_id }));
    if (!r.ok) { CH.erreur = { id: l.placement_id, message: r.message }; CL.message = null; dessiner(); return; }
    CL.erreur = null;
    // Charger coche aussi : on le dit (rien n'est caché), et on rappelle l'inventaire si l'article vient d'y entrer.
    const dits = [];
    if (r.inventaire_ajoute) dits.push('« ' + l.nom + ' » a été ajouté à ton inventaire (stock non renseigné) : renseigne son stock pour activer le contrôle de réservation.');
    else if (r.coche_ajoutee > 0) dits.push('« ' + l.nom + ' » : ' + r.coche_ajoutee + ' exemplaire' + (r.coche_ajoutee > 1 ? 's' : '') + ' ' + accordCoche(r.coche_ajoutee) + ' en même temps (il est dans le véhicule).');
    CL.message = dits.length ? dits.join(' ') : null;
    dessiner();
  }
  function signalerAppuiLong(l) {
    CH.signal = l.placement_id; vibrer();
    setTimeout(() => { CH.signal = null; if (CH.signalEl) { CH.signalEl.classList.remove('appui-long'); CH.signalEl = null; } }, dureeSignal);
  }
  async function retirerUn(l) {
    if (l.chargees <= 0) return;
    signalerAppuiLong(l); CH.erreur = null; CL.message = null;
    const r = await ctx.ecrire((etat) => G.definirChargement(etat, { placement_id: l.placement_id, quantite_chargee: l.chargees - 1 }));
    if (!r.ok) CH.erreur = { id: l.placement_id, message: r.message };
    dessiner();
  }
  function caseCharge(l) {
    const complet = l.chargees >= l.quantite;
    // Grosse quantité (case unique) : tout chargé ou rien, comptée pour 1 élément ; pas de compteur « x/y » ni d'appui long.
    const b = el('button', { class: 'case-coche' + (complet ? ' chargee' : (!l.case_unique && l.chargees > 0 ? ' charge-partielle' : '')), 'data-id': 'charge-' + l.placement_id,
      'aria-label': (complet ? 'Décharger ' : 'Charger ') + l.nom + (l.case_unique ? ' (' + formaterQuantite(l.quantite, l.unite || 'unité') + ')' : ' (' + l.chargees + ' sur ' + l.quantite + ')'), 'aria-pressed': complet ? 'true' : 'false', disabled: actif ? null : true },
      complet ? '✓' : (!l.case_unique && l.quantite > 1 ? l.chargees + '/' + l.quantite : ''));
    if (CH.signal === l.placement_id) { b.classList.add('appui-long'); CH.signalEl = b; }
    let minuteur = null; let long = false;
    const annuler = () => { if (minuteur) { clearTimeout(minuteur); minuteur = null; } };
    if (!l.case_unique) b.addEventListener('pointerdown', () => { long = false; annuler(); minuteur = setTimeout(() => { minuteur = null; long = true; retirerUn(l); }, delaiLong); });
    for (const t of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(t, annuler);
    b.addEventListener('contextmenu', (ev) => { if (ev.preventDefault) ev.preventDefault(); });
    b.addEventListener('click', () => { if (long) { long = false; return; } appui(l); });
    return b;
  }
  function ligneHors(l) {
    const erreur = CH.erreur && CH.erreur.id === l.placement_id ? CH.erreur.message : null;
    return el('div', { class: 'prep-ligne' + (l.chargees >= l.quantite ? ' charg-complet' : ''), 'data-id': 'chargligne-' + l.placement_id }, caseCharge(l),
      photosArticles[cleRef(l.ref)] ? vignettePhoto(ctx, photosArticles[cleRef(l.ref)], 'Photo de ' + l.nom, 'charg-vphoto-' + l.placement_id, 'vignette petite photo-article') : picto(el, S.etat, l.ref, 'charg-picto-' + l.placement_id, 'encadre'),
      el('div', { class: 'prep-texte' }, el('span', { class: 'article-nom' }, l.nom), el('br'), el('span', { class: 'note' }, texteLigne(l)),
        l.cochees < l.quantite ? el('div', { class: 'note', 'data-id': 'charg-coche-' + l.placement_id }, 'Préparation : ' + (l.case_unique ? 'pas encore coché' : texteExemplaires(l.cochees, l.quantite))) : null,
        erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-charge-' + l.placement_id }, erreur) : null));
  }

  // ---------- Disque de progression ----------
  // « 4/13 » au centre, toujours bleu : quand l'événement est « Prêt », le bandeau prend sa place.
  const disque = () => el('div', { class: 'anneau anneau-charg', style: '--p:' + data.pourcentage + '%', 'data-id': 'charg-progression',
    role: 'img', 'aria-label': texteElementsCharges(data.charges, data.total) }, el('span', {}, data.charges + '/' + data.total));

  // ---------- En-tête : bandeau « Prêt » (point 24) ou pastille, ⓘ et disque ----------
  const avecAide = actif && data.total > 0;
  const info = () => avecAide ? el('button', { class: 'charg-info' + (CH.aide ? ' ouvert' : ''), 'data-id': 'charg-info', 'aria-label': 'Aide du chargement',
    'aria-expanded': CH.aide ? 'true' : 'false', onclick: () => { CH.aide = !CH.aide; dessiner(); } }, el('span', {}, 'i')) : null;
  const entete = () => st.statut === 'PRET'
    ? el('div', { class: 'charg-pret', 'data-id': 'charg-bandeau' }, el('span', { class: 'charg-pret-coche', 'aria-hidden': 'true' }, '✓'),
      el('div', { class: 'charg-pret-texte' }, el('strong', { 'data-id': 'charg-statut' }, 'Prêt'), el('p', { 'data-id': 'charg-progression' }, texteChargementStatut(st))), info())
    : el('div', { class: 'charg-entete', 'data-id': 'charg-entete' },
      el('div', { class: 'charg-etat' }, badgeStatut(el, st.statut, 'charg-statut'), info()),
      data.total ? disque() : el('span', { class: 'note', 'data-id': 'charg-progression' }, 'Rien à charger pour l\'instant.'));

  // ---------- Assemblage ----------
  return [
    entete(),
    avecAide && CH.aide ? el('p', { class: 'note', 'data-id': 'indication-charge' }, 'Appui court : charger (un exemplaire de plus pour un article). Appui long : en décharger un. Un article chargé est aussi coché dans la préparation.' + (horsLignes.some((x) => x.case_unique) ? ' Les grosses quantités (g, ml, L, ou plus de 20 unités ou paires) se chargent d\'un seul appui.' : '')) : null,
    // Point 25 : l'encadré n'apparaît qu'une fois le disque plein.
    actif && data.tout_charge && data.manquants.length ? el('div', { class: 'alerte alerte-manque', role: 'alert', 'data-id': 'charg-manquants' },
      el('strong', {}, 'Pas encore « Prêt » : à cocher dans « Préparation par contenant »'),
      data.manquants.map((m) => el('div', { 'data-id': 'charg-manquant-' + m.id }, '« ' + m.nom + ' », à vérifier dans « ' + m.dans + ' »'))) : null,
    ...messages(),
    data.contenants.length ? el('section', { class: 'carte', 'data-id': 'charg-contenants' }, el('h2', {}, 'Contenants'), data.contenants.map(ligneContenant)) : null,
    horsLignes.length ? el('section', { class: 'carte', 'data-id': 'charg-hors' }, el('h2', {}, 'Hors contenant'), horsLignes.map(ligneHors)) : null,
    !data.total ? el('p', { class: 'note', 'data-id': 'charg-vide' }, 'Ajoute des articles ou des contenants dans la check-list : ils apparaîtront ici pour être chargés.') : null,
  ];
}
