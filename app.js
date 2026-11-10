'use strict';
/* ZORVI CINEMATIC — existing backend API compatible, no exposed TMDB keys. */
const $=id=>document.getElementById(id);
const icon=name=>`<svg aria-hidden="true"><use href="#i-${name}"></use></svg>`;
const byId=new Map(),saved=new Map();
const catalog={trending:[],movies:[],series:[],anime:[]};
const GUEST_KEY='zorvi_watchlist_v2';
const genres={12:'Adventure',14:'Fantasy',16:'Animation',18:'Drama',27:'Horror',28:'Action',35:'Comedy',36:'History',53:'Thriller',80:'Crime',878:'Sci-Fi',9648:'Mystery',10749:'Romance',10751:'Family',10759:'Action & Adventure',10765:'Sci-Fi & Fantasy',10768:'War & Politics'};
let detailMode=false;
let page='home',featured=null,currentDetail=null,currentDetails=null,currentSeason=1,currentEpisode=1,currentTab='overview',currentUser=null,authReady=false,searchToken=0,searchTimer=null,toastTimer=null,detailToken=0,loginMode='login',savedBusy=false,accountBusy=false,returnFocus=null,episodeRequestVersion=0;
const escapeHTML=x=>String(x??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const fallback='assets/hero.webp';
function imageURL(path,size='w500') {return typeof path==='string'&&/^\/[\w.-]+$/.test(path)?`https://image.tmdb.org/t/p/${size}${path}`:''}
function safeImage(url){return typeof url==='string'&&/^https:\/\/image\.tmdb\.org\/t\/p\/(w500|w780|w1280|original)\/[\w.-]+$/.test(url)?url:fallback}
function errorImage(img){img.addEventListener('error',()=>{if(!img.src.endsWith(fallback))img.src=fallback},{once:true})}
async function api(url,options={}){const response=await fetch(url,{credentials:'same-origin',cache:'no-store',...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers}});const json=await response.json().catch(()=>({}));if(!response.ok)throw new Error(json.error||`Request failed (${response.status})`);return json}
function notify(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),3200)}
function isValidId(id){return /^(movie|tv)-[1-9]\d{0,9}$/.test(String(id))}
function normalize(raw,source){if(!raw||!Number.isInteger(raw.id)||raw.adult===true)return null;const media=raw.media_type||(['movies'].includes(source)?'movie':'tv');if(!['movie','tv'].includes(media))return null;const title=raw.title||raw.name;if(!title)return null;const genreIds=raw.genre_ids||(Array.isArray(raw.genres)?raw.genres.map(g=>g.id):[]);const type=media==='movie'?'Movie':source==='anime'||(raw.original_language==='ja'&&genreIds.includes(16))?'Anime':'Series';const item={id:`${media}-${raw.id}`,title:String(title),type,genres:genreIds.map(g=>genres[g]).filter(Boolean).slice(0,4).join(', ')||'Entertainment',genreIds,year:String(raw.release_date||raw.first_air_date||'').slice(0,4)||'TBA',duration:media==='movie'?'Movie':'TV Series',rating:Number(raw.vote_average)>0?Number(raw.vote_average).toFixed(1):'N/A',description:raw.overview||'Description unavailable.',badge:source==='trending'?'TRENDING':source==='anime'?'ANIME':'POPULAR',image:imageURL(raw.poster_path),backdrop:imageURL(raw.backdrop_path,'w1280'),media};const previous=byId.get(item.id);if(previous){if(type==='Anime')previous.type=type;return previous}byId.set(item.id,item);return item}
function cleanSaved(raw){if(!isValidId(raw?.id)||typeof raw.title!=='string')return null;return {...raw,title:raw.title.slice(0,250),image:safeImage(raw.image),backdrop:safeImage(raw.backdrop)}}
function guestSaved(){try{const data=JSON.parse(localStorage.getItem(GUEST_KEY)||'[]');return Array.isArray(data)?data.map(cleanSaved).filter(Boolean):[]}catch{return []}}
function updateSaves(){const badge=$('listBadge');badge.textContent=String(saved.size);badge.hidden=!saved.size;const button=$('heroSave');if(featured){let yes=saved.has(featured.id);button.innerHTML=icon(yes?'check':'plus')+`<span>${yes?'In My List':'Watchlist'}</span>`;button.setAttribute('aria-pressed',String(yes));button.disabled=savedBusy}if(page==='list')renderCatalog()}
async function syncWatchlist(){const data=await api('/api/watchlist');saved.clear();for(const raw of data.results||[]){const clean=cleanSaved(raw);if(clean){saved.set(clean.id,clean);byId.set(clean.id,clean)}}updateSaves()}
async function toggleSaved(){if(!featured||savedBusy)return;if(!authReady){notify('Checking your session. Try again shortly.');return}savedBusy=true;updateSaves();const item=featured;const existed=saved.has(item.id);try{if(currentUser){if(existed){await api(`/api/watchlist/${encodeURIComponent(item.id)}`,{method:'DELETE'});saved.delete(item.id)}else{const data=await api('/api/watchlist',{method:'POST',body:JSON.stringify({id:item.id})});const clean=cleanSaved(data.item);if(!clean)throw new Error('Invalid saved-title response');saved.set(item.id,clean)}}else{if(existed)saved.delete(item.id);else saved.set(item.id,item);localStorage.setItem(GUEST_KEY,JSON.stringify([...saved.values()]))}notify(existed?'Removed from My List':'Added to My List')}catch(e){notify(`Could not update watchlist: ${e.message}`)}finally{savedBusy=false;updateSaves()}}
function poster(item,landscape=false){const button=document.createElement('button');button.className='poster-card'+(landscape?' is-landscape':'');button.type='button';button.dataset.id=item.id;button.setAttribute('aria-label',`Open ${item.title} details`);button.innerHTML=`<span class="poster-image"><img src="${escapeHTML(safeImage(landscape?(item.backdrop||item.image):item.image))}" alt="" loading="lazy"><span class="poster-badge">${escapeHTML(item.badge||'DISCOVER')}</span><span class="poster-play">${icon('play')}</span></span><span class="poster-caption"><span style="min-width:0"><span class="poster-name">${escapeHTML(item.title)}</span><span class="poster-sub">${escapeHTML(item.year)} · ${escapeHTML(item.type)}</span></span><span class="poster-rating">${escapeHTML(item.rating)} ★</span></span>`;errorImage(button.querySelector('img'));button.addEventListener('click',()=>{if(!$('searchOverlay').hidden)closeOverlay('searchOverlay');void selectTitle(item)});return button}
function renderRails(){const list=[['TRENDING NOW','Discover what everyone is watching',catalog.trending],['POPULAR MOVIES','Your next cinematic obsession',catalog.movies],['SERIES WORTH STARTING','One more episode',catalog.series],['ANIMATION & BEYOND','Step into another universe',catalog.anime]];const rails=$('rails');rails.replaceChildren();for(const [name,desc,items] of list){if(!items.length)continue;const section=document.createElement('section');section.className='rail';const head=document.createElement('div');head.className='rail-head';head.innerHTML=`<div><h3 class="rail-title">${escapeHTML(name)}</h3><span class="rail-description">${escapeHTML(desc)}</span></div><div class="rail-arrows"><button class="rail-arrow prev" aria-label="Scroll left">${icon('chevron')}</button><button class="rail-arrow next" aria-label="Scroll right">${icon('chevron')}</button></div>`;const track=document.createElement('div');track.className='rail-track';items.forEach(item=>track.append(poster(item,true)));head.querySelector('.prev').addEventListener('click',()=>track.scrollBy({left:-track.clientWidth*.7,behavior:'smooth'}));head.querySelector('.next').addEventListener('click',()=>track.scrollBy({left:track.clientWidth*.7,behavior:'smooth'}));section.append(head,track);rails.append(section)}}
const catalogDescriptions={movies:['FEATURE FILMS','Movies','Stories made for the big screen.'],series:['YOUR NEXT BINGE','TV Series','Find your next favourite series.'],anime:['ANIMATED UNIVERSES','Anime','Discover animated worlds and characters.'],list:['YOUR COLLECTION','My List','Stories saved just for you.'],trending:['THE HOTTEST PICKS','Trending','Discover what the world is watching.'],new:['JUST ARRIVED','New Releases','Recently released titles.'],foryou:['DISCOVER MORE','For You','Explore our curated picks.'],collections:['CURATED UNIVERSES','Collections','Explore stories across genres.'],genres:['FIND YOUR MOOD','Genres','Browse by what you love.']};
function renderCatalog(){const [eyebrow,title,desc]=catalogDescriptions[page]||catalogDescriptions.movies;$('catalogEyebrow').textContent=eyebrow;$('catalogTitle').textContent=title;$('catalogDesc').textContent=desc;let items=page==='list'?[...saved.values()]:page==='movies'?catalog.movies:page==='series'?catalog.series:page==='anime'?catalog.anime:page==='trending'?catalog.trending:page==='new'?[...catalog.movies,...catalog.series].filter(x=>Number(x.year)>=new Date().getFullYear()-1):[...catalog.trending,...catalog.movies,...catalog.series];items=[...new Map(items.map(x=>[x.id,x])).values()];const genre=$('genreFilter').value;const year=$('yearFilter').value;if(genre)items=items.filter(x=>x.genreIds?.includes(Number(genre)));if(year)items=items.filter(x=>x.year===year);const sort=$('sortFilter').value;if(sort==='rating')items.sort((a,b)=>Number(b.rating)-Number(a.rating));else if(sort==='new')items.sort((a,b)=>b.year.localeCompare(a.year));else if(sort==='az')items.sort((a,b)=>a.title.localeCompare(b.title));const host=$('catalogGrid');host.replaceChildren();if(!items.length){host.innerHTML='<div class="empty-state">No matching titles yet. Try a different filter or category.</div>';return}items.forEach(item=>host.append(poster(item)))}
function syncView(){
  document.body.classList.toggle('is-detail-page',detailMode);
  const home=page==='home';
  $('heroSection').hidden=!home&&!detailMode;
  $('featurePanel').hidden=!detailMode;
  $('detailBack').hidden=!detailMode;
  $('discoverView').hidden=!home||detailMode;
  $('catalogView').hidden=home||detailMode;
  document.querySelectorAll('[data-page]').forEach(b=>{
    const yes=b.dataset.page===page;
    b.classList.toggle('is-active',yes);
    if(yes)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  });
}
function navigate(next){
  page=next;
  detailMode=false;
  ++detailToken; ++episodeRequestVersion;
  syncView();
  $('filters').hidden=next==='list';
  if(next!=='home')renderCatalog();
  $('sidebar').classList.remove('mobile-open');
  $('topnav')?.classList.remove('mobile-open');
  if(location.hash) history.replaceState(null,'',location.pathname+location.search);
  window.scrollTo({top:0,behavior:'smooth'});
}
function heroTitleHTML(title){const parts=title.split(/\s+/);const half=Math.max(1,Math.ceil(parts.length/2));return escapeHTML(parts.slice(0,half).join(' '))+(parts.length>1?`<br><em>${escapeHTML(parts.slice(half).join(' '))}</em>`:'')}
function displayHero(item){featured=item;currentDetail=item.id;$('heroBackdrop').src=safeImage(item.backdrop||item.image);$('heroBackdrop').alt=`Background for ${item.title}`;errorImage($('heroBackdrop'));$('heroPoster').src=safeImage(item.image);$('heroPoster').alt=`Poster for ${item.title}`;errorImage($('heroPoster'));$('detailTitle').innerHTML=heroTitleHTML(item.title);$('heroEyebrow').textContent=`✦  A ZORVI ${item.type.toUpperCase()}`;$('heroTagline').textContent=item.type==='Movie'?'EVERY STORY BEGINS SOMEWHERE.':'THE NEXT EPISODE STARTS HERE.';$('heroMeta').innerHTML=`<span class="score">${icon('star')} ${escapeHTML(item.rating)}</span><span class="meta-divider">|</span><span>${escapeHTML(item.year)}</span><span class="meta-divider">|</span><span>${escapeHTML(item.duration)}</span><span class="meta-divider">|</span><span>${escapeHTML(item.type)}</span>`;$('heroGenres').replaceChildren();for(const genre of item.genres.split(',').filter(Boolean).slice(0,4)){const span=document.createElement('span');span.textContent=genre.trim();$('heroGenres').append(span)}$('heroDescription').textContent=item.description;$('heroCounter').textContent=item.type==='Movie'?'FEATURED FILM':'FEATURED SERIES';updateSaves()}
async function selectTitle(item,scroll=true,showDetails=true){
  if(!item)return;
  detailMode=showDetails;
  if(showDetails)page='home';
  syncView();
  displayHero(item);
  if(!showDetails){++detailToken;currentDetails=null;return;}
currentDetails=null;currentSeason=1;currentEpisode=1;currentTab=item.type==='Movie'?'overview':'episodes';renderTabs();$('detailTabBody').innerHTML='<div class="load-skeleton">Loading details and episodes…</div>';if(scroll)window.scrollTo({top:0,behavior:'smooth'});const ticket=++detailToken;const [media,id]=item.id.split('-');try{const detail=await api(`/api/media/${media}/${id}`);if(ticket!==detailToken)return;currentDetails=detail;if(detail.runtime)featured.duration=`${Math.floor(detail.runtime/60)}h ${detail.runtime%60}m`;else if(detail.number_of_seasons)featured.duration=`${detail.number_of_seasons} Seasons`;displayHero(featured);if(item.type!=='Movie'){const regular=detail.seasons?.find(s=>s.season_number>0);currentSeason=regular?.season_number||1}renderTabs();await renderTab()}catch(error){if(ticket!==detailToken)return;console.warn('Details endpoint not available:',error.message);$('detailTabBody').innerHTML='<p class="panel-intro">'+escapeHTML(item.description)+'</p><p class="muted">Additional details and episode lists need the included TMDB detail-route extension installed on your server.</p>'}}
function renderTabs(){const isMovie=featured?.type==='Movie';const tabs=isMovie?[['overview','Overview','info'],['cast','Cast & Crew','user'],['trailers','Trailers','play'],['similar','Similar Movies','layers']]:[['episodes','Episodes','film'],['overview','About','info'],['cast','Cast & Crew','user'],['similar','Similar Shows','layers'],['trailers','Trailers','play']];const host=$('detailTabs');host.replaceChildren();for(const [id,label,ico] of tabs){const button=document.createElement('button');button.className='panel-tab';button.setAttribute('role','tab');button.setAttribute('aria-selected',String(currentTab===id));button.innerHTML=icon(ico)+escapeHTML(label);button.addEventListener('click',()=>{currentTab=id;renderTabs();void renderTab()});host.append(button)}}
function renderTextPanel(title,body){const host=$('detailTabBody');host.replaceChildren();const header=document.createElement('div');header.className='panel-heading';const h=document.createElement('h3');h.textContent=title;header.append(h);host.append(header);const text=document.createElement('p');text.className='panel-intro';text.textContent=body;host.append(text)}
async function renderTab(){const item=featured;if(!item)return;const host=$('detailTabBody');if(!currentDetails){renderTextPanel('About this title',item.description);return}const token=detailToken,media=item.id.startsWith('tv-')?'tv':'movie',id=item.id.split('-')[1];if(currentTab==='overview'){renderTextPanel('THE STORY',currentDetails.overview||item.description);const extra=document.createElement('p');extra.className='muted';extra.textContent=[currentDetails.status,currentDetails.original_language?`Original language: ${currentDetails.original_language.toUpperCase()}`:'',currentDetails.tagline].filter(Boolean).join('  ·  ');host.append(extra);return}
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
  host.replaceChildren(row,heading,list,foot);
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
        card.setAttribute('aria-label',`Watch season ${season} episode ${number}: ${ep.name || 'Episode '+number}`);
        const image=safeImage(imageURL(ep.still_path,'w780'));
        const synopsis=String(ep.overview||'Episode details are not yet available.');
        const shortSynopsis=synopsis.length>175?synopsis.slice(0,172)+'…':synopsis;
        card.innerHTML=`<span class="episode-thumb"><img loading="lazy" src="${escapeHTML(image)}" alt=""><span class="episode-play">${icon('play')}</span></span>`+
          `<span class="episode-info"><span class="episode-kicker">S${season} · E${number}</span>`+
          `<strong class="episode-label">${escapeHTML(ep.name||'Episode '+number)}</strong>`+
          `<span class="episode-synopsis">${escapeHTML(shortSynopsis)}</span>`+
          `<span class="episode-sub">${ep.runtime?Number(ep.runtime)+' min':'Runtime unavailable'}`+
          `${ep.air_date?'  ·  '+escapeHTML(ep.air_date):''}</span></span>`;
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
if(currentTab==='similar'){const list=currentDetails.similar?.results||[];host.innerHTML='<div class="panel-heading"><h3>MORE LIKE THIS</h3></div>';const wrap=document.createElement('div');wrap.className='media-scroller';list.map(raw=>normalize(raw,media==='movie'?'movies':'series')).filter(Boolean).slice(0,15).forEach(entry=>{const button=document.createElement('button');button.className='mini-poster';button.innerHTML=`<img src="${escapeHTML(safeImage(entry.image))}" alt=""><span>${escapeHTML(entry.title)}</span>`;errorImage(button.querySelector('img'));button.addEventListener('click',()=>void selectTitle(entry));wrap.append(button)});host.append(wrap);if(!wrap.childNodes.length)wrap.textContent='No recommendations available.';return}
if(currentTab==='trailers'){const list=(currentDetails.videos?.results||[]).filter(video=>video.site==='YouTube'&&/^[A-Za-z0-9_-]{11}$/.test(video.key)&&['Trailer','Teaser'].includes(video.type));host.innerHTML='<div class="panel-heading"><h3>OFFICIAL TRAILERS</h3></div>';if(!list.length){host.innerHTML+='<p class="muted">No trailer listed for this title.</p>';return}const wrap=document.createElement('div');wrap.className='media-scroller';list.slice(0,8).forEach(video=>{const btn=document.createElement('button');btn.className='btn btn-glass';btn.textContent=video.name||'Watch trailer';btn.addEventListener('click',()=>window.open(`https://www.youtube.com/watch?v=${video.key}`,'_blank','noopener,noreferrer'));wrap.append(btn)});host.append(wrap)} }
function openPlayerForEpisode(season,episode){if(!featured)return;currentDetail=featured.id;const watch=$('detailWatch');watch.click();queueMicrotask(()=>{const controls=document.querySelector('.zpv-overlay .zpv-episode');if(!controls)return;const s=controls.querySelector('[data-episode="season"]'),e=controls.querySelector('[data-episode="episode"]');if(s&&e){s.value=String(season);e.value=String(episode);e.dispatchEvent(new Event('change',{bubbles:true}))}})}
function openSearch(){returnFocus=document.activeElement;$('searchOverlay').hidden=false;document.body.classList.add('modal-open');$('searchInput').value='';renderSearch(catalog.trending.slice(0,10),'Trending titles');$('searchInput').focus()}
function renderSearch(items,message){$('searchSummary').textContent=message;const host=$('searchResults');host.replaceChildren();if(!items.length){host.innerHTML='<div class="empty-state">No results found. Try a different title.</div>';return}items.forEach(item=>host.append(poster(item)))}
function searchTitles(term){clearTimeout(searchTimer);const token=++searchToken;const query=term.trim();if(!query){renderSearch(catalog.trending.slice(0,10),'Trending titles');return}$('searchSummary').textContent='Searching…';searchTimer=setTimeout(async()=>{try{const data=await api(`/api/search?q=${encodeURIComponent(query)}`);if(token!==searchToken)return;const items=[...new Map((data.results||[]).map(raw=>normalize(raw,'trending')).filter(Boolean).map(item=>[item.id,item])).values()];renderSearch(items,`${items.length} result${items.length===1?'':'s'} for “${query}”`)}catch(e){if(token!==searchToken)return;renderSearch([],`Search unavailable: ${e.message}`)}},320)}
function closeOverlay(id){$(id).hidden=true;if($('searchOverlay').hidden&&$('accountOverlay').hidden)document.body.classList.remove('modal-open');if(returnFocus?.isConnected)returnFocus.focus()}
function updateAccountView(){const logged=Boolean(currentUser);$('accountGuest').hidden=logged;$('accountSignedIn').hidden=!logged;$('accountEmail').textContent=currentUser?.email||'';$('openAccount').title=logged?currentUser.email:'Sign in';$('accountHeading').textContent=logged?'Your Zorvi account':'Welcome back.'}
function openAccount(){returnFocus=document.activeElement;updateAccountView();$('accountOverlay').hidden=false;document.body.classList.add('modal-open');(currentUser?$('logoutButton'):$('emailInput')).focus()}
function switchLogin(mode){loginMode=mode;const login=mode==='login';$('tabLogin').setAttribute('aria-selected',String(login));$('tabRegister').setAttribute('aria-selected',String(!login));$('accountSubmit').textContent=login?'Sign in':'Create account';$('passwordInput').setAttribute('autocomplete',login?'current-password':'new-password');$('accountStatus').textContent=''}
async function submitLogin(event){event.preventDefault();if(accountBusy)return;const email=$('emailInput').value.trim(),password=$('passwordInput').value;accountBusy=true;$('accountSubmit').disabled=true;$('accountStatus').textContent='Connecting…';try{const data=await api(`/api/auth/${loginMode}`,{method:'POST',body:JSON.stringify({email,password})});if(!data.user?.email)throw new Error('Unexpected account response');currentUser=data.user;await syncWatchlist();authReady=true;updateAccountView();$('passwordInput').value='';$('accountStatus').textContent='';closeOverlay('accountOverlay');notify(loginMode==='login'?'Signed in successfully':'Account created successfully')}catch(e){$('accountStatus').textContent=e.message}finally{accountBusy=false;$('accountSubmit').disabled=false}}
async function logout(){if(accountBusy)return;accountBusy=true;try{await api('/api/auth/logout',{method:'POST'});currentUser=null;saved.clear();guestSaved().forEach(i=>saved.set(i.id,i));updateSaves();updateAccountView();closeOverlay('accountOverlay');notify('Signed out')}catch(e){$('accountStatus').textContent=e.message}finally{accountBusy=false}}
async function initSession(){try{const result=await api('/api/auth/me');if(result.user?.email){currentUser=result.user;await syncWatchlist()}else{currentUser=null;saved.clear();guestSaved().forEach(i=>saved.set(i.id,i))}authReady=true;updateAccountView();updateSaves()}catch(e){authReady=false;notify('Account connection unavailable. Check your local server.');console.warn(e)}}
async function loadCatalog(){const names=['trending','movies','series','anime'];const results=await Promise.allSettled(names.map(async name=>{const json=await api(`/api/${name}`);return (json.results||[]).map(raw=>normalize(raw,name)).filter(Boolean)}));let count=0;results.forEach((result,i)=>{if(result.status==='fulfilled'){catalog[names[i]]=result.value;count++}else console.warn('Catalog',names[i],result.reason)});if(count){renderRails();const featuredCandidates=[...catalog.trending,...catalog.movies]
  .filter(x=>x.type==='Movie' && x.backdrop && x.image && ![10767,10764,10763].some(g=>x.genreIds?.includes(g)) && Number(x.rating)>=6.5);
const first=featuredCandidates[0] || catalog.movies.find(x=>x.backdrop&&x.image) || catalog.trending.find(x=>x.backdrop&&x.image) || catalog.trending[0];if(first)void selectTitle(first,false,false);const hash=decodeURIComponent(location.hash.slice(1));if(isValidId(hash)){const known=byId.get(hash);if(known)void selectTitle(known,false);else{const [kind,id]=hash.split('-');void api(`/api/media/${kind}/${id}`).then(raw=>{const item=normalize(raw,kind==='movie'?'movies':'series');if(item)void selectTitle(item,false)}).catch(()=>{})}}if(page!=='home')renderCatalog()}else{$('rails').innerHTML='<div class="empty-state">Unable to load the catalog. Check your Zorvi server and refresh.</div>'}}
function populateYears(){const select=$('yearFilter');const current=new Date().getFullYear();for(let y=current;y>=1970;y--){const opt=document.createElement('option');opt.value=String(y);opt.textContent=String(y);select.append(opt)}}
function wire(){document.querySelectorAll('[data-page]').forEach(button=>button.addEventListener('click',()=>navigate(button.dataset.page)));document.querySelectorAll('[data-genre]').forEach(button=>button.addEventListener('click',()=>{$('genreFilter').value=button.dataset.genre;navigate('movies')}));$('genreFilter').addEventListener('change',renderCatalog);$('yearFilter').addEventListener('change',renderCatalog);$('sortFilter').addEventListener('change',renderCatalog);$('openSearch').addEventListener('click',openSearch);$('searchInput').addEventListener('input',e=>searchTitles(e.target.value));$('openAccount').addEventListener('click',openAccount);$('accountForm').addEventListener('submit',e=>void submitLogin(e));$('tabLogin').addEventListener('click',()=>switchLogin('login'));$('tabRegister').addEventListener('click',()=>switchLogin('register'));$('logoutButton').addEventListener('click',()=>void logout());$('heroSave').addEventListener('click',()=>void toggleSaved());$('heroExplore').addEventListener('click',()=>{if(featured)void selectTitle(featured,true,true)});$('heroPosterButton').addEventListener('click',()=>{if(featured)void selectTitle(featured,true,true)});$('detailBack').addEventListener('click',()=>navigate('home'));$('shareButton').addEventListener('click',async()=>{const url=location.href.split('#')[0]+(featured?`#${featured.id}`:'');try{await navigator.clipboard.writeText(url);notify('Link copied')}catch{notify('Share this page: '+url)}});$('trailerButton').addEventListener('click',async()=>{if(!featured)return;if(!detailMode)await selectTitle(featured,true,true);currentTab='trailers';renderTabs();void renderTab();$('featurePanel').scrollIntoView({behavior:'smooth'})});$('detailWatch').addEventListener('click',()=>{if(!document.querySelector('.zpv-overlay')) notify('Choose a playback source in the Zorvi player when it opens.');});$('notifications').addEventListener('click',()=>notify('You are all caught up.'));$('openMobileMenu').addEventListener('click',()=>{const open=$('topnav').classList.toggle('mobile-open');$('openMobileMenu').setAttribute('aria-expanded',String(open))});document.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',()=>{if(el.dataset.close==='search'){searchToken++;clearTimeout(searchTimer)}closeOverlay(el.dataset.close==='search'?'searchOverlay':'accountOverlay')}));document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('accountOverlay').hidden)closeOverlay('accountOverlay');else if(!$('searchOverlay').hidden)closeOverlay('searchOverlay')}if(e.key==='/'&&$('searchOverlay').hidden&&$('accountOverlay').hidden&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)){e.preventDefault();openSearch()}if(['ArrowLeft','ArrowRight'].includes(e.key)){const track=document.activeElement?.closest?.('.rail-track,.episode-list');if(track){const buttons=[...track.querySelectorAll('button')];const idx=buttons.indexOf(document.activeElement),next=buttons[idx+(e.key==='ArrowRight'?1:-1)];if(next){e.preventDefault();next.focus();next.scrollIntoView({block:'nearest',inline:'nearest'})}}}});window.addEventListener('popstate',()=>{});}
function boot(){populateYears();syncView();wire();guestSaved().forEach(i=>saved.set(i.id,i));updateSaves();void initSession();void loadCatalog()}
boot();
