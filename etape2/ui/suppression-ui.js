// Page « Supprimer mon profil » (4g-0.12) : ce qui disparaît, sauvegarde, preuve par le fichier, nom à taper.
import { verifierPreuve, supprimerProfilVerifie, nomConfirme } from '../src/suppression.js';
import { faireSauvegarde, choixFichier } from './sauvegarde-ui.js';
import { nombrePhotos } from '../src/photos.js';

export const etatSuppressionInitial = () => ({ preuve: null, erreurFichier: null, erreur: null, saisie: '' });

export function pageSuppression(ctx) {
  const { el, S, db } = ctx;
  const R = S.suppr;
  const pid = S.etat.profilId; const nom = S.etat.lire('profils', pid).nom;
  const n = (table, un, plusieurs) => { const c = S.etat.lister(table).length; return c + ' ' + (c > 1 ? plusieurs : un); };
  const retour = () => { S.suppr = null; S.menuVue = 'principal'; ctx.rendre(); };

  async function choisir(fichier) {
    let preuve = null, erreur = null;
    try {
      const texte = await fichier.text();
      const r = await verifierPreuve(db, pid, texte);
      if (r.ok) preuve = { texte, nom: fichier.name || '' }; else erreur = r.message;
    } catch (e) { erreur = 'Impossible de lire ce fichier : ' + ((e && e.message) || e); }
    if (S.suppr !== R) return; // page quittée entre-temps
    R.preuve = preuve; R.erreurFichier = erreur; R.erreur = null; ctx.rendre();
  }
  async function supprimer() {
    let fait = null;
    try {
      await ctx.enFile(async () => {
        if (S.suppr !== R || !R.preuve) return; // deuxième appui, ou page quittée
        const r = await supprimerProfilVerifie(db, { profilId: pid, texte: R.preuve.texte, nomSaisi: R.saisie });
        if (r.ok) { fait = r.nom; S.suppr = null; return; }
        if (r.code === 'NOM_DIFFERENT') R.erreur = r.message; else { R.preuve = null; R.erreurFichier = r.message; }
      });
    } catch (e) { R.erreur = 'La suppression a échoué, rien n\'a été effacé : ' + ((e && e.message) || e); }
    if (fait !== null) return ctx.apresSuppression(fait);
    ctx.rendre();
  }

  const pret = () => !!R.preuve && nomConfirme(R.saisie, nom);
  const bouton = el('button', { class: 'danger', 'data-id': 'supprimer-definitivement', disabled: pret() ? null : true, onclick: supprimer }, 'Supprimer définitivement « ' + nom + ' »');
  const champ = el('input', { type: 'text', maxlength: 40, value: R.saisie, 'data-id': 'nom-a-supprimer', 'aria-label': 'Nom du profil à supprimer', autocomplete: 'off' });
  champ.addEventListener('input', (ev) => { R.saisie = ev.target.value; bouton.disabled = !pret(); });
  const msg = S.sauv.message; S.sauv.message = null;

  return el('div', { class: 'page-retrait-profil', 'data-id': 'page-suppression' },
    el('h1', {}, 'Supprimer « ' + nom + ' »'),
    el('button', { class: 'rond-retour retour-menu', 'data-id': 'retour-suppression', 'aria-label': 'Retour au menu', onclick: retour }, '‹'),
    el('section', { class: 'carte' },
      el('p', { 'data-id': 'contenu-supprime' }, 'Seront effacés de ce téléphone : ' + [n('inventaire_articles', 'article en inventaire', 'articles en inventaire'),
        n('contenants', 'contenant', 'contenants'), n('modeles_perso', 'modèle', 'modèles'), n('evenements', 'événement', 'événements'), n('documents', 'document', 'documents'),
        nombrePhotos(S.etat) ? nombrePhotos(S.etat) + (nombrePhotos(S.etat) > 1 ? ' photos' : ' photo') : null].filter(Boolean).join(', ') + '.'),
      el('p', { class: 'alerte' }, 'La suppression est définitive. Seul ton fichier de sauvegarde permettra de retrouver ce profil. Les autres profils ne changent pas.')),
    el('section', { class: 'carte' }, el('h2', {}, '1. Sauvegarder'),
      el('button', { 'data-id': 'suppression-sauvegarder', onclick: () => { R.preuve = null; R.erreurFichier = null; faireSauvegarde(ctx); } }, 'Sauvegarder ce profil'),
      msg ? el('p', { class: 'ok', 'data-id': 'suppression-message' }, msg) : null,
      S.sauv.erreur ? el('div', { class: 'erreur-champ', role: 'alert' }, S.sauv.erreur) : null),
    el('section', { class: 'carte' }, el('h2', {}, '2. Vérifier le fichier'),
      el('p', { class: 'note' }, 'Choisis le fichier que tu viens de sauvegarder (dans tes téléchargements).'),
      choixFichier(el, { 'data-id': 'fichier-preuve', 'aria-label': 'Choisir le fichier de sauvegarde à vérifier',
        onchange: (e) => { const f = e.target.files && e.target.files[0]; if (f) choisir(f); } }),
      R.erreurFichier ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-preuve' }, R.erreurFichier) : null,
      R.preuve ? el('p', { class: 'ok', 'data-id': 'preuve-ok' }, 'Sauvegarde vérifiée' + (R.preuve.nom ? ' : ' + R.preuve.nom : '') + '. Copie ce fichier hors du téléphone (courriel, ordinateur).') : null),
    el('section', { class: 'carte' }, el('h2', {}, '3. Confirmer'),
      el('p', { class: 'note' }, 'Tape le nom du profil : ' + nom), champ,
      R.erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-suppression' }, R.erreur) : null,
      el('div', { class: 'actions' }, bouton, el('button', { class: 'sec', 'data-id': 'annuler-suppression', onclick: retour }, 'Annuler'))));
}
