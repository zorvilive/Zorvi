'use strict';
const { randomUUID } = require('node:crypto');

module.exports = ({ app, query, requireUser, asyncHandler, tmdb }) => {
  const route = (method, path, handler) => app[method](path, requireUser, asyncHandler(handler));
  const validShow = id => /^[1-9]\d{0,9}$/.test(id);
  const validTitle = id => typeof id === 'string' && /^(movie|tv)-[1-9]\d{0,9}$/.test(id);
  const cache = new Map();
  const upcomingCache = new Map();

  function loadUpcoming(kind, start, end) {
    const cached = upcomingCache.get(kind);
    if (cached?.start === start && cached.until > Date.now()) return cached.promise;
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
      for (const item of data.results) {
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
    upcomingCache.set(kind, { start, until: Date.now() + 15 * 60 * 1000, promise });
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
      return { name: show.name, episodes: [...(details.episodes || []), last, show.next_episode_to_air] };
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

  route('get', '/api/releases', async (req, res) => {
    const { rows } = await query('SELECT show_id FROM zorvi_follows WHERE user_id=$1 ORDER BY followed_at DESC LIMIT 30', [req.user.id]);
    const day = offset => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
    const today = day(0), cutoff = day(-7), upcoming = day(7);
    const releases = new Map();
    let unavailable = 0;
    for (let offset = 0; offset < rows.length; offset += 5) {
      await Promise.all(rows.slice(offset, offset + 5).map(async row => {
        const id = Number(row.show_id);
        const show = await loadShow(id).catch(() => null);
        if (!show) { unavailable++; return; }
        for (const ep of show.episodes) {
          if (!ep || !(ep.season_number > 0 && ep.episode_number > 0) ||
              !/^\d{4}-\d{2}-\d{2}$/.test(ep.air_date || '') || ep.air_date < cutoff || ep.air_date > upcoming) continue;
          const key = [id, ep.season_number, ep.episode_number].join(':');
          releases.set(key, { key, id, title: show.name, name: ep.name, date: ep.air_date,
            season: ep.season_number, episode: ep.episode_number, status: ep.air_date <= today ? 'aired' : 'upcoming' });
        }
      }));
    }
    res.json({ results: [...releases.values()].sort((a,b) => a.date.localeCompare(b.date)), unavailable });
  });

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
    await query('CREATE TABLE IF NOT EXISTS zorvi_shared_lists (id TEXT PRIMARY KEY, user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE, title TEXT NOT NULL, items JSONB NOT NULL, created_at BIGINT NOT NULL)');
    await query('CREATE TABLE IF NOT EXISTS zorvi_saved_lists (user_id BIGINT REFERENCES users(id) ON DELETE CASCADE, list_id TEXT REFERENCES zorvi_shared_lists(id) ON DELETE CASCADE, PRIMARY KEY(user_id,list_id))');
  };
};

