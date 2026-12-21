import { CONFIG } from './config.js';

/* ═════════ Constantes ═════════ */
const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
const PEOPLE = CONFIG.people;
const P = Object.fromEntries(PEOPLE.map(p => [p.k, p]));
const DEMO = !CONFIG.firebase;
const HAS_TMDB = !!CONFIG.tmdbKey;
const MAJ = Math.floor(PEOPLE.length / 2) + 1; // 3 sur 5

// Films vus lors des marathons précédents (exclus des suggestions, non proposables)
const DEFAULT_SEEN = [
  { tmdb: 120, fr: 'Le Seigneur des anneaux : La Communauté de l\'anneau', vo: 'The Lord of the Rings: The Fellowship of the Ring', y: 2001 },
  { tmdb: 121, fr: 'Le Seigneur des anneaux : Les Deux Tours', vo: 'The Lord of the Rings: The Two Towers', y: 2002 },
  { tmdb: 122, fr: 'Le Seigneur des anneaux : Le Retour du roi', vo: 'The Lord of the Rings: The Return of the King', y: 2003 },
  { tmdb: 49051, fr: 'Le Hobbit : Un voyage inattendu', vo: 'The Hobbit: An Unexpected Journey', y: 2012 },
  { tmdb: 57158, fr: 'Le Hobbit : La Désolation de Smaug', vo: 'The Hobbit: The Desolation of Smaug', y: 2013 },
  { tmdb: 122917, fr: 'Le Hobbit : La Bataille des Cinq Armées', vo: 'The Hobbit: The Battle of the Five Armies', y: 2014 },
  { tmdb: 77338, fr: 'Intouchables', vo: 'Intouchables', y: 2011 },
  { tmdb: 98, fr: 'Gladiator', vo: 'Gladiator', y: 2000 },
  { tmdb: 329, fr: 'Jurassic Park', vo: 'Jurassic Park', y: 1993 },
  { tmdb: 429, fr: 'Le Bon, la Brute et le Truand', vo: 'Il buono, il brutto, il cattivo', y: 1966 },
  { tmdb: 217, fr: 'Indiana Jones et le Royaume du crâne de cristal', vo: 'Indiana Jones and the Kingdom of the Crystal Skull', y: 2008 },
];
// phase : 1 = 1er tour ouvert, 2 = 2e tour ouvert (1er clos), 3 = tout est clos
const DEFAULT_SETTINGS = { start: '2026-12-31T11:00', close: '2026-12-20', pause: 20, phase: 1, closed: false, order: [], seen: DEFAULT_SEEN };

// 1er tour : on classe un film quand tout le monde a voté, selon le nombre de « pour »
const STAT = { vote: 'Tout le monde n\'a pas voté', unan: 'Unanimité', short: 'Short list', cons: 'Consensus', elim: 'Rejetés' };
const HINT = {
  vote: `Il manque au moins un vote. Le film sera classé quand les ${PEOPLE.length} auront voté.`,
  unan: `${PEOPLE.length} « pour » sur ${PEOPLE.length}. Ils passent au 2e tour.`,
  short: `${PEOPLE.length - 1} « pour » sur ${PEOPLE.length}. Ils passent au 2e tour.`,
  cons: `${MAJ} « pour » sur ${PEOPLE.length}. Sans aucun « contre », ils vont en repêchage au 2e tour. L'organisateur peut repêcher les autres en short list.`,
  elim: `${MAJ - 1} « pour » ou moins sur ${PEOPLE.length}, ou un véto. On les garde pour une autre année ?`,
};
// Films qualifiés pour le 2e tour
const QUALIF = ['unan', 'short'];
// Duel affiché sur l'accueil. Chaque choix est rangé dans le profil du votant, à part des votes des tours.
const DUEL = {
  id: '2012-jour-dapres',
  opts: [
    { k: '2012', fr: '2012' },
    { k: 'jour', fr: 'Le Jour d\'après' },
  ],
};
const STAT2 = { r2: 'À voter', rep: 'Repêchage ?', prog: 'Programme', debat: 'À discuter', out: 'Recalés' };
const HINT2 = {
  r2: `Dis Oui ou Non pour chaque film retenu au 1er tour. Il faut ${PEOPLE.length} Oui sur ${PEOPLE.length} pour entrer au programme.`,
  rep: `Presque retenus au 1er tour : ${MAJ} « pour », le reste en « bof », aucun « contre ». On leur donne une 2e chance ? Il faut ${PEOPLE.length} Oui sur ${PEOPLE.length} pour entrer au programme.`,
  prog: 'Validés à l\'unanimité : ils sont au programme.',
  debat: 'Au moins un Non : on en parle. Chacun peut changer d\'avis tant que le 2e tour est ouvert.',
  out: 'Recalés par un véto, ou restés sans unanimité à la clôture du 2e tour.',
};

/* ═════════ Outils ═════════ */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const enc = encodeURIComponent;
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const hm = m => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
const hhmm = d => `${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
const frDate = d => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const hue = s => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const clean = o => JSON.parse(JSON.stringify(o)); // retire les undefined (Firestore les refuse)
const avg = a => { a = a.filter(x => typeof x === 'number'); return a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length * 10) / 10 : null; };

let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 2600); }
const fail = e => { console.error(e); toast('Oups : ' + (e?.message || e)); };

/* ═════════ État ═════════ */
let S = { films: [], settings: DEFAULT_SETTINGS, profiles: {} };
let me = null, store = null, signOutFn = null;
let view = 'prog', seg = 'vote', armed = null;
const quiz = {}; const sugCache = {};
let searchRes = [], pick = null, searchSeq = 0;

const isAdmin = () => !!P[me]?.admin;
const phase = () => +S.settings.phase || 1;

function status(f) {
  if (f.decision) return f.decision;
  if (f.vetoBy) return 'elim';
  const vs = Object.values(f.votes || {});
  if (vs.length < PEOPLE.length) return 'vote';
  const u = vs.filter(x => x === 'u').length;
  if (u === PEOPLE.length) return 'unan';
  if (u === PEOPLE.length - 1) return 'short';
  return u >= MAJ ? 'cons' : 'elim';
}
// Repêchage : consensus sans aucun « contre » ni décision de l'organisateur
const isRep = f => status(f) === 'cons' && !Object.values(f.votes || {}).includes('d');
// 2e tour : films en unanimité, en short list ou en repêchage au 1er ; unanimité requise
function status2(f) {
  const rep = isRep(f);
  if (!rep && !QUALIF.includes(status(f))) return null;
  if (f.decision2) return f.decision2;
  if (f.veto2By) return 'out';
  const vs = Object.values(f.votes2 || {});
  if (vs.filter(x => x === 'u').length >= PEOPLE.length) return 'prog';
  if (vs.includes('d')) return phase() >= 3 ? 'out' : 'debat';
  return phase() >= 3 ? 'out' : rep ? 'rep' : 'r2';
}
function isSeen(m) {
  return (S.settings.seen || []).some(s => (s.tmdb && m.tmdb && s.tmdb === m.tmdb) || (norm(s.vo) === norm(m.vo) && (!s.y || !m.y || s.y === m.y)));
}
const sagaHasSeen = f => (f.parts || []).some(isSeen);
const isProposed = id => S.films.some(f => f.id === id);

/* ═════════ Catalogue de démo (sans clé TMDB) ═════════ */
const CAT = [
  ['bttf', 'Retour vers le futur', 'Back to the Future', 1985, 116, 93, 8.5, 'sf comedie aventure', 'rire aventure', 'us', 1],
  ['madmax', 'Mad Max: Fury Road', 'Mad Max: Fury Road', 2015, 120, 97, 8.1, 'action sf', 'action', 'us', 3],
  ['parrain', 'Le Parrain', 'The Godfather', 1972, 175, 97, 9.2, 'polar drame', 'reflexion', 'us', 3],
  ['inter', 'Interstellar', 'Interstellar', 2014, 169, 73, 8.7, 'sf drame', 'emotion reflexion', 'us', 1],
  ['dune', 'Dune (saga)', 'Dune', 2021, 321, 88, 8.2, 'sf aventure', 'aventure', 'us', 2, 2],
  ['jaws', 'Les Dents de la mer', 'Jaws', 1975, 124, 97, 8.1, 'thriller aventure', 'frissons', 'us', 2],
  ['chihiro', 'Le Voyage de Chihiro', 'Sen to Chihiro no kamikakushi', 2001, 125, 96, 8.6, 'animation fantasy', 'emotion aventure', 'asie', 1],
  ['knives', 'À couteaux tirés', 'Knives Out', 2019, 130, 97, 7.9, 'polar comedie', 'rire', 'us', 1],
  ['bride', 'Princess Bride', 'The Princess Bride', 1987, 98, 97, 8.0, 'fantasy comedie aventure', 'rire aventure', 'us', 1],
  ['matrix', 'Matrix', 'The Matrix', 1999, 136, 83, 8.7, 'sf action', 'action reflexion', 'us', 2],
  ['eeaao', 'Everything Everywhere All at Once', 'Everything Everywhere All at Once', 2022, 139, 94, 7.8, 'sf comedie action', 'rire emotion', 'us', 2],
  ['alien', 'Alien, le huitième passager', 'Alien', 1979, 117, 93, 8.5, 'sf horreur', 'frissons', 'us', 3],
  ['west', 'Il était une fois dans l\'Ouest', 'C\'era una volta il West', 1968, 166, 95, 8.5, 'western', 'reflexion', 'europe', 2],
  ['diner', 'Le Dîner de cons', 'Le Dîner de cons', 1998, 80, null, 7.7, 'comedie', 'rire', 'fr', 1],
  ['cite', 'La Cité de la peur', 'La Cité de la peur', 1994, 93, null, 7.0, 'comedie', 'rire', 'fr', 1],
  ['parasite', 'Parasite', 'Gisaengchung', 2019, 132, 99, 8.5, 'thriller drame', 'reflexion frissons', 'asie', 2],
  ['arche', 'Les Aventuriers de l\'arche perdue', 'Raiders of the Lost Ark', 1981, 115, 93, 8.4, 'aventure action', 'aventure', 'us', 2],
  ['topgun', 'Top Gun: Maverick', 'Top Gun: Maverick', 2022, 130, 96, 8.2, 'action', 'action', 'us', 1],
  ['sw', 'Star Wars, trilogie originale', 'Star Wars', 1977, 381, 91, 8.5, 'sf aventure', 'aventure', 'us', 1, 3],
  ['spidey', 'Spider-Man: New Generation', 'Spider-Man: Into the Spider-Verse', 2018, 117, 97, 8.4, 'animation action', 'action rire', 'us', 1],
  ['heat', 'Heat', 'Heat', 1995, 170, 88, 8.3, 'polar action', 'action', 'us', 3],
  ['inception', 'Inception', 'Inception', 2010, 148, 87, 8.8, 'sf action', 'reflexion action', 'us', 2],
  ['shaun', 'Shaun of the Dead', 'Shaun of the Dead', 2004, 99, 92, 7.9, 'comedie horreur', 'rire frissons', 'europe', 2],
  ['samourai', 'Les Sept Samouraïs', 'Shichinin no samurai', 1954, 207, 100, 8.6, 'aventure action', 'aventure reflexion', 'asie', 2],
  ['vadrouille', 'La Grande Vadrouille', 'La Grande Vadrouille', 1966, 132, null, 7.9, 'comedie', 'rire', 'fr', 1],
].map(([id, fr, vo, y, min, rt, im, g, m, o, x, saga]) => ({ id: 'd-' + id, fr, vo, y, min, rt, im, g: g.split(' '), m: m.split(' '), o, x, saga: saga || 0 }));
const CATM = Object.fromEntries(CAT.map(c => [c.id, c]));
const demoFilm = c => ({ id: c.id, tmdb: null, fr: c.fr, vo: c.vo, y: c.y, min: c.min, rt: c.rt, im: c.im, saga: c.saga, poster: null, imdbId: null, trailer: null });

function demoSeed() {
  const t = Date.now();
  const mk = (id, by, votes, i) => ({ ...demoFilm(CATM['d-' + id]), by, votes, vetoBy: null, decision: null, createdAt: t + i });
  return [
    mk('bttf', 'R', { R: 'u', J: 'u', A: 'u' }, 1), mk('dune', 'J', { J: 'u', R: 'u', A: 'u', L: 'u', D: 'n' }, 2),
    mk('bride', 'D', { D: 'u', L: 'u', A: 'u' }, 3), mk('madmax', 'A', { A: 'u', L: 'u', R: 'u', J: 'u', D: 'd' }, 4),
    mk('alien', 'L', { L: 'u', D: 'd', R: 'n' }, 5), mk('spidey', 'J', { J: 'u', R: 'u' }, 6),
    mk('knives', 'L', { L: 'u', D: 'u' }, 7), mk('parasite', 'D', { D: 'u', L: 'u', A: 'n', R: 'd', J: 'n' }, 8),
    { ...mk('parrain', 'A', { A: 'u', R: 'n' }, 9), vetoBy: 'J' },
  ];
}

/* ═════════ Stockage : démo (ce téléphone) ═════════ */
function localStore() {
  const KEY = 'nuitcine-demo-v1';
  let st = null;
  try { st = JSON.parse(localStorage.getItem(KEY)); } catch { }
  if (!st) st = { films: demoSeed(), settings: { ...DEFAULT_SETTINGS }, profiles: {} };
  const push = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { } S = { ...st, settings: { ...DEFAULT_SETTINGS, ...st.settings } }; render(); };
  const film = id => st.films.find(f => f.id === id);
  return {
    start: push,
    addFilm: async f => { if (!film(f.id)) st.films.push(f); push(); },
    updateFilm: async (id, patch) => {
      const f = film(id); if (!f) return;
      for (const [k, v] of Object.entries(patch)) {
        const [a, b] = k.split('.');
        if (b) { f[a] = f[a] || {}; if (v === null) delete f[a][b]; else f[a][b] = v; } else f[a] = v;
      }
      push();
    },
    removeFilm: async id => { st.films = st.films.filter(f => f.id !== id); push(); },
    saveSettings: async patch => { st.settings = { ...st.settings, ...patch }; push(); },
    saveProfile: async (k, d) => { st.profiles[k] = { ...(st.profiles[k] || {}), ...d }; push(); },
    reset: () => { try { localStorage.removeItem(KEY); } catch { } location.reload(); },
  };
}

/* ═════════ Stockage : Firebase (partagé) ═════════ */
async function startFirebase() {
  const [app, fs, au] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-firestore.js'), import(FB + 'firebase-auth.js')]);
  const fapp = app.initializeApp(CONFIG.firebase);
  const db = fs.getFirestore(fapp);
  const auth = au.getAuth(fapp);
  const provider = new au.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  $('#loginBtn').onclick = async () => {
    $('#loginErr').hidden = true;
    try { await au.signInWithPopup(auth, provider); }
    catch (e) {
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) await au.signInWithRedirect(auth, provider);
      else if (e.code !== 'auth/popup-closed-by-user') loginError('Connexion impossible : ' + e.message);
    }
  };
  au.getRedirectResult(auth).catch(e => loginError('Connexion impossible : ' + e.message));

  // Connexion par lien e-mail (pour qui n'a pas de compte Google)
  const MAILKEY = 'nuitcine-email';
  $('#linkForm').onsubmit = async e => {
    e.preventDefault();
    $('#loginErr').hidden = true; $('#linkMsg').hidden = true;
    const email = $('#linkEmail').value.trim().toLowerCase();
    const h = await sha256(email);
    if (!PEOPLE.some(p => p.hash === h || (p.email && p.email.toLowerCase() === email))) { loginError(`${email} n'est pas dans la liste de la famille.`); return; }
    try {
      await au.sendSignInLinkToEmail(auth, email, { url: location.origin + location.pathname, handleCodeInApp: true });
      try { localStorage.setItem(MAILKEY, email); } catch { }
      const m = $('#linkMsg');
      m.textContent = `Lien envoyé à ${email}. Ouvre-le sur ce téléphone, dans ce navigateur. Regarde aussi dans les courriers indésirables.`;
      m.hidden = false;
    } catch (err) { loginError('Envoi impossible : ' + err.message); }
  };
  if (au.isSignInWithEmailLink(auth, location.href)) {
    let email = null;
    try { email = localStorage.getItem(MAILKEY); } catch { }
    if (!email) email = (window.prompt('Confirme ton adresse e-mail') || '').trim().toLowerCase();
    if (email) {
      au.signInWithEmailLink(auth, email, location.href)
        .then(() => { history.replaceState(null, '', location.pathname); try { localStorage.removeItem(MAILKEY); } catch { } })
        .catch(() => loginError('Ce lien a expiré ou a déjà servi. Redemande un lien.'));
    }
  }

  const toFs = patch => Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === null && k.includes('.') ? fs.deleteField() : v]));
  let unsub = [];
  au.onAuthStateChanged(auth, async user => {
    unsub.forEach(u => u()); unsub = [];
    if (!user) { screen('login'); return; }
    const mail = (user.email || '').trim().toLowerCase();
    const h = await sha256(mail);
    const p = PEOPLE.find(p => (p.email && p.email.toLowerCase() === mail) || (p.hash && p.hash === h));
    if (!p) { loginError(`${user.email} n'est pas dans la liste de la famille. Demande à l'organisateur de l'ajouter.`); au.signOut(auth); return; }
    me = p.k;
    signOutFn = () => au.signOut(auth);
    store = {
      addFilm: f => fs.setDoc(fs.doc(db, 'films', f.id), clean(f)).catch(fail),
      updateFilm: (id, patch) => fs.updateDoc(fs.doc(db, 'films', id), toFs(patch)).catch(fail),
      removeFilm: id => fs.deleteDoc(fs.doc(db, 'films', id)).catch(fail),
      saveSettings: patch => fs.setDoc(fs.doc(db, 'settings', 'main'), clean(patch), { merge: true }).catch(fail),
      saveProfile: (k, d) => fs.setDoc(fs.doc(db, 'profiles', k), clean(d), { merge: true }).catch(fail),
    };
    const denied = e => { console.error(e); toast('Accès à la base refusé : vérifie les règles Firestore (voir le guide).'); };
    unsub.push(fs.onSnapshot(fs.collection(db, 'films'), s => { S.films = s.docs.map(d => d.data()); render(); }, denied));
    unsub.push(fs.onSnapshot(fs.doc(db, 'settings', 'main'), d => { S.settings = { ...DEFAULT_SETTINGS, ...(d.data() || {}) }; render(); }, denied));
    unsub.push(fs.onSnapshot(fs.collection(db, 'profiles'), s => { S.profiles = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); render(); }, denied));
    screen('app');
    render();
  });
}
async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
function loginError(t) { const e = $('#loginErr'); e.textContent = t; e.hidden = false; screen('login'); }
function screen(which) { $('#login').hidden = which !== 'login'; $('#app').hidden = which !== 'app'; }

/* ═════════ TMDB / OMDb ═════════ */
async function tmdb(path, params = {}) {
  const key = CONFIG.tmdbKey, v4 = key.length > 60;
  const qs = new URLSearchParams(v4 ? params : { ...params, api_key: key });
  const r = await fetch(`https://api.themoviedb.org/3${path}?${qs}`, v4 ? { headers: { Authorization: 'Bearer ' + key } } : {});
  if (!r.ok) throw new Error('TMDB ' + r.status);
  return r.json();
}
async function omdb(imdbId) {
  if (!CONFIG.omdbKey || !imdbId) return {};
  try {
    const r = await (await fetch(`https://www.omdbapi.com/?i=${imdbId}&apikey=${CONFIG.omdbKey}`)).json();
    const rt = (r.Ratings || []).find(x => x.Source === 'Rotten Tomatoes');
    return { rt: rt ? parseInt(rt.Value, 10) : null, im: r.imdbRating && r.imdbRating !== 'N/A' ? parseFloat(r.imdbRating) : null };
  } catch { return {}; }
}
async function movieFull(id) {
  const d = await tmdb(`/movie/${id}`, { language: 'fr-FR', append_to_response: 'videos', include_video_language: 'en,fr,ja,ko,it,es,de,zh,sv,da,null' });
  const vids = (d.videos?.results || []).filter(v => v.site === 'YouTube' && /Trailer|Teaser/.test(v.type));
  const tr = vids.find(v => v.iso_639_1 === d.original_language && v.type === 'Trailer') || vids.find(v => v.iso_639_1 === d.original_language) || vids.find(v => v.iso_639_1 === 'en' && v.type === 'Trailer') || vids[0];
  return {
    id: 'm' + d.id, tmdb: d.id, fr: d.title, vo: d.original_title, y: +(d.release_date || '').slice(0, 4) || null,
    min: d.runtime || 0, poster: d.poster_path || null, imdbId: d.imdb_id || null, trailer: tr?.key || null,
    tmdbScore: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null, saga: 0,
    collection: d.belongs_to_collection ? { id: d.belongs_to_collection.id, name: d.belongs_to_collection.name } : null,
  };
}
async function movieWithRatings(id) { const m = await movieFull(id); return { ...m, ...(await omdb(m.imdbId)) }; }
async function sagaFull(cid) {
  const c = await tmdb(`/collection/${cid}`, { language: 'fr-FR' });
  const today = new Date().toISOString().slice(0, 10);
  const parts = (c.parts || []).filter(p => p.release_date && p.release_date <= today).sort((a, b) => a.release_date.localeCompare(b.release_date));
  const full = await Promise.all(parts.map(p => movieWithRatings(p.id)));
  return {
    id: 'c' + cid, tmdb: null, collectionId: cid, fr: c.name, vo: full[0]?.vo || c.name, y: full[0]?.y || null,
    min: full.reduce((s, m) => s + (m.min || 0), 0), poster: c.poster_path || full[0]?.poster || null,
    imdbId: null, trailer: full[0]?.trailer || null, saga: full.length,
    parts: full.map(m => ({ tmdb: m.tmdb, fr: m.fr, vo: m.vo, y: m.y, min: m.min, imdbId: m.imdbId, trailer: m.trailer })),
    rt: avg(full.map(m => m.rt)), im: avg(full.map(m => m.im)), tmdbScore: avg(full.map(m => m.tmdbScore)),
  };
}

/* ═════════ Actions ═════════ */
async function propose(film) {
  if (phase() >= 2) { toast('Le 1er tour est clos : les propositions sont fermées.'); return; }
  if (isProposed(film.id)) { toast('Déjà proposé'); return; }
  const f = { ...film, by: me, votes: { [me]: 'u' }, vetoBy: null, decision: null, createdAt: Date.now() };
  delete f.collection;
  await store.addFilm(f);
  pick = null; renderAdd();
  toast(`${f.fr} est proposé, place aux votes`);
}
async function proposeTmdbMovie(id) {
  toast('Je récupère les infos du film…');
  try {
    const m = await movieWithRatings(id);
    if (m.collection) { pick = { movie: m }; renderAdd(); go('add'); return; }
    await propose(m);
  } catch (e) { fail(e); }
}
async function proposeSaga(cid) {
  toast('Je récupère toute la saga…');
  try { await propose(await sagaFull(cid)); } catch (e) { fail(e); }
}
async function markSeen(m) {
  if (isSeen(m)) return;
  await store.saveSettings({ seen: [...(S.settings.seen || []), clean({ tmdb: m.tmdb || null, fr: m.fr, vo: m.vo, y: m.y || null })] });
  toast(`${m.fr} ajouté aux déjà vus`);
}

/* ═════════ Rendu : morceaux ═════════ */
const ICON_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
const ICON_EXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>';
function links(f) {
  const vo = f.saga && !f.tmdb ? f.vo : f.vo;
  const yt = f.trailer ? `https://www.youtube.com/watch?v=${f.trailer}` : `https://www.youtube.com/results?search_query=${enc(vo + ' ' + (f.y || '') + ' official trailer')}`;
  const imdb = f.imdbId ? `https://www.imdb.com/title/${f.imdbId}/` : `https://www.imdb.com/find/?q=${enc(vo + ' ' + (f.y || ''))}`;
  const a = (href, icon, t) => `<a href="${href}" target="_blank" rel="noopener">${icon}${t}</a>`;
  return `<div class="links full">${a(yt, ICON_PLAY, 'Bande-annonce VO')}${a(`https://www.youtube.com/results?search_query=${enc(vo + ' ' + (f.y || '') + ' bande annonce vostfr')}`, ICON_PLAY, 'VOSTFR')}${a(`https://www.rottentomatoes.com/search?search=${enc(vo)}`, ICON_EXT, 'Rotten Tomatoes')}${a(imdb, ICON_EXT, 'IMDb')}</div>`;
}
function poster(f, cls = '') {
  if (f.poster) return `<img class="poster ${cls}" src="https://image.tmdb.org/t/p/w185${f.poster}" alt="" loading="lazy">`;
  return `<div class="poster ${cls}" style="--h:${hue(f.id || f.vo)}" aria-hidden="true">${esc(f.vo)}</div>`;
}
function chips(f) {
  const c = [];
  if (f.saga) c.push(`<span class="chip saga">saga · ${f.saga} films</span>`);
  if (f.rt != null) c.push(`<span class="chip">RT ${f.rt}%</span>`);
  if (f.im != null) c.push(`<span class="chip">IMDb ${Number(f.im).toFixed(1)}</span>`);
  if (f.rt == null && f.im == null && f.tmdbScore) c.push(`<span class="chip">TMDB ${f.tmdbScore}</span>`);
  if (f.saga ? sagaHasSeen(f) : isSeen(f)) c.push(`<span class="chip warn">${f.saga ? 'contient un déjà vu' : 'déjà vu'}</span>`);
  return `<div class="chips">${c.join('')}</div>`;
}
const metaLine = f => [f.vo !== f.fr && !f.saga ? esc(f.vo) : '', f.y, f.min ? hm(f.min) : ''].filter(Boolean).join(' · ');

/* ═════════ Rendu : en-tête ═════════ */
function renderWho() {
  const w = $('#who');
  $('#modePill').textContent = (DEMO ? 'Démo · ' : '') + ['', '1er tour', '2e tour', 'Votes clos'][phase()];
  if (DEMO) {
    w.innerHTML = '<small>Je suis</small>' + PEOPLE.map(p => `<button class="av" style="--c:${p.color}" data-k="${p.k}" aria-pressed="${p.k === me}" aria-label="${esc(p.name)}" title="${esc(p.name)}">${p.k}</button>`).join('') + '<button class="linkbtn" id="reset">Réinitialiser</button>';
    w.querySelectorAll('.av').forEach(b => b.onclick = () => { me = b.dataset.k; armed = null; render(); toast(`Tu votes en tant que ${P[me].name}`); });
    $('#reset').onclick = () => { if (armed === 'reset') store.reset(); else { armed = 'reset'; toast('Touche encore « Réinitialiser » pour tout effacer'); } };
  } else {
    w.innerHTML = `<span class="av solo" style="--c:${P[me].color}">${me}</span><span class="me">${esc(P[me].name)}${isAdmin() ? ' · organisateur' : ''}</span><button class="linkbtn" id="logout">Se déconnecter</button>`;
    $('#logout').onclick = () => signOutFn && signOutFn();
  }
}
const TODO2 = ['r2', 'rep', 'debat'];
function todoOf(k) {
  const ph = phase();
  if (ph === 1) return S.films.filter(f => status(f) === 'vote' && !(f.votes || {})[k]);
  if (ph === 2) return S.films.filter(f => TODO2.includes(status2(f)) && !(f.votes2 || {})[k]);
  return [];
}
const myTodo = () => todoOf(me);

/* ═════════ Rendu : programme ═════════ */
function startDate() { const d = new Date(S.settings.start); return isNaN(d) ? new Date(2026, 11, 31, 11) : d; }
function progOrdered() {
  const ord = S.settings.order || [];
  return S.films.filter(f => status2(f) === 'prog').sort((a, b) => {
    const ia = ord.indexOf(a.id), ib = ord.indexOf(b.id);
    return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib) || (a.createdAt || 0) - (b.createdAt || 0);
  });
}
function renderDuel() {
  const choice = k => S.profiles[k]?.duels?.[DUEL.id] || null;
  const dots = l => l.map(p => `<span class="av" style="--c:${p.color}" title="${esc(p.name)}">${p.k}</span>`).join('');
  const missing = PEOPLE.filter(p => !choice(p.k)), mine = choice(me);
  $('#duel').innerHTML = `<p class="eyebrow">Duel de films catastrophe</p>
    <h2>Vous préférez « ${esc(DUEL.opts[0].fr)} » ou « ${esc(DUEL.opts[1].fr)} » ?</h2>
    <div class="duel">${DUEL.opts.map(o => {
      const who = PEOPLE.filter(p => choice(p.k) === o.k);
      const film = S.films.find(f => norm(f.fr) === norm(o.fr)) || { id: o.k, vo: o.fr };
      return `<button data-duel="${o.k}" aria-pressed="${mine === o.k}">${poster(film)}<span class="t">${esc(o.fr)}</span><b>${who.length}</b><span class="by">${who.length ? who.map(p => esc(p.name)).join(', ') : 'Personne pour l\'instant'}</span><span class="who">${dots(who)}</span></button>`;
    }).join('')}</div>
    <p class="hint" style="margin:12px 0 0">${missing.length ? `Pas encore voté : ${missing.map(p => esc(p.name)).join(', ')}.` : 'Tout le monde a voté.'}</p>`;
  $('#duel').querySelectorAll('[data-duel]').forEach(b => b.onclick = () => {
    const v = mine === b.dataset.duel ? null : b.dataset.duel;
    store.saveProfile(me, { duels: { [DUEL.id]: v } });
    toast(v ? `Tu préfères « ${DUEL.opts.find(o => o.k === v).fr} »` : 'Vote retiré');
  });
}
function renderProg() {
  renderDuel();
  const st = startDate(), close = new Date(S.settings.close + 'T23:59'), ph = phase();
  const days = Math.ceil((st - new Date()) / 864e5);
  $('#year').textContent = st.getFullYear();
  const line2 = ph === 1 ? (isNaN(close) ? 'Clôture du 1er tour à fixer' : `Clôture du 1er tour le <b>${frDate(close)}</b>`)
    : ph === 2 ? '<b>2e tour en cours</b> : unanimité requise' : '<b>Votes clos</b> : programme final';
  $('#ticket').innerHTML = `<div class="jcount">${days > 0 ? 'J-' + days : days === 0 ? 'Ce soir' : 'Fin'}</div>
    <div><p>Séance du <b>${frDate(st)}</b>, rideau à <b>${hhmm(st)}</b></p><p>${line2}</p></div>`;

  const todo = myTodo(), tour = ph === 2 ? ' du 2e tour' : '';
  let btn = '';
  if (todo.length) btn = '<button class="btn" id="govote">Voter</button>';
  else if (ph === 1) btn = '<button class="btn ghost" id="govote">Proposer</button>';
  else btn = '<button class="btn ghost" id="govote">Voir les votes</button>';
  $('#todo').innerHTML = (todo.length
    ? `<p><b>${esc(P[me].name)}, ${todo.length} film${todo.length > 1 ? 's' : ''}</b> attend${todo.length > 1 ? 'ent' : ''} ton vote${tour}.</p>`
    : `<p><b>À jour, ${esc(P[me].name)}.</b> ${ph === 3 ? 'Les votes sont clos.' : `Rien à voter${tour} pour l'instant.`}</p>`) + btn;
  $('#govote').onclick = () => {
    if (todo.length) { round = ph >= 2 ? 2 : 1; if (ph >= 2) seg2 = TODO2.find(s => todo.some(f => status2(f) === s)); else seg = 'vote'; go('films'); }
    else if (ph === 1) go('add'); else go('films');
  };

  const prog = progOrdered(), pause = +S.settings.pause || 0;
  const total = prog.reduce((a, f) => a + (f.min || 0), 0) + Math.max(0, prog.length - 1) * pause;
  const note = !prog.length ? '' : total < 660 ? `encore ${hm(660 - total)} à trouver` : total > 720 ? 'un peu long' : 'pile dans l\'objectif';
  const shortFilms = S.films.filter(f => QUALIF.includes(status(f))), shortMin = shortFilms.reduce((a, f) => a + (f.min || 0), 0);
  const repFilms = S.films.filter(isRep), repTxt = repFilms.length ? ` En repêchage : ${repFilms.length} film${repFilms.length > 1 ? 's' : ''}, ${hm(repFilms.reduce((a, f) => a + (f.min || 0), 0))}.` : '';
  $('#gaugePanel').innerHTML = `<p class="eyebrow">Durée du programme, pauses comprises</p>
    <div class="big">${hm(total)}<small>${note}</small></div>
    <div class="gauge"><div class="zone" style="left:${660 / 840 * 100}%;width:${60 / 840 * 100}%"></div><div class="fill" style="width:${Math.min(100, total / 840 * 100)}%"></div></div>
    <div class="gscale"><span>0h</span><span>objectif 11–12h</span><span>14h</span></div>
    <p class="hint" style="margin:12px 0 0">Unanimité et short list : ${shortFilms.length} film${shortFilms.length > 1 ? 's' : ''}, ${hm(shortMin)} de candidats${ph === 1 ? ' pour le 2e tour' : ''}.${repTxt}</p>`;

  const mid = new Date(st); mid.setHours(24, 0, 0, 0);
  let t = new Date(st), html = '', midDone = false;
  const mv = (i) => isAdmin() ? `<div class="mv"><button data-mv="${i}" data-d="-1" ${i ? '' : 'disabled'} aria-label="Monter">↑</button><button data-mv="${i}" data-d="1" ${i < prog.length - 1 ? '' : 'disabled'} aria-label="Descendre">↓</button></div>` : '<span></span>';
  if (!prog.length) {
    const msg = ph === 1 ? 'Le programme se remplira au 2e tour : seuls les films validés à l\'unanimité y entrent.' : 'Aucun film validé à l\'unanimité pour l\'instant.';
    html = `<li><span></span><span class="s">${msg}</span><span></span></li>`;
  }
  prog.forEach((f, i) => {
    const end = new Date(t.getTime() + (f.min || 0) * 6e4);
    const parts = f.parts?.length ? ' · ' + f.parts.map(p => esc(p.fr)).join(', ') : '';
    html += `<li><time>${hhmm(t)}</time><div><div class="t">${esc(f.fr)}</div><div class="s">${hm(f.min || 0)}${parts}</div></div>${mv(i)}</li>`;
    if (!midDone && t < mid && end >= mid) { midDone = true; html += `<li class="midnight"><time>00h00</time><div><div class="t">Minuit pendant le film</div><div class="s">à ${hm(Math.round((mid - t) / 6e4))} du début : pause champagne</div></div><span></span></li>`; }
    t = end;
    if (i < prog.length - 1) {
      const pEnd = new Date(t.getTime() + pause * 6e4);
      if (!midDone && pEnd >= mid) { midDone = true; html += `<li class="midnight"><time>${hhmm(t)}</time><div><div class="t">Pause buffet + minuit, on trinque</div></div><span></span></li>`; t = new Date(Math.max(pEnd, mid.getTime() + pause * 6e4)); }
      else if (pause) { html += `<li class="pause"><time>${hhmm(t)}</time><div><div class="t">Pause buffet · ${pause} min</div></div><span></span></li>`; t = pEnd; }
    }
  });
  if (prog.length) html += `<li class="pause"><time>${hhmm(t)}</time><div><div class="t">Générique de fin</div></div><span></span></li>`;
  $('#run').innerHTML = html;
  $('#run').querySelectorAll('[data-mv]').forEach(b => b.onclick = () => {
    const ids = prog.map(f => f.id), i = +b.dataset.mv, j = i + +b.dataset.d;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    store.saveSettings({ order: ids });
  });
  renderAdmin();
}
function renderAdmin() {
  const box = $('#admin');
  box.hidden = !isAdmin();
  const ae = document.activeElement;
  if (!isAdmin() || (box.contains(ae) && ae.tagName === 'INPUT')) return;
  const s = S.settings, ph = phase();
  const PH = {
    1: [[2, 'Clôturer le 1er tour et ouvrir le 2e', 'danger', '2e tour ouvert : votez les films retenus (unanimité)']],
    2: [[3, 'Clôturer le 2e tour', 'danger', 'Votes clos : le programme est figé'], [1, 'Rouvrir le 1er tour', 'ghost', '1er tour rouvert']],
    3: [[2, 'Rouvrir le 2e tour', 'ghost', '2e tour rouvert']],
  }[ph];
  box.innerHTML = `<p class="eyebrow">Réservé à l'organisateur</p><h2>Réglages de la soirée</h2>
    <p class="hint" style="margin:8px 0 0">Étape actuelle : <b>${['', '1er tour (propositions et votes)', '2e tour (unanimité sur les films retenus)', 'votes clos'][ph]}</b></p>
    <div class="form" style="margin-top:12px"><div class="actions">${PH.map(([n, t, cls]) => {
      const a = armed === 'phase' + n;
      return `<button class="btn ${a ? 'danger' : cls}" type="button" data-phase="${n}">${a ? 'Confirmer : ' + t.toLowerCase() : t}</button>`;
    }).join('')}</div></div>
    <form class="form" id="setForm" style="margin-top:16px">
      <label class="wide">Début de la séance<input id="setStart" type="datetime-local" value="${esc(s.start)}"></label>
      <label>Clôture du 1er tour<input id="setClose" type="date" value="${esc(s.close)}"></label>
      <label>Pause entre films (min)<input id="setPause" type="number" min="0" max="120" step="5" value="${+s.pause || 0}"></label>
      <div class="actions"><button class="btn" type="submit">Enregistrer</button></div>
    </form>
    <p class="eyebrow" style="margin-top:18px">Déjà vus (exclus des suggestions) · ${(s.seen || []).length}</p>
    <ul class="seenlist">${(s.seen || []).map((m, i) => `<li><span>${esc(m.fr)}${m.y ? ` <small style="color:var(--muted)">${m.y}</small>` : ''}</span><button data-unsee="${i}" aria-label="Retirer ${esc(m.fr)}">×</button></li>`).join('')}</ul>
    <p class="hint" style="margin:8px 0 0">Pour en ajouter, cherche le film dans « Proposer » puis touche « Déjà vu ».</p>`;
  box.querySelectorAll('[data-phase]').forEach(b => b.onclick = () => {
    const n = +b.dataset.phase, msg = PH.find(p => p[0] === n)[3];
    if (armed === 'phase' + n) { armed = null; round = null; store.saveSettings({ phase: n, closed: n >= 2 }); toast(msg); }
    else { armed = 'phase' + n; renderAdmin(); }
  });
  $('#setForm').onsubmit = e => {
    e.preventDefault();
    store.saveSettings({ start: $('#setStart').value || DEFAULT_SETTINGS.start, close: $('#setClose').value, pause: Math.max(0, +$('#setPause').value || 0) });
    document.activeElement?.blur(); toast('Réglages enregistrés');
  };
  box.querySelectorAll('[data-unsee]').forEach(b => b.onclick = () => { const seen = [...s.seen]; seen.splice(+b.dataset.unsee, 1); store.saveSettings({ seen }); });
}

/* ═════════ Rendu : votes (1er et 2e tour) ═════════ */
let round = null, seg2 = 'r2';
const curRound = () => (phase() < 2 ? 1 : (round || 2));
function cardHTML(f, r) {
  const v = (r === 1 ? f.votes : f.votes2) || {}, mine = v[me], n = Object.keys(v).length;
  const open = r === 1 ? phase() === 1 : phase() === 2;
  const vk = r === 1 ? 'vetoBy' : 'veto2By';
  const usedOn = S.films.find(x => x[vk] === me);
  const veto = f[vk] ? `<p class="vetoed full">Véto de ${esc(P[f[vk]]?.name || '?')}${r === 2 ? ' au 2e tour' : ''}</p>` : '';
  let extra = '';
  if (open) {
    if (f[vk] === me) extra = `<button class="vetobtn" data-unveto="${f.id}">Retirer mon véto</button>`;
    else if (!f[vk] && !usedOn) { const a = armed === `veto${r}${f.id}`; extra = `<button class="vetobtn ${a ? 'armed' : ''}" data-veto="${f.id}">${a ? 'Confirmer le véto ?' : `Utiliser mon véto${r === 2 ? ' du 2e tour' : ''}`}</button>`; }
    else if (!f[vk]) extra = `<span class="hint" style="margin:0">Ton véto${r === 2 ? ' du 2e tour' : ''} est déjà sur ${esc(usedOn.fr)}</span>`;
  }
  const opts = r === 1 ? [['u', 'Pour'], ['n', 'Bof'], ['d', 'Contre']] : [['u', 'Oui, au programme'], ['d', 'Non']];
  const voteRow = open ? `<div class="vote ${r === 2 ? 'two' : ''} full" data-id="${f.id}">${opts.map(([k, t]) => `<button data-v="${k}" aria-pressed="${mine === k}">${t}</button>`).join('')}</div>` : '';
  const badge = r === 1 && phase() >= 2 && status2(f) ? `<div class="chips"><span class="chip saga">2e tour : ${STAT2[status2(f)]}</span></div>` : '';
  const dk = r === 1 ? 'decision' : 'decision2';
  const decOpts = r === 1 ? [['', 'Auto'], ['short', 'Short list'], ['elim', 'Rejeter']] : [['', 'Auto'], ['prog', 'Programme'], ['out', 'Recaler']];
  const admin = isAdmin() ? `<div class="adminrow full">Décision${r === 2 ? ' 2e tour' : ''} :
    ${decOpts.map(([d, t]) => `<button data-dec="${d}" data-id="${f.id}" aria-pressed="${(f[dk] || '') === d}">${t}</button>`).join('')}
    ${r === 1 ? `<button data-del="${f.id}">${armed === 'del' + f.id ? 'Confirmer ?' : 'Supprimer'}</button>` : ''}</div>` : '';
  const parts = f.parts?.length ? `<ol class="parts full">${f.parts.map(p => `<li>${esc(p.fr)} (${p.y || '?'}, ${hm(p.min || 0)})</li>`).join('')}</ol>` : '';
  return `<article class="card">${poster(f)}<div class="info"><h3>${esc(f.fr)}</h3>
    <p class="meta">${metaLine(f)}</p>${chips(f)}${badge}${r === 2 && isRep(f) ? '<div class="chips"><span class="chip saga">Repêchage</span></div>' : ''}<p class="by">Proposé par <b>${esc(P[f.by]?.name || '?')}</b></p></div>
    ${parts}${veto}
    <div class="tally full">${PEOPLE.map(p => `<span class="dot ${v[p.k] || ''}" title="${esc(p.name)}">${p.k}</span>`).join('')}<small>${n}/${PEOPLE.length} ont voté${r === 2 ? ' au 2e tour' : ''}</small></div>
    ${voteRow}${extra ? `<div class="extra full">${extra}</div>` : ''}
    ${links(f)}${admin}</article>`;
}
function renderFilms() {
  const r = curRound(), ph = phase();
  $('#rounds').innerHTML = `<button data-r="1" aria-pressed="${r === 1}">1er tour${ph >= 2 ? ' · clos' : ''}</button><button data-r="2" aria-pressed="${r === 2}" ${ph < 2 ? 'disabled' : ''}>2e tour · unanimité</button>`;
  $('#rounds').querySelectorAll('button').forEach(b => b.onclick = () => { round = +b.dataset.r; armed = null; renderFilms(); });
  const ST = r === 1 ? STAT : STAT2, fn = r === 1 ? status : status2, cur = r === 1 ? seg : seg2;
  const counts = Object.fromEntries(Object.keys(ST).map(k => [k, 0]));
  S.films.forEach(f => { const s = fn(f); if (s) counts[s]++; });
  $('#seg').innerHTML = Object.keys(ST).map(k => `<button data-s="${k}" aria-pressed="${k === cur}"><b>${counts[k]}</b>${ST[k]}</button>`).join('');
  $('#seg').querySelectorAll('button').forEach(b => b.onclick = () => { if (r === 1) seg = b.dataset.s; else seg2 = b.dataset.s; armed = null; renderFilms(); });
  let hint = r === 1 ? HINT[cur] : HINT2[cur];
  if (r === 1 && ph >= 2) hint += ' Le 1er tour est clos.';
  if (r === 1 && ph >= 2 && cur === 'vote') hint = 'Il manquait au moins un vote à la clôture du 1er tour. L\'organisateur tranche.';
  if (r === 2 && ph === 3) hint += ' Le 2e tour est clos.';
  $('#seghint').textContent = hint;
  const items = S.films.filter(f => fn(f) === cur).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const l = $('#list');
  if (!items.length) { l.innerHTML = `<div class="empty">Aucun film ici pour l'instant.</div>`; return; }
  l.innerHTML = items.map(f => cardHTML(f, r)).join('');

  const byId = id => S.films.find(x => x.id === id);
  const vf = r === 1 ? 'votes' : 'votes2', vk = r === 1 ? 'vetoBy' : 'veto2By', dk = r === 1 ? 'decision' : 'decision2';
  const label = s => (r === 1 ? STAT : STAT2)[s];
  l.querySelectorAll('.vote button').forEach(b => b.onclick = () => {
    const f = byId(b.parentElement.dataset.id), before = fn(f);
    const nv = (f[vf] || {})[me] === b.dataset.v ? null : b.dataset.v;
    const nvotes = { ...(f[vf] || {}) }; if (nv) nvotes[me] = nv; else delete nvotes[me];
    const after = fn({ ...f, [vf]: nvotes });
    store.updateFilm(f.id, { [vf + '.' + me]: nv });
    if (after !== before) toast(`${f.fr} passe en « ${label(after)} »`);
  });
  l.querySelectorAll('[data-veto]').forEach(b => b.onclick = () => {
    const id = b.dataset.veto;
    if (armed === `veto${r}${id}`) { armed = null; store.updateFilm(id, { [vk]: me }); toast(r === 1 ? 'Véto posé : film rejeté' : 'Véto posé : film recalé du programme'); }
    else { armed = `veto${r}${id}`; renderFilms(); }
  });
  l.querySelectorAll('[data-unveto]').forEach(b => b.onclick = () => { store.updateFilm(b.dataset.unveto, { [vk]: null }); toast('Véto retiré, tu peux le réutiliser'); });
  l.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => store.updateFilm(b.dataset.id, { [dk]: b.dataset.dec || null }));
  l.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    const id = b.dataset.del;
    if (armed === 'del' + id) { armed = null; store.removeFilm(id); toast('Film supprimé'); } else { armed = 'del' + id; renderFilms(); }
  });
}

/* ═════════ Rendu : proposer ═════════ */
let searchT;
function onSearch() {
  clearTimeout(searchT);
  const q = $('#q').value.trim();
  pick = null;
  if (!HAS_TMDB) { renderAdd(); return; }
  if (q.length < 2) { searchRes = []; renderAdd(); return; }
  searchT = setTimeout(async () => {
    const seq = ++searchSeq;
    try {
      const [mv, col] = await Promise.all([
        tmdb('/search/movie', { query: q, language: 'fr-FR', include_adult: 'false' }),
        tmdb('/search/collection', { query: q, language: 'fr-FR' }),
      ]);
      if (seq !== searchSeq) return;
      searchRes = [
        ...(col.results || []).slice(0, 3).map(c => ({ kind: 'saga', cid: c.id, fr: c.name, vo: c.original_name || c.name, poster: c.poster_path, id: 'c' + c.id })),
        ...(mv.results || []).slice(0, 12).map(m => ({ kind: 'movie', tmdb: m.id, fr: m.title, vo: m.original_title, y: +(m.release_date || '').slice(0, 4) || null, poster: m.poster_path, id: 'm' + m.id })),
      ];
      renderAdd();
    } catch (e) { fail(e); }
  }, 350);
}
function renderAdd() {
  const pk = $('#pick');
  if (pick?.movie) {
    const m = pick.movie;
    pk.innerHTML = `<div class="panel choice"><p class="eyebrow">${esc(m.fr)} fait partie d'une saga</p><h2>${esc(m.collection.name)}</h2>
      <button class="btn" id="pkOne">Proposer ce film seul (${hm(m.min || 0)})</button>
      <button class="btn ghost" id="pkAll">Proposer toute la saga</button>
      <button class="linkbtn" id="pkX" style="margin:0">Annuler</button></div>`;
    $('#pkOne').onclick = () => propose(m);
    $('#pkAll').onclick = () => proposeSaga(m.collection.id);
    $('#pkX').onclick = () => { pick = null; renderAdd(); };
  } else pk.innerHTML = '';

  const out = $('#results');
  let rows;
  if (!HAS_TMDB) {
    const q = norm($('#q').value);
    rows = CAT.filter(c => !q || norm(c.fr + c.vo).includes(q)).map(c => ({ kind: 'demo', ...demoFilm(c) }));
  } else rows = searchRes;
  if (!rows.length) {
    out.innerHTML = `<div class="empty">${HAS_TMDB ? 'Tape au moins 2 lettres : titre de film ou nom de saga (ex. « Retour vers le futur », « Star Wars »).' : 'Rien trouvé dans le catalogue de démo.'}</div>`;
    return;
  }
  out.innerHTML = (HAS_TMDB ? '' : '<p class="hint" style="margin:0 0 6px">Catalogue de démo. Avec la clé TMDB, la recherche couvre tous les films.</p>') + rows.map((r, i) => {
    const seen = r.kind !== 'saga' && isSeen(r), taken = isProposed(r.id);
    const sub = r.kind === 'saga' ? '<span class="tag">Saga complète</span>' : [r.y, r.min ? hm(r.min) : '', r.saga ? `saga ${r.saga} films` : ''].filter(Boolean).join(' · ');
    const main = taken ? '<span class="tag">Déjà proposé</span>' : seen ? '<span class="tag">Déjà vu</span>' : `<button class="btn" data-i="${i}">Proposer</button>`;
    const seenBtn = isAdmin() && r.kind !== 'saga' && !seen ? `<button class="linkbtn" data-seen="${i}" style="margin:0">Déjà vu</button>` : '';
    return `<div class="row">${poster(r)}<div style="min-width:0"><div class="t">${esc(r.fr)}</div><div class="s">${sub}</div></div><div class="acts">${main}${seenBtn}</div></div>`;
  }).join('');
  out.querySelectorAll('[data-i]').forEach(b => b.onclick = () => {
    const r = rows[+b.dataset.i];
    if (r.kind === 'demo') propose(demoFilm(CATM[r.id]));
    else if (r.kind === 'saga') proposeSaga(r.cid);
    else proposeTmdbMovie(r.tmdb);
  });
  out.querySelectorAll('[data-seen]').forEach(b => b.onclick = () => markSeen(rows[+b.dataset.seen]).then(renderAdd));
}

/* ═════════ Questionnaire & suggestions ═════════ */
const QS = [
  { k: 'm', q: 'Ce soir-là, tu as surtout envie de…', multi: 1, o: [['rire', 'Rire'], ['frissons', 'Frissonner'], ['aventure', 'Partir à l\'aventure'], ['emotion', 'Être ému'], ['reflexion', 'Réfléchir'], ['action', 'De l\'action plein les yeux']] },
  { k: 'g', q: 'Tes genres préférés', multi: 1, o: [['sf', 'Science-fiction'], ['fantasy', 'Fantasy'], ['western', 'Western'], ['polar', 'Polar'], ['thriller', 'Thriller'], ['comedie', 'Comédie'], ['animation', 'Animation'], ['horreur', 'Horreur'], ['action', 'Action'], ['drame', 'Drame'], ['guerre', 'Guerre / histoire']] },
  { k: 'd', q: 'Quelles décennies te font envie ?', multi: 1, o: [['old', 'Avant 1970'], ['1970', 'Années 70'], ['1980', 'Années 80'], ['1990', 'Années 90'], ['2000', 'Années 2000'], ['2010', 'Années 2010'], ['2020', 'Années 2020']] },
  { k: 'saga', q: 'Saga complète ou films variés ?', o: [['saga', 'Une saga d\'un bout à l\'autre'], ['mix', 'Un mélange de films différents'], ['any', 'Peu importe']] },
  { k: 'crit', q: 'Les critiques, ça compte ?', o: [['top', 'Oui, que des films très bien notés'], ['mid', 'Un peu, mais une pépite mal aimée me va'], ['any', 'Pas du tout, je fais confiance au groupe']] },
  { k: 'len', q: 'Durée maximum d\'un film', o: [['120', 'Moins de 2h'], ['150', 'Jusqu\'à 2h30'], ['999', '3h ne me font pas peur']] },
  { k: 'o', q: 'D\'où viennent les films ? (tout en VO, évidemment)', multi: 1, o: [['us', 'Hollywood / anglophone'], ['fr', 'Cinéma français'], ['europe', 'Europe'], ['asie', 'Asie'], ['any', 'Peu importe']] },
  { k: 'seen', q: 'Revoir des cultes ou découvrir ?', o: [['culte', 'Revoir des cultes'], ['new', 'Découvrir des films récents'], ['any', 'Les deux']] },
  { k: 'x', q: 'Côté intensité (violence, tension)', o: [['1', 'Tranquille'], ['2', 'Ça peut secouer un peu'], ['3', 'Aucune limite']] },
  { k: 'late', q: 'À 4h du matin, il te faut…', o: [['wake', 'Un film qui réveille'], ['cosy', 'Une comédie doudou'], ['sleep', 'Je dors déjà, mettez ce que vous voulez']] },
];
const LBL = Object.fromEntries(QS.flatMap(q => q.o.map(([v, t]) => [q.k + ':' + v, t])));
const TG = { sf: 878, fantasy: 14, western: 37, polar: 80, thriller: 53, comedie: 35, animation: 16, horreur: 27, action: 28, drame: 18, guerre: 10752 };
const TM = { rire: [35], frissons: [27, 53], aventure: [12], emotion: [18, 10749], reflexion: [18, 9648, 878], action: [28] };
const TL = { us: 'en', fr: 'fr', europe: 'it|es|de|sv|da', asie: 'ja|ko|zh|cn' };
const DEC = { old: ['1900-01-01', '1969-12-31'], 1970: ['1970-01-01', '1979-12-31'], 1980: ['1980-01-01', '1989-12-31'], 1990: ['1990-01-01', '1999-12-31'], 2000: ['2000-01-01', '2009-12-31'], 2010: ['2010-01-01', '2019-12-31'], 2020: ['2020-01-01', '2029-12-31'] };

function suggestDemo(a) {
  const dec = y => y < 1970 ? 'old' : String(Math.floor(y / 10) * 10);
  return CAT.filter(c => !isProposed(c.id)).map(c => {
    let s = 0; const why = [];
    (a.g || []).forEach(g => { if (c.g.includes(g)) { s += 3; why.push(LBL['g:' + g]); } });
    (a.m || []).forEach(m => { if (c.m.includes(m)) { s += 2; why.push(LBL['m:' + m].toLowerCase()); } });
    if ((a.d || []).includes(dec(c.y))) { s += 2; why.push(LBL['d:' + dec(c.y)].toLowerCase()); }
    if (a.saga === 'saga' && c.saga) { s += 3; why.push('saga'); } if (a.saga === 'mix' && c.saga) s -= 3;
    if (a.crit === 'top') { if ((c.rt || 0) >= 90) s += 2; else if (c.rt && c.rt < 85) s -= 2; }
    if (!c.saga && c.min > +(a.len || 999) + 10) s -= 4;
    if ((a.o || []).includes(c.o)) { s += 2; why.push(LBL['o:' + c.o].toLowerCase()); }
    if (a.seen === 'culte' && c.y < 2000) s += 1; if (a.seen === 'new' && c.y >= 2015) s += 1;
    if (a.late === 'wake' && c.m.includes('action')) s += 1; if (a.late === 'cosy' && c.g.includes('comedie')) s += 1;
    if (a.x === '1' && c.g.includes('horreur')) s -= 3;
    return { f: demoFilm(c), s: s + c.im / 10, why: [...new Set(why)].slice(0, 3) };
  }).sort((p, q) => q.s - p.s).slice(0, 6);
}
async function suggestTmdb(a) {
  const want = new Set((a.g || []).map(g => TG[g]));
  const mood = new Set((a.m || []).flatMap(m => TM[m]));
  const all = new Set([...want, ...mood]);
  const base = { language: 'fr-FR', sort_by: 'vote_count.desc', include_adult: 'false' };
  base['vote_count.gte'] = a.crit === 'top' ? 1500 : a.crit === 'mid' ? 400 : 150;
  base['vote_average.gte'] = a.crit === 'top' ? 7.4 : a.crit === 'mid' ? 6.6 : 6;
  if (all.size) base.with_genres = [...all].join('|');
  if (a.len && a.len !== '999') base['with_runtime.lte'] = a.len;
  const langs = (a.o || []).filter(o => o !== 'any').map(o => TL[o]);
  if (langs.length && !(a.o || []).includes('any')) base.with_original_language = langs.join('|');
  if (a.x === '1') base.without_genres = '27';
  let ranges = (a.d || []).map(d => DEC[d]);
  if (a.seen === 'new') ranges = ranges.length ? ranges.filter(r => r[1] >= '2015') : [['2015-01-01', '2030-12-31']];
  if (a.seen === 'culte') ranges = ranges.length ? ranges : [['1900-01-01', '2005-12-31']];
  if (!ranges.length) ranges = [null];
  const pages = await Promise.all(ranges.slice(0, 4).flatMap(r => [1, 2].map(page => tmdb('/discover/movie', { ...base, page, ...(r ? { 'primary_release_date.gte': r[0], 'primary_release_date.lte': r[1] } : {}) }).catch(() => ({ results: [] })))));
  const seenIds = new Set(); const pool = [];
  pages.forEach(p => (p.results || []).forEach(m => { if (!seenIds.has(m.id)) { seenIds.add(m.id); pool.push(m); } }));
  const genreLbl = Object.fromEntries(Object.entries(TG).map(([k, v]) => [v, LBL['g:' + k]]));
  const scored = pool.filter(m => !isProposed('m' + m.id) && !isSeen({ tmdb: m.id, vo: m.original_title, y: +(m.release_date || '').slice(0, 4) }))
    .map(m => {
      const g = m.genre_ids || []; let s = m.vote_average + Math.log10(m.vote_count + 1); const why = [];
      g.forEach(id => { if (want.has(id)) { s += 3; why.push(genreLbl[id]); } else if (mood.has(id)) s += 2; });
      if (a.late === 'wake' && g.includes(28)) s += 1; if (a.late === 'cosy' && g.includes(35)) s += 1;
      if (a.x === '1' && (g.includes(27))) s -= 4;
      return { m, s, why: [...new Set(why)].filter(Boolean).slice(0, 3) };
    }).sort((p, q) => q.s - p.s);
  // un peu de variété : on pioche dans le haut du classement
  const top = scored.slice(0, 14).sort(() => Math.random() - .5).slice(0, 6).sort((p, q) => q.s - p.s);
  const full = await Promise.all(top.map(t => movieFull(t.m.id).catch(() => null)));
  let out = top.map((t, i) => full[i] && { f: full[i], why: t.why }).filter(Boolean);
  if (a.saga === 'saga') out.sort((p, q) => (q.f.collection ? 1 : 0) - (p.f.collection ? 1 : 0));
  if (a.saga === 'mix') out = out.filter(x => !x.f.collection).concat(out.filter(x => x.f.collection));
  return out;
}

function qstate() {
  if (!quiz[me]) { const saved = S.profiles[me]?.answers; quiz[me] = saved ? { i: QS.length, a: { ...saved } } : { i: 0, a: {} }; }
  return quiz[me];
}
function renderQuiz() {
  const st = qstate(), el = $('#quiz');
  if (st.i >= QS.length) {
    const key = me + JSON.stringify(st.a), cache = sugCache[me];
    if (!cache || cache.key !== key) {
      sugCache[me] = { key, list: null };
      el.innerHTML = `<div><p class="eyebrow">Profil de ${esc(P[me].name)}</p><h2>Je cherche des idées…</h2></div>`;
      (HAS_TMDB ? suggestTmdb(st.a) : Promise.resolve(suggestDemo(st.a)))
        .then(list => { if (sugCache[me]?.key === key) { sugCache[me].list = list; if (view === 'quiz') renderQuiz(); } })
        .catch(e => { fail(e); sugCache[me] = null; });
      return;
    }
    if (!cache.list) return;
    el.innerHTML = `<div><p class="eyebrow">Profil de ${esc(P[me].name)}</p><h2>Tes idées pour la nuit</h2></div>
      <div class="list">${cache.list.length ? cache.list.map(({ f, why }, i) => {
        const taken = isProposed(f.id);
        const sagaBtn = f.collection && !isProposed('c' + f.collection.id) ? `<button class="btn ghost" data-saga="${f.collection.id}" style="width:100%">Proposer toute la saga ${esc(f.collection.name)}</button>` : '';
        return `<article class="card">${poster(f)}<div class="info"><h3>${esc(f.fr)}</h3><p class="meta">${metaLine(f)}</p>${chips(f)}${why.length ? `<p class="why">Parce que : ${esc(why.join(', '))}</p>` : ''}</div>
        <div class="full choice">${taken ? '<span class="tag">Déjà proposé</span>' : `<button class="btn" data-sug="${i}" style="width:100%">Proposer au groupe</button>`}${sagaBtn}</div>${links(f)}</article>`;
      }).join('') : '<div class="empty">Aucune idée avec ces critères. Essaie d\'en élargir quelques-uns.</div>'}</div>
      <div class="qnav"><button class="btn ghost" id="redo">Refaire le questionnaire</button><button class="btn ghost" id="more">Autres idées</button></div>`;
    el.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => {
      const f = cache.list[+b.dataset.sug].f;
      if (f.tmdb) { toast('Je récupère les notes…'); movieWithRatings(f.tmdb).then(m => propose({ ...m, collection: undefined })).catch(fail); }
      else propose(f);
    });
    el.querySelectorAll('[data-saga]').forEach(b => b.onclick = () => proposeSaga(+b.dataset.saga));
    $('#redo').onclick = () => { quiz[me] = { i: 0, a: { ...st.a } }; renderQuiz(); };
    $('#more').onclick = () => { sugCache[me] = null; renderQuiz(); };
    return;
  }
  const q = QS[st.i], val = st.a[q.k] ?? (q.multi ? [] : null);
  el.innerHTML = `<div class="qprog">${QS.map((_, i) => `<i class="${i <= st.i ? 'on' : ''}"></i>`).join('')}</div>
    <div><p class="eyebrow">Question ${st.i + 1}/${QS.length} · ${esc(P[me].name)}</p><p class="qtitle">${esc(q.q)}</p>${q.multi ? '<p class="hint" style="margin:6px 0 0">Plusieurs choix possibles</p>' : ''}</div>
    <div class="opts ${q.multi ? '' : 'single'}">${q.o.map(([v, t]) => `<button data-v="${v}" aria-pressed="${q.multi ? val.includes(v) : val === v}">${esc(t)}</button>`).join('')}</div>
    <div class="qnav"><button class="btn ghost" id="qb" ${st.i ? '' : 'style="visibility:hidden"'}>Retour</button><button class="btn" id="qn">${st.i === QS.length - 1 ? 'Voir mes idées' : 'Suivant'}</button></div>`;
  const next = () => { st.i++; if (st.i >= QS.length) store.saveProfile(me, { answers: st.a, at: Date.now() }); renderQuiz(); };
  el.querySelectorAll('.opts button').forEach(b => b.onclick = () => {
    const v = b.dataset.v;
    if (q.multi) { const s = new Set(st.a[q.k] || []); s.has(v) ? s.delete(v) : s.add(v); st.a[q.k] = [...s]; renderQuiz(); }
    else { st.a[q.k] = v; renderQuiz(); setTimeout(() => { if (QS[st.i] === q) next(); }, 260); }
  });
  $('#qb').onclick = () => { st.i--; renderQuiz(); };
  $('#qn').onclick = next;
}

/* ═════════ Rendu : stats du 1er tour ═════════ */
function renderStats() {
  const rows = PEOPLE.map(p => {
    const nb = v => S.films.filter(f => (f.votes || {})[p.k] === v).length;
    return { p, u: nb('u'), n: nb('n'), d: nb('d'), left: todoOf(p.k).length, by: S.films.filter(f => f.by === p.k).length };
  });
  const cols = [['u', 'Pour'], ['n', 'Bof'], ['d', 'Contre'], ['left', phase() === 2 ? 'À voter 2e tour' : 'À voter'], ['by', 'Films proposés']];
  const sum = k => rows.reduce((a, r) => a + r[k], 0);
  $('#stats').innerHTML = `<div><p class="eyebrow">1er tour · ${S.films.length} film${S.films.length > 1 ? 's' : ''}</p><h2>Qui vote quoi ?</h2></div>
    <div class="panel statbox"><table class="stats">
      <thead><tr><th scope="col"><span class="sr">Personne</span></th>${cols.map(([k, t]) => `<th scope="col" class="${k}">${t}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr><th scope="row"><i style="--c:${r.p.color}"></i>${esc(r.p.name)}</th>${cols.map(([k]) => `<td class="${k}">${r[k]}</td>`).join('')}</tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">Total</th>${cols.map(([k]) => `<td>${sum(k)}</td>`).join('')}</tr></tfoot>
    </table></div>
    <p class="hint" style="margin:0">Proposer un film compte automatiquement comme un « pour ». « À voter » : les films qui attendent encore le vote de la personne${phase() === 2 ? ' au 2e tour' : ''}.</p>`;
}

/* ═════════ Navigation ═════════ */
function go(v) { view = v; armed = null; window.scrollTo(0, 0); render(); }
document.querySelectorAll('nav.tabs button').forEach(b => b.onclick = () => go(b.dataset.v));
$('#q').addEventListener('input', onSearch);

function render() {
  if (!me) return;
  renderWho();
  ['prog', 'films', 'add', 'quiz', 'stats'].forEach(k => $('#v-' + k).hidden = k !== view);
  document.querySelectorAll('nav.tabs button').forEach(b => b.dataset.v === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  const n = myTodo().length, bd = $('#badge'); bd.hidden = !n; bd.textContent = n;
  $('#credit').textContent = HAS_TMDB ? 'Données films : TMDB. Ce produit utilise l\'API TMDB sans être approuvé ni certifié par TMDB.' : '';
  if (view === 'prog') renderProg();
  if (view === 'films') renderFilms();
  if (view === 'add') renderAdd();
  if (view === 'quiz') renderQuiz();
  if (view === 'stats') renderStats();
}

/* ═════════ Démarrage ═════════ */
if (DEMO) {
  me = (PEOPLE.find(p => p.admin) || PEOPLE[0]).k;
  store = localStore();
  screen('app');
  store.start();
} else {
  screen('login');
  startFirebase().catch(e => loginError('Impossible de charger Firebase : ' + e.message));
}
