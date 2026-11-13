'use strict';

const origin = 'https://ntv.st';
const matchId = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const clean = (value, length = 160) => typeof value === 'string' ? value.trim().slice(0, length) : '';

function normalize(row) {
  const id = clean(row?.id);
  const title = clean(row?.title);
  if (!matchId.test(id) || !title) return null;
  const category = clean(row.category, 48);
  const date = typeof row.date === 'number' && row.date > 0 ? new Date(row.date) : null;
  const start = date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
  const channel = category === '24/7 Streams' || row.date === 0;
  return {
    id, title, category: category === '24/7 Streams' ? '' : category, league: clean(row.tournament, 80),
    start, channel, live: row.live === true || row.status === 'live',
    ppv: row.ppv === true || row.isPPV === true || /\b(?:ppv|pay.per.view)\b/i.test(category),
    video: Array.isArray(row.sources) && row.sources.length > 0
  };
}

async function upstream(path, accept) {
  const response = await fetch(origin + path, {
    headers: { Accept: accept }, redirect: 'error', signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw Error('NTV HTTP ' + response.status);
  return response;
}

function parseEmbed(html) {
  for (const [, payload] of html.matchAll(/<script\b[^>]*\btype=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const page = JSON.parse(payload);
      if (page.component !== 'Watch' || typeof page.props?.embedUrl !== 'string') continue;
      const url = new URL(page.props.embedUrl, origin);
      if (url.origin === origin && url.pathname === '/embed' && url.searchParams.get('t') &&
          !url.username && !url.password) return url.href;
    } catch {}
  }
  return null;
}

module.exports = function installRaptor(app) {
  let snapshot;
  let expires = 0;
  let pending;

  function loadSchedule() {
    if (pending) return pending;
    if (snapshot && expires > Date.now()) return Promise.resolve(snapshot);
    pending = (async () => {
      const response = await upstream('/api/get-matches?server=raptor&type=both', 'application/json');
      const data = await response.json();
      if (data.success !== true || !Array.isArray(data.all)) throw Error('Unexpected Raptor schedule');
      const entries = new Map();
      for (const row of data.all) {
        const entry = normalize(row);
        if (entry && !entries.has(entry.id)) entries.set(entry.id, entry);
      }
      snapshot = { entries, updatedAt: new Date().toISOString() };
      expires = Date.now() + 60_000;
      return snapshot;
    })().finally(() => { pending = null; });
    return pending;
  }

  app.get('/api/sports/raptor', async (req, res) => {
    try {
      const { entries, updatedAt } = await loadSchedule();
      res.json({ entries: [...entries.values()], updatedAt });
    } catch (error) {
      console.warn('Raptor schedule:', error.message);
      res.status(503).json({ error: 'The schedule is temporarily unavailable.' });
    }
  });

  app.get('/api/sports/raptor/:id', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!matchId.test(req.params.id)) return res.status(404).json({ error: 'Listing unavailable.' });
    try {
      const { entries } = await loadSchedule();
      const entry = entries.get(req.params.id);
      if (!entry) return res.status(404).json({ error: 'This listing has ended or been removed.' });
      if (!entry.video) return res.json({ entry, embed: null });
      const response = await upstream('/watch/raptor/' + entry.id, 'text/html');
      const embed = parseEmbed(await response.text());
      return res.json({ entry, embed });
    } catch (error) {
      console.warn('Raptor playback:', error.message);
      return res.status(503).json({ error: 'The player is temporarily unavailable.' });
    }
  });
};
