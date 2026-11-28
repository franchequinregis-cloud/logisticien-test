import { test, vrai, egal } from './harnais.js';
import { bibliotheque, modelesReference, sports } from './donnees.js';

const ids = new Set(bibliotheque.articles.map((a) => a.id));
const CATEGORIES = ['Documents et papiers', 'Logistique et électronique', 'Vêtements civils', 'Tenues et textiles techniques',
  'Matériel principal et équipement spécifique', 'Accessoires, pièces de rechange et consommables', 'Nutrition et hydratation', 'Soins et hygiène', 'Sacs et contenants'];

test('bibliothèque : 478 articles, identifiants uniques, version indiquée', () => {
  egal(bibliotheque.articles.length, 478); egal(ids.size, 478);
  vrai(/^\d{4}-\d{2}-\d{2}\.\d+$/.test(bibliotheque.version));
});
test('bibliothèque : champs obligatoires et valeurs permises', () => {
  const cats = new Set(bibliotheque.articles.map((a) => a.categorie));
  egal([...cats].sort(), CATEGORIES.slice().sort());
  for (const a of bibliotheque.articles) {
    vrai(a.nom && a.nom.trim() === a.nom, 'nom ' + a.id);
    vrai(['Réutilisable', 'Consommable'].includes(a.type), 'type ' + a.id);
    vrai(['unité', 'paire', 'g', 'ml', 'L'].includes(a.unite), 'unité ' + a.id);
    vrai(typeof a.peut_etre_contenant === 'boolean' && a.retire === false, 'booléens ' + a.id);
  }
});
test('bibliothèque : les 8 fiches créées, TEX-017 renommée', () => {
  const nom = (id) => bibliotheque.articles.find((a) => a.id === id).nom;
  egal(['MAT-071', 'TEX-057', 'MAT-072', 'MAT-073', 'TEX-058', 'TEX-059', 'SOI-053', 'NUT-030'].every((i) => ids.has(i)), true);
  egal(nom('TEX-017'), 'Veste de survêtement'); egal(nom('TEX-057'), 'Pantalon de survêtement');
});
test('bibliothèque : les 20 articles corrigés par Régis sont en « unité »', () => {
  const u = (id) => bibliotheque.articles.find((a) => a.id === id).unite;
  for (const id of 'ACC-036 ACC-065 ACC-066 ACC-078 ACC-079 ACC-100 SOI-001 SOI-003 SOI-004 SOI-005 SOI-006 SOI-007 SOI-009 SOI-010 SOI-015 SOI-029 SOI-031 SOI-032 SOI-033 SOI-036'.split(' ')) egal(u(id), 'unité', id);
});
test('bibliothèque : seuls les articles « Sacs et contenants » et 4 exceptions peuvent être des contenants', () => {
  const c = bibliotheque.articles.filter((a) => a.peut_etre_contenant).map((a) => a.id);
  egal(c.length, 40);
  vrai(c.every((id) => id.startsWith('SAC-') || ['MAT-036', 'MAT-038', 'NUT-006', 'NUT-027'].includes(id)));
});
test('modèles de référence : 14 modèles, noms et identifiants uniques', () => {
  const m = modelesReference.modeles;
  egal(m.length, 14); egal(new Set(m.map((x) => x.id)).size, 14); egal(new Set(m.map((x) => x.nom)).size, 14);
  const attendus = ['Vélo de route', 'Ski de fond Skate', 'Ski de fond Classic', 'Biathlon hivernal', "Biathlon d'été", 'Ski roues Skate', 'Ski roues Classic', 'Football', 'Trail / Ultra-trail', "Vacances d'été", "Vacances d'hiver", 'Séjour polyvalent', 'Séjour polyvalent week-end', 'Week-end à la neige'];
  egal(m.map((x) => x.nom).sort(), attendus.slice().sort());
});
test('modèles de référence : chaque ligne référence un article existant, quantité entière ≥ 1, statut valide', () => {
  let lignes = 0; const idsLignes = new Set();
  for (const m of modelesReference.modeles) for (const g of m.groupes) for (const l of g.lignes) {
    lignes++;
    vrai(ids.has(l.article_id), m.nom + ' : article inconnu ' + l.article_id);
    vrai(Number.isInteger(l.quantite) && l.quantite >= 1, m.nom + ' : quantité ' + l.article_id);
    vrai(['Indispensable', 'Facultatif'].includes(l.statut), m.nom + ' : statut');
    vrai(!idsLignes.has(l.id), 'identifiant de ligne dupliqué ' + l.id); idsLignes.add(l.id);
  }
  egal(lignes, 1355);
});
test('modèles de référence : chaque modèle a un sport connu, des groupes ordonnés et aucun groupe vide', () => {
  const sp = new Set(sports.sports.map((s) => s.id));
  for (const m of modelesReference.modeles) {
    vrai(sp.has(m.sport_id), m.nom + ' : sport ' + m.sport_id);
    egal(m.groupes.map((g) => g.ordre), m.groupes.map((_, i) => i + 1), m.nom);
    vrai(m.groupes.every((g) => g.lignes.length > 0), m.nom + ' : groupe vide');
  }
});
test('modèles de référence : le biathlon d\'été utilise les ski-roues, le biathlon hivernal les skis', () => {
  const ids = (id) => modelesReference.modeles.find((m) => m.id === id).groupes.flatMap((g) => g.lignes.map((l) => l.article_id));
  vrai(ids('ref-biathlon-ete').includes('MAT-019') && !ids('ref-biathlon-ete').includes('MAT-013'));
  vrai(ids('ref-biathlon-hivernal').includes('MAT-013') && !ids('ref-biathlon-hivernal').includes('MAT-019'));
  vrai(ids('ref-biathlon-ete').includes('MAT-071') && ids('ref-biathlon-hivernal').includes('MAT-071'));
});
test('modèles de référence : les lignes répétées d\'un même article portent une note', () => {
  for (const m of modelesReference.modeles) {
    const vus = new Map();
    for (const g of m.groupes) for (const l of g.lignes) {
      if (vus.has(l.article_id)) vrai(l.note, m.nom + ' : ligne répétée sans note ' + l.article_id);
      vus.set(l.article_id, true);
    }
  }
});
test('sports : 10 entrées dont « Autre / multisports », une seule famille séjour', () => {
  egal(sports.sports.length, 10); vrai(sports.sports.some((s) => s.id === 'multisports')); egal(sports.sports.filter((s) => s.famille === 'sejour').length, 1);
});

test('modèle Trail : les doublons de fond ont été fusionnés (une seule ligne pour TEX-008, TEX-014, TEX-043)', () => {
  const lignes = modelesReference.modeles.find((m) => m.id === 'ref-trail').groupes.flatMap((g) => g.lignes);
  for (const id of ['TEX-008', 'TEX-014', 'TEX-043']) egal(lignes.filter((l) => l.article_id === id).length, 1, id);
  egal(lignes.filter((l) => l.article_id === 'ELE-026').length, 2, 'lampe frontale principale et de secours : voulu');
});
