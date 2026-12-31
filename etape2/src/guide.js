// Guide pas à pas (4g-0.78) : un appui à la fois, c'est l'utilisateur qui les fait tous.
// Logique pure : à partir des données, de la page affichée et des champs visibles, dit QUEL élément toucher maintenant.
// Rien ici n'écrit ni ne supprime de donnée. Parcours 1 : mon premier événement.
export const NB_GESTES = 17;
export const FIN_PARCOURS_1 = 'Bravo. Tu as composé cette liste à la main. Le parcours « modèle », qui t\'évitera de le refaire, arrive ensuite.';
const liste = (etat, table) => [...etat.stores[table].values()];

export const demarrerGuide = (etat) => ({ v: 2, actif: true, fini: false, depart: liste(etat, 'evenements').map((e) => e.id), ev: null });

// L'événement d'essai : le premier actif créé depuis le lancement.
export function evenementEssai(etat, g) {
  const sien = g.ev ? etat.lire('evenements', g.ev) : null;
  if (sien && sien.statut === 'actif') return sien;
  const avant = new Set(g.depart);
  return liste(etat, 'evenements').find((e) => !avant.has(e.id) && e.statut === 'actif') || null;
}

// vue : { route, detail, trouver(id), premier(prefixe), valeur(id), coche(prefixe), enSaisie(id), suggestion(nom) }.
// Renvoie { n, cible (data-id ou null), texte, fini }.
export function prochainGeste(etat, g, vue) {
  const a = (n, cible, texte) => ({ n, cible, texte, fini: false });
  const ev = evenementEssai(etat, g);
  if (!ev) return avantEvenement(vue, a);

  const cl = liste(etat, 'checklists').find((c) => c.evenement_id === ev.id);
  const lignes = cl ? liste(etat, 'checklist_besoins').filter((b) => b.checklist_id === cl.id) : [];
  // Un contenant ne se coche pas : il ne compte pas parmi les deux articles d'essai (4g-0.82).
  const besoins = lignes.filter((b) => !(etat.article(b.ref) || {}).peut_etre_contenant);
  const avis = lignes.length > besoins.length ? 'Un contenant ne se coche pas. ' : '';
  const ids = new Set(besoins.map((b) => b.id));
  const places = liste(etat, 'checklist_placements').filter((p) => ids.has(p.besoin_id));
  const coches = places.filter((p) => p.quantite_cochee >= p.quantite).length;
  if (besoins.length >= 2 && coches >= 2) return { n: NB_GESTES, cible: null, texte: FIN_PARCOURS_1, fini: true };

  const nAjout = [8, 11];
  const retour = (n) => {
    if (vue.route !== 'evenements') return a(n, 'nav-evenements', 'Reviens à ton événement : touche « Événements ».');
    if (vue.trouver('ouvrir-evenement-' + ev.id)) return a(n, 'ouvrir-evenement-' + ev.id, 'Ouvre « ' + ev.nom + ' ».');
    return a(n, vue.trouver('retour-evenements') ? 'retour-evenements' : 'nav-evenements', 'Reviens à la liste des événements.');
  };
  if (vue.route !== 'evenements' || vue.detail !== ev.id) return retour(7);
  if (vue.trouver('confirmation-abandon-evenement')) return a(7, 'confirmer-abandon-evenement', 'Tu n\'as rien à modifier ici : touche « Oui, abandonner ».');
  if (vue.trouver('evt-nom')) return a(7, 'annuler-formulaire-evenement', 'Rien à modifier ici : touche « Annuler ».');

  // Deux articles d'abord.
  if (vue.trouver('article-recherche')) {
    if (besoins.length >= 2) return a(13, 'article-termine', 'Deux articles, c\'est assez. Touche « Terminé ».');
    const nom = besoins.length ? 'bonnet' : 'gourde';
    const bouton = vue.suggestion(nom);
    const q = vue.valeur('article-recherche').trim();
    const dejaLa = bouton && lignes.some((b) => bouton.endsWith(':' + b.ref.id));
    if (q.length >= 3 && bouton && !dejaLa) return a(besoins.length ? 12 : 10, bouton, 'Touche « Ajouter ».');
    return a(besoins.length ? 11 : 9, 'article-recherche', avis + (lignes.length ? 'Efface, puis écris' : 'Écris') + ' « ' + nom + ' ».');
  }
  if (!vue.trouver('cl-vue-groupe')) {
    if (vue.trouver('modele-retour-liste')) return a(8, 'modele-retour-liste', 'Reviens à la check-list.');
    if (vue.trouver('onglet-evt-checklists')) return a(7, 'onglet-evt-checklists', 'Ta liste se prépare ici. Touche « Check-lists ».');
    return retour(7);
  }
  if (besoins.length < 2) {
    const n = nAjout[besoins.length];
    if (vue.trouver('cl-ajouter-article')) return a(n, 'cl-ajouter-article', avis + (besoins.length ? 'Ajoute un deuxième article : touche « Ajouter un article ».' : 'Touche « Ajouter un article ».'));
    if (vue.trouver('cl-deplacer') || vue.trouver('depl-annuler')) return a(n, 'cl-deplacer', 'Touche « Terminer le déplacement ».');
    return a(n, 'cl-vue-groupe', 'Touche « Par groupe ».');
  }
  // Puis on coche.
  if (!vue.trouver('prep-ajouter-contenant') && !vue.trouver('prep-deplacer') && !vue.trouver('hors-plier')) return a(14, 'cl-vue-preparation', 'C\'est ici qu\'on coche. Touche « Préparation par contenant ».');
  const aFaire = places.filter((p) => p.quantite_cochee < p.quantite);
  const visible = aFaire.find((p) => vue.trouver('coche-' + p.id));
  if (visible) return coches ? a(17, 'coche-' + visible.id, 'Coche le deuxième article.') : a(16, 'coche-' + visible.id, 'Le premier article est prêt ? Coche-le.');
  if (vue.trouver('sel-annuler')) return a(15, 'sel-annuler', 'Pas besoin de déplacer : touche « Annuler ».');
  if (aFaire.some((p) => !p.checklist_contenant_id)) return a(15, 'hors-plier', 'Touche « Hors contenant » pour l\'ouvrir.');
  const sac = aFaire.find((p) => p.checklist_contenant_id);
  return a(15, sac ? 'cc-plier-' + sac.checklist_contenant_id : null, 'Ouvre le contenant.');
}

function avantEvenement(vue, a) {
  if (vue.trouver('confirmation-abandon-evenement')) return a(3, 'continuer-evenement', 'Touche « Continuer à modifier ».');
  if (vue.trouver('evt-nom')) {
    if (!vue.valeur('evt-nom').trim() || vue.enSaisie('evt-nom')) return a(3, 'evt-nom', 'Écris un nom, par exemple « Essai 1 ».');
    if (!vue.valeur('evt-date-debut')) return a(4, 'evt-date-debut', 'Choisis une date.');
    if (!vue.coche('evt-sport-')) return a(5, 'evt-sports-rubrique', 'Coche ton ou tes sports.');
    return a(6, 'valider-evenement', 'D\'autres sports ? Coche-les. Puis touche «\u00a0Valider\u00a0».');
  }
  if (vue.route === 'evenements' && vue.trouver('nouvel-evenement')) return a(2, 'nouvel-evenement', 'Touche « Créer un événement ».');
  if (vue.route === 'evenements' && vue.trouver('retour-evenements')) return a(1, 'retour-evenements', 'Reviens à la liste des événements.');
  return a(1, 'nav-evenements', 'Touche « Événements ».');
}
