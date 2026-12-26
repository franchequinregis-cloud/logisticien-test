// Calculs : rien n'est stocké, tout est recalculé à partir des quantités.
import { cleRef } from './ids.js';
import { unitesLigne } from './caseunique.js';

export const STATUT_CHECKLIST = { A_PREPARER: 'A_PREPARER', EN_COURS: 'EN_COURS', PRET: 'PRET' };

export function trouverInventaire(vue, ref) {
  const k = cleRef(ref);
  return vue.lister('inventaire_articles', (i) => cleRef(i.ref) === k)[0] || null;
}
export function stockReel(vue, ref) {
  const i = trouverInventaire(vue, ref);
  return i ? i.stock_reel : null;
}
export function evenementDeChecklist(vue, checklistId) {
  const cl = vue.lister('checklists', (c) => c.id === checklistId)[0];
  return cl ? vue.lire('evenements', cl.evenement_id) : null;
}
export function checklistsActives(vue) {
  const actifs = new Set(vue.lister('evenements', (e) => e.statut === 'actif').map((e) => e.id));
  return vue.lister('checklists', (c) => actifs.has(c.evenement_id));
}
export function placementsDeBesoin(vue, besoinId) {
  return vue.lister('checklist_placements', (p) => p.besoin_id === besoinId);
}
export function besoinsDeChecklist(vue, checklistId) {
  return vue.lister('checklist_besoins', (b) => b.checklist_id === checklistId);
}

// Quantité cochée d'un article, par événement actif.
export function cocheesParEvenement(vue, ref) {
  const k = cleRef(ref);
  const res = new Map();
  for (const cl of checklistsActives(vue)) {
    for (const b of besoinsDeChecklist(vue, cl.id)) {
      if (cleRef(b.ref) !== k) continue;
      for (const p of placementsDeBesoin(vue, b.id)) {
        res.set(cl.evenement_id, (res.get(cl.evenement_id) || 0) + p.quantite_cochee);
      }
    }
  }
  return res;
}
export function cocheesAilleurs(vue, ref, evenementId) {
  const evenements = [];
  let total = 0;
  for (const [id, q] of cocheesParEvenement(vue, ref)) {
    if (id === evenementId || q === 0) continue;
    total += q;
    const e = vue.lire('evenements', id);
    evenements.push({ id, nom: e ? e.nom : '', quantite: q });
  }
  return { total, evenements };
}
// Disponible pour cocher dans cet événement ; null si le stock n'est pas renseigné.
export function disponiblePourEvenement(vue, ref, evenementId) {
  const s = stockReel(vue, ref);
  if (s === null) return null;
  return Math.max(0, s - cocheesAilleurs(vue, ref, evenementId).total);
}

// Autres événements actifs pour lesquels ce contenant est déjà « mobilisé » (il contient au moins un article coché, ou un sous-contenant qui en
// contient) : un même objet ne peut pas servir à deux événements à la fois (maître §10). `evenementId` : l'événement à ne pas compter.
export function contenantUtilisePar(vue, contenantId, evenementId) {
  const res = [];
  for (const cl of checklistsActives(vue)) {
    if (cl.evenement_id === evenementId) continue;
    const lignes = vue.lister('checklist_contenants', (x) => x.checklist_id === cl.id);
    const mobilise = (l, vus = new Set()) => {
      if (vus.has(l.id)) return false;
      vus.add(l.id);
      if (l.parent_id && l.present) return true; // 4c-3c : sous-contenant marqué présent dans son parent
      if (vue.lister('checklist_placements', (p) => p.checklist_contenant_id === l.id && p.quantite_cochee > 0).length) return true;
      return lignes.filter((x) => x.parent_id === l.id).some((x) => mobilise(x, vus));
    };
    if (lignes.filter((x) => x.contenant_id === contenantId).some((x) => mobilise(x))) {
      const e = vue.lire('evenements', cl.evenement_id);
      res.push({ evenement_id: cl.evenement_id, nom: e ? e.nom : '' });
    }
  }
  return res;
}
export function progression(vue, checklistId) {
  let requis = 0; let coche = 0;
  for (const b of besoinsDeChecklist(vue, checklistId)) {
    const a = vue.article(b.ref);
    if (a && a.peut_etre_contenant) continue; // une ligne « contenant » n'est pas un article à préparer (maître §9.2)
    const u = unitesLigne(a ? a.unite : null, b.quantite_requise, placementsDeBesoin(vue, b.id)); // case unique : la ligne compte pour 1 article
    requis += u.requis; coche += u.coche;
  }
  const statut = coche === 0 ? STATUT_CHECKLIST.A_PREPARER
    : (coche >= requis ? STATUT_CHECKLIST.PRET : STATUT_CHECKLIST.EN_COURS);
  return { requis, coche, pourcentage: requis ? Math.round((coche / requis) * 100) : 0, statut };
}

// Un contenant est mobilisé s'il contient au moins un article coché ou un sous-contenant mobilisé,
// dans un événement actif. Sinon il est disponible.
export function contenantMobilise(vue, contenantId) {
  const actifs = new Set(checklistsActives(vue).map((c) => c.id));
  const lignes = vue.lister('checklist_contenants', (x) => actifs.has(x.checklist_id));
  const mobilise = (ligne, vus = new Set()) => {
    if (vus.has(ligne.id)) return false;
    vus.add(ligne.id);
    if (ligne.parent_id && ligne.present) return true; // 4c-3c : sous-contenant marqué présent dans son parent
    if (vue.lister('checklist_placements', (p) => p.checklist_contenant_id === ligne.id && p.quantite_cochee > 0).length) return true;
    return lignes.filter((x) => x.parent_id === ligne.id).some((x) => mobilise(x, vus));
  };
  return lignes.filter((x) => x.contenant_id === contenantId).some((x) => mobilise(x));
}

// Alerte de stock : stock réel < stock souhaité, les deux étant renseignés.
export function articlesAAcheter(vue) {
  const items = [];
  for (const i of vue.lister('inventaire_articles')) {
    if (i.stock_reel === null || i.stock_souhaite === null) continue;
    if (i.stock_reel >= i.stock_souhaite) continue;
    const a = vue.article(i.ref);
    items.push({
      ref: i.ref, nom: a ? a.nom : '?', categorie: a ? a.categorie : '', unite: a ? a.unite : '',
      stock_reel: i.stock_reel, stock_souhaite: i.stock_souhaite, manque: i.stock_souhaite - i.stock_reel });
  }
  items.sort((x, y) => x.categorie.localeCompare(y.categorie, 'fr') || x.nom.localeCompare(y.nom, 'fr'));
  const groupes = [];
  for (const it of items) {
    let g = groupes[groupes.length - 1];
    if (!g || g.categorie !== it.categorie) { g = { categorie: it.categorie, articles: [] }; groupes.push(g); }
    g.articles.push(it);
  }
  return { compteur: items.length, groupes };
}

// Manque prévisionnel : événements actifs classés par date, heure, puis priorité choisie.
export function manquePrevisionnel(vue) {
  const evs = vue.lister('evenements', (e) => e.statut === 'actif');
  const cle = (e) => [e.date_debut, e.heure_debut || '00:00', e.priorite === null || e.priorite === undefined ? Infinity : e.priorite];
  const cmp = (a, b) => { const x = cle(a); const y = cle(b); return x[0].localeCompare(y[0]) || x[1].localeCompare(y[1]) || (x[2] === y[2] ? 0 : (x[2] < y[2] ? -1 : 1)); };
  evs.sort(cmp);
  const besoinsParRef = new Map(); // cle -> {ref, parEvenement: Map}
  for (const e of evs) {
    const cl = vue.lister('checklists', (c) => c.evenement_id === e.id)[0];
    if (!cl) continue;
    for (const b of besoinsDeChecklist(vue, cl.id)) {
      const a = vue.article(b.ref);
      if (!a || a.peut_etre_contenant) continue;
      const k = cleRef(b.ref);
      if (!besoinsParRef.has(k)) besoinsParRef.set(k, { ref: b.ref, parEvenement: new Map() });
      const m = besoinsParRef.get(k).parEvenement;
      m.set(e.id, (m.get(e.id) || 0) + b.quantite_requise);
    }
  }
  // Règle (4c-4, 13/12/2026) : un consommable se cumule toujours (ce qui est consommé ne revient pas) ; un réutilisable ne se cumule qu'avec les
  // événements antérieurs dont les dates se chevauchent (début à fin, au jour près ; deux événements le même jour se chevauchent).
  // Le calcul est volontairement prudent : il compare l'événement à chaque événement antérieur qui le chevauche.
  const fin = (x) => x.date_fin || x.date_debut;
  const chevauche = (x, y) => x.date_debut <= fin(y) && y.date_debut <= fin(x);
  const alertes = [];
  for (const { ref, parEvenement } of besoinsParRef.values()) {
    const stock = stockReel(vue, ref);
    if (stock === null) continue;
    const consommable = vue.article(ref).type === 'Consommable';
    const concernes = evs.filter((e) => parEvenement.has(e.id));
    for (let i = 0; i < concernes.length; i++) {
      const e = concernes[i]; const requis = parEvenement.get(e.id);
      const avant = []; let pris = 0;
      for (let j = 0; j < i; j++) {
        const f = concernes[j];
        if (consommable || chevauche(e, f)) { const q = parEvenement.get(f.id); avant.push({ evenement_id: f.id, quantite: q }); pris += q; }
      }
      const disponible = Math.max(0, stock - pris);
      const manque = Math.max(0, requis - disponible);
      if (manque > 0) {
        const egaux = concernes.filter((x) => x.id !== e.id && cmp(x, e) === 0);
        alertes.push({ evenement_id: e.id, ref, requis, disponible, manque, ex_aequo: egaux.length > 0, egaux: egaux.map((x) => x.id), avant });
      }
    }
  }
  return alertes;
}

// Propose les quantités consommées à la clôture : quantités cochées des consommables.
export function proposerConsommations(vue, evenementId) {
  const cl = vue.lister('checklists', (c) => c.evenement_id === evenementId)[0];
  const parRef = new Map();
  if (!cl) return [];
  for (const b of besoinsDeChecklist(vue, cl.id)) {
    const a = vue.article(b.ref);
    if (!a || a.type !== 'Consommable') continue;
    let q = 0;
    for (const p of placementsDeBesoin(vue, b.id)) q += p.quantite_cochee;
    if (q === 0) continue;
    const k = cleRef(b.ref);
    if (!parRef.has(k)) parRef.set(k, { ref: b.ref, nom: a.nom, unite: a.unite, quantite: 0 });
    parRef.get(k).quantite += q;
  }
  return [...parRef.values()];
}

// ---------- Variantes (lot du 10/12) ----------
// Un article personnel peut être rattaché (`variante_de`) à un article de la bibliothèque : l'article « générique ».
// Renvoie la référence du générique pour une référence donnée : l'article de bibliothèque lui-même, ou celui dont l'article perso est une variante ; null sinon.
export function refGenerique(vue, ref) {
  if (!ref) return null;
  if (ref.source === 'bibliotheque') return { source: 'bibliotheque', id: ref.id };
  const p = vue.lire('articles_perso', ref.id);
  return p && p.variante_de ? { source: 'bibliotheque', id: p.variante_de } : null;
}
export function variantesDe(vue, bibId) { return vue.lister('articles_perso', (a) => a.variante_de === bibId); }
// Variantes qui figurent dans l'inventaire du profil (une variante retirée de l'inventaire n'est plus proposée).
export function variantesEnInventaire(vue, bibId) {
  return variantesDe(vue, bibId).filter((a) => trouverInventaire(vue, { source: 'perso', id: a.id }));
}
// Ce que les écrans montrent d'une ligne au sujet des variantes : est-ce une variante, de quel article, combien de variantes en inventaire.
// Les contenants et les articles perso ordinaires n'ont pas de variantes (tout à zéro).
export function infoVariantes(vue, ref) {
  const gen = refGenerique(vue, ref);
  const lib = gen ? vue.bib.get(gen.id) : null;
  if (!gen || !lib || lib.peut_etre_contenant) return { est_variante: false, generique_nom: null, nb_variantes: 0 };
  return { est_variante: ref.source === 'perso', generique_nom: ref.source === 'perso' ? lib.nom : null, nb_variantes: variantesEnInventaire(vue, gen.id).length };
}
