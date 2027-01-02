// Copie de l'application sur l'appareil. Une version = une copie complète, contrôlée fichier par fichier.
// Ne touche jamais à la base (profils, photos) : seulement aux fichiers de l'application.
// La partie entre les repères est écrite par construire-sw.js : ne pas la modifier à la main.
// --- début ---
const VERSION = '4g-0.93';
const FICHIERS = {
  "app.js": "67f781464798e5e3",
  "data/bibliotheque.json": "a0e6ce8eed4fb5f8",
  "data/entete-impression.jpg": "0927d7976faa0596",
  "data/meta.json": "e4e37705bb2ac85d",
  "data/modeles_reference.json": "3d294b3dd1c45dec",
  "data/sports.json": "f83608dd302a45a5",
  "images/app/icone-192.png": "9481221fc463c59e",
  "images/app/icone-512.png": "2319a35991dd4450",
  "images/app/icone-entiere-512.png": "8decb73be6770c14",
  "images/cat/accessoires.png": "9ac6cc2cdd6394fa",
  "images/cat/civil.png": "9cacc94f379969f0",
  "images/cat/contenants.png": "8181e3acb51e9c87",
  "images/cat/documents.png": "83bf0cb6e431be1a",
  "images/cat/logistique.png": "156e4d53d2e2653e",
  "images/cat/materiel.png": "0d1df5ee35ab137a",
  "images/cat/nutrition.png": "aa984612ed2a41fc",
  "images/cat/soins.png": "7c52167d699c73ef",
  "images/cat/technique.png": "61fdcf77f623043b",
  "images/entete/logo.png": "f0b0ee1b1617efd7",
  "images/entete/montagnes.jpg": "18b2d8b8ca973e8a",
  "images/entete/slogan-lisere.svg": "88588f3eff3417db",
  "images/entete/slogan.svg": "d7e95ff18f3d7f03",
  "images/evt/biathlon-1.jpg": "e0dc7a7fc31ed763",
  "images/evt/biathlon-2.jpg": "29182c8ff227b450",
  "images/evt/football-1.jpg": "27e56faef4c61c36",
  "images/evt/football-2.jpg": "830eead32ebe3aac",
  "images/evt/generique.jpg": "d41054f7972f495a",
  "images/evt/ski-de-fond-classic-1.jpg": "ec16c7201c408e59",
  "images/evt/ski-de-fond-classic-2.jpg": "2be24f2a5086c22f",
  "images/evt/ski-de-fond-skate-1.jpg": "5385c18f19911aa6",
  "images/evt/ski-de-fond-skate-2.jpg": "aeb5481d4236550f",
  "images/evt/ski-roues-classic-1.jpg": "4c6268e7683a72f8",
  "images/evt/ski-roues-classic-2.jpg": "c02e476014fa70ab",
  "images/evt/ski-roues-skate-1.jpg": "8e1ca2e6d98e5906",
  "images/evt/ski-roues-skate-2.jpg": "cc748c9e3cc4df86",
  "images/evt/trail-1.jpg": "8f233773a5063151",
  "images/evt/trail-2.jpg": "94947717b48a750d",
  "images/evt/vacances-1.jpg": "7e89e8f912708768",
  "images/evt/vacances-2.jpg": "fe19c9b1a7fc1730",
  "images/evt/vacances-3.jpg": "a1f550afdd12a4cd",
  "images/evt/velo-1.jpg": "9a71d923c127ca50",
  "images/evt/velo-2.jpg": "e3df260b2111b7b5",
  "images/icones/bloc-ajout.svg": "69694452ac7ad632",
  "images/icones/bloc-checklist.svg": "fae3de423fc024b7",
  "images/icones/bloc-dates.svg": "3d211f9c21dda720",
  "images/icones/bloc-document.svg": "17d5a6ea85917e5d",
  "images/icones/bloc-lieu.svg": "f7978f0c3ba11688",
  "images/icones/bloc-meteo.svg": "87fe14b62197abb9",
  "images/icones/bloc-participants.svg": "56392025cd4f3b95",
  "images/icones/bloc-photo.svg": "9d5f860dacfbb6ef",
  "images/icones/date.svg": "2360354456b3a959",
  "images/icones/heure.svg": "14de3916846639e1",
  "images/icones/imprimer.svg": "5b7a89d883db84df",
  "images/icones/itineraire.svg": "bfe587395ba9e857",
  "images/icones/lieu-plein.svg": "0690ec71cd5edbdd",
  "images/icones/lieu.svg": "12334d15ab4abc79",
  "images/icones/nav-accueil.svg": "d4009d652df7f0ee",
  "images/icones/nav-evenements.svg": "f01d2e50d0273af1",
  "images/icones/nav-inventaire.svg": "5cec7446b41c8a36",
  "images/icones/nav-menu.svg": "0830c3eecb9d10a6",
  "images/icones/nav-modeles.svg": "4371bc6b2625cba4",
  "images/icones/titre-contenant.svg": "4afebb7929e00b3a",
  "images/icones/titre-evenements.svg": "c7211e77b8e26565",
  "images/icones/titre-formulaire.svg": "f20132d2909e363a",
  "images/icones/titre-inventaire.svg": "b97d8fa583304d4b",
  "images/icones/titre-menu.svg": "4c930281c4dba67b",
  "images/icones/titre-modeles.svg": "e38e69b563193324",
  "images/mod/generique.jpg": "5dec7780238bdaab",
  "images/mod/ref-biathlon-ete.jpg": "9fda6c29c7414603",
  "images/mod/ref-biathlon-hivernal.jpg": "d8c2937747815524",
  "images/mod/ref-football.jpg": "b3e46e791c3adc4d",
  "images/mod/ref-sejour-polyvalent-week-end.jpg": "f2a19c23f3458ddd",
  "images/mod/ref-sejour-polyvalent.jpg": "868c927100f9357b",
  "images/mod/ref-ski-fond-classic.jpg": "13eac705b350fef7",
  "images/mod/ref-ski-fond-skate.jpg": "539bc3043af322fb",
  "images/mod/ref-ski-roues-classic.jpg": "071e812bc7df5191",
  "images/mod/ref-ski-roues-skate.jpg": "353b0a40fe302702",
  "images/mod/ref-trail.jpg": "a731c4e2f0dfbcf2",
  "images/mod/ref-vacances-ete.jpg": "2f7aef8d9f9b55ca",
  "images/mod/ref-vacances-hiver.jpg": "74faf92721671f8d",
  "images/mod/ref-velo-route.jpg": "a76713718282c80b",
  "images/mod/ref-week-end-neige.jpg": "01299f98833ca9ee",
  "images/sport/biathlon.png": "5a8eda295681ca12",
  "images/sport/football.png": "535186b2ec999ace",
  "images/sport/grand/biathlon.png": "fad415fc68c2cc60",
  "images/sport/grand/football.png": "57ef8c9308338591",
  "images/sport/grand/multisports.png": "3d9fd3b48801ef30",
  "images/sport/grand/sejour.png": "85baf56ed2c8f11b",
  "images/sport/grand/ski-fond-classic.png": "d4e0dd30bf0d398f",
  "images/sport/grand/ski-fond-skate.png": "9945db9705b871b5",
  "images/sport/grand/ski-roues-classic.png": "4efdc96b41b5a29b",
  "images/sport/grand/ski-roues-skate.png": "a78a3f3f4082478f",
  "images/sport/grand/trail.png": "095d3e1d4319217b",
  "images/sport/grand/velo-route.png": "273bf130d76ee095",
  "images/sport/multisports.png": "e33b7f70ad5ac44a",
  "images/sport/sejour.png": "7f5bda1c126f15d4",
  "images/sport/ski-fond-classic.png": "5e8deeb07200e6e1",
  "images/sport/ski-fond-skate.png": "da8b4765072d1ab4",
  "images/sport/ski-roues-classic.png": "ee26707007a8e0d5",
  "images/sport/ski-roues-skate.png": "4d4f00cbe1c66e08",
  "images/sport/trail.png": "5ce7d78a90d0d1aa",
  "images/sport/velo-route.png": "a7c5687a2db447d0",
  "index.html": "25e6b5546028f0e0",
  "manifest.webmanifest": "19655336d459a049",
  "src/cadrage.js": "cbbf50b43cf97a5a",
  "src/calculs.js": "8aaf928e7c2cbd01",
  "src/caseunique.js": "93815a3d19666d09",
  "src/chargement.js": "cbd524726e3eb72f",
  "src/checklist.js": "a398cd383e3a7e9f",
  "src/cloture.js": "d16952479439bec3",
  "src/constantes.js": "5533723481ba580e",
  "src/db.js": "bf6d5351dc37aafd",
  "src/documents.js": "2a69dfd7e91502d5",
  "src/etat.js": "53df01cb42ff5453",
  "src/evenements.js": "8f791b3678adc845",
  "src/geocodage.js": "db7c324ddf6a0be8",
  "src/guide.js": "0b686ebc1a4cb532",
  "src/ids.js": "31e593c3151382ed",
  "src/impression.js": "bb854f4d78c568bc",
  "src/inventaire-vue.js": "f977d7937babffe0",
  "src/localisation.js": "df542bca80abe8bf",
  "src/meteo.js": "1e7ae8dcc1374a40",
  "src/miseajour.js": "33babcc3ad3b8959",
  "src/modeles.js": "cd6eb31a1f3e73f4",
  "src/operations.js": "ca08fa74271bc950",
  "src/partage.js": "1966d9815f20c108",
  "src/photos-fournies.js": "7cea985e64aa4f49",
  "src/photos.js": "72e7b5b8892bb9dd",
  "src/prefs.js": "68a56b4a2594bcc1",
  "src/preparation.js": "643d7abc09dc7e15",
  "src/profils.js": "237355a471094c8e",
  "src/sauvegarde.js": "1be37e947936d41e",
  "src/session.js": "0f720a0c4585dd33",
  "src/suppression.js": "79e72ac259efef46",
  "src/unites.js": "f0379c4b835243e3",
  "ui/accords.js": "aab0df2606348770",
  "ui/achats-ui.js": "8a7395d1b3731b95",
  "ui/aide-rapide.js": "24b8be358d327378",
  "ui/aide-ui.js": "9257e5b0a925d6c0",
  "ui/app-ui.js": "e7882bf8e4fb28e0",
  "ui/aquarelles.js": "d975031612c0b2b7",
  "ui/barres.js": "3f85cc1ad4fd84af",
  "ui/cartes-categories.js": "6d7f05bb444fd5cc",
  "ui/champs.js": "c64b0cc1595378cd",
  "ui/chargement-ui.js": "ed5702acdbf0f6ca",
  "ui/checklist-ui.js": "462e480424273181",
  "ui/choix-picto-ui.js": "9efe7c72c62e7b55",
  "ui/cloture-ui.js": "00343b7cdb4330d5",
  "ui/contenants-ui.js": "6f52080d7d253092",
  "ui/deplacer-lignes.js": "16a6e1bcb3e3db1a",
  "ui/dessins-contenants.js": "fdc7b6628d30bfe0",
  "ui/documents-ui.js": "f53b626f4903e36e",
  "ui/dom.js": "e3bc3cfb6ef2b541",
  "ui/ecran-allume.js": "13860a75cc814535",
  "ui/evenements-ui.js": "686aa50b14f10dfd",
  "ui/glisse.js": "60bf5fd534d123fd",
  "ui/glisser.js": "522d32b8a04a26ff",
  "ui/guide-ui.js": "7129317fd914817f",
  "ui/impression-ui.js": "458a9d93f26cd99a",
  "ui/inventaire-ui.js": "1497004666481f6f",
  "ui/manques-ui.js": "0d55d9ebf7738e09",
  "ui/meteo-ui.js": "5a3a739fcd60fd11",
  "ui/modeles-edition-ui.js": "5af60237995ec7c1",
  "ui/modeles-ui.js": "b83b425b4d6d02f2",
  "ui/photo-formulaire.js": "7c292f5145569cde",
  "ui/photos-ui.js": "8e1dae6acea689a4",
  "ui/pictos.js": "9d0d8a9313982b08",
  "ui/preparation-ui.js": "b984af7dc8390dba",
  "ui/repere.js": "da8ae658ebbec1c0",
  "ui/sauvegarde-ui.js": "0238322bec66f02f",
  "ui/statut-ui.js": "3d7c12cb358ee226",
  "ui/suppression-ui.js": "50b933b4f35884c2",
  "ui/variante-ui.js": "ff17482e6347ef81",
};
// --- fin ---
const PREFIXE = 'logisticien-fichiers-';
const COPIE = PREFIXE + VERSION;
const adresse = (chemin) => new URL(chemin, self.registration.scope).href;

async function empreinte(octets) {
  const h = await crypto.subtle.digest('SHA-256', octets);
  return [...new Uint8Array(h)].map((o) => o.toString(16).padStart(2, '0')).join('').slice(0, 16);
}
// Un fichier manquant, ancien ou abîmé fait échouer toute la copie : la version en service reste en place.
async function copier() {
  const copie = await caches.open(COPIE);
  try {
    const liste = Object.entries(FICHIERS);
    for (let i = 0; i < liste.length; i += 6) {
      await Promise.all(liste.slice(i, i + 6).map(async ([chemin, attendue]) => {
        const r = await fetch(adresse(chemin) + '?v=' + VERSION, { cache: 'reload' });
        if (!r.ok) throw new Error('Fichier introuvable : ' + chemin);
        const octets = await r.arrayBuffer();
        if (await empreinte(octets) !== attendue) throw new Error('Fichier différent de la version ' + VERSION + ' : ' + chemin);
        await copie.put(adresse(chemin), new Response(octets, { headers: { 'content-type': r.headers.get('content-type') || '' } }));
      }));
    }
  } catch (e) { await caches.delete(COPIE); throw e; }
}
self.addEventListener('install', (ev) => ev.waitUntil(copier()));
self.addEventListener('activate', (ev) => ev.waitUntil((async () => {
  // Seules nos anciennes copies sont effacées : d'autres pages partagent le même domaine.
  for (const nom of await caches.keys()) if (nom.startsWith(PREFIXE) && nom !== COPIE) await caches.delete(nom);
  await self.clients.claim();
})()));
self.addEventListener('message', (ev) => { if (ev.data === 'activer') self.skipWaiting(); });
self.addEventListener('fetch', (ev) => {
  const q = ev.request;
  if (q.method !== 'GET') return;
  let cle = q.url.split('#')[0].split('?')[0];
  if (cle === self.registration.scope) cle = adresse('index.html');
  const chemin = cle.startsWith(self.registration.scope) ? cle.slice(self.registration.scope.length) : null;
  if (chemin === null || !Object.prototype.hasOwnProperty.call(FICHIERS, decodeURI(chemin))) return; // météo, lieux, autres pages : réseau
  ev.respondWith(caches.open(COPIE).then((c) => c.match(cle)).then((r) => r || fetch(q)));
});
