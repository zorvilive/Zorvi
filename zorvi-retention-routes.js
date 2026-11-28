'use strict';
const { randomUUID } = require('node:crypto');

module.exports = ({ app, query, requireUser, asyncHandler, tmdb, publicOrigin }) => {
  const route = (method, path, handler) => app[method](path, requireUser, asyncHandler(handler));
  const validShow = id => /^[1-9]\d{0,9}$/.test(id);
  const validTitle = id => typeof id === 'string' && /^(movie|tv)-[1-9]\d{0,9}$/.test(id);
  const cache = new Map();
  const mailKey = process.env.RESEND_API_KEY?.trim();
  const mailFrom = (process.env.NOTIFICATIONS_FROM || process.env.PASSWORD_RESET_FROM || '').trim();
  const origin = String(publicOrigin || process.env.PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL || '').trim();
  const DAY = 86400000;
  const validKey = id => /^[1-9]\d{0,9}:[1-9]\d{0,2}:[1-9]\d{0,3}$/.test(id);

  const upcomingCache = new Map();

  function loadUpcoming(kind, start, end) {
    const cached = upcomingCache.get(kind);
    if (cached?.start === start && cached.end === end && cached.until > Date.now()) return cached.promise;
    const dateField = kind === 'movie' ? 'release_date' : 'first_air_date';
    const dateFilter = kind === 'movie' ? 'primary_release_date' : 'first_air_date';
    const promise = tmdb('/discover/' + kind, {
      sort_by: 'popularity.desc',
      include_adult: false,
      [dateFilter + '.gte']: start,
      [dateFilter + '.lte']: end
    }).then(data => {
      const seen = new Set();
      const results = [];
      for (const item of Array.isArray(data?.results) ? data.results : []) {
        const date = item?.[dateField];
        if (!item || !validShow(item.id) || seen.has(item.id) || item.adult ||
            !(item.title || item.name) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            date < start || date > end) continue;
        seen.add(item.id);
        results.push({ ...item, media_type: kind, upcoming_date: date });
        if (results.length === 12) break;
      }
      return results;
    });
    upcomingCache.set(kind, { start, end, until: Date.now() + 15 * 60 * 1000, promise });
    promise.catch(() => {
      if (upcomingCache.get(kind)?.promise === promise) upcomingCache.delete(kind);
    });
    return promise;
  }

  // Fresh metadata is fetched on demand and cached per day, without a cron job.
  // A release date is NOT a guarantee that any streaming provider has a playable copy.
  const recentlyReleasedCache = new Map();
  function loadRecentlyReleased(kind, start, end) {
    const key = `${kind}:${start}:${end}`;
    const cached = recentlyReleasedCache.get(key);
    if (cached && cached.until > Date.now()) return cached.promise;
    const field = kind === 'movie' ? 'release_date' : 'first_air_date';
    const filter = kind === 'movie' ? 'primary_release_date' : 'first_air_date';
    const promise = tmdb('/discover/' + kind, {
      sort_by: 'popularity.desc', include_adult: 'false',
      [filter + '.gte']: start, [filter + '.lte']: end
    }).then(data => {
      const seen = new Set();
      const result = [];
      for (const item of Array.isArray(data?.results) ? data.results : []) {
        const date = item?.[field];
        if (!item || !validShow(item.id) || seen.has(item.id) || item.adult ||
            !item.poster_path || !(item.title || item.name) ||
            typeof date !== 'string' || date < start || date > end) continue;
        seen.add(item.id);
        result.push({ ...item, media_type: kind, released_date: date });
        if (result.length >= 12) break;
      }
      return result;
    });
    recentlyReleasedCache.set(key, { promise, until: Date.now() + 30 * 60 * 1000 });
    promise.catch(() => { if (recentlyReleasedCache.get(key)?.promise === promise) recentlyReleasedCache.delete(key); });
    if (recentlyReleasedCache.size > 8) recentlyReleasedCache.delete(recentlyReleasedCache.keys().next().value);
    return promise;
  }

  app.get('/api/just-released', asyncHandler(async (req, res) => {
    const now = Date.now();
    const start = new Date(now - 30 * 86400000).toISOString().slice(0, 10);
    const end = new Date(now).toISOString().slice(0, 10);
    const results = await Promise.allSettled([
      loadRecentlyReleased('movie', start, end),
      loadRecentlyReleased('tv', start, end)
    ]);
    if (results.every(result => result.status === 'rejected')) {
      return res.status(503).json({error: 'Latest releases temporarily unavailable.'});
    }
    res.set('Cache-Control', 'public, max-age=60');
    res.json({movies: results[0].status === 'fulfilled' ? results[0].value : null,
      series: results[1].status === 'fulfilled' ? results[1].value : null,
      updated_at: new Date().toISOString()});
  }));

  app.get('/api/coming-soon', asyncHandler(async (req, res) => {
    const now = Date.now();
    const start = new Date(now + 86400000).toISOString().slice(0, 10);
    const end = new Date(now + 90 * 86400000).toISOString().slice(0, 10);
    const [movies, series] = await Promise.allSettled([
      loadUpcoming('movie', start, end),
      loadUpcoming('tv', start, end)
    ]);
    if (movies.status === 'rejected' && series.status === 'rejected') {
      return res.status(503).json({ error: 'Coming Soon is temporarily unavailable.' });
    }
    res.set('Cache-Control', 'public, max-age=60');
    res.json({ movies: movies.status === 'fulfilled' ? movies.value : null, series: series.status === 'fulfilled' ? series.value : null, updated_at: new Date().toISOString() });
  }));

  function loadShow(id) {
    const cached = cache.get(id);
    if (cached?.until > Date.now()) return cached.promise;
    if (cache.size >= 500) cache.delete(cache.keys().next().value);
    const promise = tmdb('/tv/' + id).then(async show => {
      const last = show.last_episode_to_air;
      const season = last?.season_number;
      const details = season > 0 ? await tmdb('/tv/' + id + '/season/' + season).catch(() => ({})) : {};
      return { name: show.name, episodes: [...(Array.isArray(details.episodes) ? details.episodes : []), last, show.next_episode_to_air] };
    });
    cache.set(id, { promise, until: Date.now() + 900000 });
    promise.catch(() => { if (cache.get(id)?.promise === promise) cache.delete(id); });
    return promise;
  }

  route('get', '/api/follows', async (req, res) => {
    const { rows } = await query('SELECT show_id FROM zorvi_follows WHERE user_id=$1 ORDER BY followed_at DESC', [req.user.id]);
    res.json({ ids: rows.map(row => Number(row.show_id)) });
  });

  for (const method of ['put', 'delete']) route(method, '/api/follows/:id', async (req, res) => {
    if (!validShow(req.params.id)) return res.status(400).json({ error: 'Invalid show' });
    const args = [req.user.id, Number(req.params.id)];
    if (method === 'delete') {
      await query('DELETE FROM zorvi_follows WHERE user_id=$1 AND show_id=$2', args);
      await query('DELETE FROM zorvi_release_notices WHERE user_id=$1 AND show_id=$2', args);
    } else {
      const show = await loadShow(args[1]).catch(() => null);
      if (!show?.name) return res.status(503).json({ error: 'Could not verify this show. Try again shortly.' });
      const result = await query('INSERT INTO zorvi_follows SELECT $1,$2,$3 WHERE (SELECT count(*) FROM zorvi_follows WHERE user_id=$1)<30 ON CONFLICT DO NOTHING', [...args, Date.now()]);
      if (!result.rowCount && !(await query('SELECT 1 FROM zorvi_follows WHERE user_id=$1 AND show_id=$2', args)).rowCount) {
        return res.status(409).json({ error: 'You can follow up to 30 shows.' });
      }
    }
    res.status(204).end();
  });

  // Episode notifications are stored per account. Client-side localStorage cannot
  // reliably synchronize unread badges between browsers or Fire TV devices.
  const dates = () => {
    const today = new Date().toISOString().slice(0,10);
    return { today, cutoff: new Date(Date.now()-30*DAY).toISOString().slice(0,10),
      upcoming: new Date(Date.now()+14*DAY).toISOString().slice(0,10) };
  };

  async function syncUserReleases(userId, knownFollows) {
    const follows = knownFollows || (await query(
      'SELECT show_id,followed_at FROM zorvi_follows WHERE user_id=$1 ORDER BY followed_at DESC LIMIT 30', [userId])).rows;
    const {today,cutoff,upcoming}=dates();
    const episodes=new Map();
    let unavailable=0;
    // Bounded concurrency, TMDB responses shared across accounts by the existing cache.
    for(let i=0;i<follows.length;i+=5){
      await Promise.all(follows.slice(i,i+5).map(async row=>{
        const id=Number(row.show_id);
        const show=await loadShow(id).catch(()=>null);
        if(!show?.name){unavailable++;return;}
        const followedOn=new Date(Number(row.followed_at)||Date.now()).toISOString().slice(0,10);
        for(const ep of show.episodes){
          if(!(ep?.season_number>0 && ep?.episode_number>0) ||
              !/^\d{4}-\d{2}-\d{2}$/.test(ep.air_date||'') ||
              ep.air_date<cutoff || ep.air_date>upcoming) continue;
          const key=[id,ep.season_number,ep.episode_number].join(':');
          const isAired=ep.air_date<=today;
          episodes.set(key,{key,id,title:show.name,name:ep.name||'',date:ep.air_date,
            season:ep.season_number,episode:ep.episode_number,status:isAired?'aired':'upcoming'});
          // Never back-notify someone about episodes already released before following.
          if(isAired && ep.air_date>=followedOn){
            await query(`INSERT INTO zorvi_release_notices
              (user_id,show_id,season_number,episode_number,show_title,episode_title,air_date,created_at)
              VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING`,
              [userId,id,ep.season_number,ep.episode_number,show.name.slice(0,250),
                String(ep.name||'').slice(0,250),ep.air_date,Date.now()]);
          }
        }
      }));
    }
    return {results:[...episodes.values()].sort((a,b)=>a.date.localeCompare(b.date)),unavailable};
  }

  async function getNotices(userId){
    const {rows}=await query(`SELECT show_id,season_number,episode_number,show_title,episode_title,air_date,
      created_at,seen_at FROM zorvi_release_notices WHERE user_id=$1
      ORDER BY air_date DESC,created_at DESC LIMIT 60`,[userId]);
    return rows.map(row=>({key:[row.show_id,row.season_number,row.episode_number].join(':'),
      id:Number(row.show_id),season:row.season_number,episode:row.episode_number,
      title:row.show_title,name:row.episode_title,date:row.air_date,status:'aired',
      unread:row.seen_at===null}));
  }
  // Request fulfillment alerts are separate from episode-release notices,
  // and belong strictly to the account which submitted each request.
  async function getRequestNotices(userId){
    const {rows}=await query(`SELECT n.request_id,n.created_at,n.seen_at,
      r.title,r.media_type
      FROM zorvi_title_request_notices n
      JOIN zorvi_title_requests r ON r.id=n.request_id
      WHERE n.user_id=$1 ORDER BY n.created_at DESC,n.request_id DESC LIMIT 60`,[userId]);
    return rows.map(row=>({id:String(row.request_id),title:row.title,
      media_type:row.media_type,created_at:Number(row.created_at),
      unread:row.seen_at===null}));
  }
  async function getPreferences(userId){
    const {rows}=await query('SELECT email_weekly FROM zorvi_notification_preferences WHERE user_id=$1',[userId]);
    return {email_weekly:rows[0]?.email_weekly===true, email_available:Boolean(mailKey&&mailFrom&&origin.startsWith('https://'))};
  }

  route('get','/api/releases',async(req,res)=>{
    const feed=await syncUserReleases(req.user.id);
    const [notifications,request_notifications,preferences]=await Promise.all([
      getNotices(req.user.id),getRequestNotices(req.user.id),getPreferences(req.user.id)
    ]);
    res.json({...feed,notifications,request_notifications,
      unread_count:notifications.filter(ep=>ep.unread).length+
        request_notifications.filter(item=>item.unread).length,preferences});
  });

  route('post','/api/notifications/read',async(req,res)=>{
    const keys=req.body?.keys;
    if(!Array.isArray(keys)||keys.length>60||!keys.every(k=>typeof k==='string'&&validKey(k)))
      return res.status(400).json({error:'Invalid notification selection.'});
    const unique=[...new Set(keys)];
    if(unique.length){
      const chunks=unique.map(k=>k.split(':').map(Number));
      for(const [showId,season,episode] of chunks){
        await query(`UPDATE zorvi_release_notices SET seen_at=COALESCE(seen_at,$5)
          WHERE user_id=$1 AND show_id=$2 AND season_number=$3 AND episode_number=$4`,
          [req.user.id,showId,season,episode,Date.now()]);
      }
    }
    res.status(204).end();
  });
  // A user can only mark their own request notices as seen. An admin cannot
  // target somebody else's inbox through this endpoint.
  route('get','/api/notifications/requests',async(req,res)=>{
    const includeEpisodes=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').split(':')[0].toLowerCase())&&req.query.episodes==='1';
    const [notifications,episodes]=await Promise.all([getRequestNotices(req.user.id),includeEpisodes?getNotices(req.user.id):Promise.resolve(null)]);
    res.set('Cache-Control','private, no-store').json({notifications,unread_count:notifications.filter(item=>item.unread).length,...(includeEpisodes?{episode_notifications:episodes}:{})});
  });

  route('post','/api/notifications/request-read',async(req,res)=>{
    const ids=req.body?.ids;
    if(!Array.isArray(ids)||ids.length>60||
       !ids.every(id=>typeof id==='string'&&/^[1-9]\d{0,14}$/.test(id)))
      return res.status(400).json({error:'Invalid request notification selection.'});
    const unique=[...new Set(ids)];
    if(unique.length) await query(`UPDATE zorvi_title_request_notices
      SET seen_at=COALESCE(seen_at,$3)
      WHERE user_id=$1 AND request_id=ANY($2::BIGINT[])`,
      [req.user.id,unique,Date.now()]);
    res.status(204).end();
  });

  route('get','/api/notifications/preferences',async(req,res)=>{res.json({preferences:await getPreferences(req.user.id)});});
  route('put','/api/notifications/preferences',async(req,res)=>{
    const enabled=req.body?.email_weekly;
    if(typeof enabled!=='boolean')return res.status(400).json({error:'Invalid email preference.'});
    if(enabled && !(mailKey&&mailFrom&&origin.startsWith('https://')))
      return res.status(503).json({error:'Email digests are not configured yet.'});
    await query(`INSERT INTO zorvi_notification_preferences(user_id,email_weekly,last_digest_at)
       VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET email_weekly=EXCLUDED.email_weekly,
       last_digest_at=CASE WHEN NOT zorvi_notification_preferences.email_weekly AND EXCLUDED.email_weekly
       THEN EXCLUDED.last_digest_at ELSE zorvi_notification_preferences.last_digest_at END`,
       [req.user.id,enabled,Date.now()]);
    res.json({preferences:await getPreferences(req.user.id)});
  });

  // Best-effort scheduled digest sweep. Requires a running server; on sleeping hosts,
  // email schedules need an external job runner. Never email without explicit opt-in.
  let sweeping=false;
  async function sendWeeklyDigests(){
    if(sweeping||!mailKey||!mailFrom||!origin.startsWith('https://'))return;
    sweeping=true;
    try{
      const now=Date.now();
      const {rows}=await query(`SELECT p.user_id,u.email FROM zorvi_notification_preferences p
        JOIN users u ON u.id=p.user_id
        WHERE p.email_weekly=TRUE AND p.last_digest_at < $1 AND p.claim_until < $2
        ORDER BY p.last_digest_at ASC LIMIT 15`,[now-7*DAY,now]);
      for(const row of rows){
        const locked=await query(`UPDATE zorvi_notification_preferences SET claim_until=$3
          WHERE user_id=$1 AND email_weekly=TRUE AND claim_until < $2 AND last_digest_at < $4
          RETURNING last_digest_at`,[row.user_id,Date.now(),Date.now()+15*60000,Date.now()-7*DAY]);
        if(!locked.rowCount)continue;
        try{
          const since=Number(locked.rows[0].last_digest_at);
          const notices=(await query(`SELECT show_title,episode_title,season_number,episode_number,air_date
            FROM zorvi_release_notices WHERE user_id=$1 AND created_at>$2 ORDER BY created_at DESC LIMIT 20`,
            [row.user_id,since])).rows;
          if(!notices.length){
            await query('UPDATE zorvi_notification_preferences SET last_digest_at=$2,claim_until=0 WHERE user_id=$1',[row.user_id,Date.now()]);
            continue;
          }
          const body=['Your followed shows have new episode announcements:', '',
            ...notices.map(ep=>`${ep.show_title} — S${ep.season_number} E${ep.episode_number}${ep.episode_title?' · '+ep.episode_title:''} (aired ${ep.air_date}; playback not verified)`),
            '',`Manage notifications or turn off weekly emails: ${new URL('/profile/settings',origin).href}`].join('\n');
          const response=await fetch('https://api.resend.com/emails',{
            method:'POST',headers:{Authorization:'Bearer '+mailKey,'Content-Type':'application/json'},
            signal:AbortSignal.timeout(12000),body:JSON.stringify({from:mailFrom,to:[row.email],
              subject:'Your weekly Zorvi episode updates',text:body})
          });
          await response.body?.cancel();
          if(!response.ok)throw new Error('Notification provider rejected request '+response.status);
          await query('UPDATE zorvi_notification_preferences SET last_digest_at=$2,claim_until=0 WHERE user_id=$1',[row.user_id,Date.now()]);
        }catch(error){
          console.warn('Zorvi weekly digest delivery could not be confirmed:',error.message);
          await query('UPDATE zorvi_notification_preferences SET claim_until=0 WHERE user_id=$1',[row.user_id]).catch(()=>{});
        }
      }
    }finally{sweeping=false;}
  }
  // Persist the cursor across deploys. Every cycle walks all follower accounts,
  // with a bounded batch and concurrency rather than a permanent first-500 cap.
  let sweepingReleases=false;
  async function scheduledSweep(){
    if(sweepingReleases)return;
    sweepingReleases=true;
    try{
      const now=Date.now();
      const state=(await query('SELECT cursor_id,next_at FROM zorvi_release_sweep_state WHERE singleton=TRUE')).rows[0];
      if(!state||Number(state.next_at)>now)return;
      const {rows}=await query('SELECT DISTINCT user_id FROM zorvi_follows WHERE user_id>$1 ORDER BY user_id LIMIT 50',[state.cursor_id]);
      for(let i=0;i<rows.length;i+=2){
        await Promise.all(rows.slice(i,i+2).map(row=>syncUserReleases(row.user_id).catch(()=>{
          console.error(JSON.stringify({level:'error',event:'episode_refresh_failed'}));
        })));
      }
      const completed=rows.length<50;
      await query('UPDATE zorvi_release_sweep_state SET cursor_id=$1,next_at=$2 WHERE singleton=TRUE',
        [completed?0:rows[rows.length-1].user_id,Date.now()+(completed?6*60*60000:60000)]);
      await sendWeeklyDigests();
    }finally{sweepingReleases=false;}
  }

  route('get', '/api/shared-lists', async (req, res) => {
    const { rows } = await query(`SELECT l.id,l.title,l.user_id=$1 AS owned,l.created_at,jsonb_array_length(l.items) AS item_count,l.items->0->>'image' AS cover_image,l.items->1->>'image' AS cover_image_2,l.items->2->>'image' AS cover_image_3 FROM zorvi_shared_lists l LEFT JOIN zorvi_saved_lists s ON s.list_id=l.id AND s.user_id=$1 WHERE l.user_id=$1 OR s.user_id=$1 ORDER BY l.created_at DESC`, [req.user.id]);
    res.json({ results: rows });
  });

  route('post', '/api/shared-lists', async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const ids = req.body?.ids;
    if (!title || title.length > 80 || title.includes('\u0000') || !Array.isArray(ids) || !ids.length || ids.length > 50 || !ids.every(validTitle)) {
      return res.status(400).json({ error: 'Name your list and choose 1–50 titles from My List.' });
    }
    const selected = [...new Set(ids)];
    const { rows } = await query('SELECT item_id,data FROM watchlist WHERE user_id=$1 AND item_id=ANY($2::text[])', [req.user.id, selected]);
    const items = new Map(rows.map(row => [row.item_id, row.data]));
    if (!selected.every(key => items.has(key))) return res.status(400).json({ error: 'Some titles are no longer in My List.' });
    const id = randomUUID();
    const result = await query('INSERT INTO zorvi_shared_lists SELECT $1,$2,$3,$4,$5 WHERE (SELECT count(*) FROM zorvi_shared_lists WHERE user_id=$2)<30',
      [id, req.user.id, title, JSON.stringify(selected.map(key => items.get(key))), Date.now()]);
    if (!result.rowCount) return res.status(409).json({ error: 'You can publish up to 30 lists.' });
    res.status(201).json({ id });
  });

  // Publish a curated movie playlist without modifying the user's personal My List.
  // Every submitted TMDB ID is revalidated on the server; client poster/title data
  // is never accepted as authoritative. Auth and 30-list cap match the normal route.
  route('post', '/api/shared-lists/suggested', async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const ids = req.body?.ids;
    if (!title || title.length > 80 || title.includes('\u0000') || !Array.isArray(ids) ||
        ids.length < 1 || ids.length > 10 || !ids.every(id => typeof id === 'string' && /^movie-[1-9]\d{0,9}$/.test(id)) ||
        new Set(ids).size !== ids.length) {
      return res.status(400).json({ error: 'Choose 1–10 movies and give your playlist a name.' });
    }
    const movies = [];
    try {
      for (let offset = 0; offset < ids.length; offset += 4) {
        const batch = await Promise.all(ids.slice(offset, offset + 4).map(id => tmdb('/movie/' + id.slice(6))));
        for (let i = 0; i < batch.length; i++) {
          const movie = batch[i];
          const id = ids[offset + i];
          if (!movie || movie.adult === true || !movie.title || !validShow(movie.id) ||
              'movie-' + movie.id !== id) {
            return res.status(400).json({ error: 'One of these movies could not be verified.' });
          }
          const date = String(movie.release_date || '');
          const safePath = value => /^\/[A-Za-z0-9_.-]+$/.test(value || '') ? value : '';
          movies.push({
            id, title: String(movie.title).slice(0, 250), type: 'Movie',
            genres: (movie.genres || []).map(g => String(g.name || '')).filter(Boolean).join(', ').slice(0, 250),
            year: /^\d{4}/.test(date) ? date.slice(0, 4) : 'TBA', duration: 'Movie',
            rating: Number(movie.vote_average || 0).toFixed(1) + '/10',
            description: String(movie.overview || 'No description').slice(0, 3000),
            badge: 'PLAYLIST',
            image: safePath(movie.poster_path) ? 'https://image.tmdb.org/t/p/w500' + movie.poster_path : '',
            backdrop: safePath(movie.backdrop_path) ? 'https://image.tmdb.org/t/p/w1280' + movie.backdrop_path : ''
          });
        }
      }
    } catch (error) {
      console.warn('Could not verify playlist movies:', error.message);
      return res.status(503).json({ error: 'Movie information is temporarily unavailable. Try again.' });
    }
    const id = randomUUID();
    const result = await query('INSERT INTO zorvi_shared_lists SELECT $1,$2,$3,$4,$5 WHERE (SELECT count(*) FROM zorvi_shared_lists WHERE user_id=$2)<30',
      [id, req.user.id, title, JSON.stringify(movies), Date.now()]);
    if (!result.rowCount) return res.status(409).json({ error: 'You can publish up to 30 lists.' });
    res.status(201).json({ id });
  });

  app.get('/api/shared-lists/:id', asyncHandler(async (req, res) => {
    const { rows } = await query('SELECT id,title,items,created_at FROM zorvi_shared_lists WHERE id=$1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'List unavailable' });
    res.json(rows[0]);
  }));

  route('put', '/api/shared-lists/:id/save', async (req, res) => {
    const result = await query('INSERT INTO zorvi_saved_lists SELECT $1,id FROM zorvi_shared_lists WHERE id=$2 ON CONFLICT DO NOTHING', [req.user.id, req.params.id]);
    if (!result.rowCount && !(await query('SELECT 1 FROM zorvi_shared_lists WHERE id=$1', [req.params.id])).rowCount) {
      return res.status(404).json({ error: 'List unavailable' });
    }
    res.status(204).end();
  });

  route('delete', '/api/shared-lists/:id', async (req, res) => {
    await query('DELETE FROM zorvi_shared_lists WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    await query('DELETE FROM zorvi_saved_lists WHERE list_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    res.status(204).end();
  });

  return async () => {
    await query('CREATE TABLE IF NOT EXISTS zorvi_follows (user_id BIGINT REFERENCES users(id) ON DELETE CASCADE, show_id BIGINT, followed_at BIGINT NOT NULL, PRIMARY KEY(user_id,show_id))');
    await query(`CREATE TABLE IF NOT EXISTS zorvi_release_notices (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      show_id BIGINT NOT NULL, season_number INTEGER NOT NULL, episode_number INTEGER NOT NULL,
      show_title TEXT NOT NULL,episode_title TEXT NOT NULL,air_date TEXT NOT NULL,
      created_at BIGINT NOT NULL,seen_at BIGINT,
      PRIMARY KEY(user_id,show_id,season_number,episode_number))`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_notices_recent ON zorvi_release_notices(user_id,created_at DESC)`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_notification_preferences (
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      email_weekly BOOLEAN NOT NULL DEFAULT FALSE,last_digest_at BIGINT NOT NULL DEFAULT 0,
      claim_until BIGINT NOT NULL DEFAULT 0)`);

    await query('CREATE TABLE IF NOT EXISTS zorvi_shared_lists (id TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, items JSONB NOT NULL, created_at BIGINT NOT NULL)');
    await query('CREATE TABLE IF NOT EXISTS zorvi_saved_lists (user_id BIGINT REFERENCES users(id) ON DELETE CASCADE, list_id TEXT REFERENCES zorvi_shared_lists(id) ON DELETE CASCADE, PRIMARY KEY(user_id,list_id))');
    await query('CREATE TABLE IF NOT EXISTS zorvi_release_sweep_state (singleton BOOLEAN PRIMARY KEY CHECK(singleton),cursor_id BIGINT NOT NULL DEFAULT 0,next_at BIGINT NOT NULL DEFAULT 0)');
    await query('INSERT INTO zorvi_release_sweep_state(singleton) VALUES(TRUE) ON CONFLICT DO NOTHING');
    // This timer supplements, but does not replace, a proper always-on scheduler.
    const startSweep=setTimeout(()=>scheduledSweep().catch(error=>console.warn('Zorvi release sweep:',error.message)),90000);
    startSweep.unref?.();
    const recurring=setInterval(()=>scheduledSweep().catch(()=>console.error(JSON.stringify({level:'error',event:'episode_sweep_failed'}))),60000);
    recurring.unref?.();
  };
};

