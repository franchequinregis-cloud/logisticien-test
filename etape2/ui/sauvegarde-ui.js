// Sauvegarde, restauration et rappel (étape 2e). La restauration est aussi proposée sur l'écran de bienvenue (4g-0.5). La sauvegarde ne contient QUE le profil actif (choix de Régis, 30/11).
import { exporterSauvegarde, versTexte, analyserSauvegarde, restaurer, documentsPerdus, photosPerdues } from '../src/sauvegarde.js';
import { rappelSauvegarde, lirePrefs } from '../src/prefs.js';

export const etatSauvegardeInitial = () => ({ apercu: null, message: null, erreur: null });

const dateFr = (iso) => { const d = new Date(iso); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); };
export const nomFichier = (nomProfil, iso) => 'logisticien-sauvegarde-' + (String(nomProfil).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'profil') + '-' + String(iso).slice(0, 10) + '.json';

// Crée le fichier du profil actif, le fait télécharger, puis relit l'état (la date de sauvegarde est inscrite dans les préférences).
export async function faireSauvegarde(ctx) {
  const { S, db, donnees, outils } = ctx;
  const pid = S.etat.profilId; const nom = S.etat.lire('profils', pid).nom;
  try {
    await ctx.enFile(async () => {
      const date = outils.maintenant();
      const r = await exporterSauvegarde(db, { profilIds: [pid], bibliothequeVersion: donnees.bib.version, creeLe: date });
      const fichier = nomFichier(nom, date);
      outils.telecharger(fichier, versTexte(r.objet), 'application/json');
      await ctx.recharger();
      S.sauv.message = 'Sauvegarde créée : ' + fichier + '. Vérifie qu\'elle est bien dans tes téléchargements, puis garde-la hors du téléphone.';
      S.sauv.erreur = null;
    });
  } catch (e) { S.sauv.erreur = 'La sauvegarde a échoué : ' + ((e && e.message) || e); }
  ctx.rendre();
}
// Profil sur lequel on travaille ; aucun sur l'écran de bienvenue.
const profilActif = (S) => (S.ecran === 'app' ? S.etat.profilId : null);
async function lireFichierChoisi(ctx, fichier) {
  const { S, db } = ctx;
  try {
    const texte = await fichier.text();
    const a = analyserSauvegarde(texte, { profilsExistants: await db.listerProfils(), profilActifId: profilActif(S) });
    if (!a.ok) { S.sauv.apercu = null; S.sauv.erreur = a.message; } else { a.perdus = await documentsPerdus(db, a); a.photosPerdues = await photosPerdues(db, a); S.sauv.apercu = a; S.sauv.erreur = null; }
  } catch (e) { S.sauv.apercu = null; S.sauv.erreur = 'Impossible de lire ce fichier : ' + ((e && e.message) || e); }
  S.sauv.message = null; ctx.rendre();
}
async function confirmerRestauration(ctx) {
  const { S, db, outils } = ctx;
  try {
    await ctx.enFile(async () => {
      if (!S.sauv.apercu) return; // deuxième appui sur « Confirmer » : la restauration est déjà faite
      const restaures = S.sauv.apercu.apercu.profils;
      const depuisBienvenue = profilActif(S) === null;
      await restaurer(db, S.sauv.apercu, { creeLe: outils.maintenant(), profilActifId: profilActif(S) });
      S.sauv.apercu = null; S.sauv.erreur = null;
      if (depuisBienvenue) {
        await ctx.demarrer(); // ouvre le profil créé (ou propose le choix s'il y en a plusieurs)
        S.sauv.message = 'Restauration terminée : ' + (restaures.length > 1 ? 'profils ' : 'profil ') + restaures.map((p) => '« ' + p.nom + ' »').join(', ') + (restaures.length > 1 ? ' restaurés.' : ' restauré.');
        return;
      }
      await ctx.recharger({ reinit: true });
      // On nomme le profil restauré : ce n'est pas forcément celui qui est affiché.
      const actif = S.etat.lire('profils', S.etat.profilId).nom;
      S.sauv.message = 'Restauration terminée : ' + (restaures.length > 1 ? 'profils ' : 'profil ') + restaures.map((p) => '« ' + p.nom + ' »').join(', ') + (restaures.length > 1 ? ' restaurés.' : ' restauré.')
        + (restaures.some((p) => p.id === S.etat.profilId) ? '' : ' Tu es toujours sur « ' + actif + ' ».');
    });
  } catch (e) { S.sauv.erreur = 'La restauration a échoué : ' + ((e && e.message) || e); }
  ctx.rendre();
}

export function bandeauRappel(ctx) {
  const { el, S, outils } = ctx;
  const r = rappelSauvegarde(S.etat, { maintenantIso: outils.maintenant() });
  if (!r.afficher) return null;
  return el('div', { class: 'rappel', 'data-id': 'rappel-sauvegarde' },
    el('span', {}, r.jamais ? 'Ce profil n\'a pas été sauvegardé depuis sa création (il y a ' + r.jours + ' jours).' : 'Dernière sauvegarde de ce profil : il y a ' + r.jours + ' jours.'),
    el('button', { class: 'sec', 'data-id': 'rappel-sauvegarder', onclick: () => faireSauvegarde(ctx) }, 'Sauvegarder maintenant'));
}

// Lot F1 (planche 11) : titre de carte avec ⓘ. L'aide s'ouvre sur place (classe de la carte), sans redessiner la page : un message affiché reste à l'écran.
export function titreAide(ctx, titre, cle, libelle) {
  const { el, S } = ctx;
  const b = el('button', { class: 'charg-info' + (S.aideMenu[cle] ? ' ouvert' : ''), 'data-id': 'info-' + cle, 'aria-label': libelle, 'aria-expanded': S.aideMenu[cle] ? 'true' : 'false',
    onclick: () => {
      S.aideMenu[cle] = !S.aideMenu[cle];
      b.setAttribute('aria-expanded', S.aideMenu[cle] ? 'true' : 'false');
      for (const n of [b, b.parentNode && b.parentNode.parentNode]) if (n && n.classList) n.classList[S.aideMenu[cle] ? 'add' : 'remove'](n === b ? 'ouvert' : 'aide-ouverte');
    } }, el('span', {}, 'i'));
  return el('div', { class: 'titre-aide' }, el('h2', {}, titre), b);
}
// Bouton « Choisir un fichier » (le vrai sélecteur est posé dessus, invisible).
export const choixFichier = (el, attrs) => el('label', { class: 'choix-fichier' }, 'Choisir un fichier', el('input', { type: 'file', accept: '.json,application/json,.txt', ...attrs }));

// Choix du fichier, aperçu et confirmation : partagé entre le Menu et l'écran de bienvenue (ce dernier sera habillé au lot G).
function blocRestauration(ctx, apercu, dansMenu = false) {
  const { el, S } = ctx;
  const V = S.sauv;
  return [V.erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-sauvegarde' }, V.erreur) : null,
    apercu ? el('div', { 'data-id': 'apercu-restauration' },
        el('p', {}, 'Sauvegarde créée le ' + (apercu.apercu.cree_le ? dateFr(apercu.apercu.cree_le) : '?') + '. Voici ce qui va se passer :'),
        ...apercu.apercu.profils.map((p) => el('p', { class: 'ligne-apercu', 'data-id': 'apercu-' + p.nom },
          el('strong', {}, 'Profil « ' + p.nom + ' » : ' + (p.action === 'remplacer' ? 'ses données actuelles seront REMPLACÉES' : 'sera créé')), ' (' + p.compteurs.inventaire + ' articles, ' + p.compteurs.contenants + ' contenants, ' + p.compteurs.modeles + ' modèles, ' + p.compteurs.evenements + ' événements, ' + p.compteurs.documents + ' documents' + (p.compteurs.photos ? ', ' + p.compteurs.photos + (p.compteurs.photos > 1 ? ' photos' : ' photo') : '') + ').')),
        ...apercu.apercu.profils.filter((p) => p.action === 'remplacer' && p.nom_actuel !== p.nom).map((p) => el('p', { class: 'alerte', 'data-id': 'nom-repris-' + p.nom },
          'Le profil « ' + p.nom_actuel + ' » reprendra le nom « ' + p.nom + ' », celui de la sauvegarde.')),
        ...apercu.apercu.avertissements.map((t) => el('p', { class: 'alerte', 'data-id': 'avertissement-restauration' }, t)),
        apercu.perdus.length ? el('div', { class: 'alerte', role: 'alert', 'data-id': 'documents-perdus' },
          el('p', {}, apercu.perdus.length + ' document(s) absent(s) de cette sauvegarde seront SUPPRIMÉS : ' + apercu.perdus.join(', ') + '.'),
          el('p', {}, 'Tu ne pourras pas les récupérer depuis l\'application. Pour les garder, annule, puis télécharge-les depuis leur événement.')) : null,
        apercu.photosPerdues.length ? el('p', { class: 'alerte', role: 'alert', 'data-id': 'photos-perdues' },
          'Photo(s) absente(s) de cette sauvegarde, qui sera(ont) SUPPRIMÉE(S) (' + apercu.photosPerdues.length + ') : ' + apercu.photosPerdues.join(', ') + '.') : null,
        apercu.apercu.profils.some((p) => p.action === 'remplacer') ? el('p', { class: 'note' }, 'Une copie automatique des données remplacées est gardée sur ce téléphone, mais l\'application ne permet pas encore de la reprendre.') : null,
        el('div', { class: 'actions' },
          el('button', { class: 'danger', 'data-id': 'confirmer-restauration', onclick: () => confirmerRestauration(ctx) }, 'Confirmer la restauration'),
          el('button', { class: 'sec', 'data-id': 'annuler-restauration', onclick: () => { V.apercu = null; ctx.rendre(); } }, 'Annuler')))
      : el('div', {}, el('p', { class: 'note' }, 'Choisis un fichier de sauvegarde .json : rien n\'est modifié avant ta confirmation.'),
          (() => {
            const attrs = { 'aria-label': 'Choisir un fichier de sauvegarde', 'data-id': 'fichier-sauvegarde',
              onchange: (e) => { const f = e.target.files && e.target.files[0]; if (f) lireFichierChoisi(ctx, f); } };
            return dansMenu ? choixFichier(el, attrs) : el('input', { type: 'file', accept: '.json,application/json,.txt', ...attrs });
          })())];
}

// Écran de bienvenue (aucun profil sur l'appareil) : téléphone neuf ou données effacées.
export function sectionRestaurationBienvenue(ctx) {
  const { el, S } = ctx;
  return el('section', { class: 'carte', 'data-id': 'section-restauration' }, el('h2', {}, 'Restaurer une sauvegarde'),
    el('p', { class: 'note' }, 'Tu as déjà un fichier de sauvegarde ? Restaure-le ici, sans créer de profil avant.'),
    ...blocRestauration(ctx, S.sauv.apercu));
}

export function sectionSauvegarde(ctx) {
  const { el, S } = ctx;
  const V = S.sauv;
  const prefs = lirePrefs(S.etat);
  const nom = S.etat.lire('profils', S.etat.profilId).nom;
  const msg = V.message; V.message = null;
  const apercu = V.apercu;
  return el('section', { class: 'carte' + (S.aideMenu.sauvegarde ? ' aide-ouverte' : ''), 'data-id': 'section-sauvegarde' }, titreAide(ctx, 'Sauvegarde', 'sauvegarde', 'Aide de la sauvegarde'),
    el('p', { 'data-id': 'date-sauvegarde' }, 'Dernière sauvegarde de « ' + nom + ' » : ' + (prefs.derniere_sauvegarde ? dateFr(prefs.derniere_sauvegarde) : 'jamais')),
    el('button', { 'data-id': 'sauvegarder', onclick: () => faireSauvegarde(ctx) }, 'Sauvegarder ce profil'),
    el('p', { class: 'note' }, 'Copie le fichier hors du téléphone (courriel, ordinateur).'),
    el('p', { class: 'note aide-longue', 'data-id': 'aide-sauvegarde' }, 'Le fichier .json contient uniquement les données du profil actif (inventaire, articles personnels, contenants, modèles, événements, documents avec leurs fichiers, photos). Pour en sauvegarder un autre, change d\'abord de profil. Il va dans tes téléchargements : copie-le hors du téléphone (courriel, ordinateur), car si Chrome efface les données du site, tout ce qui est resté sur le téléphone disparaît.'),
    msg ? el('p', { class: 'ok', 'data-id': 'message-sauvegarde' }, msg) : null,
    el('div', { class: 'restaurer' }, el('h2', {}, 'Restaurer une sauvegarde'),
      ...blocRestauration(ctx, apercu, true)));
}
