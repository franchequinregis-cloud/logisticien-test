// Constantes communes de l'étape 1c.
export const SCHEMA_VERSION = 1;
export const VERSION_SAUVEGARDE = 2;                     // 2 = avec les documents (4g-2) ; la version 1 reste lisible
export const TAILLE_MAX_DOCUMENT = 10 * 1024 * 1024;     // 10 Mo par fichier (validé le 22/12)
export const TAILLE_MAX_DOCUMENTS_PROFIL = 15 * 1024 * 1024; // 15 Mo par profil (validé le 22/12)
export const FORMAT_SAUVEGARDE = 'logisticien-sauvegarde';
export const FORMAT_MODELE = 'logisticien-modele';
export const TAILLE_MAX_MODELE = 1024 * 1024;            // 1 Mo (schéma §5)
export const TAILLE_MAX_SAUVEGARDE = 50 * 1024 * 1024;   // garde-fou, sans photos en V1
export const JOURS_RAPPEL_SAUVEGARDE = 30;               // validé le 28/11
export const SAUVEGARDES_AUTO_GARDEES = 3;
