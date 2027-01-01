// Page « Aide » (Menu et bouton « ? ») : grands principes, guide replié, puis recherche et fiches rangées sous leur rubrique (4g-0.89).
import { norm } from '../src/inventaire-vue.js';
import { champRecherche } from './champs.js';

// Aide, seconde partie (4g-0.88) : textes de LOGISTICIEN_Aide_boutons_textes_2026-12-31.md, repris tels quels.
// « mots » : synonymes pour la recherche, jamais affichés. Dans un texte, **…** met le passage en gras.
export const PRINCIPES = { titre: `Les grands principes`, mots: `principe, fonctionnement, début, comprendre, bibliothèque, inventaire, modèle, groupe, contenant, sac, données, confidentialité`, points: [
  { t: `**La Bibliothèque** est le catalogue fourni. **L'Inventaire** est ton matériel à toi.` },
  { t: `**Un événement** (compétition, stage, vacances) porte une **check-list** : tout ce qu'il te faut.` },
  { t: `**Une préparation se fait en trois temps** : composer la check-list, ranger dans les contenants, charger le véhicule. Au retour, tu clôtures.` },
  { t: `**Un contenant** est un vrai objet : sac, valise, trousse. **Un groupe** sert seulement à classer une liste (Vêtements, Nutrition).` },
  { t: `**Un modèle** garde une liste pour les prochaines fois : c'est lui qui rend la préparation rapide.`, sous: [
    `Les **modèles de référence** sont fournis et ne se modifient pas. Tu peux les copier : la copie est à toi, modifiable.`,
    `**Mes modèles** se créent de zéro, depuis une copie, ou depuis une check-list avec « Enregistrer comme modèle ».`,
    `Tu peux ajouter **plusieurs modèles** à la même check-list. Rien n'est écrasé.`,
    `Changer un modèle ne change pas les check-lists déjà créées.`,
    `Les sacs se choisissent à chaque événement.`] },
  { t: `**Chaque profil** a son inventaire, ses modèles et ses événements.` },
  { t: `**Tes données restent sur cet appareil.** Rien n'est envoyé ailleurs, sauf l'adresse ou le point GPS quand tu localises un événement ou demandes la météo, et ce que tu partages toi-même. Pense à sauvegarder.` },
] };

export const RUBRIQUES = [
  { id: 'r1', titre: `Partout`, fiches: [
    { id: 'accueil-evenements-inventaire-modeles-menu', titre: `Accueil, Événements, Inventaire, Modèles, Menu`, mots: `onglet, navigation, bas`, texte: [
      `La barre du bas. Elle te fait changer de page.`] },
    { id: 'aide', titre: `? (Aide)`, mots: `aide, question, comment`, texte: [
      `En haut, sous ton profil. Ouvre l'aide par-dessus l'écran, sans perdre ta saisie. « ‹ » te ramène au même endroit.`] },
    { id: 'et-retour', titre: `‹ et « Retour »`, mots: `flèche, précédent, sortir`, texte: [
      `Revient à l'écran d'avant.`] },
    { id: 'valider-annuler', titre: `Valider / Annuler`, mots: `enregistrer, abandon, quitter`, texte: [
      `« Valider » enregistre. « Annuler » abandonne ; s'il y a des changements, l'application peut te demander confirmation.`] },
    { id: 'et', titre: `− et +`, mots: `quantité, nombre, plus, moins`, texte: [
      `Diminue ou augmente une quantité.`] },
    { id: 'signe', titre: `ⓘ`, mots: `information, explication`, texte: [
      `Affiche l'explication de la rubrique. Touche à nouveau pour la cacher.`] },
    { id: 'dans-une-recherche', titre: `× (dans une recherche)`, mots: `vider, recherche, croix`, texte: [
      `Efface ce que tu as tapé.`] },
    { id: 'tout-deplier-tout-replier', titre: `Tout déplier / Tout replier`, mots: `ouvrir, fermer`, texte: [
      `Ouvre ou ferme tous les groupes ou contenants d'un coup.`] },
    { id: 'ajouter-une-photo-gerer-la-photo', titre: `Ajouter une photo / Gérer la photo`, mots: `image, appareil, galerie, illustration, cadrer, zoom`, texte: [
      `Possible sur un contenant, une variante, un événement ou un modèle à toi : 15 Mo de photos au total par profil. « Prendre une photo », « Choisir une image » ou « Retirer la photo ». Pour un événement, des images sont aussi fournies.`,
      `Ensuite, « Cadrer la photo » : fais glisser, règle le zoom, puis « Valider ». Seul le cadre est gardé.`,
      `Si l'appareil photo est bloqué, autorise-le pour ton navigateur dans les réglages du téléphone.`] },
  ] },
  { id: 'r2', titre: `Premier lancement`, fiches: [
    { id: 'creer-le-profil', titre: `Créer le profil`, mots: `bienvenue, commencer, démarrer`, texte: [
      `Au premier lancement : ton prénom ou un nom de profil.`] },
    { id: 'qui-utilise-l-application', titre: `Qui utilise l'application ?`, mots: `choisir un profil, utilisateur`, texte: [
      `Quand l'application te le demande, touche ton nom. Tu peux aussi créer un nouveau profil ici.`] },
  ] },
  { id: 'r3', titre: `Accueil`, fiches: [
    { id: 'creer-un-evenement', titre: `+ Créer un événement`, mots: `nouveau, compétition, stage, vacances, valise, voyage`, texte: [
      `Sur l'Accueil et la page Événements. Nom, date, un ou plusieurs sports. Le reste est facultatif : heures, lieu, participants, photo.`,
      `Pour un événement de nuit, mets la date de fin au lendemain.`] },
    { id: 'ouvrir-la-preparation', titre: `Ouvrir la préparation ›`, mots: `continuer, préparer`, texte: [
      `Va droit à la check-list du prochain événement.`] },
    { id: 'tous-les-evenements', titre: `Tous les événements`, mots: `liste, agenda`, texte: [
      `Apparaît quand plus de trois événements suivent le prochain. Ouvre la liste complète.`] },
  ] },
  { id: 'r4', titre: `Inventaire : les articles`, fiches: [
    { id: 'articles-contenants', titre: `Articles / Contenants`, mots: `matériel, stock, sac`, texte: [
      `Les deux côtés de ton inventaire : tes articles, et les sacs qui les transportent.`] },
    { id: 'ajouter-depuis-la-bibliotheque', titre: `Ajouter depuis la bibliothèque`, mots: `nouveau matériel, catalogue, sélectionner, terminer`, texte: [
      `Touche « Sélectionner » sur chaque article voulu, puis « Terminer ». Indique les quantités, puis « Valider ». Rien n'est ajouté avant.`] },
    { id: 'personnaliser-et-creer-une-variante', titre: `Personnaliser et Créer une variante`, mots: `marque, modèle précis, doublon, deux paires`, texte: [
      `Une variante, c'est ta marque ou ton modèle précis (deux paires de « Skis de fond Skate »). « Personnaliser » pendant l'ajout, « Créer une variante » sur un article déjà dans l'inventaire. Donne un nom différent.`,
      `La variante garde la catégorie, le type et l'unité d'origine, et elle a son propre stock. Les stocks de deux variantes ne s'additionnent pas. Les variantes se créent dans l'Inventaire, pas depuis la check-list. Pas de variante pour un sac : chaque contenant a sa propre fiche.`] },
    { id: 'modifier-la-selection-retirer-de-la-selection', titre: `Modifier la sélection / Retirer de la sélection`, mots: `retour, changer, enlever`, texte: [
      `Pendant l'ajout, revient au choix des articles, ou enlève un article de ta sélection.`] },
    { id: 'creer-un-article-perso', titre: `Créer un article perso`, mots: `introuvable, manquant, nouveau`, texte: [
      `Pour un article absent de la bibliothèque. Puis « Créer l'article ».`] },
    { id: 'modifier-sur-un-article', titre: `Modifier (sur un article)`, mots: `quantité, stock, cassé, perdu, en réparation`, texte: [
      `Change le « Stock réel » (ce que tu possèdes) et le « Stock souhaité » (sert seulement à la liste « Articles à acheter »).`,
      `Article cassé ou perdu : corrige ton stock ici, l'application ne suit pas l'état du matériel.`] },
    { id: 'non-renseigne', titre: `Non renseigné`, mots: `inconnu, vide, sans stock`, texte: [
      `Laisse le stock non compté. Ce n'est pas « illimité » : l'application ne contrôle alors rien pour cet article.`] },
    { id: 'reutilisable-consommable', titre: `Réutilisable / Consommable`, mots: `type, nutrition, gel, consommé`, texte: [
      `Réutilisable : il revient avec toi. Consommable : il peut être consommé et déduit à la clôture.`] },
    { id: 'retirer-de-l-inventaire-supprimer-l-article', titre: `Retirer de l'inventaire / Supprimer l'article`, mots: `effacer, enlever`, texte: [
      `Enlève l'article de ton inventaire (« Supprimer » pour un article perso). Impossible s'il est utilisé dans une check-list ou un modèle : son type et son unité ne changent plus non plus.`] },
    { id: 'icone-choisir-changer-sans-icone', titre: `Icône (« Choisir », « Changer », « Sans icône »)`, mots: `dessin, pictogramme, image`, texte: [
      `Choisis le dessin qui représente un de tes articles. « Voir toutes les icônes » ouvre la liste complète.`] },
  ] },
  { id: 'r5', titre: `Inventaire : les contenants`, fiches: [
    { id: 'ajouter-un-contenant-inventaire', titre: `Ajouter un contenant (Inventaire)`, mots: `sac, valise, trousse, housse, nouveau`, texte: [
      `Crée un sac, une valise, une housse ou une trousse, avec son type. Puis « Créer le contenant ». Deux contenants ne peuvent pas porter le même nom. Ajoute une photo s'ils se ressemblent.`] },
    { id: 'modifier-supprimer-contenant', titre: `Modifier / Supprimer (contenant)`, mots: `sac, renommer, effacer`, texte: [
      `Change sa fiche ou l'efface. Un contenant utilisé dans un événement, même archivé, ne se supprime pas : supprime d'abord l'événement des Archives.`] },
  ] },
  { id: 'r6', titre: `Modèles`, fiches: [
    { id: 'mes-modeles-modeles-de-reference', titre: `Mes modèles / Modèles de référence`, mots: `liste type, chercher, sport`, texte: [
      `Tes listes à toi d'un côté, les listes fournies de l'autre. La recherche et le filtre « Sport » aident à retrouver un modèle.`] },
    { id: 'recemment-utilises', titre: `Récemment utilisés`, mots: `récents, historique`, texte: [
      `Les cinq derniers modèles ajoutés à une check-list.`] },
    { id: 'nouveau-modele', titre: `Nouveau modèle`, mots: `créer, zéro, copie, dupliquer`, texte: [
      `Un nom et un seul sport ; la description est facultative. Avec « Partir de », tu repars d'un de tes modèles. Puis « Créer le modèle ».`] },
    { id: 'copier-dans-mes-modeles', titre: `Copier dans Mes modèles`, mots: `référence, adapter, copie`, texte: [
      `Sur un modèle de référence. Crée une copie que tu peux modifier. L'original ne change pas.`] },
    { id: 'modifier-modele', titre: `Modifier (modèle)`, mots: `changer, éditer`, texte: [
      `Ouvre le modèle pour le changer. Rien n'est enregistré avant « Valider ».`] },
    { id: 'ajouter-un-article-modele', titre: `Ajouter un article (modèle)`, mots: `matériel, ligne`, texte: [
      `Cherche l'article, touche « Ajouter », puis « Terminé ».`] },
    { id: 'nom-d-une-ligne-modele', titre: `Nom d'une ligne (modèle)`, mots: `obligatoire, facultatif, indispensable, note, enlever`, texte: [
      `Touche-le pour régler la quantité, « Indispensable » ou « Facultatif », la note, le déplacer dans un autre groupe, ou pour « Dupliquer » et « Retirer ».`,
      `Indispensable : coché d'avance quand tu ajoutes le modèle. Facultatif : à cocher si tu le veux. Une fois dans la check-list, tout est à préparer.`] },
    { id: 'nouveau-groupe-ajouter-le-groupe', titre: `Nouveau groupe / Ajouter le groupe`, mots: `catégorie, classer, rubrique`, texte: [
      `Crée un groupe pour classer (Vêtements, Nutrition). Les groupes sont facultatifs.`] },
    { id: 'dupliquer-supprimer-groupe-d-un-modele', titre: `Dupliquer / Supprimer (groupe d'un modèle)`, mots: `copier, effacer`, texte: [
      `Copie le groupe, ou l'efface. S'il contient des articles, l'application demande où les mettre.`] },
    { id: 'signe-2', titre: `⠿`, mots: `ordre, déplacer, glisser, trier`, texte: [
      `Garde le doigt dessus et fais glisser pour changer l'ordre des groupes ou des articles.`] },
    { id: 'deplacer-des-lignes-modele', titre: `Déplacer des lignes (modèle)`, mots: `classer, changer de groupe`, texte: [
      `Coche les articles, choisis un groupe ou « Nouveau groupe… », puis « Déplacer ».`] },
    { id: 'signe-3', titre: `☆ / ★`, mots: `favori, étoile`, texte: [
      `Met un modèle en favori. Les favoris passent en tête de liste.`] },
    { id: 'partager-ce-modele', titre: `Partager ce modèle`, mots: `envoyer, donner, famille, WhatsApp, courriel`, texte: [
      `Envoie le modèle dans un fichier. La photo ne part pas. Sans partage direct, le fichier va dans tes téléchargements.`] },
    { id: 'importer-un-modele-recu', titre: `Importer un modèle reçu`, mots: `recevoir, ouvrir, fichier`, texte: [
      `« Choisir un fichier », puis « Importer dans Mes modèles ». Il ne remplace jamais un modèle existant : il est numéroté.`] },
    { id: 'supprimer-ce-modele', titre: `Supprimer ce modèle`, mots: `effacer, enlever`, texte: [
      `Efface le modèle. Les check-lists déjà créées ne changent pas.`] },
  ] },
  { id: 'r7', titre: `Événements`, fiches: [
    { id: 'a-venir-archives', titre: `À venir / Archives`, mots: `historique, passé`, texte: [
      `Les événements en cours et à venir, ou ceux qui sont terminés ou annulés.`] },
    { id: 'informations-check-lists-documents', titre: `Informations / Check-lists / Documents`, mots: `fiche, liste, papiers`, texte: [
      `Les trois onglets d'un événement.`] },
    { id: 'localiser', titre: `Localiser`, mots: `adresse, lieu, GPS, point GPS, carte, coordonnées, vérifier`, texte: [
      `Cherche l'adresse (ou le lieu) : touche le bon résultat. Il faut une connexion. « Vérifier sur la carte » montre l'endroit trouvé, « Retirer » l'enlève. Sans adresse connue, saisis un point GPS (exemple : 46.95200, 6.31200).`] },
    { id: 'itineraire', titre: `Itinéraire`, mots: `route, trajet`, texte: [
      `Ouvre la carte pour t'y rendre.`] },
    { id: 'actualiser-meteo', titre: `Actualiser (météo)`, mots: `temps, pluie, prévisions`, texte: [
      `Lit la météo du lieu. Il faut une connexion, et la date doit être assez proche.`] },
    { id: 'ajouter-retirer-participants', titre: `Ajouter / Retirer (participants)`, mots: `personnes, équipe, famille`, texte: [
      `Note qui vient.`] },
    { id: 'ajouter-un-pdf-une-image-ou-un-gpx', titre: `Ajouter un PDF, une image ou un GPX`, mots: `convocation, billet, trace, pièce jointe`, texte: [
      `Onglet « Documents ». 10 Mo par fichier, 15 Mo au total par profil. « Voir », « Télécharger » ou « Supprimer » sur chaque document. Un GPX se télécharge puis s'ouvre avec Strava ou Garmin Connect.`] },
    { id: 'modifier-evenement', titre: `Modifier (événement)`, mots: `changer, date`, texte: [
      `Change le nom, les dates, les sports, le lieu, les participants ou la photo.`] },
    { id: 'cloturer-l-evenement', titre: `Clôturer l'événement`, mots: `retour, terminer, consommé, rapporté, fin`, texte: [
      `Au retour, après avoir contrôlé ton matériel. Pour chaque consommable, saisis ce que tu rapportes, puis « Confirmer la clôture ».`,
      `**Attention : « Rapporté » est à 0 au départ.** Si tu ne le remplis pas, tout ce que tu as emporté est déduit de ton stock. Tu ne peux pas rapporter plus que tu n'as emporté, et le stock ne descend jamais sous 0. Stock non renseigné : aucune déduction. L'événement n'est ensuite plus modifiable.`] },
    { id: 'annuler-l-evenement', titre: `Annuler l'événement`, mots: `forfait, abandonner`, texte: [
      `Il n'est plus modifiable, libère son matériel et reste dans les Archives.`] },
    { id: 'creer-un-evenement-a-partir-de-celui-ci', titre: `Créer un événement à partir de celui-ci`, mots: `refaire, copier, dupliquer`, texte: [
      `Sur un événement terminé ou annulé. Reprend la check-list et le rangement ; les coches repartent à zéro.`] },
    { id: 'supprimer-des-archives', titre: `Supprimer des archives`, mots: `effacer, place, ménage`, texte: [
      `Touche les événements, puis « Supprimer » et « Supprimer définitivement ». C'est définitif, documents compris. Ton stock ne change pas. « Sauvegarder ce profil d'abord » fait une copie avant, et « Voir plus » affiche les archives plus anciennes.`] },
  ] },
  { id: 'r8', titre: `Check-list`, fiches: [
    { id: 'par-groupe-preparation-par-contenant-chargement', titre: `Par groupe / Préparation par contenant / Chargement`, mots: `étapes, vue`, texte: [
      `Les trois temps : composer la liste, ranger et cocher, charger le véhicule.`] },
    { id: 'ajouter-un-modele', titre: `Ajouter un modèle`, mots: `liste type, doublon, combiner`, texte: [
      `Choisis un modèle, décoche ce que tu ne veux pas (ou « Tout cocher », « Tout décocher »), puis « Ajouter à la check-list ». Tu peux en ajouter plusieurs. Article déjà présent : « Ajouter » augmente la quantité, « Annuler » n'ajoute rien. Si la ligne est entièrement dans un sac, le supplément y va aussi, à cocher.`] },
    { id: 'ajouter-un-article-check-list', titre: `Ajouter un article (check-list)`, mots: `oubli, ligne`, texte: [
      `Cherche l'article et touche « Ajouter ». « Terminé » quand tu as fini.`] },
    { id: 'ajouter-un-groupe-renommer-supprimer', titre: `Ajouter un groupe / Renommer / Supprimer`, mots: `catégorie, classer`, texte: [
      `Pour classer la liste. Un groupe ne se supprime que vide : déplace d'abord ses lignes.`] },
    { id: 'nom-d-une-ligne-check-list', titre: `Nom d'une ligne (check-list)`, mots: `quantité, enlever`, texte: [
      `Touche-le pour changer la quantité, choisir ton article ou « Retirer de la check-list ».`] },
    { id: 'choisir-mon-article', titre: `Choisir mon article`, mots: `variante, marque, remplacer`, texte: [
      `Remplace l'article par ta variante, en tout ou partie (une paire sur deux). Seulement sur des exemplaires non cochés. Choisis le nombre (ou « Tous »), puis « Remplacer ». Tu peux revenir à l'article d'origine. Le modèle ne change pas.`] },
    { id: 'associer-un-de-mes-contenants-changer-de-contenant', titre: `Associer un de mes contenants / Changer de contenant`, mots: `sac, valise, lier`, texte: [
      `Sur une ligne « sac » venue d'un modèle : dis lequel de tes sacs tu prends. « Créer un nouveau contenant », puis « Créer et associer », s'il n'existe pas encore. Dans la préparation, « Aller à la vue par groupe » t'y ramène s'il reste un sac à associer.`] },
    { id: 'deplacer-des-lignes-vue-par-groupe', titre: `Déplacer des lignes (vue « Par groupe »)`, mots: `classer, changer de groupe`, texte: [
      `Change plusieurs articles de groupe d'un coup. « Terminer le déplacement » pour sortir.`] },
    { id: 'enregistrer-comme-modele', titre: `Enregistrer comme modèle`, mots: `sauvegarder la liste, réutiliser, créer un modèle`, texte: [
      `Garde cette liste pour la prochaine fois, dans « Mes modèles ». Tous les articles y sont « Indispensable ». Une variante redevient l'article de la bibliothèque. Le modèle prend le premier sport de l'événement, que tu peux changer ensuite. Le rangement dans les sacs n'est pas gardé.`] },
    { id: 'imprimer-la-check-list', titre: `Imprimer la check-list`, mots: `papier, PDF`, texte: [
      `Imprime ou enregistre en PDF. Marges « Par défaut », « En-têtes et pieds de page » décoché.`] },
    { id: 'risque-de-manquer-voir', titre: `… risque de manquer · Voir`, mots: `manque prévu, rupture, stock insuffisant, déjà utilisé`, texte: [
      `Ton matériel est aussi réservé ailleurs, ou insuffisant. C'est une alerte : ta liste n'est pas réduite. Mais tu ne pourras pas cocher plus que ton stock, moins ce qui est déjà coché ailleurs. Un événement réserve le matériel tant qu'il n'est ni clôturé ni annulé.`] },
    { id: 'deja-utilise-pour', titre: `« Déjà utilisé pour… »`, mots: `refus, bloqué, impossible de cocher, mobilisé`, texte: [
      `Ce refus nomme l'événement qui bloque. Décoche là-bas, ou clôture-le s'il est fini.`] },
    { id: 'choisir-la-priorite', titre: `Choisir la priorité`, mots: `conflit, même jour`, texte: [
      `Deux événements à la même date et à la même heure : dis lequel est servi en premier.`] },
    { id: 'rechercher-un-article-check-list', titre: `Rechercher un article (check-list)`, mots: `chercher, trouver, loupe`, texte: [
      `La recherche commence à deux lettres.`] },
  ] },
  { id: 'r9', titre: `Préparation par contenant`, fiches: [
    { id: 'ajouter-un-contenant-check-list', titre: `Ajouter un contenant (check-list)`, mots: `sac, valise, trousse, mobilisé`, texte: [
      `Prend un de tes sacs pour cet événement, au besoin rangé dans un autre. Un sac déjà rempli pour un autre événement ne peut pas être rempli une seconde fois.`] },
    { id: 'deplacer-des-lignes-preparation', titre: `Déplacer des lignes (préparation)`, mots: `ranger, mettre dans le sac`, texte: [
      `Range les articles dans un sac : coche les lignes, choisis la destination, puis « Déplacer ». Tu peux ne déplacer qu'une partie de la quantité. « Terminer le déplacement » pour sortir.`] },
    { id: 'la-case-d-un-article', titre: `La case d'un article`, mots: `cocher, décocher, erreur, appui long`, texte: [
      `Coche quand l'article est vraiment dans le sac. Appui court : un de plus. Appui long : un de moins. Les grosses quantités (g, ml, L, ou plus de 20 unités ou paires) se cochent d'un seul appui.`,
      `Cocher un article absent de ton inventaire l'y ajoute, stock non renseigné.`] },
    { id: 'options-du-contenant', titre: `Options du contenant`, mots: `enlever un sac, sous-contenant`, texte: [
      `« Ranger dans » met le sac dans un autre. « Retirer de la check-list » retire le sac : ses articles passent « Hors contenant », coches conservées.`] },
    { id: 'hors-contenant', titre: `Hors contenant`, mots: `vélo, sans sac, vrac`, texte: [
      `Ce qui voyage sans sac : un vélo, une pompe.`] },
    { id: 'dans-case-d-un-sac-range-dans-un-autre', titre: `Dans « … » (case d'un sac rangé dans un autre)`, mots: `trousse, présent, pas prêt, sous-contenant`, texte: [
      `Coche-la quand la trousse est bien dans le grand sac. Sinon le grand sac n'est pas prêt.`] },
  ] },
  { id: 'r10', titre: `Chargement`, fiches: [
    { id: 'la-case-de-chargement', titre: `La case de chargement`, mots: `voiture, coffre, charger, décharger`, texte: [
      `Touche chaque sac et chaque article hors contenant en le mettant dans le véhicule. Un article rangé dans un sac se charge avec son sac, et une trousse voyage avec lui. Charger un article le coche aussi. Un sac prévu vide peut être chargé.`] },
    { id: 'a-preparer-en-cours-a-charger-pret', titre: `À préparer, En cours, À charger, Prêt`, mots: `statut, état, pas prêt`, texte: [
      `Rien de coché, préparation commencée, tout coché, tout coché et chargé. « Prêt » est automatique : il disparaît si tu décoches, décharges ou ajoutes quelque chose. Tout chargé mais pas « Prêt » ? Une trousse n'est sans doute pas cochée dans son sac.`] },
  ] },
  { id: 'r11', titre: `Menu`, fiches: [
    { id: 'articles-a-acheter', titre: `Articles à acheter`, mots: `courses, réapprovisionner, achat`, texte: [
      `Liste ce dont le stock réel est sous le stock souhaité, les deux étant renseignés.`] },
    { id: 'j-ai-achete-valider-l-achat', titre: `J'ai acheté / Valider l'achat`, mots: `courses, stock`, texte: [
      `Ajoute la quantité achetée à ton stock. Un achat partiel est possible.`] },
    { id: 'sauvegarder-ce-profil-sauvegarder-maintenant', titre: `Sauvegarder ce profil / Sauvegarder maintenant`, mots: `sauvegarde, copie, changer de téléphone, perdre`, texte: [
      `Crée un fichier .json du profil actif, dans tes téléchargements. Copie-le hors du téléphone : si Chrome efface les données du site, sans ce fichier tout est perdu. Une sauvegarde par profil.`] },
    { id: 'restaurer-une-sauvegarde-confirmer-la-restauration', titre: `Restaurer une sauvegarde / Confirmer la restauration`, mots: `récupérer, importer, nouveau téléphone`, texte: [
      `Choisis le fichier, lis l'aperçu, puis confirme. Restaurer **remplace** les données du profil : ce qui a été fait depuis la sauvegarde est perdu, documents et photos compris. Place-toi d'abord sur le bon profil.`] },
    { id: 'ajouter-un-profil', titre: `Ajouter un profil`, mots: `enfant, famille, utilisateur`, texte: [
      `Pour une autre personne de la famille. Deux profils ne peuvent pas porter le même nom.`] },
    { id: 'passer-a', titre: `Passer à …`, mots: `changer de profil, utilisateur`, texte: [
      `Menu : touche le nom du profil, puis « Passer à ».`] },
    { id: 'renommer-mon-profil', titre: `Renommer mon profil`, mots: `prénom, nom`, texte: [
      `Change le nom. Refais ensuite une sauvegarde : les anciennes gardent l'ancien nom.`] },
    { id: 'supprimer-mon-profil', titre: `Supprimer mon profil`, mots: `effacer, supprimer compte`, texte: [
      `L'application exige une sauvegarde à jour, te la fait choisir pour la vérifier, puis te demande de taper le nom. C'est définitif.`] },
    { id: 'garder-l-ecran-allume', titre: `Garder l'écran allumé`, mots: `veille, écran s'éteint`, texte: [
      `Pendant la préparation et le chargement, jusqu'à 5 minutes sans toucher. Vaut pour tous les profils.`] },
    { id: 'ouvrir-l-aide', titre: `Ouvrir l'aide`, mots: `aide`, texte: [
      `Cette page. Le bouton « ? » fait la même chose depuis les autres écrans.`] },
    { id: 'guide-pas-a-pas', titre: `Guide pas à pas`, mots: `tutoriel, apprendre, essai, débutant`, texte: [
      `Dans l'Aide. Trois parcours : « Mon premier événement », « Mon modèle », « Mon sac et le chargement ». « Commencer » le lance, « Plus tard » le reporte, « Reprendre » ou « Recommencer » depuis l'Aide. « Quitter » l'arrête à tout moment.`] },
    { id: 'effacer-l-essai', titre: `Effacer l'essai`, mots: `nettoyer, guide, essai`, texte: [
      `Supprime ce que le guide t'a fait créer. Tu vois la liste, puis tu confirmes avec « Supprimer ».`] },
  ] },
];

const simple = (t) => norm(t).replace(/’/g, "'").replace(/\*\*/g, '');
// Tous les mots tapés doivent se trouver dans la fiche (titre, texte ou mots de recherche), sans accents ni casse.
// Une seule lettre ne filtre pas (comme les autres recherches de l'application) ; un signe seul (« ? », « × ») filtre.
export function correspondAide(contenu, requete) {
  const q = simple(requete || '');
  if (!q || /^[a-z0-9]$/.test(q)) return true;
  const c = simple(contenu);
  return q.split(/\s+/).every((mot) => c.includes(mot));
}
export const contenuFiche = (f) => [f.titre, ...f.texte, f.mots].join(' ');
export const contenuPrincipes = () => [PRINCIPES.titre, ...PRINCIPES.points.flatMap((p) => [p.t, ...(p.sous || [])]), PRINCIPES.mots].join(' ');
export const AUCUN_RESULTAT = 'Rien trouvé. Essaie un mot plus simple, par exemple « sac », « photo » ou « sauvegarde ».';

const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');

export function pageAide(ctx, { retour = null, libelleRetour = 'Retour au menu', surGuide = null } = {}) {
  const { el, S } = ctx;
  const riche = (t) => t.split('**').map((m, i) => (i % 2 ? el('strong', {}, m) : m));
  const fermer = (n) => n.removeAttribute('open');

  const principes = el('details', { class: 'aide-principes', 'data-id': 'aide-principes' },
    el('summary', {}, el('span', {}, el('strong', {}, PRINCIPES.titre), el('span', {}, 'Comment l\'application fonctionne'))),
    el('ul', {}, PRINCIPES.points.map((p) => el('li', {}, riche(p.t), p.sous ? el('ul', {}, p.sous.map((s) => el('li', {}, riche(s)))) : null))));
  const guide = el('details', { class: 'aide-guide', 'data-id': 'aide-guide' },
    el('summary', {}, el('span', {}, el('strong', {}, 'Guide pas à pas'), ' · 3 parcours')), ctx.guide.carteAide(surGuide));

  const rubriques = RUBRIQUES.map((r) => {
    const fiches = r.fiches.map((f) => ({ contenu: contenuFiche(f),
      noeud: el('details', { class: 'aide-sujet', 'data-id': 'aide-fiche-' + f.id }, el('summary', {}, f.titre), f.texte.map((t) => el('p', {}, riche(t)))) }));
    const nombre = el('span', { class: 'aide-nb' }, String(fiches.length));
    return { fiches, nombre, noeud: el('details', { class: 'aide-rubrique', 'data-id': 'aide-rubrique-' + r.id },
      el('summary', {}, el('span', {}, r.titre), nombre), el('div', { class: 'aide-liste' }, fiches.map((f) => f.noeud))) };
  });
  const liste = el('div', { class: 'aide-rubriques' }, rubriques.map((r) => r.noeud));
  const compte = el('p', { class: 'note', 'data-id': 'aide-compte', role: 'status' }, '');
  const voirPrincipes = el('button', { class: 'lien', 'data-id': 'aide-voir-principes',
    onclick: () => { principes.setAttribute('open', ''); if (principes.scrollIntoView) principes.scrollIntoView({ block: 'start' }); } },
  'Voir aussi : ' + PRINCIPES.titre);
  const aucun = el('p', { class: 'note', 'data-id': 'aide-aucun', role: 'status' }, AUCUN_RESULTAT);

  // La liste se réduit pendant la frappe, sans redessiner la page : le clavier reste ouvert.
  // Les rubriques avec un résultat s'ouvrent ; commencer ou effacer une recherche referme les fiches, et une fiche masquée est refermée.
  let filtrait = false;
  const filtrer = (q) => {
    S.aideQ = q;
    const filtre = !correspondAide('', q);
    let total = 0; let nbRubriques = 0;
    for (const r of rubriques) {
      let visibles = 0;
      for (const f of r.fiches) {
        f.noeud.hidden = !correspondAide(f.contenu, q);
        if (f.noeud.hidden || filtrait !== filtre) fermer(f.noeud);
        if (!f.noeud.hidden) visibles += 1;
      }
      r.noeud.hidden = !visibles;
      r.nombre.textContent = String(visibles);
      if (filtre && visibles) r.noeud.setAttribute('open', '');
      else if (filtre || filtrait) fermer(r.noeud);
      total += visibles; if (visibles) nbRubriques += 1;
    }
    filtrait = filtre;
    const dansPrincipes = filtre && correspondAide(contenuPrincipes(), q);
    voirPrincipes.hidden = !dansPrincipes;
    compte.hidden = !(filtre && total);
    compte.textContent = pluriel(total, 'résultat') + ' dans ' + pluriel(nbRubriques, 'rubrique');
    liste.hidden = !total;
    aucun.hidden = !!total || dansPrincipes;
  };
  const recherche = champRecherche(el, { value: S.aideQ || '', placeholder: 'Chercher un bouton ou une fonction', 'aria-label': 'Chercher un bouton ou une fonction', 'data-id': 'aide-recherche' }, filtrer);
  filtrer(S.aideQ || '');

  return el('div', { class: 'page-aide' }, el('h1', {}, 'Aide'),
    el('button', { class: 'rond-retour retour-menu', 'data-id': 'retour-aide', 'aria-label': libelleRetour, onclick: retour || (() => { S.menuVue = 'principal'; ctx.rendre(); }) }, '‹'),
    principes, guide,
    el('h2', { class: 'aide-titre' }, 'Boutons et fonctions'),
    recherche.bloc, voirPrincipes, compte, aucun, liste);
}
