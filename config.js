// ─────────────────────────────────────────────────────────────
//  Nuit Ciné : réglages à remplir (voir GUIDE-INSTALLATION.md)
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  // 1) Firebase : colle ici l'objet "firebaseConfig" donné par la console Firebase.
  //    Tant que c'est null, l'appli tourne en MODE DÉMO (données gardées sur ce téléphone seulement).
  firebase: {
    apiKey: "AIzaSyBGhW_Xoo5IORKXgbLhRIvJcBAnofdBmCY",
    authDomain: "nuit-cine.firebaseapp.com",
    projectId: "nuit-cine",
    storageBucket: "nuit-cine.firebasestorage.app",
    messagingSenderId: "605747742186",
    appId: "1:605747742186:web:65dab823a368a414d29e93",
  },
  // exemple :
  // firebase: {
  //   apiKey: "AIza...",
  //   authDomain: "nuit-cine.firebaseapp.com",
  //   projectId: "nuit-cine",
  //   appId: "1:123:web:abc"
  // },

  // 2) TMDB : affiches, durées, sagas, bandes-annonces, suggestions (gratuit).
  //    Clé API v3 OU jeton de lecture v4, les deux marchent.
  tmdbKey: "aa64ee17ffa72384b733a380c9d6a7d0",

  // 3) OMDb : notes Rotten Tomatoes et IMDb (gratuit, 1000 requêtes/jour).
  omdbKey: "d42b83e8",

  // 4) La famille : "hash" = empreinte SHA-256 de l'adresse Gmail (en minuscules), pour ne pas
  //    publier les adresses en clair. On peut aussi mettre email: "…" directement (moins discret).
  //    admin: true = celui qui règle l'horaire, clôture les votes et ordonne le programme.
  people: [
    { k: "D", name: "Delphine",  color: "#f4a07a", hash: "521bb0940d77d40e94b01996cf5e3ab924aad360c83c213f3e1c53ee013fd412" },
    { k: "A", name: "Alexandre", color: "#7fd6cc", hash: "18f555ee72c2328cce232f01be8fd5398232f3a2c0bebdbcd554e22d7594079e", admin: true },
    { k: "R", name: "Raphaël",   color: "#bfa7f5", hash: "3d4d6a331876bbe6318ea99b4a16eda22276dc9a93904360d0f0ca485e13416b" },
    { k: "J", name: "Jules",     color: "#b4dd86", hash: "dfcd240a06cad872fa248e462896cae96fd142cb25fc978e05a00410b65e5bf8" },
    { k: "L", name: "Laurent",   color: "#8cc4f2", hash: "8df550dab50102f68826268aeedc7af35f3f4373e4bf9e5614ab68489925a0c8" },
  ],
};
