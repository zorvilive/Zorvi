'use strict';
/**
 * Zorvi administration (PostgreSQL deployment).
 * No new login. An existing authenticated session must match BOTH the exact
 * allowlisted account email and its immutable database user ID.
 * To configure: ZORVI_ADMIN_EMAIL and ZORVI_ADMIN_USER_ID on Render.
 * Never set or store an admin password here.
 */
const path = require('node:path');

module.exports = function installZorviAdmin({ app, query, requireUser, userFromRequest, asyncHandler, sendPage, clientHealthLimiter, adminStepUp = async()=>true }) {
  if (!app || !query || !requireUser || !userFromRequest || !asyncHandler) {
    throw new Error('Zorvi admin requires the existing PostgreSQL app and session middleware');
  }
  const adminEmail = (process.env.ZORVI_ADMIN_EMAIL || '').trim().toLowerCase();
  const rawAdminId = (process.env.ZORVI_ADMIN_USER_ID || '').trim();
  const adminId = /^\d{1,15}$/.test(rawAdminId) ? Number(rawAdminId) : NaN;
  const configured = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail) && Number.isSafeInteger(adminId) && adminId > 0;
  // The environment allowlist remains the permanent owner identity. Admin grants
  // cannot create an owner or bypass an unconfigured owner allowlist.
  const isOwner = user => configured && Boolean(user) && Number(user.id) === adminId &&
    String(user.email).trim().toLowerCase() === adminEmail;
  async function isRoleAdmin(user) {
    if (!user || !configured) return false;
    if (isOwner(user)) return true;
    const granted = await query('SELECT 1 FROM zorvi_admin_grants WHERE user_id=$1', [user.id]);
    return granted.rowCount > 0;
  }
  async function isAdmin(user){return await isRoleAdmin(user)&&await adminStepUp(user);}
  const noCache = (_, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); };
  const requireAdmin = async (req, res, next) => {
    try {
      req.isOwner = isOwner(req.user);
      if (!await isAdmin(req.user)) return res.status(403).json({ error: 'Access denied' });
      next();
    } catch (error) { next(error); }
  };
  const requireOwner = (req, res, next) => {
    if (!isOwner(req.user)) return res.status(403).json({ error: 'Only the account owner can manage roles or delete users.' });
    next();
  };
  const accountId = raw => (/^[1-9]\d{0,14}$/.test(String(raw || '')) ? String(raw) : null);
  const accountStamp = raw => String(raw || '').trim().toLowerCase();
  // The server derives a broad device label from the request's User-Agent.
  // User-Agent can be missing or spoofed, so this is an estimate, not a hardware ID.
  // We intentionally do NOT store raw User-Agent strings, IPs, fingerprints or serials.
  function classifyDevice(agent, page, referrer) {
    const ua = String(agent || '').slice(0, 512).toLowerCase();
    if (/aft[a-z0-9]*|fire[ -]?tv|amazonwebappplatform|silk\//.test(ua))
      return { key: 'fire_tv', label: 'Amazon Fire TV' };
    // The existing Zorvi Fire TV APK opens /tv?app=firetv. Its own WebView
    // may omit the Amazon identifier from User-Agent, so honor that TV-mode
    // signal only for Android browsers. It's a hint, never authentication.
    if (page === 'tv' && /android/.test(ua) &&
        /[?&]app=firetv(?:&|$)/i.test(String(referrer || '').slice(0, 500)))
      return { key: 'fire_tv', label: 'Amazon Fire TV (app mode)' };
    if (/tizen|smart-tv|smarttv|samsung.*tv/.test(ua))
      return { key: 'samsung_tv', label: 'Samsung Smart TV' };
    if (/web0s|webos|netcast|lg[ -]?tv/.test(ua))
      return { key: 'lg_tv', label: 'LG Smart TV' };
    if (/roku|googletv|google tv|android tv|bravia|hbbtv|appletv|apple tv|viera|tvbrowser|chromecast/.test(ua))
      return { key: 'other_tv', label: 'Smart TV / TV device' };
    // Fire OS WebView sometimes exposes only a generic Android UA. In that case
    // TV mode is a useful clue, but can't conclusively identify hardware.
    if (page === 'tv' && /android/.test(ua) && !/mobile/.test(ua))
      return { key: 'probable_tv', label: 'TV device (estimated)' };
    if (/ipad|tablet|kindle/.test(ua))
      return { key: 'tablet', label: 'Tablet' };
    if (/iphone|ipod/.test(ua))
      return { key: 'ios_phone', label: 'iPhone' };
    if (/android/.test(ua))
      return { key: 'android_phone', label: 'Android phone / tablet' };
    if (/cros/.test(ua))
      return { key: 'chromeos_pc', label: 'Chromebook / laptop' };
    if (/windows/.test(ua))
      return { key: 'windows_pc', label: 'Windows PC / laptop' };
    if (/macintosh|mac os/.test(ua))
      return { key: 'mac_pc', label: 'Mac computer / laptop' };
    if (/linux|x11/.test(ua))
      return { key: 'linux_pc', label: 'Linux PC / laptop' };
    return { key: 'unknown', label: 'Unknown device' };
  }

  const audit = async (actor, action, targetId, detail = '') => query(
    `INSERT INTO zorvi_admin_audit(actor_id,actor_email,action,target_id,detail,at_ms)
     VALUES($1,$2,$3,$4,$5,$6)`,
    [actor.id, actor.email, action, String(targetId), detail.slice(0,200), Date.now()]);

  async function initialize() {
    await query(`CREATE TABLE IF NOT EXISTS zorvi_client_health_daily (
      day DATE NOT NULL, device TEXT NOT NULL, kind TEXT NOT NULL, outcome TEXT NOT NULL,
      count BIGINT NOT NULL DEFAULT 0, duration_ms BIGINT NOT NULL DEFAULT 0,
      retries BIGINT NOT NULL DEFAULT 0, PRIMARY KEY(day,device,kind,outcome)
    )`);
    await query(`DELETE FROM zorvi_client_health_daily WHERE day < (now() AT TIME ZONE 'America/Los_Angeles')::date - 29`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_admin_grants (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      granted_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      granted_at BIGINT NOT NULL
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_admin_audit (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_id TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      at_ms BIGINT NOT NULL
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_admin_audit_recent
      ON zorvi_admin_audit(at_ms DESC)`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_announcement (
      singleton BOOLEAN PRIMARY KEY CHECK (singleton),
      message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 360)
    )`);
    await query(`ALTER TABLE zorvi_announcement ADD COLUMN IF NOT EXISTS revision BIGINT NOT NULL DEFAULT 0`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_user_activity (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      last_seen_at BIGINT NOT NULL
    )`);
    // Existing accounts retain their timestamps. This optional field records
    // only a broad page category to help diagnose false 'offline' reports.
    await query(`ALTER TABLE zorvi_user_activity
      ADD COLUMN IF NOT EXISTS last_page TEXT`);
    await query(`ALTER TABLE zorvi_user_activity
      ADD COLUMN IF NOT EXISTS last_device_label TEXT`);
    await query(`ALTER TABLE zorvi_user_activity ADD COLUMN IF NOT EXISTS last_media_title TEXT`);
    await query(`ALTER TABLE zorvi_user_activity ADD COLUMN IF NOT EXISTS last_media_type TEXT`);
    await query(`ALTER TABLE zorvi_user_activity ADD COLUMN IF NOT EXISTS last_media_id BIGINT`);
    await query(`ALTER TABLE zorvi_user_activity ADD COLUMN IF NOT EXISTS last_season_number INTEGER`);
    await query(`ALTER TABLE zorvi_user_activity ADD COLUMN IF NOT EXISTS last_episode_number INTEGER`);
    await query(`ALTER TABLE zorvi_user_activity ADD COLUMN IF NOT EXISTS last_playback_state TEXT`);
    await query(`ALTER TABLE zorvi_user_activity ADD COLUMN IF NOT EXISTS last_ui TEXT`);
    await query(`ALTER TABLE zorvi_user_activity ADD COLUMN IF NOT EXISTS ui_seen_at BIGINT`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_member_ui_daily (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day DATE NOT NULL, ui TEXT NOT NULL CHECK(ui IN ('zorvi','netflix','prime')),
      device TEXT NOT NULL, PRIMARY KEY(user_id,day,ui,device)
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_member_ui_day ON zorvi_member_ui_daily(day)`);
    await query(`DELETE FROM zorvi_member_ui_daily WHERE day < (now() AT TIME ZONE 'America/Los_Angeles')::date - 89`);
    // Per-type presence supports multiple kinds of devices concurrently.
    // It records a coarse type (e.g. Fire TV, Windows PC, iPhone), not a
    // trackable browser/device identifier; same-kind devices are grouped.
    await query(`CREATE TABLE IF NOT EXISTS zorvi_user_device_presence (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      device_key TEXT NOT NULL,
      device_label TEXT NOT NULL,
      last_page TEXT,
      last_seen_at BIGINT NOT NULL,
      PRIMARY KEY (user_id,device_key)
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_user_devices_recent
      ON zorvi_user_device_presence(user_id,last_seen_at DESC)`);

    await query(`CREATE INDEX IF NOT EXISTS zorvi_user_activity_recent
      ON zorvi_user_activity(last_seen_at DESC)`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_user_activity_daily (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day DATE NOT NULL,
      PRIMARY KEY(user_id, day)
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_user_activity_by_day ON zorvi_user_activity_daily(day)`);
    // Pacific reporting is separate from legacy UTC-day records. Those rows
    // contain no individual event times, so relabeling them would misstate history.
    await query(`CREATE TABLE IF NOT EXISTS zorvi_user_activity_pacific_daily (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      day DATE NOT NULL,
      PRIMARY KEY(user_id,day)
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_user_activity_pacific_day_idx
      ON zorvi_user_activity_pacific_daily(day)`);
    // Backfill safely from exact latest-seen instants, not guessed UTC-day boundaries.
    await query(`INSERT INTO zorvi_user_activity_pacific_daily(user_id,day)
      SELECT user_id,
        (to_timestamp(last_seen_at / 1000.0) AT TIME ZONE 'America/Los_Angeles')::date
      FROM zorvi_user_activity
      WHERE last_seen_at > 0 ON CONFLICT DO NOTHING`);
    await query(`INSERT INTO zorvi_user_activity_pacific_daily(user_id,day)
      SELECT converted_user_id,
        (to_timestamp(last_seen_at / 1000.0) AT TIME ZONE 'America/Los_Angeles')::date
      FROM zorvi_guests
      WHERE converted_user_id IS NOT NULL AND last_seen_at > 0
      ON CONFLICT DO NOTHING`);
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
await query(`CREATE TABLE IF NOT EXISTS zorvi_title_requests (
  id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
  user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('movie','tv','feature')),
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 140),
  release_year SMALLINT CHECK (release_year BETWEEN 1888 AND 2100),
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 350),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','planned','added','declined')),
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  handled_by BIGINT REFERENCES users(id) ON DELETE SET NULL
)`);
// Add Feature as a third request kind. Preserve existing requests and statuses.
 await query(`ALTER TABLE zorvi_title_requests
   DROP CONSTRAINT IF EXISTS zorvi_title_requests_media_type_check`);
 await query(`DO $feature_request_type$
   BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'zorvi_title_requests'::regclass
         AND conname = 'zorvi_title_requests_kind_check'
     ) THEN
       ALTER TABLE zorvi_title_requests
         ADD CONSTRAINT zorvi_title_requests_kind_check
         CHECK (media_type IN ('movie','tv','feature'));
     END IF;
   END;
 $feature_request_type$`);
 await query(`CREATE INDEX IF NOT EXISTS zorvi_title_requests_queue
  ON zorvi_title_requests(status,created_at DESC,id DESC)`);
await query(`CREATE INDEX IF NOT EXISTS zorvi_title_requests_user_recent
  ON zorvi_title_requests(user_id,created_at DESC)`);
    // One in-site alert per request, even when an admin toggles its status
    // multiple times or two admin sessions submit 'added' concurrently.
    await query(`CREATE TABLE IF NOT EXISTS zorvi_title_request_notices (
      request_id BIGINT PRIMARY KEY REFERENCES zorvi_title_requests(id) ON DELETE CASCADE,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      seen_at BIGINT
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_request_notices_by_user
      ON zorvi_title_request_notices(user_id,created_at DESC)`);
  }

  // Authenticated suggestions only. Requester identity comes from the session,
  // never from the JSON body. Per-account limits and duplicate detection reduce spam.
  app.post('/api/title-requests', noCache, requireUser, asyncHandler(async (req, res) => {
    const body=req.body || {};
    const title=typeof body.title==='string' ? body.title.replace(/[\u0000-\u001f\u007f]/g,' ').trim().replace(/\s+/g,' ') : '';
    const mediaType=body.media_type;
    const year=body.release_year===null || body.release_year===undefined || body.release_year==='' ? null : body.release_year;
    const note=typeof body.note==='string' ? body.note.trim() : '';
    if (!['movie','tv','feature'].includes(mediaType) || title.length<2 || title.length>140 ||
        !/\S/.test(title) || typeof body.note!=='string' && body.note!==undefined || note.length>350 ||
        (year!==null && (mediaType==='feature' || !Number.isInteger(year)||year<1888||year>2100))) {
      return res.status(400).json({error:'Enter a movie, series, or feature request. Release year applies only to movies and series.'});
    }
    // A serializable per-user transaction lock is not needed for ordinary low-volume
    // use; this conditional insert reduces duplicate submissions and rapid repeats.
    const now=Date.now();
    const result=await query(`INSERT INTO zorvi_title_requests
      (user_id,media_type,title,release_year,note,created_at,updated_at)
      SELECT $1,$2,$3,$4,$5,$6,$6
      WHERE (SELECT COUNT(*) FROM zorvi_title_requests
        WHERE user_id=$1 AND created_at>$7) < 5
        AND NOT EXISTS (
          SELECT 1 FROM zorvi_title_requests
          WHERE user_id=$1 AND media_type=$2 AND lower(title)=lower($3)
            AND status IN ('pending','planned')
        )
      RETURNING id,status,created_at`,
      [req.user.id,mediaType,title,year,note,now,now-24*60*60*1000]);
    if(!result.rowCount) return res.status(409).json({
      error:'This request is already in your queue, or you have reached five requests in 24 hours.'
    });
    return res.status(201).json({ok:true,request:{id:String(result.rows[0].id),status:'pending'}});
  }));

  app.get('/api/admin/title-requests', noCache, requireUser, requireAdmin, asyncHandler(async (req,res)=>{
    if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(req.hostname.toLowerCase()) && req.query.summary==='1'){
      const counts=await query('SELECT status,COUNT(*)::integer AS count FROM zorvi_title_requests GROUP BY status');
      const summary={pending:0,planned:0,added:0,declined:0};
      for(const row of counts.rows||[]) if(Object.prototype.hasOwnProperty.call(summary,row.status)) summary[row.status]=Number(row.count)||0;
      return res.json({counts:summary});
    }
    const allowed=['pending','planned','added','declined','all'];
    const status=typeof req.query.status==='string' && allowed.includes(req.query.status) ? req.query.status : 'pending';
    const page=Math.min(10000,Math.max(1,Number.parseInt(String(req.query.page||'1'),10)||1));
    const limit=20;
    const where=status==='all'?'':'WHERE r.status=$1';
    const params=status==='all'?[]:[status];
    const [counts,total,entries]=await Promise.all([
      query(`SELECT status,COUNT(*)::integer AS count FROM zorvi_title_requests GROUP BY status`),
      query(`SELECT COUNT(*)::integer AS count FROM zorvi_title_requests r ${where}`,params),
      query(`SELECT r.id,r.media_type,r.title,r.release_year,r.note,r.status,
        r.created_at,r.updated_at,u.email AS requester_email
        FROM zorvi_title_requests r LEFT JOIN users u ON u.id=r.user_id
        ${where} ORDER BY r.created_at DESC,r.id DESC
        LIMIT ${limit} OFFSET $${params.length+1}`,[...params,(page-1)*limit])
    ]);
    const summary={pending:0,planned:0,added:0,declined:0};
    for(const row of counts.rows||[]) if(Object.prototype.hasOwnProperty.call(summary,row.status)) summary[row.status]=Number(row.count)||0;
    const totalCount=Number(total.rows[0]?.count||0);
    return res.json({requests:entries.rows.map(row=>({
      id:String(row.id),media_type:row.media_type,title:row.title,
      release_year:row.release_year==null?null:Number(row.release_year),
      note:row.note||'',status:row.status,requester_email:row.requester_email||null,
      created_at:Number(row.created_at),updated_at:Number(row.updated_at)
    })),counts:summary,total:totalCount,page,pages:Math.max(1,Math.ceil(totalCount/limit))});
  }));

  app.patch('/api/admin/title-requests/:id', noCache, requireUser, requireAdmin, asyncHandler(async (req,res)=>{
    const id=accountId(req.params.id);
    const status=req.body?.status;
    if(!id || !['pending','planned','added','declined'].includes(status))
      return res.status(400).json({error:'Choose a valid request and status.'});
    // One atomic statement updates the request and inserts the notification.
    // If either operation fails, neither is committed. The request_id primary
    // key makes delivery once-only, even if 'added' is selected repeatedly.
    const result=await query(`WITH updated AS (
      UPDATE zorvi_title_requests
        SET status=$2,updated_at=$3,handled_by=$4 WHERE id=$1
        RETURNING id,status,user_id
    ), notified AS (
      INSERT INTO zorvi_title_request_notices(request_id,user_id,created_at)
        SELECT id,user_id,$3 FROM updated
        WHERE status='added' AND user_id IS NOT NULL
        ON CONFLICT(request_id) DO NOTHING
        RETURNING request_id
    ) SELECT updated.id,updated.status,
        EXISTS(SELECT 1 FROM notified) AS requester_notified
      FROM updated`,[id,status,Date.now(),req.user.id]);
    if(!result.rowCount) return res.status(404).json({error:'Request not found.'});
    await audit(req.user,'title_request_status',id,status);
    return res.json({ok:true,id:String(result.rows[0].id),status:result.rows[0].status,
      requester_notified:result.rows[0].requester_notified===true});
  }));

  // A signed-in browser reports visibility once a minute, no IP addresses and
  // no third-party analytics. Guest activity is intentionally not counted.
  app.post('/api/activity/ping', noCache, requireUser, asyncHandler(async (req, res) => {
    const now = Date.now();
    // Never store arbitrary URLs, query parameters or user-supplied page text.
    const allowedPages = new Set(['home','tv','friends','watch_party','profile','admin',
      'live','lists','music','help','security','account','browse',
      'movie_detail','series_detail','watch_movie','watch_series','other']);
    const page = typeof req.body?.page === 'string' && allowedPages.has(req.body.page)
      ? req.body.page : null;
    const device = classifyDevice(req.get('user-agent'), page, req.get('referer'));
    const ui=['zorvi','netflix','prime'].includes(req.body?.ui) ? req.body.ui : null;
    const mediaPage = ['movie_detail','series_detail','watch_movie','watch_series'].includes(page);
    const mediaType = mediaPage ? ((page === 'movie_detail' || page === 'watch_movie') ? 'movie' : 'tv') : null;
    // Store only the selected title for admin viewing, never an arbitrary URL or search term.
    // Text is rendered with textContent by the admin UI.
    const title = mediaPage && typeof req.body?.title === 'string'
      ? req.body.title.replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 160) || null : null;
    const mediaId = mediaPage && Number.isSafeInteger(req.body?.media_id) &&
      req.body.media_id > 0 && req.body.media_id <= 9999999999 ? req.body.media_id : null;
    const watchPage = page === 'watch_movie' || page === 'watch_series';
    const playbackState = watchPage && ['unconfirmed','playing','paused','ended'].includes(req.body?.playback_state)
      ? req.body.playback_state : (watchPage ? 'unconfirmed' : mediaPage ? 'details' : null);
    const season = mediaType === 'tv' && Number.isInteger(req.body?.season_number) &&
      req.body.season_number >= 0 && req.body.season_number <= 999 ? req.body.season_number : null;
    const episode = mediaType === 'tv' && Number.isInteger(req.body?.episode_number) &&
      req.body.episode_number >= 0 && req.body.episode_number <= 9999 ? req.body.episode_number : null;
    await query(`INSERT INTO zorvi_user_activity
      (user_id,last_seen_at,last_page,last_device_label,last_media_title,last_media_type,
       last_media_id,last_season_number,last_episode_number,last_playback_state,last_ui,ui_seen_at)
      VALUES($1,$2::bigint,$3,$4,$5,$6,$7,$8,$9,$10,$11::text,$12::bigint)
      ON CONFLICT(user_id) DO UPDATE SET
        last_seen_at=EXCLUDED.last_seen_at,
        last_page=EXCLUDED.last_page,
        last_device_label=EXCLUDED.last_device_label,
        last_media_title=EXCLUDED.last_media_title,
        last_media_type=EXCLUDED.last_media_type,
        last_media_id=EXCLUDED.last_media_id,
        last_season_number=EXCLUDED.last_season_number,
        last_episode_number=EXCLUDED.last_episode_number,
        last_playback_state=EXCLUDED.last_playback_state,
        last_ui=COALESCE(EXCLUDED.last_ui,zorvi_user_activity.last_ui),
        ui_seen_at=COALESCE(EXCLUDED.ui_seen_at,zorvi_user_activity.ui_seen_at)
      WHERE zorvi_user_activity.last_seen_at <= EXCLUDED.last_seen_at`,
      [req.user.id, now, page, device.label,title,mediaType,mediaId,season,episode,playbackState,ui,ui?now:null]);
    await query(`INSERT INTO zorvi_user_device_presence
      (user_id,device_key,device_label,last_page,last_seen_at)
      VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(user_id,device_key) DO UPDATE SET
        device_label=EXCLUDED.device_label,
        last_page=COALESCE(EXCLUDED.last_page,zorvi_user_device_presence.last_page),
        last_seen_at=GREATEST(zorvi_user_device_presence.last_seen_at,EXCLUDED.last_seen_at)`,
      [req.user.id,device.key,device.label,page,now]);
    // Batch independent daily presence records into one database round trip.
    await query(`WITH ui_day AS (
      INSERT INTO zorvi_member_ui_daily(user_id,day,ui,device)
      SELECT $1::bigint,(now() AT TIME ZONE 'America/Los_Angeles')::date,$2::text,$3::text
      WHERE $2::text IS NOT NULL ON CONFLICT DO NOTHING
    ), utc_day AS (
      INSERT INTO zorvi_user_activity_daily(user_id,day)
      VALUES($1::bigint,(now() AT TIME ZONE 'UTC')::date) ON CONFLICT DO NOTHING
    )
    INSERT INTO zorvi_user_activity_pacific_daily(user_id,day)
      VALUES($1::bigint,(now() AT TIME ZONE 'America/Los_Angeles')::date) ON CONFLICT DO NOTHING`,
      [req.user.id,ui,device.key]);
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
    if (!await isAdmin(user)) {
      if(await isRoleAdmin(user))return res.redirect(302,'/profile/security');
      return res.status(403).type('text/plain').send('Admin access denied');
    }
    if (sendPage) return sendPage(res, 'zorvi-admin.html');
    return res.sendFile(path.join(__dirname, 'zorvi-admin.html'));
  }));

  app.get('/api/admin/me', noCache, requireUser, requireAdmin, (req, res) => {
    res.json({ admin: true, owner: Boolean(req.isOwner), role: req.isOwner ? 'owner' : 'admin' });
  });

  app.get('/api/announcement', noCache, asyncHandler(async (req, res) => {
    const result = await query('SELECT message, revision FROM zorvi_announcement WHERE singleton = TRUE');
    res.json({ message: result.rows[0]?.message || '', revision: String(result.rows[0]?.revision ?? '0') });
  }));

  app.put('/api/admin/announcement', noCache, requireUser, requireAdmin, requireOwner, asyncHandler(async (req, res) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 360 || message.includes('\u0000')) {
      return res.status(400).json({ error: 'Enter an announcement of 1–360 characters.' });
    }
    const changed = await query(`INSERT INTO zorvi_announcement (singleton, message, revision)
      VALUES (TRUE, $1, $2)
      ON CONFLICT (singleton) DO UPDATE SET
        message = EXCLUDED.message,
        revision = GREATEST(zorvi_announcement.revision + 1, EXCLUDED.revision)
      RETURNING revision`, [message, Date.now()]);
    res.json({ message, revision: String(changed.rows[0]?.revision ?? '0') });
  }));

  app.delete('/api/admin/announcement', noCache, requireUser, requireAdmin, requireOwner, asyncHandler(async (req, res) => {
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

  // Anonymous aggregate only; fixed categories and bounded numbers, no raw error strings.
  app.post('/api/client-health',noCache,clientHealthLimiter||((req,res,next)=>next()),asyncHandler(async(req,res)=>{
    const v=req.body||{},kind=v.kind,device=v.device;
    if(!['startup','script_error','promise_error'].includes(kind)||!['tv','mobile','desktop'].includes(device))return res.status(400).json({error:'Invalid health metric'});
    const startup=kind==='startup',outcome=startup?v.outcome:'error';
    if(startup&&(!['ready','setup','watchdog','connection'].includes(outcome)||!Number.isSafeInteger(v.duration_ms)||v.duration_ms<0||v.duration_ms>120000))return res.status(400).json({error:'Invalid startup metric'});
    await query(`INSERT INTO zorvi_client_health_daily(day,device,kind,outcome,count,duration_ms,retries)
      VALUES((now() AT TIME ZONE 'America/Los_Angeles')::date,$1,$2,$3,1,$4,$5)
      ON CONFLICT(day,device,kind,outcome) DO UPDATE SET count=zorvi_client_health_daily.count+1,
        duration_ms=zorvi_client_health_daily.duration_ms+EXCLUDED.duration_ms,
        retries=zorvi_client_health_daily.retries+EXCLUDED.retries`,[device,kind,outcome,startup?v.duration_ms:0,startup&&v.recovered===true?1:0]);
    res.status(204).end();
  }));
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

    const [activity, pageTime, completed, saved, daily, popular, guests, appearances] = await Promise.all([
      optionalMetrics('activity', `SELECT
        (SELECT COUNT(*)::integer FROM zorvi_user_activity WHERE last_seen_at >= $1) AS active_users,
        (SELECT COUNT(*)::integer FROM zorvi_user_activity_pacific_daily
          WHERE day = (now() AT TIME ZONE 'America/Los_Angeles')::date) AS active_today`, [lastFive], warnings),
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
        SELECT ((now() AT TIME ZONE 'America/Los_Angeles')::date - offsets.n)::date AS day
        FROM generate_series(6, 0, -1) AS offsets(n)
      )
      SELECT d.day::text AS day,
        (SELECT COUNT(*)::integer FROM zorvi_user_activity_pacific_daily a WHERE a.day=d.day) AS registered_active,
        (SELECT COUNT(*)::integer FROM zorvi_guest_pacific_daily gd
            JOIN zorvi_guests g ON g.id=gd.guest_id
            WHERE gd.day=d.day AND g.converted_user_id IS NULL) AS guest_active,
        ((SELECT COUNT(*)::integer FROM zorvi_user_activity_pacific_daily a WHERE a.day=d.day)
          + (SELECT COUNT(*)::integer FROM zorvi_guest_pacific_daily gd
            JOIN zorvi_guests g ON g.id=gd.guest_id
            WHERE gd.day=d.day AND g.converted_user_id IS NULL)) AS active_users,
        (SELECT COUNT(*)::integer FROM users u WHERE
          (to_timestamp(u.created_at / 1000.0) AT TIME ZONE 'America/Los_Angeles')::date=d.day) AS new_users
      FROM days d ORDER BY d.day`, [], warnings),
      optionalMetrics('popular_watch_pages', `SELECT media_type, media_id, MAX(title) AS title,
        COUNT(DISTINCT user_id)::integer AS viewers,
        ROUND(SUM(page_seconds)::numeric,1) AS page_seconds
        FROM zorvi_watch_page_time WHERE page_seconds > 0
        GROUP BY media_type, media_id
        ORDER BY page_seconds DESC LIMIT 8`, [], warnings),
      optionalMetrics('guest_activity', `SELECT
        (SELECT COUNT(*)::integer FROM zorvi_guests
          WHERE converted_user_id IS NULL) AS guest_users,
        (SELECT COUNT(*)::integer FROM zorvi_guests
          WHERE converted_user_id IS NULL AND last_seen_at >= $1) AS guest_active_now,
        (SELECT COUNT(*)::integer FROM zorvi_guest_pacific_daily d
          JOIN zorvi_guests g ON g.id=d.guest_id
          WHERE g.converted_user_id IS NULL
            AND d.day=(now() AT TIME ZONE 'America/Los_Angeles')::date) AS guest_active_today`, [lastFive], warnings),
      optionalMetrics('interface_usage', `WITH identities AS (
        SELECT 'member' AS kind, a.last_ui AS ui, a.ui_seen_at AS seen
        FROM users u LEFT JOIN zorvi_user_activity a ON a.user_id=u.id
        UNION ALL
        SELECT 'guest', g.last_ui, g.ui_seen_at FROM zorvi_guests g WHERE g.converted_user_id IS NULL
      )
      SELECT CASE WHEN ui IN ('zorvi','netflix','prime') THEN ui ELSE 'unknown' END AS ui,
        COUNT(*)::integer AS total,
        COUNT(*) FILTER (WHERE kind='member')::integer AS members,
        COUNT(*) FILTER (WHERE kind='guest')::integer AS guests,
        COUNT(*) FILTER (WHERE seen >= $1)::integer AS active_now
      FROM identities GROUP BY 1`, [lastFive], warnings)
    ]);

    const retention = ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(req.hostname.toLowerCase())
      ? await optionalMetrics('audience_retention',require('./zorvi-audience-retention').retentionSql,[],warnings) : null;

    // The detailed breakdown is optional; do not block basic dashboard counts.
    const interfaceHistory=await optionalMetrics('interface_history',`WITH records AS (
      SELECT 'm:'||user_id::text AS identity, day, ui, device FROM zorvi_member_ui_daily
      WHERE day >= (now() AT TIME ZONE 'America/Los_Angeles')::date - 89
      UNION ALL
      SELECT CASE WHEN g.converted_user_id IS NOT NULL THEN 'm:'||g.converted_user_id::text ELSE 'g:'||g.id END,
        d.day,d.ui,d.device FROM zorvi_guest_ui_daily d JOIN zorvi_guests g ON g.id=d.guest_id
      WHERE d.day >= (now() AT TIME ZONE 'America/Los_Angeles')::date - 89
    ), grouped AS (
      SELECT identity,day,ui,CASE
        WHEN device IN ('fire_tv','Amazon Fire TV') THEN 'Fire TV'
        WHEN device IN ('android_phone','Android') THEN 'Android'
        WHEN device IN ('ios_phone','iPhone') THEN 'iPhone'
        WHEN device IN ('windows_pc','mac_pc','linux_pc','chromeos_pc','Windows PC','Mac','Linux') THEN 'Desktop'
        WHEN device IN ('tablet','Tablet') THEN 'Tablet'
        WHEN device IN ('samsung_tv','lg_tv','other_tv','probable_tv','Samsung TV','LG TV','Smart TV') THEN 'Other TV'
        ELSE 'Other / unknown' END AS device_group FROM records
    )
    SELECT ui,device_group AS device,
      COUNT(DISTINCT identity) FILTER (WHERE day >= (now() AT TIME ZONE 'America/Los_Angeles')::date - 6)::integer AS users_7d,
      COUNT(DISTINCT identity) FILTER (WHERE day >= (now() AT TIME ZONE 'America/Los_Angeles')::date - 29)::integer AS users_30d,
      COUNT(DISTINCT identity)::integer AS users_90d
    FROM grouped GROUP BY GROUPING SETS ((ui,device_group),(ui),(device_group)) ORDER BY ui NULLS LAST,device NULLS LAST`,[],warnings);
    const clientHealth=await optionalMetrics('client_health',`SELECT device,kind,outcome,SUM(count)::bigint AS reports,
      ROUND(SUM(duration_ms)::numeric/NULLIF(SUM(count),0))::integer AS average_ms,SUM(retries)::bigint AS connection_retries
      FROM zorvi_client_health_daily WHERE day >= (now() AT TIME ZONE 'America/Los_Angeles')::date - 6 GROUP BY device,kind,outcome ORDER BY device,kind,outcome`,[],warnings);
    res.json({
      as_of: now,
      reporting_time_zone: 'America/Los_Angeles',
      // Before this release, legacy activity was saved only as UTC calendar
      // dates. Exact historical Pacific-day membership cannot be recovered.
      historical_pacific_days_partial: true,
      active_window_minutes: 5,
      counts: {
        ...members.rows[0],
        guest_users: guests?.[0]?.guest_users ?? null,
        total_members: guests && members.rows[0] ?
          Number(members.rows[0].registered_users) + Number(guests[0].guest_users) : null,
        registered_active_now: activity?.[0]?.active_users ?? null,
        registered_active_today: activity?.[0]?.active_today ?? null,
        guest_active_now: guests?.[0]?.guest_active_now ?? null,
        guest_active_today: guests?.[0]?.guest_active_today ?? null,
        active_users: activity && guests ?
          Number(activity[0].active_users) + Number(guests[0].guest_active_now) : null,
        active_today: activity && guests ?
          Number(activity[0].active_today) + Number(guests[0].guest_active_today) : null,
        page_viewers: pageTime?.[0]?.page_viewers ?? null,
        page_seconds: pageTime?.[0]?.page_seconds ?? null,
        completed_movies: completed?.[0]?.completed_movies ?? null,
        completed_episodes: completed?.[0]?.completed_episodes ?? null,
        saved_titles: saved?.[0]?.saved_titles ?? null
      },
      appearances: appearances ?? null,
      interface_history: interfaceHistory ?? null,
      ...(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(req.hostname.toLowerCase())?{audience_retention:retention?.[0]??null}:{}),
      client_health: clientHealth ?? null,
      daily: daily || [],
      popular: popular || [],
      unavailable: warnings
    });
  }));

  // Anonymous guests appear in a separate read-only directory. Searching a
  // guest tag never grants access to its private cookie or account sessions.
  app.get('/api/admin/guests', noCache, requireUser, requireAdmin, asyncHandler(async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const rawPage = Number(req.query.page);
    const page = Number.isSafeInteger(rawPage) ? Math.max(1, Math.min(100000, rawPage)) : 1;
    const limit = 40;
    const counts = await query(`SELECT COUNT(*)::integer AS total FROM zorvi_guests
      WHERE converted_user_id IS NULL AND
        ($1='' OR POSITION(LOWER($1) IN LOWER(tag))>0)`, [q]);
    const entries = await query(`SELECT tag,created_at,last_seen_at,last_page,last_device_label,
      last_media_title,last_media_type,last_playback_state,
      last_season_number,last_episode_number,
      (SELECT COALESCE(ROUND(SUM(w.page_seconds)::numeric,1),0)
        FROM zorvi_guest_watch_page_time w WHERE w.guest_id=zorvi_guests.id) AS page_seconds
      FROM zorvi_guests WHERE converted_user_id IS NULL
        AND ($1='' OR POSITION(LOWER($1) IN LOWER(tag))>0)
      ORDER BY last_seen_at DESC LIMIT $2 OFFSET $3`, [q, limit, (page-1)*limit]);
    const total = counts.rows[0]?.total || 0;
    res.json({
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      guests: entries.rows.map(row => ({
        tag: row.tag, created_at: Number(row.created_at),
        last_seen_at: Number(row.last_seen_at), last_page: row.last_page,
        last_device_label: row.last_device_label,
        last_media_title: row.last_media_title,
        last_media_type: row.last_media_type,
        last_playback_state: row.last_playback_state,
        page_seconds: Number(row.page_seconds) || 0,
        last_season_number: row.last_season_number,
        last_episode_number: row.last_episode_number
      }))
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
      const result = await query(`SELECT u.id, u.email, u.created_at, a.last_seen_at, a.last_page,
        a.last_device_label, a.last_media_title, a.last_media_type,
        a.last_media_id, a.last_season_number, a.last_episode_number, a.last_playback_state,
        COALESCE((SELECT json_agg(json_build_object('label', d.device_label, 'last_seen_at', d.last_seen_at)
          ORDER BY d.last_seen_at DESC) FROM (
            SELECT dp.device_label, MAX(dp.last_seen_at) AS last_seen_at
              FROM zorvi_user_device_presence dp
              WHERE dp.user_id=u.id AND dp.last_seen_at > $5
              GROUP BY dp.device_label
              ORDER BY MAX(dp.last_seen_at) DESC LIMIT 6
          ) d), '[]'::json) AS recent_devices,
        (g.user_id IS NOT NULL) AS delegated_admin,
        (SELECT COUNT(*)::integer FROM sessions sx WHERE sx.user_id=u.id AND sx.expires_at > $4) AS active_sessions,
        COALESCE(p.display_name, '') AS display_name,
        (SELECT g.tag FROM zorvi_guests g WHERE g.converted_user_id=u.id
          ORDER BY g.converted_at DESC LIMIT 1) AS former_guest_tag,
        (SELECT MAX(s.last_ping_at) FROM zorvi_watch_page_sessions s WHERE s.user_id=u.id) AS watch_heartbeat_at,
        (SELECT MAX(w.last_seen_at) FROM zorvi_watch_page_time w WHERE w.user_id=u.id) AS watch_last_credited_at,
        COALESCE((SELECT ROUND(SUM(w.page_seconds)::numeric, 1) FROM zorvi_watch_page_time w
          WHERE w.user_id=u.id), 0) AS page_seconds
        FROM users u
        LEFT JOIN zorvi_profile_settings p ON p.user_id=u.id
        LEFT JOIN zorvi_user_activity a ON a.user_id=u.id
        LEFT JOIN zorvi_admin_grants g ON g.user_id=u.id
        WHERE ${searchClause}
        ORDER BY COALESCE(a.last_seen_at, u.created_at) DESC
        LIMIT $2 OFFSET $3`, [search, limit, offset, Date.now(), Date.now() - 5 * 60 * 1000]);
      rows = result.rows;
    } catch (err) {
      console.error('Zorvi admin optional user stats unavailable:', err.message);
      statsUnavailable = true;
      const fallback = `($1 = '' OR POSITION(LOWER($1) IN LOWER(email)) > 0
        OR POSITION($1 IN id::text) > 0)`;
      const count = await query(`SELECT COUNT(*)::integer AS total FROM users WHERE ${fallback}`, [search]);
      total = Number(count.rows[0]?.total) || 0;
      rows = (await query(`SELECT u.id,u.email,u.created_at,
        (SELECT gg.tag FROM zorvi_guests gg WHERE gg.converted_user_id=u.id
          ORDER BY gg.converted_at DESC LIMIT 1) AS former_guest_tag,
        (g.user_id IS NOT NULL) AS delegated_admin,
        (SELECT COUNT(*)::integer FROM sessions sx WHERE sx.user_id=u.id AND sx.expires_at>$4) AS active_sessions
        FROM users u LEFT JOIN zorvi_admin_grants g ON g.user_id=u.id
        WHERE ($1 = '' OR POSITION(LOWER($1) IN LOWER(u.email)) > 0
          OR POSITION($1 IN u.id::text) > 0)
        ORDER BY u.created_at DESC LIMIT $2 OFFSET $3`, [search,limit,offset,Date.now()])).rows;
    }
    res.json({
      users: rows.map(row => ({
        id: String(row.id), email: row.email,
        role: Number(row.id) === adminId && accountStamp(row.email) === adminEmail ? 'owner' : row.delegated_admin ? 'admin' : 'member',
        active_sessions: row.active_sessions == null ? null : Number(row.active_sessions),
        display_name: row.display_name || '',
        former_guest_tag: row.former_guest_tag || null,
        watch_heartbeat_at: row.watch_heartbeat_at == null ? null : Number(row.watch_heartbeat_at),
        watch_last_credited_at: row.watch_last_credited_at == null ? null : Number(row.watch_last_credited_at),
        created_at: Number(row.created_at),
        last_seen_at: statsUnavailable ? null :
          (row.last_seen_at == null ? null : Number(row.last_seen_at)),
        last_page: statsUnavailable ? null : (row.last_page || null),
        last_media_title: statsUnavailable ? null : (row.last_media_title || null),
        last_media_type: statsUnavailable ? null : (row.last_media_type || null),
        last_media_id: statsUnavailable ? null : (row.last_media_id == null ? null : Number(row.last_media_id)),
        last_season_number: statsUnavailable ? null : (row.last_season_number == null ? null : Number(row.last_season_number)),
        last_episode_number: statsUnavailable ? null : (row.last_episode_number == null ? null : Number(row.last_episode_number)),
        last_playback_state: statsUnavailable ? null : (row.last_playback_state || null),
        last_device_label: statsUnavailable ? null : (row.last_device_label || null),
        recent_devices: statsUnavailable ? [] : (Array.isArray(row.recent_devices) ?
          row.recent_devices.map(device => ({
            label: String(device.label || 'Unknown device').slice(0, 55),
            last_seen_at: Number(device.last_seen_at) || null
          })) : []),
        page_seconds: statsUnavailable ? null : Number(row.page_seconds),
        stats_unavailable: statsUnavailable
      })),
      total, page, limit, pages: Math.max(1, Math.ceil(total / limit)),
      unavailable: statsUnavailable ? ['user_activity_details'] : []
    });
  }));

  // Owner-only actions; delegated admins have access to insights and announcements,
  // but cannot grant roles, erase accounts or log out other viewers.
  app.put('/api/admin/users/:id/role', noCache, requireUser, requireAdmin, requireOwner,
    asyncHandler(async (req, res) => {
      const id = accountId(req.params.id);
      const role = req.body?.role;
      if (!id || !['admin','member'].includes(role)) return res.status(400).json({error:'Invalid account or role.'});
      if (Number(id) === adminId) return res.status(403).json({error:'The owner role cannot be changed.'});
      const target = await query('SELECT id,email FROM users WHERE id=$1', [id]);
      if (!target.rows.length) return res.status(404).json({error:'Account no longer exists.'});
      if (role === 'admin') {
        await query(`INSERT INTO zorvi_admin_grants(user_id,granted_by,granted_at)
          VALUES($1,$2,$3) ON CONFLICT(user_id) DO NOTHING`, [id, req.user.id, Date.now()]);
      } else {
        await query('DELETE FROM zorvi_admin_grants WHERE user_id=$1', [id]);
        // Revoke existing sessions too so role changes are effective immediately on all devices.
        await query('DELETE FROM sessions WHERE user_id=$1', [id]);
      }
      await audit(req.user, role === 'admin' ? 'admin_granted' : 'admin_revoked', id);
      res.json({id,role});
    }));

  app.post('/api/admin/users/:id/signout', noCache, requireUser, requireAdmin, requireOwner,
    asyncHandler(async (req,res) => {
      const id = accountId(req.params.id);
      if (!id || Number(id) === adminId || String(req.user.id) === id)
        return res.status(403).json({error:'Cannot sign out the owner or yourself.'});
      const found = await query('SELECT id FROM users WHERE id=$1', [id]);
      if (!found.rows.length) return res.status(404).json({error:'Account not found.'});
      const revoked = await query('DELETE FROM sessions WHERE user_id=$1 RETURNING token_hash', [id]);
      await audit(req.user, 'sessions_revoked', id, `${revoked.rowCount} session(s)`);
      res.json({id, sessions_revoked: revoked.rowCount});
    }));

  app.delete('/api/admin/users/:id', noCache, requireUser, requireAdmin, requireOwner,
    asyncHandler(async (req,res) => {
      const id = accountId(req.params.id);
      const confirmed = accountStamp(req.body?.confirm_email);
      if (!id || !confirmed) return res.status(400).json({error:'Account ID and confirmation email required.'});
      if (Number(id) === adminId || String(req.user.id) === id)
        return res.status(403).json({error:'Owner or current account cannot be deleted.'});
      // Exact email confirmation is enforced on the SERVER. A single SQL statement
      // links the audit entry and cascade-delete atomically: if logging fails,
      // the deletion is rolled back. Admins must be demoted first.
      const result = await query(`WITH victim AS (
        SELECT id,email FROM users WHERE id=$1 AND LOWER(email)=$2
          AND NOT EXISTS (SELECT 1 FROM zorvi_admin_grants WHERE user_id=users.id)
      ), removed AS (
        DELETE FROM users u USING victim v WHERE u.id=v.id
          RETURNING u.id,u.email
      ), logged AS (
        INSERT INTO zorvi_admin_audit(actor_id,actor_email,action,target_id,detail,at_ms)
        SELECT $3,$4,'account_deleted',removed.id::text,'Permanent account removal', $5 FROM removed
        RETURNING id
      ) SELECT removed.id, removed.email FROM removed JOIN logged ON TRUE`,
        [id, confirmed, req.user.id, req.user.email, Date.now()]);
      if (!result.rows.length) return res.status(409).json({error:'Account not found, email mismatch, or account is an admin. Demote admins first.'});
      res.json({deleted:true,id:String(result.rows[0].id)});
    }));

  app.get('/api/admin/audit', noCache, requireUser, requireAdmin, requireOwner,
    asyncHandler(async (req,res) => {
      const result = await query(`SELECT id,actor_email,action,target_id,detail,at_ms
        FROM zorvi_admin_audit ORDER BY at_ms DESC,id DESC LIMIT 75`);
      res.json({events: result.rows.map(row => ({...row,id:String(row.id),at_ms:Number(row.at_ms)}))});
    }));

  // Admin navigation is visible only to an authenticated owner or granted admin.
  app.get('/api/admin/nav', noCache, requireUser, asyncHandler(async (req, res) => {
    if (!await isAdmin(req.user)) return res.status(204).end();
    res.json({ admin: true, url: '/admin' });
  }));
  return { initialize, isAdmin, isRoleAdmin };
};
