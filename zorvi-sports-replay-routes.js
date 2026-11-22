'use strict';
/**
 * Zorvi Sports Replays: server-side, key-protected DaraTech replay API plus
 * public ReplayZone direct media. No YouTube, page-iframe fallback, DRM bypass,
 * video proxying, fabricated catalogue entries, or leaked provider credentials.
 * This route module is mounted by zorvi-web-live-routes.js under the existing
 * Zorvi sign-in middleware. It does not change Live TV, accounts or appearance.
 */
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const replayZone = require('./zorvi-replayzone-provider');
const BASE = 'https://apimovie.runflix.name.ng/v1';
const CATALOG_TTL = 30 * 60 * 1000;
const SOURCE_TTL = 2 * 60 * 1000;
const catalog = new Map();
const known = new Map();
const sourceCache = new Map();
const clean = (s, max = 180) => String(s ?? '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, max);
const name = value => clean(typeof value === 'string' ? value : value?.name || value?.displayName || value?.shortName || value?.team?.name || '', 90);
const dateOK = date => { if (!/^20\d\d-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(date)) return false;
  const d = new Date(date + 'T00:00:00Z'); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0,10) === date && d.getTime() <= Date.now() + 86400000; };
const allowed = new Set(['all','football','basketball','nba','nfl','nhl','mlb','baseball','rugby','motorsport','']);
function blockedHost(host) {
  return net.isIP(host) || !host.includes('.') || host === 'localhost' || /(?:^|\.)(?:localhost|local|internal|test)$/.test(host) ||
    /(?:^|\.)(?:youtube\.com|youtu\.be|youtube-nocookie\.com|googlevideo\.com|ytimg\.com)$/.test(host);
}
function mediaURL(raw) {
  if (typeof raw !== 'string' || raw.length > 2500) return '';
  try { const u = new URL(raw); const host = u.hostname.toLowerCase();
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && !blockedHost(host) ? u.href : '';
  } catch { return ''; }
}
function mediaType(url, hint) {
  const h = clean(hint,70).toLowerCase();
  if (/iframe|embed|youtube|page/.test(h)) return '';
  if (/m3u8|mpegurl|\bhls\b/.test(h)) return 'hls';
  if (/\bmp4\b|video\/mp4/.test(h)) return 'mp4';
  if (/\bwebm\b/.test(h)) return 'webm';
  const pathname = new URL(url).pathname.toLowerCase();
  return /\.m3u8$/.test(pathname) ? 'hls' : /\.mp4$/.test(pathname) ? 'mp4' : /\.webm$/.test(pathname) ? 'webm' : '';
}
function sourcesFrom(body, provider='DaraTech') {
  const output = [], seen = new Set();
  function visit(obj, depth=0) {
    if (depth > 5 || obj == null || output.length >= 10) return;
    if (Array.isArray(obj)) return obj.slice(0,50).forEach(x=>visit(x,depth+1));
    if (typeof obj === 'string') obj={url:obj};
    if (typeof obj !== 'object') return;
    const hint = obj.type || obj.format || obj.mimeType || obj.mime || '';
    for (const field of ['hls','m3u8','mp4','webm','streamUrl','playbackUrl','videoUrl','video_url','source','url','file','src']) {
      const raw = obj[field];
      if (typeof raw !== 'string') continue;
      const url = mediaURL(raw);
      if (!url || seen.has(url)) continue;
      const type = mediaType(url, /^(hls|m3u8|mp4|webm)$/.test(field) ? field : hint);
      if (!type) continue;
      seen.add(url);
      output.push({url,type,provider,label:clean(obj.label||obj.quality||obj.resolution||'Full replay',55)});
    }
    for (const key of ['data','result','items','replays','replay','sources','streams','videos','qualities','playback','playbacks','links','media','video']) {
      if (obj[key] != null) visit(obj[key],depth+1);
    }
  }
  visit(body);
  return output;
}
function listFrom(obj) {
  if (Array.isArray(obj)) return obj;
  if (!obj || typeof obj !== 'object') return [];
  for (const key of ['replays','items','matches','fixtures','results','events','games','list']) {
    if (Array.isArray(obj[key])) return obj[key];
  }
  if (obj.data) return listFrom(obj.data);
  if (obj.result) return listFrom(obj.result);
  return [];
}
function makeRow(m, sport='football', replay=false) {
  if (!m || typeof m !== 'object') return null;
  let id=clean(m.id ?? m.matchId ?? m.match_id ?? m.fixtureId ?? m.eventId ?? m.match?.id,100);
  if (!/^[\w:-]{1,100}$/.test(id)) return null;
  const teams=m.teams||m.match?.teams||{};
  const home=name(m.homeTeam || m.home || teams.home || m.team1), away=name(m.awayTeam || m.away || teams.away || m.team2);
  const title=clean(m.title||m.name||m.matchName||m.match?.title||[home,away].filter(Boolean).join(' vs '),180);
  if (!title) return null;
  const league=clean(m.league?.name||m.league||m.competition?.name||m.competition||m.tournament?.name||'',90);
  const rawDate=m.date||m.startTime||m.kickoff||m.timestamp||m.start||m.scheduledAt||m.match?.date;
  const ms=typeof rawDate==='number'&&rawDate<100000000000?rawDate*1000:rawDate;
  const stamp=new Date(ms);const date=Number.isNaN(stamp.valueOf())?'':stamp.toISOString();
  const status=clean(m.status?.type||m.status?.name||m.status||m.state||'',30).toLowerCase();
  if (!replay && /upcoming|scheduled|live|ongoing|half.time|postponed|cancelled/.test(status)) return null;
  const score=m.score||m.scores||{};const a=score.home??score.homeScore??m.homeScore, b=score.away??score.awayScore??m.awayScore;
  const displayScore=[a,b].every(v=>v!=null&&/^\d+$/.test(String(v)))?`${a} - ${b}`:'';
  return {id,title,sport,league,date,home,away,score:displayScore,provider:'DaraTech',replayListed:replay};
}
function apiKey(){return (process.env.ZORVI_DARATECH_API_KEY||process.env.DARATECH_API_KEY||
  // Documentation test key is shared and severely rate limited: use in development only.
  (process.env.NODE_ENV!=='production'&&process.env.ZORVI_DARATECH_USE_TEST_KEY==='1'?'apimovie':'' )).trim();}
async function api(route, params={}) {
  const key=apiKey(); if (!key) return {error:'NOT_CONFIGURED'};
  const url=new URL(BASE+route);
  for (const [k,v] of Object.entries(params)) if(v!==undefined&&v!==null&&v!=='') url.searchParams.set(k,String(v));
  const response=await fetch(url,{headers:{Authorization:'Bearer '+key,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(9500)});
  if ([401,403].includes(response.status)) return {error:'INVALID_KEY'};
  if (response.status===429) return {error:'RATE_LIMITED'};
  if (response.status===404) return {error:'NOT_FOUND'};
  if (!response.ok) return {error:'PROVIDER_OFFLINE'};
  if (Number(response.headers.get('content-length')||0)>2000000) return {error:'INVALID_RESPONSE'};
  const text=await response.text();if(text.length>2000000)return {error:'INVALID_RESPONSE'};
  try {const result=JSON.parse(text); if (result?.success===false) return {error:'PROVIDER_OFFLINE'};
    if (typeof result?.code==='number'&&result.code!==0&&result.code!==200)return {error:'PROVIDER_OFFLINE'};
    return result;
  }catch{return {error:'INVALID_RESPONSE'};}
}
function message(error){return ({NOT_CONFIGURED:'Replay API needs a private DaraTech key on the Zorvi server.',INVALID_KEY:'DaraTech rejected the configured API key.',RATE_LIMITED:'DaraTech API quota reached. Try later.',NOT_FOUND:'No replay is available for this match.',PROVIDER_OFFLINE:'The replay API is not responding.',INVALID_RESPONSE:'Replay API returned unexpected data.'})[error]||'Replay provider is temporarily unavailable.';}
function remember(row,body) { const key=`${row.sport}:${row.id}`;known.set(key,{row,body,expires:Date.now()+CATALOG_TTL});if(known.size>800)for(const [k,v] of known)if(v.expires<Date.now())known.delete(k); }
async function daraCatalogue(sport,date) {
  const key=`${sport}|${date||'recent'}`;const old=catalog.get(key);if(old&&old.expires>Date.now())return old.value;
  // /football/aggregate explicitly returns replay-specific entries, unlike /finished (scoreboard only).
  let replayRows=[];let error='';
  if (sport==='football'&&!date) {
    const agg=await api('/football/aggregate');
    if (!agg.error) {
      let replayItems=agg.replays||agg.data?.replays||agg.result?.replays||[];
      if (!Array.isArray(replayItems)) replayItems=listFrom(replayItems);
      replayRows=replayItems.slice(0,100).map(x=>({raw:x,row:makeRow(x,'football',true)})).filter(x=>x.row);
    } else error=agg.error;
  }
  // Show finished matches for manual replay lookup only if replay-specific feed is empty.
  if (!replayRows.length) {
    const response=await api(`/${sport}/finished`,date?{date,limit:50}:{limit:50});
    if(response.error) return {items:[],error:message(response.error)};
    replayRows=listFrom(response).slice(0,60).map(x=>({raw:x,row:makeRow(x,sport,false)})).filter(x=>x.row);
  }
  for(const item of replayRows) remember(item.row,item.raw);
  const value={items:replayRows.map(x=>x.row),error:''};
  catalog.set(key,{value,expires:Date.now()+CATALOG_TTL});
  if(catalog.size>80)catalog.clear();
  return value;
}
/** Probe actual bytes rather than assuming any HTTPS link represents playable video.
 * This cannot guarantee browser CORS, geo access or playback rights; the client
 * only shows "Playing" after the HTML5 player starts. No redirects or proxying. */
async function reachable(source) {
  const url=mediaURL(source?.url); if(!url||!['hls','mp4','webm'].includes(source.type))return false;
  try {
    const response=await fetch(url,{headers:{Range:'bytes=0-4095',Accept:'*/*'},redirect:'error',signal:AbortSignal.timeout(5500)});
    if(!response.ok||!response.body)return false;
    const mime=(response.headers.get('content-type')||'').toLowerCase();
    if (/text\/html|application\/json/.test(mime))return false;
    const reader=response.body.getReader();const {value}=await reader.read();await reader.cancel().catch(()=>{});
    if(!value?.length)return false;
    if(source.type==='hls')return new TextDecoder().decode(value).replace(/^\uFEFF/,'').startsWith('#EXTM3U');
    if(source.type==='mp4')return /video\/mp4|application\/octet-stream/.test(mime)||
      (value.length>8 && new TextDecoder().decode(value.slice(4,8))==='ftyp');
    if(source.type==='webm')return /video\/webm|application\/octet-stream/.test(mime)||value[0]===0x1a;
    return false;
  }catch{return false;}
}
async function verifiedSources(items) {
  // At most 6 direct URLs. Avoid consuming an entire replay/video, and avoid metadata-only links.
  const out=[];
  for(const source of items.slice(0,6))if(await reachable(source))out.push(source);
  return out;
}
async function getReplay(row,saved) {
  let candidates=saved?.body?sourcesFrom(saved.body):[];
  // Primary full-replay endpoint, never /stream (which may point to a live match).
  const reply=await api(`/${row.sport}/match/${encodeURIComponent(row.id)}/replay`);
  if(!reply.error)candidates=[...sourcesFrom(reply),...candidates];
  if(!candidates.length)return {sources:[],available:false,message:message(reply.error||'NOT_FOUND')};
  const unique=[...new Map(candidates.map(s=>[s.url,s])).values()];
  const sources=await verifiedSources(unique);
  return {sources,available:sources.length>0,message:sources.length?
    'Direct replay source verified by the server. Starting Zorvi playback…':
    'This match has no reachable direct replay in Zorvi. Try another match.'};
}
function install(app) {
  app.get(['/livetv/replays','/livetv/replays/','/tv/live/replays','/tv/live/replays/'],(req,res)=>res.set('Cache-Control','no-store').sendFile(path.join(__dirname,'zorvi-sports-replays.html')));
  app.get('/api/web-live/replays',async(req,res)=>{
    const sport=clean(req.query.sport,25).toLowerCase(),date=clean(req.query.date,12),q=clean(req.query.q,80).toLowerCase();
    if(!allowed.has(sport))return res.status(400).json({error:'Unknown sport.'});
    if(date&&!dateOK(date))return res.status(400).json({error:'Choose a valid past date.'});
    const tasks=[replayZone.list(sport,date,q)];
    const sports=sport==='all'||!sport?['football','basketball']:['football','basketball'].includes(sport)?[sport]:[];
    if(apiKey())for(const s of sports)tasks.push(daraCatalogue(s,date));
    const results=await Promise.allSettled(tasks);
    let rows=results.flatMap(r=>r.status==='fulfilled'?(r.value.items||[]):[]).filter(x=>
      (!sport||sport==='all'||x.sport===sport)&&(!date||x.date.slice(0,10)===date)&&
      (!q||[x.title,x.league,x.home,x.away].join(' ').toLowerCase().includes(q)));
    const distinct=new Map();for(const item of rows)distinct.set(item.sport+'|'+item.id,item);
    rows=[...distinct.values()].sort((a,b)=>String(b.date).localeCompare(String(a.date))).slice(0,180);
    const errors=results.flatMap(r=>r.status==='rejected'?['Replay source request failed.']:r.value.error?[String(r.value.error)]:[]);
    if(!apiKey())errors.push('DaraTech is not active until you configure its private API key.');
    return res.set('Cache-Control','private, no-store').json({items:rows,sport:sport||'all',date:date||null,
      partial:errors.length>0,notice:rows.length?'Choose a match to check its real video source (no YouTube embeds).':errors[0]||'No matches were supplied by the replay providers.'});
  });
  app.get('/api/web-live/replays/:sport/:id/sources',async(req,res)=>{
    const sport=clean(req.params.sport,20).toLowerCase(),id=clean(req.params.id,100);
    if(replayZone.SPORTS.has(sport)&&/^rz-[a-f0-9]{22}$/.test(id)){
      const result=await replayZone.sources(sport,id);
      const candidates=Array.isArray(result.sources)?result.sources.filter(s=>['hls','mp4','webm'].includes(s.type)&&mediaURL(s.url)):[];
      const sources=await verifiedSources(candidates);
      return res.set('Cache-Control','private, no-store').json({sources,available:sources.length>0,
        message:sources.length?'Direct replay source verified. Starting Zorvi playback…':result.message||'No direct playable replay found (external pages are not embedded).'});
    }
    if(!['football','basketball'].includes(sport)||!/^[\w:-]{1,100}$/.test(id))return res.status(404).json({sources:[],message:'Replay not found.'});
    const key=`${sport}:${id}`,item=known.get(key);
    if(!item||item.expires<Date.now())return res.status(404).json({sources:[],message:'Refresh Sports Replays and select this match again.'});
    const current=sourceCache.get(key);if(current&&current.expires>Date.now())return res.set('Cache-Control','private, no-store').json(current.value);
    let result;
    try{result=await getReplay(item.row,item);}catch{result={sources:[],available:false,message:'Replay provider failed while checking video.'};}
    sourceCache.set(key,{value:result,expires:Date.now()+SOURCE_TTL});if(sourceCache.size>500)sourceCache.clear();
    return res.set('Cache-Control','private, no-store').json(result);
  });
}
module.exports=install;
module.exports._test={mediaURL,mediaType,sourcesFrom,listFrom,makeRow,reachable,verifiedSources,blockedHost,dateOK};
