'use strict';
/* Anonymous, cookie-based Zorvi guest presence. No IP address, fingerprint,
 * credentials or raw device identifier is stored. Guests are not auth users. */
const crypto = require('node:crypto');

module.exports = function installGuestPresence({ app, query, transaction, userFromRequest,
  asyncHandler, production }) {
  const COOKIE = 'zorvi_gid';
  const COOKIE_AGE = 365 * 86400000;
  const cookieOptions = { httpOnly: true, secure: production, sameSite: 'strict', path: '/' };
  const allowedPages = new Set(['home','tv','friends','watch_party','profile','admin','live',
    'lists','music','help','security','account','browse','movie_detail','series_detail',
    'watch_movie','watch_series','other']);
  const hash = value => crypto.createHash('sha256').update(value).digest('hex');
  const tokenFromRequest = req =>
    /(?:^|;\s*)zorvi_gid=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1] || null;

  async function initialize() {
    await query(`CREATE TABLE IF NOT EXISTS zorvi_guests (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      tag TEXT NOT NULL UNIQUE,
      created_at BIGINT NOT NULL,
      last_seen_at BIGINT NOT NULL,
      last_page TEXT,
      last_device_label TEXT,
      last_media_title TEXT,
      last_media_type TEXT,
      last_media_id BIGINT,
      last_season_number INTEGER,
      last_episode_number INTEGER,
      last_playback_state TEXT,
      converted_user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
      converted_at BIGINT
    )`);
    await query(`ALTER TABLE zorvi_guests ADD COLUMN IF NOT EXISTS last_ui TEXT`);
    await query(`ALTER TABLE zorvi_guests ADD COLUMN IF NOT EXISTS ui_seen_at BIGINT`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_guest_ui_daily (
      guest_id TEXT NOT NULL REFERENCES zorvi_guests(id) ON DELETE CASCADE,
      day DATE NOT NULL, ui TEXT NOT NULL CHECK(ui IN ('zorvi','netflix','prime')),
      device TEXT NOT NULL, PRIMARY KEY(guest_id,day,ui,device)
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_guest_ui_day ON zorvi_guest_ui_daily(day)`);
    await query(`DELETE FROM zorvi_guest_ui_daily WHERE day < (now() AT TIME ZONE 'America/Los_Angeles')::date - 89`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_guests_unconverted_seen
      ON zorvi_guests(last_seen_at DESC) WHERE converted_user_id IS NULL`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_guests_converted_user
      ON zorvi_guests(converted_user_id) WHERE converted_user_id IS NOT NULL`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_guest_daily (
      guest_id TEXT NOT NULL REFERENCES zorvi_guests(id) ON DELETE CASCADE,
      day DATE NOT NULL,
      PRIMARY KEY(guest_id,day)
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_guest_daily_by_day ON zorvi_guest_daily(day)`);
    // Track independent Los Angeles calendar days without overwriting past UTC rows.
    await query(`CREATE TABLE IF NOT EXISTS zorvi_guest_pacific_daily (
      guest_id TEXT NOT NULL REFERENCES zorvi_guests(id) ON DELETE CASCADE,
      day DATE NOT NULL,
      PRIMARY KEY(guest_id,day)
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_guest_pacific_day_idx
      ON zorvi_guest_pacific_daily(day)`);
    await query(`INSERT INTO zorvi_guest_pacific_daily(guest_id,day)
      SELECT id,
        (to_timestamp(last_seen_at / 1000.0) AT TIME ZONE 'America/Los_Angeles')::date
      FROM zorvi_guests
      WHERE last_seen_at > 0 ON CONFLICT DO NOTHING`);
    // Anonymous watch-PAGE time is not playback time. It stays linked to the
    // guest tag until signup; we never invent a stream resume position.
    await query(`CREATE TABLE IF NOT EXISTS zorvi_guest_watch_page_time (
      guest_id TEXT NOT NULL REFERENCES zorvi_guests(id) ON DELETE CASCADE,
      media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
      media_id BIGINT NOT NULL,
      season_number INTEGER NOT NULL DEFAULT 0,
      episode_number INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL DEFAULT '',
      page_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
      last_seen_at BIGINT NOT NULL,
      PRIMARY KEY(guest_id,media_type,media_id,season_number,episode_number)
    )`);
    // Expire abandoned anonymous tags only after a full year of inactivity.
    // Every visit refreshes the cookie, so returning browsers keep their tag.
    await query(`DELETE FROM zorvi_guests
      WHERE converted_user_id IS NULL AND last_seen_at < $1`, [Date.now() - COOKIE_AGE]);
  }

  function deviceLabel(agent) {
    const ua = String(agent || '').toLowerCase().slice(0, 350);
    if (/aft[a-z0-9]*|fire[ -]?tv|silk\//.test(ua)) return 'Amazon Fire TV';
    if (/tizen|samsung.*tv/.test(ua)) return 'Samsung TV';
    if (/webos|lg[ -]?tv/.test(ua)) return 'LG TV';
    if (/roku|android tv|google tv|appletv|bravia/.test(ua)) return 'Smart TV';
    if (/ipad|tablet/.test(ua)) return 'Tablet';
    if (/iphone|ipod/.test(ua)) return 'iPhone';
    if (/android/.test(ua)) return 'Android';
    if (/windows/.test(ua)) return 'Windows PC';
    if (/macintosh/.test(ua)) return 'Mac';
    if (/linux/.test(ua)) return 'Linux';
    return 'Unknown device';
  }

  app.post('/api/guest/ping', asyncHandler(async (req, res) => {
    // A logged-in session must never create a second anonymous identity.
    if (await userFromRequest(req)) return res.status(204).end();
    const now = Date.now();
    const data = req.body || {};
    const ui=['zorvi','netflix','prime'].includes(data.ui)?data.ui:null;
    const page = allowedPages.has(data.page) ? data.page : 'other';
    const watching = ['watch_movie','watch_series'].includes(page);
    const mediaPage = watching || ['movie_detail','series_detail'].includes(page);
    const mediaType = mediaPage ? (['watch_movie','movie_detail'].includes(page) ? 'movie' : 'tv') : null;
    const mediaId = mediaPage && Number.isSafeInteger(data.media_id) &&
      data.media_id >= 1 && data.media_id <= 9999999999 ? data.media_id : null;
    const title = mediaPage && typeof data.title === 'string'
      ? data.title.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 160) || null : null;
    const season = mediaType === 'tv' && Number.isInteger(data.season_number) &&
      data.season_number >= 0 && data.season_number <= 999 ? data.season_number : null;
    const episode = mediaType === 'tv' && Number.isInteger(data.episode_number) &&
      data.episode_number >= 0 && data.episode_number <= 9999 ? data.episode_number : null;
    const playback = watching && ['unconfirmed','playing','paused','ended'].includes(data.playback_state)
      ? data.playback_state : watching ? 'unconfirmed' : mediaPage ? 'details' : null;
    const device = deviceLabel(req.get('user-agent'));
    let token = tokenFromRequest(req);
    const guest = await transaction(async client => {
      let row = null;
      if (token) {
        row = (await client.query(`SELECT id,tag,last_seen_at,last_page,last_media_type,
          last_media_id,last_season_number,last_episode_number FROM zorvi_guests
          WHERE token_hash=$1 AND converted_user_id IS NULL FOR UPDATE`, [hash(token)])).rows[0];
      }
      if (!row) {
        token = crypto.randomBytes(32).toString('hex');
        const id = crypto.randomBytes(16).toString('hex');
        const tag = 'Guest-' + id.slice(0, 8).toUpperCase();
        row = (await client.query(`INSERT INTO zorvi_guests
          (id,token_hash,tag,created_at,last_seen_at,last_page,last_device_label,
           last_media_title,last_media_type,last_media_id,last_season_number,last_episode_number,last_playback_state)
          VALUES($1,$2,$3,$4,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id,tag`,
        [id,hash(token),tag,now,page,device,title,mediaType,mediaId,season,episode,playback])).rows[0];
      } else {
        // Credit only consecutive visible pings on the SAME watch page.
        // Count at most 60 seconds per ping and reject long gaps and missing IDs.
        const elapsed = now - Number(row.last_seen_at);
        if (watching && mediaId && row.last_page === page &&
            row.last_media_type === mediaType && Number(row.last_media_id) === mediaId &&
            Number(row.last_season_number || 0) === Number(season || 0) &&
            Number(row.last_episode_number || 0) === Number(episode || 0) &&
            elapsed > 0 && elapsed <= 120000) {
          await client.query(`INSERT INTO zorvi_guest_watch_page_time
            (guest_id,media_type,media_id,season_number,episode_number,title,page_seconds,last_seen_at)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8)
            ON CONFLICT(guest_id,media_type,media_id,season_number,episode_number) DO UPDATE SET
              page_seconds=zorvi_guest_watch_page_time.page_seconds+EXCLUDED.page_seconds,
              last_seen_at=EXCLUDED.last_seen_at,
              title=EXCLUDED.title`,
          [row.id,mediaType,mediaId,season || 0,episode || 0,title || '',Math.min(elapsed / 1000,60),now]);
        }
        await client.query(`UPDATE zorvi_guests SET
          last_seen_at=$2,last_page=$3,last_device_label=$4,last_media_title=$5,
          last_media_type=$6,last_media_id=$7,last_season_number=$8,
          last_episode_number=$9,last_playback_state=$10
          WHERE id=$1 AND converted_user_id IS NULL`,
        [row.id,now,page,device,title,mediaType,mediaId,season,episode,playback]);
      }
      if(ui)await client.query(`UPDATE zorvi_guests SET last_ui=$2,ui_seen_at=$3 WHERE id=$1 AND converted_user_id IS NULL AND (ui_seen_at IS NULL OR ui_seen_at <= $3)`,[row.id,ui,now]);
      // Keep all three day records in the existing guest transaction.
      await client.query(`WITH ui_day AS (
        INSERT INTO zorvi_guest_ui_daily(guest_id,day,ui,device)
        SELECT $1::text,(now() AT TIME ZONE 'America/Los_Angeles')::date,$2::text,$3::text
        WHERE $2::text IS NOT NULL ON CONFLICT DO NOTHING
      ), utc_day AS (
        INSERT INTO zorvi_guest_daily(guest_id,day)
        VALUES($1::text,(now() AT TIME ZONE 'UTC')::date) ON CONFLICT DO NOTHING
      )
      INSERT INTO zorvi_guest_pacific_daily(guest_id,day)
        VALUES($1::text,(now() AT TIME ZONE 'America/Los_Angeles')::date) ON CONFLICT DO NOTHING`,
        [row.id,ui,device]);
      return row;
    });
    res.cookie(COOKIE, token, { ...cookieOptions, maxAge: COOKIE_AGE });
    res.set('Cache-Control', 'private, no-store');
    res.json({ type: 'guest', tag: guest.tag });
  }));

  async function mergeGuest(req, res, userId) {
    const token = tokenFromRequest(req);
    if (!token) return false;
    // A guest is converted exactly once. Converted activity is transferred to
    // the account before it disappears from unregistered-guest totals.
    const changed = await transaction(async client => {
      const row = (await client.query(`SELECT * FROM zorvi_guests
        WHERE token_hash=$1 AND converted_user_id IS NULL FOR UPDATE`, [hash(token)])).rows[0];
      if (!row) return false;
      await client.query(`INSERT INTO zorvi_user_activity_daily(user_id,day)
        SELECT $1, day FROM zorvi_guest_daily WHERE guest_id=$2
        ON CONFLICT DO NOTHING`, [userId,row.id]);
      await client.query(`INSERT INTO zorvi_user_activity_pacific_daily(user_id,day)
        SELECT $1, day FROM zorvi_guest_pacific_daily WHERE guest_id=$2
        ON CONFLICT DO NOTHING`, [userId,row.id]);
      await client.query(`INSERT INTO zorvi_watch_page_time
        (user_id,media_type,media_id,season_number,episode_number,title,page_seconds,last_seen_at)
        SELECT $1,media_type,media_id,season_number,episode_number,title,page_seconds,last_seen_at
        FROM zorvi_guest_watch_page_time WHERE guest_id=$2
        ON CONFLICT(user_id,media_type,media_id,season_number,episode_number) DO UPDATE SET
          page_seconds=zorvi_watch_page_time.page_seconds+EXCLUDED.page_seconds,
          last_seen_at=GREATEST(zorvi_watch_page_time.last_seen_at,EXCLUDED.last_seen_at),
          title=CASE WHEN zorvi_watch_page_time.last_seen_at < EXCLUDED.last_seen_at
            THEN EXCLUDED.title ELSE zorvi_watch_page_time.title END`, [userId,row.id]);
      await client.query(`INSERT INTO zorvi_user_activity
        (user_id,last_seen_at,last_page,last_device_label,last_media_title,last_media_type,
         last_media_id,last_season_number,last_episode_number,last_playback_state)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT(user_id) DO UPDATE SET
          last_seen_at=GREATEST(zorvi_user_activity.last_seen_at,EXCLUDED.last_seen_at),
          last_page=CASE WHEN zorvi_user_activity.last_seen_at < EXCLUDED.last_seen_at
            THEN EXCLUDED.last_page ELSE zorvi_user_activity.last_page END,
          last_device_label=CASE WHEN zorvi_user_activity.last_seen_at < EXCLUDED.last_seen_at
            THEN EXCLUDED.last_device_label ELSE zorvi_user_activity.last_device_label END,
          last_media_title=CASE WHEN zorvi_user_activity.last_seen_at < EXCLUDED.last_seen_at
            THEN EXCLUDED.last_media_title ELSE zorvi_user_activity.last_media_title END,
          last_media_type=CASE WHEN zorvi_user_activity.last_seen_at < EXCLUDED.last_seen_at
            THEN EXCLUDED.last_media_type ELSE zorvi_user_activity.last_media_type END,
          last_media_id=CASE WHEN zorvi_user_activity.last_seen_at < EXCLUDED.last_seen_at
            THEN EXCLUDED.last_media_id ELSE zorvi_user_activity.last_media_id END,
          last_season_number=CASE WHEN zorvi_user_activity.last_seen_at < EXCLUDED.last_seen_at
            THEN EXCLUDED.last_season_number ELSE zorvi_user_activity.last_season_number END,
          last_episode_number=CASE WHEN zorvi_user_activity.last_seen_at < EXCLUDED.last_seen_at
            THEN EXCLUDED.last_episode_number ELSE zorvi_user_activity.last_episode_number END,
          last_playback_state=CASE WHEN zorvi_user_activity.last_seen_at < EXCLUDED.last_seen_at
            THEN EXCLUDED.last_playback_state ELSE zorvi_user_activity.last_playback_state END`,
        [userId,row.last_seen_at,row.last_page,row.last_device_label,row.last_media_title,
          row.last_media_type,row.last_media_id,row.last_season_number,row.last_episode_number,row.last_playback_state]);
      if(['zorvi','netflix','prime'].includes(row.last_ui)&&row.ui_seen_at!=null)await client.query(`UPDATE zorvi_user_activity SET last_ui=$2,ui_seen_at=$3 WHERE user_id=$1 AND (ui_seen_at IS NULL OR ui_seen_at <= $3)`,[userId,row.last_ui,row.ui_seen_at]);
      await client.query(`UPDATE zorvi_guests SET converted_user_id=$2,converted_at=$3
        WHERE id=$1 AND converted_user_id IS NULL`, [row.id,userId,Date.now()]);
      return true;
    });
    // Stale guest cookies also get cleared, preventing repeat conversion checks.
    res.clearCookie(COOKIE, cookieOptions);
    return changed;
  }

  // Resolve or issue the existing privacy-preserving guest tag for a real user
  // report. Reports work even if this browser has not sent a presence heartbeat.
  // The raw cookie remains HttpOnly; neither IP nor browser fingerprint is stored.
  async function ensureGuest(req, res) {
    const existingToken = tokenFromRequest(req);
    if (existingToken) {
      const found = await query(`SELECT id FROM zorvi_guests
        WHERE token_hash=$1 AND converted_user_id IS NULL LIMIT 1`, [hash(existingToken)]);
      if (found.rowCount) return found.rows[0].id;
    }
    const token = crypto.randomBytes(32).toString('hex');
    const id = crypto.randomBytes(16).toString('hex');
    const now = Date.now();
    await query(`INSERT INTO zorvi_guests
      (id,token_hash,tag,created_at,last_seen_at,last_page,last_device_label)
      VALUES($1,$2,$3,$4,$4,'help',$5)`,
      [id,hash(token),'Guest-'+id.slice(0,8).toUpperCase(),now,deviceLabel(req.get('user-agent'))]);
    res.cookie(COOKIE, token, { ...cookieOptions, maxAge: COOKIE_AGE });
    return id;
  }

  // If conversion temporarily failed during login (e.g. a transient DB
  // problem), retry it during the next authenticated presence heartbeat.
  // This avoids leaving both the account and guest counted indefinitely.
  app.use('/api/activity/ping', async (req, res, next) => {
    if (!tokenFromRequest(req)) return next();
    try {
      const user = await userFromRequest(req);
      if (user) await mergeGuest(req, res, user.id);
    } catch (error) {
      console.error('Guest conversion heartbeat retry failed:', error.message);
    }
    next();
  });

  return { initialize, mergeGuest, ensureGuest };
};
