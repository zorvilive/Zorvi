'use strict';

const trackId = /^[A-Za-z0-9_-]{11}$/;
const starterTracks = [
  ['5NV6Rdv1a3I', 'Get Lucky', 'Daft Punk feat. Pharrell Williams & Nile Rodgers', 'Electronic'],
  ['4NRXx6U8ABQ', 'Blinding Lights', 'The Weeknd', 'Pop'],
  ['viimfQi_pUw', 'ocean eyes', 'Billie Eilish', 'Pop'],
  ['TUVcZfQe-Kw', 'Levitating', 'Dua Lipa feat. DaBaby', 'Pop'],
  ['tvTRZJ-4EyI', 'HUMBLE.', 'Kendrick Lamar', 'Hip-hop'],
  ['mRD0-GxqHVo', 'Heat Waves', 'Glass Animals', 'Alternative'],
  ['dvgZkm1xWPE', 'Viva La Vida', 'Coldplay', 'Alternative'],
  ['1w7OgIMMRc4', "Sweet Child O' Mine", "Guns N' Roses", 'Rock'],
  ['YQHsXMglC9A', 'Hello', 'Adele', 'Pop'],
  ['pXRviuL6vMY', 'Stressed Out', 'twenty one pilots', 'Alternative'],
  ['a0ul-BghOAs', 'Black Out Days', 'Phantogram', 'Electronic'],
  ['qU9mHegkTc4', '505', 'Arctic Monkeys', 'Rock']
].map(([id, title, artist, genre]) => ({ id, title, artist, genre, provider: 'youtube' }));
const starterAudio = [
  ['J7Xb000', 'Murder She Wrote', 'Brooke Evers', 'House', '/brookeevers/murder-she-wrote'],
  ['AK3w5q0', '140 Mix (Audius Exclusive Songs/Artists)', '@iLLPeTiLL', 'Dubstep', '/iLLPeTiLL/illpetill-140-mix-audius-exclusive-songsartists']
].map(([id, title, artist, genre, permalink]) => ({ id, title, artist, genre, permalink, provider: 'audius' }));

function plainText(value) {
  if (typeof value !== 'string') return '';
  const entities = { '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' };
  return value.replace(/&(?:amp|quot|lt|gt|#39);/g, entity => entities[entity]).trim().slice(0, 180);
}

async function searchAudius(query) {
  const url = new URL(query ? 'https://api.audius.co/v1/tracks/search' : 'https://api.audius.co/v1/tracks/trending');
  url.search = new URLSearchParams({ app_name: 'Zorvi', limit: '12', ...(query && { query }) });
  const response = await fetch(url, { signal: AbortSignal.timeout(4500) });
  if (!response.ok) return null;
  const data = await response.json();
  if (!Array.isArray(data.data)) return null;
  return data.data.filter(track => track?.is_streamable === true && track.access?.stream === true &&
    typeof track.id === 'string' && /^[A-Za-z0-9]{1,16}$/.test(track.id) && plainText(track.title))
    .slice(0, 12).map(track => ({
      id: track.id, title: plainText(track.title), artist: plainText(track.user?.name) || 'Audius artist',
      genre: plainText(track.genre), provider: 'audius',
      artwork: typeof track.artwork?.['480x480'] === 'string' ? track.artwork['480x480'].slice(0, 2048) : '',
      permalink: typeof track.permalink === 'string' && /^\/[A-Za-z0-9_@.%-]+\/[A-Za-z0-9_.%-]+$/.test(track.permalink)
        ? track.permalink : ''
    }));
}

module.exports = function installMusicRoutes(app) {
  const key = process.env.YOUTUBE_API_KEY?.trim();
  const cache = new Map();
  const pending = new Map();
  let pausedUntil = 0;

  async function searchYouTube(query) {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.search = new URLSearchParams({
      q: query, part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: '20',
      videoEmbeddable: 'true', videoSyndicated: 'true', safeSearch: 'moderate',
      fields: 'items(id/videoId,snippet(title,channelTitle))'
    });
    const response = await fetch(url, {
      headers: { 'X-Goog-Api-Key': key }, signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) {
      pausedUntil = Date.now() + ([403, 429].includes(response.status) ? 60000 : 10000);
      return null;
    }
    const data = await response.json();
    if (!Array.isArray(data.items)) return null;
    const tracks = new Map();
    for (const item of data.items) {
      const id = item?.id?.videoId;
      const title = plainText(item?.snippet?.title);
      if (typeof id !== 'string' || !trackId.test(id) || !title || tracks.has(id)) continue;
      tracks.set(id, { id, title, artist: plainText(item.snippet.channelTitle) || 'YouTube', genre: '', provider: 'youtube' });
    }
    return [...tracks.values()];
  }

  app.get('/api/music/tracks', async (req, res) => {
    const rawQuery = req.query.q ?? '';
    if (typeof rawQuery !== 'string' || rawQuery.length > 100) {
      return res.status(400).json({ error: 'Enter a search of up to 100 characters.' });
    }
    const query = rawQuery.trim().replace(/\s+/g, ' ');
    const term = query.toLowerCase();
    const local = [...starterAudio, ...starterTracks].filter(track => term.split(' ').every(word =>
      `${track.title} ${track.artist} ${track.genre}`.toLowerCase().includes(word)));
    const existing = cache.get(term);
    if (existing?.expires > Date.now()) return res.json(existing.result);
    let job = pending.get(term);
    if (!job && pending.size < 4) {
      const wantsYouTube = Boolean(key && term);
      const youtube = wantsYouTube && Date.now() >= pausedUntil
        ? searchYouTube(query).catch(() => { pausedUntil = Date.now() + 10000; return null; })
        : null;
      job = Promise.all([searchAudius(query).catch(() => null), youtube]).then(([audio, videos]) => {
        const ranked = term ? [...(videos || []), ...local, ...(audio || [])] : [...(audio || []), ...local];
        const seen = new Set();
        const result = {
          tracks: ranked.filter(track => {
            const id = track.provider + ':' + track.id;
            if (seen.has(id)) return false;
            seen.add(id);
            return true;
          }),
          searchUnavailable: Boolean(term && !audio && !videos)
        };
        cache.delete(term);
        if (cache.size >= 120) cache.delete(cache.keys().next().value);
        cache.set(term, { result, expires: Date.now() + (audio && (!wantsYouTube || videos) ? 600000 : 30000) });
        return result;
      }).finally(() => pending.delete(term));
      pending.set(term, job);
    }
    res.json(job ? await job : { tracks: local, searchUnavailable: true });
  });
};
