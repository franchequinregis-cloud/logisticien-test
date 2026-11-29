// Page de test de l'étape 1c (téléphone). Aucune interface finale : seulement de quoi vérifier la couche de données.
import { DbIndexedDB } from './src/db.js';
import { chargerEtat, executer, empreinte } from './src/session.js';
import * as Ops from './src/operations.js';
import * as Prefs from './src/prefs.js';
import * as Sauv from './src/sauvegarde.js';
import * as Part from './src/partage.js';
import { reinitialiserIds } from './src/ids.js';

const VERSION = '1c-0.2 (29/11/2026)';
const CLE_ATTENDU = 'logisticien-1c-attendu-sauvegarde';
const NOM_BASE_TEST = 'logisticien-v1-test';
const $ = (id) => document.getElementById(id);
$('ver').textContent = VERSION;
const sortie = (id, t) => { $(id).textContent = t; };
const verdict = (id, ok, t) => { $(id).innerHTML = `<span class="${ok ? 'ok' : 'ko'}">${ok ? '✔' : '✘'} ${t}</span>`; };

let donnees = null;
async function chargerDonnees() {
  if (donnees) return donnees;
  const lire = async (f) => { const r = await fetch('./data/' + f); if (!r.ok) throw new Error('Données introuvables : ' + f); return r.json(); };
  donnees = { bib: await lire('bibliotheque.json'), modeles: await lire('modeles_reference.json'), sports: await lire('sports.json') };
  return donnees;
}
let dbCache = null;
async function db() { if (!dbCache) dbCache = await new DbIndexedDB(NOM_BASE_TEST).ouvrir(); return dbCache; }
const message = (e) => (e && e.message) ? e.message : String(e);
function lireAttendu() { try { return JSON.parse(localStorage.getItem(CLE_ATTENDU) || 'null'); } catch (_) { return null; } }
function noterAttendu(o) { try { localStorage.setItem(CLE_ATTENDU, JSON.stringify(o)); return true; } catch (_) { return false; } }
// Compare l'état actuel d'un profil à l'empreinte notée au moment de la sauvegarde.
async function comparerAttendu() {
  const att = lireAttendu();
  if (!att) return { ok: null, texte: 'Pas d\'empreinte de référence : refais d\'abord une sauvegarde avec cette version de la page (1c-0.2).' };
  const d = await chargerDonnees(); const base = await db();
  if (!(await base.listerProfils()).some((p) => p.id === att.profil)) return { ok: false, texte: 'Le profil sauvegardé est introuvable dans la base.' };
  const now = empreinte(await chargerEtat(base, d.bib.articles, att.profil));
  const ok = now.hash === att.hash && JSON.stringify(now.compteurs) === JSON.stringify(att.compteurs);
  return { ok, texte: `Référence (sauvegarde du ${att.le}) : ${att.hash}\nÉtat actuel : ${now.hash}\n${JSON.stringify(now.compteurs)}` };
}

// Profil actif de la base de test : le premier ; créé s'il n'existe pas.
async function profilActif() {
  const d = await chargerDonnees(); const base = await db();
  let profils = await base.listerProfils();
  if (!profils.length) {
    reinitialiserIds();
    const e0 = await chargerEtat(base, d.bib.articles, null);
    const r = await executer(base, e0, Ops.creerProfil(e0, { nom: 'Test 1c' }));
    if (!r.ok) throw new Error(r.message);
    profils = await base.listerProfils();
  }
  return chargerEtat(base, d.bib.articles, profils[0].id);
}

function telecharger(nom, texte, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([texte], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = nom; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
const dateCourte = () => new Date().toISOString().slice(0, 10);
const lireFichier = (input) => new Promise((res, rej) => {
  const f = input.files && input.files[0]; if (!f) return rej(new Error('Aucun fichier choisi'));
  const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Lecture du fichier impossible')); r.readAsText(f);
});

// ---- 0. Stockage
$('b-stock').onclick = async () => {
  try {
    const s = navigator.storage;
    const est = s && s.estimate ? await s.estimate() : null;
    const pers = s && s.persisted ? await s.persisted() : null;
    sortie('o-stock', `IndexedDB disponible : ${typeof indexedDB !== 'undefined'}\nStockage persistant accordé : ${pers}\nUtilisé : ${est ? Math.round(est.usage / 1024) + ' Ko' : '?'} sur ${est ? Math.round(est.quota / 1048576) + ' Mo' : '?'}\nContexte sécurisé (https) : ${window.isSecureContext}`);
  } catch (e) { sortie('o-stock', 'Erreur : ' + message(e)); }
};
$('b-persist').onclick = async () => {
  try { const r = navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : null; sortie('o-stock', 'Réponse à persist() : ' + r + '\n(refusé = comportement déjà constaté le 26/11 ; la sauvegarde JSON reste le filet de sécurité)'); }
  catch (e) { sortie('o-stock', 'Erreur : ' + message(e)); }
};

// ---- 1. Tests automatiques
let testsCharges = false;
$('b-tests').onclick = async () => {
  $('b-tests').disabled = true; sortie('o-tests', 'Exécution…'); $('r-tests').textContent = '';
  try {
    await chargerDonnees();
    const harnais = await import('./tests/harnais.js');
    if (!testsCharges) {
      await import('./tests/donnees.test.js'); await import('./tests/calculs.test.js'); await import('./tests/operations.test.js');
      await import('./tests/prefs.test.js'); await import('./tests/sauvegarde.test.js'); await import('./tests/partage.test.js');
      const contrat = await import('./tests/db.test.js'); // enregistre aussi le contrat sur la base en mémoire
      contrat.contratDb('IndexedDB', async () => new DbIndexedDB('logisticien-v1-test-contrat').ouvrir());
      testsCharges = true;
    }
    const lignes = [];
    const tout = await harnais.lancer((l) => lignes.push(l));
    reinitialiserIds();
    verdict('r-tests', tout, lignes[lignes.length - 1]);
    sortie('o-tests', lignes.join('\n'));
  } catch (e) { verdict('r-tests', false, 'Erreur : ' + message(e)); }
  $('b-tests').disabled = false;
};

// ---- 2. Scénario
$('b-scen-a').onclick = async () => {
  sortie('o-scen', 'Scénario en cours…');
  try {
    const base = await db(); await base.toutVider();
    const { creerProfilEtCharger, scenario } = await import('./tests/db.test.js');
    const etat = await creerProfilEtCharger(base, 'Test 1c');
    await scenario(base, etat);
    const et = empreinte(etat);
    await base.ecrireMeta('scenario_attendu', { profil: etat.profilId, ...et, le: new Date().toISOString() });
    verdict('r-scen', true, 'Scénario écrit dans la base.');
    sortie('o-scen', `Empreinte : ${et.hash}\n${JSON.stringify(et.compteurs, null, 1)}\n\nÀ présent : ferme complètement Chrome, rouvre cette page, puis touche « B ».`);
  } catch (e) { verdict('r-scen', false, 'Échec : ' + message(e)); sortie('o-scen', e && e.stack || ''); }
};
$('b-scen-b').onclick = async () => {
  try {
    const d = await chargerDonnees(); const base = await db();
    sortie('o-scen', '');
    const att = await base.lireMeta('scenario_attendu');
    if (!att) {
      const c = await comparerAttendu();
      if (c.ok === null) return verdict('r-scen', false, 'Aucun scénario enregistré : lance d\'abord A.');
      verdict('r-scen', c.ok, c.ok ? 'Le profil restauré est identique à celui qui a été sauvegardé.' : 'DIFFÉRENCE entre le profil restauré et celui qui a été sauvegardé.');
      return sortie('o-scen', c.texte);
    }
    const etat = await chargerEtat(base, d.bib.articles, att.profil);
    const now = empreinte(etat);
    const ok = now.hash === att.hash && JSON.stringify(now.compteurs) === JSON.stringify(att.compteurs);
    verdict('r-scen', ok, ok ? 'Les données relues sont identiques à celles écrites.' : 'DIFFÉRENCE entre ce qui a été écrit et ce qui est relu.');
    sortie('o-scen', `Écrit le ${att.le}\nAttendu : ${att.hash}\nRelu : ${now.hash}\n${JSON.stringify(now.compteurs, null, 1)}`);
  } catch (e) { verdict('r-scen', false, 'Erreur : ' + message(e)); }
};
$('b-raz').onclick = async () => {
  if (!confirm('Effacer UNIQUEMENT la base de test « ' + NOM_BASE_TEST + ' » ? (aucune autre donnée n\'est touchée)')) return;
  try { const base = await db(); await base.toutVider(); verdict('r-scen', true, 'Base de test effacée.'); } catch (e) { verdict('r-scen', false, message(e)); }
};

// ---- 3. Sauvegarde / restauration
async function majRappel() {
  try {
    const base = await db(); if (!(await base.listerProfils()).length) { $('rappel').textContent = 'Aucun profil dans la base de test.'; return; }
    const etat = await profilActif(); const r = Prefs.rappelSauvegarde(etat);
    $('rappel').textContent = r.afficher ? `🔔 Dernière sauvegarde il y a ${r.jours} jours${r.jamais ? ' (jamais sauvegardé)' : ''} : pense à sauvegarder.` : `Sauvegarde à jour (${r.jours} jour(s) depuis la référence).`;
  } catch (e) { $('rappel').textContent = 'Erreur : ' + message(e); }
}
async function sauvegarder(tous) {
  try {
    const d = await chargerDonnees(); const base = await db();
    const etat = await profilActif();
    const { objet } = await Sauv.exporterSauvegarde(base, { profilIds: tous ? null : [etat.profilId], bibliothequeVersion: d.bib.version });
    const texte = Sauv.versTexte(objet);
    const apres = empreinte(await chargerEtat(base, d.bib.articles, etat.profilId)); // état APRÈS la mise à jour de la date de sauvegarde
    const note = noterAttendu({ profil: etat.profilId, ...apres, le: new Date().toISOString() });
    telecharger(`LOGISTICIEN_sauvegarde_${dateCourte()}.json`, texte);
    sortie('o-sauv', `Sauvegarde créée : ${objet.profils.length} profil(s), ${Math.round(texte.length / 1024)} Ko.\nRetrouve le fichier dans les Téléchargements du téléphone.\nEmpreinte de référence ${note ? 'notée' : 'NON notée (stockage local refusé)'} : ${apres.hash}`);
    majRappel();
  } catch (e) { sortie('o-sauv', 'Erreur : ' + message(e)); }
}
$('b-sauv-un').onclick = () => sauvegarder(false);
$('b-sauv-tous').onclick = () => sauvegarder(true);
let analyseResto = null;
$('f-resto').onchange = async () => {
  analyseResto = null; $('b-resto-ok').disabled = true;
  try {
    const base = await db(); const texte = await lireFichier($('f-resto'));
    const a = Sauv.analyserSauvegarde(texte, { profilsExistants: await base.listerProfils() });
    if (!a.ok) return sortie('o-sauv', 'REFUSÉ : ' + a.message);
    analyseResto = a;
    const l = a.apercu.profils.map((p) => `• ${p.nom} : ${p.action === 'remplacer' ? 'REMPLACE le profil existant' : 'sera créé'} (${p.compteurs.inventaire} articles en inventaire, ${p.compteurs.contenants} contenants, ${p.compteurs.modeles} modèles, ${p.compteurs.evenements} événements)`).join('\n');
    sortie('o-sauv', `Sauvegarde du ${a.apercu.cree_le}\n${l}\n\nUne copie automatique des profils remplacés sera faite avant. Touche « Confirmer la restauration » pour continuer.`);
    $('b-resto-ok').disabled = false;
  } catch (e) { sortie('o-sauv', 'Erreur : ' + message(e)); }
};
$('b-resto-ok').onclick = async () => {
  if (!analyseResto) return;
  try {
    const base = await db(); const r = await Sauv.restaurer(base, analyseResto);
    analyseResto = null; $('b-resto-ok').disabled = true;
    let ctrl = '';
    try { const c = await comparerAttendu(); ctrl = c.ok === null ? '\n' + c.texte : `\n${c.ok ? '✔ Contrôle : le profil restauré est identique à celui qui a été sauvegardé.' : '✘ Contrôle : DIFFÉRENCE avec le profil sauvegardé.'}\n${c.texte}`; } catch (e) { ctrl = '\nContrôle impossible : ' + message(e); }
    sortie('o-sauv', 'Restauration terminée.' + (r.copie_auto ? `\nCopie automatique conservée : ${r.copie_auto} (voir « copies automatiques »).` : '') + ctrl);
    majRappel();
  } catch (e) { sortie('o-sauv', 'Échec (rien n\'a été modifié) : ' + message(e)); }
};
$('b-copies').onclick = async () => {
  try {
    const base = await db(); const copies = await base.listerSauvegardesAuto();
    if (!copies.length) return sortie('o-sauv', 'Aucune copie automatique.');
    sortie('o-sauv', 'Copies automatiques (les 3 dernières) : ' + copies.map((c) => `${c.id} — ${c.raison}`).join(' | ') + '\nTéléchargement de la plus récente…');
    telecharger(`LOGISTICIEN_copie_securite_${dateCourte()}.json`, Sauv.versTexte(copies[0].contenu));
  } catch (e) { sortie('o-sauv', 'Erreur : ' + message(e)); }
};

// ---- 4. Partage de modèle
(async () => {
  try { const d = await chargerDonnees(); $('s-modele').innerHTML = d.modeles.modeles.map((m, i) => `<option value="${i}">${m.nom}</option>`).join(''); majRappel(); }
  catch (e) { sortie('o-part', 'Données non chargées : ' + message(e)); }
})();
async function texteModele() {
  const d = await chargerDonnees(); const etat = await profilActif();
  const m = d.modeles.modeles[Number($('s-modele').value)];
  return { m, texte: Part.exporterModele(etat, m, { bibliothequeVersion: d.bib.version }) };
}
$('b-export-dl').onclick = async () => {
  try { const { m, texte } = await texteModele(); telecharger(`LOGISTICIEN_modele_${m.id}.txt`, texte, 'text/plain'); sortie('o-part', `Fichier créé : ${Math.round(texte.length / 1024)} Ko.`); }
  catch (e) { sortie('o-part', 'Erreur : ' + message(e)); }
};
$('b-export').onclick = async () => {
  try {
    const { m, texte } = await texteModele();
    const fichier = new File([texte], `LOGISTICIEN_modele_${m.id}.txt`, { type: 'text/plain' });
    if (navigator.canShare && navigator.canShare({ files: [fichier] })) { await navigator.share({ files: [fichier], title: m.nom }); sortie('o-part', 'Menu Partager ouvert.'); }
    else sortie('o-part', 'Le partage de fichier n\'est pas disponible ici : utilise « Télécharger le .txt ».');
  } catch (e) { sortie('o-part', (e && e.name === 'AbortError') ? 'Partage annulé.' : 'Erreur : ' + message(e)); }
};
let texteImport = null;
$('f-import').onchange = async () => { try { $('t-import').value = await lireFichier($('f-import')); sortie('o-part', 'Fichier lu. Touche « Analyser ».'); } catch (e) { sortie('o-part', message(e)); } };
$('b-import-an').onclick = async () => {
  texteImport = null; $('b-import-ok').disabled = true;
  try {
    const d = await chargerDonnees(); const etat = await profilActif();
    const t = $('t-import').value;
    const a = Part.analyserImport(t, etat, { sports: d.sports.sports });
    if (!a.ok) return sortie('o-part', 'REFUSÉ : ' + a.message);
    const p = a.apercu;
    texteImport = t; $('b-import-ok').disabled = false;
    sortie('o-part', `Modèle : « ${p.nom_final} »${p.nom_final !== p.nom_importe ? ` (renommé, « ${p.nom_importe} » existe déjà)` : ''}\n${p.nb_groupes} groupes, ${p.nb_lignes} lignes\nArticles perso créés : ${p.articles_perso_crees.join(', ') || 'aucun'}\nArticles perso réutilisés : ${p.articles_perso_reutilises.join(', ') || 'aucun'}\n${p.avertissements.join('\n')}\n\nTouche « Confirmer l'import » pour créer la copie dans « Mes modèles ».`);
  } catch (e) { sortie('o-part', 'Erreur : ' + message(e)); }
};
$('b-import-ok').onclick = async () => {
  if (!texteImport) return;
  try {
    const d = await chargerDonnees(); const base = await db(); const etat = await profilActif();
    const r = await executer(base, etat, Part.importerModele(etat, texteImport, { sports: d.sports.sports }));
    if (!r.ok) return sortie('o-part', 'REFUSÉ : ' + r.message);
    texteImport = null; $('b-import-ok').disabled = true;
    sortie('o-part', `Import réussi : « ${r.apercu.nom_final} » est dans « Mes modèles » (copie indépendante).\nModèles personnels du profil : ${etat.lister('modeles_perso').length}`);
  } catch (e) { sortie('o-part', 'Échec (rien n\'a été modifié) : ' + message(e)); }
};
