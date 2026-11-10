'use strict';
/* Zorvi profile, settings and per-user watch progress extension.
   Mount into the EXISTING authenticated Express app before its 404 handler.
   Does not create a second authentication system. */
module.exports = function installProfileRoutes(app, { db, requireUser }) {
  if (!db || typeof db.prepare !== 'function' || typeof requireUser !== 'function') {
    throw new Error('Zorvi profile extension needs the existing SQLite database and requireUser middleware');
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS zorvi_watch_progress (
      user_id INTEGER NOT NULL,
      media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
      media_id INTEGER NOT NULL,
      season_number INTEGER NOT NULL DEFAULT 0,
      episode_number INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      episode_title TEXT NOT NULL DEFAULT '',
      poster_path TEXT NOT NULL DEFAULT '',
      position_seconds REAL NOT NULL DEFAULT 0,
      duration_seconds REAL NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      source_id TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      last_watched_at INTEGER NOT NULL,
      PRIMARY KEY(user_id,media_type,media_id,season_number,episode_number),
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS zorvi_progress_recent
      ON zorvi_watch_progress(user_id,last_watched_at DESC);
    CREATE TABLE IF NOT EXISTS zorvi_profile_settings (
      user_id INTEGER PRIMARY KEY,
      display_name TEXT NOT NULL DEFAULT '',
      autoplay_next INTEGER NOT NULL DEFAULT 0,
      reduced_motion INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
  const maxDate = 24 * 3600;
  const safeText = (s, max) => typeof s === 'string' ? s.trim().slice(0, max) : '';
  const validNumber = (n, min, max) => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
  const pickMedia = data => {
    if (!data || !['movie', 'tv'].includes(data.media_type)) return null;
    if (!Number.isSafeInteger(data.media_id) || data.media_id < 1 || data.media_id > 9999999999) return null;
    const season = data.media_type === 'movie' ? 0 : data.season_number;
    const episode = data.media_type === 'movie' ? 0 : data.episode_number;
    if (!Number.isInteger(season) || season < 0 || season > 999 || !Number.isInteger(episode) || episode < 0 || episode > 9999) return null;
    if (data.media_type === 'tv' && (season < 1 || episode < 1)) return null;
    return { media_type:data.media_type, media_id:data.media_id, season_number:season, episode_number:episode };
  };
  const isTmdbPath = v => typeof v === 'string' && (v === '' || /^\/[A-Za-z0-9_.-]{1,200}$/.test(v));
  const rowsFor = db.prepare(`SELECT media_type,media_id,season_number,episode_number,title,episode_title,poster_path,
    position_seconds,duration_seconds,completed,source_id,created_at,last_watched_at
    FROM zorvi_watch_progress WHERE user_id=? ORDER BY last_watched_at DESC LIMIT 500`);

  app.get('/api/profile', requireUser, (req, res) => {
    const row = db.prepare(`SELECT u.id, u.email, u.created_at, p.display_name
      FROM users u LEFT JOIN zorvi_profile_settings p ON u.id=p.user_id WHERE u.id=?`).get(req.user.id);
    if (!row) return res.status(401).json({error:'Not signed in'});
    res.json({profile:row});
  });
  app.get('/api/profile/settings', requireUser, (req,res) => {
    const row=db.prepare('SELECT display_name,autoplay_next,reduced_motion FROM zorvi_profile_settings WHERE user_id=?').get(req.user.id);
    res.json({settings:row||{display_name:'',autoplay_next:0,reduced_motion:0}});
  });
  app.put('/api/profile/settings', requireUser, (req,res) => {
    const body = req.body || {};
    if (typeof body.display_name !== 'string' || body.display_name.trim().length > 40 ||
        ![0,1,false,true].includes(body.autoplay_next) || ![0,1,false,true].includes(body.reduced_motion)) {
      return res.status(400).json({error:'Invalid profile settings'});
    }
    const displayName=body.display_name.trim();
    db.prepare(`INSERT INTO zorvi_profile_settings(user_id,display_name,autoplay_next,reduced_motion)
      VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,
      autoplay_next=excluded.autoplay_next,reduced_motion=excluded.reduced_motion`)
      .run(req.user.id,displayName,Number(body.autoplay_next),Number(body.reduced_motion));
    res.json({success:true,settings:{display_name:displayName,autoplay_next:Number(body.autoplay_next),reduced_motion:Number(body.reduced_motion)}});
  });
  app.get('/api/progress', requireUser, (req,res) => {
    res.json({results: rowsFor.all(req.user.id)});
  });
  app.put('/api/progress', requireUser, (req,res) => {
    const body=req.body||{};
    const media=pickMedia(body);
    if (!media || !validNumber(body.position_seconds,0,maxDate) ||
        !validNumber(body.duration_seconds,0,maxDate) ||
        body.position_seconds > body.duration_seconds + 2 ||
        !isTmdbPath(body.poster_path) ||
        (body.title !== undefined && typeof body.title !== 'string') ||
        (body.episode_title !== undefined && typeof body.episode_title !== 'string')) {
      return res.status(400).json({error:'Invalid progress data'});
    }
    if (body.duration_seconds < 1) return res.status(400).json({error:'Duration is required'});
    const now=Date.now();
    const completed=body.completed===true || body.position_seconds/body.duration_seconds >= .93 ? 1:0;
    const position=Math.round(body.position_seconds*10)/10;
    const duration=Math.round(body.duration_seconds*10)/10;
    const title=safeText(body.title,250)||'Untitled';
    const episodeTitle=safeText(body.episode_title,250);
    const poster=safeText(body.poster_path,200);
    const source=safeText(body.source_id,64).replace(/[^a-zA-Z0-9._-]/g,'');
    const previous=db.prepare(`SELECT created_at FROM zorvi_watch_progress WHERE user_id=? AND media_type=?
      AND media_id=? AND season_number=? AND episode_number=?`)
      .get(req.user.id,media.media_type,media.media_id,media.season_number,media.episode_number);
    db.prepare(`INSERT INTO zorvi_watch_progress
      (user_id,media_type,media_id,season_number,episode_number,title,episode_title,poster_path,
      position_seconds,duration_seconds,completed,source_id,created_at,last_watched_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id,media_type,media_id,season_number,episode_number)
      DO UPDATE SET title=excluded.title,episode_title=excluded.episode_title,poster_path=excluded.poster_path,
      position_seconds=excluded.position_seconds,duration_seconds=excluded.duration_seconds,
      completed=excluded.completed,source_id=excluded.source_id,last_watched_at=excluded.last_watched_at`)
      .run(req.user.id,media.media_type,media.media_id,media.season_number,media.episode_number,
        title,episodeTitle,poster,position,duration,completed,source,previous?.created_at||now,now);
    res.json({success:true,completed:Boolean(completed)});
  });
  const page = require('node:path');
  const frontend = page.join(__dirname, 'zorvi-profile.html');
  const account = page.join(__dirname, 'zorvi-auth.html');
  const views=['/profile','/profile/continue','/profile/history','/profile/movies',
    '/profile/series','/profile/settings'];
  for (const route of views) app.get(route, (req,res)=>res.sendFile(frontend));
  app.get('/login', (req,res)=>res.sendFile(account));
  app.get('/register', (req,res)=>res.sendFile(account));
};
