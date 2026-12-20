// Feuille imprimable d'une check-list (étape 4f) : lecture seule, une case vide par ligne (la quantité est écrite, jamais dupliquée en cases),
// groupée par contenant du premier niveau (avec ses sous-contenants décalés dessous), puis « Hors contenant » par groupe de matériel.
// Un contenant du premier niveau porte une case « chargé » ; un sous-contenant, une case « présent dans son parent ». Rien n'est stocké.
import { preparationAffichable } from './preparation.js';
import { checklistDeEvenement } from './evenements.js';
import { formaterQuantite } from './inventaire-vue.js';

const UNITES_MESURE = new Set(['g', 'ml', 'L']);
// Quantité écrite sur la feuille : au-delà de 1, ou toujours pour une unité de mesure (200 g, même à 1) ; rien pour une unité seule.
export function texteQuantiteFeuille(l) {
  return (l.quantite > 1 || UNITES_MESURE.has(l.unite)) ? formaterQuantite(l.quantite, l.unite || 'unité') : null;
}
// Seuil au-delà duquel un contenant du premier niveau n'est plus gardé d'un bloc sur une même page (économie de papier) : il peut alors se couper.
export const SEUIL_INSECABLE_LIGNES = 24;
const ligneFeuille = (l) => ({ nom: l.nom, quantite: texteQuantiteFeuille(l), variante_de: l.est_variante ? l.generique_nom : null, note: l.note || null });
// `photos` : image facultative par contenant (identifiant de contenant -> source de l'image). Emplacement prévu pour la future fonction photos : sans photo, la feuille est identique.
function noeud(n, niveau, parentNom, photos) {
  const sous = n.sous.map((s) => noeud(s, niveau + 1, n.nom, photos));
  const nb = 1 + n.lignes.length + sous.reduce((t, s) => t + s.nb_lignes, 0);
  return { nom: n.nom, contenant_id: n.contenant_id, niveau, case: niveau === 0 ? 'charge' : 'present', parent_nom: parentNom, photo: photos[n.contenant_id] || null,
    lignes: n.lignes.map(ligneFeuille), sous, vide: n.lignes.length === 0 && n.sous.length === 0, nb_lignes: nb,
    // un sous-contenant reste toujours d'un bloc ; un contenant du premier niveau seulement s'il est court
    insecable: niveau > 0 || nb <= SEUIL_INSECABLE_LIGNES };
}
export function feuilleChecklist(vue, evenement_id, { photos = {} } = {}) {
  const cl = checklistDeEvenement(vue, evenement_id);
  if (!cl) return { contenants: [], hors: [], hors_lignes: [], hors_insecable: true, vide: true };
  const prep = preparationAffichable(vue, cl.id);
  const contenants = prep.contenants.map((n) => noeud(n, 0, null, photos));
  const hors = prep.hors.map((g) => ({ nom: g.nom, hors_groupe: g.hors_groupe, lignes: g.lignes.map(ligneFeuille) }));
  // « Hors contenant » s'imprime à plat, sans titre de groupe : chaque article est à charger individuellement (même niveau que les contenants).
  const hors_lignes = hors.flatMap((g) => g.lignes);
  return { contenants, hors, hors_lignes, hors_insecable: hors_lignes.length <= SEUIL_INSECABLE_LIGNES, vide: contenants.length === 0 && hors.length === 0 };
}
