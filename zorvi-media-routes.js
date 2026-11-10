'use strict';
/* Extra TMDB read-only routes for Zorvi movie/series/episode detail pages.
 * Mounted into the EXISTING Express backend, preserving accounts and SQLite.
 */
module.exports = function installZorviMediaRoutes(app, tmdb) {
  if (typeof tmdb !== 'function') throw new Error('Missing existing TMDB helper');
  const validId = v => /^[1-9]\d{0,9}$/.test(String(v||''));

// Read-only editorial collections. Server-side whitelist prevents arbitrary TMDB proxying.
// Results are cached and shared across visitors to keep API traffic manageable.
const catalogCache = { data: null, expires: 0, pending: null };
const releaseMax = () => new Date().toISOString().slice(0, 10);
const featuredMovie = (genre, extra = {}) => ({ with_genres: genre, sort_by: 'popularity.desc',
  'primary_release_date.lte': releaseMax(), 'vote_count.gte': 180,
  include_adult: 'false', ...extra });
const featuredTv = (genre, extra = {}) => ({ with_genres: genre, sort_by: 'popularity.desc',
  'first_air_date.lte': releaseMax(), 'vote_count.gte': 80,
  include_adult: 'false', ...extra });
const collectionSpecs = [
  ['space', 'BEYOND THE STARS', 'Big-screen worlds beyond our own', 'movie', '/discover/movie', featuredMovie('878')],
  ['thrillers', 'ONE MORE TWIST', 'Tense stories and impossible choices', 'movie', '/discover/movie', featuredMovie('53|9648')],
  ['comedy', 'A REASON TO LAUGH', 'Good company, great comedy', 'movie', '/discover/movie', featuredMovie('35')],
  ['family', 'FAMILY MOVIE NIGHT', 'Something magical for everyone', 'movie', '/discover/movie', featuredMovie('10751')],
  ['action', 'FULL THROTTLE', 'The biggest action adventures', 'movie', '/discover/movie', featuredMovie('28')],
  ['acclaimed', 'THE CRITICS’ CHOICE', 'Acclaimed films worth discovering', 'movie', '/discover/movie', {
    sort_by:'vote_average.desc', 'vote_count.gte': 1900, 'primary_release_date.lte':releaseMax(), include_adult:'false' }],
  ['fantasy', 'WORLDS OF WONDER', 'Fantasy beyond the ordinary', 'movie', '/discover/movie', featuredMovie('14')],
  ['drama', 'STORIES TO GET LOST IN', 'A new obsession starts here', 'tv', '/discover/tv', featuredTv('18')],
  ['classics', 'TIMELESS CINEMA', 'Stories that never get old', 'movie', '/discover/movie', featuredMovie('18|80|12', {
    sort_by:'vote_average.desc', 'vote_count.gte': 1700, 'primary_release_date.lte':'2015-12-31'})]
];
function verifiedItems(data, kind) {
  const seen = new Set();
  return (Array.isArray(data?.results) ? data.results : [])
    .filter(x => x && Number.isSafeInteger(x.id) && x.id > 0 && !x.adult && x.poster_path && x.backdrop_path
      && (x.title || x.name) && !((x.release_date || x.first_air_date || '') > releaseMax()))
    .filter(x => { if (seen.has(x.id)) return false; seen.add(x.id); return true; })
    .slice(0, 14).map(x => ({ ...x, media_type:kind }));
}
async function christmasCollection() {
  // Resolve the keyword from TMDB rather than assuming a fragile hard-coded ID.
  let data;
  try {
    const kw = await tmdb('/search/keyword', { query:'christmas', page:1 });
    const exact = (kw.results||[]).find(x => String(x.name||'').toLowerCase() === 'christmas');
    if (exact && Number.isInteger(exact.id)) {
      data = await tmdb('/discover/movie', {
        sort_by:'popularity.desc', 'vote_count.gte':60, include_adult:'false',
          'primary_release_date.lte':releaseMax(), with_keywords:String(exact.id)
      });
    }
  } catch (err) { console.warn('Zorvi Christmas keyword search unavailable:', err.message); }
  let result=verifiedItems(data,'movie');
  if (result.length < 6) {
    try {
      const searched = await tmdb('/search/movie', { query:'christmas', include_adult:'false' });
      result=verifiedItems({results:[...result,...(searched.results||[])]},'movie');
    } catch (err) { console.warn('Zorvi Christmas fallback unavailable:', err.message); }
  }
  return { id:'christmas', title:'CHRISTMAS UNDER THE STARS',
    description:'The festive film collection · Christmas favourites and winter magic',
    type:'movie', seasonal:true, results:result };
}
async function buildCollections() {
  const results = await Promise.allSettled([
    christmasCollection(),
    ...collectionSpecs.map(async ([id,title,description,type,endpoint,params]) => ({
      id,title,description,type,results:verifiedItems(await tmdb(endpoint,params),type)
    }))
  ]);
  return { collections: results.flatMap((r,i) => r.status==='fulfilled' && r.value.results.length
    ? [r.value] : (console.warn('Zorvi collection unavailable:', i, r.reason?.message||'empty'), [])),
    generatedAt: new Date().toISOString() };
}
app.get('/api/collections', async (req, res) => {
  try {
    if (catalogCache.data && Date.now()<catalogCache.expires) return res.json(catalogCache.data);
    if (!catalogCache.pending) catalogCache.pending=buildCollections()
      .then(data => { catalogCache.data=data;catalogCache.expires=Date.now()+60*60*1000;return data; })
      .finally(()=>{catalogCache.pending=null;});
    res.set('Cache-Control','public, max-age=60');
    res.json(await catalogCache.pending);
  } catch (err) { error(res,err); }
});

  function error(res, reason) {
    console.error('Zorvi media API:', reason?.message||reason);
    res.status(502).json({error:'Unable to load additional media information'});
  }
  app.get('/api/media/:type/:id', async (req, res) => {
    const {type,id} = req.params;
    if (!['tv','movie'].includes(type) || !validId(id)) return res.status(400).json({error:'Invalid media identifier'});
    try {
      const result = await tmdb(`/${type}/${id}`, {append_to_response:'credits,videos,similar',include_image_language:'en,null'});
      res.json(result);
    } catch (err) {error(res,err)}
  });
  app.get('/api/media/tv/:id/season/:season', async (req,res) => {
    const {id,season}=req.params;
    if (!validId(id) || !/^\d{1,3}$/.test(String(season)) || Number(season)>999) return res.status(400).json({error:'Invalid season identifier'});
    try {res.json(await tmdb(`/tv/${id}/season/${Number(season)}`))}catch(err){error(res,err)}
  });
};
