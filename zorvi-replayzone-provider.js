'use strict';
/* ReplayZone public-page adapter. No browser automation, login bypass, DRM extraction,
 * streaming proxy or spoofed referrals. Only URLs the public pages explicitly publish.
 * If the site uses client-only rendering, report a missing catalogue rather than invent matches.
 */
const crypto = require('node:crypto');
const net = require('node:net');
const ORIGIN = 'https://replay-exc.pages.dev';
const ALLOWED = new Set(['football','basketball','nba','nfl','nhl','mlb','baseball','rugby','motorsport']);
const LIST_TTL = 5*60*1000, PLAY_TTL = 2*60*1000, MAX_BYTES = 2*1024*1024;
let indexCache = {until:0,items:[],notice:''};
const known = new Map(), playbackCache = new Map();
function clean(s,n=180){return String(s??'').replace(/[\x00-\x1f\x7f]/g,' ').replace(/\s+/g,' ').trim().slice(0,n)}
function decode(s){return String(s||'').replace(/&(?:amp|quot|apos|#39|lt|gt|nbsp);/gi,x=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&#39;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' '}[x.toLowerCase()]||x))}
function strip(s){return clean(decode(String(s||'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]*>/g,' ')),220)}
function attr(fragment,key){const m=new RegExp('(?:^|\\s)'+key+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))','i').exec(fragment);return m?decode(m[1]||m[2]||m[3]):''}
function pageUrl(raw){try{const u=new URL(decode(raw),ORIGIN);if(u.origin!==ORIGIN||!/^\/video\/[a-z0-9-]{8,180}\/?$/.test(u.pathname)||u.search||u.hash)return '';return u.href}catch{return ''}}
function publicMedia(raw){try{const u=new URL(decode(raw),ORIGIN);const host=u.hostname.toLowerCase();if(u.protocol!=='https:'||u.username||u.password||u.port||net.isIP(host)||!host.includes('.')||host==='localhost'||host.endsWith('.local')||host.endsWith('.internal')||host.endsWith('.localhost'))return '';return u.href}catch{return ''}}
function classify(value){const s=clean(value,500).toLowerCase();if(/\bnfl\b/.test(s))return 'nfl';if(/\bnba\b/.test(s))return 'nba';if(/\bnhl\b/.test(s))return 'nhl';if(/\bmlb\b/.test(s))return 'mlb';if(/\b(?:nrl|rugby)\b/.test(s))return 'rugby';if(/\b(?:formula[ -]?[123]|f[123]|nascar|motogp|grand prix|motorsport|f1)\b/.test(s))return 'motorsport';if(/\b(?:baseball)\b/.test(s))return 'baseball';if(/\b(?:basketball)\b/.test(s))return 'basketball';if(/\b(?:football|soccer|uefa|premier league|la liga)\b/.test(s))return 'football';return ''}
function titleFromUrl(page){const slug=new URL(page).pathname.split('/').pop();return clean(slug.replace(/-\d{1,3}$/,'').replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),190)}
function extractDate(s){const m=clean(s,240).match(/\b(20\d{2})-(\d\d)-(\d\d)\b/);if(m)return m[0]+'T00:00:00.000Z';const readable=clean(s,240).match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)[\s-]+([0123]?\d)[,\s-]+(20\d{2})\b/i);if(readable){const t=Date.parse(readable[0]);if(Number.isFinite(t))return new Date(t).toISOString()}return ''}
function makeRow(page,title,context='') {page=pageUrl(page);if(!page)return null;title=clean(title,190)||titleFromUrl(page);const sport=classify([title,page].join(' '))||classify(context);if(!sport||!ALLOWED.has(sport))return null;const date=extractDate(title)||extractDate(page)||extractDate(context);const id='rz-'+crypto.createHash('sha256').update(page).digest('hex').slice(0,22);return {id,title,sport,league:(sport==='motorsport'?'Motorsport':sport.toUpperCase()),date,score:'',provider:'ReplayZone',_page:page};}
function extractListings(html){const out=[],seen=new Set();function push(page,title,context){const row=makeRow(page,title,context);if(row&&!seen.has(row.id)){seen.add(row.id);out.push(row)}}
  // Regular public HTML links are preferred; read only the text of the linked card.
  for(const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)){
    const link=pageUrl(attr(m[1],'href'));if(!link)continue;
    const nearby=html.slice(Math.max(0,m.index-180),Math.min(html.length,m.index+m[0].length+220));
    push(link,strip(m[2])||titleFromUrl(link),strip(nearby));
  }
  // Hydrated/static pages sometimes serialize /video/ URLs in JSON, but not as anchors.
  for(const m of html.matchAll(/(?:https:\/\/replay-exc\.pages\.dev)?\/video\/[a-z0-9-]{8,180}/gi)){
    const page=pageUrl(m[0]);if(page)push(page,titleFromUrl(page),'');
    if(out.length>=600)break;
  }
  return out.slice(0,500);
}
function extractSitemap(xml){const rows=[];for(const m of xml.matchAll(/<loc>([\s\S]*?)<\/loc>/gi)){const url=pageUrl(strip(m[1]));if(url){const row=makeRow(url,'');if(row)rows.push(row)}}return rows.slice(0,500)}
async function fetchPage(path,accept='text/html'){
  const u=new URL(path,ORIGIN);if(u.origin!==ORIGIN||!['/','/sitemap.xml'].includes(u.pathname)&&!/^\/video\/[a-z0-9-]{8,180}\/?$/.test(u.pathname))throw Error('Invalid replay path');
  const r=await fetch(u.href,{method:'GET',headers:{Accept:accept},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(r.status===401||r.status===403)return {error:'ReplayZone does not allow Zorvi to read its public catalogue.'};
  if(!r.ok)return {error:'ReplayZone is currently unavailable ('+r.status+').'};
  const t=(r.headers.get('content-type')||'').toLowerCase();if(t&&!/(?:text\/html|xml|text\/plain|application\/xhtml\+xml)/.test(t))return {error:'ReplayZone returned an unsupported page format.'};
  if(Number(r.headers.get('content-length')||0)>MAX_BYTES)return {error:'ReplayZone response is too large.'};
  const body=await r.text();if(Buffer.byteLength(body)>MAX_BYTES)return {error:'ReplayZone response exceeds size limit.'};return {body};
}
async function catalogue(){if(indexCache.until>Date.now())return indexCache;
 const data=[];let error='';
 try{const r=await fetchPage('/');if(r.body)data.push(...extractListings(r.body));else error=r.error;}catch{error='Could not reach ReplayZone from the Zorvi server.'}
 if(data.length<15){try{const r=await fetchPage('/sitemap.xml','application/xml');if(r.body)data.push(...extractSitemap(r.body));else error=error||r.error;}catch{}}
 const dedup=new Map();for(const row of data)dedup.set(row.id,row);const items=[...dedup.values()].slice(0,500);
 for(const row of items)known.set(row.id,{url:row._page,sport:row.sport,until:Date.now()+15*60*1000});
 if(known.size>1500){for(const [id,item] of known)if(item.until<Date.now())known.delete(id)}
 items.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
 indexCache={items,until:Date.now()+(items.length?LIST_TTL:45000),notice:items.length?'':error||'ReplayZone does not expose a readable replay catalogue to Zorvi. No matches were invented.'};return indexCache;
}
function extractPlayback(html){const sources=[],seen=new Set();const allowed=String(process.env.ZORVI_REPLAYZONE_ALLOWED_HOSTS||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
 function append(raw,type,label){const url=publicMedia(raw);if(!url||seen.has(url))return;const host=new URL(url).hostname.toLowerCase();if(host==='replay-exc.pages.dev')return;
  // Only explicit public iframe/video tags in the replay page. Optional stricter host list.
  if(allowed.length&&!allowed.includes(host))return;
  seen.add(url);sources.push({url,type,provider:'ReplayZone',label:clean(label||'Replay server '+(sources.length+1),55)});
 }
 for(const m of html.matchAll(/<iframe\b([^>]*)>/gi))append(attr(m[1],'src'),'iframe','Replay server '+(sources.length+1));
 for(const m of html.matchAll(/<(?:video|source)\b([^>]*)>/gi)) {const url=attr(m[1],'src');const path=publicMedia(url);if(!path)continue;const ext=new URL(path).pathname.toLowerCase();const type=/\.m3u8$/.test(ext)?'hls':/\.mp4$/.test(ext)?'mp4':/\.webm$/.test(ext)?'webm':null;if(type)append(path,type,'Direct replay');}
 // Some SSR pages use JSON-LD VideoObject.embedUrl or contentUrl, never packed JS or tokens.
 for(const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
  try {const value=JSON.parse(m[1]);const arr=Array.isArray(value)?value:[value];for(const o of arr){if(!o||typeof o!=='object')continue;const videos=o['@graph']||[o];for(const v of (Array.isArray(videos)?videos:[videos])){if(v&&typeof v==='object'){if(v.embedUrl)append(v.embedUrl,'iframe','Replay server '+(sources.length+1));if(v.contentUrl){const path=publicMedia(v.contentUrl);if(path){const ext=new URL(path).pathname;const type=/\.m3u8$/i.test(ext)?'hls':/\.mp4$/i.test(ext)?'mp4':/\.webm$/i.test(ext)?'webm':null;if(type)append(path,type,'Direct replay')}}}}}
  } catch {}
 }
 return sources.slice(0,8);
}
async function list(sport='',date='',q=''){const result=await catalogue();const term=clean(q,80).toLowerCase();return {items:result.items.filter(x=>(!sport||sport==='all'||x.sport===sport)&&(!date||x.date.slice(0,10)===date)&&(!term||[x.title,x.league].join(' ').toLowerCase().includes(term))).map(({_page,...r})=>r),error:result.notice};}
async function sources(sport,id){const row=known.get(id);if(!row||row.sport!==sport||row.until<Date.now())return {sources:[],message:'Refresh Sports Replays and select the match again.'};
 const cache=playbackCache.get(id);if(cache&&cache.until>Date.now())return cache.value;
 let out;try{const data=await fetchPage(new URL(row.url).pathname);
  // Public ReplayZone pages may build their player in client JavaScript. In that case
  // keep the full replay page *inside* the Zorvi iframe (not a redirect or MP4).
  // A host can still block framing via CSP/X-Frame-Options; the GUI must not promise playback.
  const src=data.body?extractPlayback(data.body):[];
  if(src.length)out={sources:src,available:true,message:'ReplayZone video embed found. Playback depends on the host and device.'};
  else out={sources:[{url:row.url,type:'iframe',provider:'ReplayZone',label:'ReplayZone page (embedded)',pageEmbed:true}],available:true,
    message:'Opening ReplayZone in Zorvi’s embedded player. If this site blocks framing, playback will not work here.'};
 }catch{out={sources:[{url:row.url,type:'iframe',provider:'ReplayZone',label:'ReplayZone page (embedded)',pageEmbed:true}],available:true,
    message:'Opening the public ReplayZone replay page inside Zorvi. External framing may be blocked.'};}
 playbackCache.set(id,{until:Date.now()+PLAY_TTL,value:out});if(playbackCache.size>500)playbackCache.clear();return out;
}
module.exports={SPORTS:ALLOWED,list,sources,_test:{makeRow,extractListings,extractSitemap,extractPlayback,pageUrl,publicMedia,classify}};
