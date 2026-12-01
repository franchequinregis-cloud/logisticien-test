// Écran Modèles (étape 3b) : « Mes modèles » (principal) et « Modèles de référence » (secondaire), recherche, filtre par sport,
// favoris en premier, consultation d'un modèle, copie d'une référence en copie personnelle, suppression d'un modèle personnel.
// La modification (créer, renommer, groupes, lignes) arrive en 3c. Rien ici n'écrit sans une action explicite de l'utilisateur.
import * as M from '../src/modeles.js';
import { champSelect, champTexte } from './champs.js';
import { pageEdition, demarrerEdition } from './modeles-edition-ui.js';

export const etatModelesInitial = () => ({
  onglet: 'perso', q: '', sport: '', detail: null, ouvertes: new Set(), confirmer: false, message: null, erreur: null, edition: null, creation: null });
export function reinitModeles(V) { V.onglet = 'perso'; V.q = ''; V.sport = ''; V.detail = null; V.ouvertes.clear(); V.confirmer = false; V.erreur = null; V.edition = null; V.creation = null; }

const dateFr = (iso) => { const [a, m, j] = String(iso).slice(0, 10).split('-'); return `${j}/${m}/${a}`; };
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const texteQuantite = (q, unite) => (['g', 'ml', 'L'].includes(unite) ? `${q} ${unite}` : `× ${q}`);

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
        el('span', { class: 'article-nom' }, m.nom), el('br'),
        el('span', { class: 'note' }, [m.sport_nom, pluriel(m.nb_groupes, 'groupe'), pluriel(m.nb_articles, 'article')].filter(Boolean).join(' · ')),
        m.recu_le ? el('span', { class: 'badge', 'data-id': 'recu-' + k }, 'Reçu le ' + dateFr(m.recu_le)) : null);
      return el('div', { class: 'ligne-modele' }, ouvrir, fav);
    }
    function majZone() {
      const l = liste();
      if (!l.length) {
        const filtre = V.q.trim() !== '' || V.sport !== '';
        return zone.replaceChildren(V.onglet === 'perso' && !filtre
          ? el('div', { 'data-id': 'aucun-modele-perso' }, el('p', { class: 'note' }, 'Aucun modèle personnel pour le moment. Copie un modèle de référence pour commencer.'),
              el('button', { 'data-id': 'vers-references', onclick: () => { V.onglet = 'reference'; ctx.rendre(); } }, 'Voir les modèles de référence'))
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
        : el('div', { class: 'ligne-actions' }, el('button', { 'data-id': 'nouveau-modele', onclick: () => { V.creation = { nom: '', sport_id: '', description: '' }; V.erreur = null; ctx.rendre(); } }, 'Nouveau modèle')),
      recents.length ? el('section', { class: 'carte', 'data-id': 'recents' }, el('h2', {}, 'Récemment utilisés'),
        ...recents.map((r) => el('button', { class: 'ligne', 'data-id': 'recent-' + r.source + '-' + r.id, onclick: () => { V.detail = { source: r.source, id: r.id }; V.ouvertes.clear(); ctx.rendre(); } }, r.nom))) : null,
      el('input', { type: 'text', value: V.q, placeholder: 'Rechercher un modèle', 'aria-label': 'Rechercher un modèle', 'data-id': 'recherche-modeles', oninput: (e) => { V.q = e.target.value; majZone(); } }),
      champSelect(el, V, 'sport', optionsSport, { libelle: 'Sport', id: 'filtre-sport', surChangement: majZone }),
      zone);
  }

  // ---------- Création d'un modèle vierge ----------
  function pageCreation() {
    const f = V.creation;
    const err = el('div', { class: 'erreur-champ', role: 'alert', 'data-id': 'erreur-creation-modele' });
    const montrer = (m) => { err.textContent = m || ''; };
    return el('div', {}, el('h1', {}, 'Nouveau modèle'),
      el('section', { class: 'carte' },
        champTexte(el, f, 'nom', { libelle: 'Nom du modèle', id: 'creation-nom', maxlength: 200, surChangement: () => montrer(null) }),
        champSelect(el, f, 'sport_id', [{ v: '', l: 'Choisir…' }, ...sports.map((s) => ({ v: s.id, l: s.nom }))], { libelle: 'Sport', id: 'creation-sport', surChangement: () => montrer(null) }),
        champTexte(el, f, 'description', { libelle: 'Description (facultative)', id: 'creation-description', maxlength: 2000, multiligne: true }),
        err,
        el('div', { class: 'actions' },
          el('button', { 'data-id': 'creer-modele', onclick: async () => {
            const r = await ctx.ecrire((etat) => M.creerModele(etat, { nom: f.nom, sport_id: f.sport_id, description: f.description, sports }));
            if (!r.ok) return montrer(r.message);
            V.creation = null; V.onglet = 'perso'; V.detail = { source: 'perso', id: r.id }; V.ouvertes.clear();
            demarrerEdition(V, S.etat.lire('modeles_perso', r.id)); // on enchaîne sur la modification : le modèle est vide
            ctx.rendre(); } }, 'Créer le modèle'),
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
        el('summary', {}, g.nom + ' (' + g.nb_articles + ')'),
        g.lignes.length ? g.lignes.map((l) => el('div', { class: 'article ligne-article', 'data-id': 'ligne-' + l.id },
          el('div', { class: 'ligne-corps' },
            el('div', { class: 'article-nom' }, l.nom, ' ', el('span', { class: 'note' }, texteQuantite(l.quantite, l.unite))),
            l.note ? el('div', { class: 'note' }, l.note) : null),
          // Pastilles alignées à droite, l'une au-dessus de l'autre : Indispensable (rouge doux) d'abord. Aucune pastille pour un article facultatif.
          l.statut === 'Indispensable' || l.contenant || l.retire
            ? el('div', { class: 'pastilles' },
                l.statut === 'Indispensable' ? el('span', { class: 'badge indispensable' }, 'Indispensable') : null,
                l.contenant ? el('span', { class: 'badge mobilise' }, 'Contenant à associer') : null,
                l.retire ? el('span', { class: 'badge' }, 'Retiré de la bibliothèque') : null)
            : null))
          : el('p', { class: 'note' }, 'Ce groupe est vide.'));
      d.addEventListener('toggle', (e) => { if (e.target.hasAttribute('open')) V.ouvertes.add(g.id); else V.ouvertes.delete(g.id); });
      return d;
    };

    const actions = [];
    actions.push(el('button', { class: 'sec', 'data-id': 'detail-favori', 'aria-pressed': favActuel ? 'true' : 'false', onclick: async () => {
      const r = await ctx.ecrire((etat) => (source === 'perso'
        ? M.definirFavoriPerso(etat, { id, favori: !favActuel })
        : M.definirFavoriReference(etat, { modele_ref_id: id, favori: !favActuel, references: refs })));
      if (!r.ok) V.erreur = r.message;
      ctx.rendre(); } }, favActuel ? '★ Retirer des favoris' : '☆ Mettre en favori'));
    if (source === 'reference') {
      actions.push(el('button', { 'data-id': 'copier-reference', onclick: async () => {
        const r = await ctx.ecrire((etat) => M.copierModeleReference(etat, { modele, sports }));
        if (!r.ok) { V.erreur = r.message; return ctx.rendre(); }
        V.message = 'Copie créée dans Mes modèles. Tu peux maintenant l\'adapter ; le modèle de référence ne change pas.';
        V.onglet = 'perso'; V.detail = { source: 'perso', id: r.id }; V.ouvertes.clear(); ctx.rendre(); } }, 'Copier dans Mes modèles'));
    } else if (!V.confirmer) {
      actions.push(el('button', { 'data-id': 'modifier-modele', onclick: () => { demarrerEdition(V, modele); ctx.rendre(); } }, 'Modifier'));
      actions.push(el('button', { class: 'lien', 'data-id': 'supprimer-modele', onclick: () => { V.confirmer = true; ctx.rendre(); } }, 'Supprimer ce modèle'));
    } else if (V.confirmer) {
      actions.push(el('div', { class: 'confirm' }, 'Supprimer ce modèle ? Les check-lists déjà créées ne changent pas. ',
        el('button', { class: 'danger', 'data-id': 'confirmer-suppression-modele', onclick: async () => {
          V.confirmer = false;
          const r = await ctx.ecrire((etat) => M.supprimerModele(etat, { id }));
          if (!r.ok) { V.erreur = r.message; return ctx.rendre(); }
          V.message = 'Modèle supprimé.'; V.detail = null; ctx.rendre(); } }, 'Oui, supprimer'),
        el('button', { class: 'sec', 'data-id': 'annuler-suppression-modele', onclick: () => { V.confirmer = false; ctx.rendre(); } }, 'Annuler')));
    }

    return el('div', {}, messageNode, erreurNode,
      el('button', { class: 'lien', 'data-id': 'retour-modeles', onclick: retour }, '← Retour aux modèles'),
      el('section', { class: 'carte' },
        el('h1', { 'data-id': 'detail-titre' }, modele.nom),
        el('div', { class: 'note' }, [sport, source === 'reference' ? 'Modèle de référence' : null].filter(Boolean).join(' · ')),
        source === 'perso' && modele.recu_le ? el('div', { class: 'note', 'data-id': 'detail-recu' }, 'Reçu le ' + dateFr(modele.recu_le)) : null,
        modele.description ? el('p', {}, modele.description) : null,
        el('div', { class: 'note', 'data-id': 'detail-resume' },
          [pluriel(groupes.length, 'groupe'), pluriel(nbArt, 'article') + (nbInd ? ' (dont ' + pluriel(nbInd, 'indispensable') + ')' : '')].join(' · ')),
        el('div', { class: 'actions' }, actions)),
      el('section', { class: 'carte' }, groupes.length ? groupes.map(blocGroupe) : el('p', { class: 'note', 'data-id': 'modele-vide' }, 'Ce modèle est vide.')));
  }
}
