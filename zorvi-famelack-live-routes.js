'use strict';
/**
 * Zorvi Live TV channel directory using Famelack's MIT-licensed public dataset.
 * https://github.com/famelack/famelack-data
 * Public catalog records do not establish rebroadcast rights to third-party streams.
 * We never proxy streams or bypass DRM, subscriptions, geographic restrictions or headers.
 */
const crypto = require('node:crypto');
const countries = require('./assets/zorvi-live-countries.json');
const countryMap = new Map(countries.map(x => [x.code, x.name]));
const upstream = 'https://raw.githubusercontent.com/famelack/famelack-data/main/tv/';
const countryCache = new Map();
const COUNTRY_TTL = 12 * 60 * 1000;
const ERROR_TTL = 45 * 1000;
const MAX_ENTRIES = 4000;

function safeUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !host.includes('.') || host === 'localhost' || host.endsWith('.localhost') ||
      /(?:^|\.)(?:local|internal|lan|test|invalid)$/.test(host) ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')) return null;
    return url;
  } catch { return null; }
}
function str(s, max = 130) { return typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : ''; }
function streamType(url) {
  if (/\.m3u8?$/i.test(url.pathname)) return 'hls';
  if (/\.mp4$/i.test(url.pathname)) return 'mp4';
  if (/\.webm$/i.test(url.pathname)) return 'webm';
  return null;
}
function youtubeId(raw) {
  const url = safeUrl(raw);
  if (!url) return null;
  const host = url.hostname.replace(/^www\./, '');
  let id = '';
  if (host === 'youtu.be') id = url.pathname.split('/')[1];
  else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v') || '';
    else if (/^\/(?:embed|live)\//.test(url.pathname)) id = url.pathname.split('/')[2];
  }
  return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
}
function sourcesFor(entry) {
  if (!entry || typeof entry !== 'object') return [];
  if (entry.drm || entry.requiresAuth || entry.requiresLogin || entry.subscriptionRequired ||
    entry.loginRequired || entry.referrer || entry.user_agent || entry.paywalled) return [];
  const sources = [];
  const seen = new Set();
  const add = raw => {
    const meta = typeof raw === 'object' && raw !== null ? raw : {};
    if (meta.drm || meta.referrer || meta.user_agent || meta.requiresAuth || meta.subscriptionRequired) return;
    const input = typeof raw === 'string' ? raw : raw?.url;
    const url = safeUrl(input);
    if (!url) return;
    let type = streamType(url);
    let href = url.href;
    if (!type) {
      const id = youtubeId(input);
      if (!id) return;
      type = 'youtube';
      href = 'https://www.youtube-nocookie.com/embed/' + id;
    }
    if (seen.has(href)) return;
    seen.add(href);
    sources.push({ type, url: href, label: type === 'youtube' ? 'Official YouTube player' : 'Live stream',
      geoRestricted: entry.isGeoBlocked === true });
  };
  const base = entry.sources && typeof entry.sources === 'object' ? entry.sources : {};
  for (const s of Array.isArray(base.streams) ? base.streams.slice(0, 8) : []) add(s);
  // Some country files include verified YouTube live embeds separately.
  for (const key of ['youtube', 'youtubes', 'embeds']) {
    const value = base[key];
    if (typeof value === 'string') add(value);
    else if (Array.isArray(value)) for (const s of value.slice(0, 4)) add(s);
  }
  return sources.slice(0, 5);
}
async function getJson(path) {
  const response = await fetch(upstream + path, {
    signal: AbortSignal.timeout(9000), redirect: 'error', headers: { Accept: 'application/json' }
  });
  if (!response.ok) throw new Error('Source HTTP ' + response.status);
  const size = Number(response.headers.get('content-length') || '0');
  if (size > 8000000) throw new Error('Source too large');
  return response.json();
}
async function fetchCountry(code) {
  let originalError;
  for (const prefix of ['countries/', 'raw/countries/']) {
    try {
      const data = await getJson(prefix + code.toLowerCase() + '.json');
      if (!Array.isArray(data)) throw new Error('Unexpected channel catalog format');
      return data.slice(0, MAX_ENTRIES);
    } catch (error) { originalError = error; }
  }
  throw originalError;
}
function normaliseCountry(data, code) {
  const entries = new Map();
  for (const entry of data) {
    const title = str(entry?.name || entry?.title, 110);
    if (!title) continue;
    if (entry.is_nsfw === true || entry.closed === true) continue;
    const streams = sourcesFor(entry);
    if (!streams.length) continue;
    const rawId = str(entry.nanoid || entry.id || title, 140);
    const id = crypto.createHash('sha256').update(code + '\0' + rawId).digest('hex').slice(0, 20);
    const logo = safeUrl(entry.logo || entry.image || entry.thumbnail)?.href || null;
    const categories = Array.isArray(entry.categories) ? entry.categories : [];
    const category = str(entry.category || categories[0] || entry.group || 'Live TV', 50);
    if (!entries.has(id)) entries.set(id, { id, name: title, logo, category, country: code,
      geoRestricted: entry.isGeoBlocked === true, sources: streams });
  }
  return [...entries.values()].sort((a,b) => a.name.localeCompare(b.name));
}
async function loadCountry(code) {
  const now = Date.now();
  const cached = countryCache.get(code);
  if (cached && cached.until > now) return cached.promise;
  const promise = fetchCountry(code).then(data => normaliseCountry(data, code));
  countryCache.set(code, { until: now + COUNTRY_TTL, promise });
  promise.catch(err => {
    console.warn('Zorvi Famelack country ' + code + ': ' + err.message);
    countryCache.set(code, { until: Date.now() + ERROR_TTL, promise: Promise.reject(err).catch(() => null) });
  });
  if (countryCache.size > 36) countryCache.delete(countryCache.keys().next().value);
  return promise;
}
function validateCode(code) { return /^[A-Z]{2}$/.test(code) && countryMap.has(code); }
module.exports = function installFamelackLiveRoutes(app) {
  app.get('/api/live-tv/countries', (_req,res) => {
    res.set('Cache-Control', 'public, max-age=43200').json({ countries, source: 'Famelack' });
  });
  app.get('/api/live-tv/channels', async (req,res) => {
    const code = str(req.query.country, 2).toUpperCase();
    if (!validateCode(code)) return res.status(400).json({error:'Choose a supported country.'});
    let channels;
    try { channels = await loadCountry(code); }
    catch { return res.status(503).json({error:'Channel directory is temporarily unavailable. Please try again.', channels:[]}); }
    if (!channels) return res.status(503).json({error:'Channel directory is temporarily unavailable. Please try again.', channels:[]});
    const q = str(req.query.q, 80).toLocaleLowerCase();
    const match = q ? channels.filter(c => [c.name,c.category].join(' ').toLocaleLowerCase().includes(q)) : channels;
    const page = Math.min(100, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
    const limit = 48;
    const result = match.slice((page-1)*limit, page*limit).map(({sources, ...c}) => c);
    return res.set('Cache-Control', 'public, max-age=120').json({country:code, countryName: countryMap.get(code),
      channels:result, page, hasMore:page*limit<match.length, count:match.length, source:'Famelack'});
  });
  app.get('/api/live-tv/channels/:country/:id/sources', async (req,res) => {
    const code = String(req.params.country || '').toUpperCase();
    const id = String(req.params.id || '');
    if (!validateCode(code) || !/^[a-f\d]{20}$/.test(id)) return res.status(404).json({error:'Channel not found.'});
    let channels;
    try {channels = await loadCountry(code);} catch {return res.status(503).json({error:'Channel directory unavailable.'});}
    const channel = channels?.find(c=>c.id===id);
    if (!channel) return res.status(404).json({error:'Channel unavailable.'});
    return res.set('Cache-Control', 'no-store').json({ name:channel.name, country:code,
      geoRestricted:channel.geoRestricted, sources:channel.sources });
  });
};
module.exports._test = { sourcesFor, normaliseCountry, youtubeId, validateCode, streamType };
