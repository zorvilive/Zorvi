'use strict';
/* Zorvi Friends + Watch Parties. Existing PostgreSQL sessions and authenticated user IDs.
   Server selection is host-only, whitelisted and stored with each room. No streams are proxied.
   Embedded player synchronization depends on the selected provider's actual supported API.
*/
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
module.exports = function socialRoutes({app, query, transaction, requireUser, userFromRequest, asyncHandler, tmdb}) {
  const fail = (res, status, msg) => res.status(status).json({error:msg});
  const uid = req => Number(req.user.id);
  const validId = x => Number.isSafeInteger(Number(x)) && Number(x)>0 && Number(x)<1e10;
  const user = async id => (await query('SELECT u.id, su.username FROM users u LEFT JOIN zorvi_social_users su ON su.user_id=u.id WHERE u.id=$1',[id])).rows[0] || null;
  const validName = name => typeof name==='string' && /^[A-Za-z][A-Za-z0-9_]{2,19}$/.test(name);
  const roomId = id => typeof id==='string' && /^[a-f0-9]{32}$/.test(id);
  const since = () => Date.now();
  // Authenticated room-change notifications avoid waiting up to 1.5 seconds
  // for the next status poll. No playback URLs are sent over this channel.
  const roomSubscribers=new Map();
  function notifyRoom(id){
    const subscribers=roomSubscribers.get(id);if(!subscribers)return;
    for(const response of subscribers){
      try{response.write('event: room-update\ndata: {}\n\n');}
      catch(_){subscribers.delete(response);}
    }
    if(!subscribers.size)roomSubscribers.delete(id);
  }
  const PARTY_MAX_MEMBERS = 8; // One authenticated host and seven signed-in/anonymous viewers.
  const ROOM_EMPTY_TIMEOUT_MS = 5 * 60 * 1000;
  // Presence is reported every 12 seconds. Allow for a short network/background grace
  // period before treating the last known participant as disconnected.
  const ROOM_PRESENCE_GRACE_MS = 45 * 1000;
  const ROOM_SWEEP_INTERVAL_MS = 30 * 1000;
  let roomSweep = null;
  let lastSweepAt = 0;
  let sweepInFlight = null;
  async function closeInactiveRooms() {
    if (sweepInFlight) return sweepInFlight;
    const now = since();
    if (now - lastSweepAt < 10000) return;
    sweepInFlight = (async () => {
    const cutoff = now - ROOM_EMPTY_TIMEOUT_MS - ROOM_PRESENCE_GRACE_MS;
    // A disconnected anonymous session holds its seat briefly, then releases it.
    // Guests returning after that can rejoin through the existing invite link.
    await query(`UPDATE zorvi_party_guests SET left_at=$1
      WHERE left_at IS NULL AND last_seen_at<$2`, [now, now-3*60*1000]);
    // Persist cleanup in PostgreSQL so the result is consistent across Render restarts
    // and multiple server instances. Only real guests count as room participants;
    // pending invitations and the admin test bot do not keep an empty room open.
    await query(`UPDATE zorvi_watch_parties p
      SET ended_at=$1, is_playing=FALSE, position_seconds=0, state_at=$1
      WHERE p.ended_at IS NULL AND (
        p.expires_at <= $1
        OR GREATEST(p.host_seen_at, COALESCE((
          SELECT MAX(i.last_seen_at) FROM zorvi_party_invites i
          WHERE i.party_id=p.id AND i.status='joined'
        ), 0), COALESCE((
          SELECT MAX(g.last_seen_at) FROM zorvi_party_guests g
          WHERE g.party_id=p.id AND g.left_at IS NULL
        ), 0)) <= $2
      )`, [now,cutoff]);
      lastSweepAt = since();
    })();
    try { await sweepInFlight; }
    finally { sweepInFlight = null; }
  }
  // Admin test participant: a virtual fixture, NEVER a login-enabled user account.
  const TEST_FRIEND_ID = 'test-bot';
  const TEST_FRIEND_NAME = 'ZorviTestBot';
  const rawAdminId = String(process.env.ZORVI_ADMIN_USER_ID || '').trim();
  const adminId = /^\d{1,15}$/.test(rawAdminId) ? Number(rawAdminId) : NaN;
  const adminEmail = String(process.env.ZORVI_ADMIN_EMAIL || '').trim().toLowerCase();
  // Identical fail-closed email + immutable user-id check to zorvi-admin-routes.js.
  const isAdmin = req => Number.isSafeInteger(adminId) && adminId > 0 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail) &&
    Number(req.user?.id) === adminId && String(req.user?.email || '').trim().toLowerCase() === adminEmail;
  const testFriendEnabled = async me => Boolean((await query(
    'SELECT 1 FROM zorvi_admin_test_friends WHERE admin_id=$1',[me])).rowCount);

  const mediaKey = row => row.media_type === 'movie' ? `movie-${row.media_id}` : `tv-${row.media_id}-s${row.season_number}-e${row.episode_number}`;
  let sourceMap = {};
  try { sourceMap = JSON.parse(process.env.ZORVI_PARTY_MEDIA_JSON || '{}'); } catch (_) { console.error('Invalid ZORVI_PARTY_MEDIA_JSON configuration'); }
  if (!sourceMap || Array.isArray(sourceMap) || typeof sourceMap !== 'object') sourceMap = {};
  // Matches the ID/domain/URL mapping used by assets/zorvi-player.js. Never accept a user URL.
  const PARTY_EMBEDS = Object.freeze({
    vidlink:{label:'VidLink',host:'vidlink.pro',kind:'plain',path:(t,id,s,e)=>t==='movie'?`/movie/${id}`:`/tv/${id}/${s}/${e}`},
    embedwave:{label:'EmbedWave',host:'embedwave.cc',kind:'plain',path:(t,id,s,e)=>t==='movie'?`/embed/movie/${id}`:`/embed/tv/${id}/${s}/${e}`},
    vidcore:{label:'VidCore',host:'vidcore.org',kind:'plain',path:(t,id,s,e)=>t==='movie'?`/embed/movie/${id}`:`/embed/tv/${id}/${s}/${e}`},
    stellar:{label:'Stellar',host:'stellar.rip',kind:'plain',path:(t,id,s,e)=>t==='movie'?`/en/watch/embed/movie/${id}?theme=9B8CFF&autoPlay=false`:`/en/watch/embed/tv/${id}-${s}-${e}?theme=9B8CFF&autoPlay=false`},
    vidsrc:{label:'VidSrc.to',host:'vidsrc.to',kind:'plain',path:(t,id,s,e)=>t==='movie'?`/embed/movie/${id}`:`/embed/tv/${id}/${s}/${e}`},
    vidfast:{label:'VidFast',host:'vidfast.vc',kind:'experimental',path:(t,id,s,e)=>t==='movie'?`/movie/${id}?autoPlay=false`:`/tv/${id}/${s}/${e}?autoPlay=false`},
    vidsrcsh:{label:'VidSrc.sh (Watch Together)',host:'vidsrc.sh',kind:'documented',path:(t,id,s,e)=>t==='movie'?`/embed/movie/${id}?autoplay=0`:`/embed/tv/${id}/${s}/${e}?autoplay=0`},
    vidspark:{label:'VidSpark · Watch Together',host:'vidspark.to',kind:'documented',path:(t,id,s,e)=>t==='movie'?`/movie/${id}?theme=8E6CFF&t=0`:`/tv/${id}/${s}/${e}?theme=8E6CFF&t=0`},
    vidscene:{label:'VidScene · Lower-ad trial',host:'player.vidscene.app',kind:'documented',path:(t,id,s,e)=>t==='movie'?`/movie/${id}?theme=AB80E8&autoplay=false&persistProgress=false&pauseOverlay=false`:`/tv/${id}/${s}/${e}?theme=AB80E8&autoplay=false&persistProgress=false&pauseOverlay=false`},
    cinesrcst:{label:'CineSrc.st · Backup',host:'cinesrc.st',kind:'documented',path:(t,id,s,e)=>t==='movie'?`/embed/movie/${id}?t=0&autoplay=true&continueprompt=false`:`/embed/tv/${id}?s=${s}&e=${e}&t=0&autoplay=true&continueprompt=false&autonext=false`},
    vixsrc:{label:'VixSrc',host:'vixsrc.to',kind:'plain',path:(t,id,s,e)=>t==='movie'?`/movie/${id}?autoplay=false`:`/tv/${id}/${s}/${e}?autoplay=false`},
    nontongo:{label:'NontonGo',host:'www.nontongo.win',kind:'plain',path:(t,id,s,e)=>t==='movie'?`/embed/movie/${id}`:`/embed/tv/${id}/${s}/${e}`},
    vidnest:{label:'VidNest',host:'vidnest.fun',kind:'plain',path:(t,id,s,e)=>t==='movie'?`/movie/${id}`:`/tv/${id}/${s}/${e}`}
  });
  // Only source families with documented two-way controls can be selected for NEW watch rooms.
  // Existing rooms retain their old provider so a deployment does not forcibly change a live room.
  const validProvider = id => ['vidspark','vidscene','cinesrcst','vidsrcsh','my-server'].includes(id);
  const providerAvailabilityCache = new Map();
  const AVAILABILITY_TTL = 10 * 60 * 1000;
  const availability = async (id, type='movie', season=0, episode=0, provider='vidspark') => {
    if (!validId(id) || (type!=='movie' && type!=='tv')) return 'unavailable';
    if (!['vidspark','vidscene','vidsrcsh'].includes(provider)) return 'unknown';
    const key = `${provider}:${type}:${id}:${season}:${episode}`;
    const cached = providerAvailabilityCache.get(key);
    if (cached && cached.expires > Date.now()) return cached.result;
    // VidSpark's exact TMDB-ID discovery filter is authoritative only for catalog inclusion;
    // it is NOT proof that the actual embedded video will start.
    const endpoint = provider==='vidspark'
      ? `https://vidspark.to/api/discover/${type==='movie'?'movies':'tv'}?tmdbid=${Number(id)}&resultsPerPage=20`
      : provider==='vidscene'
      ? `https://api.vidscene.app/v1/${type}/${Number(id)}${type==='tv'?`/${Number(season)}/${Number(episode)}`:''}`
      : type==='movie' ? `https://vidsrc.sh/info/movie/${Number(id)}.json`
      : `https://vidsrc.sh/info/tv/${Number(id)}/${Number(season)}/${Number(episode)}.json`;
    let result='unknown';
    try {
      const response = await fetch(endpoint, {signal:AbortSignal.timeout(4500),redirect:'error',
        headers:{'Accept':'application/json'}});
      if (response.status===404) result='unavailable';
      else if (response.ok && /json/i.test(response.headers.get('content-type')||'')) {
        const data=await response.json();
        if (provider==='vidspark') {
          if (data?.result===true && Array.isArray(data.data)) {
            result=data.data.some(item=>String(item?.tmdbid??item?.tmdb_id??'')===String(id))
              ? 'available' : 'unavailable';
          }
        } else if(provider==='vidscene') {
          if(data && data.status==='ok' && String(data.id)===String(id) && data.type===type) {
            if(data.available===true)result='available';
            else if(data.available===false)result='unavailable';
            // available:null is unknown; do not show as a playable title.
          }
        } else if(data && typeof data==='object' && !Array.isArray(data) && data.available!==false &&
          data.error!==true && data.status!=='error') result='available';
      }
    } catch (_) { /* A network error is unknown, never a false positive. */ }
    providerAvailabilityCache.set(key,{result,expires:Date.now() +
      (result==='available'?AVAILABILITY_TTL:result==='unavailable'?90*1000:20*1000)});
    if (providerAvailabilityCache.size>1500) providerAvailabilityCache.clear();
    return result;
  };
  app.get('/api/party/available',requireUser,asyncHandler(async(req,res)=>{
    const raw=typeof req.query.ids==='string'?req.query.ids:'';
    const type=req.query.type==='tv'?'tv':'movie';
    const season=Number(req.query.season||0),episode=Number(req.query.episode||0);
    if(type==='tv'&&(!Number.isInteger(season)||season<1||season>99||!Number.isInteger(episode)||episode<1||episode>999))
      return fail(res,400,'Choose a valid season and episode.');
    const provider=typeof req.query.provider==='string'?req.query.provider:'vidspark';
    if (!['vidspark','vidscene','vidsrcsh'].includes(provider))return fail(res,400,'Provider has no verified catalog API.');
    if(!/^\d+(?:,\d+){0,23}$/.test(raw))return fail(res,400,'Supply 1–24 movie IDs.');
    const ids=[...new Set(raw.split(',').map(Number))];
    if(ids.some(id=>!validId(id)))return fail(res,400,'Invalid movie ID.');
    const states=[];
    const batchSize=provider==='vidscene'?4:8;
    for(let i=0;i<ids.length;i+=batchSize){
      states.push(...await Promise.all(ids.slice(i,i+batchSize).map(id=>availability(id,type,season,episode,provider))));
    }
    const available=ids.filter((_,i)=>states[i]==='available');
    const unknown=ids.filter((_,i)=>states[i]==='unknown');
    const unavailable=ids.filter((_,i)=>states[i]==='unavailable');
    res.status(unknown.length===ids.length?503:200).json({provider,type,season,episode,available,unknown,unavailable,
      checked:ids.length, message:unknown.length===ids.length?'Availability service is temporarily unreachable. No unverified titles are shown.':undefined});
  }));
  const partySource = row => {
    const provider=row.provider_id||'vidspark';
    if(provider==='my-server')return {url:videoSource(row),kind:'video',sync:'native',name:'My Media Server'};
    const entry=PARTY_EMBEDS[provider];
    if(!entry)return {url:null,kind:'none',sync:'none',name:'Unknown server'};
    const uri=new URL(entry.path(row.media_type,Number(row.media_id),Number(row.season_number),Number(row.episode_number)),`https://${entry.host}`);
    return {url:uri.href,kind:'embed',sync:entry.kind,name:entry.label};
  };
  const videoSource = row => {
    const key = mediaKey(row);
    const raw = sourceMap[key];
    // Only same-origin, operator-provided media files can be shared. Do not proxy third-party embeds.
    if (typeof raw === 'string' && /^\/assets\/videos\/[A-Za-z0-9_./-]+\.(?:mp4|webm)$/.test(raw) && !raw.includes('..')) return raw;
    // If the operator added a licensed file under assets/videos/movie-123.mp4 (or .webm),
    // use it automatically, without any extra configuration or new player files.
    for (const ext of ['mp4','webm']) {
      if (fs.existsSync(path.join(__dirname, 'assets', 'videos', `${key}.${ext}`)))
        return `/assets/videos/${key}.${ext}`;
    }
    return null;
  };
  const safeRoom = row => {
    const source=partySource(row);
    return {id:row.id,host_id:Number(row.host_id),host_username:row.host_username||'Host',
      media_type:row.media_type,media_id:Number(row.media_id),season_number:Number(row.season_number),
      episode_number:Number(row.episode_number),title:row.title,poster_path:row.poster_path,
      is_playing:Boolean(row.is_playing),
      // 'prepare' requests episode startup without advancing the synchronized clock.
      play_requested:row.media_type==='tv'&&row.control_action==='prepare'&&!row.is_playing,
      position_seconds:Number(row.position_seconds),state_at:Number(row.state_at),
      state_version:Number(row.state_version),control_version:Number(row.control_version||0),control_action:row.control_action||'',
      expires_at:Number(row.expires_at),cinema_mode:Boolean(row.cinema_mode),
      max_members:PARTY_MAX_MEMBERS,guest_access_enabled:Boolean(row.guest_access_enabled),host_online:Number(row.host_seen_at)>since()-30000,
      provider_id:row.provider_id||'vidspark',provider_name:source.name,source_url:source.url,
      source_kind:source.kind,sync_capability:source.sync};
  };
  const validUsername = () => 'Choose a username starting with a letter (3–20 letters, numbers or underscores).';

  async function init() {
    await query(`CREATE TABLE IF NOT EXISTS zorvi_social_users (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      username TEXT NOT NULL CHECK(length(username) BETWEEN 3 AND 20),
      username_lower TEXT NOT NULL UNIQUE,
      created_at BIGINT NOT NULL
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_friendships (
      user_a BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_b BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requested_by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('pending','accepted')),
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      PRIMARY KEY(user_a,user_b), CHECK(user_a < user_b)
    )`);
    await query('CREATE INDEX IF NOT EXISTS zorvi_friendships_b ON zorvi_friendships(user_b,status)');
    await query(`CREATE TABLE IF NOT EXISTS zorvi_watch_parties (
      id TEXT PRIMARY KEY,
      host_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
      media_id BIGINT NOT NULL,
      season_number INTEGER NOT NULL DEFAULT 0,
      episode_number INTEGER NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      poster_path TEXT NOT NULL DEFAULT '',
      is_playing BOOLEAN NOT NULL DEFAULT FALSE,
      position_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
      state_at BIGINT NOT NULL,
      state_version BIGINT NOT NULL DEFAULT 0,
      host_seen_at BIGINT NOT NULL,
      created_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL,
      ended_at BIGINT
    )`);
    await query("ALTER TABLE zorvi_watch_parties ADD COLUMN IF NOT EXISTS provider_id TEXT NOT NULL DEFAULT 'vidfast'");
    await query("ALTER TABLE zorvi_watch_parties ADD COLUMN IF NOT EXISTS cinema_mode BOOLEAN NOT NULL DEFAULT FALSE");
    await query("ALTER TABLE zorvi_watch_parties ADD COLUMN IF NOT EXISTS guest_access_enabled BOOLEAN NOT NULL DEFAULT FALSE");
    // Version ONLY discrete host controls, not routine media progress snapshots.
    await query("ALTER TABLE zorvi_watch_parties ADD COLUMN IF NOT EXISTS control_version BIGINT NOT NULL DEFAULT 0");
    await query("ALTER TABLE zorvi_watch_parties ADD COLUMN IF NOT EXISTS control_action TEXT NOT NULL DEFAULT ''");
    await query('CREATE INDEX IF NOT EXISTS zorvi_party_hosts ON zorvi_watch_parties(host_id,created_at DESC)');
    await query(`CREATE TABLE IF NOT EXISTS zorvi_party_invites (
      party_id TEXT NOT NULL REFERENCES zorvi_watch_parties(id) ON DELETE CASCADE,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      invited_by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('pending','joined','declined','left')),
      created_at BIGINT NOT NULL,
      last_seen_at BIGINT NOT NULL DEFAULT 0,
      PRIMARY KEY(party_id,user_id)
    )`);
    await query('CREATE INDEX IF NOT EXISTS zorvi_party_inbox ON zorvi_party_invites(user_id,status,created_at DESC)');
    // Guest sessions are cryptographically random, per-room, revocable and NEVER user accounts.
    await query(`CREATE TABLE IF NOT EXISTS zorvi_party_guests (
      party_id TEXT NOT NULL REFERENCES zorvi_watch_parties(id) ON DELETE CASCADE,
      session_hash TEXT NOT NULL,
      display_name TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      last_seen_at BIGINT NOT NULL,
      left_at BIGINT,
      PRIMARY KEY(party_id,session_hash)
    )`);
    await query('CREATE INDEX IF NOT EXISTS zorvi_party_guest_presence ON zorvi_party_guests(party_id,last_seen_at DESC)');
    await query(`CREATE TABLE IF NOT EXISTS zorvi_party_guest_status (
      party_id TEXT NOT NULL,
      session_hash TEXT NOT NULL,
      provider_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('loading','opened','ready','playing','needs_tap','error')),
      updated_at BIGINT NOT NULL,
      PRIMARY KEY(party_id,session_hash),
      FOREIGN KEY(party_id,session_hash) REFERENCES zorvi_party_guests(party_id,session_hash) ON DELETE CASCADE
    )`);
    // Per-person, per-room readiness; never trust iframe load alone as playable video.
    await query(`CREATE TABLE IF NOT EXISTS zorvi_party_player_status (
      party_id TEXT NOT NULL REFERENCES zorvi_watch_parties(id) ON DELETE CASCADE,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider_id TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('loading','opened','ready','playing','needs_tap','error')),
      updated_at BIGINT NOT NULL,
      PRIMARY KEY(party_id,user_id)
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_admin_test_friends (
      admin_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_party_test_invites (
      party_id TEXT PRIMARY KEY REFERENCES zorvi_watch_parties(id) ON DELETE CASCADE,
      invited_by BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL
    )`);
    // Lazy sweep also runs on room requests, so inactive parties are removed even
    // after Render sleeps or restarts. The timer covers periods with no requests.
    await closeInactiveRooms();
    if (!roomSweep) {
      roomSweep=setInterval(() => {
        void closeInactiveRooms().catch(err => console.error('Zorvi room cleanup:', err.message));
      }, ROOM_SWEEP_INTERVAL_MS);
      roomSweep.unref?.();
    }
  }
  const friendRows = async me => (await query(`SELECT f.user_a,f.user_b,f.requested_by,f.status,f.created_at,
      su.username, u.id AS friend_id FROM zorvi_friendships f
      JOIN users u ON u.id=CASE WHEN f.user_a=$1 THEN f.user_b ELSE f.user_a END
      LEFT JOIN zorvi_social_users su ON su.user_id=u.id
      WHERE f.user_a=$1 OR f.user_b=$1 ORDER BY f.updated_at DESC LIMIT 250`,[me])).rows;
  function publicFriends(rows, me) {
    return rows.map(r=>({id:Number(r.friend_id),username:r.username||'Unnamed user',status:r.status,
      direction:r.status==='accepted'?'friend':Number(r.requested_by)===me?'outgoing':'incoming',created_at:Number(r.created_at)}));
  }
  app.get('/api/social/overview', requireUser, asyncHandler(async (req,res)=> {
    await closeInactiveRooms();
    const me=uid(req), myself=await user(me), people=publicFriends(await friendRows(me),me);
    const partyInvites=(await query(`SELECT i.party_id,i.status,p.title,p.media_type,p.media_id,p.expires_at,
       su.username AS host_username FROM zorvi_party_invites i
       JOIN zorvi_watch_parties p ON p.id=i.party_id
       LEFT JOIN zorvi_social_users su ON su.user_id=p.host_id
       WHERE i.user_id=$1 AND i.status='pending' AND p.ended_at IS NULL AND p.expires_at>$2
       ORDER BY i.created_at DESC LIMIT 30`,[me,since()])).rows.map(r=>({id:r.party_id,title:r.title,host:r.host_username||'Friend',media_type:r.media_type,expires_at:Number(r.expires_at)}));
    // Never expose the fixture, its controls, or its state to non-admin accounts.
    const admin = isAdmin(req);
    const fixtureEnabled = admin && await testFriendEnabled(me);
    if(fixtureEnabled)people.unshift({id:TEST_FRIEND_ID,username:TEST_FRIEND_NAME,
      status:'accepted',direction:'friend',test_bot:true,created_at:0});
    res.json({username:myself?.username||null,friends:people,party_invites:partyInvites,
      ...(admin?{admin_test:{enabled:fixtureEnabled}}:{})});
  }));
  // Admin-only simulated friend; cannot be used to create sessions, send email, or watch real media.
  app.post('/api/social/test-friend', requireUser, asyncHandler(async(req,res)=>{
    if(!isAdmin(req))return fail(res,403,'Admin access required.');
    if(!(await user(uid(req)))?.username)return fail(res,400,'Set your Friends username first.');
    await query(`INSERT INTO zorvi_admin_test_friends(admin_id,created_at) VALUES($1,$2)
      ON CONFLICT(admin_id) DO NOTHING`,[uid(req),since()]);
    res.json({success:true,username:TEST_FRIEND_NAME,test_bot:true});
  }));
  app.delete('/api/social/test-friend', requireUser, asyncHandler(async(req,res)=>{
    if(!isAdmin(req))return fail(res,403,'Admin access required.');
    await query('DELETE FROM zorvi_party_test_invites WHERE invited_by=$1',[uid(req)]);
    await query('DELETE FROM zorvi_admin_test_friends WHERE admin_id=$1',[uid(req)]);
    res.json({success:true});
  }));
  app.put('/api/social/username', requireUser, asyncHandler(async (req,res)=> {
    const name=req.body?.username,me=uid(req);
    if(!validName(name))return fail(res,400,validUsername());
    const earlier=await query('SELECT username_lower FROM zorvi_social_users WHERE user_id=$1',[me]);
    if(earlier.rowCount && earlier.rows[0].username_lower !== name.toLowerCase()) return fail(res,409,'Your username is already set. Contact support to change it.');
    try {await query(`INSERT INTO zorvi_social_users(user_id,username,username_lower,created_at)
      VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO NOTHING`,[me,name,name.toLowerCase(),since()]);}
    catch(e){if(e.code==='23505')return fail(res,409,'That username is already taken.');throw e;}
    res.json({success:true,username:(await user(me))?.username});
  }));
  app.post('/api/social/friend-requests',requireUser,asyncHandler(async(req,res)=>{
    const targetName=String(req.body?.username||'').trim();
    if(!validName(targetName))return fail(res,400,validUsername());
    const me=uid(req), own=await user(me);
    if(!own?.username)return fail(res,400,'Choose your username before adding friends.');
    const found=await query('SELECT user_id FROM zorvi_social_users WHERE username_lower=$1',[targetName.toLowerCase()]);
    if(!found.rowCount)return fail(res,404,'No account has that username.');
    const other=Number(found.rows[0].user_id);
    if(me===other)return fail(res,400,'You cannot add yourself.');
    const all=await friendRows(me);
    if(all.length>=200)return fail(res,409,'Friend and request limit reached.');
    const lo=Math.min(me,other),hi=Math.max(me,other),existing=all.find(x=>Number(x.user_a)===lo&&Number(x.user_b)===hi);
    if(existing)return fail(res,409,existing.status==='accepted'?'You are already friends.':'A friend request already exists.');
    await query(`INSERT INTO zorvi_friendships(user_a,user_b,requested_by,status,created_at,updated_at)
      VALUES($1,$2,$3,'pending',$4,$4) ON CONFLICT DO NOTHING`,[lo,hi,me,since()]);
    res.status(201).json({success:true});
  }));
  app.post('/api/social/friend-requests/:id/respond',requireUser,asyncHandler(async(req,res)=>{
    const other=Number(req.params.id),me=uid(req),accept=req.body?.accept;
    if(!validId(other)||other===me||typeof accept!=='boolean')return fail(res,400,'Invalid request.');
    const lo=Math.min(me,other),hi=Math.max(me,other);
    const q=accept?`UPDATE zorvi_friendships SET status='accepted',updated_at=$4
      WHERE user_a=$1 AND user_b=$2 AND requested_by<>$3 AND status='pending'`:
      `DELETE FROM zorvi_friendships WHERE user_a=$1 AND user_b=$2 AND requested_by<>$3 AND status='pending'`;
    const args=accept?[lo,hi,me,since()]:[lo,hi,me];
    const changed=await query(q,args);
    if(!changed.rowCount)return fail(res,404,'Friend request not found.');
    res.json({success:true});
  }));
  app.delete('/api/social/friends/:id', requireUser,asyncHandler(async(req,res)=>{
    const other=Number(req.params.id),me=uid(req);
    if(!validId(other)||other===me)return fail(res,400,'Invalid account.');
    const removed=await query('DELETE FROM zorvi_friendships WHERE user_a=$1 AND user_b=$2 AND status=$3',
      [Math.min(me,other),Math.max(me,other),'accepted']);
    if(!removed.rowCount)return fail(res,404,'Friendship not found.');
    res.json({success:true});
  }));
  async function isFriend(a,b) {
    const out=await query(`SELECT 1 FROM zorvi_friendships WHERE user_a=$1 AND user_b=$2 AND status='accepted'`,
      [Math.min(a,b),Math.max(a,b)]); return Boolean(out.rowCount);
  }
  async function partyFor(id){return (await query(`SELECT p.*,su.username AS host_username FROM zorvi_watch_parties p
    LEFT JOIN zorvi_social_users su ON su.user_id=p.host_id WHERE p.id=$1`,[id])).rows[0]||null;}
  const guestCookieName = id => `zorvi_party_guest_${id}`;
  const guestDigest = token => crypto.createHash('sha256').update(token).digest('hex');
  const guestCookie = req => {
    if(!roomId(req.params.id)) return null;
    const cookie = req.headers.cookie || '';
    return new RegExp(`(?:^|;\\s*)${guestCookieName(req.params.id)}=([a-f0-9]{64})(?:;|$)`).exec(cookie)?.[1] || null;
  };
  async function getGuest(req){
    const token = guestCookie(req);
    if(!token)return null;
    const result=await query(`SELECT party_id,session_hash,display_name,last_seen_at
      FROM zorvi_party_guests WHERE party_id=$1 AND session_hash=$2 AND left_at IS NULL`,
      [req.params.id,guestDigest(token)]);
    return result.rows[0]||null;
  }
  // Only these room endpoints permit a guest. Account management, creating rooms,
  // invitations, changing servers, playback commands and takeover remain requireUser.
  async function partyAccess(req,res,next){
    try{
      await closeInactiveRooms();
      req.user=await userFromRequest(req);
      req.partyGuest=await getGuest(req);
      if(!req.user&&!req.partyGuest)return fail(res,401,'Join this room first.');
      next();
    }catch(error){next(error);}
  }
  async function authorizedParty(req,res,requireJoined=true){
    await closeInactiveRooms();
    if(!roomId(req.params.id)) {fail(res,404,'Party not found.');return null;}
    const party=await partyFor(req.params.id);
    if(!party||party.ended_at||Number(party.expires_at)<=since()){fail(res,404,'Party not found.');return null;}
    const me=req.user?uid(req):null;
    if(me===Number(party.host_id)){req.partyActor={type:'host',id:me};return party;}
    if(me){
      const invitation=await query('SELECT status FROM zorvi_party_invites WHERE party_id=$1 AND user_id=$2',[party.id,me]);
      if(invitation.rowCount&&(!requireJoined||invitation.rows[0].status==='joined')&&
        !['declined','left'].includes(invitation.rows[0].status)){
        req.partyActor={type:'member',id:me};return party;
      }
    }
    if(req.partyGuest&&req.partyGuest.party_id===party.id){
      req.partyActor={type:'guest',id:`guest:${req.partyGuest.session_hash.slice(0,20)}`};
      return party;
    }
    fail(res,404,'Party not found.');return null;
  }
  const guestJoinLimit=new Map();
  app.get('/api/party/:id/public',asyncHandler(async(req,res)=>{
    if(!roomId(req.params.id))return fail(res,404,'Room not found.');
    await closeInactiveRooms();
    const p=await partyFor(req.params.id);
    if(!p||p.ended_at||Number(p.expires_at)<=since()||!p.guest_access_enabled)
      return fail(res,404,'This room is private or has ended.');
    // A public preview grants NO playback stream URL, user list, or control rights.
    res.json({guest_join_enabled:true,title:p.title,host:p.host_username||'Zorvi host',
      media_type:p.media_type,capacity:PARTY_MAX_MEMBERS});
  }));
  app.post('/api/party/:id/guest-access',requireUser,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    if(uid(req)!==Number(p.host_id))return fail(res,403,'Only the host can share the room.');
    if(typeof req.body?.enabled!=='boolean')return fail(res,400,'Choose whether guests can join.');
    const updated=await query(`UPDATE zorvi_watch_parties SET guest_access_enabled=$2
      WHERE id=$1 AND host_id=$3 AND ended_at IS NULL AND expires_at>$4`,
      [p.id,req.body.enabled,uid(req),since()]);
    if(!updated.rowCount)return fail(res,404,'Room not found.');
    notifyRoom(p.id);
    res.json({success:true,guest_join_enabled:req.body.enabled,
      share_url:`/party/${p.id}?guest=1`});
  }));
  app.post('/api/party/:id/guest-join',asyncHandler(async(req,res)=>{
    if(!roomId(req.params.id))return fail(res,404,'Room not found.');
    const name=typeof req.body?.name==='string'?req.body.name.trim().replace(/\s+/g,' '):'';
    if(!/^[A-Za-z0-9][A-Za-z0-9 _-]{1,23}$/.test(name))
      return fail(res,400,'Enter a nickname (2–24 letters, numbers, spaces, - or _).');
    const now=since(), ip=req.ip||'unknown';
    if(guestJoinLimit.size>5000)guestJoinLimit.clear();
    let limit=guestJoinLimit.get(ip);
    if(!limit||limit.until<=now)limit={count:0,until:now+5*60000};
    if(++limit.count>8)return fail(res,429,'Too many joins. Try again shortly.');
    guestJoinLimit.set(ip,limit);
    const existing=await getGuest(req);
    if(existing){
      await query('UPDATE zorvi_party_guests SET last_seen_at=$3 WHERE party_id=$1 AND session_hash=$2',
        [req.params.id,existing.session_hash,now]);
      return res.json({success:true,guest:true,already_joined:true});
    }
    const token=crypto.randomBytes(32).toString('hex'),hash=guestDigest(token);
    // Serialize guest joins with a locked room row; simultaneous public joins
    // cannot overfill a room shared with signed-in friends.
    let admitted=false,ended=false,full=false;
    await transaction(async client=>{
      const p=await client.query(`SELECT id,guest_access_enabled FROM zorvi_watch_parties
        WHERE id=$1 AND ended_at IS NULL AND expires_at>$2 FOR UPDATE`,[req.params.id,now]);
      if(!p.rowCount||!p.rows[0].guest_access_enabled){ended=true;return;}
      const count=await client.query(`SELECT (
        (SELECT COUNT(*) FROM zorvi_party_invites WHERE party_id=$1 AND status IN ('pending','joined')
          AND user_id<>(SELECT host_id FROM zorvi_watch_parties WHERE id=$1)) +
        (SELECT COUNT(*) FROM zorvi_party_test_invites WHERE party_id=$1) +
        (SELECT COUNT(*) FROM zorvi_party_guests WHERE party_id=$1 AND left_at IS NULL)
      )::int AS total`,[req.params.id]);
      if(Number(count.rows[0].total)>=PARTY_MAX_MEMBERS-1){full=true;return;}
      await client.query(`INSERT INTO zorvi_party_guests(party_id,session_hash,display_name,created_at,last_seen_at)
        VALUES($1,$2,$3,$4,$4)`,[req.params.id,hash,name,now]);
      admitted=true;
    });
    if(ended)return fail(res,404,'The guest link is closed or the room has ended.');
    if(full)return fail(res,409,'This room is full (8 people maximum).');
    if(!admitted)return fail(res,503,'Could not join this room.');
    const production=process.env.NODE_ENV==='production'||process.env.RENDER==='true';
    res.cookie(guestCookieName(req.params.id),token,{httpOnly:true,secure:production,
      sameSite:'lax',path:`/api/party/${req.params.id}`,maxAge:6*3600000});
    notifyRoom(req.params.id);
    res.status(201).json({success:true,guest:true});
  }));
    app.post('/api/party',requireUser,asyncHandler(async(req,res)=>{
    await closeInactiveRooms();
    const me=uid(req), type=req.body?.media_type, id=Number(req.body?.media_id),season=Number(req.body?.season_number||0),episode=Number(req.body?.episode_number||0);
    if(!['movie','tv'].includes(type)||!validId(id)||!Number.isInteger(season)||!Number.isInteger(episode)||
      (type==='movie'&&(season!==0||episode!==0))||(type==='tv'&&(season<1||episode<1||season>99||episode>999)))return fail(res,400,'Choose a valid movie or episode.');
    const provider=req.body?.provider_id||'vidspark';
    if(typeof provider!=='string'||!validProvider(provider))return fail(res,400,'Choose a valid movie server.');
    if(provider==='my-server'&&!videoSource({media_type:type,media_id:id,season_number:season,episode_number:episode}))
      return fail(res,400,'No media file is configured for this movie. Choose another server.');
    if(['vidspark','vidscene','vidsrcsh'].includes(provider)){
      const result=await availability(id,type,season,episode,provider);
      if(result!=='available')return fail(res,result==='unknown'?503:409,
        result==='unknown'?'Movie provider availability could not be verified. Please retry.':'This title is not currently available for Watch Together.');
    }
    const meRow=await user(me);if(!meRow?.username)return fail(res,400,'Choose a username on Friends before hosting.');
    const count=await query('SELECT COUNT(*)::int AS total FROM zorvi_watch_parties WHERE host_id=$1 AND ended_at IS NULL AND expires_at>$2',[me,since()]);
    if(Number(count.rows[0].total)>=3)return fail(res,429,'You already have three active parties. End one first.');
    const metadata=await tmdb(`/${type}/${id}`);
    if(type==='tv') {
      const seasons=Array.isArray(metadata?.seasons)?metadata.seasons:[];
      if(!seasons.some(item=>Number(item.season_number)===season && Number(item.episode_count)>0))
        return fail(res,400,'That season does not exist.');
      const episodes=await tmdb(`/tv/${id}/season/${season}`);
      if(!Array.isArray(episodes?.episodes)||!episodes.episodes.some(item=>Number(item.episode_number)===episode))
        return fail(res,400,'That episode does not exist.');
    }
    const title=String(metadata.title||metadata.name||'Untitled').slice(0,200);
    const poster=typeof metadata.poster_path==='string'&&/^\/[\w.-]+$/.test(metadata.poster_path)?metadata.poster_path:'';
    const token=crypto.randomBytes(16).toString('hex'),now=since();
    await query(`INSERT INTO zorvi_watch_parties
      (id,host_id,media_type,media_id,season_number,episode_number,title,poster_path,provider_id,
       is_playing,position_seconds,state_at,state_version,host_seen_at,created_at,expires_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,FALSE,0,$10,0,$10,$10,$11)`,
      [token,me,type,id,season,episode,title,poster,provider,now,now+6*3600000]);
    res.status(201).json({success:true,id:token,url:`/party/${token}`});
  }));
  app.get('/api/party/invites',requireUser,asyncHandler(async(req,res)=>{
    await closeInactiveRooms();
    const me=uid(req),rows=await query(`SELECT i.party_id,i.status,p.title,p.expires_at,su.username AS host
      FROM zorvi_party_invites i JOIN zorvi_watch_parties p ON p.id=i.party_id
      LEFT JOIN zorvi_social_users su ON su.user_id=p.host_id
      WHERE i.user_id=$1 AND i.status='pending' AND p.ended_at IS NULL AND p.expires_at>$2
      ORDER BY i.created_at DESC LIMIT 30`,[me,since()]);
    res.json({results:rows.rows.map(r=>({id:r.party_id,title:r.title,host:r.host||'Host'}))});
  }));
  app.get('/api/party/mine',requireUser,asyncHandler(async(req,res)=>{
    await closeInactiveRooms();
    const me=uid(req),now=since();
    const result=await query(`SELECT p.id,p.title,p.media_type,p.media_id,p.host_id,p.expires_at,
       su.username AS host_username,COALESCE(i.status,'host') AS status
       FROM zorvi_watch_parties p
       LEFT JOIN zorvi_party_invites i ON i.party_id=p.id AND i.user_id=$1
       LEFT JOIN zorvi_social_users su ON su.user_id=p.host_id
       WHERE (p.host_id=$1 OR i.status='joined') AND p.ended_at IS NULL AND p.expires_at>$2
       ORDER BY p.created_at DESC LIMIT 20`,[me,now]);
    res.json({results:result.rows.map(r=>({id:r.id,title:r.title,host:r.host_username||'Host',
      is_host:Number(r.host_id)===me,expires_at:Number(r.expires_at)}))});
  }));
  app.post('/api/party/:id/decline',requireUser,asyncHandler(async(req,res)=>{
    if(!roomId(req.params.id))return fail(res,404,'Invitation not found.');
    const result=await query(`UPDATE zorvi_party_invites SET status='declined'
      WHERE party_id=$1 AND user_id=$2 AND status='pending'`,[req.params.id,uid(req)]);
    if(!result.rowCount)return fail(res,404,'Invitation not found.');
    res.json({success:true});
  }));
  app.post('/api/party/:id/invite',requireUser,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    const me=uid(req),other=req.body?.user_id===TEST_FRIEND_ID?TEST_FRIEND_ID:Number(req.body?.user_id);
    const toTestBot = other===TEST_FRIEND_ID;
    if(me!==Number(p.host_id))return fail(res,403,'Only the host can invite.');
    if(toTestBot){
      if(!isAdmin(req)||!(await testFriendEnabled(me)))return fail(res,403,'Admin test friend is not enabled.');
    } else if(!validId(other)||other===me||!(await isFriend(me,other)))
      return fail(res,403,'Only accepted friends can be invited.');
    // Serialize signed-in invitations and guest-link admissions on the same room
    // row, so the combined headcount never exceeds eight.
    let result='not-found';
    await transaction(async client=>{
      const active=await client.query(`SELECT id FROM zorvi_watch_parties WHERE id=$1
        AND host_id=$2 AND ended_at IS NULL AND expires_at>$3 FOR UPDATE`,[p.id,me,since()]);
      if(!active.rowCount)return;
      const count=await client.query(`SELECT (
        (SELECT COUNT(*) FROM zorvi_party_invites WHERE party_id=$1 AND user_id<>$2 AND status IN ('pending','joined')) +
        (SELECT COUNT(*) FROM zorvi_party_test_invites WHERE party_id=$1) +
        (SELECT COUNT(*) FROM zorvi_party_guests WHERE party_id=$1 AND left_at IS NULL)
        )::int AS total`,[p.id,Number(p.host_id)]);
      if(Number(count.rows[0].total)>=PARTY_MAX_MEMBERS-1){result='full';return;}
      if(toTestBot){
        const added=await client.query(`INSERT INTO zorvi_party_test_invites(party_id,invited_by,created_at)
          VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,[p.id,me,since()]);
        result=added.rowCount?'added':'duplicate';
      }else{
        const added=await client.query(`INSERT INTO zorvi_party_invites(party_id,user_id,invited_by,status,created_at)
          VALUES($1,$2,$3,'pending',$4) ON CONFLICT DO NOTHING`,[p.id,other,me,since()]);
        result=added.rowCount?'added':'duplicate';
      }
    });
    if(result==='full')return fail(res,409,`Watch party is full (${PARTY_MAX_MEMBERS} people maximum).`);
    if(result==='not-found')return fail(res,404,'Room has ended.');
    if(result==='duplicate')return fail(res,409,'That person has already been invited.');
    res.status(201).json(toTestBot?{success:true,test_bot:true,auto_join_seconds:3}:{success:true});
  }));
  app.post('/api/party/:id/join',partyAccess,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res,false);if(!p)return;
    if(req.partyActor?.type==='guest'){
      await query(`UPDATE zorvi_party_guests SET last_seen_at=$3
        WHERE party_id=$1 AND session_hash=$2 AND left_at IS NULL`,
        [p.id,req.partyGuest.session_hash,since()]);
      return res.json({success:true,guest:true,party:safeRoom(p)});
    }
    const me=uid(req);
    if(me!==Number(p.host_id)){
      // A previously joined participant keeps access after host handover, even
      // if they are not friends with the newly promoted host.
      const existing=await query(`SELECT status FROM zorvi_party_invites
        WHERE party_id=$1 AND user_id=$2`,[p.id,me]);
      if(!existing.rowCount)return fail(res,403,'No valid invitation.');
      if(existing.rows[0].status==='pending'&&!(await isFriend(me,Number(p.host_id))))
        return fail(res,403,'You must be friends with the host.');
      const r=await query(`UPDATE zorvi_party_invites SET status='joined',last_seen_at=$3
        WHERE party_id=$1 AND user_id=$2 AND status IN ('pending','joined')`,[p.id,me,since()]);
      if(!r.rowCount)return fail(res,403,'Your invitation is no longer valid.');
    }
    res.json({success:true,party:safeRoom(p)});
  }));
  app.get('/api/party/:id',partyAccess,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    const isHost=req.partyActor?.type==='host';
    const isGuest=req.partyActor?.type==='guest';
    const members=await query(`SELECT i.user_id,i.status,i.last_seen_at,su.username FROM zorvi_party_invites i
      LEFT JOIN zorvi_social_users su ON su.user_id=i.user_id
      WHERE i.party_id=$1 AND ($2::boolean OR i.status='joined') ORDER BY i.created_at ASC`,[p.id,isHost]);
    const list=[{id:Number(p.host_id),username:p.host_username||'Host',role:'host',online:Number(p.host_seen_at)>since()-30000}];
    for(const row of members.rows){if(Number(row.user_id)===Number(p.host_id))continue;list.push({id:Number(row.user_id),username:row.username||'Friend',role:row.status,online:row.status==='joined'&&Number(row.last_seen_at)>since()-30000});}
    // Readiness is provider-specific and expires quickly if someone disconnects.
    const readyRows=await query(`SELECT user_id,provider_id,status,updated_at FROM zorvi_party_player_status WHERE party_id=$1`,[p.id]);
    const readiness=new Map(readyRows.rows.map(r=>[Number(r.user_id),r]));
    for(const member of list){
      if(!member.online)continue;
      const state=readiness.get(member.id);
      member.player_status=state&&state.provider_id===p.provider_id&&since()-Number(state.updated_at)<33000?state.status:'loading';
    }
    const guestRows=await query(`SELECT session_hash,display_name,last_seen_at FROM zorvi_party_guests
      WHERE party_id=$1 AND left_at IS NULL ORDER BY created_at ASC`,[p.id]);
    const guestStatus=await query(`SELECT session_hash,provider_id,status,updated_at
      FROM zorvi_party_guest_status WHERE party_id=$1`,[p.id]);
    const guestReadiness=new Map(guestStatus.rows.map(r=>[r.session_hash,r]));
    for(const guest of guestRows.rows){
      const player=guestReadiness.get(guest.session_hash);
      const online=Number(guest.last_seen_at)>since()-ROOM_PRESENCE_GRACE_MS;
      list.push({id:`guest:${guest.session_hash.slice(0,20)}`,username:guest.display_name,
        role:'joined',guest:true,online,
        player_status:online&&player&&player.provider_id===p.provider_id&&since()-Number(player.updated_at)<33000?player.status:'loading'});
    }
    const testInvite=await query('SELECT created_at FROM zorvi_party_test_invites WHERE party_id=$1',[p.id]);
    if(testInvite.rowCount){
      const joined=since()-Number(testInvite.rows[0].created_at)>=3000;
      list.push({id:TEST_FRIEND_ID,username:TEST_FRIEND_NAME,
        role:joined?'joined':'pending',online:joined,simulated:true});
    }
    res.json({party:safeRoom(p),members:list,viewer:{
      id:isGuest?req.partyActor.id:uid(req),host:isHost,guest:isGuest},server_now:since()});
  }));
  // A guest may report only their OWN player state; the host cannot forge guest readiness.
  app.post('/api/party/:id/player-status',partyAccess,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    const state=req.body?.status,provider=req.body?.provider_id;
    if(!['loading','opened','ready','playing','needs_tap','error'].includes(state)||provider!==p.provider_id)
      return fail(res,400,'Invalid player state.');
    const now=since();
    if(req.partyActor?.type==='guest'){
      await query(`INSERT INTO zorvi_party_guest_status(party_id,session_hash,provider_id,status,updated_at)
        VALUES($1,$2,$3,$4,$5)
        ON CONFLICT(party_id,session_hash) DO UPDATE SET provider_id=EXCLUDED.provider_id,
          status=EXCLUDED.status,updated_at=EXCLUDED.updated_at`,
        [p.id,req.partyGuest.session_hash,provider,state,now]);
    } else {
      await query(`INSERT INTO zorvi_party_player_status(party_id,user_id,provider_id,status,updated_at)
        VALUES($1,$2,$3,$4,$5)
        ON CONFLICT(party_id,user_id) DO UPDATE SET provider_id=EXCLUDED.provider_id,
          status=EXCLUDED.status,updated_at=EXCLUDED.updated_at`,[p.id,uid(req),provider,state,now]);
    }
    // Only notify on a change, not every 10-second liveness heartbeat.
    const last=req.body?.previous_status;
    if(last!==state)notifyRoom(p.id);
    res.json({success:true});
  }));
  app.get('/api/party/:id/events',partyAccess,asyncHandler(async(req,res)=>{
    const party=await authorizedParty(req,res);if(!party)return;
    let listeners=roomSubscribers.get(party.id);
    if(!listeners){listeners=new Set();roomSubscribers.set(party.id,listeners);}
    if(listeners.size>=32)return fail(res,429,'Too many room connections.');
    res.status(200);
    res.set({'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform',
      'Connection':'keep-alive','X-Accel-Buffering':'no'});
    res.flushHeaders?.();
    res.write('retry: 2500\n\n');
    listeners.add(res);
    const heartbeat=setInterval(()=>{try{res.write(': keepalive\n\n');}catch(_){res.end();}},20000);
    heartbeat.unref?.();
    res.on('close',()=>{
      clearInterval(heartbeat);listeners.delete(res);
      if(!listeners.size)roomSubscribers.delete(party.id);
    });
  }));
  app.post('/api/party/:id/presence',partyAccess,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    if(req.partyActor?.type==='guest')await query(`UPDATE zorvi_party_guests SET last_seen_at=$3
      WHERE party_id=$1 AND session_hash=$2 AND left_at IS NULL`,[p.id,req.partyGuest.session_hash,since()]);
    else if(req.partyActor?.type==='host')await query('UPDATE zorvi_watch_parties SET host_seen_at=$2 WHERE id=$1',[p.id,since()]);
    else await query('UPDATE zorvi_party_invites SET last_seen_at=$3 WHERE party_id=$1 AND user_id=$2',[p.id,uid(req),since()]);
    res.json({success:true});
  }));
  // A host navigating away is not the same as choosing End room. Mark the host
  // offline and pause everyone, while preserving the room for a guest to take over.
  // sendBeacon on pagehide calls this endpoint; the heartbeat timeout handles crashes.
  app.post('/api/party/:id/host-away',requireUser,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    if(uid(req)!==Number(p.host_id))return fail(res,403,'Only the host can leave as host.');
    const now=since();
    const changed=await query(`UPDATE zorvi_watch_parties SET
      position_seconds=LEAST(86400,position_seconds + CASE WHEN is_playing THEN GREATEST(0,$2-state_at)/1000.0 ELSE 0 END),
      is_playing=FALSE,host_seen_at=0,state_at=$2,state_version=state_version+1,
      control_version=control_version+1,control_action='pause'
      WHERE id=$1 AND host_id=$3 AND ended_at IS NULL AND expires_at>$2`,[p.id,now,uid(req)]);
    if(changed.rowCount)notifyRoom(p.id);
    res.json({success:true});
  }));
  // Compare-and-swap takeover. Only a joined guest may become host when the
  // previous host has been offline for at least 30s (or explicitly departed).
  // This prevents two guests from claiming the room simultaneously.
  app.post('/api/party/:id/take-host',requireUser,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    const me=uid(req),now=since(),former=Number(p.host_id);
    if(me===former)return fail(res,409,'You are already the host.');
    if(Number(p.host_seen_at)>now-30000)return fail(res,409,'The host is still connected.');
    const membership=await query(`SELECT 1 FROM zorvi_party_invites
      WHERE party_id=$1 AND user_id=$2 AND status='joined' AND last_seen_at>$3`,
      [p.id,me,now-45000]);
    if(!membership.rowCount)return fail(res,403,'Join the room before becoming host.');
    const changed=await query(`UPDATE zorvi_watch_parties SET host_id=$2,host_seen_at=$3,
      is_playing=FALSE,state_at=$3,state_version=state_version+1,
      control_version=control_version+1,control_action='pause'
      WHERE id=$1 AND host_id=$4 AND host_seen_at<=$5 AND ended_at IS NULL AND expires_at>$3
      RETURNING id`,[p.id,me,now,former,now-30000]);
    if(!changed.rowCount)return fail(res,409,'Someone else already became host or the old host returned.');
    // Keep the new host's original invite for audit, but exclude it from member counts.
    notifyRoom(p.id);
    res.json({success:true,host_id:me});
  }));
  // Host-selected source is authoritative for ALL guests. Changing source pauses the room
  // and resets its timeline, so old provider updates cannot look like a valid new stream.
  app.post('/api/party/:id/source',requireUser,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    if(uid(req)!==Number(p.host_id))return fail(res,403,'Only the host can change servers.');
    const provider=req.body?.provider_id;
    if(typeof provider!=='string'||!validProvider(provider))return fail(res,400,'Invalid movie server.');
    if(provider==='my-server'&&!videoSource(p))return fail(res,400,'No media file is configured for this title.');
    if(['vidspark','vidscene','vidsrcsh'].includes(provider)){
      const result=await availability(p.media_id,p.media_type,p.season_number,p.episode_number,provider);
      if(result!=='available')return fail(res,result==='unknown'?503:409,'This title is not currently verified for the synchronized server.');
    }
    const now=since();
    const changed=await query(`UPDATE zorvi_watch_parties SET provider_id=$2,is_playing=FALSE,
      position_seconds=0,state_at=$3,state_version=state_version+1,
      control_version=control_version+1,control_action='pause',host_seen_at=$3
      WHERE id=$1 AND host_id=$4 AND ended_at IS NULL AND expires_at>$3`,
      [p.id,provider,now,uid(req)]);
    if(!changed.rowCount)return fail(res,409,'The room changed before the server could be switched.');
    notifyRoom(p.id);
    res.json({success:true,provider_id:provider});
  }));
  app.post('/api/party/:id/state',requireUser,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    if(uid(req)!==Number(p.host_id))return fail(res,403,'Only the host controls playback.');
    const kind=req.body?.action,position=req.body?.position_seconds;
    // Reject a delayed command from the former source after a host changes servers.
    const expectedProvider=req.body?.provider_id;
    if(expectedProvider!==undefined&&expectedProvider!==p.provider_id)return fail(res,409,'The room server changed. Refresh and try again.');
    if(!['play','pause','seek','sync','resync','prepare'].includes(kind)||typeof position!=='number'||!Number.isFinite(position)||position<0||position>86400)
      return fail(res,400,'Invalid playback state.');
    // Prepare is only used by TV rooms: do not touch the working movie path.
    if(kind==='prepare'&&p.media_type!=='tv')return fail(res,400,'Playback preparation is only supported for episodes.');
    // Only the authenticated host may set this shared time, including from a documented player event.
    const playing=kind==='play'?true:(kind==='pause'||kind==='prepare')?false:kind==='resync'&&typeof req.body?.is_playing==='boolean'?req.body.is_playing:Boolean(p.is_playing);
    // Do not let a stale progress snapshot turn an in-progress episode start
    // into a playing room before the host iframe confirms playback.
    if(kind==='sync'&&p.media_type==='tv'&&p.control_action==='prepare')return res.json({success:true,ignored:true});
    const now=since();
    const updated=await query(`UPDATE zorvi_watch_parties SET is_playing=CASE WHEN $6 IN ('sync','seek') THEN is_playing ELSE $2 END,position_seconds=$3,state_at=$4,
      state_version=state_version+1,
      control_version=control_version+CASE WHEN $6='sync' THEN 0 ELSE 1 END,
      control_action=CASE WHEN $6='sync' THEN control_action WHEN $6='resync' THEN 'seek' ELSE $6 END,
      host_seen_at=$4
      WHERE id=$1 AND host_id=$5 AND ended_at IS NULL AND expires_at>$4 AND provider_id=$7
        AND ($6<>'sync' OR (control_version=$8 AND control_action<>'prepare'))`,
      [p.id,playing,Math.round(position*10)/10,now,uid(req),kind,p.provider_id,Number(p.control_version||0)]);
    if(!updated.rowCount){if(kind==='sync')return res.json({success:true,ignored:true});return fail(res,409,'The room changed. Refresh and try again.');}
    if(kind!=='sync')notifyRoom(p.id);
    res.json({success:true});
  }));
  // Cinema mode fills the Zorvi viewing area on all joined screens. Native OS/browser
  // fullscreen is deliberately not requested remotely: browsers require a local gesture.
  app.post('/api/party/:id/cinema',requireUser,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    if(uid(req)!==Number(p.host_id))return fail(res,403,'Only the host controls cinema mode.');
    if(typeof req.body?.enabled!=='boolean')return fail(res,400,'Invalid cinema mode.');
    const now=since();
    const changed=await query(`UPDATE zorvi_watch_parties SET cinema_mode=$2,
      state_version=state_version+1,host_seen_at=$3 WHERE id=$1 AND host_id=$4
      AND ended_at IS NULL AND expires_at>$3`,[p.id,req.body.enabled,now,uid(req)]);
    if(!changed.rowCount)return fail(res,404,'Party not found.');
    notifyRoom(p.id);res.json({success:true,cinema_mode:req.body.enabled});
  }));
  // Explicit room termination from Friends. Guests cannot end someone else's room.
  app.post('/api/party/:id/close',requireUser,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    if(uid(req)!==Number(p.host_id))return fail(res,403,'Only the host can close the room.');
    const updated=await query(`UPDATE zorvi_watch_parties SET ended_at=$2,is_playing=FALSE,position_seconds=0,state_at=$2
      WHERE id=$1 AND host_id=$3 AND ended_at IS NULL AND expires_at>$2`,
      [p.id,since(),uid(req)]);
    if(!updated.rowCount)return fail(res,404,'Room already closed.');
    notifyRoom(p.id);res.json({success:true,closed:true});
  }));
  app.post('/api/party/:id/leave',partyAccess,asyncHandler(async(req,res)=>{
    const p=await authorizedParty(req,res);if(!p)return;
    if(req.partyActor?.type==='guest'){
      await query(`UPDATE zorvi_party_guests SET left_at=$3,last_seen_at=$3
        WHERE party_id=$1 AND session_hash=$2`,[p.id,req.partyGuest.session_hash,since()]);
      res.clearCookie(guestCookieName(p.id),{path:`/api/party/${p.id}`,sameSite:'lax'});
    } else if(req.partyActor?.type==='host'){
      const changed=await query('UPDATE zorvi_watch_parties SET ended_at=$2,is_playing=FALSE,position_seconds=0,state_at=$2 WHERE id=$1 AND host_id=$3 AND ended_at IS NULL',[p.id,since(),uid(req)]);
      if(!changed.rowCount)return fail(res,409,'The room host changed. Refresh and try again.');
    }
    else await query(`UPDATE zorvi_party_invites SET status='left',last_seen_at=$3 WHERE party_id=$1 AND user_id=$2`,[p.id,uid(req),since()]);
    notifyRoom(p.id);res.json({success:true});
  }));
  return {init};
};
