 'use strict';
/** Worldwide public, direct-play channel directory for Zorvi.
 *  IPTV-org metadata and playlist locations: https://github.com/iptv-org/api
 *  No playback URL proxying, referrer spoofing, authentication workarounds or DRM decryption.
 *  Source availability and distribution rights can change; site operator must review them.
 */
const crypto = require('node:crypto');
const API_BASE='https://iptv-org.github.io/api/';
const TTL=30*60*1000;
const BACKOFF=60*1000;
let snapshot={expires:0,channels:[],byId:new Map(),error:'Feed not loaded',updatedAt:null};
let inflight=null;
const txt=(v,n=90)=>typeof v==='string'?v.trim().slice(0,n):'';
function safeUrl(input){
  if(typeof input!=='string'||input.length>2048)return null;
  try{const u=new URL(input);if(u.protocol!=='https:'||u.username||u.password)return null;
    if(u.hostname==='localhost'||u.hostname.endsWith('.local')||/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname))return null;
    if(u.hostname==='[::1]')return null;
    return u;
  }catch{return null;}
}
function streamKind(url){const p=url.pathname.toLowerCase();return /\.m3u8?$/.test(p)?'hls':/\.mp4$/.test(p)?'mp4':/\.webm$/.test(p)?'webm':null}
function blocked(s){
  const labels=Array.isArray(s.labels)?s.labels.join(' ').toLowerCase():'';
  return /(?:requires? login|login.required|subscription|paywall|encrypted|drm|offline|dead|removed|unavailable)/i.test(labels)||
  s.requiresAuth===true||s.loginRequired===true||s.subscriptionRequired===true||s.drm===true||
  !!s.referrer||!!s.user_agent; // requires spoofing headers not possible in a plain browser player
}
function inferSport(name){const n=name.toLowerCase();
  if(/(?:soccer|football|futbol|fútbol|premier league|liga|uefa|fifa)/.test(n))return'Football';
  if(/(?:nfl|american football|gridiron)/.test(n))return'American Football';
  if(/(?:boxing|boxeo)/.test(n))return'Boxing';
  if(/(?:mma|ufc|fight|combat)/.test(n))return'MMA';
  if(/(?:basketball|nba|wnba)/.test(n))return'Basketball';
  if(/(?:motorsport|formula|f1|nascar|racing|motogp)/.test(n))return'Motorsport';
  if(/(?:hockey|nhl)/.test(n))return'Hockey';
  if(/(?:baseball|mlb)/.test(n))return'Baseball';
  return '';
}
function rank(s){const q=txt(s.quality,16);const number=parseInt(q)||0;const geo=Array.isArray(s.labels)&&s.labels.some(x=>/geo.blocked/i.test(x));return (geo?0:2000)+Math.min(number,2160);}
async function fetchList(file){const r=await fetch(API_BASE+file,{signal:AbortSignal.timeout(14000),headers:{'Accept':'application/json','User-Agent':'Zorvi-ChannelCatalog/1.0'}});if(!r.ok)throw Error(file+': HTTP '+r.status);const data=await r.json();if(!Array.isArray(data))throw Error(file+': invalid data');return data;}
async function loadWorld(){
 if(Date.now()<snapshot.expires)return snapshot;
 if(inflight)return inflight;
 inflight=(async()=>{
  try{
    const [channels,streams,logos]=await Promise.all([fetchList('channels.json'),fetchList('streams.json'),fetchList('logos.json').catch(()=>[])]);
    const metadata=new Map(channels.filter(c=>c&&typeof c.id==='string'&&!c.is_nsfw&&!c.closed).map(c=>[c.id,c]));
    const logoMap=new Map();for(const l of logos){if(!metadata.has(l.channel)||!safeUrl(l.url))continue;if(!logoMap.has(l.channel)||l.in_use)logoMap.set(l.channel,l.url)}
    // Keep up to four independently listed sources for a channel. The old
    // importer discarded all but one, so a single dead endpoint broke playback.
    const alternatives=new Map();
    for(const s of streams){if(!s||!metadata.has(s.channel)||blocked(s))continue;
      const url=safeUrl(s.url);if(!url)continue;const type=streamKind(url);if(!type)continue;
      const c=metadata.get(s.channel),name=txt(c.name||s.title,110);if(!name)continue;
      const categories=Array.isArray(c.categories)?c.categories:[];
      const category=categories.includes('sports')?'Sports':categories.includes('news')?'News':categories.includes('entertainment')?'Entertainment':categories.includes('movies')?'Movies':categories.includes('music')?'Music':categories.includes('documentary')?'Documentary':categories.includes('kids')?'Kids':'Other';
      const key=c.id;
      const candidate={id:'world-'+crypto.createHash('sha256').update(key).digest('hex').slice(0,18),name,country:txt(c.country,8).toUpperCase(),category,sport:inferSport(name),logo:safeUrl(logoMap.get(key))?.href||null,geoRestricted:Array.isArray(s.labels)&&s.labels.some(x=>/geo.blocked/i.test(x)),access:'direct',stream:{type,url:url.href,label:'Watch channel',access:'direct',geoRestricted:false},_rank:rank(s)};
      candidate.stream.geoRestricted=candidate.geoRestricted;
      if(!alternatives.has(key))alternatives.set(key,[]);
      const options=alternatives.get(key);
      if(!options.some(x=>x.stream.url===candidate.stream.url))options.push(candidate);
    }
    const result=[...alternatives.values()].map(options=>{
      options.sort((a,b)=>b._rank-a._rank);
      const main=options[0];
      main._sources=options.slice(0,4).map(candidate=>candidate.stream);
      return main;
    }).sort((a,b)=>a.name.localeCompare(b.name));
    for(const c of result)delete c._rank;
    snapshot={expires:Date.now()+TTL,updatedAt:new Date().toISOString(),channels:result,byId:new Map(result.map(c=>[c.id,c])),error:null};
  }catch(error){console.warn('Zorvi worldwide channels:',error.message);snapshot={...snapshot,expires:Date.now()+BACKOFF,error:error.message};}
  return snapshot;
 })().finally(()=>{inflight=null});
 return inflight;
}
async function queryWorld(params={}){
 const data=await loadWorld();const q=txt(params.q,75).toLowerCase();const category=txt(params.category,25).toLowerCase();const country=txt(params.country,8).toUpperCase();const sport=txt(params.sport,40).toLowerCase();
 const filtered=data.channels.filter(c=>(!q||[c.name,c.country,c.category,c.sport].join(' ').toLowerCase().includes(q))&&(!category||category==='all'||c.category.toLowerCase()===category)&&(!country||c.country===country)&&(!sport||c.sport.toLowerCase()===sport));
 const limit=Math.min(60,Math.max(1,parseInt(params.limit)||36)),page=Math.min(10000,Math.max(1,parseInt(params.page)||1));
 const countries=[...new Set(data.channels.map(c=>c.country).filter(Boolean))].sort();
 return {channels:filtered.slice((page-1)*limit,page*limit).map(({stream,_sources,...c})=>c),total:filtered.length,hasMore:page*limit<filtered.length,page,limit,countries,updatedAt:data.updatedAt,error:data.error,sourceOk:!!data.updatedAt};
}
async function getWorldStream(id){const data=await loadWorld();return data.byId.get(id)?.stream||null;}
async function getWorldSources(id){const data=await loadWorld();return data.byId.get(id)?._sources||[];}
module.exports={queryWorld,getWorldStream,getWorldSources,_test:{inferSport,streamKind,blocked}};
