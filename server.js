'use strict';
/*
 * Zorvi Render backend with persistent PostgreSQL accounts, watchlists and
 * per-user viewing history. Local development also requires a dedicated PostgreSQL database.
 *
 * Required on Render: DATABASE_URL, TMDB_API_KEY.
 * Optional: PUBLIC_ORIGIN, ALLOW_REGISTRATION=1, PORT.
 * Password reset email: RESEND_API_KEY, PASSWORD_RESET_FROM.
 */
require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });

if (!process.env.DATABASE_URL) {
  // Never silently start ephemeral SQLite with real users on Render.
  if (process.env.RENDER === 'true' || process.env.NODE_ENV === 'production') {
    throw new Error('DATABASE_URL is required for public Zorvi. Connect persistent PostgreSQL first.');
  }
  throw new Error('Local Zorvi requires DATABASE_URL pointing to a dedicated PostgreSQL development database. The obsolete SQLite fallback is no longer included.');
} else {
  const express = require('express');
  const { Pool } = require('pg');
  const path = require('node:path');
  const crypto = require('node:crypto');
  const { AsyncLocalStorage } = require('node:async_hooks');
  const { promisify } = require('node:util');
  const scrypt = promisify(crypto.scrypt);
  const app = express();
  const production = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
  const host = production ? '0.0.0.0' : '127.0.0.1';
  const port = Number(process.env.PORT) || (production ? 10000 : 3000);
  const renderUrl = process.env.RENDER_EXTERNAL_URL?.trim();
  const publicOrigin = new URL(process.env.PUBLIC_ORIGIN?.trim() || renderUrl || `http://127.0.0.1:${port}`).origin;
  const renderOrigin = renderUrl ? new URL(renderUrl).origin : null;
  const apiKey = process.env.TMDB_API_KEY?.trim();
  const cookieName = 'zorvi_sid';
  const sessionAge = 30 * 24 * 60 * 60 * 1000;
  const sessionRenewWindow = 7 * 24 * 60 * 60 * 1000;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 4, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 });
  const transientDatabaseCodes=new Set(['ECONNREFUSED','ECONNRESET','EPIPE','57P01','57P02','57P03','08000','08003','08006']);
  pool.on('error', err => {
    const code=typeof err?.code==='string'&&/^[A-Z0-9_]{1,32}$/.test(err.code)?err.code:'UNEXPECTED';
    console.error(JSON.stringify({level:'error',event:'postgres_idle_client_error',code}));
  });
  app.disable('x-powered-by');
  if (production) app.set('trust proxy', 1); // Render reverse proxy.
  // Stripe webhook must read the original request bytes before express.json().
  const stripeTips = require('./zorvi-stripe-routes');
  stripeTips.mountWebhook(app, express, query);

  // Localize catalog metadata only when a supported Zorvi hostname requests
  // a valid UI locale; unrelated clients and API calls remain unchanged.
  const uiLanguages = Object.freeze({
    en:'en-US', es:'es-ES', fr:'fr-FR', de:'de-DE', it:'it-IT',
    pt:'pt-BR', hi:'hi-IN', ja:'ja-JP', ko:'ko-KR', ar:'ar-SA',
    tr:'tr-TR', nl:'nl-NL', pl:'pl-PL'
  });
  const requestContext=new AsyncLocalStorage();
  app.use((req,res,next)=>requestContext.run(req,next));
  const uiLanguageContext = new AsyncLocalStorage();
  const metadataPreviewContext = new AsyncLocalStorage();
  const healthPreviewContext=new AsyncLocalStorage();
  const isolatedStagingHost=req=>process.env.ZORVI_ISOLATED_STAGING==='true'&&String(req.get('host')||'').toLowerCase().split(':')[0]===new URL(publicOrigin).hostname;
  const healthPreviewHost=req=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').toLowerCase().split(':')[0])||isolatedStagingHost(req);
  const {createMetadataCache,metadataPolicy,metadataKey}=require('./zorvi-metadata-cache');
  const metadataCache=createMetadataCache();
  // Idle cache cleanup does not evict usable or stale-fallback metadata.
  setInterval(()=>metadataCache.pruneExpired(),60000).unref();
  const metadataPreviewEnabled=()=>metadataPreviewContext.getStore()===true;
  app.use((req, res, next) => {
    const domain = String(req.get('host') || '').toLowerCase().split(':')[0];
    const allowed = ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(domain);
    const chosen = String(req.query?.ui_language || '');
    const region = Object.values(uiLanguages).includes(chosen) ? chosen : null;
    const continueRequest=()=>allowed && req.method === 'GET' && region && req.path.startsWith('/api/')
      ? uiLanguageContext.run(region,next) : next();
    if(allowed && req.method==='GET' && req.path.startsWith('/api/')){
      return metadataPreviewContext.run(true,()=>healthPreviewContext.run(healthPreviewHost(req),continueRequest));
    }
    return continueRequest();
  });
  // Allow native TV apps to exchange short-lived pairing codes without browser cookies.
  // Approval itself remains same-origin and requires an active website sign-in.
  app.use('/api/tv/device', (req, res, next) => {
    if (req.path !== '/approve') {
      res.set('Access-Control-Allow-Origin', '*');
      res.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      if (req.method === 'OPTIONS') return res.status(204).end();
    }
    next();
  });
  // TV apps run in platform-specific origins; public discovery data may be read.
  app.use('/api/tv/catalog', (req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    next();
  });

  function isZorviOrigin(req, origin) {
    if (origin === publicOrigin || origin === renderOrigin) return true;
    // Use the Host received by the app. Client-supplied X-Forwarded-Host is ignored.
    const hostname = req.get('host')?.toLowerCase();
    if (!hostname || !/^(?:[a-z0-9.-]+|\[[a-f0-9:.]+\])(?::\d{1,5})?$/.test(hostname)) return false;
    try {
      const target = new URL(`${production ? 'https' : req.protocol}://${hostname}`);
      return origin === target.origin;
    } catch {
      return false;
    }
  }

  // HTTPS and same-origin cookie protection for state-changing browser requests.
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    if (production && req.secure) res.set('Strict-Transport-Security', 'max-age=31536000');
    res.set('X-Permitted-Cross-Domain-Policies', 'none');
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.set('X-Frame-Options', 'DENY');
    res.set('Content-Security-Policy', "frame-ancestors 'none'");
    res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.get('origin');
      const fetchSite = req.get('sec-fetch-site');
      const tvDeviceCall = /^\/api\/tv\/device\/(?:start|poll|logout)$/.test(req.path);
      if (!tvDeviceCall && ((origin && !isZorviOrigin(req, origin)) ||
          (fetchSite && !['same-origin', 'none'].includes(fetchSite)))) {
        return res.status(403).json({ error: 'Forbidden origin' });
      }
    }
    next();
  });

  // Reject disallowed origins before parsing bodies. Keep signed webhooks above this parser.
  app.use(express.json({ limit: '12kb' }));
  // Staging-only presentation decoration; all existing route and permission checks remain.
  require('./zorvi-site-experience')(app);

  // Best-effort per-process rate limiting; use external WAF for public scale.
  const limits = new Map();
  let lastLimitSweep=0;
  function limit(prefix, allowed, windowMs) {
    return (req, res, next) => {
      const now = Date.now();
      if(now-lastLimitSweep>60000){
        lastLimitSweep=now;
        for(const [key,value] of limits)if(value.expires<=now)limits.delete(key);
      }
      const key = `${prefix}:${req.ip}`;
      let entry = limits.get(key);
      if (!entry || entry.expires <= now) {
        if(!entry&&limits.size>=12000){res.set('Retry-After','30');return res.status(429).json({error:'Too many requests. Try again shortly.'});}
        entry = { count: 0, expires: now + windowMs };
      }
      entry.count++;
      limits.set(key, entry);
      if (entry.count > allowed) {res.set('Retry-After',String(Math.max(1,Math.ceil((entry.expires-now)/1000))));return res.status(429).json({ error: 'Too many requests. Try again later.' });}
      next();
    };
  }
  // Low-cardinality counters; no raw paths, bodies, IPs or account identifiers.
  const ops={started:Date.now(),requests:0,errors:0,aborted:0,slow:0,limited:0,overload:0,active:0,peak:0,groups:{}};
  const recentHealth=new Map();
  const {createOperationMetrics}=require('./zorvi-operation-metrics');
  const operationMetrics=createOperationMetrics();
  const observeTiming=operationMetrics.observe;
  const recovery={retried:0,recovered:0,failed:0,circuitUntil:0,consecutive:0};
  function noteHealth(group,code,ms){
    const minute=Math.floor(Date.now()/60000);
    for(const key of recentHealth.keys())if(key<minute-14)recentHealth.delete(key);
    if(!recentHealth.has(minute))recentHealth.set(minute,{});
    const bucket=recentHealth.get(minute),row=bucket[group]||=({requests:0,errors:0,aborted:0,slow:0,limited:0});
    row.requests++;if(code===499)row.aborted++;if(code>=500)row.errors++;if(ms>=1500)row.slow++;if(code===429)row.limited++;
  }
  function recentHealthSummary(){
    const since=Math.floor(Date.now()/60000)-14,groups={};
    for(const [minute,bucket] of recentHealth)if(minute>=since)for(const [group,row] of Object.entries(bucket)){
      const total=groups[group]||=({requests:0,errors:0,aborted:0,slow:0,limited:0});
      for(const key of Object.keys(total))total[key]+=row[key];
    }
    return groups;
  }
  // Rate-limited structured failure logs: do not include URLs, request bodies,
  // account identifiers, credentials or upstream exception text.
  const failureLogTimes=new Map();
  const {createHttp404Diagnostics}=require('./zorvi-http-404-diagnostics');
  app.use(createHttp404Diagnostics());
  app.use('/api',(req,res,next)=>{
    const start=performance.now(),section=req.path.split('/')[1]||'other';
    const group=['auth','profile','progress','watchlist','media','search','admin','staff','playback','player','web-live','tv','discovery','collections','browse','health','sports','party','social','friends','just-released','coming-soon'].includes(section)?section:'other';
    ops.active++;ops.peak=Math.max(ops.peak,ops.active);let done=false;
    const finish=()=>{if(done)return;done=true;ops.active--;ops.requests++;
      const ms=performance.now()-start,code=res.writableFinished?res.statusCode:499;
      const counts=ops.groups[group]||=( {requests:0,errors:0,aborted:0,slow:0} );
      counts.requests++;if(code===499){ops.aborted++;counts.aborted++;const key='abort:'+group,now=Date.now();if(now-(failureLogTimes.get(key)||0)>=60000){failureLogTimes.set(key,now);if(failureLogTimes.size>100)failureLogTimes.delete(failureLogTimes.keys().next().value);console.warn(JSON.stringify({level:'warn',event:'api_client_abort',group,duration_ms:Math.round(ms)}));}}if(code>=500){ops.errors++;counts.errors++;const key=group+':'+code,now=Date.now();if(now-(failureLogTimes.get(key)||0)>=60000){failureLogTimes.set(key,now);if(failureLogTimes.size>100)failureLogTimes.delete(failureLogTimes.keys().next().value);console.error(JSON.stringify({level:'error',event:'api_failure',group,status:code,duration_ms:Math.round(ms)}));}}
      if(ms>=1500){ops.slow++;counts.slow++;}
      if(code===429)ops.limited++;
      noteHealth(group,code,ms);
    };
    res.once('finish',finish);res.once('close',finish);next();
  });
  // A full eight-person room can exceed 180 requests per minute behind one NAT.
  // Keep a separate bounded IP budget for authenticated room transport ONLY.
  const generalApiLimit=limit('api',180,60000), partyTransportLimit=limit('party-transport',900,60000);
  app.use('/api',(req,res,next)=>{
    const transport=(req.method==='GET'&&/^\/party\/[a-f0-9]{32}(?:\/events)?$/.test(req.path))||
      (req.method==='POST'&&/^\/party\/[a-f0-9]{32}\/(?:presence|player-status|state)$/.test(req.path));
    return (transport?partyTransportLimit:generalApiLimit)(req,res,next);
  });
  // Cap expensive concurrent public catalog requests, not account or progress writes.
  let catalogInFlight=0;
  app.use('/api',(req,res,next)=>{
    if(req.method!=='GET'||!/^\/(?:search|browse|collections|media|trending|popular|top-rated|upcoming|tv\/catalog)(?:\/|$)/.test(req.path))return next();
    if(catalogInFlight>=48){ops.overload++;res.set('Retry-After','3');return res.status(503).json({error:'Zorvi is busy. Please retry shortly.'});}
    catalogInFlight++;let done=false;
    const release=()=>{if(!done){done=true;catalogInFlight--;}};
    res.once('finish',release);res.once('close',release);next();
  });
  stripeTips.mountCheckout(app, { publicOrigin, limit });
  const authLimit = limit('auth', 8, 15 * 60000);
  const maintenancePreview=req=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').split(':')[0].toLowerCase())||isolatedStagingHost(req);

  function databaseOperation(sql) {
    const text=String(sql).trim().replace(/\s+/g,' ').slice(0,240);
    const command=(/^(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|WITH)\b/i.exec(text)?.[1]||'other').toLowerCase();
    const target=/\b(?:FROM|INTO|UPDATE|TABLE)\s+([a-z_][a-z0-9_]*)/i.exec(text)?.[1]?.toLowerCase();
    const table=['sessions','users','zorvi_tv_pairing'].includes(target)?target:'other';
    return 'db_'+command+'_'+table;
  }
  async function query(sql, values = [], operation) {
    return observeTiming(operation||databaseOperation(sql),()=>pool.query(sql, values));
  }
  async function transaction(work) {
    const client = await observeTiming('db_pool_acquire',()=>pool.connect());
    const rawClientQuery=client.query.bind(client);
    client.query=(...args)=>observeTiming(databaseOperation(args[0]),()=>rawClientQuery(...args));
    try {
      await client.query('BEGIN');
      const result = await work(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  async function initDatabase() {
    await query(`CREATE TABLE IF NOT EXISTS users (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )`);
    await query(`CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at BIGINT NOT NULL
    )`);
    await query(`CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at)`);
    await query('CREATE INDEX IF NOT EXISTS sessions_user_expiry ON sessions(user_id,expires_at)');
    // Persistent browser sessions can slide forward while the member is active.
    await query(`ALTER TABLE sessions ADD COLUMN IF NOT EXISTS persistent BOOLEAN NOT NULL DEFAULT TRUE`);
    await query(`CREATE TABLE IF NOT EXISTS watchlist (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_id TEXT NOT NULL,
      data JSONB NOT NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, item_id)
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_profile_settings (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      display_name TEXT NOT NULL DEFAULT '',
      autoplay_next INTEGER NOT NULL DEFAULT 0,
      reduced_motion INTEGER NOT NULL DEFAULT 0
    )`);
    // Appearance Studio is additive. Existing profile names, autoplay and motion settings stay intact.
    await query(`ALTER TABLE zorvi_profile_settings ADD COLUMN IF NOT EXISTS appearance JSONB NOT NULL DEFAULT '{}'::jsonb`);
    // NULL means the member has never chosen a site language; guests use their local preference.
    await query(`ALTER TABLE zorvi_profile_settings ADD COLUMN IF NOT EXISTS ui_language TEXT DEFAULT NULL`);
    // Default false means every existing account is exempt from the new
    // language welcome dialog, even if they sign in from another device.
    await query(`ALTER TABLE zorvi_profile_settings ADD COLUMN IF NOT EXISTS ui_language_onboarding BOOLEAN NOT NULL DEFAULT FALSE`);
    await query(`ALTER TABLE zorvi_profile_settings ADD COLUMN IF NOT EXISTS founder_theme_enabled BOOLEAN NOT NULL DEFAULT FALSE`);
    // Preserve an explicit theme choice separately from the old false-by-default value.
    // Existing and newly registered eligible members default to Founder mode on preview.
    await query(`ALTER TABLE zorvi_profile_settings ADD COLUMN IF NOT EXISTS founder_theme_customized BOOLEAN NOT NULL DEFAULT FALSE`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_watch_progress (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
      media_id BIGINT NOT NULL,
      season_number INTEGER NOT NULL DEFAULT 0,
      episode_number INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      episode_title TEXT NOT NULL DEFAULT '',
      poster_path TEXT NOT NULL DEFAULT '',
      position_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
      duration_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      source_id TEXT NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL,
      last_watched_at BIGINT NOT NULL,
      PRIMARY KEY(user_id, media_type, media_id, season_number, episode_number)
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_progress_recent ON zorvi_watch_progress(user_id, last_watched_at DESC)`);
    await query(`DELETE FROM sessions WHERE expires_at <= $1`, [Date.now()]);
  }

  // scrypt with a unique salt and constant-time comparisons. Serialize expensive
  // hash operations on small free Render instances to avoid memory exhaustion.
  const scryptOptions = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };
  let passwordHashQueue = Promise.resolve();
  function passwordHash(password, salt) {
    const work = passwordHashQueue.then(async () => {
      const buffer = await scrypt(password, Buffer.from(salt, 'hex'), 64, scryptOptions);
      return buffer.toString('hex');
    });
    passwordHashQueue = work.catch(() => {});
    return work;
  }
  const dummySalt = '3f02a941e85b712f695b88f0c19668d2';
  const digest = token => crypto.createHash('sha256').update(token).digest('hex');
  function getToken(req) {
    return /(?:^|;\s*)zorvi_sid=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1] || null;
  }
  async function userFromRequest(req) {
    const token = getToken(req);
    if (!token) return null;
    const now = Date.now();
    const tokenHash = digest(token);
    const result = await query(`SELECT u.id, u.email, s.expires_at, s.persistent FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.expires_at>$2`, [tokenHash, now]);
    const session = result.rows[0];
    if (!session) return null;
    // Keep active members signed in: renew persistent sessions only near expiry.
    // Session-only logins remain session-only and are never silently upgraded.
    if (session.persistent === true && Number(session.expires_at) <= now + sessionRenewWindow) {
      const renewed = await query('UPDATE sessions SET expires_at=$2 WHERE token_hash=$1 AND expires_at>$3 RETURNING expires_at',
        [tokenHash, now + sessionAge, now]);
      if (!renewed.rowCount) return null;
      resCookieForSession(req, token);
    }
    return { id: Number(session.id), email: session.email };
  }
  function resCookieForSession(req, token) {
    const res = req.res;
    if (!res || res.headersSent) return;
    res.cookie(cookieName, token, { httpOnly: true, secure: production, sameSite: 'strict', path: '/', maxAge: sessionAge });
  }
  // Guests have an anonymous, HttpOnly identity. They are not auth users and
  // never gain account-only permissions by receiving a guest tag.
  const guestPresence = require('./zorvi-guest-routes')({
    app, query, transaction, userFromRequest, asyncHandler: (fn) =>
      (req, res, next) => Promise.resolve(fn(req, res)).catch(next), production
  });
  // Register TV pairing API and prime its table before the first TV opens.
  const tvDeviceAuth=require('./zorvi-tv-device-auth')(app, { pool, query, userFromRequest, limit, observeTiming });
  async function requireUser(req, res, next) {
    try {
      req.user = await userFromRequest(req);
      if (!req.user) return res.status(401).json({ error: 'Please sign in' });
      next();
    } catch (err) { next(err); }
  }
  async function createSession(req, res, userId, verifiedHash, persistent = true) {
    const oldToken = getToken(req);
    const token = crypto.randomBytes(32).toString('hex');
    const created = await transaction(async client => {
      const account = await client.query('SELECT password_hash FROM users WHERE id=$1 FOR UPDATE', [userId]);
      if (account.rows[0]?.password_hash !== verifiedHash) return false;
      if (oldToken) await client.query('DELETE FROM sessions WHERE token_hash=$1', [digest(oldToken)]);
      await client.query('INSERT INTO sessions(token_hash,user_id,expires_at,persistent) VALUES ($1,$2,$3,$4)',
        [digest(token), userId, Date.now() + sessionAge, persistent]);
      return true;
    });
    if (!created) return false;
    const options = { httpOnly: true, secure: production, sameSite: 'strict', path: '/' };
    if (persistent) options.maxAge = sessionAge;
    res.cookie(cookieName, token, options);
    return true;
  }
  function credentialsValid(email, password) {
    return typeof email === 'string' && email.trim().length <= 254 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
      typeof password === 'string' && password.length >= 12 && password.length <= 128;
  }
  function asyncHandler(fn) { return (req, res, next) => Promise.resolve(fn(req, res)).catch(next); }

  const viewingProfiles=require('./zorvi-viewing-profiles')({app,query,transaction,requireUser,asyncHandler});
  const {requireViewingUser,scopedQuery}=viewingProfiles;
  app.get('/api/auth/me', asyncHandler(async (req, res) => {
    const user=await observeTiming('auth_session_check',()=>userFromRequest(req));
    res.json({ user });
  }));
  app.post('/api/auth/register', authLimit, asyncHandler(async (req, res) => {
    if (production && process.env.ALLOW_REGISTRATION !== '1') {
      return res.status(503).json({ error: 'Registration is temporarily unavailable' });
    }
    const { email, password } = req.body || {};
    if (!credentialsValid(email, password)) {
      return res.status(400).json({ error: 'Enter a valid email and password of 12–128 characters' });
    }
    const normalized = email.trim().toLowerCase();
    const existing = await query('SELECT id FROM users WHERE email=$1', [normalized]);
    if (existing.rowCount) return res.status(409).json({ error: 'Account already exists' });
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = await passwordHash(password, salt);
    let row;
    try {
      const inserted = await query(`INSERT INTO users(email,password_hash,salt,created_at)
        VALUES($1,$2,$3,$4) RETURNING id`, [normalized, hash, salt, Date.now()]);
      row = inserted.rows[0];
    } catch (error) {
      if (error.code === '23505') return res.status(409).json({ error: 'Account already exists' });
      throw error;
    }
    if (!await createSession(req, res, row.id, hash)) {
      return res.status(401).json({ error: 'Please sign in again.' });
    }
    // Only accounts created after this rollout receive the one-time language
    // welcome flow. Existing accounts never have this flag retroactively set.
    try {
      await query(`INSERT INTO zorvi_profile_settings(user_id,ui_language_onboarding)
        VALUES($1,TRUE) ON CONFLICT (user_id) DO UPDATE
        SET ui_language_onboarding=TRUE`, [row.id]);
    } catch (error) {
      console.error('Language welcome flag could not be saved:', error.message);
    }
    try { await guestPresence.mergeGuest(req, res, row.id); }
    catch (error) { console.error('Guest conversion retryable:', error.message); }
    res.status(201).json({ user: { id: Number(row.id), email: normalized } });
  }));
  app.post('/api/auth/login', authLimit, asyncHandler(async (req, res) => {
    const { email, password, stayLoggedIn } = req.body || {};
    if (typeof email !== 'string' || email.length > 254 || typeof password !== 'string' || password.length > 128) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    const result = await query('SELECT * FROM users WHERE email=$1', [email.trim().toLowerCase()]);
    const user = result.rows[0];
    const computed = Buffer.from(await passwordHash(password, user?.salt || dummySalt), 'hex');
    const expected = Buffer.from(user?.password_hash || '00'.repeat(64), 'hex');
    if (!user || computed.length !== expected.length || !crypto.timingSafeEqual(computed, expected) ||
        !await createSession(req, res, user.id, user.password_hash, stayLoggedIn !== false)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    try { await guestPresence.mergeGuest(req, res, user.id); }
    catch (error) { console.error('Guest conversion retryable:', error.message); }
    res.json({ user: { id: Number(user.id), email: user.email } });
  }));
  // Account password changes are authenticated, rate limited, and atomic.
  app.post('/api/auth/change-password', (req,res,next)=>maintenancePreview(req)?next():res.status(404).json({error:'Not found'}), authLimit, requireUser, asyncHandler(async (req,res)=>{
    res.set('Cache-Control','private, no-store');
    const current=req.body?.current_password,replacement=req.body?.new_password;
    if(typeof current!=='string'||!current.length||current.length>128||
       typeof replacement!=='string'||replacement.length<12||replacement.length>128||current===replacement)
      return res.status(400).json({error:'Choose a different password of 12–128 characters'});
    const row=(await query('SELECT password_hash,salt FROM users WHERE id=$1',[req.user.id])).rows[0];
    if(!row)return res.status(401).json({error:'Sign in again'});
    const actual=Buffer.from(await passwordHash(current,row.salt),'hex'),expected=Buffer.from(row.password_hash,'hex');
    if(actual.length!==expected.length||!crypto.timingSafeEqual(actual,expected))return res.status(401).json({error:'Current password is incorrect'});
    const salt=crypto.randomBytes(16).toString('hex'),hash=await passwordHash(replacement,salt);
    const changed=await transaction(async client=>{
      const result=await client.query('UPDATE users SET salt=$1,password_hash=$2 WHERE id=$3 AND password_hash=$4',[salt,hash,req.user.id,row.password_hash]);
      if(!result.rowCount)return false;
      await client.query('DELETE FROM sessions WHERE user_id=$1',[req.user.id]);
      await client.query('DELETE FROM zorvi_password_resets WHERE user_id=$1',[req.user.id]);
      return true;
    });
    if(!changed)return res.status(409).json({error:'Account credentials changed. Sign in again.'});
    res.clearCookie(cookieName,{path:'/',httpOnly:true,secure:production,sameSite:'strict'});
    res.json({success:true});
  }));
  app.post('/api/auth/logout', asyncHandler(async (req, res) => {
    const token = getToken(req);
    if (token) await query('DELETE FROM sessions WHERE token_hash=$1', [digest(token)]);
    res.clearCookie(cookieName, { path: '/', httpOnly: true, secure: production, sameSite: 'strict' });
    res.json({ success: true });
  }));

  require('./zorvi-session-management')({app,query,requireUser,asyncHandler,getToken,digest,limit:limit('revoke-sessions',5,60000)});
  const initPasswordReset = require('./zorvi-password-reset')({
    app, query, transaction, passwordHash, digest, asyncHandler, publicOrigin,
    requestLimit: limit('password-reset-request', 5, 15 * 60000),
    verifyLimit: limit('password-reset-verify', 12, 15 * 60000),
    resetLimit: limit('password-reset-complete', 8, 15 * 60000)
  });

  async function tmdb(endpoint, params = {}) {
    if (!apiKey) throw new Error('TMDB_API_KEY missing');
    const url = new URL(`https://api.themoviedb.org/3${endpoint}`);
    url.searchParams.set('api_key', apiKey);
    url.searchParams.set('language', uiLanguageContext.getStore() || 'en-US');
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
    const load=async()=>{
      const read=async(timeout)=>{
        const response=await fetch(url,{signal:AbortSignal.timeout(timeout)});
        if(!response.ok){const error=new Error('TMDB status '+response.status);error.status=response.status;throw error;}
        return response.json();
      };
      if(!healthPreviewContext.getStore())return read(12000);
      const transient=err=>!err.status||[502,503,504].includes(err.status);
      if(recovery.circuitUntil>Date.now()){const error=new Error('Metadata temporarily unavailable');error.status=503;throw error;}
      let first;
      try{const value=await read(5500);recovery.consecutive=0;return value;}
      catch(err){if(!transient(err)){if(err.status===429)recovery.circuitUntil=Date.now()+15000;throw err;}first=err;}
      if(recovery.circuitUntil>Date.now())throw first;
      recovery.retried++;
      await new Promise(resolve=>setTimeout(resolve,200+Math.floor(Math.random()*300)));
      if(recovery.circuitUntil>Date.now())throw first;
      try{const value=await read(5500);recovery.recovered++;recovery.consecutive=0;return value;}
      catch(err){recovery.failed++;if(transient(err)&&++recovery.consecutive>=4){recovery.circuitUntil=Date.now()+20000;recovery.consecutive=0;}else if(err.status===429)recovery.circuitUntil=Date.now()+15000;throw err;}
    };
    if(!metadataPreviewEnabled())return load();
    return metadataCache.get(metadataKey(endpoint,url.searchParams),load,metadataPolicy(endpoint));
  }
  require('./zorvi-photo-avatars')(app,tmdb,limit);
  require('./zorvi-trending-community')({app,query,tmdb,asyncHandler,locale:()=>uiLanguageContext.getStore()||'en-US'});
  // Dedicated readiness probe: no external media provider calls or member data.
  app.get('/healthz',async(req,res)=>{
    res.set('Cache-Control','no-store');
    try{await pool.query({text:'SELECT 1',query_timeout:2500});res.status(200).json({status:'ready'});}
    catch{res.status(503).json({status:'not_ready'});}
  });
  app.get('/api/health', asyncHandler(async (req, res) => {
    await query('SELECT 1');
    res.json({ status: 'online', application: 'Zorvi', database: 'connected', tmdbConfigured: Boolean(apiKey) });
  }));
  const catalogs = {
    trending: ['/trending/all/week', {}],
    movies: ['/movie/popular', {}],
    series: ['/tv/popular', {}],
    anime: ['/discover/tv', { with_genres: '16', with_original_language: 'ja', sort_by: 'popularity.desc' }]
  };
  for (const [name, [endpoint, params]] of Object.entries(catalogs)) {
    app.get(`/api/${name}`, asyncHandler(async (req, res) => res.json(await tmdb(endpoint, params))));
  }
  // Z28: TV-only regional and language discovery. TMDB is metadata, not a playback feed.
  app.get('/api/tv/catalog', asyncHandler(async (req, res) => {
    const requestedLanguage = String(req.query.language || 'en').toLowerCase();
    const requestedRegion = String(req.query.region || 'GB').toUpperCase();
    const validLanguages = new Set(['en','es','fr','de','it','pt','hi','ja','ko','ar','tr','nl','pl']);
    const validRegions = new Set(['US','GB','ES','FR','DE','IT','BR','IN','JP','KR','SA','TR','NL','PL','CA','AU']);
    const language = validLanguages.has(requestedLanguage) ? requestedLanguage : 'en';
    const region = validRegions.has(requestedRegion) ? requestedRegion : 'GB';
    const metadataLanguage = `${language}-${region}`;
    // Preview-only: give TV users titles originally produced in their chosen
    // spoken language. 'language' alone translates TMDB text; it does NOT filter
    // the film's original spoken language and does not prove a dub is available.
    const domain = String(req.get('host') || '').toLowerCase().split(':')[0];
    const languageSortPreview = req.query.languageSort === '1' &&
      ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(domain);
    const requestedAudio = String(req.query.contentLanguage || language).toLowerCase();
    const contentLanguage = validLanguages.has(requestedAudio) ? requestedAudio : language;
    const originalLanguageFilter = languageSortPreview ? { with_original_language: contentLanguage } : {};
    const calls = {
      trending: tmdb('/trending/all/week', { language: metadataLanguage }),
      movies: tmdb('/discover/movie', { language: metadataLanguage, region,
        ...originalLanguageFilter, include_adult: 'false', sort_by: 'popularity.desc' }),
      series: tmdb('/discover/tv', { language: metadataLanguage,
        ...originalLanguageFilter, include_adult: 'false', sort_by: 'popularity.desc' }),
      regional: tmdb('/discover/movie', { language: metadataLanguage, region,
        ...originalLanguageFilter, include_adult: 'false', sort_by: 'vote_count.desc' }),
      languageTitles: tmdb('/discover/movie', { language: metadataLanguage,
        with_original_language: languageSortPreview ? contentLanguage : language,
        include_adult: 'false', sort_by: 'popularity.desc' })
    };
    if (languageSortPreview) {
      calls.languageSeries = tmdb('/discover/tv', { language: metadataLanguage,
        with_original_language: contentLanguage, include_adult: 'false',
        sort_by: 'vote_count.desc' });
    }
    const entries = await Promise.all(Object.entries(calls).map(async ([name, promise]) => {
      try {
        const payload = await promise;
        return [name, Array.isArray(payload.results) ? payload.results : []];
      } catch (error) {
        console.warn('TV catalog', name, 'failed:', error.message);
        return [name, []];
      }
    }));
    const result = Object.fromEntries(entries);
    if (languageSortPreview) {
      // Never silently backfill a chosen-language shelf with unrelated titles.
      for (const name of ['movies', 'series', 'regional', 'languageTitles', 'languageSeries']) {
        result[name] = (result[name] || []).filter(item => item.original_language === contentLanguage);
      }
      const trending = result.trending.filter(item => item.original_language === contentLanguage);
      const popular = [...result.movies, ...result.series]
        .sort((a, b) => Number(b.popularity || 0) - Number(a.popularity || 0));
      const seen = new Set();
      result.trending = [...trending, ...popular].filter(item => {
        const type = item.media_type || (item.first_air_date ? 'tv' : 'movie');
        const key = type + ':' + item.id;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 20);
      res.json({ language, region, contentLanguage, languageSorted: true, ...result });
      return;
    }
    res.json({ language, region, ...result });
  }));
  app.get('/api/search', asyncHandler(async (req, res) => {
    const search = String(req.query.q || '').normalize('NFC').trim().replace(/\s+/gu,' ');
    if (!search || search.length > 100) return res.status(400).json({ error: 'Enter 1–100 characters' });
    res.json(await tmdb('/search/multi', { query: search, include_adult: 'false' }));
  }));
  // Existing movie/series/episode metadata routes are API-compatible with PostgreSQL mode.
  require('./zorvi-media-routes')(app,tmdb,query,{metadataPreviewEnabled,metadataLocale:()=>uiLanguageContext.getStore()||'en-US'});

  function mediaRecord(type, id, data) {
    const title = data.title || data.name || 'Untitled';
    const genres = Array.isArray(data.genres) ? data.genres : [];
    const date = data.release_date || data.first_air_date || '';
    const anime = type === 'tv' && data.original_language === 'ja' && genres.some(g => g.id === 16);
    return {
      id: `${type}-${id}`, title: String(title).slice(0, 250), type: anime ? 'Anime' : type === 'tv' ? 'Series' : 'Movie',
      genres: genres.map(g => g.name).join(', ').slice(0, 250), year: /^\d{4}/.test(date) ? date.slice(0, 4) : 'TBA',
      duration: type === 'movie' ? 'Movie' : 'TV Series', rating: Number(data.vote_average || 0).toFixed(1) + '/10',
      description: String(data.overview || 'No description').slice(0, 3000), badge: 'MY LIST',
      image: /^\/[\w.-]+$/.test(data.poster_path || '') ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : '',
      backdrop: /^\/[\w.-]+$/.test(data.backdrop_path || '') ? `https://image.tmdb.org/t/p/w1280${data.backdrop_path}` : ''
    };
  }
  app.get('/api/watchlist', requireViewingUser, asyncHandler(async (req, res) => {
    const result = await scopedQuery(req,'SELECT data FROM watchlist WHERE user_id=$1 ORDER BY created_at DESC', [req.user.id]);
    res.json({ results: result.rows.map(row => row.data) });
  }));
  app.post('/api/watchlist', requireViewingUser, asyncHandler(async (req, res) => {
    const id = req.body?.id;
    if (typeof id !== 'string' || !/^(movie|tv)-[1-9]\d{0,9}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid movie or TV ID' });
    }
    const [kind, number] = id.split('-');
    const count = await scopedQuery(req,'SELECT COUNT(*)::int AS total FROM watchlist WHERE user_id=$1', [req.user.id]);
    const exists = await scopedQuery(req,'SELECT 1 FROM watchlist WHERE user_id=$1 AND item_id=$2', [req.user.id, id]);
    if (count.rows[0].total >= 200 && !exists.rowCount) return res.status(400).json({ error: 'Watchlist limit reached' });
    const data = await tmdb(`/${kind}/${number}`);
    const item = mediaRecord(kind, number, data);
    await scopedQuery(req,`INSERT INTO watchlist(user_id,item_id,data,created_at) VALUES($1,$2,$3,$4)
      ON CONFLICT(user_id,item_id) DO UPDATE SET data=EXCLUDED.data`, [req.user.id, id, JSON.stringify(item), Date.now()]);
    res.json({ success: true, item });
  }));
  app.delete('/api/watchlist/:id', requireViewingUser, asyncHandler(async (req, res) => {
    if (!/^(movie|tv)-[1-9]\d{0,9}$/.test(req.params.id)) return res.status(400).json({ error: 'Invalid ID' });
    await scopedQuery(req,'DELETE FROM watchlist WHERE user_id=$1 AND item_id=$2', [req.user.id, req.params.id]);
    res.json({ success: true });
  }));

  app.get('/api/profile', requireUser, asyncHandler(async (req, res) => {
    const result = await query(`SELECT u.id,u.email,u.created_at,p.display_name
      FROM users u LEFT JOIN zorvi_profile_settings p ON p.user_id=u.id WHERE u.id=$1`, [req.user.id]);
    const row = result.rows[0];
    res.json({ profile: row ? { ...row, id: Number(row.id), created_at: Number(row.created_at) } : null });
  }));
  app.get('/api/profile/settings', requireViewingUser, asyncHandler(async (req, res) => {
    if(req.viewingProfileId){
      const p=await query('SELECT name AS display_name,autoplay_next,reduced_motion FROM zorvi_viewing_profiles WHERE id=$1 AND owner_id=$2',[req.viewingProfileId,req.user.id]);
      if(!p.rowCount)return res.status(403).json({error:'Viewing profile unavailable'});
      return res.json({settings:p.rows[0]});
    }
    const result = await query(`SELECT display_name,autoplay_next,reduced_motion
      FROM zorvi_profile_settings WHERE user_id=$1`, [req.user.id]);
    res.json({ settings: result.rows[0] || { display_name: '', autoplay_next: 0, reduced_motion: 0 } });
  }));
  app.put('/api/profile/settings', requireViewingUser, asyncHandler(async (req, res) => {
    const body = req.body || {};
    if (typeof body.display_name !== 'string' || body.display_name.trim().length > 40 ||
        ![0, 1, false, true].includes(body.autoplay_next) || ![0, 1, false, true].includes(body.reduced_motion)) {
      return res.status(400).json({ error: 'Invalid profile settings' });
    }
    const record = [req.user.id, body.display_name.trim(), Number(body.autoplay_next), Number(body.reduced_motion)];
    if(req.viewingProfileId){
      if(!record[1]||record[1].length>24)return res.status(400).json({error:'Viewing profile names must be 1–24 characters'});
      const p=await query('UPDATE zorvi_viewing_profiles SET name=$1,autoplay_next=$2,reduced_motion=$3 WHERE id=$4 AND owner_id=$5 RETURNING name AS display_name,autoplay_next,reduced_motion',[record[1],record[2],record[3],req.viewingProfileId,req.user.id]);
      if(!p.rowCount)return res.status(403).json({error:'Viewing profile unavailable'});
      return res.json({success:true,settings:p.rows[0]});
    }
    await query(`INSERT INTO zorvi_profile_settings(user_id,display_name,autoplay_next,reduced_motion)
      VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET display_name=EXCLUDED.display_name,
      autoplay_next=EXCLUDED.autoplay_next,reduced_motion=EXCLUDED.reduced_motion`, record);
    res.json({ success: true, settings: { display_name: record[1], autoplay_next: record[2], reduced_motion: record[3] } });
  }));
  // Shared website, mobile and TV language preference. This is separate from
  // the original audio language and does not change media playback settings.
  app.get('/api/profile/language', requireUser, asyncHandler(async (req, res) => {
    const result = await query('SELECT ui_language,ui_language_onboarding FROM zorvi_profile_settings WHERE user_id=$1', [req.user.id]);
    const value = result.rows[0]?.ui_language;
    const language = Object.hasOwn(uiLanguages, value) ? value : null;
    res.set('Cache-Control', 'private, no-store').json({
      language,
      shouldPrompt: Boolean(result.rows[0]?.ui_language_onboarding) && !language
    });
  }));
  app.put('/api/profile/language', requireUser, limit('site-language-write', 25, 60000), asyncHandler(async (req, res) => {
    const domain = String(req.get('host') || '').toLowerCase().split(':')[0];
    if (!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(domain)) {
      return res.status(404).json({ error: 'Not found' });
    }
    const body = req.body;
    if (!body || Object.keys(body).length !== 1 ||
        typeof body.language !== 'string' || !Object.hasOwn(uiLanguages, body.language)) {
      return res.status(400).json({ error: 'Unsupported site language' });
    }
    await query(`INSERT INTO zorvi_profile_settings(user_id,ui_language,ui_language_onboarding)
      VALUES($1,$2,FALSE) ON CONFLICT(user_id) DO UPDATE
      SET ui_language=EXCLUDED.ui_language,ui_language_onboarding=FALSE`, [req.user.id, body.language]);
    res.set('Cache-Control', 'private, no-store').json({ language: body.language });
  }));
  // Read/write a bounded, signed-in appearance preset. The browser never stores an API key.
  const appearanceDefault = Object.freeze({ layout:'cinematic', color:'#B18AFF', density:'balanced', surface:'nebula' });
  const appearanceLayouts = new Set(['cinematic','showcase','gallery']);
  function appearanceValue(raw) {
    const v = raw && typeof raw==='object' && !Array.isArray(raw) ? raw : {};
    return {
      layout: appearanceLayouts.has(v.layout) ? v.layout : appearanceDefault.layout,
      color: typeof v.color==='string' && /^#[0-9a-fA-F]{6}$/.test(v.color) ? v.color.toUpperCase() : appearanceDefault.color,
      density: v.density==='compact' ? 'compact' : 'balanced',
      surface: v.surface==='midnight' ? 'midnight' : 'nebula'
    };
  }
  app.get('/api/profile/appearance', requireUser, asyncHandler(async (req,res) => {
    const result=await query('SELECT appearance FROM zorvi_profile_settings WHERE user_id=$1',[req.user.id]);
    const value=result.rows[0]?.appearance || {};
    res.set('Cache-Control','private, no-store').json({appearance:appearanceValue(value),user_id:Number(req.user.id),saved:Boolean(value && Object.keys(value).length)});
  }));
  app.put('/api/profile/appearance',requireUser,limit('appearance-write',20,60000),asyncHandler(async (req,res) => {
    const v=req.body;
    if(!v || typeof v!=='object' || Array.isArray(v) ||
       Object.keys(v).length!==4 || !['layout','color','density','surface'].every(k=>Object.prototype.hasOwnProperty.call(v,k)) ||
       !appearanceLayouts.has(v.layout) || typeof v.color!=='string' || !/^#[0-9a-fA-F]{6}$/.test(v.color) ||
       !['balanced','compact'].includes(v.density) || !['nebula','midnight'].includes(v.surface)) {
      return res.status(400).json({error:'Choose a supported layout, color, spacing, and surface style.'});
    }
    const appearance=appearanceValue(v);
    await query(`INSERT INTO zorvi_profile_settings(user_id,appearance) VALUES($1,$2::jsonb)
      ON CONFLICT(user_id) DO UPDATE SET appearance=EXCLUDED.appearance`,[req.user.id,JSON.stringify(appearance)]);
    res.set('Cache-Control','private, no-store').json({appearance,user_id:Number(req.user.id),saved:true});
  }));
  app.delete('/api/profile/appearance',requireUser,limit('appearance-reset',20,60000),asyncHandler(async (req,res) => {
    await query(`UPDATE zorvi_profile_settings SET appearance='{}'::jsonb WHERE user_id=$1`,[req.user.id]);
    res.set('Cache-Control','private, no-store').json({appearance:appearanceValue({}),user_id:Number(req.user.id),saved:false});
  }));

  // Founder status includes everyone registered before the November 22, 2026
  // Pacific promotion ended: earlier members are grandfathered in permanently.
  // Later members can still choose the animated theme, but do not earn OG status.
  // Eligibility comes from server-side immutable registration timestamps.
  const founderStartsAt = Date.parse('2026-11-22T08:00:00.000Z');
  const founderEndsAt = Date.parse('2026-11-23T08:00:00.000Z');
  const founderHostAllowed = req => {
    const hostName = String(req.get('host') || '').split(':')[0].toLowerCase();
    return hostName === 'zorvi.onrender.com' || hostName === 'zorvi.live' || hostName === 'www.zorvi.live';
  };
  app.get('/api/founder/status', asyncHandler(async (req, res) => {
    if (!founderHostAllowed(req)) return res.status(404).json({ error: 'Not found' });
    const active = Date.now() >= founderStartsAt && Date.now() < founderEndsAt;
    const user = await userFromRequest(req);
    if (!user) return res.json({
      active, eligible: false, theme_available: false, enabled: false, ends_at: founderEndsAt
    });
    const result = await query(
      'SELECT u.created_at, COALESCE(s.founder_theme_enabled,false) AS enabled, ' +
      'COALESCE(s.founder_theme_customized,false) AS customized FROM users u ' +
      'LEFT JOIN zorvi_profile_settings s ON s.user_id=u.id WHERE u.id=$1',
      [user.id]
    );
    const row = result.rows[0];
    const registered = Number(row?.created_at);
    const eligible = Number.isFinite(registered) && registered > 0 && registered < founderEndsAt;
    // Existing members and signups before the Founder deadline get their
    // Founder UI automatically on both approved Zorvi website domains.
    // An explicit appearance choice still takes precedence.
    const autoEnabled = eligible && row?.customized !== true;
    res.json({
      active, eligible, theme_available: true,
      enabled: autoEnabled || row?.enabled === true, ends_at: founderEndsAt
    });
  }));
  app.put('/api/founder/theme', requireUser, limit('founder-theme-write', 12, 60000), asyncHandler(async (req, res) => {
    if (!founderHostAllowed(req)) return res.status(404).json({ error: 'Not found' });
    if (typeof req.body?.enabled !== 'boolean' || Object.keys(req.body).length !== 1) {
      return res.status(400).json({ error: 'Choose whether to enable the Founder theme.' });
    }
    // Any authenticated Zorvi member may choose the animated Founder theme.
    // This updates only the cosmetic preference, not commemorative badge eligibility.
    await query(
      'INSERT INTO zorvi_profile_settings(user_id,founder_theme_enabled,founder_theme_customized) VALUES($1,$2,TRUE) ' +
      'ON CONFLICT(user_id) DO UPDATE SET founder_theme_enabled=EXCLUDED.founder_theme_enabled, founder_theme_customized=TRUE',
      [req.user.id, req.body.enabled]
    );
    res.json({ theme_available: true, enabled: req.body.enabled });
  }));

  function readProgress(row) {
    return {
      ...row, user_id: undefined, media_id: Number(row.media_id),
      created_at: Number(row.created_at), last_watched_at: Number(row.last_watched_at),
      position_seconds: Number(row.position_seconds), duration_seconds: Number(row.duration_seconds)
    };
  }
  app.get('/api/progress', requireViewingUser, asyncHandler(async (req, res) => {
    const result = await scopedQuery(req,`SELECT media_type,media_id,season_number,episode_number,title,episode_title,poster_path,
      position_seconds,duration_seconds,completed,source_id,created_at,last_watched_at
      , continue_hidden
      FROM zorvi_watch_progress WHERE user_id=$1 ORDER BY last_watched_at DESC LIMIT 500`, [req.user.id]);
    res.json({ results: result.rows.map(readProgress) });
  }));
  // Resume cards contain only verified playback positions; visiting an embed is not playback.
  // Rank episodes by most recent actual watch, then group each series to its latest unfinished episode.
  app.get('/api/progress/native-resume', requireViewingUser, asyncHandler(async (req,res)=>{
    if(String(req.get('host')||'').split(':')[0].toLowerCase()!=='zorvi.onrender.com')return res.status(404).end();
    res.set('Cache-Control','private, no-store');
    const type=String(req.query.type||''),id=Number(req.query.id),season=type==='movie'?0:Number(req.query.season),episode=type==='movie'?0:Number(req.query.episode);
    if(!['movie','tv'].includes(type)||!Number.isSafeInteger(id)||id<1||id>2147483647||![season,episode].every(v=>Number.isInteger(v)&&v>=(type==='tv'?1:0)&&v<=999))return res.status(400).json({error:'Invalid title'});
    const {rows}=await scopedQuery(req,'SELECT position_seconds,duration_seconds,completed,last_watched_at FROM zorvi_watch_progress WHERE user_id=$1 AND media_type=$2 AND media_id=$3 AND season_number=$4 AND episode_number=$5',[req.user.id,type,id,season,episode]);
    return res.json({record:rows[0]||null});
  }));
  app.get('/api/progress/continue', requireViewingUser, asyncHandler(async (req, res) => {
    const { rows } = await scopedQuery(req,`SELECT * FROM (
        SELECT DISTINCT ON (media_type,media_id)
          media_type,media_id,season_number,episode_number,title,episode_title,poster_path,
          position_seconds,duration_seconds,completed,source_id,created_at,last_watched_at,continue_hidden
        FROM zorvi_watch_progress
        WHERE user_id=$1 AND completed=0 AND continue_hidden=FALSE
          AND position_seconds>=5 AND duration_seconds>0 AND position_seconds/duration_seconds<0.93
        ORDER BY media_type,media_id,last_watched_at DESC,season_number DESC,episode_number DESC
      ) latest ORDER BY last_watched_at DESC LIMIT 60`, [req.user.id]);
    res.json({ results: rows.map(readProgress) });
  }));
  const validNumber = (n, min, max) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
  const safeText = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
  app.delete('/api/progress/continue/:type/:id', requireViewingUser, asyncHandler(async (req, res) => {
    const { type, id } = req.params;
    if (!['movie', 'tv'].includes(type) || !/^[1-9]\d{0,9}$/.test(id)) {
      return res.status(400).json({ error: 'Invalid title' });
    }
    await scopedQuery(req,
      'UPDATE zorvi_watch_progress SET continue_hidden=TRUE WHERE user_id=$1 AND media_type=$2 AND media_id=$3',
      [req.user.id, type, Number(id)]
    );
    res.status(204).end();
  }));

  app.post('/api/progress/open', requireViewingUser, asyncHandler(async (req, res) => {
    const body = req.body || {};
    const { media_type: type, media_id: id } = body;
    if (!['movie', 'tv'].includes(type) || !Number.isSafeInteger(id) || id < 1 || id > 9999999999) {
      return res.status(400).json({ error: 'Invalid media type or ID' });
    }
    const season = type === 'tv' ? body.season_number : 0;
    const episode = type === 'tv' ? body.episode_number : 0;
    if (!Number.isInteger(season) || season < 0 || season > 999 ||
        !Number.isInteger(episode) || episode < 0 || episode > 9999 ||
        (type === 'tv' && (season < 1 || episode < 1))) {
      return res.status(400).json({ error: 'Invalid episode' });
    }
    const title = safeText(body.title, 250).replaceAll('\u0000', '') || 'Untitled';
    const episodeTitle = safeText(body.episode_title, 250).replaceAll('\u0000', '');
    const poster = typeof body.poster_path === 'string' && /^\/[a-zA-Z0-9_.-]{1,199}$/.test(body.poster_path)
      ? body.poster_path : '';
    const now = Date.now();
    await scopedQuery(req,`INSERT INTO zorvi_watch_progress
      (user_id,media_type,media_id,season_number,episode_number,title,episode_title,poster_path,created_at,last_watched_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9)
      ON CONFLICT(user_id,media_type,media_id,season_number,episode_number)
      DO NOTHING`,
      [req.user.id, type, id, season, episode, title, episodeTitle, poster, now]);
    res.status(204).end();
  }));

  app.put('/api/progress', requireViewingUser, asyncHandler(async (req, res) => {
    const body = req.body || {};
    if (!['movie', 'tv'].includes(body.media_type) || !Number.isSafeInteger(body.media_id) ||
        body.media_id < 1 || body.media_id > 9999999999) {
      return res.status(400).json({ error: 'Invalid media type or ID' });
    }
    const season = body.media_type === 'movie' ? 0 : body.season_number;
    const episode = body.media_type === 'movie' ? 0 : body.episode_number;
    if (!Number.isInteger(season) || season < 0 || season > 999 || !Number.isInteger(episode) ||
        episode < 0 || episode > 9999 || (body.media_type === 'tv' && (season < 1 || episode < 1)) ||
        !validNumber(body.position_seconds, 0, 86400) || !validNumber(body.duration_seconds, 1, 86400) ||
        body.position_seconds > body.duration_seconds + 2 ||
        (body.title !== undefined && typeof body.title !== 'string') ||
        (body.episode_title !== undefined && typeof body.episode_title !== 'string') ||
        (body.poster_path !== undefined && (typeof body.poster_path !== 'string' ||
           (body.poster_path !== '' && !/^\/[a-zA-Z0-9_.-]{1,200}$/.test(body.poster_path))))) {
      return res.status(400).json({ error: 'Invalid progress data' });
    }
    const now = Date.now();
    const completed = body.completed === true || body.position_seconds / body.duration_seconds >= 0.93 ? 1 : 0;
    const record = [req.user.id, body.media_type, body.media_id, season, episode,
      safeText(body.title, 250) || 'Untitled', safeText(body.episode_title, 250), safeText(body.poster_path, 200),
      Math.round(body.position_seconds * 10) / 10, Math.round(body.duration_seconds * 10) / 10, completed,
      safeText(body.source_id, 64).replace(/[^a-zA-Z0-9._-]/g, ''), now, now];
    const nativeRevision=body.native_revision;
    const nativeSave=nativeRevision!==undefined&&String(req.get('host')||'').split(':')[0].toLowerCase()==='zorvi.onrender.com';
    if(nativeSave&&(!Number.isSafeInteger(nativeRevision)||nativeRevision<0||!require('./zorvi-native-player-preview-routes').hasAuthorizedSource(body.media_type,body.media_id,season,episode,body.native_source)))return res.status(400).json({error:'Invalid native resume update'});
    if(nativeSave)record.push(nativeRevision);
    const savedProgress=await scopedQuery(req,`INSERT INTO zorvi_watch_progress
      (user_id,media_type,media_id,season_number,episode_number,title,episode_title,poster_path,
       position_seconds,duration_seconds,completed,source_id,created_at,last_watched_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      ON CONFLICT(user_id,media_type,media_id,season_number,episode_number)
      DO UPDATE SET title=EXCLUDED.title,episode_title=EXCLUDED.episode_title,poster_path=EXCLUDED.poster_path,
        position_seconds=EXCLUDED.position_seconds,duration_seconds=EXCLUDED.duration_seconds,
        completed=EXCLUDED.completed,source_id=EXCLUDED.source_id,last_watched_at=EXCLUDED.last_watched_at,
        continue_hidden=FALSE,
        tracked_seconds=zorvi_watch_progress.tracked_seconds+
          CASE WHEN
            EXCLUDED.last_watched_at-zorvi_watch_progress.last_watched_at BETWEEN 3000 AND 90000
            AND EXCLUDED.position_seconds > zorvi_watch_progress.position_seconds
            AND EXCLUDED.position_seconds-zorvi_watch_progress.position_seconds <=
              (EXCLUDED.last_watched_at-zorvi_watch_progress.last_watched_at)/1000.0+5
          THEN LEAST(
            EXCLUDED.position_seconds-zorvi_watch_progress.position_seconds,
            (EXCLUDED.last_watched_at-zorvi_watch_progress.last_watched_at)/1000.0,
            60.0
          ) ELSE 0 END
        ${nativeSave?'WHERE zorvi_watch_progress.last_watched_at=$15 RETURNING last_watched_at':''}`, record);
    if(nativeSave&&!savedProgress.rowCount)return res.status(409).json({error:'Progress changed on another device. Reopen the player to resume there.'});
    res.json({ success: true, completed: Boolean(completed), ...(nativeSave?{revision:Number(savedProgress.rows[0].last_watched_at)}:{}) });
  }));

  // Music and Live Sports & PPV (web site). These modules and pages ship with the site but were
  // no longer mounted, so /music, /sports and their APIs returned 404. Not used by /tv.
  // Restore the web/mobile Live TV route registration after the Appearance Studio update.
  // This module owns /livetv, /livetv/replays and /api/web-live; native /tv stays separate.
  // Mount it before legacy /sports handlers and before the final 404 handler.
  let sportsSchedule;
  require('./zorvi-web-live-routes')(app, { userFromRequest,readSportsSchedule:()=>sportsSchedule.readSchedule() });
  require('./zorvi-music-routes')(app);
  require('./zorvi-raptor-routes')(app);
  app.get([
    '/api/sports/stream/:eventId',
    '/api/sports/channels/:channelId/stream',
    '/api/sports/channels/:channelId/alternatives',
    '/api/sports/cinevid/events/:id'
  ], (req, res) => {
    res.set('Cache-Control', 'no-store').status(410).json({ error: 'Live playback is unavailable on Zorvi.' });
  });
  sportsSchedule=require('./zorvi-sports-routes')(app);
  const sportsMetadata=sportsSchedule;

  const adminMfa=require('./zorvi-admin-mfa').createAdminMfa({query,transaction,getToken,digest,requestContext});
  const admin = require('./zorvi-admin-routes')({
    app, query, requireUser, userFromRequest, asyncHandler, clientHealthLimiter:limit('client-health',30,60000),adminStepUp:adminMfa.allowed
  });
  // Restore the curated, rights-cleared Live TV catalog API used by /livetv.
  // Public reads expose metadata only; mutations retain the existing admin gate.
  const liveHub = require('./zorvi-live-routes')({
    app, query, requireUser, asyncHandler, isAdmin:admin.isAdmin
  });
  // Staff Center is isolated to zorvi.onrender.com until separately approved for .live.
  // Uses the existing owner allowlist/admin grants; no new login or prod publishing.
  adminMfa.install({app,requireUser,asyncHandler,isRoleAdmin:admin.isRoleAdmin,limit:limit('admin-mfa',8,60000),verifyPassword:async(id,password)=>{
    if(typeof password!=='string'||!password.length||password.length>128)return false;
    const row=(await query('SELECT password_hash,salt FROM users WHERE id=$1',[id])).rows[0];if(!row)return false;
    const actual=Buffer.from(await passwordHash(password,row.salt),'hex'),expected=Buffer.from(row.password_hash,'hex');
    return actual.length===expected.length&&crypto.timingSafeEqual(actual,expected);
  }});
  const maintenanceState={last_run:null,indexes_ready:false,last_error:false};
  // Read-only TV pairing diagnostics for an authenticated administrator.
  // EXPLAIN is deliberately run without ANALYZE: no writes or table scans are triggered.
  app.get('/api/admin/tv-pairing-diagnostics',requireUser,asyncHandler(async(req,res)=>{
    if(!await admin.isAdmin(req.user))return res.status(403).json({error:'Access denied'});
    const table=await query(`SELECT n_live_tup,n_dead_tup,last_autovacuum,last_autoanalyze
      FROM pg_stat_user_tables WHERE relid=to_regclass('public.zorvi_tv_pairing')`);
    if(!table.rowCount)return res.status(404).json({error:'TV pairing table is not initialized'});
    const indexes=await query(`SELECT indexname,indexdef FROM pg_indexes
      WHERE schemaname='public' AND tablename='zorvi_tv_pairing' ORDER BY indexname`);
    const [cleanupPlan,secretPlan,codePlan]=await Promise.all([
      query('EXPLAIN (FORMAT JSON) SELECT code FROM zorvi_tv_pairing WHERE expires_at < $1 OR consumed_at IS NOT NULL',[Date.now()]),
      query('EXPLAIN (FORMAT JSON) SELECT code FROM zorvi_tv_pairing WHERE secret_hash=$1',['0'.repeat(64)]),
      query('EXPLAIN (FORMAT JSON) SELECT code FROM zorvi_tv_pairing WHERE code=$1 AND expires_at>$2 AND user_id IS NULL AND consumed_at IS NULL',['0000',Date.now()])
    ]);
    res.set('Cache-Control','private, no-store');
    res.json({as_of:Date.now(),table:table.rows[0],indexes:indexes.rows,
      plans:{cleanup:cleanupPlan.rows[0]['QUERY PLAN'],secret_lookup:secretPlan.rows[0]['QUERY PLAN'],code_lookup:codePlan.rows[0]['QUERY PLAN']}});
  }));
  app.get('/api/admin/backend-health',requireUser,asyncHandler(async(req,res)=>{
    if(!await admin.isAdmin(req.user))return res.status(403).json({error:'Access denied'});
    res.json({as_of:Date.now(),uptime_seconds:Math.floor((Date.now()-ops.started)/1000),
      requests:ops.requests,errors:ops.errors,aborted_requests:ops.aborted,slow_requests:ops.slow,rate_limited:ops.limited,
      overload_rejections:ops.overload,active_requests:ops.active,peak_requests:ops.peak,
      route_groups:ops.groups,metadata_cache:metadataCache.snapshot(),
      database_pool:{total:pool.totalCount,idle:pool.idleCount,waiting:pool.waitingCount},
      operation_timings:operationMetrics.snapshot(),
      memory_mb:Math.round(process.memoryUsage().rss/1048576),maintenance:maintenanceState,
      ...(healthPreviewHost(req)?{recent:recentHealthSummary(),recovery:{retried:recovery.retried,recovered:recovery.recovered,failed:recovery.failed,paused:recovery.circuitUntil>Date.now()},
        live_tv:require('./zorvi-web-live-routes').healthSnapshot(),sports_schedule:sportsMetadata.healthSnapshot(),backup:{verified:false,message:'Managed backups must be confirmed in the Render database dashboard.'}}:{})});
  }));
  const staffCenter = require('./zorvi-staff-routes')({
    app, query, transaction, requireUser, userFromRequest,
    ensureGuest:guestPresence.ensureGuest, guestReportLimiter:limit('staff-reports',12,3600000),
    asyncHandler, admin, tmdb
  });
  const discovery = require('./zorvi-discovery-routes')({
    app, query, requireUser, asyncHandler, isAdmin: admin.isAdmin, requireViewingUser, scopedQuery
  });
  const playbackDiagnostics = require('./zorvi-playback-routes')({
    app, query, requireUser, userFromRequest,
    ensureGuest:guestPresence.ensureGuest, guestEventLimiter:limit('playback-events',140,60000),
    asyncHandler, isAdmin: admin.isAdmin
  });

  const initializeRetention = require('./zorvi-retention-routes')({ app, query, requireUser, asyncHandler, tmdb, publicOrigin, metadataLocale:()=>uiLanguageContext.getStore()||'en-US' });

  // Restore persistent Friends, username requests, and private watch-party invitations.
  const social = require('./zorvi-social-routes')({ app, query, transaction, requireUser, userFromRequest, asyncHandler, tmdb });

  const page = name => path.join(__dirname, name);
  app.get('/zorvi-sw.js', (req, res) => {
    res.set('Cache-Control', 'no-cache').sendFile(page('zorvi-sw.js'));
  });
  // The approved Recent Updates and unified Get App pages are available
  // on both Zorvi website domains. Native /tv and Fire TV APK are untouched.
  const enhancedWebsite = req =>
    ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(
      String(req.get('host') || '').split(':')[0].toLowerCase()
    ) || isolatedStagingHost(req);
  app.get('/updates', (req, res) => {
    if (!enhancedWebsite(req)) return res.status(404).end();
    return res.redirect(302, '/?updates=1');
  });
  // Roku design reference uses the actual Fire TV frontend, not a separate mockup.
  app.get(['/roku-preview','/roku-preview/'], asyncHandler(async(req,res)=>{
    if(String(req.get('host')||'').split(':')[0].toLowerCase()!=='zorvi.onrender.com')return res.status(404).end();
    const user=await userFromRequest(req);
    if(!user)return res.redirect(302,'/login?return=%2Froku-preview');
    if(!await admin.isAdmin(user))return res.status(403).json({error:'Access denied'});
    res.set('Cache-Control','private, no-store').set('X-Robots-Tag','noindex, nofollow');
    return res.redirect(302,'/tv?app=firetv&rokuDesignReference=1');
  }));
  // Public opt-in developer test downloads: exact allowlist on approved website hostnames.
  app.get('/tv-preview/download/:filename', (req, res) => {
    if (!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.hostname || '').toLowerCase())) return res.status(404).end();
    const name = req.params.filename;
    if (!['Zorvi-Samsung-DEVELOPER-UNSIGNED.wgt','Zorvi-LG-DEVELOPER.ipk'].includes(name)) return res.status(404).end();
    const packages = require('./tv-preview-packages.json');
    if (typeof packages[name] !== 'string' || !packages[name]) return res.status(404).end();
    const bytes = Buffer.from(packages[name], 'base64');
    res.set('Cache-Control','no-store').attachment(name).type('application/octet-stream').send(bytes);
  });
  // Dedicated VIDAA hosted application runtime for approved developer testing.
  // Serve only the actual app files; do not expose the source tree or redirect to /tv.
  app.get(['/tv-apps/vidaa/','/tv-apps/vidaa/:file'], (req,res)=>{
    if(String(req.hostname || '').toLowerCase()!=='zorvi.onrender.com')return res.status(404).end();
    const file=req.params.file||'index.html';
    if(!['index.html','tv-native.css','tv-native.js','tv-account.js'].includes(file))return res.status(404).end();
    res.set('Cache-Control','no-store').set('X-Robots-Tag','noindex, nofollow');
    return res.sendFile(page('sources/vidaa-hosted/'+file));
  });
  app.get('/get-app', (req, res) => {
    if (!enhancedWebsite(req)) return res.status(404).end();
    res.set('Cache-Control', 'no-store').sendFile(page('zorvi-preview-get-app.html'));
  });
  // Legacy download-guide links redirect to the approved unified installer.
  // The native TV interface, APK links and /tv route remain independent.
  app.get('/assets/tv.html', (req, res, next) => {
    if (!enhancedWebsite(req)) return next();
    return res.redirect(302, '/get-app');
  });
  // Staging-only first-party playback demo and licensed-stream lookup; live routes are unchanged.
  require('./zorvi-native-player-preview-routes')(app);
  app.get('/viewing-profiles',(req,res)=>{
    if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').split(':')[0].toLowerCase()))return res.status(404).end();
    res.set('Cache-Control','private, no-store').sendFile(page('zorvi-viewing-profiles.html'));
  });
  app.get('/', (req, res) => res.sendFile(page('index.html')));
  app.get(['/lists', '/lists/:id'], (req, res) => res.sendFile(page('zorvi-lists.html')));
  app.get('/help', (req, res) => res.sendFile(page('zorvi-help.html')));
  app.get(['/music', '/music/'], (req, res) => res.sendFile(page('zorvi-music.html')));
  app.get(['/friends', '/friends/'], asyncHandler(async (req, res) => {
    if (!await userFromRequest(req)) return res.redirect(302, '/login?return=%2Ffriends');
    res.set('Cache-Control', 'private, no-store');
    res.sendFile(page('zorvi-friends.html'));
  }));
  app.get('/party/:id', asyncHandler(async (req, res) => {
    if (!/^[a-f0-9]{32}$/.test(req.params.id)) return res.status(404).end();
    // The page is safe to load anonymously. All room content and playback URLs
    // remain behind authenticated member or room-scoped guest API access.
    res.set('Cache-Control', 'private, no-store');
    res.sendFile(page('zorvi-party.html'));
  }));
  // /sports is handled by the Live TV redirect registered above.
  // Browsers commonly request /favicon.ico even when a page declares an inline SVG icon.
  // Reuse the existing Zorvi mark instead of returning a misleading 404.
  app.get(['/apple-touch-icon.png','/apple-touch-icon-precomposed.png'],(req,res)=>res.sendFile(page('assets/zorvi-icon-192.png'),{maxAge:'1d'}));
  app.get('/robots.txt',(req,res)=>res.type('text/plain').set('Cache-Control','public, max-age=3600').send('User-agent: *\nDisallow: /api/\n'));
  app.get('/favicon.ico', (req, res) => res.sendFile(page('zorvi-tab-icon.svg')));
  app.get('/zorvi-tab-icon.svg', (req, res) => res.sendFile(page('zorvi-tab-icon.svg')));
  app.get(['/support', '/donate'], (req, res) => res.sendFile(page('zorvi-support.html')));
  app.get('/index.html', (req, res) => res.sendFile(page('index.html')));
  // Fire TV startup routes: serve the dedicated remote-friendly interface.
  app.get('/assets/zorvi-tv.html',(req,res)=>{
    const suffix=String(req.originalUrl||'').split('?').slice(1).join('?');
    res.set('Cache-Control','private, no-store, max-age=0');
    return res.redirect(302,'/tv'+(suffix?'?'+suffix:''));
  });
  const firePage=require('./zorvi-fire-webview')(app);
  app.get(['/tv', '/tv/', '/firetv', '/firetv/', '/zorvi-tv.html', '/cinema', '/cinema/'], (req, res) => {
    // The official Fire TV app must always use the production origin. Older
    // installs can still launch the former onrender.com URL; redirect those
    // app launches before serving HTML so QR activation, pairing APIs and
    // account cookies all stay on zorvi.live.
    const requestHost=String(req.get('host')||'').split(':')[0].toLowerCase();
    const userAgent=String(req.get('user-agent')||'');
    const uaLower=userAgent.toLowerCase();
    const fireTvLaunch=req.query.tv==='fire'||req.query.app==='firetv'||req.query.tvremote==='1'||uaLower.includes('zorvitv/')||uaLower.includes('fire tv')||userAgent.toUpperCase().includes('AFT');
    if(requestHost==='zorvi.onrender.com'&&fireTvLaunch&&!isolatedStagingHost(req)){
      return res.redirect(302,'https://zorvi.live'+String(req.originalUrl||'/tv'));
    }
    res.set('Cache-Control','private, no-store, max-age=0');
    if(fireTvLaunch)return res.type('html').send(firePage);
    return res.sendFile(page('zorvi-tv.html'),{cacheControl:false,lastModified:false});
  });
  app.get('/styles.css', (req, res) => res.sendFile(page('styles.css')));
  app.get('/app.js', (req, res) => res.sendFile(page('app.js')));
  app.use('/assets', express.static(page('assets'), { dotfiles: 'deny', index: false, setHeaders(res,file){
    if(/\.(png|jpg|jpeg|webp|avif|woff2)$/i.test(file))res.setHeader('Cache-Control','public, max-age=86400');
  } }));
  app.get(['/login', '/register'], (req, res) => res.sendFile(page('zorvi-auth.html')));
  app.get(['/forgot-password', '/reset-password'], (req, res) => {
    res.set('Cache-Control', 'no-store').set('Referrer-Policy', 'same-origin');
    res.sendFile(page('zorvi-auth.html'));
  });
  app.get('/profile/security',asyncHandler(async(req,res)=>{
    if(!maintenancePreview(req))return res.status(404).end();
    if(!await userFromRequest(req))return res.redirect(302,'/login?return=%2Fprofile%2Fsecurity');
    res.set('Cache-Control','private, no-store').set('Referrer-Policy','same-origin');
    return res.sendFile(page('zorvi-security.html'));
  }));
  app.get(['/profile','/profile/continue','/profile/history','/profile/movies',
    '/profile/series','/profile/settings'], (req, res) => res.sendFile(page('zorvi-profile.html')));
  app.get(['/movies','/series','/anime','/discover','/my-list','/trending','/coming-soon',
    '/movie/:id','/series/:id','/watch/:kind/:id'], (req, res) => res.sendFile(page('index.html')));
  app.use((req, res) => res.status(404).json({ error: 'Not found' }));
  app.use((err, req, res, next) => {
    if(res.headersSent)return next(err);
    if(err.type==='entity.too.large')return res.status(413).json({error:'Request body too large'});
    if(err.type==='entity.parse.failed'||err.type==='request.size.invalid'||err instanceof URIError)return res.status(400).json({error:'Invalid request'});
    if(err.type==='encoding.unsupported'||err.type==='charset.unsupported')return res.status(415).json({error:'Unsupported request format'});
    const code=typeof err.code==='string'&&/^[A-Z0-9_]{1,32}$/.test(err.code)?err.code:'UNEXPECTED';
    if(transientDatabaseCodes.has(code)){
      console.warn(JSON.stringify({level:'warn',event:'database_temporarily_unavailable',code}));
      return res.set('Retry-After','2').status(503).json({error:'Database is reconnecting. Please retry shortly.'});
    }
    console.error(JSON.stringify({level:'error',event:'request_exception',code}));
    res.status(500).json({ error: 'Request could not be completed' });
  });

  async function backendMaintenance(){
    if(maintenanceState.running)return;
    maintenanceState.running=true;
    try{
      if(!maintenanceState.indexes_ready){
        for(const sql of [
          'CREATE INDEX CONCURRENTLY IF NOT EXISTS zorvi_progress_resume_lookup ON zorvi_watch_progress(user_id,media_type,media_id,last_watched_at DESC) WHERE completed=0 AND continue_hidden=FALSE',
          'CREATE INDEX CONCURRENTLY IF NOT EXISTS zorvi_viewing_progress_resume_lookup ON zorvi_viewing_progress(user_id,media_type,media_id,last_watched_at DESC) WHERE completed=0 AND continue_hidden=FALSE',
          'CREATE INDEX CONCURRENTLY IF NOT EXISTS zorvi_playback_member_attempt_lookup ON zorvi_playback_events(user_id,attempt_id,event)',
          'CREATE INDEX CONCURRENTLY IF NOT EXISTS zorvi_playback_guest_attempt_lookup ON zorvi_playback_events(guest_id,attempt_id,event)'
        ])await query(sql);
        maintenanceState.indexes_ready=true;
      }
      await query('DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions WHERE expires_at<=$1 LIMIT 500)',[Date.now()]);
      await query('DELETE FROM zorvi_playback_events WHERE id IN (SELECT id FROM zorvi_playback_events WHERE at_ms<$1 LIMIT 1000)',[Date.now()-30*86400000]);
      await query("DELETE FROM zorvi_member_ui_daily WHERE day < (now() AT TIME ZONE 'America/Los_Angeles')::date - 89");
      await query("DELETE FROM zorvi_guest_ui_daily WHERE day < (now() AT TIME ZONE 'America/Los_Angeles')::date - 89");
      await query("DELETE FROM zorvi_client_health_daily WHERE day < (now() AT TIME ZONE 'America/Los_Angeles')::date - 29");
      maintenanceState.last_run=Date.now();maintenanceState.last_error=false;
    }catch(err){maintenanceState.last_error=true;console.warn('Backend maintenance:',err.message);}
    finally{maintenanceState.running=false;}
  }
  (async () => {
    if (production && !publicOrigin.startsWith('https://')) {
      throw new Error('A public deployment must use an HTTPS PUBLIC_ORIGIN');
    }
    if(process.env.ZORVI_ISOLATED_STAGING==='true'){
      const stageName=String(process.env.ZORVI_STAGING_DATABASE_NAME||'');
      const host=new URL(publicOrigin).hostname;
      const actual=(await query('SELECT current_database() AS name')).rows[0]?.name;
      if(!/^zorvi_audit_[a-z0-9_]+$/.test(stageName)||actual!==stageName||!/^zorvi-audit-[a-z0-9-]+\.onrender\.com$/.test(host))
        throw Error('Isolated staging refused: dedicated hostname and database required');
    }
    await initDatabase();
    await tvDeviceAuth.initialize();
    await stripeTips.initialize(query);
    await guestPresence.initialize();
    await initPasswordReset();
    await admin.initialize();
    await adminMfa.initialize();
    await liveHub.initialize();
    await staffCenter.initialize();
    await playbackDiagnostics.initialize();
    await discovery.initialize();
    await initializeRetention();
    await social.init();
    await query('ALTER TABLE zorvi_watch_progress ADD COLUMN IF NOT EXISTS continue_hidden BOOLEAN NOT NULL DEFAULT FALSE');
    await viewingProfiles.initialize();
    app.listen(port, host, () => {
      console.log(`Zorvi online on ${host}:${port}; persistent PostgreSQL connected; public URL ${publicOrigin}`);
      setTimeout(()=>void backendMaintenance(),30000).unref();
      if(process.env.ZORVI_PREWARM_PUBLIC_METADATA==='true'){
        // Opt-in for a separately provisioned staging service; no account data.
        const warm=()=>metadataPreviewContext.run(true,()=>healthPreviewContext.run(true,async()=>{
          for(const [endpoint,params] of Object.values(catalogs))await tmdb(endpoint,params).catch(()=>{});
        }));
        setTimeout(()=>void warm(),10000).unref();
      }
      setInterval(()=>void backendMaintenance(),15*60000).unref();
    });
  })().catch(err => { console.error('Zorvi could not start:', err.message); process.exitCode = 1; pool.end().catch(() => {}); });
}
