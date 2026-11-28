// Constantes communes de l'étape 1c.
export const SCHEMA_VERSION = 1;
export const FORMAT_SAUVEGARDE = 'logisticien-sauvegarde';
export const FORMAT_MODELE = 'logisticien-modele';
export const TAILLE_MAX_MODELE = 1024 * 1024;            // 1 Mo (schéma §5)
export const TAILLE_MAX_SAUVEGARDE = 50 * 1024 * 1024;   // garde-fou, sans photos en V1
export const JOURS_RAPPEL_SAUVEGARDE = 30;               // validé le 28/11
export const SAUVEGARDES_AUTO_GARDEES = 3;
