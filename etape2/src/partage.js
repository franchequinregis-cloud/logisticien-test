// Partage de modèle (schéma §5) : fichier .txt contenant du JSON. Jamais d'exécution du contenu : JSON.parse seulement,
// et le modèle importé est reconstruit champ par champ à partir de valeurs contrôlées.
import { Tx } from './etat.js';
import { nouvelId, maintenant, nomCle } from './ids.js';
import { SCHEMA_VERSION, FORMAT_MODELE, TAILLE_MAX_MODELE } from './constantes.js';
import { familleValide } from './operations.js';
import { NOM_HORS_GROUPE, validerModele, poidsArticles } from './modeles.js';

const refus = (code, message, extra = {}) => ({ ok: false, code, message, ...extra });
const norm = nomCle;
const taille = (t) => new TextEncoder().encode(t).length;
const TYPES = ['Réutilisable', 'Consommable'];
const STATUTS = ['Indispensable', 'Facultatif'];
const MAX = { groupes: 100, lignes: 2000, perso: 500, nom: 200, note: 500, description: 2000 };

const refDeLigne = (l) => l.ref || { source: 'bibliotheque', id: l.article_id };

// Nom du fichier envoyé : « modele-<nom sans accents ni espaces>.txt » (.txt : le menu Partager d'Android refuse un .json, testé sur le realme).
export function nomFichierModele(nom) {
  const slug = String(nom).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/g, '');
  return 'modele-' + (slug || 'sans-nom') + '.txt';
}

// Fabrique le texte d'un modèle (de référence ou personnel). Pas de photos, pas d'inventaire, pas de nom d'expéditeur.
export function exporterModele(etat, modele, { bibliothequeVersion = null } = {}) {
  const persos = new Map();
  const groupes = [...modele.groupes].sort((a, b) => (a.ordre || 0) - (b.ordre || 0)).map((g) => ({
    nom: g.nom, ordre: g.ordre || 0,
    lignes: g.lignes.map((l) => {
      const ref = refDeLigne(l);
      if (ref.source === 'perso') {
        const p = etat.lire('articles_perso', ref.id);
        if (!p) throw new Error('Article personnel introuvable : ' + ref.id);
        persos.set(p.id, { id: p.id, nom: p.nom, categorie: p.categorie, type: p.type, unite: p.unite, description: p.description || null, ...(p.variante_de ? { variante_de: p.variante_de } : p.famille ? { famille: p.famille } : {}) });
      }
      return { article: { source: ref.source, id: ref.id }, quantite: l.quantite, statut: l.statut, note: l.note || null };
    }),
  }));
  const objet = {
    format: FORMAT_MODELE, schema_version: SCHEMA_VERSION, bibliotheque_version: bibliothequeVersion,
    modele: { nom: modele.nom, sport_id: modele.sport_id || null, description: modele.description || '', groupes },
    articles_perso: [...persos.values()],
  };
  return JSON.stringify(objet);
}

const chaine = (v, max, obligatoire = false) => typeof v === 'string' && v.length <= max && (!obligatoire || v.trim() !== '');

// Analyse sans rien écrire. Retourne { ok:true, apercu, plan } ou un refus clair.
export function analyserImport(texte, etat, { sports = [] } = {}) {
  if (typeof texte !== 'string' || !texte.trim()) return refus('FICHIER_VIDE', 'Le fichier est vide.');
  if (taille(texte) > TAILLE_MAX_MODELE) return refus('TROP_GROS', 'Le fichier dépasse 1 Mo : import refusé.');
  let o;
  try { o = JSON.parse(texte); } catch (e) { return refus('JSON_INVALIDE', 'Ce fichier n\'est pas lisible.'); }
  if (!o || typeof o !== 'object' || o.format !== FORMAT_MODELE) return refus('FORMAT_INCONNU', 'Ce fichier n\'est pas un modèle #LOGISTICIEN.');
  if (!Number.isInteger(o.schema_version)) return refus('VERSION_INVALIDE', 'Version du schéma illisible.');
  if (o.schema_version > SCHEMA_VERSION) return refus('VERSION_TROP_RECENTE', 'Ce modèle vient d\'une version plus récente de l\'application : mets-la à jour d\'abord.');
  const m = o.modele;
  if (!m || typeof m !== 'object' || !chaine(m.nom, MAX.nom, true) || !Array.isArray(m.groupes)) return refus('STRUCTURE_INVALIDE', 'Le modèle est incomplet ou illisible.');
  if (m.description !== undefined && m.description !== null && !chaine(m.description, MAX.description)) return refus('STRUCTURE_INVALIDE', 'Description du modèle invalide.');
  if (m.groupes.length > MAX.groupes) return refus('STRUCTURE_INVALIDE', 'Trop de groupes dans le modèle.');
  const persosFichier = o.articles_perso === undefined ? [] : o.articles_perso;
  if (!Array.isArray(persosFichier) || persosFichier.length > MAX.perso) return refus('STRUCTURE_INVALIDE', 'Liste d\'articles personnels invalide.');

  // Articles personnels embarqués
  const persoParId = new Map();
  for (const p of persosFichier) {
    if (!p || typeof p.id !== 'string' || !chaine(p.nom, MAX.nom, true) || !chaine(p.categorie, MAX.nom, true) || !TYPES.includes(p.type) || !chaine(p.unite, 50, true)
      || (p.description != null && !chaine(p.description, MAX.description))
      || (p.famille != null && !familleValide(p.famille))) return refus('STRUCTURE_INVALIDE', 'Un article personnel du fichier est invalide.');
    if (persoParId.has(p.id)) return refus('STRUCTURE_INVALIDE', 'Article personnel en double dans le fichier.');
    if (p.variante_de != null) { // variante : doit dériver d'un article de la bibliothèque connu ici, avec le même type et la même unité
      const lib = typeof p.variante_de === 'string' ? etat.bib.get(p.variante_de) : null;
      if (typeof p.variante_de !== 'string') return refus('STRUCTURE_INVALIDE', 'Un article personnel du fichier est invalide.');
      if (!lib || lib.retire || lib.peut_etre_contenant) return refus('ARTICLES_MANQUANTS', `Import refusé : l'article de la bibliothèque « ${p.variante_de} » (dont dérive « ${p.nom} ») est inconnu de cette application (mise à jour nécessaire).`, { manquants: [p.variante_de] });
      if (lib.type !== p.type || norm(lib.unite) !== norm(p.unite)) return refus('STRUCTURE_INVALIDE', 'Un article personnel du fichier est invalide.');
    }
    persoParId.set(p.id, p);
  }

  // Groupes et lignes
  let nbLignes = 0;
  const manquants = [];
  const groupes = [];
  for (const g of m.groupes) {
    if (!g || !chaine(g.nom, MAX.nom, true) || !Array.isArray(g.lignes)) return refus('STRUCTURE_INVALIDE', 'Un groupe du modèle est invalide.');
    const lignes = [];
    for (const l of g.lignes) {
      nbLignes++;
      if (nbLignes > MAX.lignes) return refus('STRUCTURE_INVALIDE', 'Trop de lignes dans le modèle.');
      if (!l || !l.article || typeof l.article.id !== 'string' || !['bibliotheque', 'perso'].includes(l.article.source)) return refus('STRUCTURE_INVALIDE', 'Une ligne du modèle est invalide.');
      if (!Number.isInteger(l.quantite) || l.quantite < 1 || l.quantite > 100000) return refus('STRUCTURE_INVALIDE', 'Une quantité du modèle est invalide (entier ≥ 1 attendu).');
      if (!STATUTS.includes(l.statut)) return refus('STRUCTURE_INVALIDE', 'Un statut du modèle est invalide.');
      if (l.note != null && !chaine(l.note, MAX.note)) return refus('STRUCTURE_INVALIDE', 'Une note du modèle est invalide.');
      if (l.article.source === 'bibliotheque' && !etat.bib.has(l.article.id)) manquants.push(l.article.id);
      if (l.article.source === 'perso' && !persoParId.has(l.article.id)) return refus('STRUCTURE_INVALIDE', 'Une ligne renvoie à un article personnel absent du fichier.');
      lignes.push({ article: { source: l.article.source, id: l.article.id }, quantite: l.quantite, statut: l.statut, note: l.note || null });
    }
    groupes.push({ nom: g.nom.trim(), ordre: Number.isFinite(g.ordre) ? g.ordre : groupes.length + 1, lignes });
  }
  if (manquants.length) {
    const uniques = [...new Set(manquants)];
    return refus('ARTICLES_MANQUANTS', `Import refusé : ${uniques.length} article(s) de la bibliothèque sont inconnus de cette application (mise à jour nécessaire) : ${uniques.slice(0, 20).join(', ')}${uniques.length > 20 ? '…' : ''}.`, { manquants: uniques });
  }

  // Un modèle importé doit pouvoir être modifié ensuite sans refus : un seul groupe « Hors groupe de matériel » (repéré par son nom),
  // aucun nom de groupe en double (les doublons sont numérotés « (2) », « (3) »…).
  const nomsPris = new Set(); let horsVu = false; let renommes = 0;
  for (const g of groupes) {
    if (!horsVu && norm(g.nom) === norm(NOM_HORS_GROUPE)) { g.nom = NOM_HORS_GROUPE; g.hors_groupe = true; horsVu = true; nomsPris.add(norm(g.nom)); continue; }
    const base = g.nom; let k = 2;
    while (nomsPris.has(norm(g.nom))) { g.nom = `${base} (${k})`; k++; }
    if (g.nom !== base) renommes++;
    nomsPris.add(norm(g.nom));
  }

  // Réutilisation ou création des articles personnels (nom, type, unité identiques)
  const correspondance = new Map(); // id du fichier -> ref locale
  const crees = []; const reutilises = [];
  const dejaPersos = etat.lister('articles_perso');
  const biblio = [...etat.bib.values()].filter((a) => !a.retire);
  for (const p of persosFichier) {
    const cle = (a) => norm(a.nom) === norm(p.nom) && a.type === p.type && norm(a.unite) === norm(p.unite);
    const loc = dejaPersos.find(cle);
    const bib = loc ? null : biblio.find(cle);
    if (loc) { correspondance.set(p.id, { source: 'perso', id: loc.id }); reutilises.push(p.nom); }
    else if (bib) { correspondance.set(p.id, { source: 'bibliotheque', id: bib.id }); reutilises.push(p.nom); }
    else { crees.push(p); }
  }

  // Nom unique parmi « Mes modèles » : suffixe (2), (3)…
  const existants = new Set(etat.lister('modeles_perso').map((x) => norm(x.nom)));
  const nomImporte = m.nom.trim();
  let nomFinal = nomImporte; let k = 2;
  while (existants.has(norm(nomFinal))) { nomFinal = `${nomImporte} (${k})`; k++; }

  // Nombre réel d'articles, même calcul que la fiche (4g-0.36) : un article personnel du fichier n'existe pas encore ici, son unité vient du fichier.
  const unites = new Map(persosFichier.map((p) => [p.id, p.unite]));
  const nbArticles = groupes.reduce((n, g) => n + g.lignes.reduce((s, l) => {
    const unite = l.article.source === 'perso' ? unites.get(l.article.id) : etat.article(l.article).unite;
    return s + poidsArticles(unite, l.quantite);
  }, 0), 0);

  const avertissements = [];
  let sport = m.sport_id;
  if (sport !== null && sport !== undefined && !sports.some((s) => s.id === sport)) { avertissements.push('Sport inconnu dans cette application : « Autre / multisports » est utilisé.'); sport = 'multisports'; }
  else if ((sport === null || sport === undefined) && sports.some((s) => s.id === 'multisports')) { avertissements.push('Aucun sport indiqué dans le fichier : « Autre / multisports » est utilisé.'); sport = 'multisports'; }
  if (renommes) avertissements.push(renommes === 1 ? 'Un groupe portait le même nom qu\'un autre : il a été numéroté.' : renommes + ' groupes portaient le même nom qu\'un autre : ils ont été numérotés.');
  if (o.bibliotheque_version && etat.versionBibliotheque && o.bibliotheque_version !== etat.versionBibliotheque) avertissements.push('Le modèle vient d\'une autre version de la bibliothèque ; tous ses articles existent ici.');
  return { ok: true,
    apercu: { nom_importe: nomImporte, nom_final: nomFinal, sport_id: sport || null, nb_groupes: groupes.length, nb_lignes: nbLignes, nb_articles: nbArticles, articles_perso_crees: crees.map((p) => p.nom), articles_perso_reutilises: reutilises, avertissements },
    plan: { nom: nomFinal, sport_id: sport || null, description: m.description || '', groupes, crees, correspondance } };
}

// Import réel : réanalyse le texte (au cas où l'état aurait changé) puis crée UNE copie indépendante.
export function importerModele(etat, texte, { sports = [], recuLe } = {}) {
  if (!etat.profilId) throw new Error('Aucun profil actif');
  const a = analyserImport(texte, etat, { sports });
  if (!a.ok) return a;
  const { plan } = a;
  const tx = new Tx(etat);
  const corr = new Map(plan.correspondance);
  for (const p of plan.crees) {
    const id = nouvelId();
    tx.put('articles_perso', { id, profil_id: etat.profilId, nom: p.nom.trim(), categorie: p.categorie, type: p.type, unite: p.unite, description: p.description || null, ...(p.variante_de ? { variante_de: p.variante_de } : p.famille ? { famille: p.famille } : {}) });
    // Comme à la création d'un article perso : une ligne d'inventaire (stock « Non renseigné »), sinon l'article resterait invisible et non supprimable.
    tx.put('inventaire_articles', { id: nouvelId(), profil_id: etat.profilId, ref: { source: 'perso', id }, stock_reel: null, stock_souhaite: null });
    corr.set(p.id, { source: 'perso', id });
  }
  const date = recuLe || maintenant();
  const groupes = plan.groupes.map((g) => ({
    id: nouvelId(), nom: g.nom, ordre: g.ordre, ...(g.hors_groupe ? { hors_groupe: true } : {}),
    lignes: g.lignes.map((l) => ({ id: nouvelId(), ref: l.article.source === 'perso' ? corr.get(l.article.id) : { source: 'bibliotheque', id: l.article.id }, quantite: l.quantite, statut: l.statut, note: l.note })),
  }));
  // Dernier garde-fou : le modèle importé doit passer exactement les mêmes contrôles qu'un modèle modifié à la main.
  const v = validerModele(tx, { id: 'import', nom: plan.nom, sport_id: plan.sport_id, description: plan.description, groupes }, { sports });
  if (!v.ok) return refus('STRUCTURE_INVALIDE', 'Import refusé : ' + v.message);
  const modele = tx.put('modeles_perso', { id: nouvelId(), profil_id: etat.profilId, nom: plan.nom, sport_id: plan.sport_id, description: plan.description, favori: false, origine: 'importe', groupes, cree_le: date, modifie_le: date, dernier_usage: null, recu_le: date });
  return { ok: true, changements: tx.changements(), modele_id: modele.id, apercu: a.apercu };
}
