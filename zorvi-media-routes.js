'use strict';
/* Extra TMDB read-only routes for Zorvi movie/series/episode detail pages.
 * Mounted into the EXISTING Express backend, preserving accounts and SQLite.
 */
module.exports = function installZorviMediaRoutes(app, tmdb) {
  if (typeof tmdb !== 'function') throw new Error('Missing existing TMDB helper');
  const validId = v => /^[1-9]\d{0,9}$/.test(String(v||''));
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
