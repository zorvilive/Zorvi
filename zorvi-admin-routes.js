'use strict';
/**
 * Zorvi administration (PostgreSQL deployment).
 * No new login. An existing authenticated session must match BOTH the exact
 * allowlisted account email and its immutable database user ID.
 * To configure: ZORVI_ADMIN_EMAIL and ZORVI_ADMIN_USER_ID on Render.
 * Never set or store an admin password here.
 */
const path = require('node:path');

module.exports = function installZorviAdmin({ app, query, requireUser, userFromRequest, asyncHandler, sendPage }) {
  if (!app || !query || !requireUser || !userFromRequest || !asyncHandler) {
    throw new Error('Zorvi admin requires the existing PostgreSQL app and session middleware');
  }
  const adminEmail = (process.env.ZORVI_ADMIN_EMAIL || '').trim().toLowerCase();
  const rawAdminId = (process.env.ZORVI_ADMIN_USER_ID || '').trim();
  const adminId = /^\d{1,15}$/.test(rawAdminId) ? Number(rawAdminId) : NaN;
  const configured = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail) && Number.isSafeInteger(adminId) && adminId > 0;
  const isAdmin = user => configured && Boolean(user) && Number(user.id) === adminId &&
    String(user.email).trim().toLowerCase() === adminEmail;
  const noCache = (_, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); };
  const requireAdmin = (req, res, next) => {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Access denied' });
    next();
  };

  async function initialize() {
    await query(`CREATE TABLE IF NOT EXISTS zorvi_announcement (
      singleton BOOLEAN PRIMARY KEY CHECK (singleton),
      message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 360)
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_user_activity (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      last_seen_at BIGINT NOT NULL
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_user_activity_recent
      ON zorvi_user_activity(last_seen_at DESC)`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_user_activity_daily (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day DATE NOT NULL,
      PRIMARY KEY(user_id, day)
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_user_activity_by_day ON zorvi_user_activity_daily(day)`);
    await query(`ALTER TABLE zorvi_watch_progress
      ADD COLUMN IF NOT EXISTS tracked_seconds DOUBLE PRECISION NOT NULL DEFAULT 0`);
    // Page dwell is deliberately separate from playback progress and Continue Watching.
    await query(`CREATE TABLE IF NOT EXISTS zorvi_watch_page_time (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
      media_id BIGINT NOT NULL,
      season_number INTEGER NOT NULL DEFAULT 0,
      episode_number INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL DEFAULT '',
      page_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
      last_seen_at BIGINT NOT NULL,
      PRIMARY KEY(user_id, media_type, media_id, season_number, episode_number)
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_page_time_user
      ON zorvi_watch_page_time(user_id)`);
    // Track every device/tab session independently. Keeping the account id on
    // every row attributes all sessions to the same signed-in account without
    // allowing a second device to overwrite the first.
    await query(`CREATE TABLE IF NOT EXISTS zorvi_watch_page_sessions (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL,
      media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
      media_id BIGINT NOT NULL,
      season_number INTEGER NOT NULL,
      episode_number INTEGER NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      last_ping_at BIGINT NOT NULL,
      credited_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
      PRIMARY KEY(user_id, session_id)
    )`);
    // Upgrade existing production tables in place: the old one-row-per-user
    // primary key must become (user_id, session_id). Existing rows are retained.
    // One DO statement keeps the transition atomic and safe to repeat at boot.
    await query(`DO $migration$
      DECLARE existing_key TEXT;
      BEGIN
        -- Serialize first-boot upgrades if multiple Render instances start together.
        PERFORM pg_advisory_xact_lock(hashtext('zorvi_watch_page_sessions_pk_migration'));
        SELECT conname INTO existing_key FROM pg_constraint
        WHERE conrelid = 'zorvi_watch_page_sessions'::regclass
          AND contype = 'p'
          AND pg_get_constraintdef(oid) = 'PRIMARY KEY (user_id)';
        IF existing_key IS NOT NULL THEN
          EXECUTE format('ALTER TABLE zorvi_watch_page_sessions DROP CONSTRAINT %I', existing_key);
          ALTER TABLE zorvi_watch_page_sessions
            ADD CONSTRAINT zorvi_watch_page_sessions_pkey
            PRIMARY KEY(user_id, session_id);
        END IF;
      END
    $migration$`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_watch_page_sessions_last_ping
      ON zorvi_watch_page_sessions(last_ping_at)`);
  }

  // A signed-in browser reports visibility once a minute, no IP addresses and
  // no third-party analytics. Guest activity is intentionally not counted.
  app.post('/api/activity/ping', noCache, requireUser, asyncHandler(async (req, res) => {
    const now = Date.now();
    await query(`INSERT INTO zorvi_user_activity(user_id,last_seen_at) VALUES($1,$2)
      ON CONFLICT(user_id) DO UPDATE SET last_seen_at=EXCLUDED.last_seen_at
      WHERE zorvi_user_activity.last_seen_at < $3`, [req.user.id, now, now - 45000]);
    await query(`INSERT INTO zorvi_user_activity_daily(user_id,day)
      VALUES($1, (now() AT TIME ZONE 'UTC')::date) ON CONFLICT DO NOTHING`, [req.user.id]);
    res.status(204).end();
  }));

  // Measures time spent on a VISIBLE Zorvi movie/episode watch page, not
  // whether a stream actually played. Elapsed time is calculated on the server,
  // never accepted from a browser-supplied number. Old playback tracking remains
  // untouched so Continue Watching can still use actual playback progress.
  app.post('/api/watch-page/ping', noCache, requireUser, asyncHandler(async (req, res) => {
    const body = req.body || {};
    const { action, session_id: sessionId, media_type: type, media_id: mediaId } = body;
    const season = type === 'tv' ? body.season_number : 0;
    const episode = type === 'tv' ? body.episode_number : 0;
    const valid = ['start','heartbeat','stop'].includes(action) &&
      typeof sessionId === 'string' &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(sessionId) &&
      ['movie','tv'].includes(type) && Number.isSafeInteger(mediaId) &&
      mediaId >= 1 && mediaId <= 9999999999 &&
      Number.isInteger(season) && Number.isInteger(episode) &&
      season >= 0 && season <= 999 && episode >= 0 && episode <= 9999 &&
      (type !== 'tv' || (season >= 1 && episode >= 1)) &&
      (body.title === undefined || typeof body.title === 'string');
    if (!valid) return res.status(400).json({ error: 'Invalid watch page session' });
    const now = Date.now();
    const title = (body.title || '').replaceAll('\u0000', '').trim().slice(0, 250) || 'Untitled';
    const values = [req.user.id, sessionId, type, mediaId, season, episode, now];
    if (action === 'start') {
      // Bound abandoned rows left by crashed browsers without touching active
      // sessions. Fresh starts are independent for every browser/device.
      await query(`DELETE FROM zorvi_watch_page_sessions
        WHERE last_ping_at < $1`, [now - 30 * 60 * 1000]);
      await query(`INSERT INTO zorvi_watch_page_sessions
        (user_id,session_id,media_type,media_id,season_number,episode_number,title,last_ping_at)
        VALUES($1,$2,$3,$4,$5,$6,$8,$7)
        ON CONFLICT(user_id,session_id) DO NOTHING`, [...values, title]);
      return res.status(204).end();
    }

    // A single PostgreSQL statement updates the right browser session AND
    // credits watch time atomically. Failure cannot advance last_ping_at while
    // silently losing the corresponding watch-time increment. The elapsed
    // credit remains capped at 30 seconds for suspended/background devices.
    const recorded = await query(`WITH measured AS (
      UPDATE zorvi_watch_page_sessions s SET
        credited_seconds=LEAST(30.0,GREATEST(0.0,($7-s.last_ping_at)/1000.0)),
        last_ping_at=$7
      WHERE s.user_id=$1 AND s.session_id=$2 AND s.media_type=$3 AND s.media_id=$4
        AND s.season_number=$5 AND s.episode_number=$6
      RETURNING s.credited_seconds, s.title
    ), credited AS (
      INSERT INTO zorvi_watch_page_time
        (user_id,media_type,media_id,season_number,episode_number,title,page_seconds,last_seen_at)
      SELECT $1,$3,$4,$5,$6,measured.title,measured.credited_seconds,$7
      FROM measured WHERE measured.credited_seconds > 0
      ON CONFLICT(user_id,media_type,media_id,season_number,episode_number)
      DO UPDATE SET page_seconds=zorvi_watch_page_time.page_seconds+EXCLUDED.page_seconds,
        title=EXCLUDED.title,last_seen_at=EXCLUDED.last_seen_at
      RETURNING 1
    ) SELECT (SELECT COUNT(*) FROM measured)::integer AS matched`, values);
    if (!Number(recorded.rows[0]?.matched)) {
      if (action === 'heartbeat') {
        // The client can recover after stale-session cleanup, a restart, or a
        // missed start; don't falsely acknowledge an unrecorded heartbeat.
        return res.status(409).json({ error: 'Watch session needs restarting', code: 'WATCH_SESSION_MISSING' });
      }
      return res.status(204).end(); // A repeated stop is harmless.
    }
    if (action === 'stop') {
      await query(`DELETE FROM zorvi_watch_page_sessions
        WHERE user_id=$1 AND session_id=$2`, [req.user.id,sessionId]);
    }
    return res.status(204).end();
  }));

  // Read-only, signed-in self-check. Lets a remote phone verify whether its
  // watch-page heartbeats are reaching the database, without sharing any
  // information about other viewers or exposing session identifiers.
  app.get('/api/watch-page/status', noCache, requireUser, asyncHandler(async (req, res) => {
    const now = Date.now();
    const [totals, sessions] = await Promise.all([
      query(`SELECT COALESCE(SUM(page_seconds),0) AS page_seconds,
        MAX(last_seen_at) AS last_credited_at
        FROM zorvi_watch_page_time WHERE user_id=$1`, [req.user.id]),
      query(`SELECT MAX(last_ping_at) AS last_heartbeat_at,
        COUNT(*) FILTER (WHERE last_ping_at >= $2)::integer AS active_sessions
        FROM zorvi_watch_page_sessions WHERE user_id=$1`, [req.user.id, now - 45000])
    ]);
    res.json({
      signed_in: true,
      page_seconds: Number(totals.rows[0]?.page_seconds || 0),
      last_credited_at: totals.rows[0]?.last_credited_at == null ? null : Number(totals.rows[0].last_credited_at),
      last_heartbeat_at: sessions.rows[0]?.last_heartbeat_at == null ? null : Number(sessions.rows[0].last_heartbeat_at),
      active_sessions: Number(sessions.rows[0]?.active_sessions || 0),
      as_of: now
    });
  }));

  app.get('/admin', noCache, asyncHandler(async (req, res) => {
    const user = await userFromRequest(req);
    if (!user) return res.redirect(302, '/login?return=%2Fadmin');
    if (!isAdmin(user)) return res.status(403).type('text/plain').send('Admin access denied');
    if (sendPage) return sendPage(res, 'zorvi-admin.html');
    return res.sendFile(path.join(__dirname, 'zorvi-admin.html'));
  }));

  app.get('/api/admin/me', noCache, requireUser, requireAdmin, (req, res) => {
    res.json({ admin: true });
  });

  app.get('/api/announcement', noCache, asyncHandler(async (req, res) => {
    const result = await query('SELECT message FROM zorvi_announcement WHERE singleton = TRUE');
    res.json({ message: result.rows[0]?.message || '' });
  }));

  app.put('/api/admin/announcement', noCache, requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 360 || message.includes('\u0000')) {
      return res.status(400).json({ error: 'Enter an announcement of 1–360 characters.' });
    }
    await query(`INSERT INTO zorvi_announcement (singleton, message) VALUES (TRUE, $1)
      ON CONFLICT (singleton) DO UPDATE SET message = EXCLUDED.message`, [message]);
    res.json({ message });
  }));

  app.delete('/api/admin/announcement', noCache, requireUser, requireAdmin, asyncHandler(async (req, res) => {
    await query('DELETE FROM zorvi_announcement WHERE singleton = TRUE');
    res.json({ message: '' });
  }));

  // An optional analytics query must not take down basic user counts or the
  // member directory. Report unavailable metrics instead of showing fake zeroes.
  async function optionalMetrics(label, sql, values, warnings) {
    try {
      const result = await query(sql, values);
      return result.rows;
    } catch (err) {
      console.error(`Zorvi admin analytics (${label}) unavailable:`, err.message);
      warnings.push(label);
      return null;
    }
  }

  app.get('/api/admin/overview', noCache, requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const now = Date.now();
    const lastFive = now - 5 * 60000;
    const warnings = [];

    // Required: registered members must load independently of activity and
    // watch-progress tables. If even this fails, return a real API error.
    const members = await query(`SELECT
      (SELECT COUNT(*)::integer FROM users) AS registered_users,
      (SELECT COUNT(*)::integer FROM users WHERE created_at >= $1) AS registrations_7d`,
    [now - 7 * 86400000]);

    const [activity, pageTime, completed, saved, daily, popular] = await Promise.all([
      optionalMetrics('activity', `SELECT
        (SELECT COUNT(*)::integer FROM zorvi_user_activity WHERE last_seen_at >= $1) AS active_users,
        (SELECT COUNT(*)::integer FROM zorvi_user_activity_daily
          WHERE day = (now() AT TIME ZONE 'UTC')::date) AS active_today`, [lastFive], warnings),
      optionalMetrics('watch_page_time', `SELECT
        COUNT(DISTINCT user_id)::integer AS page_viewers,
        COALESCE(SUM(page_seconds),0) AS page_seconds
        FROM zorvi_watch_page_time WHERE page_seconds > 0`, [], warnings),
      optionalMetrics('completed', `SELECT
        (SELECT COUNT(*)::integer FROM zorvi_watch_progress
          WHERE media_type='movie' AND completed=1) AS completed_movies,
        (SELECT COUNT(*)::integer FROM zorvi_watch_progress
          WHERE media_type='tv' AND completed=1) AS completed_episodes`, [], warnings),
      optionalMetrics('saved_titles', `SELECT COUNT(*)::integer AS saved_titles FROM watchlist`, [], warnings),
      optionalMetrics('daily_activity', `WITH days AS (
        SELECT ((now() AT TIME ZONE 'UTC')::date - offsets.n)::date AS day
        FROM generate_series(6, 0, -1) AS offsets(n)
      )
      SELECT d.day::text AS day,
        (SELECT COUNT(*)::integer FROM zorvi_user_activity_daily a WHERE a.day=d.day) AS active_users,
        (SELECT COUNT(*)::integer FROM users u WHERE
          (to_timestamp(u.created_at / 1000.0) AT TIME ZONE 'UTC')::date=d.day) AS new_users
      FROM days d ORDER BY d.day`, [], warnings),
      optionalMetrics('popular_watch_pages', `SELECT media_type, media_id, MAX(title) AS title,
        COUNT(DISTINCT user_id)::integer AS viewers,
        ROUND(SUM(page_seconds)::numeric,1) AS page_seconds
        FROM zorvi_watch_page_time WHERE page_seconds > 0
        GROUP BY media_type, media_id
        ORDER BY page_seconds DESC LIMIT 8`, [], warnings)
    ]);

    res.json({
      as_of: now,
      active_window_minutes: 5,
      counts: {
        ...members.rows[0],
        active_users: activity?.[0]?.active_users ?? null,
        active_today: activity?.[0]?.active_today ?? null,
        page_viewers: pageTime?.[0]?.page_viewers ?? null,
        page_seconds: pageTime?.[0]?.page_seconds ?? null,
        completed_movies: completed?.[0]?.completed_movies ?? null,
        completed_episodes: completed?.[0]?.completed_episodes ?? null,
        saved_titles: saved?.[0]?.saved_titles ?? null
      },
      daily: daily || [],
      popular: popular || [],
      unavailable: warnings
    });
  }));

  // Search the whole directory, not just the newest 100 accounts.
  // Protected by the same immutable admin identity check as every admin route.
  app.get('/api/admin/users', noCache, requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const limit = 40;
    const rawPage = Number(req.query.page);
    const page = Number.isSafeInteger(rawPage) ? Math.max(1, Math.min(100000, rawPage)) : 1;
    const offset = (page - 1) * limit;
    const searchClause = `($1 = '' OR POSITION(LOWER($1) IN LOWER(u.email)) > 0
      OR POSITION(LOWER($1) IN LOWER(COALESCE(p.display_name,''))) > 0
      OR POSITION($1 IN u.id::text) > 0)`;
    let rows, total, statsUnavailable = false;
    try {
      const count = await query(`SELECT COUNT(*)::integer AS total FROM users u
        LEFT JOIN zorvi_profile_settings p ON p.user_id=u.id
        WHERE ${searchClause}`, [search]);
      total = Number(count.rows[0]?.total) || 0;
      const result = await query(`SELECT u.id, u.email, u.created_at, a.last_seen_at,
        COALESCE(p.display_name, '') AS display_name,
        (SELECT MAX(s.last_ping_at) FROM zorvi_watch_page_sessions s WHERE s.user_id=u.id) AS watch_heartbeat_at,
        (SELECT MAX(w.last_seen_at) FROM zorvi_watch_page_time w WHERE w.user_id=u.id) AS watch_last_credited_at,
        COALESCE((SELECT ROUND(SUM(w.page_seconds)::numeric, 1) FROM zorvi_watch_page_time w
          WHERE w.user_id=u.id), 0) AS page_seconds
        FROM users u
        LEFT JOIN zorvi_profile_settings p ON p.user_id=u.id
        LEFT JOIN zorvi_user_activity a ON a.user_id=u.id
        WHERE ${searchClause}
        ORDER BY COALESCE(a.last_seen_at, u.created_at) DESC
        LIMIT $2 OFFSET $3`, [search, limit, offset]);
      rows = result.rows;
    } catch (err) {
      console.error('Zorvi admin optional user stats unavailable:', err.message);
      statsUnavailable = true;
      const fallback = `($1 = '' OR POSITION(LOWER($1) IN LOWER(email)) > 0
        OR POSITION($1 IN id::text) > 0)`;
      const count = await query(`SELECT COUNT(*)::integer AS total FROM users WHERE ${fallback}`, [search]);
      total = Number(count.rows[0]?.total) || 0;
      rows = (await query(`SELECT id,email,created_at FROM users WHERE ${fallback}
        ORDER BY created_at DESC LIMIT $2 OFFSET $3`, [search,limit,offset])).rows;
    }
    res.json({
      users: rows.map(row => ({
        id: String(row.id), email: row.email,
        display_name: row.display_name || '',
        watch_heartbeat_at: row.watch_heartbeat_at == null ? null : Number(row.watch_heartbeat_at),
        watch_last_credited_at: row.watch_last_credited_at == null ? null : Number(row.watch_last_credited_at),
        created_at: Number(row.created_at),
        last_seen_at: statsUnavailable ? null :
          (row.last_seen_at == null ? null : Number(row.last_seen_at)),
        page_seconds: statsUnavailable ? null : Number(row.page_seconds),
        stats_unavailable: statsUnavailable
      })),
      total, page, limit, pages: Math.max(1, Math.ceil(total / limit)),
      unavailable: statsUnavailable ? ['user_activity_details'] : []
    });
  }));

  // Show the admin navigation only to the same exact authorized account.
  app.get('/api/admin/nav', noCache, requireUser, (req, res) => {
    if (!isAdmin(req.user)) return res.status(204).end();
    res.json({ admin: true, url: '/admin' });
  });
  return { initialize, isAdmin };
};
