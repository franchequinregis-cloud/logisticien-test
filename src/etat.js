// État en mémoire d'UN profil (aucune donnée d'un autre profil n'y entre) et transactions.
// Les opérations ne modifient jamais l'état directement : elles produisent une liste de changements.
export const STORES = [
  'profils', 'preferences', 'articles_perso', 'inventaire_articles', 'contenants', 'modeles_perso',
  'evenements', 'documents', 'checklists', 'checklist_groupes', 'checklist_contenants',
  'checklist_besoins', 'checklist_placements', 'favoris_reference'];
// Tables enregistrées en base mais jamais chargées dans l'état (volumineuses) : les photos.
export const STORES_HORS_ETAT = ['photos'];

export class Etat {
  constructor({ bibliotheque = [], profilId = null } = {}) {
    this.profilId = profilId;
    this.stores = {};
    for (const s of STORES) this.stores[s] = new Map();
    this.bib = new Map(bibliotheque.map((a) => [a.id, a]));
  }
  lire(store, id) { return this.stores[store].get(id) || null; }
  lister(store, filtre) {
    const r = [...this.stores[store].values()];
    return filtre ? r.filter(filtre) : r;
  }
  article(ref) {
    if (ref.source === 'bibliotheque') return this.bib.get(ref.id) || null;
    const p = this.lire('articles_perso', ref.id);
    return p ? { id: p.id, nom: p.nom, categorie: p.categorie, type: p.type, unite: p.unite, peut_etre_contenant: false } : null;
  }
  appliquer(changements) {
    for (const c of changements) {
      if (!this.stores[c.store]) throw new Error('Table inconnue : ' + c.store);
      if (c.op === 'put') this.stores[c.store].set(c.rec.id, structuredClone(c.rec));
      else if (c.op === 'delete') this.stores[c.store].delete(c.id);
      else throw new Error('Changement inconnu : ' + c.op);
    }
  }
}

// Vue transactionnelle : lit l'état + les changements déjà faits, sans rien écrire dans l'état.
export class Tx {
  constructor(base) {
    this.base = base;
    this.profilId = base.profilId;
    this.puts = {}; this.dels = {};
    for (const s of STORES) { this.puts[s] = new Map(); this.dels[s] = new Set(); }
    this.log = [];
  }
  lire(store, id) {
    if (this.dels[store].has(id)) return null;
    return this.puts[store].get(id) || this.base.lire(store, id);
  }
  lister(store, filtre) {
    const m = new Map(this.base.stores[store]);
    for (const id of this.dels[store]) m.delete(id);
    for (const [id, r] of this.puts[store]) m.set(id, r);
    const r = [...m.values()];
    return filtre ? r.filter(filtre) : r;
  }
  article(ref) { return this.base.article(ref) || (ref.source === 'perso' ? this._persoTx(ref.id) : null); }
  _persoTx(id) {
    const p = this.puts.articles_perso.get(id);
    return p ? { id: p.id, nom: p.nom, categorie: p.categorie, type: p.type, unite: p.unite, peut_etre_contenant: false } : null;
  }
  put(store, rec) {
    const copie = structuredClone(rec);
    this.dels[store].delete(copie.id);
    this.puts[store].set(copie.id, copie);
    this.log.push({ store, op: 'put', rec: copie });
    return copie;
  }
  delete(store, id) {
    this.puts[store].delete(id);
    this.dels[store].add(id);
    this.log.push({ store, op: 'delete', id });
  }
  changements() { return structuredClone(this.log); }
}
