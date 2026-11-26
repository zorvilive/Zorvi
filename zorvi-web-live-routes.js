'use strict';
/* Web/mobile Live TV only. Canonical page /livetv; legacy /sports redirects. /tv and APK APIs are unchanged.
 * Existing Famelack/IPTV-org streams retain priority unless the owner marks an
 * approved source verified. DaddyLive directory access needs an API key and
 * playback permission; TheTVApp.st does not expose a documented channel API.
 * No video proxy, token extraction, DRM bypass, CORS bypass or invented EPG.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const countries = require('./assets/zorvi-live-countries.json');
const world = require('./zorvi-famelack-live-routes')._test;
const countryNames = new Map(countries.map(({code,name}) => [code,name]));
const COUNTRY_TTL = 3 * 60 * 1000;
const DADDY_TTL = 12 * 60 * 1000;
const cached = new Map();
// Bounded website country catalogue health. Directory presence does not verify playback.
const previewCountries=new Map(),previewPending=new Map();
const previewHost=req=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').toLowerCase().split(':')[0]);
const STALE_LIMIT=15*60*1000;
async function previewCountry(country,background=false){
  const now=Date.now();let entry=previewCountries.get(country);
  if(!entry){
    entry={lastVisit:now};
    if(previewCountries.size>=12){const oldest=[...previewCountries].filter(([key])=>!previewPending.has(key)).sort((a,b)=>a[1].lastVisit-b[1].lastVisit)[0];if(!oldest)return listCountry(country);previewCountries.delete(oldest[0]);}
    previewCountries.set(country,entry);
  }
  if(!background)entry.lastVisit=now;
  if(entry.data&&entry.data.expires>now)return entry.data;
  if(previewPending.has(country))return previewPending.get(country);
  const work=Promise.resolve().then(()=>listCountry(country)).then(data=>{
    const good=!data.failed&&!data.stale&&data.channels.length>0;
    if(good){entry.lastGood=data;entry.lastGoodAt=Date.now();}
    const fallback=(!data.channels.length&&(data.failed||data.stale)&&entry.lastGood&&Date.now()-entry.lastGoodAt<STALE_LIMIT)?{...entry.lastGood,channels:entry.lastGood.channels.map(c=>({...c,sources:[],providerUrl:''})),stale:true,failed:true,expires:Date.now()+45000}:data;
    entry.data=fallback;
    const degraded=Boolean(data.failed||data.stale||(process.env.ZORVI_WEB_LIVE_DADDY_API_KEY&&data.partnerProblem));
    entry.report={country,checked_at:Date.now(),listed:data.channels.length,without_source:data.channels.filter(c=>!c.sources.length).length,
      stale:Boolean(fallback.stale),partial:degraded,state:!fallback.channels.length?'unavailable':degraded?'degraded':'fresh'};
    return fallback;
  }).catch(err=>{
    entry.report={country,checked_at:Date.now(),state:'unavailable',listed:null,without_source:null,stale:false,partial:true};
    if(entry.lastGood&&Date.now()-entry.lastGoodAt<STALE_LIMIT){
      entry.data={...entry.lastGood,channels:entry.lastGood.channels.map(c=>({...c,sources:[],providerUrl:''})),stale:true,failed:true,expires:Date.now()+45000};entry.report.state='degraded';entry.report.stale=true;return entry.data;
    }
    throw err;
  }).finally(()=>previewPending.delete(country));
  previewPending.set(country,work);return work;
}
function healthSnapshot(){return [...previewCountries.values()].map(x=>x.report).filter(Boolean).sort((a,b)=>b.checked_at-a.checked_at);}
let healthRefreshRunning=false;
const timer=setInterval(async()=>{
  if(healthRefreshRunning)return;
  healthRefreshRunning=true;
  try{
    const now=Date.now();
    const active=[...previewCountries.entries()].filter(([key,v])=>now-v.lastVisit<30*60000&&(!v.data||v.data.expires<=now)&&!previewPending.has(key)).sort((a,b)=>(a[1].report?.checked_at||0)-(b[1].report?.checked_at||0)).slice(0,2);
    for(const [country] of active)await previewCountry(country,true).catch(()=>{});
  }finally{healthRefreshRunning=false;}
},60000);timer.unref();

// Web-only channel artwork directory. Official IPTV-org logo records are matched
// conservatively by exact channel name + country; never guess based on a prefix.
const LOGO_REFRESH_MS=24*60*60*1000;
let logoDirectory={expires:0,byName:new Map(),inFlight:null};
function logoKey(name,country){
  const code=String(country||'').toUpperCase()==='GB'?'UK':String(country||'').toUpperCase();
  return code+'|'+keyFor(name).replace(/\s+/g,'');
}
async function readPublicJson(url,limit=12*1024*1024) {
  const response=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(7500)});
  if(!response.ok)throw Error('Logo directory temporarily unavailable');
  if(Number(response.headers.get('content-length')||0)>limit)throw Error('Logo directory too large');
  const body=await response.text();
  if(Buffer.byteLength(body)>limit)throw Error('Logo directory too large');
  const parsed=JSON.parse(body);
  if(!Array.isArray(parsed))throw Error('Unexpected logo directory format');
  return parsed;
}
function buildLogoDirectory(logos,officialChannels=[]) {
  const best=new Map();
  for(const item of logos){
    if(!item || typeof item.channel!=='string')continue;
    const src=safeHttps(item.url);if(!src)continue;
    // Prefer the current broadcaster logo, without requiring a PNG-only feed.
    const rank=(item.in_use===true?100:0)+(Array.isArray(item.tags)&&item.tags.includes('horizontal')?10:0)+
      (/^(?:PNG|WebP)$/i.test(String(item.format||''))?2:0);
    const current=best.get(item.channel);
    if(!current || rank>current.rank)best.set(item.channel,{url:src,rank});
  }
  const resolved=new Map(),ambiguous=new Set();
  function add(country,name,url){
    if(!country || !name || !url)return;
    const key=logoKey(name,country);
    if(!keyFor(name) || ambiguous.has(key))return;
    if(resolved.has(key)&&resolved.get(key)!==url){resolved.delete(key);ambiguous.add(key);return;}
    resolved.set(key,url);
  }
  for(const c of officialChannels){
    if(!c || !c.id || !c.country)continue;
    const logo=best.get(c.id)?.url;
    if(!logo)continue;
    add(c.country,c.name,logo);
    for(const alias of Array.isArray(c.alt_names)?c.alt_names.slice(0,8):[])add(c.country,alias,logo);
  }
  // The direct channel-ID slug fallback works even if the names API is offline.
  // E.g. BBCOne.uk matches BBC One in the United Kingdom.
  for(const [id,obj] of best){
    const match=id.match(/^(.+)\.([a-z]{2})$/i);
    if(!match)continue;
    add(match[2],match[1],obj.url);
  }
  return resolved;
}
function ensureLogoDirectory(){
  if(logoDirectory.expires>Date.now())return Promise.resolve(logoDirectory.byName);
  if(logoDirectory.inFlight)return logoDirectory.inFlight;
  logoDirectory.inFlight=(async()=>{
    try{
      const [logos,channels]=await Promise.all([
        readPublicJson('https://iptv-org.github.io/api/logos.json'),
        readPublicJson('https://iptv-org.github.io/api/channels.json').catch(()=>[])
      ]);
      const byName=buildLogoDirectory(logos,channels);
      if(byName.size)logoDirectory.byName=byName;
      logoDirectory.expires=Date.now()+LOGO_REFRESH_MS;
    }catch{
      // A failed artwork fetch must not become a source outage.
      logoDirectory.expires=Date.now()+5*60*1000;
    }
    return logoDirectory.byName;
  })().finally(()=>{logoDirectory.inFlight=null;});
  return logoDirectory.inFlight;
}
function logoForChannel(c,logos){
  if(c.logo)return c.logo;
  if(!c || c.country==='INT' || c.country==='ALL')return '';
  return logos.get(logoKey(c.name,c.country))||'';
}

let daddyCache = { expire:0, channels:[], problem:'' };
const clean = (s, max=150) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max);
const keyFor = s => clean(s,130).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
  .replace(/\b(?:hd|fhd|uhd|sd|4k|1080p|720p)\b/g,'').replace(/[^a-z0-9]+/g,' ').trim().replace(/\s+/g,' ');
function safeHttps(value) {
  try {
    if (typeof value !== 'string' || value.length > 2400) return '';
    const u = new URL(value);
    if(u.protocol !== 'https:' || u.username || u.password || u.port || u.hostname.length>250 ||
       u.hostname==='localhost' || u.hostname.endsWith('.localhost') ||
       u.hostname.endsWith('.local') || u.hostname.endsWith('.internal') ||
       /^(?:\d+\.\d+\.\d+\.\d+|\[|0x)/i.test(u.hostname)) return '';
    return u.href;
  } catch { return ''; }
}
function validCountry(value) {
  return value==='ALL' || countryNames.has(value);
}
function approvedSource(raw) {
  if(!raw || raw.rightsCleared!==true || raw.publicAccess!==true || raw.available===false ||
     raw.requiresAuth || raw.requiresLogin || raw.subscriptionRequired || raw.drm ||
     raw.referrer || raw.user_agent || raw.geoBlockedWithoutAccess) return null;
  const type=clean(raw.type,15).toLowerCase();
  if(!['hls','mp4','webm','youtube','iframe'].includes(type))return null;
  const url=safeHttps(raw.url);
  if(!url)return null;
  if(type==='iframe'){
    // Owners can permit particular embed hosts only via environment variable;
    // a JSON feed alone cannot authorize arbitrary third-party iframes.
    const hosts=String(process.env.ZORVI_WEB_LIVE_ALLOWED_EMBED_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    if(!hosts.length || !hosts.some(host=>new URL(url).hostname===host))return null;
  }
  return {type,url,label:clean(raw.label||'Approved channel',65),provider:clean(raw.provider||'Zorvi',45),
    advertisedQuality:clean(raw.advertisedQuality,30),verified:raw.verified===true,
    priority:Math.max(0,Math.min(10,Number(raw.priority)||0))};
}
function readOwnerConfig() {
  try {
    const src=JSON.parse(fs.readFileSync(path.join(__dirname,'zorvi-web-live-providers.json'),'utf8'));
    return {channels:Array.isArray(src.channels)?src.channels.slice(0,2500):[],
      programmes:Array.isArray(src.programmes)?src.programmes.slice(0,10000):[]};
  } catch(error){if(error.code!=='ENOENT')console.warn('Web live TV provider configuration:',error.message);return {channels:[],programmes:[]};}
}
const idOf = (country,name) => crypto.createHash('sha256').update(country+'\0'+keyFor(name)).digest('hex').slice(0,24);
const browseCategories = ['24/7','News','Sports','Entertainment','Movies','Kids & Family','Music','Documentaries','Lifestyle','Education','Faith','Local','General'];
function is247Channel(name,category,tags=[],explicit=false) {
  if(explicit===true)return true;
  const marker=[name,category,...(Array.isArray(tags)?tags:[])].map(x=>clean(x,110)).join(' ');
  // Don't confuse every regular TV station with a named round-the-clock/marathon channel.
  return /(?:24\s*[\/-]\s*7|24\s*(?:hours?|hrs?)|24x7|24-7|non[ -]?stop|around[ -]?the[ -]?clock|marathon|always[ -]?on)/i.test(marker);
}
function broadCategory(raw,name,is247) {
  const value=keyFor(raw+' '+name);
  if(is247)return '24/7';
  if(/\b(news|current affairs|weather|business news)\b/.test(value))return 'News';
  if(/\b(sports?|football|soccer|basketball|cricket|racing|wrestling|baseball)\b/.test(value))return 'Sports';
  if(/\b(movie|movies|cinema|films?)\b/.test(value))return 'Movies';
  if(/\b(kids?|children|cartoons?|animation|family|junior)\b/.test(value))return 'Kids & Family';
  if(/\b(music|radio|concert|hits|vevo|mtv)\b/.test(value))return 'Music';
  if(/\b(documentary|documentaries|science|history|nature|wildlife|discovery)\b/.test(value))return 'Documentaries';
  if(/\b(lifestyle|food|cooking|travel|home|garden|fitness|fashion|health)\b/.test(value))return 'Lifestyle';
  if(/\b(education|learning|school|university)\b/.test(value))return 'Education';
  if(/\b(faith|religion|religious|christian|church|gospel|islam|spiritual)\b/.test(value))return 'Faith';
  if(/\b(local|community|regional|municipal)\b/.test(value))return 'Local';
  if(/\b(entertainment|comedy|drama|reality|series|shows?|variety)\b/.test(value))return 'Entertainment';
  return 'General';
}
function categoryOverview(name,category,country) {
  const genre=clean(category||'Live TV',50);
  const place=country==='INT'?'international listings':'the '+(countryNames.get(country)||country)+' lineup';
  const detail=genre.toLowerCase()==='live tv'||genre.toLowerCase()==='general' ?
    'a live television channel' : 'a channel listed in the '+genre+' category';
  return `${name} is ${detail} in ${place}. Open it to see available streams. Exact programme information is shown only when a schedule is supplied.`;
}
function channelEntry({name,country,category,logo,provider,epgId,sources=[],providerUrl='',geoRestricted=false,
  description='',tags=[],is247=false}) {
  name=clean(name,110); country=clean(country,3).toUpperCase();
  if(!name || !country || (country!=='INT' && !countryNames.has(country)))return null;
  const verifiedSources=sources.filter(Boolean);
  const genre=clean(category||'General',50);
  const continuous=is247Channel(name,genre,tags,is247);
  return {id:idOf(country,name),name,country,category:genre,browseCategory:broadCategory(genre,name,continuous),
    is247:continuous,description:clean(description,320)||categoryOverview(name,genre,country),
    logo:safeHttps(logo)||'',providers:[provider],epgId:clean(epgId,100),sources:verifiedSources,
    providerUrl:safeHttps(providerUrl),geoRestricted:Boolean(geoRestricted)};
}
function fromFamelack(channels,country) {
  return (channels||[]).map(x=>channelEntry({name:x.name,country,category:x.category,logo:x.logo,provider:'Existing Live TV',
    geoRestricted:x.geoRestricted, sources:(x.sources||[]).filter(s=>safeHttps(s.url)).map(s=>({...s,
      provider:'Existing Live TV',verified:false,priority:0}))})).filter(Boolean);
}
function fromConfig(config) {
  return config.channels.map(x=>channelEntry({name:x.name,country:x.country||'INT',category:x.category,
    logo:x.logo,description:x.description||x.summary,tags:x.tags,is247:x.is247===true,
    provider:clean(x.provider||'Partner',50),epgId:x.epgId,
    sources:Array.isArray(x.sources)?x.sources.map(approvedSource).filter(Boolean):[],
    providerUrl:x.providerUrl,geoRestricted:x.geoRestricted})).filter(Boolean);
}
function daddyCountry(x) {
  const explicit=clean(x.country||x.country_code||'',3).toUpperCase();
  if(countryNames.has(explicit))return explicit;
  const name=clean(x.channel_name||x.name||'',130);
  // Only clear country tags are used. Unclassified channels stay international.
  const marker=name.match(/(?:\s|\(|\[|^)(US|USA|UK|GB|CA|CAN|AU|AUS|DE|FR)(?:\s|\)|\]|:|$)/i)?.[1]?.toUpperCase();
  const codes={USA:'US',UK:'GB',CAN:'CA',AUS:'AU'};
  return codes[marker]|| (countryNames.has(marker)?marker:'INT');
}
async function getDaddyDirectory() {
  if(Date.now()<daddyCache.expire)return daddyCache;
  const key=process.env.ZORVI_WEB_LIVE_DADDY_API_KEY?.trim();
  if(!key){daddyCache={expire:Date.now()+DADDY_TTL,channels:[],problem:'Provider API key not configured'};return daddyCache;}
  const url=new URL('https://thedaddy.li/daddyapi.php');
  url.searchParams.set('key',key); url.searchParams.set('endpoint','channels');
  try {
    const response=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(8500)});
    if(!response.ok)throw Error('Partner API '+response.status);
    const len=Number(response.headers.get('content-length')||0);
    if(len>3000000)throw Error('Provider directory too large');
    const body=await response.text();if(body.length>3000000)throw Error('Provider directory too large');
    const raw=JSON.parse(body);
    const list=Array.isArray(raw)?raw:Array.isArray(raw.data)?raw.data:Array.isArray(raw.channels)?raw.channels:[];
    if(!list.length)throw Error('Provider returned no channel catalogue');
    const permitted=process.env.ZORVI_WEB_LIVE_DADDY_EMBEDS_APPROVED==='1';
    const channels=[];
    for(const item of list.slice(0,2500)) {
      const numeric=clean(item.channel_id||item.id,10);
      if(!/^\d{1,7}$/.test(numeric))continue;
      const name=clean(item.channel_name||item.name,110);
      if(!name)continue;
      const country=daddyCountry(item);
      let logo=item.logo_url||item.logo||'';
      if(typeof logo==='string' && !/^https?:\/\//i.test(logo))logo='https://thedaddy.li/'+logo.replace(/^\/+/, '');
      const watch='https://thedaddy.li/stream/stream-'+numeric+'.php';
      channels.push(channelEntry({name,country,logo,category:item.category||'Live TV',provider:'DaddyLive directory',
        description:item.description||item.summary||'',tags:item.tags||[],
        providerUrl:watch,sources:permitted?[{type:'iframe',url:watch,label:'DaddyLive player',provider:'DaddyLive',
          verified:false,priority:0}]:[]}));
    }
    daddyCache={expire:Date.now()+DADDY_TTL,channels:channels.filter(Boolean),problem:''};
  }catch(error) {
    // Never expose a provider key or URL with secret parameters in responses/logs.
    daddyCache={expire:Date.now()+75_000,channels:daddyCache.channels||[],problem:clean(error.message,80)};
  }
  return daddyCache;
}
function mergeChannels(channels) {
  const map=new Map();
  for(const c of channels) {
    if(!c)continue;
    // Merge unclassified partner channels only if name matches a country-specific
    // channel. Otherwise keep international content labeled international.
    const sameCountry=map.get(c.id);
    const other=c.country!=='INT' ? map.get(idOf('INT',c.name)) :
      [...map.values()].find(existing => existing.country!=='INT' && keyFor(existing.name)===keyFor(c.name));
    const target=sameCountry||other;
    if(!target){map.set(c.id,{...c,sources:[...c.sources],providers:[...c.providers]});continue;}
    target.providers=[...new Set([...target.providers,...c.providers])];
    if(!target.logo)target.logo=c.logo;
    if(!target.epgId)target.epgId=c.epgId;
    if(!target.providerUrl)target.providerUrl=c.providerUrl;
    target.geoRestricted=target.geoRestricted||c.geoRestricted;
    target.is247=target.is247||c.is247;
    if(target.is247)target.browseCategory='24/7';
    // Prefer explicit provider copy to a generic directory summary after merging.
    if(target.description.startsWith(target.name+' is ') && !c.description.startsWith(c.name+' is '))target.description=c.description;
    const known=new Set(target.sources.map(s=>s.url));
    for(const source of c.sources)if(!known.has(source.url)){target.sources.push(source);known.add(source.url);}
  }
  for(const c of map.values())c.sources.sort((a,b)=>Number(b.verified)-Number(a.verified)||b.priority-a.priority);
  return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
async function listCountry(country) {
  const cachedRecord=cached.get(country);
  if(cachedRecord?.expires>Date.now())return cachedRecord;
  let existing=[],stale=false,failed=false,backup=false;
  if(country!=='ALL') {
    try {const data=await world.loadCountry(country);existing=fromFamelack(data.channels,country);stale=Boolean(data.stale);backup=Boolean(data.fallback);}
    catch{failed=true;}
  }
  const config=readOwnerConfig();
  let partner=[];
  let partnerProblem='';
  try{const d=await getDaddyDirectory();partner=d.channels;partnerProblem=d.problem;}catch{partnerProblem='Partner catalogue unavailable';}
  const partnerList=[...fromConfig(config),...partner];
  const matches=country==='ALL'?partnerList:
    partnerList.filter(c=>c.country===country);
  // Do not present internationally unclassified partners as local channels.
  const channels=mergeChannels([...existing,...matches]);
  // Do not cache a total upstream outage as a permanent empty list.
  const result={channels,config,stale,failed,backup,partnerProblem,expires:Date.now()+(failed?45000:COUNTRY_TTL)};
  cached.set(country,result);if(cached.size>20)cached.delete(cached.keys().next().value);
  return result;
}
function guideFor(c,entries,now=Date.now()) {
  const choices=[];
  const canonical=keyFor(c.name);
  for(const p of entries) {
    if(p.country && p.country!==c.country && p.country!=='ALL')continue;
    const matched=clean(p.channelId,100)===c.id || (c.epgId && clean(p.epgId,100)===c.epgId) ||
      (p.channelName && keyFor(p.channelName)===canonical);
    if(!matched)continue;
    const start=Date.parse(p.start),end=Date.parse(p.end);
    if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end<now-1800000||start>now+6*3600000)continue;
    choices.push({title:clean(p.title,140),start:new Date(start).toISOString(),end:new Date(end).toISOString(),
      description:clean(p.description,250)});
  }
  choices.sort((a,b)=>a.start.localeCompare(b.start));
  return choices.slice(0,8);
}
function publicRow(c,programmes) {
  return {id:c.id,name:c.name,country:c.country,category:c.category,browseCategory:c.browseCategory,
    is247:c.is247,description:c.description,logo:c.logo,providers:c.providers,
    geoRestricted:c.geoRestricted,sourceCount:c.sources.length,hasExternal:!!c.providerUrl,
    guide:guideFor(c,programmes)};
}

/* Matchora's public fixture API: metadata only. Playback remains subject to
 * the existing rights-cleared broadcast catalogue. */
let footballFeed={until:0,pending:null,data:null};
function matchoraBadge(value){
  const url=safeHttps(value);
  if(!url)return '';
  const u=new URL(url);
  return ['matchora.st','matchora.to','matchora.pro','es.matchora.pro'].includes(u.hostname)&&u.pathname==='/img'?url:'';
}
function matchoraEmbed(value,kind,id){
  const url=safeHttps(value);if(!url||!['match','channel'].includes(kind)||!/^\d{1,20}$/.test(id))return '';
  const u=new URL(url);
  return ['matchora.st','matchora.to','matchora.pro','es.matchora.pro'].includes(u.hostname)&&u.pathname==='/embed/'+kind+'/'+id&&!u.search&&!u.hash?url:'';
}
function matchoraSport(value){
  const name=clean(value,70);
  if(/^(soccer|football|association football)$/i.test(name))return 'Football';
  if(/^(ice hockey|hockey)$/i.test(name))return 'Ice Hockey';
  if(/^(american football|gridiron|nfl)$/i.test(name))return 'American Football';
  return name;
}
function normalizeMatchora(row){
  if(!row||row.finished===true)return null;
  const sport=matchoraSport(row.sport);
  if(!sport)return null;
  const id=clean(row.id,25),home=clean(row.home,100),away=clean(row.away,100);
  const title=home&&away?home+' vs '+away:clean(row.title||row.name||home||away||row.league,180);
  const start=Number(row.kickoff)*1000;
  if(!/^\d{1,20}$/.test(id)||!title||!Number.isFinite(start)||start<=0||start>8640000000000000)return null;
  const live=row.live===true;
  if(!live&&start<Date.now())return null;
  const channels=[];
  const seen=new Set();
  for(const c of (Array.isArray(row.channels)?row.channels:[])){
    const channelId=clean(c.id,25),embed=matchoraEmbed(c.embed_url,'channel',channelId);
    if(!embed||c.dead===true||seen.has(channelId))continue;
    seen.add(channelId);
    channels.push({id:channelId,name:clean(c.name,100)||'Channel',country:clean(c.country,30),quality:clean(c.quality,30),lang:clean(c.lang,40),playing:c.playing===true,embed});
  }
  channels.sort((a,b)=>Number(b.playing)-Number(a.playing));
  return {id:'matchora:'+id,title,sport,league:clean(row.league,100)||'Other competitions',
    start:new Date(start).toISOString(),status:live?'live':'scheduled',home:{name:home,logo:matchoraBadge(row.home_badge)},
    away:{name:away,logo:matchoraBadge(row.away_badge)},score:clean(row.score,30),minute:clean(row.minute,20),
    source:'Matchora',channelCount:channels.length,channels,embed:matchoraEmbed(row.embed_url,'match',id),video:false};
}
async function getMatchoraSports(){
  if(footballFeed.until>Date.now()&&footballFeed.data)return footballFeed.data;
  if(footballFeed.pending)return footballFeed.pending;
  footballFeed.pending=(async()=>{
    const responses=await Promise.allSettled(['/api/v1/schedule?watchable=1','/api/v1/live'].map(async endpoint=>{
      let url=new URL('https://matchora.st'+endpoint),response;
      for(let i=0;i<3;i++){
        response=await fetch(url,{headers:{Accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(9000)});
        if(![301,302,303,307,308].includes(response.status))break;
        const next=new URL(response.headers.get('location')||'',url);
        if(next.protocol!=='https:'||!['matchora.st','matchora.to','matchora.pro','es.matchora.pro'].includes(next.hostname)||next.pathname!==url.pathname||next.search!==url.search||next.username||next.password||next.port)throw Error('Unexpected provider redirect');
        url=next;
      }
      if(!response.ok)throw Error('Provider unavailable');
      const limit=12*1024*1024,reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0,body='';
      try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit)throw Error('Feed too large');body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}
      finally{await reader.cancel().catch(()=>{});}
      const data=JSON.parse(body);
      if(!Array.isArray(data.events))throw Error('Invalid fixture feed');
      return data.events.map(normalizeMatchora).filter(Boolean);
    }));
    if(responses.every(x=>x.status==='rejected')){console.error(JSON.stringify({level:'error',event:'sports_fixture_feed_failed',failed_endpoints:responses.length}));throw Error('Matchora fixture feed unavailable');}
    const map=new Map();
    for(const result of responses)if(result.status==='fulfilled')for(const event of result.value)map.set(event.id,event);
    const result={events:[...map.values()].sort((a,b)=>a.start.localeCompare(b.start)),partial:responses.some(x=>x.status==='rejected'),updatedAt:new Date().toISOString()};
    footballFeed.data=result;footballFeed.until=Date.now()+(result.partial?30000:60000);return result;
  })().finally(()=>{footballFeed.pending=null;});
  return footballFeed.pending;
}

// Independent existing schedule fallback. No media URLs or provider playback
// claims are copied into fallback events. Keep stale live scores out of the UI.
function scheduleFallback(feed,now=Date.now()){
  const age=now-Date.parse(feed?.updatedAt||'');
  if(!Number.isFinite(age)||age<0||age>15*60000)return {events:[],partial:true,fallback:true,unavailable:true,updatedAt:null};
  const events=(Array.isArray(feed.events)?feed.events:[]).filter(e=>e&&typeof e.id==='string'&&e.title&&e.sport&&
    ['scheduled','live'].includes(e.status)&&Number.isFinite(Date.parse(e.start))&&
    (e.status==='scheduled'?Date.parse(e.start)>=now:!feed.stale&&age<=5*60000))
    .slice(0,180).map(e=>({id:e.id,title:e.title,sport:matchoraSport(e.sport),league:e.league,start:e.start,status:e.status,
      home:{name:e.home?.name||'',logo:e.home?.logo||''},away:{name:e.away?.name||'',logo:e.away?.logo||''},
      source:'Schedule directory',channelCount:0,channels:[],embed:'',video:false}));
  return {events,partial:true,fallback:true,unavailable:events.length===0,updatedAt:feed.updatedAt};
}
function createFixtureRecovery(primary,backup,clock=Date.now){
  let retryAt=0,pending=null,failed=0;
  return async function(){
    if(pending)return pending;
    pending=(async()=>{
      if(clock()>=retryAt){
        try{const data=await primary();failed=0;retryAt=0;return data;}
        catch{failed=Math.min(5,failed+1);retryAt=clock()+Math.min(15*60000,60000*2**(failed-1));}
      }
      try{return scheduleFallback(await backup(),clock());}
      catch{return {events:[],partial:true,fallback:true,unavailable:true,updatedAt:null};}
    })().finally(()=>{pending=null;});
    return pending;
  };
}
module.exports=function installWebLiveRoutes(app, { userFromRequest,readSportsSchedule } = {}) {
  const recovery=createFixtureRecovery(getMatchoraSports,()=>readSportsSchedule());
  const fixtures=req=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').split(':')[0].toLowerCase())?recovery():getMatchoraSports();
  // This gate applies only to /api/web-live. Do not change /api/live, /tv,
  // native APK routes or the site's public login and account APIs.
  // No channel metadata or source URLs are returned to anonymous guest cookies.
  app.use('/api/web-live', async (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (typeof userFromRequest !== 'function') {
      return res.status(503).json({ code: 'AUTH_UNAVAILABLE', error: 'Live TV sign-in is temporarily unavailable.' });
    }
    try {
      const member = await userFromRequest(req);
      if (!member) {
        return res.status(401).json({ code: 'ACCOUNT_REQUIRED', error: 'Create a free Zorvi account or sign in to watch Live TV.' });
      }
      req.webLiveMember = member;
      next();
    } catch (error) { next(error); }
  });
  // Mounted before the legacy /sports and /live-tv handlers in server.js.
  // Keep the public web URL stable on both the Render and custom domains.
  // Existing native Fire TV Live TV route retained when web/mobile files are updated.
  const tvLivePage = path.join(__dirname, 'assets', 'zorvi-tv-live.html');
  app.get(['/tv/live', '/tv/live/'], (_req, res) => {
    res.set('Cache-Control', 'no-store').sendFile(tvLivePage);
  });
  const webPage = path.join(__dirname, 'zorvi-web-live.html');
  const querySuffix = req => {
    const url = new URL(req.originalUrl, 'http://localhost');
    return url.search;
  };
  app.get(['/livetv', '/livetv/'], (_req, res) => {
    res.set('Cache-Control', 'no-store').sendFile(webPage);
  });
  app.get(['/live-tv', '/live-tv/'], (req, res) => {
    res.set('Cache-Control', 'no-store').redirect(302, '/livetv' + querySuffix(req));
  });
  // Retire the standalone Sports & PPV page. Existing bookmarks return to the
  // new Live TV hub; do not expose an outdated second sports/navigation experience.
  app.get(['/sports', '/sports/','/sports-ppv','/sports-ppv/'], (_req, res) => {
    res.set('Cache-Control', 'no-store').redirect(302, '/livetv');
  });
  // Replays are retired from Live TV across web, mobile and Fire TV.
  // Keep old bookmarks useful, without mounting replay feeds or video-source APIs.
  app.get(['/livetv/replays','/livetv/replays/'], (_req, res) => {
    res.set('Cache-Control','no-store').redirect(302, '/livetv');
  });
  app.get(['/tv/live/replays','/tv/live/replays/'], (_req, res) => {
    res.set('Cache-Control','no-store').redirect(302, '/tv/live');
  });
  app.get('/api/web-live/football/matchora',async(req,res)=>{
    if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.headers.host||'').toLowerCase().split(':')[0]))return res.status(404).json({error:'Not found.'});
    try{const feed=await fixtures(req);return res.json({...feed,events:feed.events.filter(e=>e.sport==='Football')});}
    catch{return res.status(503).json({error:'Football fixture feed temporarily unavailable.'});}
  });
  // Shared sports feed for approved hosted TV domains.
  app.get('/api/web-live/sports/matchora',async(req,res)=>{
    if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.headers.host||'').toLowerCase().split(':')[0]))return res.status(404).json({error:'Not found.'});
    try{return res.json(await fixtures(req));}
    catch{return res.status(503).json({error:'Sports fixture feed temporarily unavailable.'});}
  });
  app.get('/api/web-live/countries',(_req,res)=>res.json({countries:[{code:'ALL',name:'International / all partner listings'},...countries]}));
  // Independent logo request avoids delaying the channel guide or player.
  app.get('/api/web-live/logos',async(req,res)=>{
    const country=clean(req.query.country,3).toUpperCase();
    if(!validCountry(country))return res.status(400).json({error:'Unsupported country.'});
    const ids=clean(req.query.ids,1300).split(',').filter(id=>/^[a-f0-9]{24}$/.test(id)).slice(0,48);
    if(!ids.length)return res.json({logos:{}});
    try{
      const [catalog,logos]=await Promise.all([listCountry(country),ensureLogoDirectory()]);
      const allowed=new Set(ids);
      const mapped={};
      for(const c of catalog.channels){
        if(!allowed.has(c.id))continue;
        const url=logoForChannel(c,logos);
        if(url)mapped[c.id]=url;
      }
      return res.set('Cache-Control','private, max-age=3600').json({logos:mapped});
    }catch{return res.json({logos:{}});}
  });

  app.get('/api/web-live/channels',async(req,res)=>{
    const country=clean(req.query.country,3).toUpperCase();
    if(!validCountry(country))return res.status(400).json({error:'Select a supported country.'});
    const q=clean(req.query.q,80).toLowerCase();
    const category=clean(req.query.category,50);
    if(category && !browseCategories.includes(category))return res.status(400).json({error:'Unsupported category.'});
    const page=Math.max(1,Math.min(100,Number.parseInt(req.query.page,10)||1));
    const limit=48;
    try {
      const catalog=await (previewHost(req)?previewCountry(country):listCountry(country));
      const playable=String(req.query.playable||'')==='1';
    const filtered=catalog.channels.filter(c=>(!q||[c.name,c.category,c.browseCategory,c.description,c.providers.join(' ')].join(' ').toLowerCase().includes(q)) &&
        (!category || c.browseCategory===category) && (!playable || c.sources.length>0));
      const chunk=filtered.slice((page-1)*limit,page*limit);
      const categoryCounts=Object.fromEntries(browseCategories.map(label=>[label,0]));
      for(const c of catalog.channels)categoryCounts[c.browseCategory]=(categoryCounts[c.browseCategory]||0)+1;
      return res.json({country,page,limit,count:filtered.length,hasMore:page*limit<filtered.length,
        categories:browseCategories,categoryCounts,
        channels:chunk.map(c=>publicRow(c,catalog.config.programmes)),
        checkedAt:new Date().toISOString(),stale:catalog.stale,partial:catalog.failed,
        fallback:catalog.backup,partnerConfigured:Boolean(process.env.ZORVI_WEB_LIVE_DADDY_API_KEY)});
    }catch{return res.status(503).json({error:'Live TV guide is temporarily unavailable.',channels:[]});}
  });
  app.get('/api/web-live/channels/:country/:id/sources',async(req,res)=>{
    const country=clean(req.params.country,3).toUpperCase();
    if(!validCountry(country)|| !/^[a-f0-9]{24}$/.test(req.params.id))return res.status(404).json({error:'Channel not found'});
    try {
      const data=await (previewHost(req)?previewCountry(country):listCountry(country));
      const c=data.channels.find(x=>x.id===req.params.id);
      if(!c)return res.status(404).json({error:'Channel unavailable'});
      return res.json({id:c.id,name:c.name,sources:c.sources.map(({priority,verified,...rest})=>({...rest,verified})),
        providerUrl:c.providerUrl||null,providers:c.providers,stale:Boolean(data.stale||data.failed)});
    }catch{return res.status(503).json({error:'Channel sources temporarily unavailable'});}
  });
};
module.exports.healthSnapshot=healthSnapshot;
module.exports._test={keyFor,mergeChannels,approvedSource,channelEntry,guideFor,daddyCountry,publicRow,validCountry,logoKey,buildLogoDirectory,logoForChannel};
