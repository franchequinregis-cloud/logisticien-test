// Onglet « Documents » de la fiche d'un événement (4g-2). Les fichiers sont lus dans la base seulement quand on les demande.
import * as D from '../src/documents.js';

const dateCourte = (iso) => { const d = new Date(iso); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); };
const INTROUVABLE = 'Le contenu de ce fichier est introuvable : supprime ce document et ajoute-le à nouveau.';

export function fermerApercu(E, outils) { if (E.doc && E.doc.apercu) { outils.libererUrl(E.doc.apercu.url); E.doc.apercu = null; } }

export function pageDocuments(ctx, e) {
  const { el, S, outils } = ctx; const E = S.evt;
  if (!E.doc || E.doc.evenement !== e.id) { fermerApercu(E, outils); E.doc = { evenement: e.id, supprimer: null, apercu: null, message: null, erreur: null, enCours: false }; }
  const X = E.doc;
  const msg = X.message; X.message = null;
  const erreur = X.erreur; X.erreur = null;
  const docs = D.documentsDEvenement(S.etat, e.id);
  const actif = e.statut === 'actif';
  const lire = async (d) => {
    const f = await ctx.db.lireFichier(S.etat.profilId, d.id);
    return f && f.octets ? f.octets : null;
  };
  const echec = (x) => { X.erreur = 'L\'opération a échoué : ' + ((x && x.message) || x); };

  async function ajouter(ev) {
    const f = ev.target.files && ev.target.files[0];
    if (!f || X.enCours) return;
    const c = D.controlerFichier(S.etat, { nom: f.name, mime: f.type, taille: f.size });
    if (!c.ok) { X.erreur = c.message; return ctx.rendre(); }
    X.enCours = true; ctx.rendre();
    try {
      const octets = new Uint8Array(await f.arrayBuffer());
      const r = await ctx.ecrire((etat) => D.ajouterDocument(etat, { evenement_id: e.id, nom: f.name, mime: f.type, octets, date: outils.maintenant() }));
      if (!r.ok) X.erreur = r.message; else X.message = '« ' + f.name + ' » ajouté.';
    } catch (x) { echec(x); }
    X.enCours = false; ctx.rendre();
  }
  async function telecharger(d) {
    try {
      const octets = await lire(d);
      if (!octets) X.erreur = INTROUVABLE;
      else { outils.telecharger(d.nom, octets, d.mime); X.message = '« ' + d.nom + ' » envoyé dans tes téléchargements.'; }
    } catch (x) { echec(x); }
    ctx.rendre();
  }
  async function voir(d) {
    if (X.apercu && X.apercu.id === d.id) { fermerApercu(E, outils); return ctx.rendre(); }
    try {
      const octets = await lire(d);
      fermerApercu(E, outils);
      if (!octets) X.erreur = INTROUVABLE; else X.apercu = { id: d.id, url: outils.urlFichier(octets, d.mime) };
    } catch (x) { echec(x); }
    ctx.rendre();
  }
  async function supprimer(d) {
    if (X.apercu && X.apercu.id === d.id) fermerApercu(E, outils);
    const r = await ctx.ecrire((etat) => D.supprimerDocument(etat, { document_id: d.id }));
    X.supprimer = null;
    if (!r.ok) X.erreur = r.message; else X.message = '« ' + d.nom + ' » supprimé.';
    ctx.rendre();
  }

  // 4g-0.56 (planche 3) : une carte par document.
  const carte = (d) => el('section', { class: 'carte bloc doc', 'data-id': 'document-' + d.id },
    el('h2', { class: 'bloc-titre ic-document' }, d.nom),
    el('div', { class: 'note' }, [D.NOMS_TYPES[d.type] || d.type, D.formaterTaille(d.taille), 'ajouté le ' + dateCourte(d.ajoute_le)].join(' · ')),
    el('div', { class: 'actions doc-actions' },
      D.affichable(d) ? el('button', { class: 'sec', 'data-id': 'doc-voir-' + d.id, onclick: () => voir(d) }, X.apercu && X.apercu.id === d.id ? 'Masquer' : 'Voir') : null,
      el('button', { class: 'sec', 'data-id': 'doc-telecharger-' + d.id, onclick: () => telecharger(d) }, 'Télécharger'),
      el('button', { class: 'lien risque', 'data-id': 'doc-supprimer-' + d.id, onclick: () => { X.supprimer = d.id; ctx.rendre(); } }, 'Supprimer')),
    X.supprimer === d.id ? el('div', { class: 'confirm suppr', role: 'alert', 'data-id': 'doc-confirmation' }, el('p', {}, 'Supprimer « ' + d.nom + ' » de l\'application ? C\'est définitif. '), el('div', { class: 'bts' },
      el('button', { class: 'danger', 'data-id': 'doc-confirmer', onclick: () => supprimer(d) }, 'Oui, supprimer'),
      el('button', { class: 'sec', 'data-id': 'doc-garder', onclick: () => { X.supprimer = null; ctx.rendre(); } }, 'Non, le garder'))) : null,
    X.apercu && X.apercu.id === d.id ? el('img', { class: 'apercu-doc', 'data-id': 'doc-apercu', src: X.apercu.url, alt: d.nom }) : null);

  return el('div', {},
    msg ? el('p', { class: 'ok', 'data-id': 'doc-message' }, msg) : null,
    erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'doc-erreur' }, erreur) : null,
    docs.length ? docs.map(carte) : el('p', { class: 'note', 'data-id': 'doc-aucun' }, 'Aucun document.'),
    docs.some((d) => d.type === 'gpx') ? el('p', { class: 'note', 'data-id': 'doc-note-gpx' }, 'GPX : télécharge le fichier, puis ouvre-le avec Strava ou Garmin Connect.') : null,
    actif ? el('section', { class: 'carte bloc' }, el('h2', { class: 'bloc-titre ic-ajout' }, 'Ajouter un PDF, une image ou un GPX'),
      el('label', { class: 'choix-fichier' }, el('span', {}, 'Choisir un fichier'),
        el('input', { type: 'file', 'data-id': 'doc-fichier', 'aria-label': 'Ajouter un document', disabled: X.enCours, onchange: ajouter }))) : null,
    X.enCours ? el('p', { class: 'note', role: 'status' }, 'Enregistrement…') : null,
    el('p', { class: 'note', 'data-id': 'doc-place' }, 'Documents de ce profil : ' + D.formaterTaille(D.totalDocuments(S.etat)) + ' sur 15 Mo. Garde aussi ailleurs tout papier important.'));
}
