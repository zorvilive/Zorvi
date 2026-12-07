'use strict';
/* ZORVI CINEMATIC — existing backend API compatible, no exposed TMDB keys. */
const $=id=>document.getElementById(id);
const icon=name=>`<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const byId=new Map(),saved=new Map();
const catalog={trending:[],movies:[],series:[],anime:[],curated:[],justReleased:[],communityTrending:[],comingSoon:{movies:[],series:[],networks:{}}};
const ZORVI_LAYOUTS=['cinematic','showcase','gallery'];
let layoutChoice='cinematic';
const stylePhone=matchMedia('(max-width:760px), (max-width:1000px) and (max-height:560px) and (pointer:coarse)');
const browseStyle=()=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&['netflix','prime'].includes(document.documentElement.dataset.zstyle)?document.documentElement.dataset.zstyle:'zorvi';
function layoutStorageKey(user){return `zorvi_layout_v1_${user?.id??'guest'}`;}
function applyLayout(){let chosen;try{chosen=localStorage.getItem(layoutStorageKey(currentUser));}catch{}
  layoutChoice=browseStyle()!=='zorvi'?'cinematic':ZORVI_LAYOUTS.includes(chosen)?chosen:'cinematic';
  document.documentElement.dataset.zorviLayout=layoutChoice;
  const indicator=document.getElementById('layoutCurrent');if(indicator)indicator.textContent=browseStyle()==='netflix'?'Netflix-inspired':browseStyle()==='prime'?'Prime Video-inspired':layoutChoice.charAt(0).toUpperCase()+layoutChoice.slice(1);
  if(document.getElementById('rails')?.querySelector('.rail'))renderRails();
}
const GUEST_KEY='zorvi_watchlist_v2';
const discoveryUpgrade=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
if(discoveryUpgrade)document.documentElement.classList.add('z-live-search');
function searchText(value){return String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');}
function editDistance(a,b){
  if(a.length>80||b.length>80)return 99;
  let prev=Array.from({length:b.length+1},(_,i)=>i),older=null;
  for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++){row[j]=Math.min(prev[j]+1,row[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));if(older&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])row[j]=Math.min(row[j],older[j-2]+1);}older=prev;prev=row;}
  return prev[b.length];
}
function matchScore(query,title){
  const q=searchText(query),t=searchText(title);if(!q||!t)return 0;
  if(q===t)return 100;
  if(t.startsWith(q+' '))return 90;
  if(q.length>=3&&t.includes(q))return 76;
  const qs=q.split(' '),ts=t.split(' ');if(qs.length>1&&qs.every(x=>ts.some(y=>y.startsWith(x))))return 70;
  if(q.length<4||q.length>80)return 0;
  const limit=q.length>=8?2:1;
  const candidates=[t,...(qs.length===1?ts:ts.slice(0,Math.max(0,ts.length-qs.length+1)).map((_,i)=>ts.slice(i,i+qs.length).join(' ')))];
  let best=99;for(const c of candidates)if(Math.abs(q.length-c.length)<=limit)best=Math.min(best,editDistance(q,c));
  return best<=limit?60-best*8:0;
}
function rankSearch(query,rows,known){
  const map=new Map();
  for(const raw of rows||[]){if(!raw||!['movie','tv'].includes(raw.media_type)||raw.adult===true||!Number.isInteger(raw.id)||raw.id<1)continue;const key=raw.media_type+'-'+raw.id;const score=Math.max(...[raw.title,raw.name,raw.original_title,raw.original_name].map(t=>matchScore(query,t)));map.set(key,{raw,score,remote:true,index:map.size});}
  for(const item of known||[]){if(!item||!isValidId(item.id)||map.has(item.id))continue;const score=matchScore(query,item.title);if(score>=44)map.set(item.id,{item,score,remote:false,index:map.size});}
  return [...map.values()].sort((a,b)=>b.score-a.score||Number(b.remote)-Number(a.remote)||a.index-b.index).slice(0,40);
}

const genres={12:'Adventure',14:'Fantasy',16:'Animation',18:'Drama',27:'Horror',28:'Action',35:'Comedy',36:'History',53:'Thriller',80:'Crime',878:'Sci-Fi',9648:'Mystery',10749:'Romance',10751:'Family',10759:'Action & Adventure',10765:'Sci-Fi & Fantasy',10768:'War & Politics'};
let detailMode=false;
let titlePopupState=null;
let page='home',featured=null,currentDetail=null,currentDetails=null,currentSeason=1,currentEpisode=1,currentTab='overview',currentUser=null,authReady=false,searchToken=0,searchTimer=null,toastTimer=null,detailToken=0,loginMode='login',savedBusy=false,accountBusy=false,returnFocus=null,episodeRequestVersion=0;
const escapeHTML=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const fallback='/assets/hero.webp';
// Hindi cinema is a locale-targeted rail, not a default English collection.
// Use the site's existing explicit language/region choices. Browser locale is
// only a fallback, and a saved English choice overrides Hindi browser defaults.
function filmLocalePreferences() {
  let saved = null, liveCountry = '';
  try {
    const value = JSON.parse(localStorage.getItem('zorvi:tv:preferences-v1') || 'null');
    if (value && typeof value === 'object') saved = value;
    liveCountry = String(localStorage.getItem('zorvi-live-tv-country') || '').toUpperCase();
  } catch (_) { /* Private/incognito storage is optional. */ }
  const browserLocale = String(navigator.language || 'en-US');
  const parts = browserLocale.replace('_','-').split('-');
  const language = String(saved?.language || parts[0] || 'en').toLowerCase();
  const region = String(saved?.region || parts.find(part => /^[A-Z]{2}$/.test(part)) || '').toUpperCase();
  return {language, region, liveCountry};
}
function showHindiCinema() {
  const {language,region,liveCountry} = filmLocalePreferences();
  return language === 'hi' || ['IN','FJ'].includes(region) || ['IN','FJ'].includes(liveCountry);
}

const HERO_VARIANTS=['nebula','aurora','supernova','midnight'];
let heroRotationTimer=0;
let lastHeroHourKey='';
function imageURL(path,size='w500') {return typeof path==='string'&&/^\/[\w.-]+$/.test(path)?`https://image.tmdb.org/t/p/${size}${path}`:''}
function safeImage(url){return typeof url==='string'&&/^https:\/\/image\.tmdb\.org\/t\/p\/(w300|w342|w500|w780|w1280|original)\/[\w.-]+$/.test(url)?url:fallback}
const imageErrorHandlers=new WeakMap();
function errorImage(img,alternate=''){
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){img.addEventListener('error',()=>{if(!img.src.endsWith(fallback))img.src=fallback},{once:true});return;}
  const previous=imageErrorHandlers.get(img);if(previous)img.removeEventListener('error',previous);
  const other=safeImage(alternate);let tried=false;
  const handle=()=>{if(!tried&&other!==fallback&&img.src!==other){tried=true;img.src=other;return;}if(!img.src.endsWith(fallback))img.src=fallback;else img.removeEventListener('error',handle);};
  imageErrorHandlers.set(img,handle);img.addEventListener('error',handle);
}
async function api(url,options={}){const response=await fetch(url,{credentials:'same-origin',cache:'no-store',...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers}});const json=await response.json().catch(()=>({}));if(!response.ok)throw new Error(json.error||`Request failed (${response.status})`);return json}
// Bound the whole JSON request even on mobile engines without AbortSignal.timeout.
function apiWithDeadline(url,ms,options={}){
  const controller=typeof AbortController==='function'?new AbortController():null;
  let timer;
  const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{reject(new Error('Request timed out'));controller?.abort();},ms);});
  return Promise.race([timeout,Promise.resolve().then(()=>api(url,{...options,...(controller?{signal:controller.signal}:{})}))]).finally(()=>clearTimeout(timer));
}
function notify(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3200)}
function isValidId(id){return /^(movie|tv)-[1-9]\d{0,9}$/.test(String(id))}
const availabilityPreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
const cinematicDetailsPreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&!document.documentElement.classList.contains('zorvi-tv');
const availabilityMemo=new Map();
function futureRelease(date){return /^\d{4}-\d{2}-\d{2}$/.test(date||'')&&date>new Date().toISOString().slice(0,10);}
async function checkTitleAvailability(id,season=0,episode=0){
  if(!availabilityPreview||!isValidId(id))return null;
  const cacheKey=id+':'+season+':'+episode,old=availabilityMemo.get(cacheKey);
  if(old&&old.until>Date.now())return old.promise;
  const [type,number]=id.split('-');
  const params=new URLSearchParams({region:'US'});
  if(type==='tv'&&season&&episode){params.set('season',season);params.set('episode',episode);}
  const promise=apiWithDeadline('/api/media/'+type+'/'+number+'/availability?'+params,5000)
    .catch(()=>{availabilityMemo.delete(cacheKey);return {status:'unconfirmed',region:'US',check_failed:true,zorvi_playable:false};});
  availabilityMemo.set(cacheKey,{promise,until:Date.now()+15*60000});
  if(availabilityMemo.size>100)availabilityMemo.delete(availabilityMemo.keys().next().value);
  return promise;
}
window.zorviCheckTitleAvailability=checkTitleAvailability;
function paintAvailability(item,result){
  if(!availabilityPreview||featured?.id!==item.id)return;
  const control=$('detailWatch');
  if(!control)return;
  let note=$('zorviAvailabilityNote');
  if(!note){
    note=document.createElement('p');note.id='zorviAvailabilityNote';note.className='muted';
    note.setAttribute('role','status');note.style.cssText='font-size:12px;line-height:1.5;margin:10px 0;color:inherit;opacity:.9';
    control.closest('.hero-actions')?.after(note);
  }
  const future=futureRelease(item.upcomingDateISO||item.releaseDate)||(result?result.status==='coming_soon':false);
  control.disabled=future;
  const party=$('watchTogether');
  if(party){if(future&&!party.disabled){party.disabled=true;party.dataset.releaseGate='1';}else if(!future&&party.dataset.releaseGate==='1'){party.disabled=false;delete party.dataset.releaseGate;}}
  if(cinematicDetailsPreview){
    control.innerHTML=icon(future?'info':'play')+(future?' Coming soon':' Play');
    control.title=future?'This title is not yet released':'Open player';
    note.replaceChildren();
    note.hidden=!future;
    if(future)note.textContent='Coming soon'+(result?.release_date?' · '+result.release_date:'');
    return;
  }
  control.innerHTML=icon('info')+(future?' Coming soon':result?' Try playback':' Checking availability…');
  control.title=future?'This title is not yet listed for streaming':'Playback on Zorvi is not verified';
  note.replaceChildren();
  if(!result){note.textContent=future?'Upcoming release · checking streaming listings…':'Checking streaming listings…';return;}
  if(future){note.textContent='Coming soon'+(result.release_date?' · '+result.release_date:'')+' · Streaming not listed.';return;}
  if(result.status==='streaming_listed'){
    const groups=result.groups||{},names=[...new Set(Object.values(groups).flat())].slice(0,5);
    note.textContent=(item.media==='tv'?'Series':'Title')+' listed on '+names.join(', ')+' (US). Zorvi playback is unverified. ';
    if(result.link){const link=document.createElement('a');link.href=result.link;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Where to watch';note.append(link,document.createTextNode(' · '));}
    note.append(document.createTextNode('Availability: JustWatch via TMDB.'));
  }else note.textContent=result.check_failed?'Availability check unavailable. Zorvi playback is unverified.':'No US streaming listing confirmed. Zorvi playback is unverified.';
}
function refreshTitleAvailability(item){
  if(!availabilityPreview)return;
  paintAvailability(item,null);
  void checkTitleAvailability(item.id).then(result=>{if(result)paintAvailability(item,result);});
}
function normalize(raw,source){if(!raw||!Number.isInteger(raw.id)||raw.adult===true)return null;const media=raw.media_type||(['movies'].includes(source)?'movie':'tv');if(!['movie','tv'].includes(media))return null;const title=raw.title||raw.name;if(!title)return null;const genreIds=raw.genre_ids||(Array.isArray(raw.genres)?raw.genres.map(g=>g.id):[]);const type=media==='movie'?'Movie':source==='anime'||(raw.original_language==='ja'&&genreIds.includes(16))?'Anime':'Series';const item={id:`${media}-${raw.id}`,title:String(title),type,genres:genreIds.map(g=>genres[g]).filter(Boolean).slice(0,4).join(', ')||'Entertainment',genreIds,releaseDate:String(raw.release_date||raw.first_air_date||'').slice(0,10),year:String(raw.release_date||raw.first_air_date||'').slice(0,4)||'TBA',duration:media==='movie'?'Movie':'TV Series',rating:Number(raw.vote_average)>0?Number(raw.vote_average).toFixed(1):'N/A',votes:Number(raw.vote_count)||0,popularity:Number(raw.popularity)||0,description:raw.overview||'Description unavailable.',badge:source==='trending'?'TRENDING':source==='anime'?'ANIME':'POPULAR',image:imageURL(raw.poster_path),backdrop:imageURL(raw.backdrop_path,'w1280'),media};const previous=byId.get(item.id);if(previous){if(type==='Anime')previous.type=type;if(item.releaseDate)previous.releaseDate=item.releaseDate;if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){if(item.image)previous.image=item.image;if(item.backdrop)previous.backdrop=item.backdrop;if(item.description!=='Description unavailable.')previous.description=item.description;}return previous}byId.set(item.id,item);return item}
function cleanSaved(raw){if(!isValidId(raw?.id)||typeof raw.title!=='string')return null;return {...raw,title:raw.title.slice(0,250),image:safeImage(raw.image),backdrop:safeImage(raw.backdrop)}}
function guestSaved(){try{const data=JSON.parse(localStorage.getItem(GUEST_KEY)||'[]');return Array.isArray(data)?data.map(cleanSaved).filter(Boolean):[]}catch{return []}}
function updateSaves(refreshList=true){const badge=$('listBadge');badge.textContent=String(saved.size);badge.hidden=!saved.size;const button=$('heroSave');if(featured){let yes=saved.has(featured.id);button.innerHTML=icon(yes?'check':'plus')+`<span>${yes?'In My List':'Watchlist'}</span>`;button.setAttribute('aria-pressed',String(yes));button.disabled=savedBusy}if(refreshList&&page==='list')renderCatalog()}
async function syncWatchlist(){const data=await api('/api/watchlist');saved.clear();for(const raw of data.results||[]){const clean=cleanSaved(raw);if(clean){saved.set(clean.id,clean);byId.set(clean.id,clean)}}updateSaves()}
async function toggleSaved(){if(!featured||savedBusy)return;if(!authReady){notify('Checking your session. Try again shortly.');return}savedBusy=true;updateSaves();const item=featured;const existed=saved.has(item.id);try{if(currentUser){if(existed){await api(`/api/watchlist/${encodeURIComponent(item.id)}`,{method:'DELETE'});saved.delete(item.id)}else{const data=await api('/api/watchlist',{method:'POST',body:JSON.stringify({id:item.id})});const clean=cleanSaved(data.item);if(!clean)throw new Error('Invalid saved-title response');saved.set(item.id,clean)}}else{if(existed)saved.delete(item.id);else saved.set(item.id,item);localStorage.setItem(GUEST_KEY,JSON.stringify([...saved.values()]))}notify(existed?'Removed from My List':'Added to My List')}catch(e){notify(`Could not update watchlist: ${e.message}`)}finally{savedBusy=false;updateSaves()}}
const phoneArtwork = ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()) && matchMedia('(max-width:760px), (max-width:1000px) and (max-height:560px) and (pointer:coarse)');
function displayImage(url, size) {
  const image = safeImage(url);
  if (!phoneArtwork || !phoneArtwork.matches) return image;
  return image.replace(/\/t\/p\/(?:original|w1280|w780)\//, '/t/p/' + size + '/');
}
function poster(item,landscape=false){const button=document.createElement('button');button.className='poster-card'+(landscape?' is-landscape':'');button.type='button';button.dataset.id=item.id;button.setAttribute('aria-label',`Open ${item.title} details`);button.innerHTML=`<span class="poster-image"><img src="${escapeHTML(displayImage(landscape ? (item.backdrop || item.image) : item.image, devicePixelRatio > 1.5 ? 'w780' : 'w300'))}" alt="" loading="lazy" decoding="async"><span class="poster-badge">${escapeHTML(availabilityPreview&&futureRelease(item.releaseDate)?'COMING SOON':item.badge||'DISCOVER')}</span><span class="poster-play">${icon(availabilityPreview||item.upcomingDate?'info':'play')}</span></span><span class="poster-caption"><span style="min-width:0"><span class="poster-name">${escapeHTML(item.title)}</span><span class="poster-sub">${escapeHTML(item.upcomingDate||item.year)} · ${escapeHTML(item.type)}</span></span>${item.upcomingDate?'':`<span class="poster-rating">${escapeHTML(item.rating)} ★</span>`}</span>`;errorImage(button.querySelector('img'));button.addEventListener('click',()=>{if(!cinematicDetailsPreview&&!$('searchOverlay').hidden)closeOverlay('searchOverlay');void selectTitle(item)});return button}

const historyHomepageEnabled=()=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
/* Separate buttons preserve native keyboard/TV focus instead of nesting buttons. */
function discoveryPoster(item,landscape){
  if(!currentUser||historyHomepageEnabled())return poster(item,landscape);
  const wrap=document.createElement('div');wrap.className='zorvi-discovery-card';
  const card=poster(item,landscape);
  const hide=document.createElement('button');hide.type='button';hide.className='zorvi-discovery-hide';
  hide.textContent='×';hide.title='Not interested';hide.setAttribute('aria-label',`Not interested in ${item.title}`);
  hide.addEventListener('click',async()=>{
    if(hide.disabled)return;hide.disabled=true;
    try{
      await api('/api/discovery/feedback',{method:'PUT',body:JSON.stringify({media_id:item.id})});
      recommendationState.hidden.add(item.id);renderRails();
      notify(`Hidden ${item.title} from suggestions`);
    }catch(err){hide.disabled=false;notify(`Could not hide title: ${err.message}`);}
  });
  wrap.append(card,hide);return wrap;
}
async function resetHiddenSuggestions(){
  try{await api('/api/discovery/feedback',{method:'DELETE'});
    recommendationState.hidden.clear();renderRails();notify('Hidden titles restored');}
  catch(error){notify(`Could not restore hidden titles: ${error.message}`);}
}
/* Personalized rails: real account watch history, not generic category-only sorting.
   Recommendations are metadata suggestions, not promises of stream availability. */
const recommendationState = {
  accountId:null, watched:new Set(), hidden:new Set(), genres:new Map(), similar:new Map(), candidates:[],
  active:false, loadedAt:0, generation:0
};
const CATEGORY_GENRES={space:[878],thrillers:[53,9648],comedy:[35],family:[10751],action:[28],
  fantasy:[14],drama:[18]};
function clearRecommendations(){
  recommendationState.generation++;
  recommendationState.accountId=null;
  recommendationState.watched=new Set();
  recommendationState.hidden=new Set();
  recommendationState.genres=new Map();
  recommendationState.similar=new Map();
  recommendationState.candidates=[];
  recommendationState.active=false;
  recommendationState.loadedAt=0;
  if($('rails')?.querySelector('.rail'))renderRails();
}
const recommendationQualityPreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
function personalScore(item){
  const similar=recommendationState.similar.get(item.id)||0;
  const matches=(item.genreIds||[]).reduce((sum,id)=>sum+(recommendationState.genres.get(id)||0),0);
  const rating=Math.min(10,Math.max(0,Number(item.rating)||0));
  if(recommendationQualityPreview){const genreCount=Math.max(1,(item.genreIds||[]).length);const votes=Math.max(0,Number(item.votes)||0);return similar*5+matches/Math.sqrt(genreCount)*1.8+(rating-5)*Math.min(1,Math.log1p(votes)/7)*.35;}
  return similar*4.5+matches*1.9+rating*.17;
}
function canSuggestInRail(item,row){
  if(!item?.image || !item?.backdrop)return false;
  if(recommendationState.watched.has(item.id)||recommendationState.hidden.has(item.id))return false;
  if(row.id==='popular')return item.media==='movie';
  if(row.id==='series')return item.media==='tv';
  if(row.id==='anime')return item.type==='Anime';
  const theme=CATEGORY_GENRES[row.id];
  if(theme)return (row.items?.[0]?.media ? item.media===row.items[0].media : true) && theme.some(id=>item.genreIds?.includes(id));
  // Trending must still be trending; Just Released must still be newly released.
  // Christmas, critics' selections and classics must keep editorial eligibility.
  return false;
}
function personalizedRailItems(row){
  const items=rankedRailItems(row);
  if(!homepageCycleEnabled()||row.id.startsWith('custom-')||['because-watched','hidden-gems','trending','community-trending','just-released','requested-animation','acclaimed','classics'].includes(row.id)||(row.id==='popular'&&browseStyle()==='netflix'))return items;
  if(items.length<2)return items;
  const hour=Math.floor(Date.now()/3600000);
  const offset=((hour*7)%items.length+items.length)%items.length;
  return [...items.slice(offset),...items.slice(0,offset)];
}
function rankedRailItems(row){
  if(!recommendationState.active||row.id==='community-trending')return row.items.filter(item=>!recommendationState.hidden.has(item.id));
  const excludeWatched=historyHomepageEnabled()&&['because-watched','hidden-gems','popular','series','anime'].includes(row.id);
  const existing=new Map(row.items.filter(item=>!recommendationState.hidden.has(item.id)&&(!excludeWatched||!recommendationState.watched.has(item.id))).map((item,i)=>[item.id,{item,index:i,origin:true}]));
  for(const item of recommendationState.candidates){
    if(!existing.has(item.id)&&canSuggestInRail(item,row)){
      existing.set(item.id,{item,index:row.items.length+existing.size,origin:false});
    }
  }
  const results=[...existing.values()].sort((a,b)=>{
    const watchedA=recommendationState.watched.has(a.item.id)?1:0;
    const watchedB=recommendationState.watched.has(b.item.id)?1:0;
    if(watchedA!==watchedB)return watchedA-watchedB;
    const scoreA=personalScore(a.item)+(a.origin?.9:0)-a.index*.014;
    const scoreB=personalScore(b.item)+(b.origin?.9:0)-b.index*.014;
    return scoreB-scoreA;
  });
  const ranked=results.map(entry=>entry.item);
  if(!recommendationQualityPreview||!['because-watched','hidden-gems'].includes(row.id))return ranked;
  const remaining=ranked.filter(item=>!futureRelease(item.releaseDate)),diverse=[],counts=new Map();
  while(remaining.length&&diverse.length<20){
    let best=0,bestScore=-Infinity;
    for(let i=0;i<Math.min(40,remaining.length);i++){const item=remaining[i],genre=item.genreIds?.[0]||0;const penalty=(counts.get(genre)||0)*1.5;const score=personalScore(item)-penalty-i*.05;if(score>bestScore){best=i;bestScore=score;}}
    const item=remaining.splice(best,1)[0],genre=item.genreIds?.[0]||0;counts.set(genre,(counts.get(genre)||0)+1);diverse.push(item);
  }
  return diverse;
}
// Use confirmed viewing rather than merely opening a player or saving a title.
function viewingHistorySeeds(rows,now=Date.now()){
  const valid=(Array.isArray(rows)?rows:[]).filter(row=>row&&['movie','tv'].includes(row.media_type)&&Number.isSafeInteger(Number(row.media_id))&&Number(row.media_id)>0);
  const ordered=valid.filter(row=>row.completed===true||Number(row.completed)===1||Number(row.position_seconds)>=5)
    .sort((a,b)=>(Number(b.last_watched_at)||0)-(Number(a.last_watched_at)||0));
  const unique=new Map();
  for(const row of ordered){
    const id=row.media_type+'-'+Number(row.media_id);
    if(!unique.has(id))unique.set(id,row);
  }
  const history=[...unique.values()];
  const strong=recommendationQualityPreview?history.filter(row=>Number(row.completed)===1||Number(row.position_seconds)>=60||(Number(row.duration_seconds)>0&&Number(row.position_seconds)/Number(row.duration_seconds)>=.05)):history;
  const ranked=recommendationQualityPreview?[...(strong.length?strong:history)].sort((a,b)=>historySeedWeight(b,now)-historySeedWeight(a,now)):history;
  const recent=ranked.slice(0,6);
  const older=ranked.slice(6).sort((a,b)=>historySeedWeight(b,now)-historySeedWeight(a,now)).slice(0,2);
  return {watched:new Set(unique.keys()),seeds:[...recent,...older]};
}
function historySeedWeight(row,now=Date.now()){
  const age=Math.max(0,(now-(Number(row.last_watched_at)||0))/86400000);
  const recent=.3+2.7*Math.exp(-age/21);
  const duration=Number(row.duration_seconds),position=Math.max(0,Number(row.position_seconds)||0);
  const completion=row.completed===true||Number(row.completed)===1?1:duration>0?Math.min(1,position/duration):Math.min(1,position/1200);
  return recent*(.25+.75*completion);
}
async function loadPersonalRecommendations(force=false){
  const account=currentUser?.id;
  const profile=window.ZorviViewingProfile?.id||'main';
  const scope=account==null?null:account+':'+profile;
  if(!account){clearRecommendations();return;}
  if(!force&&recommendationState.accountId===scope&&Date.now()-recommendationState.loadedAt<4*60*1000)return;
  if(recommendationState.accountId!==scope){clearRecommendations();}
  const generation=++recommendationState.generation;
  recommendationState.accountId=scope;
  try{
    // A failure to load user feedback must not hide an otherwise working homepage.
    const [data, feedback]=await Promise.all([
      api('/api/progress'),
      api('/api/discovery/feedback').catch(()=>({not_interested:[]}))
    ]);
    if(generation!==recommendationState.generation||currentUser?.id!==account||(window.ZorviViewingProfile?.id||'main')!==profile)return;
    recommendationState.hidden=new Set((Array.isArray(feedback?.not_interested)?feedback.not_interested:[]).filter(isValidId).slice(0,500));
    const observed=new Set();
    const historyRows=(Array.isArray(data?.results)?data.results:[]).filter(row=>{
      if(!['movie','tv'].includes(row.media_type)||!Number.isSafeInteger(Number(row.media_id))||Number(row.media_id)<1)return false;
      const key=`${row.media_type}-${row.media_id}`;
      if(observed.has(key))return false;
      observed.add(key);return true;
    });
    const recent=historyRows.slice(0,10);
    const followUps=[...saved.values()].filter(item=>isValidId(item.id) && !observed.has(item.id)).slice(0,4)
      .map(item=>({media_type:item.id.split('-')[0],media_id:Number(item.id.split('-')[1]),position_seconds:0,watchlist:true}));
    const historyView=historyHomepageEnabled()?viewingHistorySeeds(data.results):null;
    const seeds=historyView?historyView.seeds:[...recent,...followUps].slice(0,8);
    if(!seeds.length){
      recommendationState.watched=historyView?historyView.watched:observed;recommendationState.active=false;
      recommendationState.genres=new Map();recommendationState.similar=new Map();recommendationState.candidates=[];
      recommendationState.loadedAt=Date.now();renderRails();return;
    }
    const history=historyView?historyView.watched:observed;
    const genreWeights=new Map(),similar=new Map(),suggestions=new Map();
    // Cap requests and run small batches so an account with long history cannot flood TMDB.
    const seed=seeds;
    for(let offset=0;offset<seed.length;offset+=3){
      const batch=await Promise.allSettled(seed.slice(offset,offset+3).map(row=>api(`/api/media/${row.media_type}/${row.media_id}`)));
      if(generation!==recommendationState.generation||currentUser?.id!==account||(window.ZorviViewingProfile?.id||'main')!==profile)return;
      batch.forEach((result,index)=>{
        if(result.status!=='fulfilled')return;
        const details=result.value;
        const row=seed[offset+index];
        const rowWeight=historyView?historySeedWeight(row):Math.max(1.1,3.1-(offset+index)*.21)*(row.watchlist?.68:1);
        const depth=Number(row.position_seconds)>0?1.15:1;
        for(const g of (Array.isArray(details?.genres)?details.genres:[]))if(Number.isSafeInteger(g.id)){
          genreWeights.set(g.id,(genreWeights.get(g.id)||0)+rowWeight*depth);
        }
        const similarRows=Array.isArray(details.similar?.results)?details.similar.results:[];
        const recommended=historyView&&Array.isArray(details.recommendations?.results)?details.recommendations.results:[];
        const related=[...new Map([...recommended,...similarRows].map(raw=>[raw.id,raw])).values()];
        related.slice(0,18).forEach(raw=>{
          const item=normalize({...raw,media_type:row.media_type},row.media_type==='movie'?'movies':'series');
          if(!item||history.has(item.id)||recommendationState.hidden.has(item.id)||!item.image)return;
          similar.set(item.id,(similar.get(item.id)||0)+rowWeight);
          suggestions.set(item.id,item);
        });
      });
    }
    if(generation!==recommendationState.generation||currentUser?.id!==account||(window.ZorviViewingProfile?.id||'main')!==profile)return;
    recommendationState.watched=history;
    recommendationState.genres=genreWeights;
    recommendationState.similar=similar;
    recommendationState.candidates=[...suggestions.values()];
    recommendationState.active=genreWeights.size>0||suggestions.size>0;
    recommendationState.loadedAt=Date.now();
    renderRails();
  }catch(error){
    if(generation!==recommendationState.generation)return;
    console.warn('Personal recommendations temporarily unavailable:',error.message);
    recommendationState.active=false;
    recommendationState.loadedAt=Date.now();
    renderRails();
  }
}

function activeBrowseExperience(){return window.ZorviBrowseExperiences?.[browseStyle()]||null;}
function experienceApi(host){return {host,mobile:stylePhone.matches,image:displayImage,errorImage,icon,open:item=>void selectTitle(item),navigate,itemsFor:personalizedRailItems,hidden:id=>recommendationState.hidden.has(id),isUpcoming:item=>Boolean(item.upcomingDate||(availabilityPreview&&futureRelease(item.releaseDate))),upcomingFor:row=>window.ZorviUpcomingRails?.createCompanion(row,catalog.comingSoon),wire:wirePreviewRail};}
function experienceCard(item){const experience=activeBrowseExperience();return experience?experience.card(item,experienceApi(null)):poster(item);}
function mountExperienceNavigation(){
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()))return;
  document.querySelectorAll('[data-zs-experience-nav],.zs-prime-icon-rail').forEach(n=>n.remove());
  const experience=activeBrowseExperience(),bar=document.querySelector('.topbar'),actions=bar?.querySelector('.header-actions');
  document.documentElement.classList.toggle('zs-independent-nav',Boolean(experience&&bar&&actions));
  if(!experience||!bar||!actions)return;
  const desktop=experience.navigation(experienceApi(null));desktop.dataset.zsExperienceNav='desktop';bar.insertBefore(desktop,actions);
  const mobile=experience.navigation(experienceApi(null));mobile.dataset.zsExperienceNav='mobile';bar.after(mobile);
  if(browseStyle()==='prime'){const rail=document.createElement('nav');rail.className='zs-prime-icon-rail';rail.setAttribute('aria-label','Quick navigation');for(const [label,name,action] of [['Home','home',()=>navigate('home')],['Search','search',()=>openSearch()],['Browse categories','grid',()=>navigate('genres')],['My stuff','layers',()=>navigate('list')]]){const button=document.createElement('button');button.type='button';button.title=label;button.setAttribute('aria-label',label);if(name==='search'){button.setAttribute('aria-controls','searchOverlay');button.setAttribute('aria-expanded',String(!$('searchOverlay').hidden));}else button.dataset.primeQuickPage=name==='home'?'home':name==='grid'?'genres':'list';button.innerHTML=icon(name);button.addEventListener('click',action);rail.append(button);}bar.after(rail);}
  for(const nav of [desktop,mobile])nav.querySelectorAll('[data-page]').forEach(b=>{const yes=b.dataset.page===page;b.classList.toggle('is-active',yes);if(yes)b.setAttribute('aria-current','page');});
  document.querySelectorAll('[data-prime-quick-page]').forEach(b=>{if(b.dataset.primeQuickPage===page)b.setAttribute('aria-current','page');});
}
function refreshExperienceCatalogCards(){
  if(!isFullBrowse())return;
  const host=$('catalogGrid');
  for(const card of [...host.querySelectorAll('.poster-card[data-id]')]){const item=byId.get(card.dataset.id);if(item){const next=experienceCard(item);const focused=card===document.activeElement;card.replaceWith(next);if(focused)next.focus({preventScroll:true});}}
}
function wirePreviewRail(section,track,head){
  const prev=head.querySelector('.prev'),next=head.querySelector('.next');
  section.classList.add('zs-scroll-rail');
  track.tabIndex=0;track.setAttribute('role','region');track.setAttribute('aria-label',head.querySelector('.rail-title').textContent+' titles');
  const update=()=>{const max=Math.max(0,track.scrollWidth-track.clientWidth);prev.disabled=track.scrollLeft<=2;next.disabled=track.scrollLeft>=max-2;section.classList.toggle('zs-has-prev',!prev.disabled);section.classList.toggle('zs-has-next',!next.disabled);};
  const slide=dir=>{const distance=Math.max(120,track.clientWidth*.86);track.scrollBy({left:dir*distance,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});};
  prev.addEventListener('click',()=>slide(-1));next.addEventListener('click',()=>slide(1));
  track.addEventListener('scroll',update,{passive:true});
  track.addEventListener('keydown',e=>{if(e.target!==track)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();slide(e.key==='ArrowLeft'?-1:1);}});
  let drag=null,suppressClick=false;
  track.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'||e.button!==0)return;drag={id:e.pointerId,x:e.clientX,left:track.scrollLeft,active:false};suppressClick=false;delete track.dataset.dragClick;});
  track.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId||!(e.buttons&1))return;const dx=e.clientX-drag.x;if(!drag.active&&Math.abs(dx)<7)return;if(!drag.active){drag.active=true;track.classList.add('zs-dragging');track.setPointerCapture?.(e.pointerId);}e.preventDefault();track.scrollLeft=drag.left-dx;});
  const finish=e=>{if(!drag||drag.id!==e.pointerId)return;suppressClick=drag.active;if(suppressClick){track.dataset.dragClick='1';setTimeout(()=>{delete track.dataset.dragClick;suppressClick=false;},0);}drag=null;track.classList.remove('zs-dragging');update();};
  track.addEventListener('pointerup',finish);track.addEventListener('pointercancel',finish);track.addEventListener('lostpointercapture',finish);
  track.addEventListener('click',e=>{if(suppressClick&&e.detail!==0){suppressClick=false;delete track.dataset.dragClick;e.preventDefault();e.stopImmediatePropagation();}},true);
  track.addEventListener('dragstart',e=>e.preventDefault());
  // Preserve normal vertical page scrolling; native horizontal trackpad/touch and Shift-wheel work.
  track.addEventListener('wheel',e=>{if(e.shiftKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)&&track.scrollWidth>track.clientWidth){e.preventDefault();track.scrollLeft+=e.deltaY*(e.deltaMode===1?16:1);}}, {passive:false});
  requestAnimationFrame(update);if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(()=>{if(!section.isConnected){observer.disconnect();return;}update();});observer.observe(track);}
}
function renderRails(){
  const relevantCurated=catalog.curated.filter(row=>(row.id!=='netflix-top-picks'||browseStyle()==='netflix')&&(row.id!=='hindi-cinema'||showHindiCinema()));
  const discoveryPool=[...new Map([...recommendationState.candidates,...catalog.trending,...catalog.movies,...catalog.series,...relevantCurated.flatMap(row=>row.items)].map(item=>[item.id,item])).values()]
    .filter(item=>item?.image&&!recommendationState.watched.has(item.id)&&!recommendationState.hidden.has(item.id));
  const personalRows=recommendationState.active?[{
    id:'because-watched',title:'BECAUSE YOU WATCHED',description:historyHomepageEnabled()?'Inspired by what you watched recently and your viewing history':'Suggestions inspired by your viewing history and saved titles',
    items:discoveryPool.filter(item=>(recommendationState.similar.get(item.id)||0)>0||(historyHomepageEnabled()&&(item.genreIds||[]).some(id=>recommendationState.genres.has(id)))).sort((a,b)=>personalScore(b)-personalScore(a)).slice(0,20)
  },{
    id:'hidden-gems',title:'HIDDEN GEMS FOR YOU',description:'Highly rated stories related to your interests',
    items:discoveryPool.filter(item=>Number(item.rating)>=7 && item.votes>=40 && item.votes<=3000 && (item.genreIds||[]).some(id=>recommendationState.genres.has(id)))
      .sort((a,b)=>personalScore(b)-personalScore(a)).slice(0,20)
  }]:[];
  const defaults=[
    {id:'just-released',title:'JUST RELEASED',description:'Fresh movie and series premieres · playback depends on your sources',items:catalog.justReleased},
    {id:'trending',title:'TRENDING NOW',description:'Popular titles this week',items:catalog.trending},
    ...(catalog.communityTrending.length?[{id:'community-trending',title:'TRENDING ON ZORVI',description:'Popular with Zorvi viewers this week',items:catalog.communityTrending}]:[]),
    {id:'popular',title:'POPULAR MOVIES',description:'Your next cinematic obsession',items:catalog.movies},
    {id:'series',title:'SERIES WORTH STARTING',description:'One more episode',items:catalog.series},
    {id:'anime',title:'ANIMATION & BEYOND',description:'Step into another universe',items:catalog.anime}
  ];
  const holiday=catalog.curated.find(row=>row.id==='christmas');
  const extra=relevantCurated.filter(row=>row.id!=='christmas');
  const list=[...(holiday?[holiday]:[]), ...personalRows.filter(row=>row.items.length), ...defaults.slice(0,2),
    ...extra.slice(0,4), ...defaults.slice(2), ...extra.slice(4)];
  const rails=$('rails');const experience=activeBrowseExperience();const resume=$('continue-watching');
  if(resume?.parentElement===rails)rails.before(resume);
  if(experience){experience.renderHome(list,experienceApi(rails));if(resume){const style=browseStyle();const anchor=style==='netflix'?(rails.querySelector('#rail-network-netflix')||rails.querySelector('#rail-popular')):style==='prime'?rails.querySelector('#rail-prime-top-picks'):null;if(anchor)anchor.after(resume);}}
  else{delete rails.dataset.experience;rails.replaceChildren();
  for(const row of list){
    if(!row.items?.length)continue;
    const {id,title,description}=row;
    const items=personalizedRailItems(row);
    if(!items.length)continue;
    const section=document.createElement('section');section.className='rail';
    section.id='rail-'+id;section.dataset.rail=id;
    if(row.seasonal)section.classList.add('rail-seasonal');
    if(recommendationState.active)section.classList.add('rail-personalized');
    const head=document.createElement('div');head.className='rail-head';
    head.innerHTML=`<div><h3 class="rail-title">${escapeHTML(title)}</h3><span class="rail-description">${escapeHTML(description)}</span></div><div class="rail-arrows"><button class="rail-arrow prev" aria-label="Scroll ${escapeHTML(title)} left">${icon('chevron')}</button><button class="rail-arrow next" aria-label="Scroll ${escapeHTML(title)} right">${icon('chevron')}</button></div>`;
    if(recommendationState.active){
      const tip=document.createElement('span');
      tip.className='zorvi-personal-label';
      tip.textContent='✦ Picked for you';
      tip.title=historyHomepageEnabled()?'Recommendations based on your recent viewing and watch history':'Recommendations based on your viewing history and saved titles';
      head.querySelector('.rail-head > div')?.append(tip);
    }
    const track=document.createElement('div');track.className='rail-track';
    const landscape=layoutChoice!=='gallery';
    const max=layoutChoice==='showcase'?7:layoutChoice==='gallery'?12:14;
    items.slice(0,max).forEach(item=>track.append(discoveryPoster(item,landscape)));
    const scroll=dir=>{if(layoutChoice==='cinematic')track.scrollBy({left:dir*track.clientWidth*.78,behavior:'smooth'});};
    head.querySelector('.prev').addEventListener('click',()=>scroll(-1));head.querySelector('.next').addEventListener('click',()=>scroll(1));
    section.append(head,track);rails.append(section);
  }}
  if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){
    document.querySelectorAll('[data-zs-restore-hidden]').forEach(node=>node.remove());
    if(currentUser&&recommendationState.hidden.size){
      const label='Restore hidden recommendations';
      const targets=[
        [document.querySelector('#navMore .nav-more-links'),'topnav-item'],
        [document.querySelector('#zs-cinema-menu .zs-menu-group:nth-child(2)'),'zs-menu-item'],
        [document.querySelector('.zorvi-mobile-more-links'),'']
      ];
      for(const [host,cls] of targets){
        if(!host)continue;
        const reset=document.createElement('a');reset.href='#';reset.className=cls;reset.dataset.zsRestoreHidden='1';reset.textContent=label;
        reset.addEventListener('click',event=>{event.preventDefault();const menu=reset.closest('details');if(menu)menu.open=false;void resetHiddenSuggestions();});
        host.append(reset);
      }
    }
  }else if(currentUser&&recommendationState.hidden.size){
    const reset=document.createElement('button');reset.type='button';reset.className='zorvi-discovery-reset';
    reset.textContent=`Restore ${recommendationState.hidden.size} hidden title${recommendationState.hidden.size===1?'':'s'}`;
    reset.addEventListener('click',()=>void resetHiddenSuggestions());rails.append(reset);
  }
  renderSeasonFeature();
}
function renderSeasonFeature(){
  const box=$('seasonFeature');if(!box)return;
  const group=catalog.curated.find(x=>x.id==='christmas'&&x.items.length);
  const month=new Date().getMonth();
  const seasonIsHere=month===10||month===11||month===0;
  box.hidden=!group||!seasonIsHere;
  if(box.hidden)return;
  const images=$('seasonPosters');images.replaceChildren();
  personalizedRailItems(group).slice(0,3).forEach(item=>{
    const b=document.createElement('button');b.type='button';b.className='season-poster';
    b.setAttribute('aria-label',`Open ${item.title}`);
    const img=document.createElement('img');img.src=safeImage(item.image);img.alt='';img.loading='lazy';errorImage(img);b.append(img);
    b.addEventListener('click',()=>void selectTitle(item));images.append(b);
  });
}
async function loadCollections(){
  let incoming=[];
  try {
    const response=await api('/api/collections');
    incoming=(response.collections||[]).map(row=>({
      id:String(row.id).slice(0,32),title:String(row.title).slice(0,70),
      description:String(row.description).slice(0,130),seasonal:row.seasonal===true,
      items:(row.results||[]).map(raw=>normalize(raw,raw.media_type==='movie'?'movies':'series')).filter(Boolean)
    })).filter(row=>row.items.length);
  }catch(error){
    console.warn('Curated collections unavailable, using catalog-based recommendations:',error.message);
    const all=[...catalog.movies,...catalog.trending,...catalog.series];
    const group=(id,title,description,genre,type)=>({id,title,description,
      items:[...new Map(all.filter(x=>x.genreIds.includes(genre)&&(!type||x.media===type))
        .map(x=>[x.id,x])).values()].slice(0,14)});
    incoming=[
      group('space','BEYOND THE STARS','Big-screen worlds beyond our own',878,'movie'),
      group('thrillers','ONE MORE TWIST','Tense stories and impossible choices',53,'movie'),
      group('comedy','A REASON TO LAUGH','Good company, great comedy',35,'movie'),
      group('action','FULL THROTTLE','The biggest action adventures',28,'movie')
    ].filter(row=>row.items.length);
    try {
      const holiday=await api('/api/search?q=christmas');
      const items=(holiday.results||[]).filter(x=>x.media_type==='movie'&&
        /christmas|holiday|santa/i.test((x.title||'')+' '+(x.overview||'')))
        .map(x=>normalize(x,'movies')).filter(Boolean);
      if(items.length)incoming.unshift({id:'christmas',title:'CHRISTMAS UNDER THE STARS',
        description:'The festive film collection · Christmas favourites and winter magic',
        seasonal:true,items});
    }catch(err){console.warn('Holiday fallback unavailable:',err.message);}
  }
  catalog.curated=incoming;
  renderRails();
  if(browseStyle()==='prime'&&page==='home'&&!detailMode&&homepageRefreshSafe()){const next=pickFeaturedFilmForHour();if(next&&next.id!==featured?.id){displayHero(next);lastHeroHourKey=heroHourKey();}}
}

const catalogDescriptions={movies:['FEATURE FILMS','Movies','Stories made for the big screen.'],series:['YOUR NEXT BINGE','TV Series','Find your next favourite series.'],anime:['ANIMATED UNIVERSES','Anime','Discover animated worlds and characters.'],list:['YOUR COLLECTION','My List','Stories saved just for you.'],trending:['THE HOTTEST PICKS','Trending','Discover what the world is watching.'],new:['JUST ARRIVED','New Releases','Recently released titles.'],foryou:['DISCOVER MORE','For You','Explore our curated picks.'],collections:['CURATED UNIVERSES','Collections','Explore stories across genres.'],genres:['FIND YOUR MOOD','Genres','Browse by what you love.']};

const webDiscoveryEnabled=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
if(webDiscoveryEnabled)document.documentElement.classList.add('zsubscription-grid-preview');
const webDiscoveryGenres=[['Action',28,10759],['Adventure',12,10759],['Animation',16,16],['Comedy',35,35],['Crime',80,80],['Documentaries',0,99],['Drama',18,18],['Family',10751,10751],['Fantasy',14,10765],['History',36,0],['Horror',27,0],['Mystery',9648,9648],['Romance',10749,0],['Science fiction',878,10765],['Thriller',53,0],['Kids',0,10762],['Reality',0,10764],['Western',0,37],['War & politics',0,10768]];
const webDiscoveryProviders=[['Netflix','8'],['Prime Video','9'],['Disney+','337'],['Hulu','15'],['Apple TV+','350'],['Max','1899'],['Paramount+','531'],['Peacock','387']];
const webDiscovery={choice:null,mode:'overview',generation:0,key:'',abort:null,cache:new Map()};
const isWebDiscovery=(name=page)=>webDiscoveryEnabled&&['genres','subscriptions'].includes(name);
function wdNode(tag,cls,text){const node=document.createElement(tag);if(cls)node.className=cls;if(text!==undefined)node.textContent=text;return node;}
function wdButton(label,action,cls){const b=wdNode('button',cls,label);b.type='button';b.addEventListener('click',action);return b;}
function wdRegion(){const {region,liveCountry}=filmLocalePreferences();const supported=['US','GB','ES','FR','DE','IT','BR','IN','JP','KR','SA','TR','NL','PL','CA','AU'];return supported.includes(region)?region:supported.includes(liveCountry)?liveCountry:'US';}
function wdImage(path,size='original'){return typeof path==='string'&&/^\/[A-Za-z0-9_.-]+$/.test(path)?'https://image.tmdb.org/t/p/'+size+path:'';}
function wdCancel(){webDiscovery.generation++;webDiscovery.abort?.abort();webDiscovery.abort=null;webDiscovery.key='';}
async function wdRequest(path,signal){const hit=webDiscovery.cache.get(path);if(hit&&Date.now()-hit.time<600000)return hit.data;
 const controller=new AbortController(),abort=()=>controller.abort();if(signal.aborted)abort();else signal.addEventListener('abort',abort,{once:true});const timer=setTimeout(abort,15000);
 try{const data=await api(path,{signal:controller.signal});if(webDiscovery.cache.size>=100)webDiscovery.cache.delete(webDiscovery.cache.keys().next().value);webDiscovery.cache.set(path,{time:Date.now(),data});return data;}finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}}
function wdSlug(choice){return choice?choice[0].toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''):'';}
function wdUrl(name,choice,mode,replace=false){const url=new URL(location.href);url.hash='';if(isWebDiscovery(name)){url.pathname='/';url.searchParams.set('browse',name);if(choice)url.searchParams.set('category',wdSlug(choice));else url.searchParams.delete('category');if(choice&&mode!=='overview')url.searchParams.set('collection',mode);else url.searchParams.delete('collection');}else{url.searchParams.delete('browse');url.searchParams.delete('category');url.searchParams.delete('collection');}if(url.href!==location.href)history[replace?'replaceState':'pushState'](history.state,'',url);}
function wdRead(){const url=new URL(location.href),name=url.searchParams.get('browse');if(!isWebDiscovery(name))return null;const provider=name==='subscriptions',choice=(provider?webDiscoveryProviders:webDiscoveryGenres).find(item=>wdSlug(item)===url.searchParams.get('category'))||null;const requested=url.searchParams.get('collection');const mode=choice&&['movies','series'].includes(requested)&&(provider||choice[requested==='movies'?1:2])?requested:'overview';return {name,choice,mode};}
function wdRestore(){const state=wdRead();if(!state)return false;navigate(state.name,{fromHistory:true,choice:state.choice,mode:state.mode});return true;}
function wdParams(choice,provider,kind,sort='popular',n=1){const q=new URLSearchParams({page:String(n),sort});if(provider){q.set('provider',choice[1]);q.set('region',wdRegion());}else q.set('genre',String(choice[kind==='movies'?1:2]));return '/api/browse/'+kind+'?'+q;}
function wdSelect(choice,mode='overview'){webDiscovery.choice=choice;webDiscovery.mode=mode;wdUrl(page,choice,mode);renderWebDiscovery(true);window.scrollTo({top:0,behavior:'auto'});$('catalogTitle').setAttribute('tabindex','-1');$('catalogTitle').focus({preventScroll:true});}
function renderWebDiscovery(force=false){
 const provider=page==='subscriptions',choice=webDiscovery.choice,mode=webDiscovery.mode,style=browseStyle();
 const key=[page,choice?.[0]||'',mode,style,wdRegion()].join('|');
 let host=$('webDiscovery');if(!host){host=wdNode('div','wd-discovery');host.id='webDiscovery';$('catalogGrid').before(host);}
 if(!force&&webDiscovery.key===key&&host.childElementCount)return;
 wdCancel();webDiscovery.key=key;const generation=webDiscovery.generation,controller=new AbortController();webDiscovery.abort=controller;
 const valid=()=>generation===webDiscovery.generation&&isWebDiscovery()&&!controller.signal.aborted;
 const get=path=>wdRequest(path,controller.signal);
 $('catalogView').classList.add('wd-mode');$('filters').hidden=true;$('catalogPagination').hidden=true;
 $('catalogEyebrow').textContent=provider?'EXPLORE PROVIDERS':'EXPLORE BY GENRE';$('catalogTitle').textContent=choice?choice[0]:provider?'Subscriptions':'Genres';
 $('catalogDesc').textContent=choice?(provider?'Browse titles listed in the '+wdRegion()+' subscription catalog.':'Explore collections of '+choice[0].toLowerCase()+' titles.'):(provider?'Find movies and shows by streaming service.':'Choose a genre to discover your next watch.');
 host.replaceChildren();host.dataset.style=style;
 const attachArt=(tile,url)=>{if(!url||!valid())return;const img=wdNode('img','wd-choice-art');img.alt='';img.decoding='async';img.loading='lazy';img.addEventListener('load',()=>tile.classList.add('wd-has-art'),{once:true});img.addEventListener('error',()=>{if(url.includes('/original/')){img.src=url.replace('/original/','/w185/');img.addEventListener('error',()=>img.remove(),{once:true});}else img.remove();},{once:true});tile.prepend(img);img.src=url;};
 if(!choice){
   const grid=wdNode('div','wd-choices '+(provider?'wd-provider-choices':'wd-genre-choices'));host.append(grid);
   const entries=provider?webDiscoveryProviders:webDiscoveryGenres,used=new Set(),usedTitles=new Set();
   const tiles=entries.map(item=>{const b=wdButton('',()=>wdSelect(item),'wd-choice');b.setAttribute('aria-label',item[0]);b.append(wdNode('span','wd-choice-name',item[0]));grid.append(b);return b;});
   if(provider){get('/api/tv/provider-logos').then(data=>entries.forEach((item,i)=>attachArt(tiles[i],wdImage(data.logos?.[item[1]])))).catch(()=>{});}
   else{
     let index=0;async function worker(){while(index<entries.length&&valid()){const i=index++,item=entries[i],kind=item[1]?'movies':'series';try{for(let n=1;n<=2&&valid();n++){const data=await get(wdParams(item,false,kind,'popular',n));const raw=(Array.isArray(data?.results)?data.results:[]).find(row=>row&&wdImage(row.backdrop_path,'w780')&&!used.has(row.backdrop_path)&&!usedTitles.has((row.media_type||kind)+':'+row.id));if(raw){used.add(raw.backdrop_path);usedTitles.add((raw.media_type||kind)+':'+raw.id);attachArt(tiles[i],wdImage(raw.backdrop_path,'w780'));break;}if(n>=Number(data.total_pages||0))break;}}catch{}}}void Promise.allSettled([worker(),worker(),worker()]);
   }
   return;
 }
 const controls=wdNode('div','wd-controls');controls.append(wdButton('‹ All '+(provider?'subscriptions':'genres'),()=>wdSelect(null),'wd-back'));
 const kinds=[['movies','Movies',1],['series','Series',2]].filter(row=>provider||choice[row[2]]);
 for(const [id,label] of [['overview','Overview'],...kinds]){const b=wdButton(label,()=>wdSelect(choice,id),'wd-tab');b.setAttribute('aria-pressed',String(mode===id));controls.append(b);}host.append(controls);
 const status=wdNode('p','wd-status','Loading collections…');status.setAttribute('role','status');host.append(status);
 const content=wdNode('div','wd-content');host.append(content);
 function card(item){const b=wdButton('',()=>void selectTitle(item),'wd-title');b.setAttribute('aria-label','Open '+item.title+' details');const art=wdNode('span','wd-title-art');const url=style==='prime'?(item.backdrop||item.image):item.image;if(style==='prime'&&!item.backdrop)art.classList.add('wd-poster-fallback');const img=wdNode('img');img.alt='';img.loading='lazy';img.decoding='async';img.src=safeImage(url);errorImage(img,item.image);art.append(img);b.append(art,wdNode('strong','',item.title),wdNode('small','',[item.year,item.type].filter(Boolean).join(' · ')));return b;}
 const normalizeItems=(data,kind)=>(Array.isArray(data?.results)?data.results:[]).filter(raw=>raw&&Number.isSafeInteger(raw.id)&&raw.id>0&&raw.adult!==true).map(raw=>normalize(raw,kind|| (raw.media_type==='movie'?'movies':'series'))).filter(Boolean);
 if(mode!=='overview'){
   const grid=wdNode('div','wd-results');content.append(grid);let n=0,busy=false,seen=new Set();const more=wdButton('Load more',()=>void load(),'wd-more');more.hidden=true;content.append(more);
   async function load(){if(busy||!valid())return;busy=true;more.disabled=true;try{const data=await get(wdParams(choice,provider,mode,'popular',n+1));if(!valid())return;n++;for(const item of normalizeItems(data,mode))if(!seen.has(item.id)){seen.add(item.id);grid.append(card(item));}status.textContent=seen.size?'':'No matching titles available.';more.hidden=n>=Math.min(500,Number(data.total_pages)||0);}catch{if(valid()){status.textContent='Could not load titles. Try again.';more.hidden=false;}}finally{busy=false;more.disabled=false;}}void load();return;
 }
 const weekly=new URLSearchParams(provider?{provider:choice[1],region:wdRegion()}:{movieGenre:String(choice[1]||0),tvGenre:String(choice[2]||0)});
 const requests=[{title:'Trending this week'+(provider?' on '+choice[0]:''),path:'/api/tv/discovery-week?'+weekly}];
 for(const [kind,label] of kinds)for(const [sort,prefix] of [['popular','Popular'],['new','Latest'],['rating','Highly rated']])requests.push({title:prefix+' '+label.toLowerCase(),path:wdParams(choice,provider,kind,sort),kind});
 const note=wdNode('p','wd-note',provider?'Regional catalog metadata and TMDB weekly trends, not official provider viewing counts.':'Weekly trends and ratings from TMDB.');host.insertBefore(note,status);
 function shelf(title,items){if(!items.length)return;const row=wdNode('section','wd-shelf'),head=wdNode('div','wd-shelf-head'),track=wdNode('div','wd-track');track.setAttribute('aria-label',title);const arrows=wdNode('div','wd-arrows');for(const [label,dir] of [['‹',-1],['›',1]]){const b=wdButton(label,()=>track.scrollBy({left:dir*track.clientWidth*.9,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}),'wd-arrow');b.setAttribute('aria-label',dir<0?'Previous titles':'More titles');arrows.append(b);}head.append(wdNode('h2','',title),arrows);row.append(head,track);const seen=new Set();for(const item of items.slice(0,18))if(!seen.has(item.id)){seen.add(item.id);track.append(card(item));}content.append(row);}
 (async()=>{let failed=0;for(let i=0;i<requests.length&&valid();i+=3){const batch=requests.slice(i,i+3),results=await Promise.allSettled(batch.map(row=>get(row.path)));if(!valid())return;results.forEach((r,j)=>{if(r.status==='fulfilled')shelf(batch[j].title,normalizeItems(r.value,batch[j].kind));else failed++;});}if(valid()){status.textContent=content.childElementCount?(failed?'Some collections are temporarily unavailable.':''):failed?'Could not load collections.':'No matching titles available.';if(failed){status.append(document.createTextNode(' '),wdButton('Retry',()=>renderWebDiscovery(true),'wd-tab'));}}})();
}

function renderCatalog(){if(isWebDiscovery()){renderWebDiscovery();return;}$('catalogView').classList.remove('wd-mode');const [eyebrow,title,desc]=catalogDescriptions[page]||catalogDescriptions.movies;$('catalogEyebrow').textContent=eyebrow;$('catalogTitle').textContent=browseStyle()==='prime'&&page==='list'?'My Stuff':title;$('catalogDesc').textContent=desc;let items=page==='list'?[...saved.values()]:page==='movies'?catalog.movies:page==='series'?catalog.series:page==='anime'?catalog.anime:page==='trending'?catalog.trending:page==='new'?[...catalog.justReleased,...catalog.movies,...catalog.series].filter(x=>Number(x.year)>=new Date().getFullYear()-1&&!futureRelease(x.releaseDate)):[...catalog.trending,...catalog.movies,...catalog.series];if(page==='foryou')items=[...recommendationState.candidates,...items];items=[...new Map(items.map(x=>[x.id,x])).values()];if(page==='foryou'&&recommendationState.active)items=items.filter(x=>!recommendationState.hidden.has(x.id)&&!recommendationState.watched.has(x.id)).sort((a,b)=>personalScore(b)-personalScore(a));const genre=$('genreFilter').value;const year=$('yearFilter').value;if(!(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&page==='list')){if(genre)items=items.filter(x=>x.genreIds?.includes(Number(genre)));if(year)items=items.filter(x=>x.year===year);}const sort=$('sortFilter').value;if(sort==='rating')items.sort((a,b)=>Number(b.rating)-Number(a.rating));else if(sort==='new')items.sort((a,b)=>b.year.localeCompare(a.year));else if(sort==='az')items.sort((a,b)=>a.title.localeCompare(b.title));const host=$('catalogGrid');host.replaceChildren();if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&page==='list'){$('catalogCount').textContent=items.length+' saved title'+(items.length===1?'':'s');$('catalogPageLabel').textContent='';$('catalogPagination').hidden=true;}if(!items.length){host.innerHTML=browseStyle()!=='zorvi'&&page==='list'?'<div class="empty-state">Your list is empty. Save movies and shows to find them here.</div>':'<div class="empty-state">No matching titles yet. Try a different filter or category.</div>';return}if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&page==='list'){$('catalogCount').textContent=items.length+' saved title'+(items.length===1?'':'s');$('catalogPageLabel').textContent='';$('catalogPagination').hidden=true;}items.forEach(item=>host.append(experienceCard(item)))}

// Movies, Series and Anime use server-filtered TMDB discover pages, not
// the first 20 popular titles. Each click loads up to 60 more results.
const browseGenres = {
  movies:[[28,'Action'],[12,'Adventure'],[16,'Animation'],[35,'Comedy'],[80,'Crime'],[18,'Drama'],[10751,'Family'],[14,'Fantasy'],[27,'Horror'],[9648,'Mystery'],[10749,'Romance'],[878,'Sci-Fi'],[53,'Thriller']],
  series:[[10759,'Action & Adventure'],[16,'Animation'],[35,'Comedy'],[80,'Crime'],[99,'Documentary'],[18,'Drama'],[10751,'Family'],[9648,'Mystery'],[10765,'Sci-Fi & Fantasy'],[10768,'War & Politics']],
  anime:[[10759,'Action & Adventure'],[35,'Comedy'],[18,'Drama'],[9648,'Mystery'],[10765,'Sci-Fi & Fantasy'],[10768,'War & Politics']]
};
const browseState={kind:null,page:0,totalPages:0,totalResults:0,busy:false,seed:0,requestId:0,seen:new Set(),abort:null};
function isFullBrowse(name=page){return Object.prototype.hasOwnProperty.call(browseGenres,name)}
function configureBrowseFilters(kind){
  const languageControl=$('zorviMovieLanguage');
  if (languageControl) {
    const visible=kind==='movies' && showHindiCinema();
    languageControl.hidden=!visible;
    if (!visible && $('movieLanguageFilter')) $('movieLanguageFilter').value='';
  }
  const select=$('genreFilter'), prior=select.value;
  select.replaceChildren(new Option('All genres',''));
  for(const [id,label] of browseGenres[kind]) select.append(new Option(label,String(id)));
  select.value=[...select.options].some(o=>o.value===prior)?prior:'';
}
function clearBrowse(){
  ++browseState.requestId;
  if(browseState.abort)browseState.abort.abort();
  browseState.abort=null;browseState.kind=null;browseState.page=0;
  browseState.totalPages=0;browseState.totalResults=0;
  browseState.busy=false;browseState.seen.clear();
  $('catalogGrid').setAttribute('aria-busy','false');
  if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){$('catalogPagination').hidden=true;$('catalogCount').textContent='';$('catalogPageLabel').textContent='';$('catalogMoreStatus').textContent='';$('loadMore').disabled=false;}
}
function setBrowseBusy(busy){
  browseState.busy=busy;
  $('catalogGrid').setAttribute('aria-busy',String(busy));
  $('loadMore').disabled=busy;
  $('loadMore').innerHTML=busy?`<span class="catalog-spinner" aria-hidden="true"></span>Loading more stories…`:`Explore more titles ${icon('arrow')}`;
}
function updateBrowseInfo(){
  const n=browseState.seen.size, total=browseState.totalResults;
  $('catalogCount').textContent=n ? `${n.toLocaleString()} titles discovered${total?' · More waiting to be explored':''}` : 'Explore the full catalog';
  $('catalogPageLabel').textContent=browseState.totalPages?`TMDB pages ${browseState.page} / ${browseState.totalPages}`:'';
  const more=browseState.page < browseState.totalPages;
  $('catalogPagination').hidden=!(more || browseState.busy);
  $('catalogMoreCaption').textContent=more?'More stories beyond the stars.':'You reached the end of this collection.';
  $('catalogMoreStatus').textContent=more?`Showing ${n.toLocaleString()} titles · ${total.toLocaleString()} matching results on TMDB`:'';
}
async function loadBrowseChunk(reset=false){
  if(!isFullBrowse())return;
  if(!reset && (browseState.busy || browseState.page>=browseState.totalPages))return;
  if(reset){
    clearBrowse();
    browseState.kind=page;
    browseState.seed=Math.floor(Math.random()*999999);
    const [eyebrow,title,desc]=catalogDescriptions[page];
    $('catalogEyebrow').textContent=eyebrow;$('catalogTitle').textContent=title;
    const hindi=page==='movies' && $('movieLanguageFilter')?.value==='hi';
    $('catalogTitle').textContent=hindi?'Hindi Movies':title;
    $('catalogDesc').textContent=hindi?'Explore films originally produced in Hindi · playback depends on your streaming sources':desc;
    $('catalogGrid').innerHTML=browseStyle()==='zorvi'
      ? '<div class="browse-loading"><span class="catalog-spinner" aria-hidden="true"></span><strong>Searching the Zorvi universe…</strong><span>Finding more stories for you</span></div>'
      : '<div class="browse-loading" role="status"><span class="catalog-spinner" aria-hidden="true"></span><strong>'+({movies:'Loading movies…',series:'Loading TV shows…',anime:'Loading anime…'}[page]||'Loading titles…')+'</strong><span>Finding available titles</span></div>';
    $('catalogCount').textContent='Discover thousands of titles';
    $('catalogPageLabel').textContent='';$('catalogPagination').hidden=true;
  }
  const ticket=browseState.requestId;
  const kind=browseState.kind;
  const start=browseState.page+1;
  const end=browseState.totalPages?Math.min(start+2,browseState.totalPages):start+2;
  const controller=new AbortController();browseState.abort=controller;
  setBrowseBusy(true);
  const query=new URLSearchParams({
    genre:$('genreFilter').value,year:$('yearFilter').value,
    sort:$('sortFilter').value,seed:String(browseState.seed),
    ...(kind==='movies' ? {language:$('movieLanguageFilter')?.value||''} : {})
  });
  try{
    // Three TMDB pages per batch means ~60 posters and several full rows.
    // Concurrent fetches avoid waiting for three serial round trips.
    const pages=Array.from({length:end-start+1},(_,i)=>start+i);
    const requests=await Promise.allSettled(pages.map(async p=>{
      const url=`/api/browse/${kind}?${query.toString()}&page=${p}`;
      return api(url,{signal:controller.signal});
    }));
    if(ticket!==browseState.requestId || kind!==page)return;
    const host=$('catalogGrid');
    if(reset)host.replaceChildren();
    let failed=null;
    for(let i=0;i<requests.length;i++){
      const result=requests[i];
      if(result.status==='rejected'){failed=result.reason;break;}
      const data=result.value;
      browseState.totalPages=Math.max(0,Math.min(500,Number(data.total_pages)||0));
      browseState.totalResults=Math.max(0,Number(data.total_results)||0);
      browseState.page=pages[i];
      for(const raw of data.results||[]){
        const item=normalize(raw,kind);
        if(!item || browseState.seen.has(item.id))continue;
        browseState.seen.add(item.id);
        host.append(experienceCard(item));
      }
    }
    if(failed){
      $('catalogMoreStatus').textContent='One catalog page could not load. Try again.';
      if(!browseState.page){host.innerHTML='<div class="empty-state">Could not load these titles. Check the connection and try again.</div>';browseState.totalPages=1;}
    }
    if(!browseState.seen.size && !failed){
      host.innerHTML='<div class="empty-state">No titles matched your filters. Try a different genre or year.</div>';
    }
    updateBrowseInfo();
    if(failed){$('catalogPagination').hidden=false;$('catalogMoreStatus').textContent='A page failed to load. Select Explore more to retry.';}
  }catch(err){
    if(ticket!==browseState.requestId)return;
    console.warn('Zorvi browsing error',err);
    $('catalogGrid').innerHTML='<div class="empty-state">Could not load these titles. Please retry.</div>';
    browseState.totalPages=1;$('catalogPagination').hidden=false;
    $('catalogMoreStatus').textContent='Connection error. Try again.';
  }finally{
    if(ticket===browseState.requestId){setBrowseBusy(false);browseState.abort=null;}
  }
}
function refreshFullCatalog(){
  if(isFullBrowse())void loadBrowseChunk(true);
  else renderCatalog();
}

// The backend uses TMDB metadata and day-aware caches. No deployment or cron is
// required for titles to change when release dates arrive.
const CATALOG_REFRESH_MS = 30 * 60 * 1000;
const RELEASE_REFRESH_MS = 5 * 60 * 1000;
let releaseAttemptAt=0, releaseRequest=null, releaseNeedsRender=false, releaseSignature='';
const releaseDay=()=>new Date().toISOString().slice(0,10);
function mergeReleased(payload){
  const today=releaseDay(),cutoff=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
  const rows=[];
  for(const [field,source,kind] of [['movies','movies','movie'],['series','series','tv']]){
    if(Array.isArray(payload[field])) rows.push(...payload[field].map(raw=>normalize(raw,source)).filter(Boolean));
    else rows.push(...catalog.justReleased.filter(item=>item.media===kind));
  }
  return [...new Map(rows.filter(item=>item.releaseDate>=cutoff&&item.releaseDate<=today).map(item=>[item.id,item])).values()].sort((a,b)=>b.releaseDate.localeCompare(a.releaseDate));
}
let catalogRefreshRunning = false;
let lastCatalogRefresh = 0;
const homepageCycleEnabled=()=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
let homepageLastActivity=0,homepagePointerDown=false,homepageSnapshot=null,homepageRenderedDay=-1,homepageAttemptAt=0;
function homepageRefreshSafe(){
  return !document.hidden&&page==='home'&&!detailMode&&!titlePopupState&&
    $('searchOverlay').hidden&&!document.body.classList.contains('modal-open')&&!document.querySelector('.zpv-overlay, .zs-clean-menu[open], #navMore[open], .zstyle-panel:not([hidden])')&&
    window.scrollY<120&&!homepagePointerDown&&Date.now()-homepageLastActivity>=2500&&
    !document.activeElement?.closest?.('#rails,#heroSection,#continue-watching');
}
function normalizeHomeCollections(response){
  return (Array.isArray(response?.collections)?response.collections:[]).map(row=>({
    id:String(row.id).slice(0,32),title:String(row.title).slice(0,70),description:String(row.description).slice(0,130),seasonal:row.seasonal===true,
    items:(Array.isArray(row.results)?row.results:[]).map(raw=>normalize(raw,raw.media_type==='movie'?'movies':'series')).filter(Boolean)
  })).filter(row=>row.items.length);
}
async function refreshStagingHomepage(){
  if(!homepageRefreshSafe()||catalogRefreshRunning)return;
  const now=Date.now(),day=Math.floor(now/86400000);
  if(homepageSnapshot&&homepageSnapshot.day!==day)homepageSnapshot=null;
  if(!homepageSnapshot&&(now-lastCatalogRefresh>=CATALOG_REFRESH_MS||homepageRenderedDay!==day)&&now-homepageAttemptAt>=120000){
    catalogRefreshRunning=true;homepageAttemptAt=now;
    try{
      const names=['trending','movies','series','anime','collections'];
      const results=await Promise.allSettled(names.map(name=>apiWithDeadline('/api/'+name,15000)));
      const changes={};
      results.forEach((result,i)=>{
        if(result.status!=='fulfilled')return;
        const name=names[i],data=result.value;
        if(name==='collections'){
          const rows=normalizeHomeCollections(data);
          if(rows.length)changes.curated=rows;
        }else if(Array.isArray(data.results)){
          const rows=data.results.map(x=>normalize(x,name)).filter(Boolean);
          if(rows.length)changes[name]=rows;
        }
      });
      if(Object.keys(changes).length)homepageSnapshot={changes,day};
    }finally{catalogRefreshRunning=false;}
  }
  if(!homepageRefreshSafe())return;
  const freshDay=Math.floor(Date.now()/86400000);
  const snapshot=homepageSnapshot;
  if(snapshot&&snapshot.day!==freshDay){homepageSnapshot=null;return;}
  if(snapshot){
    Object.assign(catalog,snapshot.changes);
    homepageSnapshot=null;lastCatalogRefresh=Date.now();
  }
  if(snapshot||homepageRenderedDay!==freshDay){
    renderRails();homepageRenderedDay=freshDay;
  }
  refreshFeaturedFilm();
}
function installHomepageCycle(){
  const activity=()=>{homepageLastActivity=Date.now();};
  for(const event of ['scroll','keydown','pointerdown','pointerup','touchmove'])window.addEventListener(event,activity,{passive:true});
  window.addEventListener('pointerdown',()=>{homepagePointerDown=true;},{passive:true});
  for(const event of ['pointerup','pointercancel','blur'])window.addEventListener(event,()=>{homepagePointerDown=false;});
  homepageRenderedDay=Math.floor(Date.now()/86400000);
  window.setInterval(()=>{void refreshAutomaticCatalog();},15000);
}
async function refreshNewReleases(){
  if(releaseRequest||document.hidden||Date.now()-releaseAttemptAt<RELEASE_REFRESH_MS)return releaseRequest;
  releaseAttemptAt=Date.now();
  releaseRequest=(async()=>{
    try {
      const payload=await apiWithDeadline('/api/just-released',15000);
      if(!Array.isArray(payload.movies)&&!Array.isArray(payload.series)){releaseAttemptAt=Date.now()-RELEASE_REFRESH_MS+60000;return;}
      const fresh=mergeReleased(payload);
      const signature=JSON.stringify(fresh.map(x=>[x.id,x.releaseDate,x.title,x.image,x.backdrop]));
      if(signature!==releaseSignature)releaseNeedsRender=true;
      releaseSignature=signature;catalog.justReleased=fresh;
      if(!Array.isArray(payload.movies)||!Array.isArray(payload.series))releaseAttemptAt=Date.now()-RELEASE_REFRESH_MS+60000;
    }catch(err){releaseAttemptAt=Date.now()-RELEASE_REFRESH_MS+60000;console.warn('New releases temporarily unavailable:',err.message);}
    finally{releaseRequest=null;}
  })();
  return releaseRequest;
}
async function refreshAutomaticCatalog(){
  refreshCommunityTrending();
  if(!document.hidden){await refreshNewReleases();if(browseStyle()!=='zorvi')await loadComingSoon();if(comingSoonNeedsRender&&homepageRefreshSafe()){renderRails();comingSoonNeedsRender=false;}if(releaseNeedsRender&&homepageRefreshSafe()){renderRails();releaseNeedsRender=false;}else if(releaseNeedsRender&&page==='new'&&!detailMode&&!titlePopupState&&$('searchOverlay').hidden&&!$('catalogGrid').contains(document.activeElement)&&window.scrollY<120&&Date.now()-homepageLastActivity>=2500){renderCatalog();releaseNeedsRender=false;}}
  if(homepageCycleEnabled()){if(page==='coming-soon'&&!detailMode&&!document.hidden)void loadComingSoon();return refreshStagingHomepage();}
  if (catalogRefreshRunning || document.hidden || Date.now()-lastCatalogRefresh < CATALOG_REFRESH_MS) return;
  catalogRefreshRunning = true;
  try {
    await Promise.allSettled([loadCatalog(), refreshNewReleases(),
      page === 'coming-soon' ? loadComingSoon() : Promise.resolve()]);
    lastCatalogRefresh = Date.now();
  } finally { catalogRefreshRunning = false; }
}

let comingSoonRequest;
let comingSoonLoadedAt = 0;
let comingSoonNeedsRender=false;
async function loadComingSoon() {
  if (comingSoonRequest || Date.now() - comingSoonLoadedAt < RELEASE_REFRESH_MS) return;
  comingSoonLoadedAt=Date.now();
  const status = $('comingSoonStatus');
  const retry = $('comingSoonRetry');
  const view = $('comingSoonView');
  status.textContent = 'Loading upcoming releases…';
  retry.hidden = true;
  view.setAttribute('aria-busy', 'true');
  const experience=page==='home'&&['netflix','prime'].includes(browseStyle())?'?experience='+browseStyle():'';
  comingSoonRequest = apiWithDeadline('/api/coming-soon'+experience,15000);
  try {
    const payload=await comingSoonRequest;
    const { movies, series, networks } = payload;
    const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year:'numeric', timeZone: 'UTC' });
    const normalizeUpcoming=(releases,source)=>Array.isArray(releases)?releases.flatMap(raw=>{
      const date=String(raw?.upcoming_date||'');
      if(date<=releaseDay())return [];
      const item=normalize(raw,source);
      if(!item||(!item.image&&!item.backdrop))return [];
      return [{...item,originalLanguage:String(raw.original_language||'').toLowerCase(),releaseDate:date,upcomingDateISO:date,upcomingDate:dateFormat.format(new Date(date+'T00:00:00Z')),badge:'COMING SOON'}];
    }):null;
    const nextNetworks={...catalog.comingSoon.networks};
    if(networks&&typeof networks==='object')for(const [name,releases] of Object.entries(networks)){
      const normalized=normalizeUpcoming(releases,'series');if(normalized)nextNetworks[name]=normalized;
    }
    catalog.comingSoon={
      movies:normalizeUpcoming(movies,'movies')||catalog.comingSoon.movies,
      series:normalizeUpcoming(series,'series')||catalog.comingSoon.series,
      networks:nextNetworks
    };
    const isAnime=raw=>raw?.original_language==='ja'&&Array.isArray(raw.genre_ids)&&raw.genre_ids.includes(16);
    const upcomingAnime=(Array.isArray(movies)?movies.filter(isAnime):[]).concat(Array.isArray(series)?series.filter(isAnime):[]);
    for (const [host, releases, source] of [
      [$('comingSoonMovies'), movies, 'movies'],
      [$('comingSoonSeries'), Array.isArray(series)?series.filter(raw=>!isAnime(raw)):series, 'series'],
      [$('comingSoonAnime'), Array.isArray(movies)&&Array.isArray(series)?upcomingAnime:null, 'anime']
    ]) {
      if(!Array.isArray(releases)&&host.childElementCount){
        // Preserve still-upcoming cached titles during a partial outage, not expired ones.
        for(const card of host.querySelectorAll('[data-upcoming-date]'))if(card.dataset.upcomingDate<=releaseDay()&&!card.contains(document.activeElement))card.remove();
        if(!host.childElementCount){const empty=document.createElement('p');empty.className='empty-state';empty.textContent='These releases are temporarily unavailable.';host.append(empty);}
        continue;
      }
      const signature=JSON.stringify((Array.isArray(releases)?releases:[]).filter(raw=>raw.upcoming_date>releaseDay()).map(raw=>[raw.id,raw.upcoming_date,raw.poster_path,raw.title||raw.name]));
      if(Array.isArray(releases)&&host.dataset.releaseSignature===signature&&host.childElementCount)continue;
      if(host.contains(document.activeElement)){comingSoonLoadedAt=0;continue;}
      host.dataset.releaseSignature=signature;
      host.replaceChildren();
      for (const raw of releases || []) {
        const item = normalize(raw, source);
        const date = new Date(raw.upcoming_date + 'T00:00:00Z');
        if (!item || (!item.image&&!item.backdrop) || !Number.isFinite(date.getTime()) || raw.upcoming_date<=releaseDay()) continue;
        const card=experienceCard({ ...item, badge: 'COMING SOON', upcomingDate: dateFormat.format(date) });card.dataset.upcomingDate=raw.upcoming_date;host.append(card);
      }
      if (!host.childElementCount) {
        const empty = document.createElement('p');
        empty.className = 'empty-state';
        empty.textContent = releases ? 'No upcoming releases found.' : 'These releases are temporarily unavailable.';
        host.append(empty);
      }
    }
    const complete = Array.isArray(movies) && Array.isArray(series) && payload.partial!==true && !Object.values(networks||{}).some(items=>!Array.isArray(items));
    status.textContent = complete ? '' : 'Some upcoming releases could not load.';
    retry.hidden = complete;
    if (!complete||comingSoonLoadedAt===0) comingSoonLoadedAt=Date.now()-RELEASE_REFRESH_MS+60000;
    if(page==='home'&&!detailMode&&browseStyle()!=='zorvi'){
      if(homepageRefreshSafe()){renderRails();comingSoonNeedsRender=false;}
      else comingSoonNeedsRender=true;
    }
  } catch {
    status.textContent = 'Upcoming releases could not load.';
    comingSoonLoadedAt=Date.now()-RELEASE_REFRESH_MS+60000;
    retry.hidden = false;
  } finally {
    view.setAttribute('aria-busy', 'false');
    comingSoonRequest = null;
  }
}


// The staging dialog reuses the real title nodes so player hooks, tab state,
// watchlist and watch-party listeners remain exactly where they expect them.
function openTitlePopup(){
  if(titlePopupState)return;
  const overlay=$('detailOverlay'),scroller=$('titlePopupScroll'),hero=$('heroSection'),panel=$('featurePanel');
  if(!overlay||!scroller||!hero||!panel)return;
  const marker=document.createComment('title-hero-home'),panelMarker=document.createComment('title-panel-home');
  hero.before(marker);panel.before(panelMarker);
  const search=$('searchOverlay'),fromSearch=!!search&&!search.hidden;
  const state={marker,panelMarker,hero,panel,opener:document.activeElement,featured,currentDetail,currentDetails,currentSeason,currentEpisode,currentTab,x:window.scrollX,y:window.scrollY,fromSearch,returnUrl:location.pathname+location.search+location.hash,inert:[]};
  if(!hero.hidden){
    const copy=hero.cloneNode(true);
    copy.removeAttribute('id');copy.removeAttribute('aria-labelledby');
    copy.querySelectorAll('[id]').forEach(el=>el.removeAttribute('id'));
    copy.setAttribute('aria-hidden','true');copy.setAttribute('inert','');
    copy.classList.add('z-title-hero-snapshot');
    // Lock the snapshot's height to avoid shifting the original rails.
    copy.style.height=hero.getBoundingClientRect().height+'px';
    copy.style.minHeight=copy.style.height;copy.style.maxHeight=copy.style.height;
    hero.before(copy);state.copy=copy;
  }
  for(const el of [$('mainContent'),$('sidebar'),document.querySelector('.topbar'),...document.querySelectorAll('[data-zs-experience-nav=mobile],.zorvi-mobile-dock')]){
    if(el){state.inert.push([el,el.hasAttribute('inert')]);el.setAttribute('inert','');}
  }
  if(fromSearch){if(discoveryUpgrade)cancelSmartSearch();search.hidden=true;if(inlineSearchHome)syncSearchPresentation();document.body.classList.remove('modal-open');}
  titlePopupState=state;
  scroller.append(hero,panel);
  document.body.classList.add('z-title-popup-open');
  overlay.hidden=false;
  scroller.scrollTop=0;
  $('titlePopupClose').focus({preventScroll:true});
}
function closeTitlePopup(restore=true){
  const state=titlePopupState;
  if(!state)return;
  titlePopupState=null;
  ++detailToken;++episodeRequestVersion;episodeRailResize?.disconnect();
  $('detailOverlay').hidden=true;
  if(restore&&['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&state.returnUrl&&/^\/(movie|series|watch)\//.test(location.pathname))history.replaceState(history.state,'',state.returnUrl);
  state.marker.replaceWith(state.hero);state.panelMarker.replaceWith(state.panel);state.copy?.remove();
  for(const [el,wasInert]of state.inert)if(!wasInert)el.removeAttribute('inert');
  detailMode=false;
  featured=state.featured;currentDetail=state.currentDetail;currentDetails=state.currentDetails;currentSeason=state.currentSeason;currentEpisode=state.currentEpisode;currentTab=state.currentTab;
  document.body.classList.remove('z-title-popup-open');
  syncView();
  if(featured)displayHero(featured);
  if($('accountOverlay').hidden&&$('searchOverlay').hidden&&!document.querySelector('.zpv-overlay'))document.body.classList.remove('modal-open');
  if(!restore)return;
  if(state.fromSearch){
    $('searchOverlay').hidden=false;syncSearchPresentation();syncSearchViewport();
  }
  window.scrollTo({left:state.x,top:state.y,behavior:'instant'});
  if(state.opener?.isConnected&&!state.opener.closest('[hidden]'))state.opener.focus({preventScroll:true});
  else if(state.fromSearch)$('searchInput').focus({preventScroll:true});
  else ($('heroExplore')?.getClientRects().length?$('heroExplore'):document.querySelector('.topbar button'))?.focus({preventScroll:true});
}
function initTitlePopup(){
  if(!cinematicDetailsPreview)return;
  const overlay=$('detailOverlay');
  $('titlePopupClose').addEventListener('click',()=>closeTitlePopup());
  overlay.addEventListener('click',event=>{if(event.target===overlay)closeTitlePopup();});
  document.addEventListener('keydown',event=>{
    if(!titlePopupState||overlay.hidden||document.querySelector('.zpv-overlay')||!$('accountOverlay').hidden||!$('searchOverlay').hidden)return;
    if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();closeTitlePopup();return;}
    if(event.key==='Tab'){
      const nodes=[...overlay.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),[tabindex="0"]')].filter(el=>el.getClientRects().length&&!el.closest('[hidden]'));
      if(!nodes.length)return;
      if(!overlay.contains(document.activeElement)||(event.shiftKey&&document.activeElement===nodes[0])||(!event.shiftKey&&document.activeElement===nodes.at(-1))){
        event.preventDefault();(event.shiftKey?nodes.at(-1):nodes[0]).focus();
      }
    }
  },true);
}

function syncView(){
  const popup=cinematicDetailsPreview&&detailMode&&!!titlePopupState;
  const dedicated=detailMode&&!popup;
  document.body.classList.toggle('is-detail-page',dedicated);
  document.body.classList.toggle('z-title-cinema-preview',popup);
  const home=page==='home';
  if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()))document.documentElement.dataset.zstylePage=page;
  $('heroSection').hidden=!home&&!detailMode;
  $('featurePanel').hidden=!detailMode;
  $('detailBack').hidden=!dedicated;
  $('discoverView').hidden=!home||dedicated;
  $('catalogView').hidden=home||dedicated||page==='coming-soon';
  $('comingSoonView').hidden=dedicated||page!=='coming-soon';
  document.querySelectorAll('[data-prime-quick-page]').forEach(b=>{if(b.dataset.primeQuickPage===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  document.querySelectorAll('[data-page]').forEach(b=>{
    const yes=b.dataset.page===page;
    b.classList.toggle('is-active',yes);
    if(yes)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
}
function navigate(next,options={}){
  if(titlePopupState)closeTitlePopup(false);
  if(inlineSearchHome){$('searchOverlay').hidden=true;cancelSmartSearch();syncSearchPresentation();}
  if(isWebDiscovery(page)||isWebDiscovery(next)){wdCancel();webDiscovery.choice=options.choice||null;webDiscovery.mode=options.mode||'overview';$('catalogView').classList.toggle('wd-mode',isWebDiscovery(next));if(!options.fromHistory)wdUrl(next,webDiscovery.choice,webDiscovery.mode);}
  page=next;
  detailMode=false;
  if(browseStyle()==='prime'&&featured){$('detailTitle').textContent=featured.title;refreshPrimeHeroLogo(featured);}
  ++detailToken; ++episodeRequestVersion;
  syncView();
  $('filters').hidden=next==='list'||isWebDiscovery(next);
  if(isFullBrowse(next)){configureBrowseFilters(next);void loadBrowseChunk(true);}
  else {
    clearBrowse();
    if(next==='coming-soon')void loadComingSoon();
    else if(next!=='home')renderCatalog();
  }
  $('sidebar').classList.remove('mobile-open');
  $('topnav')?.classList.remove('mobile-open');
  $('openMobileMenu')?.setAttribute('aria-expanded','false');
  $('navMore').open=false;
  if(location.hash) history.replaceState(null,'',location.pathname+location.search);
  window.scrollTo({top:0,behavior:'smooth'});
  if(next==='home'){refreshFeaturedFilm();if(homepageCycleEnabled())void refreshAutomaticCatalog();}
}
function heroHourKey(){const now=new Date();return `${now.getFullYear()}-${now.getMonth()+1}-${now.getDate()}-${now.getHours()}`}
function featuredFilmCandidates(){const items=[...catalog.movies,...catalog.trending.filter(x=>x.type==='Movie')]
  .filter(x=>x&&x.type==='Movie'&&x.backdrop&&x.image&&![10767,10764,10763].some(g=>x.genreIds?.includes(g))&&Number(x.rating)>=6.3&&!recommendationState.hidden.has(x.id)&&!futureRelease(x.releaseDate));
  const seen=new Set();
  return items.filter(item=>{if(seen.has(item.id))return false;seen.add(item.id);return true});}
function pickFeaturedFilmForHour(){const hourNumber=Math.floor(Date.now()/36e5);if(browseStyle()==='prime'){const items=(catalog.curated.find(row=>row.id==='network-prime')?.items||[]).filter(item=>item.backdrop&&item.image&&!recommendationState.hidden.has(item.id)&&!futureRelease(item.releaseDate));if(items.length)return items[hourNumber%items.length];}const candidates=featuredFilmCandidates();if(!candidates.length)return null;return candidates[hourNumber%candidates.length]||candidates[0]}
function applyHeroVariant(item){const hero=$('heroSection');if(!hero)return;hero.classList.remove(...HERO_VARIANTS.map(name=>`hero-variant-${name}`));const seed=(Number(String(item?.id||'').replace(/\D+/g,''))||0)+Math.floor(Date.now()/36e5);const variant=HERO_VARIANTS[seed%HERO_VARIANTS.length];hero.classList.add(`hero-variant-${variant}`)}
function refreshFeaturedFilm(force=false){if(detailMode||page!=='home'||(homepageCycleEnabled()&&!homepageRefreshSafe()))return;const key=heroHourKey();if(!force&&key===lastHeroHourKey)return;const next=pickFeaturedFilmForHour();if(next){displayHero(next);lastHeroHourKey=key}}
function scheduleFeaturedFilmRotation(){clearTimeout(heroRotationTimer);const wait=Math.max(1000,36e5-(Date.now()%36e5)+250);heroRotationTimer=window.setTimeout(()=>{refreshFeaturedFilm(true);scheduleFeaturedFilmRotation()},wait)}
function heroEyebrowText(item){if(phoneArtwork && phoneArtwork.matches)return item?.type==='Movie'?'Featured film':'Featured series';if(item?.type==='Movie'&&!detailMode&&page==='home')return '✦  ZORVI FEATURED FILM OF THE HOUR';return `✦  A ZORVI ${item.type.toUpperCase()}`}
function heroTaglineText(item){if(item?.type==='Movie'&&!detailMode&&page==='home'){const lines=['A NEW SPOTLIGHT EVERY HOUR.','FRESH CINEMA. SAME ZORVI MAGIC.','ROTATING THROUGH THE STARS.','YOUR NEXT FILM CHANGES WITH THE HOUR.'];return lines[Math.floor(Date.now()/36e5)%lines.length]}return item.type==='Movie'?'EVERY STORY BEGINS SOMEWHERE.':'THE NEXT EPISODE STARTS HERE.'}
function heroCounterText(item){if(item?.type==='Movie'&&!detailMode&&page==='home')return 'FEATURED FILM · REFRESHES HOURLY';return item.type==='Movie'?'FEATURED FILM':'FEATURED SERIES'}
function heroTitleHTML(title){const parts=title.split(/\s+/);const half=Math.max(1,Math.ceil(parts.length/2));return escapeHTML(parts.slice(0,half).join(' '))+(parts.length>1?`<br> <em>${escapeHTML(parts.slice(half).join(' '))}</em>`:'')}
let primeLogoGeneration=0;const primeLogoCache=new Map();
function refreshPrimeHeroLogo(item){
  const generation=++primeLogoGeneration;
  const heading=$('detailTitle');if(!heading)return;
  heading.querySelector('.zs-prime-title-logo')?.remove();heading.classList.remove('zs-has-title-logo');
  if(browseStyle()!=='prime'||(!detailMode&&page!=='home')||!item||!isValidId(item.id))return;
  const id=item.id;const [kind,n]=id.split('-');
  if(!primeLogoCache.has(id)){primeLogoCache.set(id,api('/api/media/'+kind+'/'+n+'/title-logo').then(data=>data.logo||'').catch(()=>{primeLogoCache.delete(id);return '';}));if(primeLogoCache.size>60)primeLogoCache.delete(primeLogoCache.keys().next().value);}
  void primeLogoCache.get(id).then(path=>{if(generation!==primeLogoGeneration||featured?.id!==id||browseStyle()!=='prime'||(!detailMode&&page!=='home')||!/^\/[A-Za-z0-9._-]+\.(png|svg|webp)$/i.test(path))return;
    const img=document.createElement('img');img.className='zs-prime-title-logo';img.alt=item.title;img.decoding='async';img.onload=()=>{if(generation===primeLogoGeneration&&featured?.id===id&&browseStyle()==='prime'&&(detailMode||page==='home')){heading.replaceChildren(img);heading.classList.add('zs-has-title-logo');}};img.src='https://image.tmdb.org/t/p/w500'+path;
  });
}
function renderHeroMetadata(item){
  if(browseStyle()==='prime'){
    const host=$('heroMeta');host.replaceChildren();
    const fields=[item.year,item.duration,item.type,item.genres==='Entertainment'?'':item.genres].map(x=>String(x||'').trim()).filter(x=>x&&x!=='TBA'&&x!=='N/A');
    const seen=new Set();
    const append=label=>{if(host.childNodes.length){const sep=document.createElement('span');sep.className='meta-divider';sep.textContent='·';host.append(sep);}const text=document.createElement('span');text.textContent=label;host.append(text);};
    if(item.rating&&item.rating!=='N/A'){const score=document.createElement('span');score.className='score';score.innerHTML=icon('star')+' '+escapeHTML(item.rating);host.append(score);}
    for(const field of fields){const key=field.toLowerCase();if(seen.has(key))continue;seen.add(key);append(field);}
    return;
  }
  $('heroMeta').innerHTML=`<span class="score">${icon('star')} ${escapeHTML(item.rating)}</span><span class="meta-divider">|</span><span>${escapeHTML(item.year)}</span><span class="meta-divider">|</span><span>${escapeHTML(item.duration)}</span><span class="meta-divider">|</span><span>${escapeHTML(item.type)}</span>`;
}
function displayHero(item){featured=item;currentDetail=item.id;if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){$('heroSection').style.setProperty('--zs-feature-poster','url('+JSON.stringify(safeImage(item.image))+')');}document.dispatchEvent(new Event('zorvi:title'));$('heroBackdrop').src=displayImage(item.backdrop||item.image, 'w780');$('heroBackdrop').alt=`Background for ${item.title}`;errorImage($('heroBackdrop'),item.image);$('heroPoster').src=safeImage(item.image);$('heroPoster').alt=`Poster for ${item.title}`;errorImage($('heroPoster'),item.backdrop);if((cinematicDetailsPreview&&detailMode)||['netflix','prime'].includes(browseStyle()))$('detailTitle').textContent=item.title;else $('detailTitle').innerHTML=heroTitleHTML(item.title);$('heroEyebrow').textContent=heroEyebrowText(item);$('heroTagline').textContent=heroTaglineText(item);renderHeroMetadata(item);$('heroGenres').replaceChildren();for(const genre of item.genres.split(',').filter(Boolean).slice(0,4)){const span=document.createElement('span');span.textContent=genre.trim();$('heroGenres').append(span)}$('heroDescription').textContent=item.description;$('heroCounter').textContent=heroCounterText(item);refreshPrimeHeroLogo(item);applyHeroVariant(item);updateSaves(!cinematicDetailsPreview);refreshTitleAvailability(item)}
async function selectTitle(item,scroll=true,showDetails=true){
  if(!item)return;
  if(cinematicDetailsPreview&&showDetails)openTitlePopup();
  else if(titlePopupState)closeTitlePopup(false);
  detailMode=showDetails;
  if(showDetails&&!titlePopupState)page='home';
  syncView();
  displayHero(item);
  if(showDetails) document.dispatchEvent(new CustomEvent('zorvi:audio-detail', {detail:{id:item.id,loading:true}}));
  if(!showDetails){++detailToken;currentDetails=null;return;}
currentDetails=null;currentSeason=1;currentEpisode=1;currentTab=item.type==='Movie'?'overview':'episodes';renderTabs();$('detailTabBody').innerHTML='<div class="load-skeleton">Loading details and episodes…</div>';if(titlePopupState){$('titlePopupScroll').scrollTop=0;}else if(scroll)window.scrollTo({top:0,behavior:'smooth'});const ticket=++detailToken;const [media,id]=item.id.split('-');try{const detail=await api(`/api/media/${media}/${id}`);if(ticket!==detailToken)return;currentDetails=detail;document.dispatchEvent(new CustomEvent('zorvi:audio-detail', {detail:{id:item.id,metadata:detail}}));if(detail.runtime)featured.duration=`${Math.floor(detail.runtime/60)}h ${detail.runtime%60}m`;else if(detail.number_of_seasons)featured.duration=`${detail.number_of_seasons} Seasons`;displayHero(featured);if(item.type!=='Movie'){const regular=detail.seasons?.find(s=>s.season_number>0);currentSeason=regular?.season_number||1}renderTabs();await renderTab()}catch(error){if(ticket!==detailToken)return;console.warn('Details endpoint not available:',error.message);document.dispatchEvent(new CustomEvent('zorvi:audio-detail', {detail:{id:item.id,failed:true}}));$('detailTabBody').innerHTML='<p class="panel-intro">'+escapeHTML(item.description)+'</p><p class="muted">Additional details are temporarily unavailable. Close this title and try again shortly.</p>'}}
function renderTabs(){const isMovie=featured?.type==='Movie';const tabs=isMovie?[['overview','Overview','info'],['cast','Cast & Crew','user'],['trailers','Trailers','play'],['similar','Similar Movies','layers']]:[['episodes','Episodes','film'],['overview','About','info'],['cast','Cast & Crew','user'],['similar','Similar Shows','layers'],['trailers','Trailers','play']];const host=$('detailTabs');host.replaceChildren();for(const [id,label,ico] of tabs){const button=document.createElement('button');button.className='panel-tab';button.setAttribute('role','tab');button.setAttribute('aria-selected',String(currentTab===id));button.innerHTML=icon(ico)+escapeHTML(label);button.addEventListener('click',()=>{currentTab=id;renderTabs();host.querySelector('[aria-selected=true]')?.focus({preventScroll:true});void renderTab()});host.append(button)}}
function renderTextPanel(title,body){const host=$('detailTabBody');host.replaceChildren();const header=document.createElement('div');header.className='panel-heading';const h=document.createElement('h3');h.textContent=title;header.append(h);host.append(header);const text=document.createElement('p');text.className='panel-intro';text.textContent=body;host.append(text)}
function renderCinematicOverview(detail,item){
  const host=$('detailTabBody');host.replaceChildren();
  const heading=document.createElement('h3');heading.className='z-title-section-heading';heading.textContent='About '+item.title;host.append(heading);
  const fields=[
    ['Cast',(detail.credits?.cast||[]).slice(0,5).map(x=>x.name).filter(Boolean).join(', ')],
    [item.media==='movie'?'Director':'Created by',item.media==='movie'?(detail.credits?.crew||[]).filter(x=>x.job==='Director').map(x=>x.name).filter(Boolean).join(', '):(detail.created_by||[]).map(x=>x.name).filter(Boolean).join(', ')],
    ['Genres',item.genres==='Entertainment'?'':item.genres],
    ['Release year',item.year==='TBA'?'':item.year],
    ['Runtime',item.duration==='Movie'||item.duration==='TV Series'?'':item.duration]
  ].filter(([,value])=>value);
  const grid=document.createElement('dl');grid.className='z-title-facts';
  for(const [label,value]of fields){const row=document.createElement('div');const dt=document.createElement('dt');dt.textContent=label;const dd=document.createElement('dd');dd.textContent=value;row.append(dt,dd);grid.append(row);}
  if(grid.childNodes.length)host.append(grid);
  else{const p=document.createElement('p');p.className='muted';p.textContent='No additional title information available.';host.append(p);}
  if(browseStyle()==='prime'&&detailMode)appendPrimeDetailCollections(host,detail,item);
}

function appendPrimeDetailCollections(host,detail,item){
  const related=(detail.similar?.results||[]).map(raw=>normalize(raw,item.id.startsWith('movie-')?'movies':'series')).filter(entry=>entry&&entry.id!==item.id&&!recommendationState.hidden.has(entry.id)&&!recommendationState.watched.has(entry.id)).slice(0,8);
  const cast=(detail.credits?.cast||[]).filter(actor=>actor.name&&actor.profile_path).slice(0,8);
  function section(label){const block=document.createElement('section');block.className='zs-prime-detail-collection';const heading=document.createElement('h3');heading.textContent=label;block.append(heading);host.append(block);return block;}
  if(related.length){const block=section('More like this');const row=document.createElement('div');row.className='zs-prime-related-row';for(const entry of related){const card=document.createElement('button');card.type='button';card.className='zs-prime-related-card';card.setAttribute('aria-label','View '+entry.title);const image=document.createElement('img');image.alt='';image.loading='lazy';image.src=displayImage(entry.backdrop||entry.image,'w780');if(!entry.backdrop)image.classList.add('zs-prime-poster-fallback');errorImage(image,entry.image);const title=document.createElement('span');title.textContent=entry.title;card.append(image,title);card.addEventListener('click',()=>void selectTitle(entry));row.append(card);}block.append(row);}
  if(cast.length){const block=section('Cast');const row=document.createElement('div');row.className='zs-prime-detail-cast';for(const actor of cast){const card=document.createElement('div');const image=document.createElement('img');image.alt='';image.loading='lazy';image.src=safeImage(imageURL(actor.profile_path));errorImage(image);const name=document.createElement('strong');name.textContent=actor.name;const role=document.createElement('small');role.textContent=actor.character||'';card.append(image,name,role);row.append(card);}block.append(row);}
}

let episodeRailResize;
async function renderTab(){episodeRailResize?.disconnect();const item=featured;if(!item)return;const host=$('detailTabBody');if(!currentDetails){renderTextPanel('About this title',item.description);return}const token=detailToken,media=item.id.startsWith('tv-')?'tv':'movie',id=item.id.split('-')[1];if(currentTab==='overview'&&cinematicDetailsPreview&&detailMode){renderCinematicOverview(currentDetails,item);return}if(currentTab==='overview'){renderTextPanel('THE STORY',currentDetails.overview||item.description);const extra=document.createElement('p');extra.className='muted';extra.textContent=[currentDetails.status,currentDetails.original_language?`Original language: ${currentDetails.original_language.toUpperCase()}`:'',currentDetails.tagline].filter(Boolean).join('  ·  ');host.append(extra);return}
if(currentTab==='episodes'){
  const seasonVersion = ++episodeRequestVersion;
  const originalTitle = item.id;
  host.innerHTML = '<div class="load-skeleton">Loading season episodes…</div>';
  const seasons = (currentDetails.seasons || [])
    .filter(s => Number.isInteger(s.season_number) && s.season_number > 0)
    .sort((a,b) => a.season_number - b.season_number);
  if(!seasons.length){ renderTextPanel('Episodes','No episode information is available for this title.'); return; }
  const season = seasons.some(s => s.season_number === currentSeason)
    ? currentSeason : seasons[0].season_number;
  currentSeason = season;
  const row = document.createElement('div'); row.className = 'season-row';
  const label = document.createElement('label'); label.htmlFor = 'seasonPicker'; label.textContent = 'SEASON';
  const select = document.createElement('select'); select.id = 'seasonPicker';
  select.setAttribute('aria-label','Select a TV season');
  seasons.forEach(s => { const option = document.createElement('option');
    option.value = String(s.season_number);
    option.textContent = `Season ${s.season_number} · ${s.episode_count || 0} episodes`;
    select.append(option);
  });
  select.value = String(season);
  const seasonSummary = document.createElement('span');
  seasonSummary.className = 'season-hint';
  seasonSummary.textContent = `${seasons.length} seasons available`;
  row.append(label,select,seasonSummary);
  const heading = document.createElement('div'); heading.className = 'panel-heading';
  const h = document.createElement('h3'); h.textContent = `${item.title} · Episodes`;
  const small = document.createElement('small');
  small.textContent = 'Fetching episode details…';
  heading.append(h,small);
  const list = document.createElement('div'); list.className = 'episode-list';
  list.setAttribute('aria-label', `Season ${season} episodes`);
  const foot = document.createElement('div');foot.className='episode-list-foot';
  const rail = document.createElement('div');
  rail.className = 'episode-rail';
  list.id = 'seasonEpisodes';
  const arrows = [-1, 1].map(direction => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'episode-arrow ' + (direction < 0 ? 'prev' : 'next');
    button.setAttribute('aria-label', direction < 0 ? 'Scroll to earlier episodes' : 'Scroll to later episodes');
    button.setAttribute('aria-controls', list.id);
    button.innerHTML = icon('chevron');
    button.hidden = true;
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-disabled') === 'true') return;
      const first = list.children[0];
      const second = list.children[1];
      if (!first || !second) return;
      const stride = second.offsetLeft - first.offsetLeft;
      if (stride <= 0) return;
      const steps = Math.max(1, Math.floor(list.clientWidth / stride));
      list.scrollTo({
        left: (Math.round(list.scrollLeft / stride) + direction * steps) * stride,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
      });
    });
    return button;
  });
  function syncEpisodeArrows() {
    const maxScroll = list.scrollWidth - list.clientWidth;
    for (const arrow of arrows) arrow.hidden = maxScroll <= 2;
    arrows[0].setAttribute('aria-disabled', String(list.scrollLeft <= 2));
    arrows[1].setAttribute('aria-disabled', String(list.scrollLeft >= maxScroll - 2));
  }
  rail.append(list, ...arrows);
  host.replaceChildren(row,heading,rail,foot);
  list.addEventListener('scroll', syncEpisodeArrows, { passive: true });
  episodeRailResize = new ResizeObserver(syncEpisodeArrows);
  episodeRailResize.observe(list);
  select.addEventListener('change',()=>{
    currentSeason=Number(select.value);
    currentEpisode=1;
    void renderTab();
  });
  try {
    const response = await api(`/api/media/tv/${id}/season/${season}`);
    // Check both title and request identity. Do not show stale episode data
    // if a different season or title is selected while TMDB is loading.
    if(token !== detailToken || seasonVersion !== episodeRequestVersion ||
       featured?.id !== originalTitle || currentTab !== 'episodes' || !host.contains(list)) return;
    const episodes = Array.isArray(response.episodes)
      ? response.episodes.filter(ep => Number.isInteger(ep.episode_number) && ep.episode_number>0)
      : [];
    small.textContent = `${episodes.length} episodes`;
    list.replaceChildren();
    if (!episodes.length) {
      const empty = document.createElement('p'); empty.className='muted';
      empty.textContent='No episode information was returned for this season.';
      list.append(empty);return;
    }
    let displayed=0;
    const batch=24;
    function appendEpisodeCards(){
      const segment=episodes.slice(displayed,displayed+batch);
      for(const ep of segment){
        const number=ep.episode_number;
        const card=document.createElement('button');
        card.className='episode-card'; card.type='button';
        const upcomingEpisode=availabilityPreview&&futureRelease(ep.air_date);
        card.disabled=upcomingEpisode;
        card.setAttribute('aria-label',`${upcomingEpisode?'Coming soon':availabilityPreview?'Check':'Watch'} season ${season} episode ${number}: ${ep.name || 'Episode '+number}`);
        const image=safeImage(imageURL(ep.still_path,'w780'));
        const synopsis=String(ep.overview||'Episode details are not yet available.');
        const shortSynopsis=synopsis.length>175?synopsis.slice(0,172)+'…':synopsis;
        card.innerHTML=`<span class="episode-thumb"><img loading="lazy" src="${escapeHTML(image)}" alt=""><span class="episode-play">${icon(availabilityPreview?'info':'play')}</span></span>`+
          `<span class="episode-info"><span class="episode-kicker">S${season} · E${number}</span>`+
          `<strong class="episode-label">${escapeHTML(ep.name||'Episode '+number)}</strong>`+
          `<span class="episode-synopsis">${escapeHTML(shortSynopsis)}</span>`+
          `<span class="episode-sub">${ep.runtime?Number(ep.runtime)+' min':'Runtime unavailable'}`+
          `${ep.air_date?'  ·  '+escapeHTML(ep.air_date):''}${upcomingEpisode?' · Coming soon':''}</span></span>`;
        errorImage(card.querySelector('img'));
        card.addEventListener('click',()=>{
          currentSeason=season;currentEpisode=number;
          list.querySelectorAll('.episode-card').forEach(e=>e.classList.remove('active'));
          card.classList.add('active');
          openPlayerForEpisode(season,number);
        });
        list.append(card);
      }
      displayed+=segment.length;
      syncEpisodeArrows();
      foot.replaceChildren();
      if(displayed<episodes.length){
        const more=document.createElement('button');more.type='button';
        more.className='btn btn-glass episode-more';
        more.textContent=`Show more episodes (${episodes.length-displayed} remaining)`;
        more.addEventListener('click',appendEpisodeCards);
        foot.append(more);
      }
    }
    appendEpisodeCards();
  }catch(error){
    if(token !== detailToken || seasonVersion !== episodeRequestVersion || !host.contains(list))return;
    list.replaceChildren();
    const message=document.createElement('p');message.className='episode-error';
    message.textContent=`Episodes could not load: ${error.message}`;
    const retry=document.createElement('button');retry.type='button';
    retry.className='btn btn-glass';retry.textContent='Retry episodes';
    retry.addEventListener('click',()=>void renderTab());
    list.append(message,retry);
    small.textContent='Please retry';
  }
  return;
}
if(currentTab==='cast'){host.innerHTML='<div class="panel-heading"><h3>CAST & CREW</h3></div>';const actors=currentDetails.credits?.cast?.slice(0,14)||[];if(!actors.length){host.innerHTML+='<p class="muted">Cast information unavailable.</p>';return}const wrap=document.createElement('div');wrap.className='cast-scroller';actors.forEach(actor=>{const div=document.createElement('div');div.className='cast-card';const pic=document.createElement('img');pic.src=safeImage(imageURL(actor.profile_path));pic.alt=actor.name;errorImage(pic);const name=document.createElement('strong');name.textContent=actor.name;const role=document.createElement('small');role.textContent=actor.character||'Cast';div.append(pic,name,role);wrap.append(div)});host.append(wrap);return}
if(currentTab==='similar'){const list=currentDetails.similar?.results||[];host.innerHTML='<div class="panel-heading"><h3>MORE LIKE THIS</h3></div>';const wrap=document.createElement('div');wrap.className='media-scroller';list.map(raw=>normalize(raw,media==='movie'?'movies':'series')).filter(item=>item&&!recommendationState.hidden.has(item.id)&&!recommendationState.watched.has(item.id)).slice(0,15).forEach(entry=>{const button=document.createElement('button');button.className='mini-poster';button.innerHTML=`<img src="${escapeHTML(safeImage(entry.image))}" alt=""><span>${escapeHTML(entry.title)}</span>`;errorImage(button.querySelector('img'));button.addEventListener('click',()=>void selectTitle(entry));wrap.append(button)});host.append(wrap);if(!wrap.childNodes.length)wrap.textContent='No recommendations available.';return}
if(currentTab==='trailers'){const list=(currentDetails.videos?.results||[]).filter(video=>video.site==='YouTube'&&/^[A-Za-z0-9_-]{11}$/.test(video.key)&&['Trailer','Teaser'].includes(video.type));host.innerHTML='<div class="panel-heading"><h3>OFFICIAL TRAILERS</h3></div>';if(!list.length){host.innerHTML+='<p class="muted">No trailer listed for this title.</p>';return}const wrap=document.createElement('div');wrap.className='media-scroller';list.slice(0,8).forEach(video=>{const btn=document.createElement('button');btn.className='btn btn-glass';btn.textContent=video.name||'Watch trailer';btn.addEventListener('click',()=>window.open(`https://www.youtube.com/watch?v=${video.key}`,'_blank','noopener,noreferrer'));wrap.append(btn)});host.append(wrap)} }
function openPlayerForEpisode(season,episode){if(!featured)return;const s=Number(season),e=Number(episode);if(!Number.isInteger(s)||s<1||!Number.isInteger(e)||e<1)return;currentSeason=s;currentEpisode=e;currentDetail=featured.id;$('detailWatch').click();}
const inlineSearchEnabled=()=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&['netflix','prime'].includes(browseStyle());
let inlineSearchHome=null;
function syncSearchPresentation(){
  const style=browseStyle(),alt=['netflix','prime'].includes(style),overlay=$('searchOverlay'),input=$('searchInput');
  $('searchTitle').textContent=alt?'Search':'Search the universe';
  input.placeholder=style==='netflix'?'Titles, people, genres':alt?'Search movies and shows':'Movies, series, people...';
  const dialog=overlay.querySelector('.search-dialog'),field=input.closest('.search-field'),bar=document.querySelector('.topbar'),actions=bar?.querySelector('.header-actions'),trigger=$('openSearch'),main=$('mainContent');
  if(!dialog||!field||!bar||!actions||!trigger||!main)return;
  const inline=inlineSearchEnabled()&&!overlay.hidden;
  if(inline&&!inlineSearchHome){
    const overlayMarker=document.createComment('search-results-home'),fieldMarker=document.createComment('search-field-home');
    overlay.before(overlayMarker);field.before(fieldMarker);inlineSearchHome={overlayMarker,fieldMarker};
  }
  if(inline){
    const focused=document.activeElement===input;
    if(overlay.parentNode!==main)main.prepend(overlay);
    if((style==='netflix'||style==='prime')&&window.matchMedia('(min-width: 1280px)').matches){if(field.parentNode!==actions)actions.insertBefore(field,trigger);}
    else if(field.parentNode!==bar)bar.append(field);
    field.classList.add('zs-inline-search-field');overlay.classList.add('zs-inline-search-results');
    dialog.setAttribute('role','region');dialog.removeAttribute('aria-modal');
    trigger.setAttribute('aria-expanded','true');trigger.setAttribute('aria-controls','searchOverlay');trigger.setAttribute('aria-label','Close search');trigger.title='Close search';
    trigger.querySelector('use')?.setAttribute('href','#i-close');
    if(focused&&document.activeElement!==input)input.focus({preventScroll:true});
  }else if(inlineSearchHome){
    const {overlayMarker,fieldMarker}=inlineSearchHome;
    fieldMarker.replaceWith(field);overlayMarker.replaceWith(overlay);inlineSearchHome=null;
    field.classList.remove('zs-inline-search-field');overlay.classList.remove('zs-inline-search-results');
    dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
    trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-label','Search titles');trigger.title='Search (/)';
    trigger.querySelector('use')?.setAttribute('href','#i-search');
  }
  document.documentElement.classList.toggle('zs-inline-search-open',inline);
  if(style==='prime')document.querySelector('.zs-prime-icon-rail button[aria-controls="searchOverlay"]')?.setAttribute('aria-expanded',String(inline));
  if(!$('accountOverlay').hidden||(!overlay.hidden&&!inline))document.body.classList.add('modal-open');
  else if(!titlePopupState&&!document.querySelector('.zpv-overlay'))document.body.classList.remove('modal-open');
}
function searchSuggestions(){
  if(browseStyle()==='zorvi')return {items:catalog.trending.slice(0,10),message:'Trending titles'};
  const pool=[...new Map([...catalog.trending,...catalog.movies,...catalog.series,...catalog.anime].filter(x=>x&&x.id).map(x=>[x.id,x])).values()];
  const films=pool.filter(x=>x.type==='Movie'),others=pool.filter(x=>x.type!=='Movie');
  const chosen=[],seen=new Set();
  const add=(items,limit)=>{for(const item of items){if(chosen.length>=limit)break;if(!seen.has(item.id)){seen.add(item.id);chosen.push(item);}}};
  add(films,28);add(others,40);add(pool,40);
  return {items:chosen,message:'Popular movies and shows'};
}
function renderSearchSuggestions(){const {items,message}=searchSuggestions();renderSearch(items,message);}
function openSearch(){if(inlineSearchEnabled()&&!$('searchOverlay').hidden){closeOverlay('searchOverlay');return;}returnFocus=document.activeElement;if(discoveryUpgrade)cancelSmartSearch();$('searchOverlay').hidden=false;syncSearchPresentation();$('searchInput').value='';renderSearchSuggestions();if(discoveryUpgrade)syncSearchViewport();if(inlineSearchEnabled())window.scrollTo({top:0,behavior:'instant'});$('searchInput').focus({preventScroll:inlineSearchEnabled()});}
let lastSearchRender=null;
function renderSearch(items,message,pending=false){
  lastSearchRender={items,message,pending};
  $('searchSummary').textContent=message;const host=$('searchResults');
  if(!discoveryUpgrade){host.replaceChildren();if(!items.length){host.innerHTML='<div class="empty-state">No results found. Try a different title.</div>';return}items.forEach(item=>host.append(poster(item)));return;}
  const focused=host.contains(document.activeElement)?document.activeElement.dataset.id:null;
  const previousScroll=host.scrollTop;
  const oldKey=host.dataset.resultsKey||'',newKey=items.length?browseStyle()+'|'+items.map(item=>[item.id,item.title,item.backdrop,item.image,item.rating,item.year,item.type].join('~')).join('|'):'';
  host.setAttribute('aria-busy',String(pending));
  if(newKey&&oldKey===newKey&&host.children.length===items.length)return;
  host.replaceChildren();host.dataset.resultsKey=newKey;
  if(!items.length){const empty=document.createElement('div');empty.className='empty-state';empty.textContent=pending?'Finding matching titles…':'No results found. Try a different title.';host.append(empty);}
  else {const experience=activeBrowseExperience();for(const item of items)host.append(experience?.searchCard?experience.searchCard(item,experienceApi(null)):experienceCard(item));}
  if(focused){const card=[...host.children].find(node=>node.dataset.id===focused);(card||$('searchInput')).focus({preventScroll:true});host.scrollTop=previousScroll;}
  else host.scrollTop=0;
}
let smartSearchAbort=null;
function cancelSmartSearch(){clearTimeout(searchTimer);smartSearchAbort?.abort();smartSearchAbort=null;++searchToken;}
function syncSearchViewport(){
  const overlay=$('searchOverlay');if(!discoveryUpgrade||overlay.hidden)return;
  if(inlineSearchEnabled()){syncSearchPresentation();return;}
  const vp=window.visualViewport;
  if(vp){overlay.style.setProperty('--z-search-height',Math.round(vp.height)+'px');overlay.style.setProperty('--z-search-top',Math.round(vp.offsetTop)+'px');}
}
function knownSearchTitles(){return [...new Map([...catalog.trending,...catalog.movies,...catalog.series,...catalog.anime,...catalog.curated.flatMap(r=>r.items||[])].map(x=>[x.id,x])).values()].slice(0,500);}
function searchTitles(term,manual=false){
  if(!discoveryUpgrade){clearTimeout(searchTimer);const token=++searchToken;const query=term.trim();if(!query){renderSearchSuggestions();return}$('searchSummary').textContent='Searching…';searchTimer=setTimeout(async()=>{try{const data=await api('/api/search?q='+encodeURIComponent(query));if(token!==searchToken)return;const items=[...new Map((data.results||[]).map(raw=>normalize(raw,'trending')).filter(Boolean).map(item=>[item.id,item])).values()];renderSearch(items,items.length+' result'+(items.length===1?'':'s')+' for “'+query+'”')}catch(e){if(token!==searchToken)return;renderSearch([],'Search unavailable: '+e.message)}},320);return;}
  cancelSmartSearch();const token=searchToken,query=term.trim().slice(0,100);
  if(!query){renderSearchSuggestions();return;}
  const known=knownSearchTitles();
  const local=rankSearch(query,[],known).map(x=>x.item).filter(Boolean);
  if(!manual&&query.length<2){renderSearch(local,'Keep typing to search all titles');return;}
  renderSearch(local,local.length?'Matching titles · searching all titles…':'Searching…',true);
  const run=async()=>{
    if(token!==searchToken||$('searchOverlay').hidden)return;
    const controller=new AbortController();smartSearchAbort=controller;let remote=[],unavailable=false;
    try{const data=await api('/api/search?q='+encodeURIComponent(query),{signal:controller.signal});remote=Array.isArray(data.results)?data.results:[];}catch{if(controller.signal.aborted||token!==searchToken)return;unavailable=true;}
    if(controller.signal.aborted||token!==searchToken||$('searchOverlay').hidden)return;
    const ranked=rankSearch(query,remote,knownSearchTitles()),items=ranked.map(x=>x.raw?normalize(x.raw,'trending'):x.item).filter(Boolean);
    const label=unavailable?'Search temporarily unavailable — local matches':!remote.length&&items.length?'Possible matches for “'+query+'”':items.length+' result'+(items.length===1?'':'s')+' for “'+query+'”';
    renderSearch(items,label);
  };
  if(manual)void run();else searchTimer=setTimeout(run,320);
}
function closeOverlay(id){if(discoveryUpgrade&&id==='searchOverlay')cancelSmartSearch();$(id).hidden=true;if(id==='searchOverlay'&&inlineSearchHome)syncSearchPresentation();if($('searchOverlay').hidden&&$('accountOverlay').hidden)document.body.classList.remove('modal-open');if(returnFocus?.isConnected)returnFocus.focus()}
function updateAccountView(){document.dispatchEvent(new Event('zorvi:account'));const logged=Boolean(currentUser);$('accountGuest').hidden=logged;$('accountSignedIn').hidden=!logged;$('accountEmail').textContent=currentUser?.email||'';$('openAccount').title=logged?currentUser.email:'Sign in';$('accountHeading').textContent=logged?'Your Zorvi account':'Welcome back.'}
function openAccount(){if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&!authReady&&!accountBusy)void initSession();if(inlineSearchHome)closeOverlay('searchOverlay');returnFocus=document.activeElement;updateAccountView();$('accountOverlay').hidden=false;document.body.classList.add('modal-open');(currentUser?$('logoutButton'):$('emailInput')).focus()}
function switchLogin(mode){loginMode=mode;const login=mode==='login';$('tabLogin').setAttribute('aria-selected',String(login));$('tabRegister').setAttribute('aria-selected',String(!login));$('accountSubmit').textContent=login?'Sign in':'Create account';$('passwordInput').setAttribute('autocomplete',login?'current-password':'new-password');$('accountStatus').textContent=''}
async function submitLogin(event){event.preventDefault();if(accountBusy)return;const email=$('emailInput').value.trim(),password=$('passwordInput').value;accountBusy=true;$('accountSubmit').disabled=true;$('accountStatus').textContent='Connecting…';try{const data=await api(`/api/auth/${loginMode}`,{method:'POST',body:JSON.stringify({email,password})});if(!data.user?.email)throw new Error('Unexpected account response');currentUser=data.user;await syncWatchlist();authReady=true;applyLayout();void loadPersonalRecommendations(true);updateAccountView();$('passwordInput').value='';$('accountStatus').textContent='';closeOverlay('accountOverlay');notify(loginMode==='login'?'Signed in successfully':'Account created successfully')}catch(e){$('accountStatus').textContent=e.message}finally{accountBusy=false;$('accountSubmit').disabled=false}}
async function logout(){if(accountBusy)return;accountBusy=true;try{await api('/api/auth/logout',{method:'POST'});currentUser=null;saved.clear();guestSaved().forEach(i=>saved.set(i.id,i));updateSaves();applyLayout();clearRecommendations();updateAccountView();closeOverlay('accountOverlay');notify('Signed out')}catch(e){$('accountStatus').textContent=e.message}finally{accountBusy=false}}
let stagingSessionPending=null,stagingSessionRetry=0;
async function initSession(){
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){
    try{const result=await api('/api/auth/me');if(result.user?.email){currentUser=result.user;await syncWatchlist()}else{currentUser=null;saved.clear();guestSaved().forEach(i=>saved.set(i.id,i))}authReady=true;updateAccountView();updateSaves();applyLayout();void loadPersonalRecommendations(true)}catch(e){authReady=false;notify('Account connection unavailable. Check your local server.');console.warn(e)}
    return;
  }
  if(stagingSessionPending||accountBusy)return stagingSessionPending;
  const startedUser=currentUser;
  stagingSessionPending=(async()=>{
    try{
      const result=await apiWithDeadline('/api/auth/me',12000);
      if(accountBusy||currentUser!==startedUser)return;
      if(!Object.prototype.hasOwnProperty.call(result,'user'))throw Error('Invalid account response');
      const previousId=currentUser?.id;
      currentUser=result.user?.email?result.user:null;
      if(previousId!==currentUser?.id)saved.clear();
      updateAccountView();applyLayout();
      if(currentUser){
        const accountId=currentUser.id;
        const data=await apiWithDeadline('/api/watchlist',12000);
        if(accountBusy||currentUser?.id!==accountId)return;
        if(!Array.isArray(data.results))throw Error('Invalid watchlist response');
        saved.clear();for(const raw of data.results){const clean=cleanSaved(raw);if(clean){saved.set(clean.id,clean);byId.set(clean.id,clean)}}
      }else{saved.clear();guestSaved().forEach(i=>saved.set(i.id,i));}
      authReady=true;stagingSessionRetry=0;updateSaves();void loadPersonalRecommendations(true);
      if(!$('accountOverlay').hidden&&$('accountStatus').textContent==='Account data temporarily unavailable. Try again shortly.')$('accountStatus').textContent='';
    }catch(e){
      if(accountBusy)return;
      authReady=false;updateSaves();
      console.warn('Account or watchlist temporarily unavailable:',e.message);
      if(!$('accountOverlay').hidden)$('accountStatus').textContent='Account data temporarily unavailable. Try again shortly.';
      if(stagingSessionRetry<1){stagingSessionRetry++;setTimeout(()=>{if(!authReady&&!accountBusy)void initSession();},2500);}
    }
  })();
  try{await stagingSessionPending;}finally{stagingSessionPending=null;}
}
let communityTrendingJob=null,communityTrendingAt=0;
function refreshCommunityTrending(){
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname)||communityTrendingJob||Date.now()-communityTrendingAt<300000)return;
  communityTrendingJob=api('/api/community-trending').then(data=>{
    catalog.communityTrending=(Array.isArray(data.results)?data.results:[]).map(row=>normalize(row,'trending')).filter(Boolean);
    communityTrendingAt=Date.now();if(page==='home'&&!detailMode)renderRails();
  }).catch(()=>{communityTrendingAt=Date.now()-240000;}).finally(()=>{communityTrendingJob=null;});
}
async function loadCatalog(){refreshCommunityTrending();const names=['trending','movies','series','anime'];const results=await Promise.allSettled(names.map(async name=>{const json=await api(`/api/${name}`);return (json.results||[]).map(raw=>normalize(raw,name)).filter(Boolean)}));let count=0;results.forEach((result,i)=>{if(result.status==='fulfilled'){catalog[names[i]]=result.value;count++}else console.warn('Catalog',names[i],result.reason)});if(count){renderRails();if(browseStyle()!=='zorvi'&&!$('searchOverlay').hidden&&!$('searchInput').value.trim())renderSearchSuggestions();void loadCollections();const first=pickFeaturedFilmForHour() || catalog.movies.find(x=>x.backdrop&&x.image) || catalog.trending.find(x=>x.backdrop&&x.image) || catalog.trending[0];if(first&&!detailMode){displayHero(first);lastHeroHourKey=heroHourKey();}scheduleFeaturedFilmRotation();const hash=decodeURIComponent(location.hash.slice(1));if(isValidId(hash)){const known=byId.get(hash);if(known)void selectTitle(known,false);else{const [kind,id]=hash.split('-');void api(`/api/media/${kind}/${id}`).then(raw=>{const item=normalize(raw,kind==='movie'?'movies':'series');if(item)void selectTitle(item,false)}).catch(()=>{})}}if(!['home','coming-soon'].includes(page)&&!isFullBrowse())renderCatalog()}else{$('rails').innerHTML='<div class="empty-state">Unable to load the catalog. Check your Zorvi server and refresh.</div>'}}
function installMovieLanguageFilter(){
  // Put Hindi alongside existing genre/year/sort filters. Keep other site files intact.
  const filters=$('filters');
  if (!filters || $('movieLanguageFilter')) return;
  const label=document.createElement('label');
  label.id='zorviMovieLanguage';
  label.append(document.createTextNode('Language '));
  const select=document.createElement('select');
  select.id='movieLanguageFilter';
  select.setAttribute('aria-label','Movie language');
  select.append(new Option('All languages',''),new Option('Hindi (हिन्दी)','hi'));
  label.append(select);
  select.addEventListener('change',refreshFullCatalog);
  const year=$('yearFilter')?.closest('label');
  if(year)filters.insertBefore(label,year); else filters.append(label);
  label.hidden=page!=='movies' || !showHindiCinema();
  if (!label.hidden && filmLocalePreferences().language==='hi') select.value='hi';
}
function populateYears(){const select=$('yearFilter');const current=new Date().getFullYear();for(let y=current;y>=1970;y--){const opt=document.createElement('option');opt.value=String(y);opt.textContent=String(y);select.append(opt)}}
function wire(){installMovieLanguageFilter();if($('seasonExplore'))$('seasonExplore').addEventListener('click',()=>{$('rail-christmas')?.scrollIntoView({behavior:'smooth',block:'start'});});
  $('comingSoonRetry').addEventListener('click',()=>{comingSoonLoadedAt=0;void loadComingSoon();});
  const more = $('navMore');
  document.addEventListener('click', event => {
    if (more.open && (!more.contains(event.target) || event.target.closest?.('.nav-more-links a'))) more.open = false;
  });
  more.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !more.open) return;
    more.open = false;
    more.querySelector('summary').focus();
  });
  if($('seasonYear'))$('seasonYear').textContent=String(new Date().getFullYear());document.querySelectorAll('[data-page]').forEach(control => control.addEventListener('click', event => {
    if (control.matches('a')) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
    }
    navigate(control.dataset.page);
  }));document.querySelectorAll('[data-genre]').forEach(button=>button.addEventListener('click',()=>{$('genreFilter').value=button.dataset.genre;navigate('movies')}));$('genreFilter').addEventListener('change',refreshFullCatalog);$('yearFilter').addEventListener('change',refreshFullCatalog);$('sortFilter').addEventListener('change',refreshFullCatalog);$('loadMore').addEventListener('click',()=>void loadBrowseChunk(false));$('openSearch').addEventListener('click',openSearch);
  $('openMobileSearch')?.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openSearch();
  });$('searchInput').addEventListener('input',e=>{if(!discoveryUpgrade||!e.isComposing)searchTitles(e.target.value);});if(discoveryUpgrade){const input=$('searchInput'),submit=$('searchSubmit');submit.hidden=false;const manualSearch=()=>{searchTitles(input.value,true);if(matchMedia('(pointer:coarse)').matches)input.blur();};submit.addEventListener('click',manualSearch);input.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();manualSearch();}});input.addEventListener('compositionend',()=>searchTitles(input.value));window.visualViewport?.addEventListener('resize',syncSearchViewport);window.visualViewport?.addEventListener('scroll',syncSearchViewport);window.addEventListener('resize',syncSearchViewport);}$('openAccount').addEventListener('click',openAccount);$('accountForm').addEventListener('submit',e=>void submitLogin(e));$('tabLogin').addEventListener('click',()=>switchLogin('login'));$('tabRegister').addEventListener('click',()=>switchLogin('register'));$('logoutButton').addEventListener('click',()=>void logout());$('heroSave').addEventListener('click',()=>void toggleSaved());$('heroExplore').addEventListener('click',()=>{if(featured)void selectTitle(featured,true,true)});$('heroPosterButton').addEventListener('click',()=>{if(featured)void selectTitle(featured,true,true)});$('detailBack').addEventListener('click',()=>titlePopupState?closeTitlePopup():navigate('home'));initTitlePopup();$('shareButton').addEventListener('click',async()=>{const url=location.href.split('#')[0]+(featured?`#${featured.id}`:'');try{await navigator.clipboard.writeText(url);notify('Link copied')}catch{notify('Share this page: '+url)}});$('trailerButton').addEventListener('click',async()=>{if(!featured)return;if(!detailMode)await selectTitle(featured,true,true);currentTab='trailers';renderTabs();void renderTab();$('featurePanel').scrollIntoView({behavior:'smooth'})});$('watchTogether').addEventListener('click',async()=>{
    if(!featured || !isValidId(featured.id)){notify('Choose a movie or episode first.');return;}
    if(!authReady){notify('Checking your login. Please try again.');return;}
    if(!currentUser){location.href='/login?return=%2Ffriends';return;}
    const btn=$('watchTogether');btn.disabled=true;
    try {
      const [media_type,media_id]=featured.id.split('-');
      const isSeries=media_type==='tv';
      const body={media_type,media_id:Number(media_id),season_number:isSeries?Number(currentSeason||1):0,episode_number:isSeries?Number(currentEpisode||1):0};
      const result=await api('/api/party',{method:'POST',body:JSON.stringify(body)});
      if(result.url && /^\/party\/[a-f0-9]{32}$/.test(result.url))location.assign(result.url);
      else throw new Error('Could not open the party room.');
    }catch(e){notify(e.message + (e.message.includes('username')?' Open Friends to set it.':''));}
    finally{btn.disabled=false;}
  });
  $('detailWatch').addEventListener('click',()=>{if(!document.querySelector('.zpv-overlay')) notify('Choose a playback source in the Zorvi player when it opens.');});$('openMobileMenu').addEventListener('click',()=>{const open=$('topnav').classList.toggle('mobile-open');$('openMobileMenu').setAttribute('aria-expanded',String(open))});document.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',()=>{if(el.dataset.close==='search'){searchToken++;clearTimeout(searchTimer)}closeOverlay(el.dataset.close==='search'?'searchOverlay':'accountOverlay')}));document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('accountOverlay').hidden)closeOverlay('accountOverlay');else if(!$('searchOverlay').hidden)closeOverlay('searchOverlay')}if(e.key==='/'&&$('searchOverlay').hidden&&$('accountOverlay').hidden&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)){e.preventDefault();openSearch()}if(['ArrowLeft','ArrowRight'].includes(e.key)){const track=document.activeElement?.closest?.('.rail-track,.episode-list');if(track){const buttons=[...track.querySelectorAll('button')];const idx=buttons.indexOf(document.activeElement),next=buttons[idx+(e.key==='ArrowRight'?1:-1)];if(next){e.preventDefault();next.focus();next.scrollIntoView({block:'nearest',inline:'nearest'})}}}});window.addEventListener('popstate',()=>{if(wdRestore())return;if(isWebDiscovery())navigate('home',{fromHistory:true});});}
function installSurprisePicker(){
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname)||$('zorviSurprise'))return;
  const summary=$('searchSummary');if(!summary)return;
  const button=document.createElement('button');button.type='button';button.id='zorviSurprise';button.className='btn btn-glass';button.textContent='Surprise me';
  button.setAttribute('aria-label','Suggest a movie or series');
  button.addEventListener('click',()=>{
    const choices=[...new Map([...catalog.movies,...catalog.series,...catalog.trending].map(x=>[x.id,x])).values()]
      .filter(x=>x.image&&!recommendationState.watched.has(x.id)&&!recommendationState.hidden.has(x.id)&&!futureRelease(x.releaseDate));
    if(!choices.length){notify('No unwatched suggestions yet. Try browsing the catalogue.');return;}
    const item=choices[Math.floor(Math.random()*choices.length)];closeOverlay('searchOverlay');void selectTitle(item);
  });
  summary.after(button);
}
function boot(){installSurprisePicker();populateYears();syncView();applyLayout();wire();mountExperienceNavigation();guestSaved().forEach(i=>saved.set(i.id,i));updateSaves();void initSession();void loadCatalog();void refreshNewReleases();
  lastCatalogRefresh = Date.now();
  if(homepageCycleEnabled())installHomepageCycle();
  else window.setInterval(() => { void refreshAutomaticCatalog(); }, CATALOG_REFRESH_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { void refreshAutomaticCatalog(); refreshFeaturedFilm(); } });
  window.addEventListener('focus', () => { void refreshAutomaticCatalog(); refreshFeaturedFilm(); });
  const url = new URL(location.href);
  wdRestore();
  if (url.searchParams.get('search') === '1') {
    url.searchParams.delete('search');
    history.replaceState(history.state, '', url);
    openSearch();
    returnFocus = document.querySelector('.zorvi-mobile-dock')?.getClientRects().length
      ? $('openMobileSearch')
      : $('openSearch');
  }
}
stylePhone.addEventListener?.('change',()=>{if(browseStyle()!=='zorvi'){if($('rails')?.querySelector('.rail'))renderRails();if(page==='list')renderCatalog();else refreshExperienceCatalogCards();}});
window.addEventListener('zorvi:browse-style-changed',()=>{if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()))return;applyLayout();mountExperienceNavigation();if(isWebDiscovery())renderWebDiscovery(true);else if(page==='list')renderCatalog();else refreshExperienceCatalogCards();if(['netflix','prime'].includes(browseStyle())){comingSoonLoadedAt=0;void loadComingSoon();}else if(page==='coming-soon'){comingSoonLoadedAt=0;void loadComingSoon();}syncSearchPresentation();if(lastSearchRender&&!$('searchOverlay').hidden){if(!$('searchInput').value.trim())renderSearchSuggestions();else renderSearch(lastSearchRender.items,lastSearchRender.message,lastSearchRender.pending);}if(featured){const heading=$('detailTitle');if((cinematicDetailsPreview&&detailMode)||['netflix','prime'].includes(browseStyle()))heading.textContent=featured.title;else heading.innerHTML=heroTitleHTML(featured.title);refreshPrimeHeroLogo(featured);renderHeroMetadata(featured);}});
window.addEventListener('storage',event=>{
  if(event.key===layoutStorageKey(currentUser)){applyLayout();if(['netflix','prime'].includes(browseStyle())){comingSoonLoadedAt=0;void loadComingSoon();}}
  if(['zorvi:tv:preferences-v1','zorvi-live-tv-country'].includes(event.key)) {
    renderRails();
    if(isWebDiscovery())renderWebDiscovery(true);
    else if(isFullBrowse()) {configureBrowseFilters(page);void loadBrowseChunk(true);}
  }
});
window.addEventListener('focus',()=>{
  if(currentUser&&Date.now()-recommendationState.loadedAt>4*60*1000)void loadPersonalRecommendations(true);
});
boot();
if(['netflix','prime'].includes(browseStyle()))void loadComingSoon();
