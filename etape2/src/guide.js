// Guide pas à pas (4g-0.74). Logique pure : l'étape atteinte se DÉDUIT des données du profil, aucune action n'est « déclarée ».
// Le guide retient seulement ce qui existait à son lancement et les identifiants de ce qui a été créé pour l'essai.
// Rien ici n'écrit ni ne supprime de donnée.
export const NB_ETAPES = 9;
const TABLES = { article: 'articles_perso', contenant: 'contenants', modele: 'modeles_perso', evenement: 'evenements' };
const essai = (x) => String(x.nom || '').toLowerCase().includes('essai');
const liste = (etat, table) => [...etat.stores[table].values()];

// Lancement (ou relance) : les éléments déjà présents ne comptent pas, sauf ceux que le guide avait créés lui-même.
export function demarrerGuide(etat, ancien = null) {
  const depart = []; const ids = {};
  for (const [k, table] of Object.entries(TABLES)) {
    const sien = ancien && ancien.ids && ancien.ids[k] && etat.lire(table, ancien.ids[k]) ? ancien.ids[k] : null;
    if (sien) ids[k] = sien;
    for (const x of liste(etat, table)) if (x.id !== sien) depart.push(x.id);
  }
  return { actif: true, masque: false, fini: false, depart, ids };
}
// Reste-t-il quelque chose créé par le guide ? (Une relance complète n'est proposée que s'il ne reste rien.)
export const resteDeLEssai = (etat, g) => !!g && Object.entries(TABLES).some(([k, t]) => g.ids && g.ids[k] && etat.lire(t, g.ids[k]));

const lignesPour = (modele, articleId) => modele.groupes.flatMap((gr) => gr.lignes).filter((l) => l.ref && l.ref.source === 'perso' && l.ref.id === articleId);
const cle = (ref) => ref.source + ':' + ref.id;

// Renvoie { etape (1 à 9), faits, total, ids } : la première étape dont la condition n'est pas remplie.
export function evaluerGuide(etat, g) {
  const avant = new Set(g.depart); const ids = { ...g.ids };
  const neufs = (table) => liste(etat, table).filter((x) => !avant.has(x.id));
  const retenir = (k, filtre) => {
    let x = ids[k] ? etat.lire(TABLES[k], ids[k]) : null;
    if (!x) { x = neufs(TABLES[k]).find(filtre) || null; if (x) ids[k] = x.id; else delete ids[k]; }
    return x;
  };
  const a = (etape, faits = 0, total = 1) => ({ etape, faits, total, ids });

  const article = retenir('article', essai); const contenant = retenir('contenant', essai);
  if (!article || !contenant) return a(1, (article ? 1 : 0) + (contenant ? 1 : 0), 2);
  let modele = retenir('modele', () => true);
  if (!modele) return a(2);
  if (!lignesPour(modele, article.id).length) {
    modele = neufs('modeles_perso').find((m) => lignesPour(m, article.id).length) || null;
    if (!modele) return a(3);
    ids.modele = modele.id;
  }
  let ev = retenir('evenement', (e) => essai(e) && e.statut === 'actif');
  if (ev && ev.statut === 'annule') { delete ids.evenement; ev = null; }
  if (!ev) return a(4);
  const cl = liste(etat, 'checklists').find((c) => c.evenement_id === ev.id);
  const besoins = cl ? liste(etat, 'checklist_besoins').filter((b) => b.checklist_id === cl.id) : [];
  const gourde = besoins.find((b) => b.ref.source === 'perso' && b.ref.id === article.id);
  if (!gourde) return a(5, 0, 2);
  // Quantité changée : une ligne venue du modèle n'a plus la quantité prévue par le modèle.
  const prevu = new Map();
  for (const l of modele.groupes.flatMap((gr) => gr.lignes)) { const k = cle(l.ref || { source: 'bibliotheque', id: l.article_id }); prevu.set(k, (prevu.get(k) || 0) + l.quantite); }
  const sacs = cl ? liste(etat, 'checklist_contenants').filter((x) => x.checklist_id === cl.id) : [];
  const sac = sacs.find((x) => x.contenant_id === contenant.id);
  const places = liste(etat, 'checklist_placements').filter((p) => p.besoin_id === gourde.id);
  const range = !!sac && places.some((p) => p.checklist_contenant_id === sac.id && p.quantite > 0);
  const change = besoins.some((b) => prevu.has(cle(b.ref)) && b.quantite_requise !== prevu.get(cle(b.ref)));
  if (!change) return a(5, 1, 2);
  if (!range) return a(6, sac ? 1 : 0, 2);
  if (!places.some((p) => p.quantite_cochee > 0)) return a(7);
  if (!sac.charge) return a(8);
  return a(9);
}
