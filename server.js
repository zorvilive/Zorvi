
'use strict';

// Zorvi Backend v2
// Local accounts, sessions, watchlists and TMDB.
// Development use only. Do not expose publicly yet.

const express = require('express');
const dotenv = require('dotenv');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');

dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 3000;
const TMDB_KEY = process.env.TMDB_API_KEY?.trim();
const ORIGIN = `http://${HOST}:${PORT}`;
const COOKIE = 'zorvi_sid';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const scrypt = promisify(crypto.scrypt);

app.disable('x-powered-by');
app.use(express.json({ limit: '8kb' }));

app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Cache-Control', 'no-store');

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.get('origin');
    const fetchSite = req.get('sec-fetch-site');

    if (
      (origin && origin !== ORIGIN) ||
      (fetchSite && !['same-origin', 'none'].includes(fetchSite))
    ) {
      return res.status(403).json({ error: 'Forbidden origin' });
    }
  }

  next();
});

// Database is deliberately outside the public asset routes.
const DATA_DIR = path.join(__dirname, 'private-data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(
  path.join(DATA_DIR, 'zorvi.sqlite'),
  { timeout: 5000 }
);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS watchlist (
    user_id INTEGER NOT NULL,
    item_id TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, item_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

db.prepare('DELETE FROM sessions WHERE expires_at <= ?')
  .run(Date.now());

// Passwords: scrypt with a unique 128-bit salt.
// Memory-hard parameters aligned with OWASP guidance.
const HASH_OPTIONS = {
  N: 131072,
  r: 8,
  p: 1,
  maxmem: 256 * 1024 * 1024
};

async function hashPassword(password, salt) {
  const output = await scrypt(
    password,
    Buffer.from(salt, 'hex'),
    64,
    HASH_OPTIONS
  );
  return output.toString('hex');
}

const DUMMY_SALT = '3f02a941e85b712f695b88f0c19668d2';

function digest(token) {
  return crypto.createHash('sha256')
    .update(token)
    .digest('hex');
}

function getToken(req) {
  const match = /(?:^|;\s*)zorvi_sid=([a-f0-9]{64})(?:;|$)/
    .exec(req.headers.cookie || '');

  return match?.[1] || null;
}

function getUser(req) {
  const token = getToken(req);
  if (!token) return null;

  return db.prepare(`
    SELECT users.id, users.email
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ?
      AND sessions.expires_at > ?
  `).get(digest(token), Date.now()) || null;
}

function requireUser(req, res, next) {
  const user = getUser(req);

  if (!user) {
    return res.status(401).json({
      error: 'Please sign in'
    });
  }

  req.user = user;
  next();
}

function createSession(req, res, userId) {
  const previous = getToken(req);

  if (previous) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?')
      .run(digest(previous));
  }

  const token = crypto.randomBytes(32).toString('hex');

  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at)
    VALUES (?, ?, ?)
  `).run(digest(token), userId, Date.now() + SESSION_MS);

  res.cookie(COOKIE, token, {
    httpOnly: true,
    secure: false, // Local HTTP only. HTTPS required for public release.
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_MS
  });
}

const attempts = new Map();

function authLimit(req, res, next) {
  const now = Date.now();

  // A small local-development safeguard, not production rate limiting.
  if (attempts.size > 1000) attempts.clear();

  const key = `${req.path}:${req.socket.remoteAddress}`;
  let entry = attempts.get(key);

  if (!entry || entry.reset <= now) {
    entry = { count: 0, reset: now + 15 * 60 * 1000 };
  }

  entry.count += 1;
  attempts.set(key, entry);

  if (entry.count > 8) {
    return res.status(429).json({
      error: 'Too many attempts. Try again later.'
    });
  }

  next();
}

function validCredentials(email, password) {
  return (
    typeof email === 'string' &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) &&
    typeof password === 'string' &&
    password.length >= 12 &&
    password.length <= 128
  );
}

// Registration
app.post('/api/auth/register', authLimit, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!validCredentials(email, password)) {
      return res.status(400).json({
        error: 'Use a valid email and a password of 12-128 characters.'
      });
    }

    const normalized = email.trim().toLowerCase();

    if (db.prepare('SELECT id FROM users WHERE email = ?')
      .get(normalized)) {
      return res.status(409).json({
        error: 'Account already exists.'
      });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = await hashPassword(password, salt);

    const result = db.prepare(`
      INSERT INTO users (email, password_hash, salt, created_at)
      VALUES (?, ?, ?, ?)
    `).run(normalized, passwordHash, salt, Date.now());

    createSession(req, res, Number(result.lastInsertRowid));

    res.status(201).json({
      user: {
        id: Number(result.lastInsertRowid),
        email: normalized
      }
    });
  } catch (error) {
    next(error);
  }
});

// Login
app.post('/api/auth/login', authLimit, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      email.length > 254 ||
      password.length > 128
    ) {
      return res.status(400).json({
        error: 'Invalid credentials'
      });
    }

    const user = db.prepare(
      'SELECT * FROM users WHERE email = ?'
    ).get(email.trim().toLowerCase());

    const computed = await hashPassword(
      password,
      user?.salt || DUMMY_SALT
    );

    const actual = Buffer.from(computed, 'hex');
    const expected = Buffer.from(
      user?.password_hash || '00'.repeat(64),
      'hex'
    );

    if (
      !user ||
      !crypto.timingSafeEqual(actual, expected)
    ) {
      return res.status(401).json({
        error: 'Invalid email or password'
      });
    }

    createSession(req, res, user.id);

    res.json({
      user: { id: user.id, email: user.email }
    });
  } catch (error) {
    next(error);
  }
});

// Current session
app.get('/api/auth/me', (req, res) => {
  res.json({ user: getUser(req) });
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  const token = getToken(req);

  if (token) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?')
      .run(digest(token));
  }

  res.clearCookie(COOKIE, { path: '/' });
  res.json({ success: true });
});

// TMDB access
async function tmdb(endpoint, parameters = {}) {
  if (!TMDB_KEY) throw new Error('TMDB key missing');

  const url = new URL(
    `https://api.themoviedb.org/3${endpoint}`
  );

  url.searchParams.set('api_key', TMDB_KEY);
  url.searchParams.set('language', 'en-US');

  for (const [name, value] of Object.entries(parameters)) {
    url.searchParams.set(name, String(value));
  }

  const response = await fetch(url, {
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    throw new Error(`TMDB HTTP ${response.status}`);
  }

  return response.json();
}

app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    application: 'Zorvi',
    database: 'connected',
    tmdbConfigured: Boolean(TMDB_KEY)
  });
});

const catalogs = {
  trending: ['/trending/all/week', {}],
  movies: ['/movie/popular', {}],
  series: ['/tv/popular', {}],
  anime: ['/discover/tv', {
    with_genres: '16',
    with_original_language: 'ja',
    sort_by: 'popularity.desc'
  }]
};

for (const [name, [endpoint, params]]
  of Object.entries(catalogs)) {

  app.get(`/api/${name}`, async (req, res) => {
    try {
      res.json(await tmdb(endpoint, params));
    } catch (error) {
      console.error(name, error.message);
      res.status(502).json({
        error: 'Unable to load catalog'
      });
    }
  });
}

app.get('/api/search', async (req, res) => {
  const query = String(req.query.q || '').trim();

  if (!query || query.length > 100) {
    return res.status(400).json({
      error: 'Enter a search between 1 and 100 characters'
    });
  }

  try {
    res.json(await tmdb('/search/multi', {
      query,
      include_adult: 'false'
    }));
  } catch (error) {
    console.error('Search:', error.message);
    res.status(502).json({
      error: 'Search unavailable'
    });
  }
});

// Build a safe watchlist record from authoritative TMDB data.
function normalizeMedia(media, id, data) {
  const title = data.title || data.name;
  const date = data.release_date || data.first_air_date || '';
  const genres = Array.isArray(data.genres) ? data.genres : [];

  const isAnime = media === 'tv' &&
    data.original_language === 'ja' &&
    genres.some(g => g.id === 16);

  return {
    id: `${media}-${id}`,
    title: String(title || 'Untitled').slice(0, 250),
    type: isAnime ? 'Anime' : media === 'movie' ? 'Movie' : 'Series',
    genres: genres.map(g => g.name).join(', ').slice(0, 250),
    year: /^\d{4}/.test(date) ? date.slice(0, 4) : 'TBA',
    duration: media === 'movie' ? 'Movie' : 'TV Series',
    rating: Number(data.vote_average || 0).toFixed(1) + '/10',
    description: String(data.overview || 'No description').slice(0, 3000),
    badge: 'MY LIST',
    image: data.poster_path
      ? `https://image.tmdb.org/t/p/w500${data.poster_path}`
      : '',
    backdrop: data.backdrop_path
      ? `https://image.tmdb.org/t/p/w1280${data.backdrop_path}`
      : ''
  };
}

// Read the logged-in user's watchlist.
app.get('/api/watchlist', requireUser, (req, res) => {
  const rows = db.prepare(`
    SELECT data FROM watchlist
    WHERE user_id = ?
    ORDER BY created_at DESC
  `).all(req.user.id);

  res.json({
    results: rows.map(row => JSON.parse(row.data))
  });
});

// Save one title to the account.
app.post('/api/watchlist', requireUser, async (req, res, next) => {
  try {
    const itemId = req.body?.id;

    if (
      typeof itemId !== 'string' ||
      !/^(movie|tv)-[1-9]\d{0,9}$/.test(itemId)
    ) {
      return res.status(400).json({
        error: 'Invalid movie or TV identifier'
      });
    }

    const [media, identifier] = itemId.split('-');
    const id = Number(identifier);

    if (!Number.isSafeInteger(id)) {
      return res.status(400).json({
        error: 'Invalid identifier'
      });
    }

    const count = db.prepare(
      'SELECT COUNT(*) AS total FROM watchlist WHERE user_id = ?'
    ).get(req.user.id).total;

    const existing = db.prepare(`
      SELECT item_id FROM watchlist
      WHERE user_id = ? AND item_id = ?
    `).get(req.user.id, itemId);

    if (count >= 200 && !existing) {
      return res.status(400).json({
        error: 'Watchlist limit reached (200)'
      });
    }

    const details = await tmdb(`/${media}/${id}`);
    const item = normalizeMedia(media, id, details);

    db.prepare(`
      INSERT INTO watchlist (user_id, item_id, data, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id, item_id)
      DO UPDATE SET data = excluded.data
    `).run(
      req.user.id,
      itemId,
      JSON.stringify(item),
      Date.now()
    );

    res.json({ success: true, item });
  } catch (error) {
    next(error);
  }
});

// Remove a saved title.
app.delete('/api/watchlist/:id', requireUser, (req, res) => {
  const itemId = req.params.id;

  if (!/^(movie|tv)-[1-9]\d{0,9}$/.test(itemId)) {
    return res.status(400).json({
      error: 'Invalid identifier'
    });
  }

  db.prepare(`
    DELETE FROM watchlist
    WHERE user_id = ? AND item_id = ?
  `).run(req.user.id, itemId);

  res.json({ success: true });
});

// Only explicitly approved frontend files can be served.
// This prevents the browser accessing .env or the SQLite DB.
app.get('/', (req, res) =>
  res.sendFile(path.join(__dirname, 'index.html'))
);

app.get('/styles.css', (req, res) =>
  res.sendFile(path.join(__dirname, 'styles.css'))
);

app.get('/app.js', (req, res) =>
  res.sendFile(path.join(__dirname, 'app.js'))
);

app.use('/assets', express.static(
  path.join(__dirname, 'assets'),
  { dotfiles: 'deny', index: false }
));

// Zorvi Cinematic: additional read-only TMDB detail and episode routes
require('./zorvi-media-routes')(app, tmdb);


// Zorvi profile, progress, and dedicated frontend routes.
require('./zorvi-profile-routes')(app, { db, requireUser });
app.get(['/movies','/series','/anime','/discover','/my-list','/trending',
  '/movie/:id','/series/:id','/watch/:kind/:id'], (req,res) =>
  res.sendFile(path.join(__dirname, 'index.html')));

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((error, req, res, next) => {
  console.error('Zorvi error:', error.message);
  res.status(error.status || 500).json({
    error: 'The request could not be completed'
  });
});

app.listen(PORT, HOST, () => {
  console.log('------------------------------');
  console.log('ZORVI BACKEND V2 ONLINE');
  console.log(`Website: ${ORIGIN}`);
  console.log('Database: SQLite');
  console.log('Accounts: Enabled');
  console.log('Watchlists: Enabled');
  console.log('Local development only');
  console.log('------------------------------');
});
