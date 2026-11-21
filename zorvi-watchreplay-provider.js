'use strict';
/**
 * Optional public-metadata adapter for WatchReplay.
 * Only loads ordinary publicly served pages: no login, cloudflare bypass,
 * referer spoofing, signed-URL extraction, stream proxying or redirect following.
 * Media/embed hosts must be explicitly permitted by the site owner.
 */
const crypto = require('node:crypto');
const net = require('node:net');
const ORIGIN = 'https://watchreplay.net';
const SPORTS = new Set(['nba','nfl','nhl','mlb']);
const LIST_TTL = 10 * 60 * 1000;
const MAX_PAGE_BYTES = 1250000;
const listings = new Map();
const searches = new Map();
let cached = {until:0, items:[], error:null};
const clean = (value,limit=180) => String(value||'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().slice(0,limit);
const decode = value => String(value||'')
  .replace(/&#(\d+);?/g,(_,n)=>String.fromCodePoint(Math.min(1114111,Number(n))))
  .replace(/&#x([\da-f]+);?/gi,(_,n)=>String.fromCodePoint(Math.min(1114111,parseInt(n,16))))
  .replace(/&(?:amp|quot|apos|lt|gt|nbsp|ndash|mdash|hellip);/gi,s=>({
    '&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' ',
    '&ndash;':'–','&mdash;':'—','&hellip;':'…'
  })[s.toLowerCase()]||s);
const strip = html => clean(decode(String(html||'').replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi,' ').replace(/<[^>]*>/g,' ')));
function fixedPageUrl(raw){
  if(typeof raw!=='string'||raw.length>1200)return null;
  try{const u=new URL(decode(raw),ORIGIN);if(u.protocol!=='https:' || u.hostname!=='watchreplay.net'||u.username||u.password||u.port||u.hash)return null;
    if(!/^\/[\w-]+\/\d+\/?$/.test(u.pathname))return null;
    u.search='';return u.href;
  }catch{return null;}
}
function mediaUrl(raw){
  if(typeof raw!=='string'||raw.length>1600)return null;
  try{const u=new URL(decode(raw),ORIGIN);if(u.protocol!=='https:'||!u.hostname.includes('.')||u.username||u.password||u.port||net.isIP(u.hostname)||u.hostname==='localhost'||u.hostname.endsWith('.localhost')||u.hostname.endsWith('.local')||u.hostname.endsWith('.internal'))return null;
    return u.href;
  }catch{return null;}
}
function attribute(attrs,name){
  const re=new RegExp('(?:^|\\s)'+name+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))','i');const m=re.exec(attrs);return m?decode(m[1]||m[2]||m[3]||''):'';
}
function inferSport(text){
  const s=clean(text,600).toUpperCase();
  for(const name of SPORTS)if(new RegExp('(?:^|[^A-Z])'+name.toUpperCase()+'(?:$|[^A-Z])').test(s))return name;
  return '';
}
function dateIso(raw){const d=new Date(raw||'');return Number.isFinite(d.getTime())?d.toISOString():'';}
function entry(title,url,league,rawDate){
  const page=fixedPageUrl(url),sport=inferSport(league);if(!page||!sport)return null;
  title=clean(title);if(title.length<6||/^(?:view all|read more|open in new tab)$/i.test(title))return null;
  const id='wr-'+crypto.createHash('sha256').update(page).digest('hex').slice(0,22);
  return {id,title,sport,league:sport.toUpperCase(),date:dateIso(rawDate),score:'',provider:'WatchReplay',_page:page};
}
function fromRSS(xml){
  const rows=[];let m;const re=/<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  while((m=re.exec(xml))!==null && rows.length<100){
    const block=m[1];const find=tag=>{const x=new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+tag+'>','i').exec(block);return x?strip(x[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')):''};
    const categories=[...block.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].map(x=>strip(x[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')));
    const row=entry(find('title'),find('link'),categories.join(' '),find('pubDate'));
    if(row)rows.push(row);
  }
  return rows;
}
function fromHTML(html){
  // The page is an untrusted public catalogue; only same-host post links are accepted.
  const rows=[];let m;const re=/<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  while((m=re.exec(html))!==null&&rows.length<100){
    const url=attribute(m[1],'href'),title=strip(m[2]);
    if(!fixedPageUrl(url)||!title)continue;
    // Look only in nearby markup for an explicit league label. Do not guess from teams.
    const nearby=html.slice(Math.max(0,m.index-450),Math.min(html.length,re.lastIndex+300));
    const labels=[...nearby.matchAll(/<[^>]+class\s*=\s*["'][^"']*(?:category|sport|league)[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/gi)].map(x=>strip(x[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1')));
    const sport=inferSport(labels.join(' '));if(!sport)continue;
    const row=entry(title,url,sport,'');if(row)rows.push(row);
  }
  return rows;
}
async function fetchPublic(path,accept='text/html, application/rss+xml'){
  const url=new URL(path,ORIGIN);if(url.hostname!=='watchreplay.net')throw Error('Invalid replay index');
  const response=await fetch(url.href,{redirect:'error',headers:{Accept:accept},signal:AbortSignal.timeout(6500)});
  if(response.status===403)return {error:'WatchReplay blocks server access (HTTP 403). No replay links were collected.'};
  if(!response.ok)return {error:'WatchReplay catalogue is unavailable (HTTP '+response.status+').' };
  const type=(response.headers.get('content-type')||'').toLowerCase();if(type&&!/(?:html|xml|rss|text\/plain)/.test(type))return {error:'Unexpected WatchReplay catalogue format.'};
  if(Number(response.headers.get('content-length')||0)>MAX_PAGE_BYTES)return {error:'WatchReplay page is too large.'};
  const body=await response.text();if(Buffer.byteLength(body)>MAX_PAGE_BYTES)return {error:'WatchReplay page exceeds size limit.'};
  return {body};
}
async function index(){
  if(cached.until>Date.now())return cached;
  const paths=['/feed/','/'];const rows=[];let error='';
  for(const p of paths){
    try{const r=await fetchPublic(p);
      if(r.error){error=r.error;continue;}
      rows.push(...(p==='/feed/'?fromRSS(r.body):fromHTML(r.body)));
      if(rows.length>=12)break;
    }catch(e){error='WatchReplay could not be reached from the Zorvi server.';}
  }
  const seen=new Set(),items=rows.filter(row=>{if(seen.has(row.id))return false;seen.add(row.id);return true;}).slice(0,100);
  for(const row of items)listings.set(row.id,{page:row._page,sport:row.sport,expires:Date.now()+LIST_TTL});
  if(listings.size>500){for(const [id,r] of listings)if(r.expires<Date.now())listings.delete(id);}
  cached={until:Date.now()+(items.length?LIST_TTL:45000),items,error:items.length?null:error||'No verified listings were found in WatchReplay public pages.'};
  return cached;
}
function approved(host,env){const allowed=String(process.env[env]||'').split(',').map(s=>s.trim().toLowerCase()).filter(s=>s&&s.includes('.')&&!s.startsWith('.'));return allowed.includes(host.toLowerCase());}
function playbackFromHTML(html){
  const sources=[],seen=new Set();
  function collect(attrs,tag){
    const raw=attribute(attrs,tag==='iframe'?'src':'href');const url=mediaUrl(raw);if(!url||seen.has(url))return;
    const u=new URL(url),file=u.pathname.toLowerCase(),host=u.hostname.toLowerCase();let type='';
    if(/\.m3u8$/.test(file))type='hls';else if(/\.mp4$/.test(file))type='mp4';else if(/\.webm$/.test(file))type='webm';
    else if(tag==='iframe'||/^\/(?:embed|e|player)\//i.test(file))type='iframe';
    if(!type||host==='watchreplay.net')return;
    if(type==='iframe'&&!approved(host,'ZORVI_REPLAY_ALLOWED_EMBED_HOSTS'))return;
    if(type!=='iframe'&&!approved(host,'ZORVI_REPLAY_ALLOWED_MEDIA_HOSTS'))return;
    seen.add(url);sources.push({url,type,provider:'WatchReplay source',label:'Replay server '+(sources.length+1)});
  }
  // Only explicitly specified public embed URLs or direct media links. No JS decoding.
  for(const m of html.matchAll(/<iframe\b([^>]*)>/gi))collect(m[1],'iframe');
  for(const m of html.matchAll(/<a\b([^>]*)>/gi))collect(m[1],'a');
  return sources.slice(0,6);
}
async function list(sport='',date='',q=''){
  const result=await index();const query=clean(q,80).toLowerCase();
  let candidates=result.items.slice(), error=result.error;
  // Search is a normal publicly available WordPress URL, not a hidden API.
  // Fetch only after a meaningful search; keep cache to avoid repeat requests.
  if(query.length>=3){
    const key=query;let hit=searches.get(key);
    if(!hit||hit.expires<Date.now()){
      let items=[];
      try{const page=await fetchPublic('/?s='+encodeURIComponent(query));
        if(page.body)items=fromHTML(page.body);
        else error=page.error||error;
      }catch{error='WatchReplay search is unavailable.';}
      hit={items,expires:Date.now()+3*60*1000};
      if(searches.size>50)searches.clear();searches.set(key,hit);
    }
    for(const row of hit.items){listings.set(row.id,{page:row._page,sport:row.sport,expires:Date.now()+LIST_TTL});candidates.push(row);}
  }
  const seen=new Set();const filtered=candidates.filter(x=>(!sport||sport==='all'||x.sport===sport)&&(!date||x.date.slice(0,10)===date)&&(!query||x.title.toLowerCase().includes(query)));
  return {items:filtered.filter(x=>{if(seen.has(x.id))return false;seen.add(x.id);return true;}).map(({_page,...row})=>row),error:filtered.length?null:error};
}
async function sources(sport,id){
  const match=listings.get(id);
  if(!SPORTS.has(sport)||!match||match.sport!==sport||match.expires<Date.now())return {sources:[],message:'This replay is not in the current catalogue. Refresh Sports Replays.'};
  try{const r=await fetchPublic(new URL(match.page).pathname);if(r.error)return {sources:[],message:r.error};
    const src=playbackFromHTML(r.body);
    return {sources:src,available:!!src.length,message:src.length?'Compatible permitted replay sources found.':'No authorized, embeddable playback source is available for this replay. WatchReplay links alone cannot guarantee in-page playback.'};
  }catch{return {sources:[],message:'WatchReplay video source could not be checked.'};}
}
module.exports={SPORTS,list,sources,_test:{fromRSS,fromHTML,playbackFromHTML,entry,fixedPageUrl}};
