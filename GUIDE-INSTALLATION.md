# Nuit Ciné : mise en ligne (environ 30 minutes, une seule fois)

Tout est gratuit. Personne d'autre que toi n'a besoin de faire quoi que ce soit : les autres ouvriront juste un lien et se connecteront avec leur Gmail.

Tant que `config.js` n'est pas rempli, l'appli marche en **mode démo** : les données restent sur le téléphone qui l'ouvre. C'est pratique pour tester, mais rien n'est partagé.

---

## 1. Mettre l'appli en ligne avec GitHub Pages (5 min)

1. Sur github.com, crée un dépôt **public** nommé `nuit-cine` (bouton « New »).
2. Dans le dépôt, choisis **Add file → Upload files**, puis glisse **tout le contenu** du dossier `app` (pas le dossier lui-même) et valide avec **Commit changes**.
3. Va dans **Settings → Pages**. Dans « Branch », choisis `main` et `/ (root)`, puis **Save**.
4. Une à deux minutes plus tard, l'appli est en ligne sur `https://TON-PSEUDO.github.io/nuit-cine/`. Elle tourne d'abord en mode démo.

## 2. Créer la base partagée Firebase (10 min)

1. Va sur console.firebase.google.com, choisis **Créer un projet** et nomme-le `nuit-cine`. Google Analytics n'est pas utile, tu peux le décocher.
2. Sur la page du projet, touche l'icône **`</>`** (application Web) et donne-lui le nom `nuit-cine`. Inutile de cocher Hosting.
   Firebase affiche un bloc `const firebaseConfig = { apiKey: …, authDomain: …, projectId: …, … }`. **Copie ce qu'il y a entre les accolades.**
3. Ouvre **Créer → Authentication → Commencer**, puis **Google → Activer**. Choisis ton adresse comme adresse d'assistance et **Enregistrer**.
   Toujours dans Authentication, ouvre **Paramètres → Domaines autorisés → Ajouter un domaine** et ajoute `TON-PSEUDO.github.io`.
4. Ouvre **Créer → Firestore Database → Créer une base de données**. Choisis un emplacement en Europe (par exemple `eur3`), puis le **mode production**.
5. Dans l'onglet **Règles** de Firestore, remplace tout par le contenu du fichier `firestore.rules`, **avec les 5 vraies adresses Gmail en minuscules**, puis **Publier**.

## 3. Clé TMDB : affiches, sagas, bandes-annonces et suggestions (5 min)

1. Crée un compte sur themoviedb.org.
2. Va dans **Paramètres → API → Créer**, choisis le type « Developer » et l'usage personnel. Remplis le formulaire en indiquant une appli familiale non commerciale.
3. Copie la **Clé d'API** (la version courte suffit).

## 4. Clé OMDb : notes Rotten Tomatoes et IMDb (2 min, facultatif)

1. Sur omdbapi.com, ouvre « API Key », choisis l'offre **FREE** et indique ton e-mail.
2. Clique sur le lien d'activation reçu par mail et copie la clé.

Sans cette clé, l'appli affiche seulement la note TMDB.

## 5. Remplir `config.js`

Sur GitHub, ouvre `config.js`, touche le crayon (Edit) et remplis :

```js
firebase: { apiKey: "…", authDomain: "…", projectId: "…", storageBucket: "…", messagingSenderId: "…", appId: "…" },
tmdbKey: "ta-clé-tmdb",
omdbKey: "ta-clé-omdb",
```

Puis indique l'adresse Gmail de chacun dans `people` (en minuscules). Ce sont les mêmes adresses que dans les règles Firestore.
L'organisateur est la personne marquée `admin: true` (Alexandre par défaut). C'est elle qui règle l'heure de début, la clôture et l'ordre du programme, et qui peut repêcher ou rejeter un film.

**Commit changes**, attends une minute, recharge la page : l'écran de connexion Google apparaît.

## 6. Envoyer le lien à la famille

Envoie `https://TON-PSEUDO.github.io/nuit-cine/` sur le groupe WhatsApp. Pour l'ajouter comme une appli sur l'écran d'accueil :

- **iPhone** : ouvre le lien dans Safari, touche le bouton Partager, puis **Sur l'écran d'accueil**.
- **Android** : ouvre le lien dans Chrome, touche le menu ⋮, puis **Ajouter à l'écran d'accueil**.

À la première ouverture, chacun se connecte avec son compte Gmail.

---

## Bon à savoir

- **Les clés sont visibles dans le code public** : c'est normal. La clé Firebase n'est pas un secret, ce sont les règles Firestore qui bloquent tout le monde sauf vous 5. Les clés TMDB et OMDb sont gratuites et ne donnent accès qu'à des infos de films.
- **Le véto** : chacun en a un. Il élimine le film tout de suite. On peut le retirer, puis le réutiliser sur un autre film.
- **Les règles de vote** : il y a trois votes possibles, Pour, Bof ou Contre.
  - **Tout le monde n'a pas voté** : il manque au moins un vote sur 5.
  - **Unanimité** : 5 « pour » sur 5.
  - **Short list** : 4 « pour » sur 5.
  - **Consensus** : 3 « pour » sur 5.
  - **Rejetés** : 2 « pour » ou moins sur 5, ou un véto.
  - L'unanimité et la short list passent au 2e tour. Les consensus sans aucun « contre » (3 « pour », 2 « bof ») y vont aussi, dans « Repêchage ? ». Pendant le 2e tour, seul l'organisateur peut encore proposer un film : il entre directement au 2e tour. L'organisateur peut repêcher ou rejeter un film avec les boutons « Décision ».
- **Les films déjà vus** (Seigneur des anneaux, Hobbit et ceux de l'an dernier) sont exclus d'office des suggestions. L'organisateur peut en ajouter ou en retirer.
- **Pour l'année suivante** : supprime les films dans Firestore, ou crée un nouveau projet. Pense à ajouter les films regardés à la liste des déjà vus.
