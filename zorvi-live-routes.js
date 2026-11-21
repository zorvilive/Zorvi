'use strict';
/** Live Hub: administrator-curated, distribution-authorized video only.
 * Never fetches, proxies, scrapes or removes ads from third-party broadcasts.
 */
const { randomUUID } = require('node:crypto');
const MAX_SOURCES = 6;
const KINDS = new Set(['event', 'channel']);
const STATUSES = new Set(['scheduled', 'live', 'ended']);
const TYPES = new Set(['hls', 'mp4', 'webm', 'iframe', 'external']);
const text = (v, limit = 120) => typeof v === 'string' ? v.trim().slice(0, limit) : '';
const allowedIframeHosts = () => (process.env.SPORTS_ALLOWED_EMBED_HOSTS || '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean);
function cleanUrl(raw, kind) {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port && url.port !== '443') return null;
    const host = url.hostname.toLowerCase();
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
      host.endsWith('.internal') || host.endsWith('.test') || host.endsWith('.invalid') ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith('[') || !host.includes('.')) return null;
    if (kind === 'iframe' && !allowedIframeHosts().some(h => host === h || host.endsWith('.' + h))) return null;
    return url.href;
  } catch { return null; }
}
function normalize(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('Invalid live listing.');
  const kind = text(raw.kind, 12), status = text(raw.status, 12);
  const title = text(raw.title, 150), sport = text(raw.sport, 45), league = text(raw.league, 80);
  const summary = text(raw.summary, 500), provider = text(raw.provider, 70);
  if (!KINDS.has(kind) || !STATUSES.has(status) || title.length < 3) throw Error('Provide a category, title and valid status.');
  if (raw.rightsCleared !== true) throw Error('Confirm that Zorvi is authorized to distribute or embed the supplied video.');
  const startsAt = raw.startsAt ? new Date(raw.startsAt) : null;
  if (startsAt && !Number.isFinite(startsAt.getTime())) throw Error('Invalid event date.');
  if (kind === 'event' && !startsAt) throw Error('An event must have a start time.');
  const artwork = raw.artwork ? cleanUrl(raw.artwork, 'external') : null;
  if (raw.artwork && !artwork) throw Error('Artwork must use a safe HTTPS URL.');
  if (!Array.isArray(raw.sources) || raw.sources.length > MAX_SOURCES) throw Error('Use up to six video sources.');
  const sources = raw.sources.map((s, i) => {
    if (!s || !TYPES.has(s.type)) throw Error('Source ' + (i + 1) + ' has an unsupported type.');
    const url = cleanUrl(s.url, s.type);
    if (!url) throw Error('Source ' + (i + 1) + ' needs a permitted HTTPS URL; embed domains must be allowlisted.');
    return { label: text(s.label, 60) || `Server ${i + 1}`, type: s.type,
      url, provider: text(s.provider, 70) || provider };
  });
  return { kind, status, title, sport, league, summary, provider, startsAt: startsAt?.toISOString() || null,
    artwork, sources, featured: raw.featured === true, ppv: raw.ppv === true, enabled: raw.enabled !== false, rightsCleared: true };
}
const safeId = v => /^[0-9a-f-]{36}$/.test(v || '');
function fromRow(row) {
  return { id: row.id, kind: row.kind, title: row.title, sport: row.sport, league: row.league,
    summary: row.summary, provider: row.provider, startsAt: row.starts_at ? new Date(row.starts_at).toISOString() : null,
    artwork: row.artwork, status: row.status, featured: row.featured, ppv: row.ppv === true, enabled: row.enabled,
    rightsCleared: row.rights_cleared, sourceCount: Array.isArray(row.sources) ? row.sources.length : 0,
    updatedAt: new Date(row.updated_at).toISOString() };
}
module.exports = function installLiveRoutes({ app, query, requireUser, asyncHandler, isAdmin }) {
  if (!app || !query || !requireUser || !asyncHandler || !isAdmin) throw Error('Live Hub needs existing Zorvi security dependencies.');
  const noStore = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };
  // isAdmin is asynchronous (database-backed). A Promise is always truthy,
  // so authorization MUST be awaited; errors must fail closed.
  const requireAdmin = async (req, res, next) => {
    try {
      if (!req.user || !await isAdmin(req.user))
        return res.status(403).json({ error: 'Admin access denied.' });
      next();
    } catch (error) { next(error); }
  };
  async function initialize() {
    await query(`CREATE TABLE IF NOT EXISTS zorvi_live_items (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL,
      sport TEXT NOT NULL DEFAULT '', league TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '', provider TEXT NOT NULL DEFAULT '',
      starts_at TIMESTAMPTZ, artwork TEXT, status TEXT NOT NULL DEFAULT 'scheduled',
      featured BOOLEAN NOT NULL DEFAULT FALSE, ppv BOOLEAN NOT NULL DEFAULT FALSE, enabled BOOLEAN NOT NULL DEFAULT TRUE,
      rights_cleared BOOLEAN NOT NULL DEFAULT FALSE,
      sources JSONB NOT NULL DEFAULT '[]'::jsonb, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    await query('ALTER TABLE zorvi_live_items ADD COLUMN IF NOT EXISTS ppv BOOLEAN NOT NULL DEFAULT FALSE');
    await query('CREATE INDEX IF NOT EXISTS zorvi_live_items_public ON zorvi_live_items(enabled, rights_cleared, starts_at)');
  }
  app.get('/api/live/catalog', noStore, asyncHandler(async (_req, res) => {
    const data = await query(`SELECT * FROM zorvi_live_items WHERE enabled = TRUE AND rights_cleared = TRUE
      AND (kind = 'channel' OR status <> 'ended' OR starts_at > NOW() - INTERVAL '1 day')
      ORDER BY featured DESC, CASE WHEN status='live' THEN 0 ELSE 1 END, starts_at ASC NULLS LAST, title ASC LIMIT 240`);
    res.json({ entries: data.rows.map(fromRow), updatedAt: new Date().toISOString() });
  }));
  app.get('/api/live/:id/sources', noStore, asyncHandler(async (req, res) => {
    if (!safeId(req.params.id)) return res.status(404).json({ error: 'Listing not found.' });
    const data = await query('SELECT * FROM zorvi_live_items WHERE id=$1 AND enabled=TRUE AND rights_cleared=TRUE', [req.params.id]);
    if (!data.rows.length) return res.status(404).json({ error: 'Listing unavailable.' });
    const row = data.rows[0];
    // Revalidate saved sources against the current domain allowlist.
    const sources = (Array.isArray(row.sources) ? row.sources : []).filter(s => TYPES.has(s.type) && cleanUrl(s.url, s.type));
    res.json({ entry: fromRow(row), sources });
  }));
  app.get('/api/admin/live/items', noStore, requireUser, requireAdmin, asyncHandler(async (_req, res) => {
    const data = await query('SELECT * FROM zorvi_live_items ORDER BY updated_at DESC LIMIT 500');
    res.json({ entries: data.rows.map(row => ({ ...fromRow(row), sources: row.sources })) });
  }));
  app.post('/api/admin/live/items', noStore, requireUser, requireAdmin, asyncHandler(async (req, res) => {
    let entry;
    try { entry = normalize(req.body); } catch (error) { return res.status(400).json({ error: error.message }); }
    const id = randomUUID();
    await query(`INSERT INTO zorvi_live_items (id,kind,title,sport,league,summary,provider,starts_at,artwork,status,featured,ppv,enabled,rights_cleared,sources)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [id, entry.kind, entry.title, entry.sport, entry.league, entry.summary, entry.provider, entry.startsAt,
        entry.artwork, entry.status, entry.featured, entry.ppv, entry.enabled, true, JSON.stringify(entry.sources)]);
    res.status(201).json({ id });
  }));
  app.put('/api/admin/live/items/:id', noStore, requireUser, requireAdmin, asyncHandler(async (req, res) => {
    if (!safeId(req.params.id)) return res.status(404).json({ error: 'Not found.' });
    let entry;
    try { entry = normalize(req.body); } catch (error) { return res.status(400).json({ error: error.message }); }
    const result = await query(`UPDATE zorvi_live_items SET kind=$2,title=$3,sport=$4,league=$5,summary=$6,
      provider=$7,starts_at=$8,artwork=$9,status=$10,featured=$11,ppv=$12,enabled=$13,rights_cleared=$14,
      sources=$15,updated_at=NOW() WHERE id=$1 RETURNING id`,
      [req.params.id, entry.kind, entry.title, entry.sport, entry.league, entry.summary, entry.provider,
        entry.startsAt, entry.artwork, entry.status, entry.featured, entry.ppv, entry.enabled, true, JSON.stringify(entry.sources)]);
    if (!result.rows.length) return res.status(404).json({ error: 'Not found.' });
    res.json({ id: req.params.id });
  }));
  app.delete('/api/admin/live/items/:id', noStore, requireUser, requireAdmin, asyncHandler(async (req, res) => {
    if (!safeId(req.params.id)) return res.status(404).json({ error: 'Not found.' });
    const result = await query('DELETE FROM zorvi_live_items WHERE id=$1 RETURNING id', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Not found.' });
    res.json({ deleted: true });
  }));
  return { initialize, _test: { normalize, cleanUrl } };
};
