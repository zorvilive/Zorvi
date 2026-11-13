'use strict';

const configuredChannels = require('./assets/zorvi-configured-channels');
// Catalog data and upstream license: https://github.com/famelack/famelack-data
const catalogBase = 'https://raw.githubusercontent.com/famelack/famelack-data/main/tv/countries/';
const cache = new Map();
const normalize = name => typeof name === 'string'
  ? name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
  : '';

// These cards are US national or named US regional feeds with a blank country in the current lineup.
const usNames = new Set([
  'animal planet', 'big ten network', 'cbs sports network', 'cnbc', 'cnn', 'dazn 1 usa',
  'espn', 'espn deportes', 'espn2', 'espnews', 'espnu', 'fox deportes', 'fox news',
  'fox sports 1', 'fox sports 2', 'freeform', 'fxm', 'fxx', 'golf channel', 'mlb network',
  'nba tv', 'nbc sports bay area', 'nbc sports philadelphia', 'nfl network', 'nhl network',
  'racer network', 'sec network', 'tbs', 'tennis channel', 'the weather channel',
  'trutv', 'usa network', 'wapa america'
]);

const channels = new Map(configuredChannels.flatMap(channel => {
  const country = channel.country || (usNames.has(normalize(channel.title)) ? 'US' : '');
  return ['GB', 'US'].includes(country) ? [[channel.id, { ...channel, country }]] : [];
}));

function loadCountry(country) {
  const now = Date.now();
  const cached = cache.get(country);
  if (cached?.until > now) return cached.result;
  const result = fetch(catalogBase + country.toLowerCase() + '.json', {
    headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(4500)
  }).then(async response => {
    if (!response.ok) throw Error('Famelack catalog returned HTTP ' + response.status);
    const entries = await response.json();
    if (!Array.isArray(entries)) throw Error('Invalid Famelack catalog');
    return entries;
  }).catch(error => {
    console.warn('Famelack catalog ' + country + ': ' + error.message);
    cache.set(country, { until: Date.now() + 60000, result: Promise.resolve(null) });
    return null;
  });
  cache.set(country, { until: now + 15 * 60000, result });
  return result;
}

function parseSource(raw, entry) {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !url.hostname.includes('.') || /^(?:\d+\.){3}\d+$/.test(url.hostname) ||
        /\.(?:localhost|local|internal|lan|test|invalid)$/.test(url.hostname)) return null;
    const extension = /\.(m3u8|mp4|webm)$/i.exec(url.pathname)?.[1]?.toLowerCase();
    if (!extension) return null;
    return { type: extension === 'm3u8' ? 'hls' : extension, url: url.href,
      label: 'Famelack', access: 'direct', geoRestricted: entry.isGeoBlocked === true };
  } catch {
    return null;
  }
}

function sourcesFor(channel, entries) {
  const matching = entries.filter(entry => {
    const country = String(entry?.country || '').toUpperCase();
    return normalize(entry?.name) === normalize(channel.title) &&
      (!country || country === channel.country || (country === 'UK' && channel.country === 'GB'));
  });
  // Identical names can refer to different stations. Skip an ambiguous match.
  if (matching.length !== 1) return [];
  const [entry] = matching;
  if (entry.drm || entry.requiresAuth || entry.requiresLogin || entry.subscriptionRequired ||
      entry.referrer || entry.user_agent || !Array.isArray(entry.sources?.streams)) return [];
  const seen = new Set();
  const sources = [];
  for (const raw of entry.sources.streams) {
    const source = parseSource(raw, entry);
    if (!source || seen.has(source.url)) continue;
    seen.add(source.url);
    sources.push(source);
    if (sources.length === 3) break;
  }
  return sources;
}

module.exports = app => {
  app.get('/api/sports/channels/:channelId/alternatives', async (req, res) => {
    const channel = channels.get(req.params.channelId);
    if (!channel) return res.json({ status: 'out-of-scope', sources: [] });
    const entries = await loadCountry(channel.country);
    if (!entries) return res.status(503).json({ status: 'catalog-unavailable', sources: [] });
    const sources = sourcesFor(channel, entries);
    res.json({ status: sources.length ? 'matched' : 'no-source', sources });
  });
};
