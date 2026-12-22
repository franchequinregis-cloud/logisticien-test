// Vues de lecture sur les événements (étape 4a) : listes, accueil, « à clôturer ». Rien n'est stocké ni modifié.
import * as C from './calculs.js';
import { validerLocalisation } from './localisation.js';

const SPORT_PAR_DEFAUT = 'multisports';

// Date du jour dans le fuseau de l'appareil (AAAA-MM-JJ), jamais en UTC : un événement de ce soir reste « aujourd'hui ».
export function aujourdhuiLocal(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
// Dernier jour de l'événement : la date de fin si elle existe, sinon le jour de début.
export function jourFin(e) { return e.date_fin || e.date_debut; }

// Les champs ajoutés en 4a peuvent manquer sur un ancien enregistrement : valeurs par défaut sans rien écrire.
export function lireEvenement(e) {
  return {
    ...e,
    heure_debut: e.heure_debut ?? null, date_fin: e.date_fin ?? null, heure_fin: e.heure_fin ?? null,
    sport_ids: e.sport_ids ?? [SPORT_PAR_DEFAUT], lieu: e.lieu ?? null, adresse: e.adresse ?? null, participants: e.participants ?? [], localisation: validerLocalisation(e.localisation).valeur ?? null,
  };
}

// Ordre : date de début, heure (vide = 00:00), priorité choisie (vide = après), puis nom et identifiant pour un ordre stable.
function comparer(a, b) {
  const pa = a.priorite === null || a.priorite === undefined ? Infinity : a.priorite;
  const pb = b.priorite === null || b.priorite === undefined ? Infinity : b.priorite;
  return a.date_debut.localeCompare(b.date_debut)
    || (a.heure_debut || '00:00').localeCompare(b.heure_debut || '00:00')
    || (pa === pb ? 0 : (pa < pb ? -1 : 1))
    || a.nom.localeCompare(b.nom, 'fr')
    || a.id.localeCompare(b.id);
}

export function evenementsActifs(vue) {
  return vue.lister('evenements', (e) => e.statut === 'actif').map(lireEvenement).sort(comparer);
}
// Terminés et annulés, du plus récent au plus ancien (section repliée « Archives »).
export function archives(vue) {
  return vue.lister('evenements', (e) => e.statut !== 'actif').map(lireEvenement).sort((a, b) => comparer(b, a));
}
// Actifs dont le dernier jour est passé : à clôturer (la clôture est manuelle). Un événement qui finit aujourd'hui est encore en cours.
export function aCloturer(vue, aujourdhui) {
  return evenementsActifs(vue).filter((e) => jourFin(e) < aujourdhui);
}

// Accueil : l'événement en cours (sinon le plus proche à venir), puis les suivants ; les événements à clôturer à part.
export function accueilEvenements(vue, aujourdhui) {
  const actifs = evenementsActifs(vue);
  const aClore = actifs.filter((e) => jourFin(e) < aujourdhui);
  const restants = actifs.filter((e) => jourFin(e) >= aujourdhui);
  const principal = restants[0] || null;
  return {
    principal,
    enCours: !!principal && principal.date_debut <= aujourdhui,
    suivants: restants.slice(1),
    aCloturer: aClore,
  };
}

export function checklistDeEvenement(vue, evenementId) {
  return vue.lister('checklists', (c) => c.evenement_id === evenementId)[0] || null;
}
// Progression chiffrée de la check-list d'un événement (les libellés de statut arrivent en 4d).
export function progressionEvenement(vue, evenementId) {
  const cl = checklistDeEvenement(vue, evenementId);
  if (!cl) return { requis: 0, coche: 0, pourcentage: 0 };
  const { requis, coche, pourcentage } = C.progression(vue, cl.id);
  return { requis, coche, pourcentage };
}
