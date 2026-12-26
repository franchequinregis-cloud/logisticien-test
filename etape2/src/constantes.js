// Constantes communes de l'étape 1c.
export const SCHEMA_VERSION = 1;
export const VERSION_SAUVEGARDE = 6;                     // 6 = photos des modèles (4g-0.24) ; 5 = événements ; 4 = variantes ; 3 = contenants ; 2 = documents ; 1 à 5 restent lisibles
export const TAILLE_MAX_DOCUMENT = 10 * 1024 * 1024;     // 10 Mo par fichier (validé le 22/12)
export const TAILLE_MAX_DOCUMENTS_PROFIL = 15 * 1024 * 1024; // 15 Mo par profil (validé le 22/12)
export const TAILLE_MAX_PHOTO = 500 * 1024;              // 500 Ko par photo, après réduction
export const TAILLE_MAX_PHOTOS_PROFIL = 15 * 1024 * 1024; // 15 Mo de photos par profil (garde la sauvegarde restaurable)
export const FORMAT_SAUVEGARDE = 'logisticien-sauvegarde';
export const FORMAT_MODELE = 'logisticien-modele';
export const TAILLE_MAX_MODELE = 1024 * 1024;            // 1 Mo (schéma §5)
export const TAILLE_MAX_SAUVEGARDE = 50 * 1024 * 1024;   // garde-fou : documents (15 Mo) + photos (15 Mo) en base64 restent en dessous
export const JOURS_RAPPEL_SAUVEGARDE = 30;               // validé le 28/11
export const SAUVEGARDES_AUTO_GARDEES = 3;
