'use strict';
/* Zorvi Sports Replays. ReplayZone public replay metadata plus optional DaraTech football and basketball
 * replay endpoints. Do not proxy video, guess playback rights, expose API keys, or
 * misrepresent a finished fixture as a watchable replay.
 * /api/web-live is already guarded by the Zorvi member middleware before this mounts.
 */
const path = require('node:path');
const net = require('node:net');
const replayZone = require('./zorvi-replayzone-provider');
const API_BASE = 'https://apimovie.runflix.name.ng/v1';
const CACHE_MS = 2 * 60 * 1000;
const PAGE_LIMIT = 100;
const cache = new Map();
function safeStr(value, limit=140){return typeof value==='string'||typeof value==='number'?String(value).replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,limit):'';}
function formatName(v){return safeStr(typeof v==='string'?v:v?.name||v?.shortName||v?.displayName||v?.team?.name,85);}
function validDate(x){if(typeof x!=='string'||!/^(20\d\d)-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(x))return false;const dt=new Date(x+'T00:00:00Z');return !Number.isNaN(dt.getTime())&&dt.toISOString().slice(0,10)===x&&dt.getTime()<=Date.now()+86400000;}
function listFrom(value){if(Array.isArray(value))return value;if(!value||typeof value!=='object')return [];for(const key of ['items','matches','fixtures','results','events','games','data']){if(Array.isArray(value[key]))return value[key];if(value[key]&&typeof value[key]==='object'){const result=listFrom(value[key]);if(result.length)return result;}}return [];}
function matchId(m){const v=safeStr(m.id??m.matchId??m.match_id??m.fixtureId??m.eventId??'',100);return /^[\w:-]{1,100}$/.test(v)?v:'';}
function matchRow(raw,sport){if(!raw||typeof raw!=='object')return null;const id=matchId(raw);if(!id)return null;const teams=raw.teams||{};const home=formatName(raw.homeTeam||raw.home||teams.home||raw.team1||raw.localTeam),away=formatName(raw.awayTeam||raw.away||teams.away||raw.team2||raw.visitorTeam);
 const title=safeStr(raw.title||raw.name||raw.matchName,180)||[home,away].filter(Boolean).join(' vs ');if(!title)return null;
 const league=safeStr(raw.league?.name||raw.league||raw.competition?.name||raw.competition||raw.tournament?.name||'',90);
 const dt=raw.date||raw.startTime||raw.kickoff||raw.timestamp||raw.start||raw.scheduledAt||'';const parsed=new Date(dt);const date=Number.isNaN(parsed.getTime())?'':parsed.toISOString();
 const status=safeStr(raw.status?.type||raw.status?.name||raw.status||raw.state||'',30).toLowerCase();
 if(/upcoming|scheduled|live|ongoing|half.time|postponed|cancelled/.test(status))return null;
 const score=raw.score||raw.scores||{};const a=score.home??score.homeScore??raw.homeScore??raw.home_score,b=score.away??score.awayScore??raw.awayScore??raw.away_score;
 const displayScore=[a,b].every(x=>typeof x==='number'||/^\d+$/.test(String(x)))?String(a)+' - '+String(b):'';
 return {id,title,sport,league,date,score:displayScore,home,away};
}
function validMediaUrl(raw){if(typeof raw!=='string'||raw.length>2048)return '';try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||!u.hostname.includes('.')||net.isIP(u.hostname)||u.hostname==='localhost'||/(?:\.local|\.internal|\.localhost)$/.test(u.hostname))return '';return u.href;}catch{return '';}}
function typeOf(value,explicit){const t=safeStr(explicit,35).toLowerCase();if(/hls|m3u8/.test(t))return 'hls';if(/mp4/.test(t))return 'mp4';if(/webm/.test(t))return 'webm';if(/iframe|embed/.test(t))return 'iframe';const pathName=new URL(value).pathname.toLowerCase();if(/\.m3u8$/.test(pathName))return 'hls';if(/\.mp4$/.test(pathName))return 'mp4';if(/\.webm$/.test(pathName))return 'webm';return '';} // Never infer a bare webpage to be a playable video.
function normalizedSources(data){const seen=new Set(),sources=[];const allowedEmbeds=new Set(String(process.env.ZORVI_REPLAY_ALLOWED_EMBED_HOSTS||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean));
 const objects=[];function addItem(x,depth=0){if(depth>4||x===null||x===undefined)return;if(typeof x==='string'){objects.push({url:x});return;}if(Array.isArray(x)){x.slice(0,30).forEach(y=>addItem(y,depth+1));return;}if(typeof x!=='object')return;
  for(const key of ['sources','streams','videos','replay','replays','qualities','playback','playbacks','links','items','data','result','media','video'])if(x[key])addItem(x[key],depth+1);
  if(x.url||x.streamUrl||x.playbackUrl||x.embed||x.iframe||x.hls||x.mp4||x.webm||x.file||x.src)objects.push(x);
 }
 addItem(data);
 for(const item of objects){for(const [key,raw] of [['url',item.url],['streamUrl',item.streamUrl],['playbackUrl',item.playbackUrl],['embed',item.embed],['iframe',item.iframe],['hls',item.hls],['mp4',item.mp4],['webm',item.webm],['file',item.file],['src',item.src]]){
  const url=validMediaUrl(raw);if(!url||seen.has(url))continue;
  const hint=key==='hls'?'hls':key==='mp4'?'mp4':key==='webm'?'webm':key==='iframe'||key==='embed'?'iframe':item.type||item.format||item.mimeType||'';
  const type=typeOf(url,hint);if(!type)continue;
  if(type==='iframe'&&!allowedEmbeds.has(new URL(url).hostname.toLowerCase()))continue;
  seen.add(url);sources.push({url,type,label:safeStr(item.label||item.quality||item.resolution||'Replay',55),provider:'DaraTech'});
  if(sources.length>=6)return sources;
 }}return sources;
}
async function request(endpoint, params){const key=process.env.ZORVI_DARATECH_API_KEY||process.env.DARATECH_API_KEY;if(!key)return {error:'NOT_CONFIGURED'};
 const url=new URL(API_BASE+endpoint);for(const [k,v] of Object.entries(params||{}))if(v!==undefined&&v!==null&&v!=='')url.searchParams.set(k,String(v));
 const resp=await fetch(url,{headers:{'Authorization':'Bearer '+key,'Accept':'application/json'},signal:AbortSignal.timeout(8500),redirect:'error'});
 if(resp.status===401||resp.status===403)return {error:'INVALID_KEY'};if(resp.status===429)return {error:'RATE_LIMITED'};if(resp.status===404)return {error:'NOT_FOUND'};
 if(!resp.ok)throw Error('Replay provider unavailable');if(Number(resp.headers.get('content-length')||0)>1500000)throw Error('Replay provider response too large');
 const body=await resp.text();if(body.length>1500000)throw Error('Replay provider response too large');return JSON.parse(body);
}
function errorMessage(code){return {NOT_CONFIGURED:'Replay provider setup required. Add your DaraTech API key to the server.',INVALID_KEY:'The replay provider rejected the configured API key.',RATE_LIMITED:'Replay provider rate limit reached. Try again later.',NOT_FOUND:'No replay was found for this match.'}[code]||'Replay provider is temporarily unavailable.';}
async function fetchList(sport,date){const cacheKey=sport+'|'+(date||'recent');const current=cache.get(cacheKey);if(current&&current.expires>Date.now())return current.value;
 const result=await request('/'+sport+'/finished',date?{date,limit:PAGE_LIMIT}:{limit:PAGE_LIMIT});if(result.error)return result;
 const rows=listFrom(result).map(m=>matchRow(m,sport)).filter(Boolean);const value={items:rows};cache.set(cacheKey,{value,expires:Date.now()+CACHE_MS});if(cache.size>100)cache.clear();return value;
}
module.exports=function installSportsReplayRoutes(app){
 const page=path.join(__dirname,'zorvi-sports-replays.html');
 app.get(['/livetv/replays','/livetv/replays/','/tv/live/replays','/tv/live/replays/'],(req,res)=>res.set('Cache-Control','no-store').sendFile(page));
 app.get('/api/web-live/replays',async(req,res)=>{
  const sport=safeStr(req.query.sport,20).toLowerCase(),date=safeStr(req.query.date,12),q=safeStr(req.query.q,80).toLowerCase();
  if(!['all','football','basketball','nba','nfl','nhl','mlb','baseball','rugby','motorsport',''].includes(sport))return res.status(400).json({error:'Unknown sport'});
  if(date&&!validDate(date))return res.status(400).json({error:'Choose a valid past date'});
  const configured=Boolean(process.env.ZORVI_DARATECH_API_KEY||process.env.DARATECH_API_KEY);
  try{
    // One ReplayZone index for all sports; retain DaraTech football/basketball as optional extras.
    const calls=[replayZone.list(sport,date,q)];
    if(configured){const leagues=sport&&sport!=='all'?[sport]:['football','basketball'];for(const league of leagues)if(['football','basketball'].includes(league))calls.push(fetchList(league,date));}
    const results=await Promise.allSettled(calls);
    const available=results.filter(x=>x.status==='fulfilled'&&!x.value.error);
    const items=results.flatMap(x=>x.status==='fulfilled'&&Array.isArray(x.value.items)?x.value.items:[])
      .filter(x=>(!sport||sport==='all'||x.sport===sport)&&(!date||x.date.slice(0,10)===date)&&(!q||[x.title,x.league,x.home,x.away].join(' ').toLowerCase().includes(q)));
    items.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    const seen=new Set();const dedup=items.filter(x=>{const k=x.sport+'|'+x.id;if(seen.has(k))return false;seen.add(k);return true;}).slice(0,200);
    const notices=results.flatMap(x=>x.status==='rejected'?['Replay catalogue is temporarily unavailable.']:x.value.error?[errorMessage(x.value.error)]:[]);
    // Provider can return a benign explanation with an empty list. Surface it as an honest UI status.
    const rz=results[0].status==='fulfilled'?results[0].value:null;
    if(!dedup.length&&rz&&rz.error)notices.unshift(rz.error);
    return res.set('Cache-Control','private, no-store').json({items:dedup,sport:sport||'all',date:date||null,
      provider:'ReplayZone / DaraTech',partial:notices.length>0,
      notice:dedup.length?'Choose a match to check its embedded replay source.':notices[0]||'No replays found in the selected category. Try another sport or date.'});
  }catch{return res.status(502).json({items:[],error:'Sports replay catalogue is unavailable.'});}
 });
 app.get('/api/web-live/replays/:sport/:id/sources',async(req,res)=>{
  const sport=safeStr(req.params.sport,20).toLowerCase(),id=safeStr(req.params.id,100);
  if(replayZone.SPORTS.has(sport) && /^rz-[a-f0-9]{22}$/.test(id)){
    const result=await replayZone.sources(sport,id);
    return res.set('Cache-Control','private, no-store').json(result);
  }
  if(!['football','basketball'].includes(sport)||!/^[\w:-]{1,100}$/.test(id))return res.status(404).json({error:'Match not found'});
  // Only serve media for a fixture already returned from a recent finished-match listing.
  const known=[...cache.entries()].some(([key,val])=>key.startsWith(sport+'|')&&val.expires>Date.now()&&!val.value.error&&val.value.items.some(x=>x.id===id));
  if(!known)return res.status(404).json({error:'Find this match in Sports Replays first, then try again.'});
  try{const payload=await request('/'+sport+'/match/'+encodeURIComponent(id)+'/replay');if(payload.error)return res.status(payload.error==='NOT_FOUND'?404:502).json({sources:[],error:errorMessage(payload.error)});
   const sources=normalizedSources(payload);return res.json({sources,available:sources.length>0,message:sources.length?'Replay sources found. Playback depends on your provider and device.':'The provider does not offer a compatible full-match replay for this fixture.'});
  }catch{return res.status(502).json({sources:[],error:'Unable to check the replay. Try again later.'});}
 });
};
module.exports._test={matchRow,listFrom,normalizedSources,validDate,validMediaUrl,typeOf};
