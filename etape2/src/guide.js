// Guide pas à pas (4g-0.78) : un appui à la fois, c'est l'utilisateur qui les fait tous.
// Logique pure : à partir des données, de la page affichée et des champs visibles, dit QUEL élément toucher maintenant.
// Rien ici n'écrit ni ne supprime de donnée. Parcours 1 : mon premier événement. Parcours 2 (4g-0.83) : mon modèle. Parcours 3 (4g-0.84) : mon sac et le chargement.
export const NB_GESTES = 17;
export const NB_GESTES_2 = 29;
export const NB_GESTES_3 = 23;
export const PRELUDE_3 = 10; // 4g-0.86 : gestes en plus quand il faut refaire un événement neuf
// 4g-0.87 : à l'écran, un parcours se nomme, il ne se numérote plus (sauf pour l'ordre, dans l'Aide).
export const NOMS = { 1: 'Mon premier événement', 2: 'Mon modèle', 3: 'Mon sac et le chargement' };
export const FIN_PARCOURS_1 = 'Bravo. Tu as composé cette liste à la main. Avec « Mon modèle », tu verras comment ne plus avoir à le faire.';
export const FIN_PARCOURS_2 = 'Ta liste est prête en quelques appuis. Il te reste à cocher, ranger et charger. Tu peux aussi créer un modèle avec « Enregistrer comme modèle » au bas d\'une liste, ou avec « Copier dans Mes modèles » sur un modèle de référence.';
export const FIN_PARCOURS_3 = 'Tout est chargé. Un modèle contient des articles et des groupes, pas de sacs : tu choisis tes sacs à chaque événement.';
const CONTENANT = 'C\'est un contenant : il sert à ranger des articles, et l\'application le gère à part. Il ne se coche pas. ';
const liste = (etat, table) => [...etat.stores[table].values()];

// ---------- « Effacer l'essai » (4g-0.85) ----------
// Le guide tient la liste de ce qu'il a fait créer, d'un parcours à l'autre.
const TABLES_ESSAI = { evenements: 'ev', modeles_perso: 'modele', contenants: 'sac' };
export function essaisDe(etat, g) {
  const r = {};
  for (const [table, champ] of Object.entries(TABLES_ESSAI)) {
    const ids = new Set((g && g.essais && g.essais[table]) || []);
    const dernier = g && g[champ] ? etat.lire(table, g[champ]) : null;
    if (table === 'evenements' && g && g.nouvel) ids.add(g.nouvel);
    // Au parcours 3, l'événement est repris du parcours 2 : on ne l'ajoute que s'il porte un nom d'essai.
    if (dernier && (table !== 'evenements' || g.parcours !== 3 || g.prelude || /^essai/i.test(String(dernier.nom).trim()))) ids.add(dernier.id);
    r[table] = [...ids].filter((id) => etat.lire(table, id));
  }
  return r;
}
export function listeEssais(etat, g) {
  const types = { evenements: 'Événement', modeles_perso: 'Modèle', contenants: 'Sac' };
  return Object.entries(essaisDe(etat, g)).flatMap(([table, ids]) => ids.map((id) => ({ table, id, type: types[table], nom: etat.lire(table, id).nom })));
}

export function demarrerGuide(etat, parcours = 1, precedent = null) {
  const ev = parcours === 3 ? evenementPourLeSac(etat, precedent) : null;
  // Sans événement neuf, le parcours 3 en fait créer un avec le modèle d'essai, s'il existe encore.
  const modele = parcours === 3 && !ev ? modeleDisponible(etat, precedent) : null;
  return { v: 2, essais: essaisDe(etat, precedent), parcours, actif: true, fini: false, depart: liste(etat, 'evenements').map((e) => e.id), ev,
    departModeles: liste(etat, 'modeles_perso').map((m) => m.id), modele: modele ? modele.id : null, prelude: !!modele, nouvel: null,
    departContenants: liste(etat, 'contenants').map((c) => c.id), sac: null };
}
export const nbGestes = (g) => (g.parcours === 3 ? NB_GESTES_3 + (g.prelude ? PRELUDE_3 : 0) : g.parcours === 2 ? NB_GESTES_2 : NB_GESTES);
function modeleDisponible(etat, precedent) {
  const siens = new Set(essaisDe(etat, precedent).modeles_perso);
  const bon = (m) => m.groupes.flatMap((x) => x.lignes).filter((l) => !estContenant(etat, l.ref || { source: 'bibliotheque', id: l.article_id })).length >= 2;
  return liste(etat, 'modeles_perso').reverse().find((m) => (siens.has(m.id) || /^mon essai/i.test(String(m.nom).trim())) && bon(m)) || null;
}
// Le parcours 3 se fait sur l'événement du parcours 2, encore neuf : une liste, aucun contenant, rien de coché.
function neuf(etat, ev) {
  if (!ev || ev.statut !== 'actif') return false;
  const cl = liste(etat, 'checklists').find((c) => c.evenement_id === ev.id);
  if (!cl || liste(etat, 'checklist_contenants').some((c) => c.checklist_id === cl.id)) return false;
  const ids = new Set(liste(etat, 'checklist_besoins').filter((b) => b.checklist_id === cl.id && !estContenant(etat, b.ref)).map((b) => b.id));
  return ids.size >= 2 && !liste(etat, 'checklist_placements').some((p) => ids.has(p.besoin_id) && p.quantite_cochee > 0);
}
function evenementPourLeSac(etat, precedent) {
  const dernier = precedent && precedent.parcours === 2 && precedent.ev ? etat.lire('evenements', precedent.ev) : null;
  if (neuf(etat, dernier)) return dernier.id;
  const autre = liste(etat, 'evenements').reverse().find((e) => /^essai [23]/i.test(String(e.nom).trim()) && neuf(etat, e));
  return autre ? autre.id : null;
}
// Le sac d'essai du parcours 3 : le premier contenant créé depuis le lancement.
export function sacEssai(etat, g) {
  const sien = g.sac ? etat.lire('contenants', g.sac) : null;
  if (sien) return sien;
  const avant = new Set(g.departContenants || []);
  return liste(etat, 'contenants').find((c) => !avant.has(c.id)) || null;
}
// Le modèle d'essai du parcours 2 : le premier créé depuis le lancement.
export function modeleEssai(etat, g) {
  const sien = g.modele ? etat.lire('modeles_perso', g.modele) : null;
  if (sien) return sien;
  const avant = new Set(g.departModeles || []);
  return liste(etat, 'modeles_perso').find((m) => !avant.has(m.id)) || null;
}
// « Mon essai », puis « Mon essai 2 »… : on peut relancer le guide sans buter sur un nom déjà pris.
function nomLibre(etat, table, base) {
  const pris = new Set(liste(etat, table).map((x) => String(x.nom).trim().toLowerCase()));
  if (!pris.has(base.toLowerCase())) return base;
  let i = 2; while (pris.has((base + ' ' + i).toLowerCase())) i += 1;
  return base + ' ' + i;
}
const estContenant = (etat, ref) => !!(etat.article(ref) || {}).peut_etre_contenant;

// Deux articles à ajouter (gourde puis bonnet), dans une check-list comme dans un modèle.
// p : { nArticles, refs (déjà présentes), contenant, champ, prefixe, n: [n° de la gourde, n° du bonnet], fin: n° de « Terminé », boutonFin }.
function deuxArticles(vue, a, p) {
  if (p.nArticles >= 2) return a(p.fin, p.boutonFin, 'Deux articles, c\'est assez. Touche « Terminé ».');
  const nom = p.nArticles ? 'bonnet' : 'gourde';
  const n = p.n[p.nArticles];
  const saisie = vue.valeur(p.champ).trim();
  const bouton = vue.suggestion(nom, p.prefixe);
  const dejaLa = bouton && p.refs.some((r) => bouton.endsWith(':' + r.id));
  // Après un contenant, on renvoie à la recherche plutôt que d'entourer un autre résultat au hasard.
  const chercherAilleurs = p.contenant && !saisie.toLowerCase().includes(nom);
  if (!chercherAilleurs && saisie.length >= 3 && bouton && !dejaLa) return a(n + 1, bouton, 'Touche « Ajouter ».');
  return a(n, p.champ, (p.contenant ? CONTENANT : '') + (p.nArticles || p.contenant ? 'Efface, puis écris' : 'Écris') + ' « ' + nom + ' ».');
}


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
  if (g.parcours === 2) return parcours2(etat, g, vue);
  if (g.parcours === 3) return parcours3(etat, g, vue);
  const a = (n, cible, texte) => ({ n, cible, texte, fini: false });
  const ev = evenementEssai(etat, g);
  if (!ev) return avantEvenement(vue, a, { base: 0, nom: nomLibre(etat, 'evenements', 'Essai 1'), sport: 'Coche ton ou tes sports.', apres: 'D\'autres sports ? Coche-les. Puis touche « Valider ».' });

  const cl = liste(etat, 'checklists').find((c) => c.evenement_id === ev.id);
  const lignes = cl ? liste(etat, 'checklist_besoins').filter((b) => b.checklist_id === cl.id) : [];
  // Un contenant ne se coche pas : il ne compte pas parmi les deux articles d'essai (4g-0.82).
  const besoins = lignes.filter((b) => !(etat.article(b.ref) || {}).peut_etre_contenant);
  const contenant = lignes.length > besoins.length;
  const avis = contenant ? CONTENANT : '';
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
    return deuxArticles(vue, a, { nArticles: besoins.length, refs: lignes.map((x) => x.ref), contenant, champ: 'article-recherche', prefixe: 'article-ajouter-', n: [9, 11], fin: 13, boutonFin: 'article-termine' });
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

// Créer un événement : mêmes gestes dans les parcours 1 (base 0) et 2 (base 19).
function avantEvenement(vue, a, t) {
  const n = (i) => t.base + i;
  if (vue.trouver('confirmation-abandon-evenement')) return a(n(3), 'continuer-evenement', 'Touche « Continuer à modifier ».');
  if (vue.trouver('evt-nom')) {
    if (!vue.valeur('evt-nom').trim() || vue.enSaisie('evt-nom')) return a(n(3), 'evt-nom', 'Écris un nom, par exemple « ' + t.nom + ' ».');
    if (!vue.valeur('evt-date-debut')) return a(n(4), 'evt-date-debut', 'Choisis une date.');
    if (!vue.coche('evt-sport-')) return a(n(5), 'evt-sports-rubrique', t.sport);
    return a(n(6), 'valider-evenement', t.apres);
  }
  if (vue.route === 'evenements' && vue.trouver('nouvel-evenement')) return a(n(2), 'nouvel-evenement', (t.neuf || '') + 'Touche « Créer un événement ».');
  if (vue.route === 'evenements' && vue.trouver('retour-evenements')) return a(n(1), 'retour-evenements', 'Reviens à la liste des événements.');
  return a(n(1), 'nav-evenements', t.neuf ? t.neuf + 'Touche « Événements ».' : t.base ? 'Voyons ce qu\'il t\'apporte. Touche « Événements ».' : 'Touche « Événements ».');
}

// ---------- Parcours 2 : mon modèle ----------
function parcours2(etat, g, vue) {
  const a = (n, cible, texte) => ({ n, cible, texte, fini: false });
  const m = modeleEssai(etat, g);
  const E = vue.edition;
  if (m && E && E.id === m.id) return dansLEditeur(etat, vue, E, a);
  const articles = m ? m.groupes.flatMap((x) => x.lignes).filter((l) => !estContenant(etat, l.ref || { source: 'bibliotheque', id: l.article_id })) : [];
  if (articles.length < 2) {
    if (vue.trouver('creation-nom')) {
      if (vue.valeur('creation-depart')) return a(3, 'creation-depart', 'Pour cet essai, choisis « Un modèle vide ».');
      const nom = vue.valeur('creation-nom').trim();
      const libre = nomLibre(etat, 'modeles_perso', 'Mon essai');
      const pris = liste(etat, 'modeles_perso').some((x) => x.nom.trim().toLowerCase() === nom.toLowerCase());
      if (!nom || vue.enSaisie('creation-nom') || pris) return a(3, 'creation-nom', (pris ? 'Ce nom est déjà pris. ' : '') + 'Écris un nom, par exemple « ' + libre + ' ».');
      if (!vue.valeur('creation-sport')) return a(4, 'creation-sport', 'Choisis « Trail ».');
      return a(5, 'creer-modele', 'Touche « Créer le modèle ».');
    }
    if (vue.route !== 'modeles') return a(1, 'nav-modeles', 'Un modèle garde ta liste pour les prochaines fois. Touche « Modèles ».');
    if (m) {
      if (vue.trouver('modifier-modele')) return a(6, 'modifier-modele', 'Ton modèle n\'est pas fini. Touche « Modifier ».');
      if (vue.trouver('ouvrir-perso-' + m.id)) return a(6, 'ouvrir-perso-' + m.id, 'Ouvre « ' + m.nom + ' ».');
    }
    if (vue.trouver('nouveau-modele')) return a(2, 'nouveau-modele', 'Touche « Nouveau modèle ».');
    if (vue.trouver('retour-modeles')) return a(1, 'retour-modeles', 'Reviens à la liste des modèles.');
    if (vue.trouver('onglet-perso')) return a(2, 'onglet-perso', 'Touche « Mes modèles ».');
    return a(1, 'nav-modeles', 'Touche « Modèles ».');
  }
  return avecLeModele(etat, g, vue, m, a);
}

function dansLEditeur(etat, vue, E, a) {
  if (vue.trouver('confirmation-abandon')) return a(19, 'continuer-edition', 'Touche « Continuer à modifier ».');
  const groupes = E.b.groupes;
  const lignes = groupes.flatMap((x) => x.lignes.map((l) => ({ ...l, groupe: x })));
  const articles = lignes.filter((l) => !estContenant(etat, l.ref));
  const contenant = lignes.length > articles.length;
  if (vue.trouver('recherche-article')) {
    return deuxArticles(vue, a, { nArticles: articles.length, refs: lignes.map((l) => l.ref), contenant, champ: 'recherche-article', prefixe: 'ajouter-', n: [7, 9], fin: 11, boutonFin: 'terminer-ajout' });
  }
  if (articles.length < 2) {
    if (vue.trouver('depl-annuler')) return a(6, 'modele-deplacer', 'Touche « Terminer le déplacement ».');
    return a(6, 'ajouter-article-libre', (contenant ? CONTENANT : '') + 'Touche « Ajouter un article ».');
  }
  const nom = (l) => (etat.article(l.ref) || {}).nom || '';
  const groupe = lignes.some((l) => !l.groupe.hors_groupe);
  const D = E.depl;
  // Une quantité d'abord (la gourde), puis un classement dans un groupe.
  if (!groupe && !D && !articles.some((l) => l.quantite >= 2)) {
    const l = articles.find((x) => nom(x) === 'Gourde') || articles[0];
    if (vue.trouver('qte-plus-' + l.id)) return a(13, 'qte-plus-' + l.id, 'Il t\'en faut deux. Touche « + ».');
    if (vue.trouver('ligne-nom-' + l.id)) return a(12, 'ligne-nom-' + l.id, 'Touche « ' + nom(l) + ' » pour la modifier.');
    return a(12, 'groupe-titre-' + l.groupe.id, 'Ouvre « ' + l.groupe.nom + ' ».');
  }
  if (!groupe) {
    if (!D) return a(14, 'modele-deplacer', 'On va classer. Touche « Déplacer des lignes ».');
    const l = articles.find((x) => nom(x) === 'Bonnet') || articles[articles.length - 1];
    if (!D.sel.size) return a(15, 'depl-case-' + l.id, 'Coche « ' + nom(l) + ' ».');
    if (D.destination !== '__nouveau') return a(16, 'depl-destination', 'Touche « Choisir la destination », puis sélectionne « Nouveau groupe… ».');
    if (!D.nom.trim() || vue.enSaisie('depl-nom')) return a(17, 'depl-nom', 'Écris « Vêtements ».');
    return a(18, 'depl-valider', 'Touche « Déplacer ».');
  }
  return a(19, 'valider-modele', 'Ton modèle est prêt. Touche « Valider ».');
}

function avecLeModele(etat, g, vue, m, a, neufTexte = '') {
  const sport = vue.nomSport(m.sport_id) || 'Trail';
  const ev = evenementEssai(etat, g);
  if (!ev) return avantEvenement(vue, a, { base: 19, nom: nomLibre(etat, 'evenements', neufTexte ? 'Essai 3' : 'Essai 2'), neuf: neufTexte, sport: 'Coche « ' + sport + ' ».', apres: 'Touche « Valider ».' });
  const cl = liste(etat, 'checklists').find((c) => c.evenement_id === ev.id);
  if (cl && liste(etat, 'checklist_besoins').filter((b) => b.checklist_id === cl.id).length >= 2) return { n: NB_GESTES_2, cible: null, texte: FIN_PARCOURS_2, fini: true };
  if (vue.route !== 'evenements') return a(26, 'nav-evenements', 'Reviens à ton événement : touche « Événements ».');
  if (vue.detail !== ev.id) {
    if (vue.trouver('ouvrir-evenement-' + ev.id)) return a(26, 'ouvrir-evenement-' + ev.id, 'Ouvre « ' + ev.nom + ' ».');
    return a(26, vue.trouver('retour-evenements') ? 'retour-evenements' : 'nav-evenements', 'Reviens à la liste des événements.');
  }
  if (vue.trouver('confirmation-abandon-evenement')) return a(26, 'confirmer-abandon-evenement', 'Tu n\'as rien à modifier ici : touche « Oui, abandonner ».');
  if (vue.trouver('evt-nom')) return a(26, 'annuler-formulaire-evenement', 'Rien à modifier ici : touche « Annuler ».');
  if (vue.trouver('doublons-ajouter')) return a(29, 'doublons-ajouter', 'Touche « Ajouter ».');
  if (vue.trouver('modele-ajouter')) {
    if (vue.modeleChoisi === m.id) return a(29, 'modele-ajouter', 'Touche « Ajouter à la check-list ».');
    return a(28, 'modele-retour-choix', 'Ce n\'est pas ton modèle : touche « Choisir un autre modèle ».');
  }
  if (vue.trouver('modele-choisir-perso-' + m.id)) return a(28, 'modele-choisir-perso-' + m.id, 'Touche ton modèle.');
  if (vue.trouver('modele-onglet-perso')) return a(28, 'modele-onglet-perso', 'Touche « Mes modèles ».');
  if (vue.trouver('article-termine')) return a(27, 'article-termine', 'Touche « Terminé ».');
  if (vue.trouver('cl-ajouter-modele')) return a(27, 'cl-ajouter-modele', 'Touche « Ajouter un modèle ».');
  if (vue.trouver('cl-vue-groupe')) return a(27, 'cl-vue-groupe', 'Touche « Par groupe ».');
  if (vue.trouver('onglet-evt-checklists')) return a(26, 'onglet-evt-checklists', 'Touche « Check-lists ».');
  return a(26, 'nav-evenements', 'Reviens à ton événement : touche « Événements ».');
}

// ---------- Parcours 3 : mon sac et le chargement ----------
// 4g-0.85 : l'appui long ne se lit pas dans les données seules. On retient que tout a été coché, puis qu'un article a été ressorti.
export function majSac(etat, g) {
  if (g.prelude && !g.ev) {
    const e = evenementEssai(etat, { ...g, ev: g.nouvel });
    if (e && neuf(etat, e)) return { ...g, nouvel: e.id, ev: e.id };
    return e && g.nouvel !== e.id ? { ...g, nouvel: e.id } : g;
  }
  const sac = sacEssai(etat, g);
  const cc = sac && liste(etat, 'checklist_contenants').find((c) => c.contenant_id === sac.id);
  if (!cc) return g;
  const places = liste(etat, 'checklist_placements').filter((p) => p.checklist_contenant_id === cc.id);
  if (!places.length) return g;
  const tout = places.every((p) => p.quantite_cochee >= p.quantite);
  if (tout && !g.coches) return { ...g, coches: true };
  if (!tout && g.coches && !g.ressorti) return { ...g, ressorti: true };
  return g;
}
// Avec le prélude, les gestes du sac viennent après les dix de l'événement neuf.
function parcours3(etat, g, vue) {
  const m = g.prelude && !g.ev && g.modele ? etat.lire('modeles_perso', g.modele) : null;
  if (m) {
    const r = avecLeModele(etat, { ...g, ev: g.nouvel }, vue, m, (n, cible, texte) => ({ n: n - 19, cible, texte, fini: false }), 'Il te faut un événement neuf. ');
    if (!r.fini) return r;
  }
  const r = gestesDuSac(etat, g, vue);
  return g.prelude && !r.manque ? { ...r, n: r.n + PRELUDE_3 } : r;
}
function gestesDuSac(etat, g, vue) {
  const a = (n, cible, texte) => ({ n, cible, texte, fini: false });
  const ev = g.ev ? etat.lire('evenements', g.ev) : null;
  const cl = ev && ev.statut === 'actif' ? liste(etat, 'checklists').find((c) => c.evenement_id === ev.id) : null;
  if (!cl) return { n: 1, cible: null, texte: 'Ce parcours utilise l\'événement d\'essai de « Mon modèle », encore neuf. Fais d\'abord « Mon modèle ».', fini: false, manque: true };
  const sac = sacEssai(etat, g);
  if (!sac) {
    if (vue.trouver('nom-nouveau-contenant')) {
      const nom = vue.valeur('nom-nouveau-contenant').trim();
      const libre = nomLibre(etat, 'contenants', 'Sac essai');
      const pris = liste(etat, 'contenants').some((c) => c.nom.trim().toLowerCase() === nom.toLowerCase());
      if (!nom || vue.enSaisie('nom-nouveau-contenant') || pris) return a(4, 'nom-nouveau-contenant', (pris ? 'Ce nom est déjà pris. ' : '') + 'Écris « ' + libre + ' ».');
      if (!vue.valeur('type-nouveau-contenant')) return a(5, 'type-nouveau-contenant', 'Touche « Choisir… », puis sélectionne « Sac de voyage ou sac de sport ».');
      return a(6, 'creer-contenant', 'Touche « Créer le contenant ».');
    }
    if (vue.route !== 'inventaire') return a(1, 'nav-inventaire', 'Tes sacs se créent ici. Touche « Inventaire ».');
    if (vue.trouver('ouvrir-creation-contenant')) return a(3, 'ouvrir-creation-contenant', 'Touche « Ajouter un contenant ».');
    if (vue.trouver('onglet-contenants')) return a(2, 'onglet-contenants', 'Touche « Contenants ».');
    return a(1, 'nav-inventaire', 'Touche « Inventaire ».');
  }
  const cc = liste(etat, 'checklist_contenants').find((c) => c.checklist_id === cl.id && c.contenant_id === sac.id);
  if (cc && cc.charge) return { n: NB_GESTES_3, cible: null, texte: FIN_PARCOURS_3, fini: true };
  if (vue.route !== 'evenements') return a(7, 'nav-evenements', 'Touche « Événements ».');
  if (vue.detail !== ev.id) {
    if (vue.trouver('ouvrir-evenement-' + ev.id)) return a(8, 'ouvrir-evenement-' + ev.id, 'Ouvre « ' + ev.nom + ' ».');
    return a(8, vue.trouver('retour-evenements') ? 'retour-evenements' : 'nav-evenements', 'Reviens à la liste des événements.');
  }
  if (vue.trouver('confirmation-abandon-evenement')) return a(9, 'confirmer-abandon-evenement', 'Tu n\'as rien à modifier ici : touche « Oui, abandonner ».');
  if (vue.trouver('evt-nom')) return a(9, 'annuler-formulaire-evenement', 'Rien à modifier ici : touche « Annuler ».');
  if (!vue.trouver('cl-vue-preparation')) {
    if (vue.trouver('article-termine')) return a(9, 'article-termine', 'Touche « Terminé ».');
    if (vue.trouver('modele-retour-liste')) return a(9, 'modele-retour-liste', 'Reviens à la check-list.');
    if (vue.trouver('onglet-evt-checklists')) return a(9, 'onglet-evt-checklists', 'Touche « Check-lists ».');
    return a(8, 'retour-evenements', 'Reviens à la liste des événements.');
  }
  const enPreparation = !!vue.trouver('prep-ajouter-contenant') || !!vue.trouver('prep-ajout') || !!vue.trouver('hors-plier');
  if (!cc) {
    if (vue.trouver('prep-ajout')) {
      const choix = 'prep-ajout-choisir-' + sac.id;
      if (vue.trouver(choix) && vue.attribut(choix, 'aria-pressed') !== 'true') return a(11, choix, 'Touche « ' + sac.nom + ' ».');
      return a(12, 'prep-ajout-valider', 'Touche « Ajouter ».');
    }
    if (vue.trouver('prep-ajouter-contenant')) return a(10, 'prep-ajouter-contenant', 'On prend ton sac pour cet événement. Touche « Ajouter un contenant ».');
    return a(9, 'cl-vue-preparation', 'Touche « Préparation par contenant ».');
  }
  const besoins = liste(etat, 'checklist_besoins').filter((b) => b.checklist_id === cl.id && !estContenant(etat, b.ref));
  const nom = (p) => (etat.article((besoins.find((b) => b.id === p.besoin_id) || {}).ref || {}) || {}).nom || 'l\'article';
  const places = liste(etat, 'checklist_placements').filter((p) => besoins.some((b) => b.id === p.besoin_id))
    .sort((x, y) => (nom(y) === 'Gourde') - (nom(x) === 'Gourde')); // la gourde d'abord
  const dehors = places.filter((p) => p.checklist_contenant_id !== cc.id);
  const aCocher = places.filter((p) => p.quantite_cochee < p.quantite);
  if (dehors.length && aCocher.length) {
    if (!enPreparation) return a(9, 'cl-vue-preparation', 'Touche « Préparation par contenant ».');
    if (!dehors.some((p) => vue.trouver('sel-' + p.id))) return a(13, 'prep-deplacer', 'Rangeons. Touche « Déplacer des lignes ».');
    const cochee = (n) => !!n && (n.checked === true || n.hasAttribute('checked'));
    const i = dehors.findIndex((p) => !cochee(vue.trouver('sel-' + p.id)));
    if (i >= 0 && vue.trouver('sel-' + dehors[i].id)) return a(nom(dehors[i]) === 'Gourde' ? 14 : 15, 'sel-' + dehors[i].id, 'Coche « ' + nom(dehors[i]) + ' ».');
    if (vue.valeur('sel-destination') !== cc.id) return a(16, 'sel-destination', 'Touche « Choisir la destination », puis sélectionne « ' + sac.nom + ' ».');
    return a(17, 'sel-deplacer', 'Touche « Déplacer ».');
  }
  if (!aCocher.length && !g.ressorti && places.length) {
    if (!enPreparation) return a(20, 'cl-vue-preparation', 'Touche « Préparation par contenant ».');
    const p = places[0]; // la gourde
    if (!vue.trouver('coche-' + p.id)) return a(20, 'cc-plier-' + cc.id, 'Ton sac s\'est replié. Ouvre « ' + sac.nom + ' ».');
    const quoi = nom(p) === 'Gourde' ? 'une gourde' : '« ' + nom(p) + ' »';
    return a(20, 'coche-' + p.id, 'Tu ressors ' + quoi + ' du sac ? Garde le doigt appuyé sur sa case.');
  }
  if (aCocher.length) {
    if (vue.trouver('sel-annuler')) return a(g.ressorti ? 21 : 18, 'sel-annuler', 'Touche « Annuler ».');
    if (!enPreparation) return a(g.ressorti ? 21 : 18, 'cl-vue-preparation', 'Touche « Préparation par contenant ».');
    const p = aCocher.find((x) => vue.trouver('coche-' + x.id));
    if (!p) return a(g.ressorti ? 21 : 18, 'cc-plier-' + cc.id, 'Ouvre « ' + sac.nom + ' ».');
    if (g.ressorti) {
      return a(21, 'coche-' + p.id, 'Tu la remets ? Touche la case.');
    }
    const n = p === places[0] ? 18 : 19;
    if (p.quantite === 1) return a(n, 'coche-' + p.id, 'Coche « ' + nom(p) + ' ».');
    if (p.quantite_cochee) return a(n, 'coche-' + p.id, 'Encore une : touche la même case.');
    return a(n, 'coche-' + p.id, p.quantite === 2 ? 'Deux « ' + nom(p) + ' » : touche la case deux fois, une fois par exemplaire.' : 'Touche la case une fois par exemplaire.');
  }
  if (vue.trouver('charge-contenant-' + cc.id)) return a(23, 'charge-contenant-' + cc.id, 'Le sac est dans la voiture ? Coche-le.');
  return a(22, 'cl-vue-chargement', 'Le sac est prêt. Touche « Chargement ».');
}
