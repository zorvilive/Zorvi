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

  app.get('/api/admin/overview', noCache, requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const now = Date.now();
    const lastFive = now - 5 * 60000;
    const counts = await query(`SELECT
      (SELECT COUNT(*)::integer FROM users) AS registered_users,
      (SELECT COUNT(*)::integer FROM zorvi_user_activity WHERE last_seen_at >= $1) AS active_users,
      (SELECT COUNT(*)::integer FROM zorvi_user_activity_daily WHERE day = (now() AT TIME ZONE 'UTC')::date) AS active_today,
      (SELECT COUNT(*)::integer FROM users WHERE created_at >= $2) AS registrations_7d,
      (SELECT COUNT(DISTINCT user_id)::integer FROM zorvi_watch_progress WHERE tracked_seconds > 0) AS tracked_viewers,
      (SELECT COALESCE(SUM(tracked_seconds), 0) FROM zorvi_watch_progress) AS tracked_seconds,
      (SELECT COUNT(*)::integer FROM zorvi_watch_progress WHERE media_type='movie' AND completed=1) AS completed_movies,
      (SELECT COUNT(*)::integer FROM zorvi_watch_progress WHERE media_type='tv' AND completed=1) AS completed_episodes,
      (SELECT COUNT(*)::integer FROM watchlist) AS saved_titles`, [lastFive, now - 7 * 86400000]);
    const daily = await query(`WITH days AS (
      SELECT ((now() AT TIME ZONE 'UTC')::date - offsets.n)::date AS day
      FROM generate_series(6, 0, -1) AS offsets(n)
    )
    SELECT d.day::text AS day,
      (SELECT COUNT(*)::integer FROM zorvi_user_activity_daily a WHERE a.day=d.day) AS active_users,
      (SELECT COUNT(*)::integer FROM users u WHERE
         (to_timestamp(u.created_at / 1000.0) AT TIME ZONE 'UTC')::date=d.day) AS new_users
    FROM days d ORDER BY d.day`);
    const popular = await query(`SELECT media_type, media_id, title,
      COUNT(DISTINCT user_id)::integer AS viewers,
      ROUND(SUM(tracked_seconds)::numeric, 1) AS tracked_seconds
      FROM zorvi_watch_progress
      WHERE tracked_seconds > 0
      GROUP BY media_type,media_id,title
      ORDER BY tracked_seconds DESC LIMIT 8`);
    res.json({
      as_of: now,
      active_window_minutes: 5,
      counts: counts.rows[0],
      daily: daily.rows,
      popular: popular.rows
    });
  }));

  app.get('/api/admin/users', noCache, requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const result = await query(`SELECT u.id, u.email, u.created_at, a.last_seen_at,
      COALESCE(p.display_name, '') AS display_name,
      COALESCE((SELECT ROUND(SUM(w.tracked_seconds)::numeric, 1) FROM zorvi_watch_progress w
        WHERE w.user_id=u.id), 0) AS tracked_seconds
      FROM users u
      LEFT JOIN zorvi_profile_settings p ON p.user_id=u.id
      LEFT JOIN zorvi_user_activity a ON a.user_id=u.id
      ORDER BY COALESCE(a.last_seen_at, u.created_at) DESC
      LIMIT 100`);
    res.json({ users: result.rows.map(row => ({
      id: String(row.id),
      email: row.email,
      display_name: row.display_name,
      created_at: Number(row.created_at),
      last_seen_at: row.last_seen_at ? Number(row.last_seen_at) : null,
      tracked_seconds: Number(row.tracked_seconds)
    })) });
  }));

  // Show the admin navigation only to the same exact authorized account.
  app.get('/api/admin/nav', noCache, requireUser, (req, res) => {
    if (!isAdmin(req.user)) return res.status(204).end();
    res.json({ admin: true, url: '/admin' });
  });
  return { initialize, isAdmin };
};
