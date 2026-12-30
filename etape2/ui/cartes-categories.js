// En-tête d'une carte repliable de l'Inventaire (lot E1) : image de la catégorie, nom, nombre.
// Les parenthèses restent dans le texte (lecteurs d'écran, tests) mais ne sont pas affichées.
const IMAGES_CATEGORIE = {
  'Documents et papiers': 'documents', 'Logistique et électronique': 'logistique', 'Vêtements civils': 'civil', 'Tenues et textiles techniques': 'technique',
  'Matériel principal et équipement spécifique': 'materiel', 'Accessoires, pièces de rechange et consommables': 'accessoires',
  'Nutrition et hydratation': 'nutrition', 'Soins et hygiène': 'soins', 'Sacs et contenants': 'contenants',
};
export const adresseImageCategorie = (nom) => (IMAGES_CATEGORIE[nom] ? 'images/cat/' + IMAGES_CATEGORIE[nom] + '.png' : null);
// `image` (4g-0.62) : adresse d'une image propre à la carte (dessin d'un type de contenant), sinon celle de la catégorie si `avecImage`.
export function titreCategorie(el, nom, nombre, avecImage, image = null) {
  const src = image || (avecImage ? adresseImageCategorie(nom) : null);
  return el('summary', {},
    src ? el('img', { class: 'cat-img', src, alt: '' }) : null,
    el('span', { class: 'cat-nom' }, nom),
    el('span', { class: 'cat-nb' }, el('span', { class: 'cache' }, ' ('), String(nombre), el('span', { class: 'cache' }, ')')));
}
