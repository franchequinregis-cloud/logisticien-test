// Carte « Météo » de la fiche d'un événement (4g-3). Rien pour un événement passé, terminé ou annulé (validé le 23/12) ; rien sur la feuille imprimée.
import * as Ops from '../src/operations.js';
import * as V from '../src/evenements.js';
import * as M from '../src/meteo.js';
import { localisationEffective, texteReference } from '../src/localisation.js';

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const p2 = (n) => String(n).padStart(2, '0');
const dateCourte = (iso) => { const [a, m, j] = iso.split('-').map(Number); return JOURS[new Date(Date.UTC(a, m - 1, j)).getUTCDay()] + ' ' + p2(j) + '/' + p2(m); };
const dateLongue = (iso) => { const [a, m, j] = iso.split('-'); return `${j}/${m}/${a}`; };
const texteLecture = (instant) => { const d = new Date(instant); return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} à ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const entier = (v) => (v === null ? '?' : String(Math.round(v) || 0));
export function texteJour(j) {
  const t = [entier(j.tmin) + ' / ' + entier(j.tmax) + '\u00a0°C'];
  if (j.pluie !== null || j.proba !== null) t.push('précipitations ' + (j.pluie === null ? '?' : String(Math.round(j.pluie * 10) / 10).replace('.', ',')) + '\u00a0mm' + (j.proba === null ? '' : ' (' + entier(j.proba) + '\u00a0%)'));
  if (j.vent !== null) t.push('vent ' + entier(j.vent) + '\u00a0km/h');
  return t.join(' · ');
}

async function actualiser(ctx, id, point) {
  const E = ctx.S.evt;
  if (E.meteo && E.meteo.id === id && E.meteo.enCours) return; // un seul appel à la fois
  const suivi = { id, enCours: true, message: null };
  E.meteo = suivi; ctx.rendre();
  const r = await ctx.outils.chercherMeteo(point);
  if (ctx.S.evt !== E) return; // profil changé entre-temps
  suivi.enCours = false;
  const brut = ctx.S.etat.lire('evenements', id);
  if (brut && brut.statut === 'actif') {
    if (!r.ok) suivi.message = r.message;
    else {
      const e = V.lireEvenement(brut);
      const p = M.periodeMeteo(e.date_debut, V.jourFin(e), ctx.outils.aujourdhui());
      const jours = p.etat === 'ouverte' ? r.jours.filter((j) => j.date >= p.du && j.date <= p.au) : [];
      if (!jours.length) suivi.message = 'Pas encore de prévision pour les jours de cet événement.';
      else {
        const w = await ctx.ecrire((etat) => Ops.enregistrerMeteo(etat, { evenement_id: id, meteo: { lu_le: ctx.outils.maintenant(), lat: point.lat, lon: point.lon, jours } }));
        if (!w.ok) suivi.message = w.message;
      }
    }
  }
  // On ne redessine que si la fiche est encore à l'écran : redessiner un formulaire ferait perdre la saisie en cours.
  if (ctx.S.evt === E && ctx.S.route === 'evenements' && E.detail === id && !E.edition && E.onglet === 'infos') ctx.rendre();
}

export function carteMeteo(ctx, e) {
  const { el, S } = ctx;
  if (e.statut !== 'actif') return null;
  const aujourdhui = ctx.outils.aujourdhui();
  const p = M.periodeMeteo(e.date_debut, V.jourFin(e), aujourdhui);
  if (p.etat === 'passe') return null;
  const carte = (...contenu) => el('section', { class: 'carte bloc', 'data-id': 'meteo' }, el('h2', { class: 'bloc-titre ic-meteo' }, 'Météo'), contenu);
  const note = (id, texte) => el('p', { class: 'note', 'data-id': id }, texte);

  const loc = localisationEffective(e.localisation, e.adresse, e.lieu);
  if (!loc) return carte(note('meteo-sans-lieu', texteReference(e.adresse, e.lieu)
    ? 'Localise l\'événement (« Localiser » ci-dessus) pour avoir la météo.'
    : 'Ajoute un lieu, une adresse ou un point GPS (« Modifier ») puis localise-le pour avoir la météo.'));
  if (p.etat === 'trop_tot') return carte(note('meteo-trop-tot', 'Prévisions disponibles à partir du ' + dateLongue(p.des) + ' (' + M.NB_JOURS + ' jours au plus).'));

  const lecture = e.meteo && Array.isArray(e.meteo.jours) ? e.meteo : null;
  const bonEndroit = M.memeEndroit(lecture, loc);
  const jours = bonEndroit ? lecture.jours.filter((j) => j.date >= p.du && j.date <= V.jourFin(e)) : [];
  let manque = false; // un jour prévisible absent de la lecture (dates modifiées, ou horizon qui a avancé)
  if (jours.length) for (let d = p.du; d <= p.au; d = M.ajouterJours(d, 1)) if (!jours.some((j) => j.date === d)) manque = true;
  const suivi = S.evt.meteo && S.evt.meteo.id === e.id ? S.evt.meteo : null;
  return carte(
    lecture && !bonEndroit ? el('p', { class: 'alerte', 'data-id': 'meteo-endroit-change' }, 'Le lieu a changé : actualise la météo.') : null,
    jours.length ? el('div', { 'data-id': 'meteo-jours' }, jours.map((j) => { const c = M.ciel(j.code);
      return el('div', { class: 'info-ligne meteo-jour', 'data-id': 'meteo-' + j.date },
        el('div', { class: 'article-nom' }, dateCourte(j.date) + ' : ' + (c.icone ? c.icone + ' ' : '') + c.texte), el('div', {}, texteJour(j))); })) : null,
    jours.length ? el('p', { class: 'note', 'data-id': 'meteo-lue' }, 'Lue le ' + texteLecture(lecture.lu_le) + '.') : null,
    manque ? el('p', { class: 'alerte', 'data-id': 'meteo-incomplete' }, 'Il manque des jours : actualise la météo.') : null,
    !jours.length && bonEndroit ? note('meteo-perimee', 'La dernière lecture ne couvre pas ces dates.') : null,
    p.suite ? note('meteo-suite', 'Jours après le ' + dateLongue(p.au) + ' : pas encore prévisibles.') : null,
    suivi && suivi.message ? el('div', { class: 'alerte', role: 'status', 'data-id': 'meteo-message' }, suivi.message) : null,
    el('button', { class: 'sec', 'data-id': 'meteo-actualiser', disabled: !!(suivi && suivi.enCours), onclick: () => actualiser(ctx, e.id, { lat: loc.lat, lon: loc.lon }) },
      suivi && suivi.enCours ? 'Lecture…' : 'Actualiser'),
    jours.length ? el('p', { class: 'note', 'data-id': 'meteo-credit' },
      el('a', { class: 'lien', href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener' }, 'Données météo : Open-Meteo.com'),
      el('a', { class: 'lien', href: 'https://creativecommons.org/licenses/by/4.0/deed.fr', target: '_blank', rel: 'noopener' }, 'Licence CC BY 4.0'), ' (valeurs arrondies)')
      : note('meteo-envoi', 'Il faut une connexion ; seules les coordonnées de l\'événement sont envoyées au service météo.'));
}
