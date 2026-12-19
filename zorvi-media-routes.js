'use strict';
/* Extra TMDB read-only routes for Zorvi movie/series/episode detail pages.
 * Mounted into the EXISTING Express backend, preserving accounts and SQLite.
 */
module.exports = function installZorviMediaRoutes(app, tmdb, query, {metadataPreviewEnabled=()=>false,metadataLocale=()=> 'en-US'}={}) {
  if (typeof tmdb !== 'function') throw new Error('Missing existing TMDB helper');
  const validId = v => /^[1-9]\d{0,9}$/.test(String(v||''));

// Read-only editorial collections. Server-side whitelist prevents arbitrary TMDB proxying.
// Results are cached and shared across visitors to keep API traffic manageable.
const catalogCache = { data: null, expires: 0, pending: null };
const {createMetadataCache}=require('./zorvi-metadata-cache');
const previewCollections=createMetadataCache({maxEntries:26,maxBytes:4*1024*1024,maxEntryBytes:1024*1024,maxPending:26});
const releaseMax = () => new Date().toISOString().slice(0, 10);
const featuredMovie = (genre, extra = {}) => ({ with_genres: genre, sort_by: 'popularity.desc',
  'primary_release_date.lte': releaseMax(), 'vote_count.gte': 180,
  include_adult: 'false', ...extra });
const featuredTv = (genre, extra = {}) => ({ with_genres: genre, sort_by: 'popularity.desc',
  'first_air_date.lte': releaseMax(), 'vote_count.gte': 80,
  include_adult: 'false', ...extra });
const collectionSpecs = [
  ['hindi-cinema', 'HINDI CINEMA', 'Discover Hindi-language films · video availability depends on your sources',
    'movie', '/discover/movie', { with_original_language:'hi', include_adult:'false',
      sort_by:'popularity.desc', 'primary_release_date.lte':releaseMax() }],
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
function isRequestedAnimation(detail){
  if(!detail||!Number.isSafeInteger(detail.id)||detail.id<=0||detail.adult===true)return false;
  const names=[detail.name,detail.original_name].map(v=>String(v||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' '));
  const year=Number(String(detail.first_air_date||'').slice(0,4));
  return names.includes('helluva boss')&&year>=2019&&year<=2020;
}
async function resolveRequestedAnimation(){
  const english={language:'en-US'};
  let detail=await tmdb('/tv/289892',english).catch(()=>null);
  if(isRequestedAnimation(detail))return detail;
  const search=await tmdb('/search/tv',{...english,query:'Helluva Boss',include_adult:'false'});
  const candidates=(Array.isArray(search.results)?search.results:[]).filter(isRequestedAnimation).slice(0,3);
  for(const item of candidates){
    detail=await tmdb('/tv/'+item.id,english).catch(()=>null);
    if(isRequestedAnimation(detail))return detail;
  }
  throw Error('Requested animation title could not be verified');
}
async function requestedAnimationCollection(repair=false) {
  // Helluva Boss has TMDB TV id 289892. Never invent a video source here:
  // this is catalogue information only, using the same title detail player flow.
  const detail = repair?await resolveRequestedAnimation():await tmdb('/tv/289892');
  if (!repair&&String(detail.name || '').trim().toLowerCase() !== 'helluva boss') {
    throw new Error('Helluva Boss TMDB identity mismatch');
  }
  let related=[];
  try {
    const payload=await tmdb('/tv/'+detail.id+'/similar', {include_adult:'false'});
    related=Array.isArray(payload.results)?payload.results:[];
  } catch (e) { console.warn('Related animated shows unavailable:',e.message); }
  const results=verifiedItems({results:[detail,...related]},'tv');
  if(repair&&!results.some(row=>row.id===detail.id))throw Error('Requested animation artwork unavailable');
  return {id:'requested-animation',title:'REQUESTED: HELLUVA BOSS & MORE',
    description:'Requested animated series · catalogue entries do not guarantee playback',
    type:'tv',results};
}
function currentCollectionParams(id,params){
  const current={...params};
  if(id!=='classics')for(const key of ['primary_release_date.lte','first_air_date.lte'])if(key in current)current[key]=releaseMax();
  return current;
}
// A bounded, shared daily window: discovery shelves change once every 24 hours.
function homepageCollectionPage(id,day){
  if(!Number.isSafeInteger(day))return 1;
  const salt=Array.from(id).reduce((sum,ch)=>sum+ch.charCodeAt(0),0);
  return 1+((day+salt)%5+5)%5;
}
async function rotatingCollection(id,title,description,type,endpoint,params,refreshDates,day){
  const filters=refreshDates?currentCollectionParams(id,params):params;
  // Ranked shelves own page one. Daily discovery draws from the next four pages.
  const rankedNetwork=Number.isSafeInteger(day)&&['network-prime','network-netflix'].includes(id);
  const page=rankedNetwork?2+((day%4)+4)%4:homepageCollectionPage(id,day);
  let results;
  if(page>1){
    try{results=verifiedItems(await tmdb(endpoint,{...filters,page}),type);}catch{}
  }
  // Keep the category available even if a later discovery page is empty or sparse.
  if(!results||results.length<8){
    const first=verifiedItems(await tmdb(endpoint,filters),type);
    results=[...new Map([...(results||[]),...first].map(item=>[item.id,item])).values()].slice(0,14);
  }
  return {id,title,description,type,results};
}
// Network collections reflect original network metadata, not current exclusivity or streaming rights.
const networkSpecs=[
 ['network-netflix','From Netflix','213'],
 ['network-hbo','From HBO','49'],
 ['network-prime','From Prime Video','1024'],
 ['network-disney','From Disney+','2739'],
 ['network-apple','From Apple TV','2552'],
 ['network-hulu','From Hulu','453']
];
// A ranked shelf must always use the first popularity page, not the hourly
// rotating network discovery page. These are TMDB-based Netflix network picks,
// not Netflix's official viewing figures or a guarantee of playback.
async function networkTopPicks(id,brand,network){
  const data=await tmdb('/discover/tv',{with_networks:network,sort_by:'popularity.desc',include_adult:'false','first_air_date.lte':releaseMax(),page:1});
  const results=verifiedItems(data,'tv').filter(item=>/^\d{4}-\d{2}-\d{2}$/.test(item.first_air_date||'')).sort((a,b)=>(Number(b.popularity)||0)-(Number(a.popularity)||0)).slice(0,10);
  return {id,title:brand+' Top '+results.length+' picks',description:brand+' network series ranked by TMDB popularity; not an official '+brand+' chart.',type:'tv',results};
}
async function buildCollections(refreshDates=false,repair=false,day=null,rankPreview=false) {
  const results = await Promise.allSettled([
    christmasCollection(),
    requestedAnimationCollection(repair),
    ...(rankPreview?[networkTopPicks('netflix-top-picks','Netflix','213'),networkTopPicks('prime-top-picks','Prime','1024')]:[]),
    ...collectionSpecs.map(([id,title,description,type,endpoint,params]) =>
      rotatingCollection(id,title,description,type,endpoint,params,refreshDates,day)),
    ...(Number.isSafeInteger(day)?networkSpecs.map(([id,title,network])=>rotatingCollection(id,title,'Series associated with this original network. Availability varies by region.','tv','/discover/tv',{with_networks:network,sort_by:'popularity.desc',include_adult:'false','first_air_date.lte':releaseMax()},true,day)):[])
  ]);
  const collections=results.flatMap((r,i) => r.status==='fulfilled' && r.value.results.length
    ? [r.value] : ((r.status==='rejected'?console.error(JSON.stringify({level:'error',event:'collection_failed',collection_index:i})):console.info(JSON.stringify({level:'info',event:'collection_empty',collection_index:i}))), []));
  // Day boundaries, sparse pages and movements in popularity can produce overlap.
  for(const brand of ['netflix','prime']){
    const top=collections.find(row=>row.id===brand+'-top-picks');
    const network=collections.find(row=>row.id==='network-'+brand);
    if(!top||!network)continue;
    const ids=new Set(top.results.map(item=>item.id));
    network.results=network.results.filter(item=>!ids.has(item.id));
  }
  return {collections:collections.filter(row=>row.results.length),generatedAt:new Date().toISOString()};
}
const customItemCache=new Map();
async function customItem(mediaId){
  if(metadataPreviewEnabled()){
    const [type,id]=mediaId.split('-');
    return verifiedItems({results:[await tmdb(`/${type}/${id}`)]},type)[0]||null;
  }
  const now=Date.now(),cached=customItemCache.get(mediaId);
  if(cached && cached.until>now)return cached.value;
  const [type,id]=mediaId.split('-');
  const item=await tmdb(`/${type}/${id}`);
  const valid=verifiedItems({results:[item]},type)[0]||null;
  customItemCache.set(mediaId,{value:valid,until:now+45*60*1000});
  if(customItemCache.size>80)customItemCache.delete(customItemCache.keys().next().value);
  return valid;
}
async function applyHomepageLayout(base){
  if(typeof query!=='function')return base;
  const db=await query('SELECT layout FROM zorvi_homepage_layout WHERE singleton=TRUE');
  const layout=db.rows[0]?.layout;
  if(!Array.isArray(layout))return base;
  const built=new Map(base.collections.map(item=>[item.id,item]));
  const output=[],seen=new Set();
  for(const entry of layout.slice(0,16)){
    if(!entry || typeof entry.id!=='string' || seen.has(entry.id))continue;
    seen.add(entry.id);
    if(entry.enabled===false)continue;
    const title=typeof entry.title==='string'&&entry.title.trim()?entry.title.slice(0,70):null;
    const description=typeof entry.description==='string'&&entry.description.trim()?entry.description.slice(0,130):null;
    const original=built.get(entry.id);
    if(original){output.push({...original,title:title||original.title,description:description||original.description});continue;}
    if(!/^custom-[a-z0-9-]{4,24}$/.test(entry.id) || !title || !description)continue;
    const ids=Array.isArray(entry.media_ids)?entry.media_ids.filter(id=>/^(movie|tv)-[1-9]\d{0,9}$/.test(id)).slice(0,12):[];
    const results=(await Promise.allSettled(ids.map(customItem))).flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);
    if(results.length)output.push({id:entry.id,title,description,type:'mixed',seasonal:false,results});
  }
  for(const original of base.collections)if(!seen.has(original.id))output.push(original);
  return {...base,collections:output};
}
app.get('/api/collections', async (req, res) => {
  try {
    const rotating=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').split(':')[0].toLowerCase());
    if(metadataPreviewEnabled()||rotating){
      const repair=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').split(':')[0].toLowerCase());
      const day=rotating?Math.floor(Date.now()/86400000):null;
      const rankPreview=rotating;
      const key=JSON.stringify([metadataLocale(),releaseMax(),repair,day,rankPreview]);
      const data=await previewCollections.get(key,async()=>{
        const value=await buildCollections(true,repair,day,rankPreview);
        if(!value.collections.length)throw new Error('Collections temporarily unavailable');
        return value;
      },{ttl:5*60000,stale:60*60000});
      // Always read the current editorial layout; never cache admin settings here.
      return res.set('Cache-Control','no-store').json(await applyHomepageLayout(data));
    }
    if (catalogCache.data && Date.now()<catalogCache.expires) return res.json(await applyHomepageLayout(catalogCache.data));
    if (!catalogCache.pending) catalogCache.pending=buildCollections()
      .then(data => { catalogCache.data=data;catalogCache.expires=Date.now()+60*60*1000;return data; })
      .finally(()=>{catalogCache.pending=null;});
    res.set('Cache-Control','public, max-age=60');
    res.json(await applyHomepageLayout(await catalogCache.pending));
  } catch (err) { error(res,err); }
});


// Full-catalog discovery for Movies / TV / Anime. Filters are applied by TMDB BEFORE
// pagination; never filter the 20-item /popular result client-side.
const browseCache = new Map();
const BROWSE_TTL_MS = 10 * 60 * 1000;
const BROWSE_MAX_CACHE = 180;
const browseGenres = {
  movies: new Set([12,14,16,18,27,28,35,36,53,80,878,9648,10749,10751]),
  series: new Set([16,18,35,37,80,99,9648,10751,10759,10762,10763,10764,10765,10766,10767,10768]),
  anime: new Set([16,18,35,9648,10759,10765,10768])
};
function cachedBrowse(key, factory) {
  // The staging TMDB cache already handles identical requests, including language.
  if(metadataPreviewEnabled())return Promise.resolve().then(factory);
  const now = Date.now();
  const hit = browseCache.get(key);
  if (hit && hit.until > now) return hit.promise;
  const promise = Promise.resolve().then(factory).catch(err => {
    browseCache.delete(key); throw err;
  });
  browseCache.set(key, {until:now + BROWSE_TTL_MS, promise});
  if (browseCache.size > BROWSE_MAX_CACHE) browseCache.delete(browseCache.keys().next().value);
  return promise;
}
function gcdBrowse(a,b) { while(b) [a,b] = [b,a%b]; return a; }
function randomStep(pages) {
  for (const value of [37,41,43,31,29,17,13,7,3,1]) if (gcdBrowse(value,pages) === 1) return value;
  return 1;
}
app.get('/api/browse/:kind', async (req,res) => {
  const kind = req.params.kind;
  if (!Object.hasOwn(browseGenres, kind)) return res.status(404).json({error:'Unknown catalog'});
  const page = Number(req.query.page ?? 1);
  const genre = req.query.genre === undefined || req.query.genre === '' ? 0 : Number(req.query.genre);
  const year = req.query.year === undefined || req.query.year === '' ? 0 : Number(req.query.year);
  const sort = String(req.query.sort || 'popular');
  const seed = req.query.seed === undefined ? 0 : Number(req.query.seed);
  // Explicit language filter is available only for the Movies catalogue.
  const language = String(req.query.language || '');
  const yearLimit = new Date().getUTCFullYear() + 1;
  // Staging TV provider browsing: metadata only, no entitlement or playback promises.
  const provider=String(req.query.provider||'');
  const region=String(req.query.region||'US').toUpperCase();
  if(provider&&(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.hostname||'').toLowerCase())||!['8','9','337','15','350','1899','531','387'].includes(provider)||!['US','GB','ES','FR','DE','IT','BR','IN','JP','KR','SA','TR','NL','PL','CA','AU'].includes(region)||kind==='anime'))return res.status(400).json({error:'Invalid provider filters'});
  if (!Number.isSafeInteger(page) || page < 1 || page > 500 ||
      !Number.isSafeInteger(genre) || (genre && !browseGenres[kind].has(genre)) ||
      !Number.isSafeInteger(year) || (year && (year < 1900 || year > yearLimit)) ||
      !['popular','rating','new','az','surprise'].includes(sort) ||
      !Number.isSafeInteger(seed) || seed < 0 || seed > 999999 ||
      !['','hi'].includes(language) || (language && kind !== 'movies')) {
    return res.status(400).json({error:'Invalid catalog filters'});
  }
  const isMovie = kind === 'movies';
  const media = isMovie ? 'movie' : 'tv';
  const endpoint = `/discover/${media}`;
  const order = sort === 'rating' ? 'vote_average.desc'
    : sort === 'new' ? (isMovie ? 'primary_release_date.desc' : 'first_air_date.desc')
    : sort === 'az' ? (isMovie ? 'title.asc' : 'name.asc') : 'popularity.desc';
  const params = { include_adult:'false', sort_by: order };
  if (genre || kind === 'anime') {
    params.with_genres = kind === 'anime' ? [16, genre].filter((v,i,a)=>v && a.indexOf(v)===i).join(',') : String(genre);
  }
  if (kind === 'anime') params.with_original_language='ja';
  if (language === 'hi') params.with_original_language='hi';
  if (year) params[isMovie?'primary_release_year':'first_air_date_year'] = String(year);
  if(provider){params.with_watch_providers=provider;params.watch_region=region;params.with_watch_monetization_types='flatrate';}
  if (sort === 'rating') params['vote_count.gte'] = isMovie ? 100 : 60;
  if (sort === 'new') params[isMovie?'primary_release_date.lte':'first_air_date.lte'] = new Date().toISOString().slice(0,10);
  const key = JSON.stringify({kind,page,genre,year,sort,language,provider,region:provider?region:'',seed:sort==='surprise'?seed:0});
  try {
    const payload = await cachedBrowse(key, async () => {
      let actualPage = page, result;
      if (sort === 'surprise') {
        // A stable, seed-based permutation of TMDB pages. No duplicate pages
        // until the user has visited every available page for these filters.
        const first = await cachedBrowse(JSON.stringify({endpoint,params,first:true}), () => tmdb(endpoint,{...params,page:1}));
        const pool = Math.min(500,Math.max(0,Number(first.total_pages)||0));
        if (!pool || page>pool) return {page,total_pages:pool,total_results:Number(first.total_results)||0,results:[]};
        actualPage = ((seed % pool) + (page-1)*randomStep(pool)) % pool + 1;
        result = actualPage===1 ? first : await tmdb(endpoint,{...params,page:actualPage});
      } else {
        result = await tmdb(endpoint,{...params,page});
      }
      const available = Math.min(500,Math.max(0,Number(result.total_pages)||0));
      const items = (Array.isArray(result.results)?result.results:[])
        .filter(item => item && Number.isSafeInteger(item.id) && item.id>0 && item.adult!==true
          && (item.title||item.name) && typeof item.poster_path==='string' && /^\/[a-zA-Z0-9_.-]+$/.test(item.poster_path))
        .map(item => ({...item, media_type:media}));
      return {page,total_pages:available,total_results:Math.max(0,Number(result.total_results)||0),results:items};
    });
    res.set('Cache-Control',metadataPreviewEnabled()?'no-store':'public, max-age=60');
    res.json(payload);
  } catch (err) { error(res,err); }
});

  // Weekly TMDB trending intersected with a provider's regional subscription
  // discovery results. This is NOT provider viewership or a provider Top 10.
  app.get('/api/tv/discovery-week',async(req,res)=>{
    const provider=String(req.query.provider||''),region=String(req.query.region||'US').toUpperCase();
    const movieGenre=Number(req.query.movieGenre||0),tvGenre=Number(req.query.tvGenre||0);
    if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.hostname||'').toLowerCase()))return res.sendStatus(404);
    if(!Number.isInteger(movieGenre)||!Number.isInteger(tvGenre)||(movieGenre&&!browseGenres.movies.has(movieGenre))||(tvGenre&&!browseGenres.series.has(tvGenre))||
      (provider&&(!['8','9','337','15','350','1899','531','387'].includes(provider)||!['US','GB','ES','FR','DE','IT','BR','IN','JP','KR','SA','TR','NL','PL','CA','AU'].includes(region)))||(!provider&&!movieGenre&&!tvGenre)||(provider&&(movieGenre||tvGenre)))return res.status(400).json({error:'Invalid discovery filters'});
    const get= (endpoint,params)=>cachedBrowse(JSON.stringify({tvWeekly:true,endpoint,params}),()=>tmdb(endpoint,params));
    const clean=(items,type)=>items.filter(item=>item&&Number.isSafeInteger(item.id)&&item.id>0&&item.adult!==true&&(item.title||item.name)&&typeof item.poster_path==='string').map(item=>({...item,media_type:type}));
    try{
      const media=provider?['movie','tv']:[...(movieGenre?['movie']:[]),...(tvGenre?['tv']:[])];
      const responses=await Promise.allSettled(media.map(async type=>{
        const recent=await Promise.allSettled([1,2,3].map(page=>get('/trending/'+type+'/week',{page})));
        if(!recent.some(result=>result.status==='fulfilled'))throw new Error('Weekly chart unavailable');
        const trending=recent.flatMap(result=>result.status==='fulfilled'&&Array.isArray(result.value?.results)?result.value.results:[]);
        let eligible;
        if(provider){
          const available=await Promise.allSettled([1,2,3,4,5,6].map(page=>get('/discover/'+type,{page,sort_by:'popularity.desc',include_adult:'false',with_watch_providers:provider,watch_region:region,with_watch_monetization_types:'flatrate'})));
          if(!available.some(result=>result.status==='fulfilled'))throw new Error('Provider catalog unavailable');
          const ids=new Set(available.flatMap(result=>result.status==='fulfilled'&&Array.isArray(result.value?.results)?result.value.results:[]).map(row=>row.id));
          eligible=trending.filter(row=>ids.has(row.id));
        }else eligible=trending.filter(row=>Array.isArray(row.genre_ids)&&row.genre_ids.includes(type==='movie'?movieGenre:tvGenre));
        const seen=new Set();
        return clean(eligible.filter(row=>!seen.has(row.id)&&seen.add(row.id)),type).slice(0,12);
      }));
      if(!responses.some(result=>result.status==='fulfilled'))throw new Error('Weekly discovery unavailable');
      res.set('Cache-Control','public, max-age=300');
      res.json({source:'TMDB weekly trending',providerCatalog:Boolean(provider),region:provider?region:null,partial:responses.some(result=>result.status==='rejected'),results:responses.flatMap(result=>result.status==='fulfilled'?result.value:[])});
    }catch(err){error(res,err);}
  });

  // Only the eight TV discovery brands; shared metadata cache, no account data.
  const tvProviderIds=new Set([8,9,337,15,350,1899,531,387]);
  let tvProviderLogos=null,tvProviderLogosUntil=0,tvProviderLogosJob=null;
  app.get('/api/tv/provider-logos',async(req,res)=>{
    if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.hostname||'').toLowerCase()))return res.sendStatus(404);
    try{
      if(!tvProviderLogos||Date.now()>=tvProviderLogosUntil){
        if(!tvProviderLogosJob)tvProviderLogosJob=Promise.allSettled([tmdb('/watch/providers/movie',{language:'en-US'}),tmdb('/watch/providers/tv',{language:'en-US'})]).then(results=>{
          const logos={...tvProviderLogos};
          for(const result of results)if(result.status==='fulfilled')for(const row of (Array.isArray(result.value?.results)?result.value.results:[])){
            if(tvProviderIds.has(row.provider_id)&&typeof row.logo_path==='string'&&/^\/[A-Za-z0-9_.-]+\.png$/i.test(row.logo_path))logos[row.provider_id]=row.logo_path;
          }
          if(!Object.keys(logos).length)throw new Error('No provider logos available');
          tvProviderLogos=logos;tvProviderLogosUntil=Date.now()+(Object.keys(logos).length===tvProviderIds.size?86400000:3600000);
        }).finally(()=>{tvProviderLogosJob=null;});
        await tvProviderLogosJob;
      }
      res.set('Cache-Control','public, max-age=3600');res.json({logos:tvProviderLogos});
    }catch(err){if(tvProviderLogos)return res.json({logos:tvProviderLogos});error(res,err);}
  });

  function error(res, reason) {
    console.error('Zorvi media API:', reason?.message||reason);
    res.status(502).json({error:'Unable to load additional media information'});
  }
  app.get('/api/media/:type/:id/availability', async (req,res)=>{
    if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').toLowerCase().split(':')[0]))return res.status(404).json({error:'Not found'});
    const {type,id}=req.params,region=String(req.query.region||'US').toUpperCase();
    const season=Number(req.query.season||0),episode=Number(req.query.episode||0);
    if(!['movie','tv'].includes(type)||!validId(id)||!['US','GB','CA','AU','IN','DE','FR','ES','IT','BR','JP','KR','NL','PL','MX'].includes(region)||
      !Number.isInteger(season)||!Number.isInteger(episode)||season<0||episode<0||season>999||episode>999||(Boolean(season)!==Boolean(episode))||(type==='movie'&&(season||episode)))return res.status(400).json({error:'Invalid availability request'});
    try{
      const {releaseGate,regionalRelease,listingResult}=require('./zorvi-release-availability');
      const details=await tmdb('/'+type+'/'+id,type==='movie'?{append_to_response:'release_dates'}:{});
      let date=type==='movie'?regionalRelease(details,region).date:details.first_air_date;
      if(season&&episode){
        const info=await tmdb('/tv/'+id+'/season/'+season);
        date=(info.episodes||[]).find(x=>x.episode_number===episode)?.air_date;
      }
      const gate=releaseGate(date);
      res.set('Cache-Control','no-store');
      if(season&&episode&&gate.status==='coming_soon')return res.json({...gate,region,zorvi_playable:false});
      const listings=await tmdb('/'+type+'/'+id+'/watch/providers');
      return res.json(listingResult(listings,region,type,id,gate,Boolean(season&&episode)));
    }catch(err){return res.status(502).json({error:'Availability could not be verified right now'});}
  });
  // Staging-only metadata for the Prime-inspired title treatment.
  app.get('/api/media/:type/:id/title-logo', async (req,res)=>{
    if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').split(':')[0].toLowerCase()))return res.sendStatus(404);
    const {type,id}=req.params;
    if(!['tv','movie'].includes(type)||!validId(id))return res.status(400).json({error:'Invalid media identifier'});
    try{
      const data=await tmdb('/'+type+'/'+id+'/images',{include_image_language:'en,null'});
      const logo=chooseTitleLogo(data?.logos);
      res.json({logo});
    }catch(err){error(res,err)}
  });
  function chooseTitleLogo(logos){
    return (Array.isArray(logos)?logos:[]).filter(row=>typeof row?.file_path==='string'&&/^\/[A-Za-z0-9._-]+\.(png|svg|webp)$/i.test(row.file_path)&&(!row.iso_639_1||row.iso_639_1==='en')).sort((a,b)=>Number(b.iso_639_1==='en')-Number(a.iso_639_1==='en')+(Number(b.vote_count||0)-Number(a.vote_count||0))/1000)[0]?.file_path||'';
  }
  app.get('/api/media/:type/:id', async (req, res) => {
    const {type,id} = req.params;
    if (!['tv','movie'].includes(type) || !validId(id)) return res.status(400).json({error:'Invalid media identifier'});
    try {
      // content_ratings / release_dates supply the age rating (e.g. TV-14) shown on Zorvi TV.
      const ratings = type === 'tv' ? 'content_ratings' : 'release_dates';
      const result = await tmdb(`/${type}/${id}`, {append_to_response:`credits,videos,similar,${ratings}${['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').split(':')[0].toLowerCase())?',images':''}`,include_image_language:'en,null'});
      res.json(result);
    } catch (err) {error(res,err)}
  });
  app.get('/api/media/tv/:id/season/:season', async (req,res) => {
    const {id,season}=req.params;
    if (!validId(id) || !/^\d{1,3}$/.test(String(season)) || Number(season)>999) return res.status(400).json({error:'Invalid season identifier'});
    try {res.json(await tmdb(`/tv/${id}/season/${Number(season)}`))}catch(err){error(res,err)}
  });
};
