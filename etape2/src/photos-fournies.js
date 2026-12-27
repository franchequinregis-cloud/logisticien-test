// Photos fournies par l'application pour un événement (4g-0.37). L'événement garde le NOM de l'image (photo_fournie), jamais une copie :
// ni le quota de 15 Mo ni la sauvegarde ne grossissent. Fichiers : images/evt/<nom>.jpg (4:3, 960 × 720).
export const PHOTO_PAR_DEFAUT = 'generique';
const PAR_SPORT = {
  'velo-route': ['velo-1', 'velo-2'],
  'ski-fond-skate': ['ski-de-fond-skate-1', 'ski-de-fond-skate-2'],
  'ski-fond-classic': ['ski-de-fond-classic-1', 'ski-de-fond-classic-2'],
  biathlon: ['biathlon-1', 'biathlon-2'],
  'ski-roues-skate': ['ski-roues-skate-1', 'ski-roues-skate-2'],
  'ski-roues-classic': ['ski-roues-classic-1', 'ski-roues-classic-2'],
  football: ['football-1', 'football-2'],
  trail: ['trail-1', 'trail-2'],
  multisports: [PHOTO_PAR_DEFAUT],
  sejour: ['vacances-1', 'vacances-2', 'vacances-3'],
};
const NOMS = new Set(Object.values(PAR_SPORT).flat());
export const estPhotoFournie = (nom) => NOMS.has(nom);
export const adressePhotoFournie = (nom) => './images/evt/' + nom + '.jpg';
// Photos de tous les sports cochés (décision du 27/12), dans l'ordre des sports.
export const photosDesSports = (sport_ids) => sport_ids.flatMap((id) => PAR_SPORT[id] || []);
