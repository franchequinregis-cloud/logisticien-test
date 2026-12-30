// Écran Modèles (étape 3b) : « Mes modèles » (principal) et « Modèles de référence » (secondaire), recherche, filtre par sport,
// favoris en premier, consultation d'un modèle, copie d'une référence en copie personnelle, suppression d'un modèle personnel.
// La modification (créer, renommer, groupes, lignes) arrive en 3c. Rien ici n'écrit sans une action explicite de l'utilisateur.
import * as M from '../src/modeles.js';
import { champRecherche, champSelect, champTexte } from './champs.js';
import { pageEdition, demarrerEdition, fermerEdition } from './modeles-edition-ui.js';
import { vignettePhoto } from './photos-ui.js';
import { aquarelle, aquarelleGrande } from './aquarelles.js';
import { picto } from './pictos.js';
import { exporterModele, analyserImport, importerModele, nomFichierModele } from '../src/partage.js';
import { TAILLE_MAX_MODELE } from '../src/constantes.js';

export const etatModelesInitial = () => ({
  onglet: 'perso', q: '', sport: '', detail: null, ouvertes: new Set(), confirmer: false, message: null, erreur: null, edition: null, creation: null, importer: false, import: null, importErreur: null });
export function reinitModeles(V, outils) { fermerEdition(V, outils); V.onglet = 'perso'; V.q = ''; V.sport = ''; V.detail = null; V.ouvertes.clear(); V.confirmer = false; V.erreur = null; V.edition = null; V.creation = null; V.importer = false; V.import = null; V.importErreur = null; }

const dateFr = (iso) => { const [a, m, j] = String(iso).slice(0, 10).split('-'); return `${j}/${m}/${a}`; };
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const texteQuantite = (q, unite) => (['g', 'ml', 'L'].includes(unite) ? `${q} ${unite}` : `× ${q}`);

// Modèle de référence dont vient un modèle personnel (4g-0.64) : on remonte « copie_de » (copie de copie comprise). Son aquarelle n'est gardée
// que si le sport n'a pas changé. Si un intermédiaire a été supprimé, la chaîne s'arrête : aquarelle par défaut du sport.
export function origineAquarelle(ctx, m) {
  const refs = ctx.donnees.references || [];
  const vus = new Set();
  let p = ctx.S.etat.lire('modeles_perso', m.id);
  while (p && p.copie_de && !vus.has(p.copie_de)) {
    vus.add(p.copie_de);
    const r = refs.find((x) => x.id === p.copie_de);
    if (r) return r.sport_id === m.sport_id ? r.id : null;
    p = ctx.S.etat.lire('modeles_perso', p.copie_de);
  }
  return null;
}

// Vignette d'un modèle (4g-0.63) : sa photo personnelle, sinon son aquarelle ; silhouette du sport dans l'angle bas droit.
function aquarelleDe(ctx, source, m) {
  const origine = source === 'perso' ? origineAquarelle(ctx, m) : null;
  return origine ? aquarelle('reference', origine, m.sport_id) : aquarelle(source, m.id, m.sport_id);
}

// Image en tête de fiche (4g-0.65) : photo personnelle, sinon grande aquarelle ; si le fichier ne se charge pas (hors ligne), la vignette intégrée.
function imageFiche(ctx, source, modele) {
  if (source === 'perso' && modele.photo_id) return vignettePhoto(ctx, modele.photo_id, 'Photo du modèle', 'fiche-photo-modele', 'vignette mod grand');
  const origine = source === 'perso' ? origineAquarelle(ctx, modele) : null;
  const [s, id] = origine ? ['reference', origine] : [source, modele.id];
  let secours = false;
  return ctx.el('img', { class: 'vignette mod grand', 'data-id': 'fiche-aquarelle', src: aquarelleGrande(s, id, modele.sport_id), alt: '',
    onerror: (e) => { if (!secours) { secours = true; e.target.setAttribute('src', aquarelle(s, id, modele.sport_id)); } } });
}

export function avecVignette(ctx, source, m, dataId, contenu) {
  const perso = source === 'perso' ? ctx.S.etat.lire('modeles_perso', m.id) : null;
  const image = perso && perso.photo_id ? vignettePhoto(ctx, perso.photo_id, 'Photo du modèle', dataId, 'vignette mod')
    : ctx.el('img', { class: 'vignette mod', src: aquarelleDe(ctx, source, m), alt: '' });
  return ctx.el('span', { class: 'mod-carte' },
    ctx.el('span', { class: 'mod-vignette' }, image, m.sport_id ? ctx.el('img', { class: 'mod-sport', src: './images/sport/' + m.sport_id + '.png', alt: m.sport_nom || '' }) : null),
    ctx.el('span', { class: 'mod-texte' }, contenu.filter(Boolean)));
}

export function pageModeles(ctx) {
  const { el, S } = ctx;
  const V = S.mod;
  const refs = ctx.donnees.references || [];
  const sports = ctx.donnees.sports || [];
  const msg = V.message; V.message = null;
  const messageNode = msg ? el('p', { class: 'ok', 'data-id': 'message-modeles' }, msg) : null;
  const erreurNode = V.erreur ? el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-modeles' }, V.erreur) : null;
  V.erreur = null;
  if (V.edition) return pageEdition(ctx);
  if (V.creation) return pageCreation();
  if (V.importer) return pageImport();
  return V.detail ? pageDetail() : pageListe();

  // ---------- Liste ----------
  function pageListe() {
    const zone = el('div', { 'data-id': 'zone-modeles' });
    const liste = () => (V.onglet === 'perso'
      ? M.listerMesModeles(S.etat, { sports, requete: V.q, sport_id: V.sport || null }).map((m) => ({ ...m, source: 'perso' }))
      : M.listerReferences(S.etat, { references: refs, sports, requete: V.q, sport_id: V.sport || null }).map((m) => ({ ...m, source: 'reference' })));

    function carte(m) {
      const k = m.source + '-' + m.id;
      const fav = el('button', { class: 'lien etoile', 'data-id': 'favori-' + k, 'aria-label': (m.favori ? 'Retirer des favoris : ' : 'Mettre en favori : ') + m.nom, 'aria-pressed': m.favori ? 'true' : 'false',
        onclick: async () => {
          const r = await ctx.ecrire((etat) => (m.source === 'perso'
            ? M.definirFavoriPerso(etat, { id: m.id, favori: !m.favori })
            : M.definirFavoriReference(etat, { modele_ref_id: m.id, favori: !m.favori, references: refs })));
          if (!r.ok) V.erreur = r.message;
          ctx.rendre(); } }, m.favori ? '★' : '☆');
      const ouvrir = el('button', { class: 'ligne modele', 'data-id': 'ouvrir-' + k, onclick: () => { V.detail = { source: m.source, id: m.id }; V.ouvertes.clear(); V.confirmer = false; ctx.rendre(); } },
        avecVignette(ctx, m.source, m, 'photo-modele-' + k, [el('span', { class: 'article-nom' }, m.nom),
          el('span', { class: 'note' }, [pluriel(m.nb_groupes, 'groupe'), pluriel(m.nb_articles, 'article')].join(' · ')),
          m.recu_le ? el('span', { class: 'badge', 'data-id': 'recu-' + k }, 'Reçu le ' + dateFr(m.recu_le)) : null]));
      return el('div', { class: 'ligne-modele' }, ouvrir, fav);
    }
    function majZone() {
      const l = liste();
      if (!l.length) {
        const filtre = V.q.trim() !== '' || V.sport !== '';
        return zone.replaceChildren(V.onglet === 'perso' && !filtre
          ? el('div', { class: 'aucun-modele', 'data-id': 'aucun-modele-perso' }, el('p', { class: 'note' }, 'Aucun modèle personnel pour le moment. Copie un modèle de référence pour commencer.'),
              el('button', { class: 'sec', 'data-id': 'vers-references', onclick: () => { V.onglet = 'reference'; ctx.rendre(); } }, 'Voir les modèles de référence'))
          : el('p', { class: 'note', 'data-id': 'aucun-resultat-modeles' }, 'Aucun modèle ne correspond à cette recherche.'));
      }
      zone.replaceChildren(el('div', {}, l.map(carte)));
    }
    majZone();

    const recents = M.listerRecents(S.etat, { references: refs, sports });
    const optionsSport = [{ v: '', l: 'Tous les sports' }, ...sports.map((s) => ({ v: s.id, l: s.nom }))];
    return el('div', {}, el('h1', {}, 'Modèles'), messageNode, erreurNode,
      el('div', { class: 'segment' },
        el('button', { class: 'seg' + (V.onglet === 'perso' ? ' actif' : ''), 'data-id': 'onglet-perso', 'aria-pressed': V.onglet === 'perso' ? 'true' : 'false', onclick: () => { V.onglet = 'perso'; ctx.rendre(); } }, 'Mes modèles'),
        el('button', { class: 'seg' + (V.onglet === 'reference' ? ' actif' : ''), 'data-id': 'onglet-reference', 'aria-pressed': V.onglet === 'reference' ? 'true' : 'false', onclick: () => { V.onglet = 'reference'; ctx.rendre(); } }, 'Modèles de référence')),
      V.onglet === 'reference' ? el('p', { class: 'note' }, 'Fournis avec l\'application, non modifiables. Copie-en un dans Mes modèles pour l\'adapter.')
        : el('div', { class: 'ligne-actions mod-actions' },
            el('button', { 'data-id': 'nouveau-modele', onclick: () => { V.creation = { depart: '', nom: '', sport_id: '', description: '', propose: { nom: '', sport_id: '', description: '' } }; V.erreur = null; ctx.rendre(); } }, 'Nouveau modèle'),
            el('button', { class: 'sec', 'data-id': 'importer-modele', onclick: () => { V.importer = true; V.import = null; V.importErreur = null; ctx.rendre(); } }, 'Importer un modèle reçu')),
      recents.length ? el('section', { class: 'recents', 'data-id': 'recents' }, el('h2', {}, 'Récemment utilisés'),
        el('div', { class: 'puces' }, recents.map((r) => el('button', { class: 'puce', type: 'button', 'data-id': 'recent-' + r.source + '-' + r.id, onclick: () => { V.detail = { source: r.source, id: r.id }; V.ouvertes.clear(); ctx.rendre(); } },
          r.sport_id ? el('img', { src: './images/sport/' + r.sport_id + '.png', alt: '' }) : null, el('span', {}, r.nom))))) : null,
      champRecherche(el, { value: V.q, placeholder: 'Rechercher un modèle', 'aria-label': 'Rechercher un modèle', 'data-id': 'recherche-modeles' }, (t) => { V.q = t; majZone(); }).bloc,
      champSelect(el, V, 'sport', optionsSport, { libelle: 'Sport', id: 'filtre-sport', surChangement: majZone }),
      zone);
  }

  // ---------- Import d'un modèle reçu (fichier .txt) ----------
  async function lireFichierModele(fichier) {
    V.import = null; V.importErreur = null;
    try {
      if (fichier.size > TAILLE_MAX_MODELE) V.importErreur = 'Le fichier dépasse 1 Mo : import refusé.';
      else {
        const texte = await fichier.text();
        const a = analyserImport(texte, S.etat, { sports });
        if (a.ok) V.import = { texte, apercu: a.apercu }; else V.importErreur = a.message;
      }
    } catch (e) { V.importErreur = 'Impossible de lire ce fichier : ' + ((e && e.message) || e); }
    ctx.rendre();
  }
  async function confirmerImport() {
    const texte = V.import.texte;
    V.import = null;
    const r = await ctx.ecrire((etat) => importerModele(etat, texte, { sports, recuLe: ctx.outils.maintenant() }));
    if (!r.ok) { V.importErreur = r.message; return ctx.rendre(); }
    V.importer = false;
    V.message = 'Modèle importé : « ' + r.apercu.nom_final + ' ». Il est dans Mes modèles, tu peux l\'adapter.';
    V.detail = { source: 'perso', id: r.modele_id }; V.ouvertes.clear(); ctx.rendre();
  }
  // Écran pour importer un modèle reçu (4g-0.31) : on y arrive par « Importer un modèle reçu » ; l'aperçu et les refus s'y affichent.
  function pageImport() {
    return el('div', {}, messageNode, erreurNode,
      el('div', { class: 'zone-titre modele' },
        el('button', { class: 'rond-retour', 'data-id': 'retour-import', 'aria-label': 'Retour aux modèles', onclick: () => { V.importer = false; V.import = null; V.importErreur = null; ctx.rendre(); } }, '‹'),
        el('div', { class: 'zt-texte' }, el('h1', {}, 'Modèles'))),
      sectionImport());
  }
  function sectionImport() {
    const ap = V.import && V.import.apercu;
    const nomSport = (sports.find((x) => x.id === (ap && ap.sport_id)) || {}).nom || '';
    return el('section', { class: 'carte import-modele', 'data-id': 'import-modele' }, el('h2', {}, 'Importer un modèle reçu'),
      V.importErreur ? el('div', { class: 'erreur-champ bloc-erreur', role: 'alert', 'data-id': 'erreur-import-modele' }, V.importErreur) : null,
      ap ? el('div', { 'data-id': 'apercu-import-modele' },
          el('p', {}, 'Voici ce qui va être ajouté à Mes modèles :'),
          el('p', { class: 'article-nom import-nom', 'data-id': 'apercu-import-nom' }, ap.nom_final),
          ap.nom_final !== ap.nom_importe ? el('p', { class: 'note' }, 'Un modèle « ' + ap.nom_importe + ' » existe déjà : le nouveau est numéroté, rien n\'est remplacé.') : null,
          el('p', { class: 'note' }, [nomSport, pluriel(ap.nb_groupes, 'groupe'), pluriel(ap.nb_articles, 'article')].filter(Boolean).join(' · ')),
          ap.articles_perso_crees.length ? el('p', { class: 'note', 'data-id': 'apercu-import-crees' }, 'Articles personnels créés chez toi : ' + ap.articles_perso_crees.join(', ') + '.') : null,
          ap.articles_perso_reutilises.length ? el('p', { class: 'note' }, 'Articles déjà connus, réutilisés : ' + ap.articles_perso_reutilises.join(', ') + '.') : null,
          ...ap.avertissements.map((a) => el('p', { class: 'note', 'data-id': 'apercu-import-avertissement' }, a)),
          el('div', { class: 'actions' },
            el('button', { 'data-id': 'confirmer-import-modele', onclick: confirmerImport }, 'Importer dans Mes modèles'),
            el('button', { class: 'sec', 'data-id': 'annuler-import-modele', onclick: () => { V.import = null; V.importErreur = null; ctx.rendre(); } }, 'Annuler')))
        : el('div', {}, el('p', { class: 'note' }, 'Choisis le fichier .txt reçu (WhatsApp, courriel…). Rien n\'est ajouté avant ta confirmation ; un modèle déjà présent n\'est jamais remplacé.'),
            champFichier()));
  }

  function champFichier() {
    const champ = el('input', { type: 'file', accept: '.txt,.json,text/plain,application/json', hidden: 'hidden', 'aria-label': 'Choisir un modèle reçu', 'data-id': 'fichier-modele',
      onchange: (e) => { const f = e.target.files && e.target.files[0]; if (f) lireFichierModele(f); } });
    return el('div', {}, champ, el('button', { 'data-id': 'choisir-fichier-modele', onclick: () => champ.click() }, 'Choisir un fichier'));
  }

  // ---------- Nouveau modèle : vide, ou parti d'un modèle existant (« Partir de ») ----------
  // « Partir de » ne propose que mes modèles (4g-0.32) : une référence se copie depuis sa fiche.
  function modeleDeDepart(depart) { return S.etat.lire('modeles_perso', depart); }
  // Au changement de départ : nom, sport et description sont préremplis, sans écraser ce qui a été saisi à la main.
  function changerDepart(f) {
    const m = f.depart ? modeleDeDepart(f.depart) : null;
    const propose = m ? { nom: M.nomDeCopie(S.etat, m.nom), sport_id: m.sport_id, description: m.description || '' } : { nom: '', sport_id: '', description: '' };
    for (const k of Object.keys(propose)) if (f[k] === '' || f[k] === f.propose[k]) f[k] = propose[k];
    f.propose = propose;
    ctx.rendre();
  }
  function pageCreation() {
    const f = V.creation;
    const err = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-creation-modele' });
    const montrer = (m) => { err.textContent = m || ''; };
    const miens = M.listerMesModeles(S.etat, { sports });
    const departs = [{ v: '', l: 'Un modèle vide' },
      ...sports.map((sp) => ({ groupe: sp.nom, image: './images/sport/' + sp.id + '.png', options: miens.filter((m) => m.sport_id === sp.id).map((m) => ({ v: m.id, l: m.nom })) }))
        .filter((g) => g.options.length)];

    async function creer() {
      if (!f.depart) {
        const r = await ctx.ecrire((etat) => M.creerModele(etat, { nom: f.nom, sport_id: f.sport_id, description: f.description, sports }));
        if (!r.ok) return montrer(r.message);
        V.creation = null; V.onglet = 'perso'; V.detail = { source: 'perso', id: r.id }; V.ouvertes.clear();
        demarrerEdition(V, S.etat.lire('modeles_perso', r.id)); // on enchaîne sur la modification : le modèle est vide
        return ctx.rendre();
      }
      const modele = modeleDeDepart(f.depart);
      if (!modele) return montrer('Le modèle de départ n\'existe plus.');
      let photo;
      if (modele.photo_id) {
        try { const p = await ctx.db.lirePhoto(S.etat.profilId, modele.photo_id); if (p && p.octets) photo = p.octets; } catch (_) {}
      }
      const r = await ctx.ecrire((etat) => M.copierModele(etat, { modele, nom: f.nom, sport_id: f.sport_id, description: f.description, sports, photo }));
      if (!r.ok) return montrer(r.message);
      V.message = 'Modèle créé. Tu peux maintenant l\'adapter ; « ' + modele.nom + ' » ne change pas.'
        + (modele.photo_id && !photo ? ' Sa photo n\'a pas pu être copiée.' : '');
      V.creation = null; V.onglet = 'perso'; V.detail = { source: 'perso', id: r.id }; V.ouvertes.clear(); ctx.rendre();
    }

    return el('div', {}, el('h1', {}, 'Nouveau modèle'),
      el('section', { class: 'carte' },
        champSelect(el, f, 'depart', departs, { libelle: 'Partir de', id: 'creation-depart', surChangement: () => changerDepart(f) }),
        el('p', { class: 'note', 'data-id': 'creation-vers-references' }, 'Pour partir d\'un modèle de référence : ouvre-le dans « Modèles de référence », puis « Copier dans Mes modèles ».'),
        f.depart ? null : el('p', { class: 'note', 'data-id': 'creation-aide' }, 'Après la création, ajoute d\'abord un groupe (ex. Vêtements, Nutrition) : les articles se rangent dedans.'),
        champTexte(el, f, 'nom', { libelle: 'Nom du modèle', id: 'creation-nom', maxlength: 200, surChangement: () => montrer(null) }),
        champSelect(el, f, 'sport_id', [{ v: '', l: 'Choisir…' }, ...sports.map((s) => ({ v: s.id, l: s.nom }))], { libelle: 'Sport', id: 'creation-sport', surChangement: () => montrer(null) }),
        champTexte(el, f, 'description', { libelle: 'Description (facultative)', id: 'creation-description', maxlength: 2000, multiligne: true }),
        err,
        el('div', { class: 'actions empile' },
          el('button', { 'data-id': 'creer-modele', onclick: creer }, 'Créer le modèle'),
          el('button', { class: 'sec', 'data-id': 'annuler-creation-modele', onclick: () => { V.creation = null; ctx.rendre(); } }, 'Annuler'))));
  }

  // ---------- Consultation ----------
  function pageDetail() {
    const { source, id } = V.detail;
    const modele = source === 'perso' ? S.etat.lire('modeles_perso', id) : refs.find((x) => x.id === id);
    if (!modele) { V.detail = null; return pageListe(); } // modèle disparu (supprimé) : retour à la liste
    const sport = (sports.find((s) => s.id === modele.sport_id) || {}).nom || '';
    const groupes = M.lignesAffichables(S.etat, modele);
    const toutes = groupes.flatMap((g) => g.lignes);
    const nbArt = groupes.reduce((n, g) => n + g.nb_articles, 0); // nombre réel d'articles (quantités comptées)
    const nbInd = toutes.filter((l) => l.statut === 'Indispensable').reduce((n, l) => n + M.poidsArticles(l.unite, l.quantite), 0);
    const favActuel = source === 'perso' ? !!modele.favori : S.etat.lister('favoris_reference').some((f) => f.modele_ref_id === id);
    const retour = () => { V.detail = null; V.confirmer = false; ctx.rendre(); };

    const blocGroupe = (g) => {
      const d = el('details', { class: 'categorie', open: V.ouvertes.has(g.id), 'data-id': 'groupe-' + g.id },
        el('summary', {}, el('span', { class: 'gr-nom' }, g.nom), el('span', { class: 'gr-nb' }, String(g.nb_articles))),
        g.lignes.length ? g.lignes.map((l) => el('div', { class: 'article ligne-article', 'data-id': 'ligne-' + l.id },
          picto(el, S.etat, l.ref, 'fiche-picto-' + l.id, 'encadre'),
          el('div', { class: 'ligne-corps' },
            el('div', { class: 'article-nom' }, l.nom, ' ', el('span', { class: 'note' }, texteQuantite(l.quantite, l.unite))),
            l.note ? el('div', { class: 'note' }, l.note) : null),
          // Pastilles alignées à droite, l'une au-dessus de l'autre : Indispensable (rouge doux) d'abord. Aucune pastille pour un article facultatif.
          l.statut === 'Indispensable' || l.contenant || l.retire
            ? el('div', { class: 'pastilles' },
                l.statut === 'Indispensable' ? el('span', { class: 'badge indispensable' }, 'Indispensable') : null,
                l.contenant ? el('span', { class: 'badge mobilise' }, 'Contenant') : null,
                l.retire ? el('span', { class: 'badge' }, 'Retiré de la bibliothèque') : null)
            : null))
          : el('p', { class: 'note' }, 'Ce groupe est vide.'));
      d.addEventListener('toggle', (e) => { if (e.target.hasAttribute('open')) V.ouvertes.add(g.id); else V.ouvertes.delete(g.id); });
      return d;
    };

    const actions = [];
    const partager = async () => {
      let texte;
      try { texte = exporterModele(S.etat, modele, { bibliothequeVersion: ctx.donnees.bib.version }); } catch (e) { V.erreur = 'Ce modèle ne peut pas être partagé : ' + ((e && e.message) || e); return ctx.rendre(); }
      const nom = nomFichierModele(modele.nom);
      try {
        const r = await ctx.outils.partagerFichier(nom, texte, 'text/plain', modele.nom);
        if (r === 'partage') V.message = 'Modèle partagé.';
        else if (r === 'telechargement') V.message = 'Le partage direct n\'est pas disponible ici : le fichier « ' + nom + ' » a été enregistré dans tes téléchargements. Envoie-le par WhatsApp ou par courriel.';
      } catch (e) { V.erreur = 'Le partage a échoué : ' + ((e && e.message) || e); }
      ctx.rendre();
    };
    actions.push(el('button', { class: 'sec', 'data-id': 'detail-favori', 'aria-pressed': favActuel ? 'true' : 'false', onclick: async () => {
      const r = await ctx.ecrire((etat) => (source === 'perso'
        ? M.definirFavoriPerso(etat, { id, favori: !favActuel })
        : M.definirFavoriReference(etat, { modele_ref_id: id, favori: !favActuel, references: refs })));
      if (!r.ok) V.erreur = r.message;
      ctx.rendre(); } }, favActuel ? '★ Retirer des favoris' : '☆ Mettre en favori'));
    actions.push(el('button', { class: 'sec', 'data-id': 'partager-modele', onclick: partager }, 'Partager ce modèle'));
    if (source === 'reference') {
      actions.push(el('button', { 'data-id': 'copier-reference', onclick: async () => {
        const r = await ctx.ecrire((etat) => M.copierModeleReference(etat, { modele, sports }));
        if (!r.ok) { V.erreur = r.message; return ctx.rendre(); }
        V.message = 'Copie créée dans Mes modèles. Tu peux maintenant l\'adapter ; le modèle de référence ne change pas.';
        V.onglet = 'perso'; V.detail = { source: 'perso', id: r.id }; V.ouvertes.clear(); ctx.rendre(); } }, 'Copier dans Mes modèles'));
    } else if (!V.confirmer) {
      actions.push(el('button', { 'data-id': 'modifier-modele', onclick: () => { demarrerEdition(V, modele); ctx.rendre(); } }, 'Modifier'));
      actions.push(el('button', { class: 'lien risque', 'data-id': 'supprimer-modele', onclick: () => { V.confirmer = true; ctx.rendre(); } }, 'Supprimer ce modèle'));
    } else if (V.confirmer) {
      actions.push(el('div', { class: 'confirm suppr', role: 'alert' }, el('p', {}, 'Supprimer ce modèle ? Les check-lists déjà créées ne changent pas. '), el('div', { class: 'bts' },
        el('button', { class: 'danger', 'data-id': 'confirmer-suppression-modele', onclick: async () => {
          V.confirmer = false;
          const r = await ctx.ecrire((etat) => M.supprimerModele(etat, { id }));
          if (!r.ok) { V.erreur = r.message; return ctx.rendre(); }
          V.message = 'Modèle supprimé.'; V.detail = null; ctx.rendre(); } }, 'Oui, supprimer'),
        el('button', { class: 'sec', 'data-id': 'annuler-suppression-modele', onclick: () => { V.confirmer = false; ctx.rendre(); } }, 'Annuler'))));
    }

    return el('div', {},
      el('div', { class: 'zone-titre modele' },
        el('button', { class: 'rond-retour', 'data-id': 'retour-modeles', 'aria-label': 'Retour aux modèles', onclick: retour }, '‹'),
        el('div', { class: 'zt-texte' }, el('h1', { 'data-id': 'detail-titre' }, modele.nom),
          el('p', { class: 'zt-sport' }, modele.sport_id ? el('img', { src: './images/sport/' + modele.sport_id + '.png', alt: '' }) : null,
            el('span', {}, [sport, source === 'reference' ? 'Modèle de référence' : null].filter(Boolean).join(' · '))))),
      messageNode, erreurNode,
      el('section', { class: 'carte fiche-modele' },
        imageFiche(ctx, source, modele),
        source === 'perso' && modele.recu_le ? el('div', { class: 'note', 'data-id': 'detail-recu' }, 'Reçu le ' + dateFr(modele.recu_le)) : null,
        modele.description ? el('p', {}, modele.description) : null,
        el('div', { class: 'note', 'data-id': 'detail-resume' },
          [pluriel(groupes.length, 'groupe'), pluriel(nbArt, 'article') + (nbInd ? ' (dont ' + pluriel(nbInd, 'indispensable') + ')' : '')].join(' · ')),
        el('div', { class: 'actions empile' }, actions)),
      el('section', { class: 'carte fiche-groupes' }, groupes.length ? groupes.map(blocGroupe) : el('p', { class: 'note', 'data-id': 'modele-vide' }, 'Ce modèle est vide.')));
  }
}
