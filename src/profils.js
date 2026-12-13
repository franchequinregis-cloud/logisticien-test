// Choix du profil à l'ouverture de l'application (étape 2b). Logique pure, sans écran ni base.
// - aucun profil : on propose d'en créer un ;
// - le profil mémorisé existe encore : on l'ouvre ;
// - sinon, un seul profil : on l'ouvre ; plusieurs : l'utilisateur choisit (rien n'est deviné).
export function profilAOuvrir(profils, idMemorise = null) {
  if (!Array.isArray(profils) || profils.length === 0) return { mode: 'creer', id: null };
  if (idMemorise && profils.some((p) => p.id === idMemorise)) return { mode: 'ouvrir', id: idMemorise };
  if (profils.length === 1) return { mode: 'ouvrir', id: profils[0].id };
  return { mode: 'choisir', id: null };
}
// Profils triés pour l'affichage : ordre alphabétique sans tenir compte des accents ni de la casse.
export function profilsTries(profils) {
  return [...profils].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }));
}
