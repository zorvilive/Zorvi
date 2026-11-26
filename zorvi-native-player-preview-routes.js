'use strict';
/* Zorvi Native Player preview. Exact TMDB IDs; authorized streams only; no extraction or proxying. */
const registry = require('./zorvi-licensed-streams.json');
const SAMPLE = '/assets/downloads/zorvi-native-video-test.mp4';
const kindSet = new Set(['movie','tv']);
const formats = new Set(['mp4','webm','hls']);
const hostAllowed = new Set(String(process.env.ZORVI_NATIVE_MEDIA_HOSTS || '').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean));
const safeInt = x => /^[1-9]\d{0,9}$/.test(String(x || '')) && Number.isSafeInteger(Number(x));
function sourceUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  if (/^\/assets\/[a-zA-Z0-9/_\-.]+$/.test(value) && !value.includes('..')) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || !hostAllowed.has(url.hostname.toLowerCase())) return null;
    if (!/^\/[^\s<>"']+$/.test(url.pathname)) return null;
    return url.href;
  } catch (_) { return null; }
}
function acceptedSource(row) {
  if (!row || typeof row !== 'object' || row.rightsVerified !== true || !formats.has(row.format)) return null;
  const url = sourceUrl(row.url);
  if (!url) return null;
  const subtitles = Array.isArray(row.subtitles) ? row.subtitles.slice(0,20).map(track => {
    const src = sourceUrl(track && track.url);
    if (!src || !/^[a-z]{2,3}(?:-[a-zA-Z]{2,4})?$/.test(String(track.lang || ''))) return null;
    return {url:src,lang:track.lang,label:String(track.label || track.lang).slice(0,45)};
  }).filter(Boolean) : [];
  return {
    id:String(row.id || 'zorvi-native').slice(0,45),
    label:String(row.label || 'Zorvi Native').slice(0,75),
    url,format:row.format,subtitles
  };
}
// Exact-title resolver: only operator-approved registry rows, never a search of external embeds.
function resolveAuthorizedSources(type,id,season=1,episode=1){
  if(!kindSet.has(type)||!safeInt(id)||(type==='tv'&&(!safeInt(season)||!safeInt(episode)||Number(season)>999||Number(episode)>999)))return [];
  const key=type==='movie'?'movie-'+id:'tv-'+id+'-s'+Number(season)+'-e'+Number(episode);
  const rows=Object.hasOwn(registry,key)&&Array.isArray(registry[key])?registry[key]:[];
  return rows.slice(0,8).map(acceptedSource).filter(row=>row&&row.id!=='zorvi-demo'&&row.url!==SAMPLE);
}
function install(app) {
  const preview = req => String(req.get('host') || '').split(':')[0].toLowerCase() === 'zorvi.onrender.com';
  const valid = (kind,id,season,episode) => kindSet.has(kind) && safeInt(id) &&
    (kind === 'movie' || (safeInt(season) && safeInt(episode) && Number(season) <= 999 && Number(episode) <= 999));
  app.get('/api/player/native-preview', (req,res) => {
    if (!preview(req)) return res.status(404).json({error:'Preview unavailable'});
    res.set('Cache-Control','no-store');
    if (req.query.demo === '1') {
      return res.json({demo:true,sources:[{id:'zorvi-demo',label:'Zorvi Native demo — sample clip',url:SAMPLE,format:'mp4',subtitles:[]}]});
    }
    const kind = String(req.query.type || ''),id = String(req.query.id || '');
    const season = String(req.query.season || '1'),episode = String(req.query.episode || '1');
    if (!valid(kind,id,season,episode)) return res.status(400).json({error:'Invalid media details'});
    const sources=resolveAuthorizedSources(kind,id,season,episode);
    return res.json({demo:false,availability:sources.length?'configured_unverified':'unverified',sources});
  });
  app.get('/api/player/native-route',(req,res)=>{
    if(!preview(req))return res.status(404).json({error:'Preview unavailable'});
    res.set('Cache-Control','no-store');
    const type=String(req.query.type||''),id=String(req.query.id||''),season=String(req.query.season||'1'),episode=String(req.query.episode||'1');
    if(!valid(type,id,season,episode))return res.status(400).json({error:'Invalid media details'});
    const sources=resolveAuthorizedSources(type,id,season,episode);
    const path=type==='movie'?'/embed/movie/'+id:'/embed/tv/'+id+'/'+Number(season)+'/'+Number(episode);
    // Routing does not expose stream URLs, and configured is not confirmed playback.
    return res.json({configured:sources.length>0,path:sources.length?path:null});
  });
  const renderPlayer = (req,res) => {
    if (!preview(req)) return res.status(404).end();
    res.set('Cache-Control','no-store');
    // The preview player may be embedded on the same Zorvi origin only.
    // Do not allow third-party framing or leak signed-in sessions to other origins.
    res.set('X-Frame-Options','SAMEORIGIN');
    res.set('Content-Security-Policy',"frame-ancestors 'self'");
    res.sendFile(require('node:path').join(__dirname,'zorvi-native-player-preview.html'));
  };
  app.get('/player/preview',renderPlayer);
  // Native cinema is staging-only and uses the same strict authorized-stream registry.
  app.get('/player/native',renderPlayer);
  app.get('/embed/movie/:id',(req,res) => valid('movie',req.params.id,'1','1') ? renderPlayer(req,res) : res.status(404).end());
  app.get('/embed/tv/:id/:season/:episode',(req,res) =>
    valid('tv',req.params.id,req.params.season,req.params.episode) ? renderPlayer(req,res) : res.status(404).end());
}
module.exports=install;
module.exports.hasAuthorizedSource=function(type,id,season,episode,sourceId){
  return resolveAuthorizedSources(type,id,season,episode).some(row=>row.id===sourceId);
};
module.exports._test={sourceUrl,acceptedSource};
