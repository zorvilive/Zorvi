'use strict';

const ORIGIN = 'https://cinevid.sbs';
const CACHE_MS = 60_000;
const text = (value, max = 120) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const sportNames = new Map([
  ['soccer', 'Football'],
  ['ice hockey', 'Hockey'],
  ['fighting', 'MMA'],
  ['mixed martial arts', 'MMA']
]);

function providerUrl(path, prefix) {
  if (typeof path !== 'string' || !path.startsWith(prefix) || path.length > 2048) return null;
  try {
    const url = new URL(path, ORIGIN);
    if (url.origin === ORIGIN && url.pathname.startsWith(prefix)) return url.href;
  } catch {}
  return null;
}

function normalizeEvent(row) {
  const id = text(row?.id, 80);
  const title = text(row?.title, 160);
  const date = text(row?.date);
  const time = text(row?.time);
  const rawStatus = text(row?.status).toLowerCase();
  const start = new Date(date + 'T' + time + 'Z');
  if (!/^[a-z0-9_-]{1,64}$/i.test(id) || !title || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !/^\d{2}:\d{2}(?::\d{2})?$/.test(time) || !Number.isFinite(start.getTime())) return null;
  if (!['ns', 'live'].includes(rawStatus)) return null;

  const sport = text(row.sport, 50);
  const scores = /^(\d+)\s*:\s*(\d+)$/.exec(text(row.score));
  const names = title.split(/\s+vs\.?\s+/i);
  const status = rawStatus === 'live' ? 'live' : 'scheduled';
  const event = {
    id: 'cinevid:' + id, title, sport: sportNames.get(sport.toLowerCase()) || sport || 'Other',
    league: text(row.league), start: start.toISOString(), status, video: false,
    venue: text(row.venue), image: providerUrl(row.thumbnail, '/api/public/img/'),
    ppv: row.ppv === true || row.isPPV === true
  };
  if (names.length === 2) {
    event.home = { name: names[0], score: scores?.[1], logo: providerUrl(row.homeTeamImage, '/api/public/img/') };
    event.away = { name: names[1], score: scores?.[2], logo: providerUrl(row.awayTeamImage, '/api/public/img/') };
  }
  return event;
}

module.exports = function installCineVidEvents(app) {
  let snapshot;
  let expires = 0;
  let pending;

  function loadEvents() {
    if (pending) return pending;
    if (snapshot && expires > Date.now()) return Promise.resolve(snapshot);
    pending = (async () => {
      try {
        const response = await fetch(ORIGIN + '/api/public/events', {
          headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(6000)
        });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const data = await response.json();
        if (!Array.isArray(data.events)) throw new Error('Unexpected event feed');
        const byId = new Map();
        for (const row of data.events) {
          const event = normalizeEvent(row);
          if (event && !byId.has(event.id)) byId.set(event.id, event);
        }
        const events = [...byId.values()].sort((a,b) => a.start.localeCompare(b.start));
        snapshot = { events, updatedAt: new Date().toISOString() };
        expires = Date.now() + CACHE_MS;
        return snapshot;
      } catch (error) {
        console.warn('Sports event feed unavailable:', error.message);
        snapshot = null;
        return null;
      }
    })().finally(() => { pending = null; });
    return pending;
  }

  app.get(['/api/sports/cinevid/events', '/api/sports/events'], async (req, res) => {
    const feed = await loadEvents();
    if (!feed) return res.status(503).json({ error: 'Sports event feed temporarily unavailable.' });
    res.json({ events: feed.events, updatedAt: feed.updatedAt });
  });
};
