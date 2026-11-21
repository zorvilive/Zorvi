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
// A single upstream used to fail the entire country list when it timed out or
// returned a different JSON envelope. Both addresses serve Famelack's public dataset.
const upstreamRoots = Object.freeze([
  'https://cdn.jsdelivr.net/gh/famelack/famelack-data@main/tv/',
  'https://raw.githubusercontent.com/famelack/famelack-data/main/tv/'
]);
const MAX_BYTES = 30 * 1024 * 1024;
const countryCache = new Map();
const COUNTRY_TTL = 12 * 60 * 1000;
const ERROR_TTL = 45 * 1000;
const recentCountries = new Map();
function feedVersion(channels) {
  const digest = crypto.createHash('sha256');
  for (const c of channels) {
    digest.update(c.id + '\0' + c.name + '\0');
    for (const src of c.sources || []) digest.update(src.type + '\0' + src.url + '\0');
  }
  return digest.digest('hex').slice(0, 18);
}
const MAX_ENTRIES = 4000;
// Famelack and IPTV-org use UK, whereas the UI uses ISO country GB.
function feedCountryCode(code) { return code === 'GB' ? 'uk' : code.toLowerCase(); }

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
// Treat provider-supplied quality metadata as a *hint*, never as a measured stream result.
// Do not guess HD from a hostname or filename. Stream manifests may offer lower levels.
function qualityFor(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { height: 0, bitrate: 0, label: '' };
  const text = [raw.quality, raw.resolution, raw.label, raw.name, raw.videoQuality]
    .filter(x => typeof x === 'string' || typeof x === 'number').join(' ').slice(0, 240);
  const numberHeight = Number(raw.height || raw.videoHeight || 0);
  let height = Number.isFinite(numberHeight) && numberHeight >= 144 && numberHeight <= 4320 ? Math.round(numberHeight) : 0;
  if (!height) {
    const dimension = text.match(/\b(?:[1-9]\d{2,3})\s*[x×]\s*([1-9]\d{2,3})\b/i);
    if (dimension) height = Math.min(4320, Number(dimension[1]));
    else {
      const explicit = text.match(/\b(2160|1440|1080|720|576|540|480|360|240)p\b/i);
      if (explicit) height = Number(explicit[1]);
    }
  }
  // 'HD' is ambiguous (720p or 1080p), so show it verbatim only if supplied.
  let label = height ? height + 'p' : /\b(?:uhd|4k)\b/i.test(text) ? '4K (reported)' :
    /\bfhd\b/i.test(text) ? 'FHD (reported)' :
    /\bhd\b/i.test(text) ? 'HD (reported)' : /\bsd\b/i.test(text) ? 'SD (reported)' : '';
  const rawRate = Number(raw.bandwidth || raw.bitrate || 0);
  const bitrate = Number.isFinite(rawRate) && rawRate > 0 && rawRate < 100000000 ? rawRate : 0;
  return { height, bitrate, label };
}
function orderSources(sources) {
  // Only prefer a higher stream when its *advertised* resolution/bitrate says so.
  // Unknown quality stays in its original order for reproducible fallback.
  return sources.map((source, index) => ({source,index})).sort((a,b) =>
    b.source._height-a.source._height || b.source._bitrate-a.source._bitrate || a.index-b.index
  ).map(({source}) => {
    const { _height, _bitrate, ...publicSource } = source;
    return publicSource;
  });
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
    const input = typeof raw === 'string' ? raw : (raw?.url || raw?.src || raw?.stream_url);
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
    const quality = qualityFor(meta);
    sources.push({type, url: href, label: type === 'youtube' ? 'Official YouTube player' : 'Live stream',
      geoRestricted: entry.isGeoBlocked === true || entry.geoRestricted === true,
      ...(quality.label ? { advertisedQuality: quality.label } : {}),
      _height: quality.height, _bitrate: quality.bitrate });
  };
  const nested = entry.sources && typeof entry.sources === 'object' ? entry.sources : {};
  // 2026 Famelack data uses stream_urls/youtube_urls directly. Older records
  // use sources.streams and sources.youtube. Accept both without guessing fields.
  const all = [nested.streams, nested.youtube, nested.youtubes, nested.embeds,
    entry.stream_urls, entry.youtube_urls, entry.streams, entry.youtube,
    entry.youtubes, entry.embeds];
  for (const group of all) {
    if (typeof group === 'string') add(group);
    else if (Array.isArray(group)) for (const value of group.slice(0, 12)) add(value);
  }
  return orderSources(sources).slice(0, 5);
}
function unwrapChannels(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    for (const key of ['channels', 'entries', 'items', 'data', 'results']) {
      if (Array.isArray(data[key])) return data[key];
      if (data[key] && Array.isArray(data[key].channels)) return data[key].channels;
    }
  }
  throw new Error('Unrecognized country data format');
}
async function getJson(url, signal) {
  const response = await fetch(url, { signal, redirect: 'follow',
    headers: { Accept: 'application/json', 'User-Agent': 'Zorvi-LiveTV/1.1' } });
  if (!response.ok) throw new Error('Feed HTTP ' + response.status);
  const size = Number(response.headers.get('content-length') || '0');
  if (size > MAX_BYTES) throw new Error('Feed exceeds size limit');
  // A country file can be large. Limit total transfer even if content-length is absent.
  let body;
  if (response.body && typeof response.body.getReader === 'function') {
    const reader = response.body.getReader();
    const chunks = []; let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) { await reader.cancel().catch(() => {}); throw new Error('Feed exceeds size limit'); }
      chunks.push(value);
    }
    const buffer = new Uint8Array(total); let offset = 0;
    for (const part of chunks) { buffer.set(part, offset); offset += part.byteLength; }
    body = new TextDecoder().decode(buffer);
  } else {
    body = await response.text();
    if (Buffer.byteLength(body) > MAX_BYTES) throw new Error('Feed exceeds size limit');
  }
  return JSON.parse(body);
}
async function fetchCountry(code) {
  const slug = feedCountryCode(code);
  const codes = slug === 'uk' ? ['uk', 'gb'] : [slug];
  const paths = codes.flatMap(c => ['countries/' + c + '.json', 'raw/countries/' + c + '.json']);
  const candidates = paths.flatMap(path => upstreamRoots.map(root => root + path));
  const failures = [];
  // Raw GitHub and the CDN are both public, but either can fail temporarily.
  // Race endpoints so one outage cannot block the whole country directory.
  try {
    return await Promise.any(candidates.map(async url => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      try {
        const value = unwrapChannels(await getJson(url, controller.signal));
        if (!value.length) throw new Error('Empty country data');
        return value.slice(0, MAX_ENTRIES);
      } catch (error) { failures.push(error.message); throw error; }
      finally { clearTimeout(timer); }
    }));
  } catch {
    const err = new Error('Live TV country feed unavailable');
    err.reasons = failures.slice(0, 6);
    throw err;
  }
}
// Famelack uses IPTV-org as a major upstream source. When the Famelack
// directory is unreachable, load IPTV-org's public country playlist instead.
// This reads playlist metadata only; it does not proxy video, bypass CORS,
// authentication, DRM, subscription rules or regional access restrictions.
function parseM3uCountry(raw, code) {
  if (typeof raw !== 'string' || !raw.startsWith('#EXTM3U')) throw new Error('Invalid M3U playlist');
  const entries = [];
  let meta = null;
  for (const line of raw.split(/\r?\n/)) {
    const item = line.trim();
    if (item.startsWith('#EXTINF:')) {
      const attr = key => {
        const match = item.match(new RegExp('(?:^|\\s)' + key + '="([^"]{0,250})"', 'i'));
        return match ? match[1] : '';
      };
      const comma = item.indexOf(',');
      meta = {name: (comma >= 0 ? item.slice(comma + 1) : attr('tvg-name')).trim(),
        logo_url: attr('tvg-logo'), group: attr('group-title'), country: feedCountryCode(code)};
    } else if (item && !item.startsWith('#') && meta) {
      if (safeUrl(item) && streamType(new URL(item))) {
        entries.push({...meta, stream_urls: [item]});
      }
      meta = null;
      if (entries.length >= MAX_ENTRIES) break;
    }
  }
  return entries;
}
async function fetchBackupCountry(code) {
  const url = 'https://iptv-org.github.io/iptv/countries/' + feedCountryCode(code) + '.m3u';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(url, {signal: controller.signal, headers: {Accept: 'text/plain'}});
    if (!response.ok) throw new Error('Country playlist HTTP ' + response.status);
    const body = await response.text();
    if (Buffer.byteLength(body) > 8 * 1024 * 1024) throw new Error('Playlist exceeds size limit');
    const channels = parseM3uCountry(body, code);
    if (!channels.length) throw new Error('No playable streams in backup playlist');
    return channels;
  } finally { clearTimeout(timer); }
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
    const logo = safeUrl(entry.logo_url || entry.logo || entry.image || entry.thumbnail)?.href || null;
    const categories = Array.isArray(entry.categories) ? entry.categories : [];
    const category = str(entry.category || categories[0] || entry.group || entry.group_title || 'Live TV', 50);
    if (!entries.has(id)) entries.set(id, { id, name: title, logo, category, country: code,
      geoRestricted: entry.isGeoBlocked === true || entry.geoRestricted === true, sources: streams });
  }
  return [...entries.values()].sort((a,b) => a.name.localeCompare(b.name));
}
async function loadCountry(code) {
  const now = Date.now();
  recentCountries.set(code, now);
  if (recentCountries.size > 30) recentCountries.delete(recentCountries.keys().next().value);
  const cached = countryCache.get(code);
  if (cached?.expires > now) {
    if (cached.data) return { channels: cached.data, stale: false };
    if (cached.promise) return cached.promise;
    if (cached.lastGood) return { channels: cached.lastGood, stale: true };
  }
  const promise = (async () => {
    let fallback = false;
    let channels;
    try {
      channels = normaliseCountry(await fetchCountry(code), code);
      if (!channels.length) throw new Error('Country feed contained no browser-playable streams');
    } catch (primaryError) {
      console.warn('Zorvi Live TV primary directory for ' + code + ': ' + primaryError.message);
      channels = normaliseCountry(await fetchBackupCountry(code), code);
      fallback = true;
    }
    if (!channels.length) throw new Error('No compatible streams found');
    countryCache.set(code, { data: channels, lastGood: channels,
      expires: Date.now() + COUNTRY_TTL, updatedAt: new Date().toISOString() });
    return { channels, stale: false, fallback };
  })().catch(error => {
    console.warn('Zorvi Live TV feed for ' + code + ': ' + error.message);
    const lastGood = cached?.data || cached?.lastGood || null;
    countryCache.set(code, { lastGood, expires: Date.now() + ERROR_TTL });
    if (lastGood) return { channels: lastGood, stale: true, fallback: false };
    throw error;
  });
  countryCache.set(code, { promise, lastGood: cached?.data || cached?.lastGood || null,
    expires: now + ERROR_TTL });
  if (countryCache.size > 40) countryCache.delete(countryCache.keys().next().value);
  return promise;
}
function validateCode(code) { return /^[A-Z]{2}$/.test(code) && countryMap.has(code); }
module.exports = function installFamelackLiveRoutes(app) {
  // Keep recently visited countries refreshed even when nobody changes the selector.
  // Only refresh a few recently requested countries, not all 250+ upstream files.
  const refreshTimer = setInterval(() => {
    const active = [...recentCountries].filter(([,time]) => Date.now()-time < 45*60*1000).slice(-4);
    for (const [code] of active) loadCountry(code).catch(err =>
      console.warn('Live TV scheduled refresh ' + code + ':', err.message));
  }, 15*60*1000);
  refreshTimer.unref?.();
  // Cheap version endpoint. The client can detect added channels without
  // refetching the full catalog and without interrupting the playing video.
  app.get('/api/live-tv/updates', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const code = str(req.query.country, 2).toUpperCase();
    if (!validateCode(code)) return res.status(400).json({error:'Choose a supported country.'});
    try {
      const {channels,stale,fallback} = await loadCountry(code);
      return res.json({country:code,count:channels.length,version:feedVersion(channels),
        checkedAt:new Date().toISOString(),stale:Boolean(stale),fallback:Boolean(fallback)});
    } catch {return res.status(503).json({error:'Live TV feed temporarily unavailable'});}
  });
  app.get('/api/live-tv/countries', (_req,res) => {
    res.set('Cache-Control', 'public, max-age=43200').json({ countries, source: 'Famelack' });
  });
  app.get('/api/live-tv/channels', async (req,res) => {
    const code = str(req.query.country, 2).toUpperCase();
    if (!validateCode(code)) return res.status(400).json({error:'Choose a supported country.'});
    let channels;
    let stale = false;
    let fallback = false;
    try { ({ channels, stale, fallback = false } = await loadCountry(code)); }
    catch { return res.status(503).json({ error:'Live TV listings could not load. Please try again.', channels:[], code:'UPSTREAM_UNAVAILABLE' }); }
    if (!channels) return res.status(503).json({ error:'Live TV listings could not load. Please try again.', channels:[], code:'UPSTREAM_UNAVAILABLE' });
    const q = str(req.query.q, 80).toLocaleLowerCase();
    const match = q ? channels.filter(c => [c.name,c.category].join(' ').toLocaleLowerCase().includes(q)) : channels;
    const page = Math.min(100, Math.max(1, Number.parseInt(req.query.page, 10) || 1));
    const limit = 48;
    const result = match.slice((page-1)*limit, page*limit).map(({sources, ...c}) => c);
    return res.set('Cache-Control', 'no-store').json({country:code, countryName: countryMap.get(code),
      version:feedVersion(channels),checkedAt:new Date().toISOString(),
      channels:result, page, hasMore:page*limit<match.length, count:match.length, stale, fallback, source:fallback ? 'IPTV-org' : 'Famelack'});
  });
  app.get('/api/live-tv/channels/:country/:id/sources', async (req,res) => {
    const code = String(req.params.country || '').toUpperCase();
    const id = String(req.params.id || '');
    if (!validateCode(code) || !/^[a-f\d]{20}$/.test(id)) return res.status(404).json({error:'Channel not found.'});
    let channels;
    try {({channels} = await loadCountry(code));} catch {return res.status(503).json({error:'Live TV listings are unavailable.'});}
    const channel = channels?.find(c=>c.id===id);
    if (!channel) return res.status(404).json({error:'Channel unavailable.'});
    return res.set('Cache-Control', 'no-store').json({ name:channel.name, country:code,
      geoRestricted:channel.geoRestricted, sources:channel.sources });
  });
};
module.exports._test = { sourcesFor, normaliseCountry, youtubeId, validateCode, streamType, qualityFor, orderSources, fetchCountry, fetchBackupCountry, parseM3uCountry, feedCountryCode, loadCountry, unwrapChannels };
