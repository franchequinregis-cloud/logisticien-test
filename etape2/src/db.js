// Couche base de données : deux versions interchangeables, même contrat.
//  - DbMemoire   : pour les tests dans Node.
//  - DbIndexedDB : pour le téléphone (jamais testée dans Node : voir RAPPORT_etape1c.md).
// Règles : toute écriture est UNE transaction (tout ou rien) ; chaque enregistrement d'un profil
// porte une marque interne `_p` (identifiant du profil) retirée à la lecture ; les opérations
// de la logique ne connaissent pas cette marque.
import { STORES } from './etat.js';
import { SAUVEGARDES_AUTO_GARDEES } from './constantes.js';

export const STORES_PORTEE = STORES.filter((s) => s !== 'profils'); // tables propres à un profil
// Contenu des documents (4g-2) : rangé à part, jamais chargé dans l'état ; lu à la demande, sauvegardé et restauré avec le profil.
export const STORE_FICHIERS = 'fichiers';
// Photos (4g-0.14) : même principe que les fichiers (hors de l'état, lues à la demande, sauvegardées avec le profil).
export const STORE_PHOTOS = 'photos';
export const STORES_SAUVEGARDE = [...STORES_PORTEE, STORE_FICHIERS, STORE_PHOTOS];
const BASE = [...STORES, STORE_FICHIERS, STORE_PHOTOS];
export const VERSION_BASE = 3;
const AUTRES = ['meta', 'sauvegardes_auto'];
const CLE = { meta: 'cle' };
const estPortee = (s) => s !== 'profils';
// Marque laissée dans « meta » par la suppression d'un profil : un onglet resté ouvert ne peut plus rien y écrire.
const marqueSupprime = (pid) => 'profil_supprime:' + pid;
const MESSAGE_SUPPRIME = 'Ce profil a été supprimé : ferme cet onglet, puis rouvre l\'application.';
// Retire un profil des copies automatiques ; renvoie null si la copie devient vide.
function copieSans(rec, pid) {
  const profils = (rec.contenu && rec.contenu.profils) || [];
  const restants = profils.filter((x) => x.profil.id !== pid);
  if (restants.length === profils.length) return rec;
  return restants.length ? { ...rec, contenu: { ...rec.contenu, profils: restants } } : null;
}

function idValide(v) { return (typeof v === 'string' && v !== '') || (typeof v === 'number' && Number.isFinite(v)); }

export function verifierChangement(c, pid) {
  if (!c || !BASE.includes(c.store)) throw new Error('Table inconnue : ' + (c && c.store));
  if (c.op === 'put') {
    if (!c.rec || typeof c.rec !== 'object' || !idValide(c.rec.id)) throw new Error('Enregistrement sans identifiant valide dans ' + c.store);
    if (estPortee(c.store) && c.rec.profil_id !== undefined && c.rec.profil_id !== pid) throw new Error('Écriture refusée : enregistrement d\'un autre profil dans ' + c.store);
  } else if (c.op === 'delete') {
    if (!idValide(c.id)) throw new Error('Suppression sans identifiant valide dans ' + c.store);
  } else throw new Error('Changement inconnu : ' + c.op);
  if (estPortee(c.store) && !pid) throw new Error('Aucun profil actif pour écrire dans ' + c.store);
}
function enveloppe(store, rec, pid) { const r = structuredClone(rec); if (estPortee(store)) r._p = pid; return r; }
function nettoyer(rec) { const r = structuredClone(rec); delete r._p; return r; }
function verifierProfilARemplacer(item) {
  if (!item || !item.profil || !idValide(item.profil.id)) throw new Error('Profil à restaurer invalide');
  const pid = item.profil.id;
  for (const [s, recs] of Object.entries(item.tables || {})) {
    if (!STORES_SAUVEGARDE.includes(s)) throw new Error('Table inconnue dans la restauration : ' + s);
    for (const r of recs) {
      if (!r || !idValide(r.id)) throw new Error('Enregistrement sans identifiant dans ' + s);
      if (r.profil_id !== undefined && r.profil_id !== pid) throw new Error('Enregistrement d\'un autre profil dans ' + s);
    }
  }
}

// ---------------------------------------------------------------- mémoire
export class DbMemoire {
  constructor() { this.nom = 'memoire-test'; this.t = {}; for (const s of [...BASE, ...AUTRES]) this.t[s] = new Map(); }
  async ouvrir() { return this; }
  async fermer() {}
  async listerProfils() { return [...this.t.profils.values()].map(nettoyer); }
  async lireProfil(pid) {
    const res = {};
    for (const s of STORES_PORTEE) res[s] = [...this.t[s].values()].filter((r) => r._p === pid).map(nettoyer);
    return res;
  }
  async lireFichier(pid, id) { const r = this.t.fichiers.get(id); return r && r._p === pid ? nettoyer(r) : null; }
  async lireFichiers(pid) { return [...this.t.fichiers.values()].filter((r) => r._p === pid).map(nettoyer); }
  async lirePhoto(pid, id) { const r = this.t.photos.get(id); return r && r._p === pid ? nettoyer(r) : null; }
  async lirePhotos(pid) { return [...this.t.photos.values()].filter((r) => r._p === pid).map(nettoyer); }
  async ecrire(pid, changements, opts = {}) {
    for (const c of changements) verifierChangement(c, pid);
    if (changements.length && pid && this.t.meta.has(marqueSupprime(pid))) throw new Error(MESSAGE_SUPPRIME);
    const copie = {};
    for (const c of changements) if (!copie[c.store]) copie[c.store] = new Map(this.t[c.store]);
    let i = 0;
    for (const c of changements) {
      if (opts._panneApres === i) throw new Error('Panne simulée');
      if (c.op === 'put') copie[c.store].set(c.rec.id, enveloppe(c.store, c.rec, pid));
      else copie[c.store].delete(c.id);
      i++;
    }
    for (const [s, m] of Object.entries(copie)) this.t[s] = m; // validation complète avant bascule
  }
  async remplacerProfils(liste, opts = {}) {
    for (const it of liste) verifierProfilARemplacer(it);
    const copie = { profils: new Map(this.t.profils) };
    for (const s of STORES_SAUVEGARDE) copie[s] = new Map(this.t[s]);
    let n = 0;
    for (const it of liste) {
      const pid = it.profil.id;
      copie.profils.set(pid, structuredClone(it.profil));
      for (const s of STORES_SAUVEGARDE) {
        for (const [k, r] of copie[s]) if (r._p === pid) copie[s].delete(k);
        for (const r of (it.tables && it.tables[s]) || []) {
          if (opts._panneApres === n) throw new Error('Panne simulée');
          copie[s].set(r.id, enveloppe(s, r, pid)); n++;
        }
      }
    }
    for (const [s, m] of Object.entries(copie)) this.t[s] = m;
    for (const it of liste) this.t.meta.delete(marqueSupprime(it.profil.id));
  }
  // Efface tout ce qui appartient au profil, en une fois.
  async supprimerProfil(pid, opts = {}) {
    if (!this.t.profils.has(pid)) throw new Error('Profil introuvable');
    const copie = { profils: new Map(this.t.profils), meta: new Map(this.t.meta), sauvegardes_auto: new Map(this.t.sauvegardes_auto) };
    copie.profils.delete(pid);
    let n = 0;
    for (const s of STORES_SAUVEGARDE) {
      copie[s] = new Map(this.t[s]);
      for (const [k, r] of copie[s]) if (r._p === pid) { if (opts._panneApres === n) throw new Error('Panne simulée'); copie[s].delete(k); n++; }
    }
    for (const [k, r] of copie.sauvegardes_auto) { const x = copieSans(r, pid); if (x) copie.sauvegardes_auto.set(k, x); else copie.sauvegardes_auto.delete(k); }
    if (copie.meta.get('profil_actif')?.valeur === pid) copie.meta.delete('profil_actif');
    copie.meta.set(marqueSupprime(pid), { cle: marqueSupprime(pid), valeur: true });
    for (const [s, m] of Object.entries(copie)) this.t[s] = m;
  }
  async lireMeta(cle) { const r = this.t.meta.get(cle); return r ? structuredClone(r.valeur) : null; }
  async ecrireMeta(cle, valeur) { this.t.meta.set(cle, { cle, valeur: structuredClone(valeur) }); }
  async ajouterSauvegardeAuto(rec) {
    this.t.sauvegardes_auto.set(rec.id, structuredClone(rec));
    const tous = [...this.t.sauvegardes_auto.values()].sort((a, b) => a.cree_le < b.cree_le ? 1 : -1);
    for (const r of tous.slice(SAUVEGARDES_AUTO_GARDEES)) this.t.sauvegardes_auto.delete(r.id);
  }
  async listerSauvegardesAuto() { return [...this.t.sauvegardes_auto.values()].map((r) => structuredClone(r)).sort((a, b) => a.cree_le < b.cree_le ? 1 : -1); }
  async toutVider() { for (const s of Object.keys(this.t)) this.t[s] = new Map(); }
}

// ---------------------------------------------------------------- IndexedDB
export class DbIndexedDB {
  constructor(nom = 'logisticien-v1') { this.nom = nom; this.idb = null; }
  ouvrir() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB indisponible'));
      const rq = indexedDB.open(this.nom, VERSION_BASE);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        // Passage à une version plus récente : on ajoute seulement les magasins absents ; les données existantes ne sont pas touchées.
        for (const s of [...BASE, ...AUTRES]) {
          if (db.objectStoreNames.contains(s)) continue;
          const os = db.createObjectStore(s, { keyPath: CLE[s] || 'id' });
          if (estPortee(s) && !AUTRES.includes(s)) os.createIndex('_p', '_p', { unique: false });
        }
      };
      rq.onsuccess = () => { this.idb = rq.result; this.idb.onversionchange = () => this.fermer(); resolve(this); };
      rq.onerror = () => reject(rq.error || new Error('Ouverture de la base impossible'));
      rq.onblocked = () => reject(new Error('Ouverture bloquée par un autre onglet : ferme tous les onglets de l\'application, puis rouvre-la'));
    });
  }
  fermer() { if (this.idb) this.idb.close(); this.idb = null; }
  _tx(stores, mode) { return this.idb.transaction(stores, mode); }
  _fin(tx, valeur) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(typeof valeur === 'function' ? valeur() : valeur);
      tx.onabort = () => reject(tx.error || new Error('Transaction annulée'));
      tx.onerror = () => {}; // l'annulation est traitée par onabort
    });
  }
  async listerProfils() {
    const tx = this._tx(['profils'], 'readonly');
    let res = [];
    tx.objectStore('profils').getAll().onsuccess = (e) => { res = e.target.result; };
    await this._fin(tx);
    return res.map(nettoyer);
  }
  async lireProfil(pid) {
    const tx = this._tx(STORES_PORTEE, 'readonly');
    const res = {};
    for (const s of STORES_PORTEE) tx.objectStore(s).index('_p').getAll(pid).onsuccess = (e) => { res[s] = e.target.result.map(nettoyer); };
    await this._fin(tx);
    return res;
  }
  async lireFichier(pid, id) {
    const tx = this._tx([STORE_FICHIERS], 'readonly');
    let r = null;
    tx.objectStore(STORE_FICHIERS).get(id).onsuccess = (e) => { r = e.target.result; };
    await this._fin(tx);
    return r && r._p === pid ? nettoyer(r) : null;
  }
  async lireFichiers(pid) {
    const tx = this._tx([STORE_FICHIERS], 'readonly');
    let res = [];
    tx.objectStore(STORE_FICHIERS).index('_p').getAll(pid).onsuccess = (e) => { res = e.target.result.map(nettoyer); };
    await this._fin(tx);
    return res;
  }
  async lirePhoto(pid, id) {
    const tx = this._tx([STORE_PHOTOS], 'readonly');
    let r = null;
    tx.objectStore(STORE_PHOTOS).get(id).onsuccess = (e) => { r = e.target.result; };
    await this._fin(tx);
    return r && r._p === pid ? nettoyer(r) : null;
  }
  async lirePhotos(pid) {
    const tx = this._tx([STORE_PHOTOS], 'readonly');
    let res = [];
    tx.objectStore(STORE_PHOTOS).index('_p').getAll(pid).onsuccess = (e) => { res = e.target.result.map(nettoyer); };
    await this._fin(tx);
    return res;
  }
  async ecrire(pid, changements, opts = {}) {
    for (const c of changements) verifierChangement(c, pid);
    if (!changements.length) return;
    const stores = [...new Set(changements.map((c) => c.store)), 'meta'];
    const tx = this._tx(stores, 'readwrite');
    const fin = this._fin(tx);
    let erreur = null;
    const annuler = (e) => { erreur = e; try { tx.abort(); } catch (_) {} };
    const emettre = () => {
      try {
        let i = 0;
        for (const c of changements) {
          if (opts._panneApres === i) throw new Error('Panne simulée');
          const os = tx.objectStore(c.store);
          if (c.op === 'put') os.put(enveloppe(c.store, c.rec, pid)); else os.delete(c.id);
          i++;
        }
      } catch (e) { annuler(e); }
    };
    // La marque est lue dans la même transaction que les écritures.
    if (pid) tx.objectStore('meta').get(marqueSupprime(pid)).onsuccess = (e) => { if (e.target.result) annuler(new Error(MESSAGE_SUPPRIME)); else emettre(); };
    else emettre();
    try { await fin; } catch (e) { throw erreur || e; }
  }
  async remplacerProfils(liste, opts = {}) {
    for (const it of liste) verifierProfilARemplacer(it);
    const tx = this._tx(['profils', 'meta', ...STORES_SAUVEGARDE], 'readwrite');
    const fin = this._fin(tx);
    let n = 0;
    try {
      for (const it of liste) {
        const pid = it.profil.id;
        tx.objectStore('profils').put(structuredClone(it.profil));
        tx.objectStore('meta').delete(marqueSupprime(pid));
        for (const s of STORES_SAUVEGARDE) {
          const os = tx.objectStore(s);
          // Les suppressions et les écritures sont émises dans le même rappel, dans cet ordre.
          os.index('_p').getAllKeys(pid).onsuccess = (e) => {
            for (const k of e.target.result) os.delete(k);
            for (const r of (it.tables && it.tables[s]) || []) {
              if (opts._panneApres === n) throw new Error('Panne simulée');
              os.put(enveloppe(s, r, pid)); n++;
            }
          };
        }
      }
    } catch (e) { try { tx.abort(); } catch (_) {} fin.catch(() => {}); throw e; }
    await fin;
  }
  async supprimerProfil(pid) {
    const tx = this._tx(['profils', 'meta', 'sauvegardes_auto', ...STORES_SAUVEGARDE], 'readwrite');
    const fin = this._fin(tx);
    let erreur = null;
    tx.objectStore('profils').get(pid).onsuccess = (e) => {
      try {
        if (!e.target.result) throw new Error('Profil introuvable');
        tx.objectStore('profils').delete(pid);
        for (const s of STORES_SAUVEGARDE) {
          const os = tx.objectStore(s);
          os.index('_p').getAllKeys(pid).onsuccess = (ev) => { for (const k of ev.target.result) os.delete(k); };
        }
        const copies = tx.objectStore('sauvegardes_auto');
        copies.getAll().onsuccess = (ev) => {
          for (const r of ev.target.result) { const x = copieSans(r, pid); if (!x) copies.delete(r.id); else if (x !== r) copies.put(x); }
        };
        const meta = tx.objectStore('meta');
        meta.get('profil_actif').onsuccess = (ev) => { if (ev.target.result && ev.target.result.valeur === pid) meta.delete('profil_actif'); };
        meta.put({ cle: marqueSupprime(pid), valeur: true });
      } catch (x) { erreur = x; tx.abort(); }
    };
    try { await fin; } catch (e) { throw erreur || e; }
  }
  async lireMeta(cle) {
    const tx = this._tx(['meta'], 'readonly');
    let r = null;
    tx.objectStore('meta').get(cle).onsuccess = (e) => { r = e.target.result; };
    await this._fin(tx);
    return r ? r.valeur : null;
  }
  async ecrireMeta(cle, valeur) {
    const tx = this._tx(['meta'], 'readwrite');
    tx.objectStore('meta').put({ cle, valeur });
    await this._fin(tx);
  }
  async ajouterSauvegardeAuto(rec) {
    const tx = this._tx(['sauvegardes_auto'], 'readwrite');
    const os = tx.objectStore('sauvegardes_auto');
    os.put(rec);
    os.getAll().onsuccess = (e) => {
      const tous = e.target.result.sort((a, b) => a.cree_le < b.cree_le ? 1 : -1);
      for (const r of tous.slice(SAUVEGARDES_AUTO_GARDEES)) os.delete(r.id);
    };
    await this._fin(tx);
  }
  async listerSauvegardesAuto() {
    const tx = this._tx(['sauvegardes_auto'], 'readonly');
    let res = [];
    tx.objectStore('sauvegardes_auto').getAll().onsuccess = (e) => { res = e.target.result; };
    await this._fin(tx);
    return res.sort((a, b) => a.cree_le < b.cree_le ? 1 : -1);
  }
  async toutVider() { // réservé aux bases de TEST
    if (!/test/.test(this.nom)) throw new Error('Refus : toutVider() est réservé aux bases de test.');
    const noms = [...BASE, ...AUTRES];
    const tx = this._tx(noms, 'readwrite');
    for (const s of noms) tx.objectStore(s).clear();
    await this._fin(tx);
  }
}
