// Guide et aide (4g-0.73) : page Menu > « Aide ». Textes validés par Régis le 30/12 (LOGISTICIEN_Aide_textes_2026-12-30.md), repris tels quels.
// Dans un texte, **…** met le passage en gras.
export const SUJETS_AIDE = [
  { id: 'principes', titre: `Les grands principes`, bon: [
    `La Bibliothèque est le catalogue fourni. L'Inventaire est ton matériel à toi.`,
    `Un Groupe de matériel sert à classer une liste (Vêtements, Nutrition). Un contenant est un vrai objet : sac, valise, trousse.`,
    `Une préparation se fait en trois temps : la check-list, le rangement dans les contenants, le chargement du véhicule.`,
    `Tes données restent sur cet appareil. Rien n'est envoyé ailleurs, sauf l'adresse ou le point GPS quand tu localises un événement ou demandes la météo, et ce que tu partages toi-même.`] },
  { id: 'profils', titre: `Les profils`, comment: [
    `Menu > « Ajouter un profil » pour une autre personne de la famille.`,
    `Menu > « Passer à » pour changer de profil.`,
    `Menu > « Renommer mon profil ».`], bon: [
    `Chaque profil a son inventaire, ses modèles et ses événements. Deux profils ne peuvent pas porter le même nom.`,
    `Après un renommage, refais une sauvegarde : les anciennes gardent l'ancien nom.`,
    `Pour supprimer un profil, l'application te demande d'abord une sauvegarde à jour, de la choisir pour la vérifier, puis de taper le nom. C'est définitif.`] },
  { id: 'inventaire', titre: `L'inventaire : tes articles`, comment: [
    `Inventaire > « Ajouter depuis la bibliothèque ».`,
    `Touche « Sélectionner » sur chaque article voulu, puis « Terminer ».`,
    `Indique les stocks, puis « Valider ». Rien n'est ajouté avant.`,
    `Article absent de la bibliothèque : « Créer un article perso ».`], bon: [
    `« Stock réel » : ce que tu possèdes. « Non renseigné » veut dire non compté, pas illimité : l'application ne contrôle alors rien pour cet article.`,
    `« Stock souhaité » ne sert qu'à la liste « Articles à acheter ».`,
    `Réutilisable : il revient avec toi. Consommable : il peut être consommé et déduit à la clôture.`,
    `Un article utilisé dans une check-list ou un modèle ne peut pas être supprimé, et son type et son unité ne changent plus.`,
    `L'application ne suit pas l'état du matériel. Un article cassé ou perdu : corrige toi-même ton stock.`] },
  { id: 'variantes', titre: `Les variantes (ta marque, ton modèle précis)`, intro: `Exemple : la bibliothèque propose « Skis de fond Skate », toi tu en as deux paires différentes.`, comment: [
    `À l'ajout depuis la bibliothèque, touche « Personnaliser » et donne un nom précis. Depuis un article déjà dans l'inventaire : « Créer une variante ».`,
    `Dans la check-list, vue « Par groupe », ouvre la ligne et touche « Choisir mon article ».`,
    `Choisis la variante et le nombre d'exemplaires à remplacer.`], bon: [
    `Les variantes se créent dans l'Inventaire, pas depuis la check-list.`,
    `Une variante garde la catégorie, le type et l'unité de l'article d'origine. Son nom doit être différent.`,
    `Chaque variante a son propre stock. Les stocks ne s'additionnent pas entre eux.`,
    `Tu peux ne remplacer qu'une partie : une paire sur deux, par exemple.`,
    `On ne remplace que des exemplaires non cochés. Décoche d'abord.`,
    `Tu peux revenir à l'article d'origine depuis la même page.`,
    `Le modèle n'est jamais modifié.`,
    `Pas de variante pour un sac ou une valise : chaque contenant est déjà une fiche à part.`] },
  { id: 'contenants', titre: `Les contenants`, comment: [
    `Inventaire > « Contenants » : ajoute chaque sac, valise, housse ou trousse, avec son type.`,
    `Ajoute une photo si plusieurs se ressemblent.`], bon: [
    `Deux contenants ne peuvent pas porter le même nom.`,
    `Un contenant qui contient quelque chose pour un événement en cours est « mobilisé » : tu ne peux pas le remplir pour un second événement.`,
    `Un contenant utilisé dans un événement, même archivé, ne peut pas être supprimé. Il faut d'abord supprimer l'événement des Archives.`] },
  { id: 'achats', titre: `Articles à acheter`, comment: [
    `Menu > « Articles à acheter ».`,
    `Après un achat, touche « J'ai acheté » et indique la quantité.`], bon: [
    `Un article y apparaît seulement si son stock réel est inférieur au stock souhaité, les deux étant renseignés.`,
    `La quantité achetée s'ajoute à ton stock. Un achat partiel est possible.`] },
  { id: 'modeles', titre: `Les modèles`, comment: [
    `Pour partir d'un modèle fourni : « Voir les modèles de référence », ouvre-le, puis « Copier dans Mes modèles ».`,
    `Pour partir de zéro : « Nouveau modèle », un nom, un sport, puis « Ajouter un article ». Les groupes sont facultatifs.`,
    `Pour classer : « Déplacer des lignes », coche les articles, choisis un groupe ou « Nouveau groupe… ».`,
    `Pour en envoyer un : « Partager ce modèle ». Pour en recevoir un : « Importer un modèle reçu ».`], bon: [
    `Les modèles de référence ne se modifient pas. Ta copie est indépendante.`,
    `« Indispensable » ou « Facultatif » aide à choisir. Une fois dans la check-list, tout article gardé est à préparer.`,
    `Les changements sont pris en compte quand tu valides.`,
    `Supprimer ou modifier un modèle ne change pas les check-lists déjà créées.`,
    `Le partage n'envoie pas la photo. L'import ne remplace jamais un modèle existant : il est numéroté.`,
    `★ place un modèle en favori.`] },
  { id: 'evenements', titre: `Les événements`, comment: [
    `Événements > « Créer un événement » : nom, date, un ou plusieurs sports.`,
    `Au choix : heures, lieu, participants, photo.`,
    `Onglet « Documents » : ajoute un PDF, une image ou une trace GPX.`], bon: [
    `Pour un événement de nuit, mets la date de fin au lendemain.`,
    `« Localiser » et la météo demandent une connexion. La météo n'est disponible qu'à l'approche de la date.`,
    `« Itinéraire » ouvre la carte. Un GPX se télécharge puis s'ouvre avec Strava ou Garmin Connect.`,
    `« Annuler l'événement » : il n'est plus modifiable, libère son matériel et reste dans les Archives.`,
    `Sur un événement terminé ou annulé, « Créer un événement à partir de celui-ci » reprend la check-list et le rangement. Les coches repartent à zéro.`] },
  { id: 'checklist', titre: `La check-list (vue « Par groupe »)`, comment: [
    `« Ajouter un modèle », un ou plusieurs.`,
    `Complète avec « Ajouter un article » ou « Ajouter un groupe ».`,
    `« Déplacer des lignes » change plusieurs articles de groupe d'un coup.`,
    `Ouvre une ligne pour changer la quantité ou la retirer.`], bon: [
    `Un article déjà présent n'est pas fusionné sans ton accord : l'application te demande « Ajouter » ou « Annuler ».`,
    `Si la ligne est entièrement dans un sac, le supplément y va aussi, à cocher.`,
    `« Enregistrer comme modèle » garde ta liste pour la prochaine fois.`,
    `La recherche commence à deux lettres.`] },
  { id: 'preparation', titre: `La préparation par contenant`, comment: [
    `« Ajouter un contenant » pour prendre un de tes sacs.`,
    `« Déplacer des lignes » pour ranger les articles dedans.`,
    `Coche chaque article au moment où tu le mets réellement dans le sac.`], bon: [
    `Appui court : un exemplaire de plus. Appui long : un de moins.`,
    `Les grosses quantités (g, ml, L, ou plus de 20 unités ou paires) se cochent d'un seul appui.`,
    `Cocher un article absent de ton inventaire l'y ajoute, stock non renseigné.`,
    `« Hors contenant » : ce qui voyage sans sac (un vélo, une pompe).`,
    `Sac dans un sac (trousse dans le sac de voyage) : coche aussi la trousse comme présente, sinon le sac n'est pas prêt.`,
    `Retirer un contenant ne retire pas ses articles : ils passent « Hors contenant », coches conservées.`] },
  { id: 'chargement', titre: `Le chargement et les statuts`, comment: [
    `Vue « Chargement ».`,
    `Touche chaque contenant et chaque article hors contenant en le mettant dans le véhicule.`], bon: [
    `Un article rangé dans un sac se charge avec son sac. Une trousse dans un sac voyage avec lui.`,
    `Charger un article le coche aussi dans la préparation.`,
    `« À préparer » : rien de coché. « En cours » : préparation commencée. « À charger » : tout est coché. « Prêt » : tout est coché et chargé.`,
    `« Prêt » est automatique. Il disparaît si tu décoches, décharges ou ajoutes quelque chose.`,
    `Tout chargé mais pas « Prêt » ? Une trousse n'est sans doute pas cochée dans son sac.`,
    `Un sac vide prévu vide peut être chargé, c'est normal.`] },
  { id: 'manques', titre: `Quand le matériel manque`, bon: [
    `Un événement réserve ton matériel tant qu'il n'est ni clôturé ni annulé, même si sa date est passée.`,
    `« Risque de manquer » est une alerte : ta liste n'est jamais réduite.`,
    `En revanche, tu ne peux pas cocher plus que ton stock réel, déduction faite de ce qui est déjà coché ailleurs.`,
    `Deux événements à la même date et à la même heure : l'application te demande lequel passe en premier.`,
    `Un refus « déjà utilisé pour… » nomme l'événement qui bloque. Décoche là-bas, ou clôture-le s'il est fini.`] },
  { id: 'cloture', titre: `Au retour : clôture et archives`, comment: [
    `Contrôle ton matériel réel.`,
    `Onglet « Informations » > « Clôturer l'événement ».`,
    `Pour chaque consommable, saisis ce que tu rapportes, puis confirme.`], bon: [
    `**Attention : « Rapporté » est à 0 au départ.** Si tu ne le remplis pas, tout ce que tu as emporté est déduit de ton stock.`,
    `Tu ne peux pas rapporter plus que tu n'as emporté. Le stock ne descend jamais sous 0.`,
    `Stock non renseigné : aucune déduction.`,
    `Un événement terminé n'est plus modifiable.`,
    `Supprimer des Archives est définitif, documents compris. Ton stock ne change pas.`] },
  { id: 'sauvegarde', titre: `Sauvegarder et restaurer`, comment: [
    `Menu > « Sauvegarder ce profil ». Le fichier .json va dans les téléchargements.`,
    `Copie-le hors du téléphone (courriel, ordinateur).`,
    `Pour restaurer : Menu, choisis le fichier, lis l'aperçu, puis confirme.`], bon: [
    `Une sauvegarde ne contient que le profil actif. Fais-en une par profil.`,
    `Restaurer **remplace** les données du profil : tout ce qui a été fait depuis la sauvegarde est perdu, documents et photos compris.`,
    `On restaure un profil en étant sur ce profil.`,
    `Si Chrome efface les données du site et que tu n'as pas de fichier ailleurs, tout est perdu.`] },
  { id: 'photos', titre: `Photos, impression, écran`, bon: [
    `Photos possibles sur les contenants, variantes, événements et modèles personnels, 15 Mo au total par profil.`,
    `Appareil photo bloqué : autorise-le pour ton navigateur dans les réglages du téléphone.`,
    `« Imprimer la check-list » permet aussi d'enregistrer un PDF. Marges « Par défaut », « En-têtes et pieds de page » décoché.`,
    `Menu > « Écran » : il reste allumé pendant la préparation et le chargement, jusqu'à 5 minutes sans toucher.`] }];

export function pageAide(ctx, { retour = null, libelleRetour = 'Retour au menu', surGuide = null } = {}) {
  const { el, S } = ctx;
  const riche = (t) => t.split('**').map((m, i) => (i % 2 ? el('strong', {}, m) : m));
  const liste = (tag, titre, textes) => (textes ? [el('h3', {}, titre), el(tag, {}, textes.map((t) => el('li', {}, riche(t))))] : []);
  return el('div', { class: 'page-aide' }, el('h1', {}, 'Aide'),
    el('button', { class: 'rond-retour retour-menu', 'data-id': 'retour-aide', 'aria-label': libelleRetour, onclick: retour || (() => { S.menuVue = 'principal'; ctx.rendre(); }) }, '‹'),
    ctx.guide.carteAide(surGuide),
    SUJETS_AIDE.map((s) => el('details', { class: 'aide-sujet', 'data-id': 'aide-sujet-' + s.id },
      el('summary', {}, s.titre),
      s.intro ? el('p', {}, s.intro) : null,
      ...liste('ol', 'Comment faire', s.comment),
      ...liste('ul', 'Bon à savoir', s.bon))));
}
