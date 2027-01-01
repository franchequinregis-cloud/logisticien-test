// Écrans de l'étape 2b : profils, navigation à cinq entrées, accueil. Les autres onglets sont des pages d'attente honnêtes.
import { chargerEtat, executer } from '../src/session.js';
import * as Ops from '../src/operations.js';
import { profilAOuvrir, profilsTries } from '../src/profils.js';
import { h } from './dom.js';
import { activerBarres } from './barres.js';
import { pageAchats, etatAchatsInitial } from './achats-ui.js';
import { sectionSauvegarde, titreAide, sectionRestaurationBienvenue, bandeauRappel, etatSauvegardeInitial } from './sauvegarde-ui.js';
import { articlesAAcheter } from '../src/calculs.js';
import { pageInventaire, etatInventaireInitial, reinitialiserBrouillons, brouillonAjoutEnCours } from './inventaire-ui.js';
import { pageModeles, etatModelesInitial, reinitModeles } from './modeles-ui.js';
import { brouillonEnCours } from './modeles-edition-ui.js';
import { pageEvenements, etatEvenementsInitial, reinitEvenements, brouillonEvenementEnCours, blocAccueilEvenements, ouvrirCreation } from './evenements-ui.js';
import { aujourdhuiLocal } from '../src/evenements.js';
import { chercherLieux } from '../src/geocodage.js';
import { chercherMeteo } from '../src/meteo.js';
import { creerEcranAllume } from './ecran-allume.js';
import { pageSuppression, etatSuppressionInitial } from './suppression-ui.js';
import { pageAide } from './aide-ui.js';
import { creerAideRapide } from './aide-rapide.js';
import { creerGuide } from './guide-ui.js';
import { reduirePhoto, ouvrirCadrage, ouvrirCadrageEvenement, libererPhotos } from './photos-ui.js';

export const ROUTES = [
  { id: 'accueil', libelle: 'Accueil' },
  { id: 'evenements', libelle: 'Événements' },
  { id: 'inventaire', libelle: 'Inventaire' },
  { id: 'modeles', libelle: 'Modèles' },
  { id: 'menu', libelle: 'Menu' }];
const ATTENTE = {};
export const CLE_PROFIL_ACTIF = 'profil_actif';
export const CLE_ECRAN_ALLUME = 'ecran_allume'; // réglage du téléphone (tous profils), hors sauvegarde ; activé tant qu'il n'est pas coupé

// db : base ouverte (DbIndexedDB ou DbMemoire) ; donnees : { bib, meta } ; infos : textes de diagnostic.
export function monter(racine, doc, { db, donnees, version, nomBase, outils = {} }) {
  const out = { maintenant: () => new Date().toISOString(), aujourdhui: () => aujourdhuiLocal(), telecharger: () => { throw new Error('Téléchargement indisponible ici.'); },
    partagerFichier: async (nom, texte, mime) => { out.telecharger(nom, texte, mime); return 'telechargement'; }, chercherLieux: (texte) => chercherLieux(texte),
    chercherMeteo: (point) => chercherMeteo(point),
    urlFichier: (octets, mime) => URL.createObjectURL(new Blob([octets], { type: mime })), libererUrl: (url) => URL.revokeObjectURL(url), reduirePhoto, ouvrirCadrage, ouvrirCadrageEvenement, ...outils };
  activerBarres(racine);
  const S = { etat: null, route: 'accueil', erreur: null, ecran: 'attente', inv: etatInventaireInitial(), mod: etatModelesInitial(), evt: etatEvenementsInitial(), achats: etatAchatsInitial(), sauv: etatSauvegardeInitial(), menuVue: 'principal', aideMenu: {}, confirmProfil: null, renommage: null, suppr: null, info: null, ecranAllume: true, aideQ: '' };
  const veille = creerEcranAllume({ verrou: out.verrouEcran !== undefined ? out.verrouEcran : ((typeof navigator !== 'undefined' && navigator.wakeLock) || null), doc, delai: out.delaiVeille });
  // L'écran reste allumé seulement pendant qu'on coche ou qu'on charge un événement actif (vues « Préparation par contenant » et « Chargement »).
  function majEcran() {
    const E = S.evt; const CL = E.cl;
    const surLaVue = S.ecran === 'app' && S.route === 'evenements' && !E.edition && !(E.selArch && E.selArch.confirme) && !E.impression && !E.cloture
      && E.onglet === 'checklists' && !!E.detail && !!CL && CL.evenement_id === E.detail && CL.mode === 'liste' && (CL.vue === 'preparation' || CL.vue === 'chargement');
    const evt = surLaVue ? S.etat.lire('evenements', E.detail) : null;
    veille.definir(S.ecranAllume && !!evt && evt.statut === 'actif');
  }
  // Les écritures passent une par une : des appuis rapides sur + / − ne se marchent pas dessus.
  let file = Promise.resolve();
  // Après chaque écriture, le guide recalcule son étape (hors de la file : il n'écrit que dans « meta »).
  const enFile = (fn) => { const t = file.then(fn); file = t.catch(() => {}); return t.then(async (r) => { await guide.suivre().catch(() => {}); return r; }); };
  const ecrire = (fabrique) => enFile(async () => executer(db, S.etat, fabrique(S.etat))).catch((e) => ({ ok: false, message: (e && e.message) || String(e) }));
  // Relit l'état du profil actif depuis la base (après une sauvegarde ou une restauration).
  async function recharger({ reinit = false } = {}) {
    S.etat = await chargerEtat(db, donnees.bib.articles, S.etat.profilId);
    if (reinit) { libererPhotos(S, out); S.renommage = null; S.suppr = null; S.inv = etatInventaireInitial(); S.mod = etatModelesInitial(); S.evt = etatEvenementsInitial(); S.achats = etatAchatsInitial(); S.menuVue = 'principal'; }
  }
  const enHaut = () => { if (typeof window !== 'undefined' && window.scrollTo) window.scrollTo(0, 0); };
  const ctx = () => ({ enHaut, el, S, db, donnees, outils: out, ecrire, enFile, recharger, rendre, majEcran, aller, versEvenement, versNouvelEvenement, demarrer, apresSuppression, guide, hoteGuide });
  const el = (tag, attrs, ...e) => h(doc, tag, attrs, ...e);
  const hoteGuide = el('div', { class: 'guide-hote' });
  const guide = creerGuide(() => ctx());
  guide.brancher(racine, doc);
  const aideRapide = creerAideRapide(() => ctx());
  const dessiner = (...noeuds) => { racine.replaceChildren(...noeuds.flat()); };
  const bandeau = () => S.erreur ? el('div', { class: 'erreur', role: 'alert', 'data-id': 'erreur' }, S.erreur) : null;
  const echec = (e) => { S.erreur = (e && e.message) ? e.message : String(e); rendre(); };

  async function demarrer() {
    try {
      S.ecranAllume = (await db.lireMeta(CLE_ECRAN_ALLUME)) !== false;
      const profils = await db.listerProfils();
      const d = profilAOuvrir(profils, await db.lireMeta(CLE_PROFIL_ACTIF));
      if (d.mode === 'ouvrir') return await activer(d.id);
      S.ecran = d.mode; rendre();
    } catch (e) { echec(e); }
  }
  // Après la suppression du profil actif : profil restant ouvert, choix s'il y en a plusieurs, ou écran de bienvenue.
  async function apresSuppression(nom) {
    libererPhotos(S, out);
    S.etat = null; S.route = 'accueil'; S.menuVue = 'principal'; S.sauv = etatSauvegardeInitial(); S.inv = etatInventaireInitial(); S.mod = etatModelesInitial(); S.evt = etatEvenementsInitial(); S.achats = etatAchatsInitial();
    S.ecran = 'attente'; S.erreur = null;
    await demarrer();
    const fait = 'Profil « ' + nom + ' » supprimé.';
    if (S.ecran === 'app') S.sauv.message = fait + ' Tu es maintenant sur « ' + S.etat.lire('profils', S.etat.profilId).nom + ' ».';
    else S.info = fait;
    rendre();
  }
  async function activer(id) {
    libererPhotos(S, out);
    S.etat = await chargerEtat(db, donnees.bib.articles, id);
    await db.ecrireMeta(CLE_PROFIL_ACTIF, id);
    await guide.charger(id);
    S.ecran = 'app'; S.erreur = null; S.route = 'accueil'; S.inv = etatInventaireInitial(); S.mod = etatModelesInitial(); S.evt = etatEvenementsInitial(); S.achats = etatAchatsInitial(); S.sauv = etatSauvegardeInitial(); S.menuVue = 'principal'; S.aideMenu = {}; S.confirmProfil = null; S.renommage = null; S.suppr = null; S.info = null; rendre();
  }
  async function creer(nom) {
    try {
      const e0 = await chargerEtat(db, donnees.bib.articles, null);
      const r = await executer(db, e0, Ops.creerProfil(e0, { nom }));
      if (!r.ok) { S.erreur = r.message; return rendre(); }
      await activer(r.id);
    } catch (e) { echec(e); }
  }
  const choisir = (id) => activer(id).catch(echec);
  function aller(route) {
    // Modification d'un modèle avec des changements non validés : on reste sur place et on demande confirmation avant d'abandonner.
    if (S.route === 'modeles' && brouillonEnCours(S.mod, S.etat)) { S.mod.edition.quitter = route; S.mod.edition.abandon = false; rendre(); return false; }
    // Sélection d'articles de la bibliothèque non validée (étape 3 des variantes) : même règle.
    if (S.route === 'inventaire' && brouillonAjoutEnCours(S.inv)) { S.inv.quitter = route; S.inv.abandon = false; rendre(); return false; }
    // Même règle pour le formulaire d'un événement.
    if (S.route === 'evenements' && brouillonEvenementEnCours(S.evt)) { S.evt.edition.quitter = route; S.evt.edition.abandon = false; rendre(); return false; }
    S.route = route; S.erreur = null;
    reinitialiserBrouillons(S.inv); // un brouillon non validé est abandonné en quittant l'écran
    reinitModeles(S.mod, out); reinitEvenements(S.evt);
    S.menuVue = 'principal'; S.aideMenu = {}; S.confirmProfil = null; S.renommage = null; S.suppr = null; S.achats.ouvert = null; S.achats.erreur = null; S.sauv.apercu = null;
    rendre();
    if (typeof location !== 'undefined') try { location.hash = route; } catch (_) {}
    return true;
  }
  // Ouvre la fiche d'un événement (depuis l'accueil) ou le formulaire de création.
  function versEvenement(id, onglet = 'infos') { if (aller('evenements') === false) return; S.evt.detail = id; S.evt.onglet = onglet; S.evt.cl = null; rendre(); }
  function versNouvelEvenement() { if (aller('evenements') === false) return; ouvrirCreation(S.evt); rendre(); }

  function formCreation(titre, intro) {
    const champ = el('input', { type: 'text', maxlength: 40, placeholder: 'Prénom ou nom du profil', 'data-id': 'nom-profil', autocomplete: 'off' });
    const valider = () => creer(champ.value);
    return el('section', { class: 'carte' },
      el('h2', {}, titre), intro ? el('p', { class: 'note' }, intro) : null, champ,
      el('button', { 'data-id': 'creer-profil', onclick: valider }, 'Créer le profil'));
  }

  const messageInfo = () => S.info ? el('p', { class: 'ok', 'data-id': 'message-info' }, S.info) : null;
  function ecranSansProfil() {
    dessiner(el('main', { class: 'plein lancement' }, banniere(), bandeau(), messageInfo(),
      formCreation('Bienvenue', 'Crée ton profil. Il garde ton inventaire, tes modèles et tes préparations sur ce téléphone, séparés de ceux des autres profils.'),
      sectionRestaurationBienvenue(ctx())));
  }
  // Bandeau du premier lancement et du choix du profil (4g-0.70, planche 19).
  const banniere = () => el('div', { class: 'banniere' }, el('img', { src: './images/entete/logo.png', alt: '' }),
    el('div', { class: 'banniere-texte' }, el('div', { class: 'marque' }, '#LOGISTI', el('span', {}, 'CIEN')), el('div', { class: 'banniere-slogan' }, el('img', { src: './images/entete/slogan-lisere.svg', alt: 'Préparer · Organiser · Profiter' }))));
  async function ecranChoix() {
    const profils = profilsTries(await db.listerProfils());
    dessiner(el('main', { class: 'plein lancement' }, banniere(), bandeau(), messageInfo(),
      el('section', { class: 'carte' }, el('h2', {}, 'Qui utilise l\'application ?'),
        ...profils.map((p) => el('button', { class: 'ligne choix-profil', 'data-id': 'choix-' + p.nom, onclick: () => choisir(p.id) },
          el('span', { class: 'pastille-profil ' + classeProfil(p.nom), 'aria-hidden': 'true' }, [...p.nom.trim()][0].toUpperCase()),
          el('span', { class: 'choix-nom' }, p.nom), el('span', { class: 'acc-chevron', 'aria-hidden': 'true' }, '›')))),
      formCreation('Nouveau profil')));
  }

  // 4g-0.91 : affiché seulement quand une nouvelle version est entièrement téléchargée.
  function bandeauVersion() {
    const maj = out && out.miseAJour;
    if (!maj || !maj.prete()) return null;
    return el('section', { class: 'maj-prete', role: 'status', 'data-id': 'mise-a-jour' },
      el('div', {}, el('strong', {}, 'Nouvelle version prête'), el('span', {}, 'Tes données ne changent pas.')),
      el('button', { 'data-id': 'mettre-a-jour', onclick: () => maj.appliquer() }, 'Mettre à jour'));
  }
  function pageAccueil() {
    const nom = S.etat.lire('profils', S.etat.profilId).nom;
    const msg = S.sauv.message; S.sauv.message = null;
    return el('div', { class: 'page-accueil' }, el('h1', { class: 'pour-lecteur' }, 'Bonjour ' + nom), bandeauVersion(), msg ? el('p', { class: 'ok', 'data-id': 'message-sauvegarde-accueil' }, msg) : null,
      blocAccueilEvenements(ctx(), bandeauRappel(ctx()), guide.invitation()),
      el('p', { class: 'note' }, el('button', { class: 'lien', 'data-id': 'vers-inventaire', onclick: () => aller('inventaire') }, 'Voir mon inventaire')));
  }
  function pageAttente(route) {
    const r = ROUTES.find((x) => x.id === route);
    return el('div', {}, el('h1', {}, r.libelle), el('section', { class: 'carte' }, el('p', {}, ATTENTE[route])));
  }
  // Changer de profil ne se fait jamais d'un seul appui : on nomme le profil visé et celui qu'on quitte (décision de Régis, 02/12).
  function confirmationProfil(profils, actif) {
    const cible = S.confirmProfil && S.confirmProfil !== actif ? profils.find((p) => p.id === S.confirmProfil) : null;
    if (!cible) return null;
    const courant = profils.find((p) => p.id === actif);
    return el('div', { class: 'confirm', role: 'alert', 'data-id': 'confirmation-profil' },
      el('p', {}, 'Passer au profil « ' + cible.nom + ' » ? Tu travailleras alors sur ses données (inventaire, modèles, événements) et non plus sur celles de « ' + courant.nom + ' ».'),
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'confirmer-profil', onclick: () => choisir(cible.id) }, 'Passer à ' + cible.nom),
        el('button', { class: 'sec', 'data-id': 'annuler-profil', onclick: () => { S.confirmProfil = null; rendre(); } }, 'Annuler')));
  }
  // Renommage du profil actif. La saisie et le message restent dans S.renommage pour survivre à un nouveau dessin de la page.
  function blocRenommage() {
    const R = S.renommage;
    const nom = S.etat.lire('profils', S.etat.profilId).nom;
    if (!R || R.fait) {
      const fait = R && R.fait; if (fait) S.renommage = null;
      return el('div', {}, fait ? el('p', { class: 'ok', 'data-id': 'message-renommage' }, fait) : null,
        el('button', { class: 'lien', 'data-id': 'renommer-profil', onclick: () => { S.renommage = { texte: nom, erreur: null }; S.confirmProfil = null; rendre(); } }, 'Renommer mon profil'));
    }
    const champ = el('input', { type: 'text', maxlength: 40, value: R.texte, 'data-id': 'nouveau-nom', 'aria-label': 'Nouveau nom du profil', autocomplete: 'off' });
    champ.addEventListener('input', (ev) => { R.texte = ev.target.value; });
    const valider = async () => {
      if (S.renommage !== R) return; // deuxième appui : déjà fait ou abandonné
      const r = await ecrire((etat) => Ops.renommerProfil(etat, { nom: R.texte }));
      if (S.renommage !== R) return;
      if (r.ok) S.renommage = { fait: 'Profil renommé : « ' + r.ancien + ' » devient « ' + r.nom + ' ».' };
      else R.erreur = r.message;
      rendre();
    };
    return el('div', { class: 'confirm', 'data-id': 'bloc-renommage' },
      el('p', {}, 'Nouveau nom pour « ' + nom + ' » :'), champ,
      R.erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-renommage' }, R.erreur) : null,
      el('p', { class: 'note' }, 'Tes données ne changent pas. Les sauvegardes déjà faites gardent l\'ancien nom : refais-en une après.'),
      el('div', { class: 'actions' },
        el('button', { 'data-id': 'valider-renommage', onclick: valider }, 'Enregistrer'),
        el('button', { class: 'sec', 'data-id': 'annuler-renommage', onclick: () => { S.renommage = null; rendre(); } }, 'Annuler')));
  }
  // Le nom du profil actif est visible en haut de tous les écrans principaux (pastille colorée stable + nom).
  function classeProfil(nom) { let h = 0; for (const c of nom) h = (h * 31 + c.codePointAt(0)) >>> 0; return 'pp' + (h % 6); }
  function enteteProfil() {
    const nom = S.etat.lire('profils', S.etat.profilId).nom;
    return el('div', { class: 'profil-actif', role: 'status', 'data-id': 'profil-actif' },
      el('span', { class: 'pastille-profil ' + classeProfil(nom), 'aria-hidden': 'true' }, [...nom.trim()][0].toUpperCase()),
      el('span', { class: 'profil-nom' }, el('span', { class: 'profil-prefixe' }, 'Profil : '), nom));
  }
  function marqueEntete() {
    return el('div', { class: 'marque-entete' }, el('img', { src: './images/entete/logo.png', alt: '' }),
      el('div', {}, el('div', { class: 'marque-nom' }, '#LOGISTI', el('span', {}, 'CIEN')), el('div', { class: 'marque-slogan' }, el('img', { src: './images/entete/slogan.svg', alt: 'Préparer · Organiser · Profiter' }))));
  }
  function carteEcran() {
    const mention = !veille.disponible ? 'Cet appareil ne permet pas à l\'application de garder l\'écran allumé.'
      : (S.ecranAllume && veille.refuse() ? 'La dernière demande a été refusée par le téléphone (économie d\'énergie ?) : l\'écran peut s\'éteindre.' : null);
    return el('section', { class: 'carte' + (S.aideMenu.ecran ? ' aide-ouverte' : ''), 'data-id': 'reglage-ecran' }, titreAide(ctx(), 'Écran', 'ecran', 'Aide de l\'écran allumé'),
      el('label', { class: 'option' }, el('input', { type: 'checkbox', 'data-id': 'ecran-allume', checked: S.ecranAllume, disabled: veille.disponible ? null : true,
        onchange: async (ev) => { S.ecranAllume = !!ev.target.checked; await enFile(() => db.ecrireMeta(CLE_ECRAN_ALLUME, S.ecranAllume)).catch(echec); rendre(); } }),
        ' Garder l\'écran allumé'),
      el('p', { class: 'note aide-longue', 'data-id': 'aide-ecran' }, 'Pendant la préparation par contenant et le chargement, jusqu\'à 5 minutes sans toucher. Réglage de ce téléphone, pour tous les profils.'),
      mention ? el('p', { class: 'alerte', 'data-id': 'ecran-mention' }, mention) : null);
  }
  function pageMenu() {
    if (S.menuVue === 'achats') return pageAchats(ctx());
    if (S.menuVue === 'suppression' && S.suppr) return pageSuppression(ctx());
    if (S.menuVue === 'aide') return pageAide(ctx());
    const nbAchats = articlesAAcheter(S.etat).compteur;
    const profils = profilsTries([...S.etat.stores.profils.values()]);
    const actif = S.etat.profilId;
    const champ = el('input', { type: 'text', maxlength: 40, placeholder: 'Nom du nouveau profil', 'data-id': 'nom-nouveau' });
    return el('div', { class: 'page-menu' }, el('h1', {}, 'Menu'), bandeauRappel(ctx()),
      el('section', { class: 'carte' }, el('h2', {}, 'Achats'),
        el('button', { 'data-id': 'ouvrir-achats', onclick: () => { S.menuVue = 'achats'; rendre(); } }, 'Articles à acheter' + (nbAchats > 0 ? ' (' + nbAchats + ')' : ''))),
      sectionSauvegarde(ctx()),
      el('section', { class: 'carte' }, el('h2', {}, 'Profils sur ce téléphone'),
        ...profils.map((p) => el('button', { class: 'ligne' + (p.id === actif ? ' actif' : ''), 'data-id': 'profil-' + p.nom, disabled: p.id === actif, onclick: () => { S.confirmProfil = p.id; S.renommage = null; rendre(); } },
          el('span', {}, p.nom), p.id === actif ? el('span', { class: 'mention-actif' }, ' (actif)') : null)),
        confirmationProfil(profils, actif),
        blocRenommage(),
        el('div', {}, el('button', { class: 'lien risque', 'data-id': 'supprimer-profil', onclick: () => { S.suppr = etatSuppressionInitial(); S.menuVue = 'suppression'; S.confirmProfil = null; S.renommage = null; S.sauv.apercu = null; S.sauv.erreur = null; rendre(); } }, 'Supprimer mon profil')),
        el('div', { class: 'ajout-profil' }, champ, el('button', { class: 'sec', 'data-id': 'ajouter-profil', onclick: () => creer(champ.value) }, 'Ajouter un profil'))),
      carteEcran(),
      el('section', { class: 'carte', 'data-id': 'carte-aide' }, el('h2', {}, 'Aide'),
        el('button', { 'data-id': 'ouvrir-aide', onclick: () => { S.menuVue = 'aide'; S.aideQ = ''; S.confirmProfil = null; S.renommage = null; S.sauv.apercu = null; S.sauv.erreur = null; rendre(); enHaut(); } }, 'Ouvrir l\'aide')),
      el('section', { class: 'carte note', 'data-id': 'infos' }, el('h2', {}, 'Informations'),
        el('div', {}, 'Version ' + version),
        el('div', {}, 'Base : ' + nomBase + ' (données de test)'),
        el('div', {}, 'Bibliothèque : ' + donnees.bib.articles.length + ' articles, version ' + donnees.bib.version),
        el('div', {}, 'Modèles de référence : ' + (donnees.references || []).length)));
  }
  function barre() {
    return el('nav', { class: 'barre', 'aria-label': 'Navigation principale' },
      ROUTES.map((r) => el('button', { class: 'onglet' + (S.route === r.id ? ' actif' : ''), 'data-id': 'nav-' + r.id, 'aria-current': S.route === r.id ? 'page' : null, onclick: () => aller(r.id) },
        el('span', { class: 'ico ico-' + r.id, 'aria-hidden': 'true' }), el('span', {}, r.libelle))));
  }
  function ecranApp() {
    const page = S.route === 'accueil' ? pageAccueil() : S.route === 'menu' ? pageMenu() : S.route === 'inventaire' ? pageInventaire({ el, S, db, ecrire, rendre, outils: out, aller }) : S.route === 'modeles' ? pageModeles(ctx()) : S.route === 'evenements' ? pageEvenements(ctx()) : pageAttente(S.route);
    // En-tête photo (4g-0.51) : partout sauf sur la feuille à imprimer ; l'Accueil a le sien, plus grand (4g-0.70). Rien n'est collé : il disparaît au défilement.
    const sansEntete = S.route === 'evenements' && S.evt.impression;
    // Pas de « ? » sur la page Aide elle-même.
    const surAide = S.route === 'menu' && S.menuVue === 'aide';
    dessiner(sansEntete ? el('main', {}, enteteProfil(), bandeau(), page)
      : el('main', { class: 'avec-entete r-' + S.route }, marqueEntete(), el('div', { class: 'entete-droite' }, surAide ? null : aideRapide.bouton(), enteteProfil()), bandeau(), page), hoteGuide, aideRapide.element(), barre());
    guide.suivre().catch(echec);
    majEcran();
  }
  function rendre() {
    if (S.ecran !== 'app') majEcran();
    if (S.ecran === 'creer') return ecranSansProfil();
    if (S.ecran === 'choisir') return ecranChoix().catch(echec);
    if (S.ecran === 'app') return ecranApp();
    dessiner(el('main', { class: 'plein' }, bandeau(), el('p', { class: 'note' }, S.erreur ? '' : 'Chargement…')));
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('hashchange', () => {
      const r = (location.hash || '').slice(1);
      if (S.ecran === 'app' && ROUTES.some((x) => x.id === r) && r !== S.route) {
        // Retour arrière du téléphone pendant une modification non validée : on demande confirmation et on remet l'adresse de l'écran.
        if (S.route === 'inventaire' && brouillonAjoutEnCours(S.inv)) { S.inv.quitter = r; S.inv.abandon = false; try { location.hash = 'inventaire'; } catch (_) {} rendre(); return; }
        if (S.route === 'modeles' && brouillonEnCours(S.mod, S.etat)) { S.mod.edition.quitter = r; S.mod.edition.abandon = false; try { location.hash = 'modeles'; } catch (_) {} rendre(); return; }
        if (S.route === 'evenements' && brouillonEvenementEnCours(S.evt)) { S.evt.edition.quitter = r; S.evt.edition.abandon = false; try { location.hash = 'evenements'; } catch (_) {} rendre(); return; }
        S.route = r; S.suppr = null; if (S.menuVue === 'suppression') S.menuVue = 'principal'; rendre(); }
    });
  }
  rendre();
  // La version arrive pendant qu'on est ailleurs : le bandeau attend le retour sur l'Accueil, rien n'est redessiné.
  const signalerMiseAJour = () => { if (S.ecran === 'app' && S.route === 'accueil') rendre(); };
  return { demarrer, S, aller, signalerMiseAJour, actualiserGuide: () => guide.suivre() };
}
