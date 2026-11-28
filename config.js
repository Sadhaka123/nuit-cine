// ─────────────────────────────────────────────────────────────
//  Nuit Ciné : réglages à remplir (voir GUIDE-INSTALLATION.md)
// ─────────────────────────────────────────────────────────────
export const CONFIG = {
  // 1) Firebase : colle ici l'objet "firebaseConfig" donné par la console Firebase.
  //    Tant que c'est null, l'appli tourne en MODE DÉMO (données gardées sur ce téléphone seulement).
  firebase: null,
  // exemple :
  // firebase: {
  //   apiKey: "AIza...",
  //   authDomain: "nuit-cine.firebaseapp.com",
  //   projectId: "nuit-cine",
  //   appId: "1:123:web:abc"
  // },

  // 2) TMDB : affiches, durées, sagas, bandes-annonces, suggestions (gratuit).
  //    Clé API v3 OU jeton de lecture v4, les deux marchent.
  tmdbKey: "",

  // 3) OMDb : notes Rotten Tomatoes et IMDb (gratuit, 1000 requêtes/jour).
  omdbKey: "",

  // 4) La famille : mets l'adresse Gmail de chacun (sert à la connexion Google).
  //    admin: true = celui qui règle l'horaire, clôture les votes et ordonne le programme.
  people: [
    { k: "D", name: "Delphine",  email: "", color: "#f4a07a" },
    { k: "A", name: "Alexandre", email: "", color: "#7fd6cc", admin: true },
    { k: "R", name: "Raphaël",   email: "", color: "#bfa7f5" },
    { k: "J", name: "Jules",     email: "", color: "#b4dd86" },
    { k: "L", name: "Laurent",   email: "", color: "#8cc4f2" },
  ],
};
