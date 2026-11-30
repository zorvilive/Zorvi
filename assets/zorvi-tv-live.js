'use strict';
/* Dedicated Fire TV Live TV: remote-first UI and existing authenticated live-stream API.
 * Uses no movie player callbacks, and does not modify Android native code.
 */
(() => {
  const $ = id => document.getElementById(id);
  const countryKey = 'zorvi:tv:live-country-v1';
  const favoritesKey = 'zorvi:tv:live-favourites-v1';
  const state = {
    country: '', countryName: '', category: '', q: '', favoritesOnly: false,
    countries: [], categories: [], categoryCounts: {}, rows: [],
    page: 0, hasMore: false, count: 0, selected: null, sources: [], sourceIndex: -1,
    listJob: 0, sourceJob: 0, hls: null, activeType: '', modal: '', modalFocus: null,
    playing: false, busy: false, favorites: [], lastRowId: '', lastFocus: null
  };
  let playbackStartTimer=0;
  const app = $('zflApp');
  if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){
    const paint=()=>{let value='zorvi';try{const saved=localStorage.getItem('zorvi:browse-style:v1');if(['netflix','prime'].includes(saved))value=saved;}catch{}document.documentElement.dataset.tvExperience=value;};
    paint();window.addEventListener('storage',e=>{if(e.key==='zorvi:browse-style:v1'||e.key===null)paint();});
  }
  const sportsTvHost=host=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(host||'').toLowerCase());
  const sportsPreview=sportsTvHost(location.hostname);
  const sports={enabled:false,filter:'',league:'',mode:'all',query:'',events:[],busy:false,job:0,timer:0,signature:'',member:false};
  let fullscreenTimer = 0;
  let sportPickerJob=0;
  let sportPickerLoading=false;
  let sportPickerError=false;
  let fullscreenRestoreFocus = null;
  let fullscreenControlsFocus = null;
  let stableSportsSize = null;
  // Give the sports embed a TV-sized layout viewport from its first paint.
  // Scale the whole frame to fit, without cropping or changing its document size.
  let sportsTvFrameSize=null;
  function fitSportsTvFrame(){
    if(!sportsTvFrameSize)return;
    const stage=$('zflStage');
    const scale=Math.min(stage.clientWidth/sportsTvFrameSize.width,stage.clientHeight/sportsTvFrameSize.height);
    if(Number.isFinite(scale)&&scale>0)app.style.setProperty('--zfl-tv-frame-scale',String(scale));
  }
  function releaseSportsTvFrame(){
    sportsTvFrameSize=null;
    app.classList.remove('zfl-tv-sized-embed');
    for(const p of ['--zfl-tv-frame-width','--zfl-tv-frame-height','--zfl-tv-frame-scale'])app.style.removeProperty(p);
  }
  function prepareSportsTvFrame(){
    if(!sportsTvHost(location.hostname))return;
    const width=Math.max(1280,Math.ceil(window.innerWidth||1280),Math.ceil((window.innerHeight||720)*16/9));
    sportsTvFrameSize={width,height:Math.round(width*9/16)};
    app.style.setProperty('--zfl-tv-frame-width',width+'px');
    app.style.setProperty('--zfl-tv-frame-height',sportsTvFrameSize.height+'px');
    app.classList.add('zfl-tv-sized-embed');
    fitSportsTvFrame();
  }
  if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(fitSportsTvFrame);observer.observe($('zflStage'));}
  window.addEventListener('resize',fitSportsTvFrame);
  let fullscreenKeyUntil = 0;
  const stableSportsPreview=()=>sportsTvHost(location.hostname)&&state.selected?.sportsEvent===true&&!$('zflEmbedHost').hidden;
  function fitStableSportsFrame(){
    if(!stableSportsSize)return;
    const stage=$('zflStage');
    const scale=Math.min(stage.clientWidth/stableSportsSize.width,stage.clientHeight/stableSportsSize.height);
    if(Number.isFinite(scale)&&scale>0)app.style.setProperty('--zfl-sports-scale',String(scale));
  }
  function releaseStableSportsFrame(){
    stableSportsSize=null;app.classList.remove('zfl-stable-sports');
    for(const prop of ['--zfl-sports-width','--zfl-sports-height','--zfl-sports-scale'])app.style.removeProperty(prop);
  }
  window.addEventListener('resize',fitStableSportsFrame);
  const fullscreenVisible = () => app.classList.contains('zfl-fullscreen');
  function clearFullscreenTimer() { clearTimeout(fullscreenTimer); fullscreenTimer = 0; }
  function showFullscreenControls({focusControl=false}={}) {
    if (!fullscreenVisible()) return;
    app.classList.remove('zfl-controls-idle');
    if (focusControl) {
      const target = fullscreenControlsFocus?.isConnected && !fullscreenControlsFocus.disabled && !fullscreenControlsFocus.hidden
        ? fullscreenControlsFocus : (!$('zflPlay').disabled ? $('zflPlay') : (!$('zflSources').disabled ? $('zflSources') : $('zflExitFullscreen')));
      focus(target);
    }
    clearFullscreenTimer();
    if (!state.modal && !document.hidden) fullscreenTimer = setTimeout(hideFullscreenControls, 5000);
  }
  function hideFullscreenControls() {
    if (!fullscreenVisible() || state.modal || document.hidden) return;
    const focused=document.activeElement;
    if (focused && $('zflControls').contains(focused)) fullscreenControlsFocus=focused;
    app.classList.add('zfl-controls-idle');
    // Return focus to the stage before controls become non-interactive.
    try { $('zflStage').focus({preventScroll:true}); } catch (_) {}
  }
  function enterFullscreen() {
    if (fullscreenVisible() || !state.selected || ($('zflVideo').hidden && $('zflEmbedHost').hidden)) return;
    fullscreenRestoreFocus = document.activeElement;
    fullscreenControlsFocus = $('zflExitFullscreen');
    if(stableSportsPreview()){
      const host=$('zflEmbedHost');const width=host.clientWidth,height=host.clientHeight;
      if(!sportsTvFrameSize&&width>0&&height>0){
        stableSportsSize={width,height};
        app.style.setProperty('--zfl-sports-width',width+'px');app.style.setProperty('--zfl-sports-height',height+'px');
        app.classList.add('zfl-stable-sports');
      }
      fullscreenKeyUntil=Date.now()+350;
    }
    app.classList.add('zfl-fullscreen');
    fitStableSportsFrame();fitSportsTvFrame();
    $('zflFullscreen').hidden=true;
    $('zflExitFullscreen').hidden=false;
    $('zflFullscreen').setAttribute('aria-pressed','true');
    showFullscreenControls({focusControl:true});
  }
  function exitFullscreen({restoreFocus=true}={}) {
    if (!fullscreenVisible()) return false;
    clearFullscreenTimer();
    app.classList.remove('zfl-fullscreen','zfl-controls-idle');
    releaseStableSportsFrame();fitSportsTvFrame();fullscreenKeyUntil=0;
    $('zflExitFullscreen').hidden=true;
    $('zflFullscreen').hidden=false;
    $('zflFullscreen').setAttribute('aria-pressed','false');
    if (restoreFocus) focus(fullscreenRestoreFocus?.isConnected && !fullscreenRestoreFocus.disabled
      ? fullscreenRestoreFocus : $('zflFullscreen'));
    fullscreenRestoreFocus=null;
    return true;
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearFullscreenTimer();
    else if (fullscreenVisible() && !state.modal) showFullscreenControls();
  });
  const fallback = name => (String(name || 'TV').trim().split(/\s+/).map(s => s[0] || '').slice(0,2).join('').toUpperCase() || 'TV');
  const https = value => { try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password ? u.href : ''; } catch { return ''; } };
  const safeText = value => String(value == null ? '' : value).slice(0,300);
  const button = (label, onClick, pressed=false) => {
    const b = document.createElement('button');b.type='button';b.textContent=label;
    b.dataset.zone='modal'; b.setAttribute('aria-pressed',String(Boolean(pressed)));
    b.addEventListener('click',onClick);return b;
  };
  const focus = el => {
    if (!el || el.disabled || !el.isConnected || el.closest('[hidden]')) return;
    try {el.focus({preventScroll:true});el.scrollIntoView({block:'nearest',inline:'nearest'});}catch{}
  };
  function readFavorites() {
    try { const raw=JSON.parse(localStorage.getItem(favoritesKey)||'[]');return Array.isArray(raw)?raw.slice(0,400).filter(x=>x && typeof x.id==='string' && typeof x.country==='string'):[]; }
    catch {return []}
  }
  state.favorites=readFavorites();
  const favKey = row => row.country+'|'+row.id;
  const hasFav = row => Boolean(row && state.favorites.some(x=>favKey(x)===favKey(row)));
  function saveFavorites() { try {localStorage.setItem(favoritesKey,JSON.stringify(state.favorites.slice(0,400)));}catch{} }
  function updateFavButton() {
    $('zflFavorite').disabled=!state.selected||sports.enabled;
    $('zflFavorite').textContent=hasFav(state.selected)?'★ Saved':'☆ Save';
  }
  function toggleFavorite() {
    if(!state.selected||sports.enabled)return;
    const i=state.favorites.findIndex(x=>favKey(x)===favKey(state.selected));
    if(i>=0)state.favorites.splice(i,1);
    else state.favorites.unshift({...state.selected,guide:[],description:safeText(state.selected.description)});
    saveFavorites();updateFavButton();
    if(state.favoritesOnly)drawFavoriteRows();else refreshFavoriteMarks();
    status(i>=0?'Removed channel from favourites.':'Channel saved to your TV favourites.');
  }
  const status = message => { $('zflStatus').textContent=message; };
  function footer(message) {$('zflFooterState').textContent=message;}
  function countryLabel(code) {return state.countries.find(x=>x.code===code)?.name || code || 'Choose country';}
  function logo(parent,row,klass) {
    parent.replaceChildren(); parent.textContent=fallback(row?.name);
    parent.className=klass;
    const url=https(row?.logo);
    if(!url)return;
    const img=document.createElement('img');img.src=url;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';
    img.addEventListener('load',()=>{if(img.isConnected)parent.replaceChildren(img)},{once:true});
    img.addEventListener('error',()=>{img.remove();parent.textContent=fallback(row?.name)},{once:true});
    // Insert immediately for a visible logo while it loads; fallback on error.
    parent.replaceChildren(img);
  }
  function displayInfo(row) {
    if(!row)return;
    $('zflSelectedTitle').textContent=row.name;
    $('zflSelectedMeta').textContent=row.sportsEvent?[row.category,row.league,row.event.status==='live'?'LIVE':eventTime(row.event.start)].filter(Boolean).join(' · '):[row.browseCategory||row.category||'Live TV',countryLabel(row.country),...(row.providers||[]).slice(0,2)].join(' · ');
    $('zflDescription').textContent=row.description||'Choose a source to watch this channel.';
    logo($('zflPreviewLogo'),row,'zfl-logo');
  }
  function isCurrent(row) {return Boolean(state.selected && favKey(state.selected)===favKey(row));}
  function channelRow(row) {
    const b=document.createElement('button');b.type='button';b.dataset.zone='list';b.className='zfl-channel';b.dataset.channelId=row.id;
    b.setAttribute('role','option');b.setAttribute('aria-selected',String(isCurrent(row)));
    b.setAttribute('aria-label','Watch '+row.name + (row.is247?' 24/7':'') + (hasFav(row)?' favourite':''));
    const box=document.createElement('span');logo(box,row,'zfl-channel-image');b.append(box);
    const text=document.createElement('span');text.className='zfl-channel-text';
    const title=document.createElement('strong');title.textContent=row.name;text.append(title);
    const small=document.createElement('small');small.textContent=[row.browseCategory||row.category||'Live TV',hasFav(row)?'★ Favourite':''].filter(Boolean).join(' · ');text.append(small);b.append(text);
    if(row.is247){const badge=document.createElement('span');badge.className='zfl-247';badge.textContent='24/7';b.append(badge)}
    b.addEventListener('focus',()=>{state.lastRowId=row.id;if(!state.selected || isCurrent(row))displayInfo(row)});
    b.addEventListener('click',()=>{void selectChannel(row)});
    return b;
  }
  function emptyList(message){const p=document.createElement('p');p.className='zfl-loading';p.textContent=message;$('zflList').replaceChildren(p);}
  function refreshFavoriteMarks() {
    for(const item of $('zflList').querySelectorAll('.zfl-channel')){
      const row=state.rows.find(x=>x.id===item.dataset.channelId);
      if(!row)continue;
      const small=item.querySelector('small');if(small)small.textContent=[row.browseCategory||row.category||'Live TV',hasFav(row)?'★ Favourite':''].filter(Boolean).join(' · ');
    }
  }
  function showCount() {$('zflCount').textContent=state.favoritesOnly?state.rows.length+' saved':state.count+' channels';}
  function drawRows({append=false,autoFocus=false}={}) {
    const wrap=$('zflList');
    if(!append)wrap.replaceChildren();
    const from=append?Math.max(0,wrap.querySelectorAll('.zfl-channel').length):0;
    for(const row of state.rows.slice(from))wrap.append(channelRow(row));
    if(!state.rows.length)emptyList(state.favoritesOnly?'No saved channels in this country. Choose any channel, then select ☆ Save.':'No channels matched. Try another category or search.');
    $('zflLoadMore').hidden=state.favoritesOnly || !state.hasMore;
    showCount();
    if(autoFocus)focus(wrap.querySelector('.zfl-channel')||$('zflLoadMore'));
  }
  function drawFavoriteRows(){
    state.rows=state.favorites.filter(x=>x.country===state.country).sort((a,b)=>a.name.localeCompare(b.name));
    state.count=state.rows.length;state.hasMore=false;drawRows({autoFocus:true});
  }
  async function json(url,signal) {
    const response=await fetch(url,{credentials:'same-origin',cache:'no-store',signal});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){const error=new Error(data.error||('Unable to load Live TV ('+response.status+').'));error.status=response.status;throw error}
    return data;
  }
  function signedOut(error){
    if(error?.status===401){status('Please connect your free Zorvi account on the TV Home screen.');footer('Account sign-in required for Live TV.');return true}
    return false;
  }
  async function loadChannels(append=false) {
    if(sports.enabled)return refreshSports();
    if(!state.country)return;
    if(state.favoritesOnly){drawFavoriteRows();return;}
    const request=++state.listJob;
    const page=append?state.page+1:1;
    $('zflLoadMore').disabled=true;
    if(!append) {emptyList('Loading '+countryLabel(state.country)+' channels…');footer('Loading channel directory…');}
    const params=new URLSearchParams({country:state.country,page:String(page)});
    if(state.category)params.set('category',state.category);
    if(state.q)params.set('q',state.q);
    try{
      const data=await json('/api/web-live/channels?'+params);
      if(request!==state.listJob)return;
      const rows=Array.isArray(data.channels)?data.channels:[];
      state.page=page;state.count=data.count||0;state.hasMore=Boolean(data.hasMore);
      state.categories=Array.isArray(data.categories)?data.categories:[];
      state.categoryCounts=data.categoryCounts||{};
      state.rows=append?[...state.rows,...rows]:rows;
      drawRows({append});
      footer((data.stale?'Some channel listings are cached. ':'')+'Use OK on a channel to watch. Select Sources to switch servers.');
    }catch(error){if(request!==state.listJob)return;if(signedOut(error))return;
      if(!append)emptyList(error.message||'Could not load channels.');footer('Directory unavailable. Choose another country or try again.');
    }finally{if(request===state.listJob)$('zflLoadMore').disabled=false}
  }
  function closeModal({restore=true}={}) {
    const previous=state.modalFocus;
    if(state.modal==='sportPicker'){++sportPickerJob;sportPickerLoading=false;$('zflSportsToggle')?.setAttribute('aria-expanded','false');}
    state.modal='';state.modalFocus=null;$('zflDialog').hidden=true;
    $('zflDialog').classList.remove('zfl-sport-picker');
    $('zflApp').inert=false;
    $('zflDialogOptions').replaceChildren();$('zflKeyboard').replaceChildren();
    $('zflSearchPanel').hidden=true;
    if(restore)focus(previous||$('zflCountry'));
    if (fullscreenVisible()) showFullscreenControls();
  }
  function openModal(type,trigger) {
    state.modal=type;state.modalFocus=trigger||document.activeElement;
    if (fullscreenVisible()) {clearFullscreenTimer();showFullscreenControls();clearFullscreenTimer();}
    $('zflDialog').hidden=false;$('zflApp').inert=true;
    $('zflDialog').classList.toggle('zfl-sport-picker',type==='sportPicker');
    if(type==='sportPicker'){
      const bounds=$('zflSportsToggle').getBoundingClientRect();
      $('zflDialog').style.setProperty('--zfl-picker-left',Math.max(12,Math.min(bounds.left,window.innerWidth-Math.min(460,window.innerWidth-24)-12))+'px');
      $('zflDialog').style.setProperty('--zfl-picker-top',Math.ceil(bounds.bottom+10)+'px');
      $('zflSportsToggle').setAttribute('aria-expanded','true');
    }
    $('zflSearchPanel').hidden=type!=='search';$('zflDialogOptions').replaceChildren();
    $('zflDialogEyebrow').textContent='ZORVI LIVE TV';
    const titles={country:'Where would you like to watch?',category:sports.enabled?'Choose sport or competition':'Choose a category',search:sports.enabled?'Search sports events':'Search Live TV',sources:'Change playback source',sportsStatus:'Show events',sportPicker:'Choose a sport'};
    $('zflDialogTitle').textContent=titles[type]||'Live TV';
    $('zflDialogSubtitle').textContent={country:'Choose once now. Change country anytime from the top bar.',category:sports.enabled?'Choose a sport, then a competition.':'Choose a genre or a 24/7 entertainment channel.',search:'Type with your remote or a connected keyboard.',sources:'Source selection stays available while watching.',sportPicker:'Select a sport to see its live and upcoming events.'}[type]||'';
    if(type==='country')drawCountryMenu();
    if(type==='category'){if(sports.enabled)drawSportsMenu();else drawCategoryMenu();}
    if(type==='sportsStatus')drawSportsStatusMenu();
    if(type==='sportPicker')drawSportPicker();
    if(type==='search')drawSearchKeyboard();
    if(type==='sources')drawSourceMenu();
    const target=$('zflDialogOptions').querySelector('[aria-pressed=true]')||document.querySelector('#zflDialogOptions button')||(type==='search'?$('zflSearchInput'):$('zflModalClose'));
    focus(target);
    // Certain TV engines auto-focus the modal's first Close button after it becomes visible.
    // Reassert the intended first selectable item on the next rendered frame.
    requestAnimationFrame(()=>{if(state.modal===type && !document.hidden)focus(target)});
  }
  function drawCountryMenu() {
    const holder=$('zflDialogOptions');
    const promoted=['US','GB','CA','AU','IN','FR','DE','BR','JP'];
    const items=[...state.countries].sort((a,b)=>{
      const ai=promoted.indexOf(a.code),bi=promoted.indexOf(b.code);
      return (ai<0?999:ai)-(bi<0?999:bi)||a.name.localeCompare(b.name)
    });
    for(const country of items){
      holder.append(button((country.code==='ALL'?'🌐 ':'')+country.name,()=>{
        state.country=country.code;state.countryName=country.name;state.category='';state.q='';state.favoritesOnly=false;
        $('zflCountryName').textContent=country.name;
        $('zflCategoryName').textContent='All categories';$('zflFavorites').textContent='☆ Favourites';
        $('zflListHeading').textContent='Live channels';
        try{localStorage.setItem(countryKey,country.code)}catch{}
        resetPlayer();state.selected=null;state.sources=[];state.sourceIndex=-1;state.playing=false;
        $('zflPlay').disabled=true;$('zflSources').disabled=true;$('zflStop').disabled=true;updateFavButton();
        closeModal({restore:false});void loadChannels(false).then(()=>focus(document.querySelector('#zflList .zfl-channel')||$('zflCountry')));
      },country.code===state.country));
    }
  }
  function drawCategoryMenu() {
    const holder=$('zflDialogOptions');
    const categories=['',...state.categories];
    for(const value of [...new Set(categories)]){
      const title=value||'All categories';
      const count=value?state.categoryCounts[value]:null;
      holder.append(button((value==='24/7'?'♾ ':'')+title+(count!=null?' · '+count:''),()=>{
        state.category=value;state.q='';state.favoritesOnly=false;
        $('zflCategoryName').textContent=title;$('zflListHeading').textContent=title==='All categories'?'Live channels':title+' channels';
        $('zflFavorites').textContent='☆ Favourites';closeModal();void loadChannels(false).then(()=>focus(document.querySelector('#zflList .zfl-channel')));
      },value===state.category));
    }
  }
  function drawSearchKeyboard() {
    $('zflDialogOptions').replaceChildren();
    $('zflSearchInput').value=sports.enabled?sports.query:state.q;
    const board=$('zflKeyboard');board.replaceChildren();
    const insert=value=>{const input=$('zflSearchInput');input.value=(input.value+value).slice(0,80);focus(input)};
    for(const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') board.append(button(c,()=>insert(c)));
    const space=button('SPACE',()=>insert(' '));space.className='zfl-wide';board.append(space);
    const del=button('⌫ DELETE',()=>{$('zflSearchInput').value=$('zflSearchInput').value.slice(0,-1);focus($('zflSearchInput'))});del.className='zfl-wide';board.append(del);
    focus($('zflSearchInput'));
  }
  function drawSourceMenu() {
    const holder=$('zflDialogOptions');
    if(!state.sources.length){holder.append(button('No sources available — return to channels',()=>closeModal()));return}
    state.sources.forEach((src,i)=>{
      const direct=!['iframe','youtube'].includes(src.type);
      const name=state.selected?.sportsEvent?(src.label||src.provider||('Source '+(i+1))):(src.provider||src.label||('Source '+(i+1)));
      const kind=direct?'✓ Zorvi remote controls':'⚠ External player · limited controls';
      holder.append(button((i+1)+'. '+name+' — '+kind,()=>{
        closeModal({restore:false});void playSource(i);focus($('zflPlay').disabled?$('zflSources'):$('zflPlay'));
      },i===state.sourceIndex));
    });
  }
  function destroyVideo() {
    clearTimeout(playbackStartTimer);playbackStartTimer=0;
    state.sourceJob++;
    if(state.hls){try{state.hls.destroy()}catch{}state.hls=null}
    const video=$('zflVideo');try{video.pause()}catch{}video.removeAttribute('src');video.load();video.hidden=true;
    $('zflEmbedHost').replaceChildren();$('zflEmbedHost').hidden=true;releaseSportsTvFrame();
    $('zflEmpty').hidden=false;
    state.playing=false;state.activeType='';$('zflStreamType').hidden=true;
    $('zflPlay').disabled=true;$('zflStop').disabled=true;$('zflFullscreen').disabled=true;
  }
  function resetPlayer() {exitFullscreen({restoreFocus:false});destroyVideo();status('Choose a channel to watch.');$('zflEmpty').querySelector('h2').textContent='Choose a channel';}
  async function loadHls() {
    if(window.Hls)return window.Hls;
    if(!window.__zflHls){window.__zflHls=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/hls.js@1.6.15/dist/hls.min.js';
      script.onload=()=>window.Hls?resolve(window.Hls):reject(Error('HLS playback library missing'));
      script.onerror=()=>reject(Error('Cannot load HLS playback. Try another source.'));
      document.head.append(script);
    }).catch(e=>{window.__zflHls=null;throw e})}
    return window.__zflHls;
  }
  async function selectChannel(row) {
    exitFullscreen({restoreFocus:false});state.selected=row;state.sources=[];state.sourceIndex=-1;
    destroyVideo();displayInfo(row);updateFavButton();
    $('zflSources').disabled=true;$('zflFullscreen').disabled=true;status('Checking available sources for '+row.name+'…');
    for(const b of $('zflList').querySelectorAll('.zfl-channel'))b.setAttribute('aria-selected',String(b.dataset.channelId===row.id));
    const job=state.sourceJob,country=state.country;
    try{
      const data=await json('/api/web-live/channels/'+encodeURIComponent(country)+'/'+encodeURIComponent(row.id)+'/sources');
      if(job!==state.sourceJob || country!==state.country || !isCurrent(row))return;
      state.sources=Array.isArray(data.sources)?data.sources.filter(x=>https(x.url)&&['hls','mp4','webm','iframe','youtube'].includes(x.type)):[];
      if(!state.sources.length){status(data.providerUrl?'No remote-controllable source. Provider website cannot be controlled from Zorvi.':'No playable source available for this channel. Try another one.');focus($('zflFocusList'));return}
      $('zflSources').disabled=false;
      const direct=state.sources.findIndex(x=>!['iframe','youtube'].includes(x.type));
      if(direct<0){status('External-only channel: press Sources for provider playback (limited remote controls).');focus($('zflSources'));return}
      await playSource(direct);
      focus($('zflPlay'));
    }catch(error){if(job!==state.sourceJob)return;
      if(!signedOut(error))status(error.message||'Unable to load channel sources.');focus($('zflFocusList'));
    }
  }
  async function playSource(index) {
    const src=state.sources[index];if(!src)return;
    showFullscreenControls();
    destroyVideo();state.sourceIndex=index;$('zflSources').disabled=false;
    const job=state.sourceJob;const direct=!['iframe','youtube'].includes(src.type);
    $('zflFullscreen').disabled=false;state.activeType=src.type;
    $('zflStreamType').hidden=false;$('zflStreamType').textContent=direct?'LIVE · DIRECT':'EXTERNAL SOURCE';
    $('zflEmpty').hidden=true;
    if(!direct){
      const matchora=allowSportsFrame(src,state.selected,location.hostname);
      const host=$('zflEmbedHost');const iframe=document.createElement('iframe');iframe.src=https(src.url);
      iframe.title='External channel player';iframe.tabIndex=-1;iframe.referrerPolicy='strict-origin-when-cross-origin';
      iframe.setAttribute('allow','autoplay; fullscreen; encrypted-media; picture-in-picture');if(!matchora)iframe.setAttribute('sandbox','allow-forms allow-scripts allow-same-origin allow-presentation');
      iframe.allowFullscreen=true;host.hidden=false;if(matchora)prepareSportsTvFrame();host.append(iframe);
      $('zflPlay').disabled=!matchora;$('zflStop').disabled=false;
      if(matchora){$('zflPlay').textContent='↻ Restart';$('zflStreamType').textContent='SPORTS · EXTERNAL';status('Provider player opened. If it shows an expired domain or error, press Sources and choose another channel.');}
      else status('External player selected. Zorvi cannot control its Play/Pause or seek buttons. Sources and Back remain available.');
      return;
    }
    const video=$('zflVideo');video.hidden=false;video.controls=false;video.autoplay=false;video.playsInline=true;
    $('zflPlay').disabled=false;$('zflPlay').textContent='▶ Play';$('zflStop').disabled=false;
    status('Connecting to '+(src.provider||src.label||'live stream')+'…');
    try {
      if(src.type==='hls' && !video.canPlayType('application/vnd.apple.mpegurl')){
        const Hls=await loadHls();if(job!==state.sourceJob)return;
        if(!Hls.isSupported())throw Error('This Fire TV browser cannot play this HLS stream. Press Sources.');
        const hls=new Hls({enableWorker:true,lowLatencyMode:false});state.hls=hls;
        hls.on(Hls.Events.ERROR,(_ev,err)=>{if(!err.fatal||job!==state.sourceJob)return;
          clearTimeout(playbackStartTimer);playbackStartTimer=0;state.playing=false;
          $('zflPlay').textContent='▶ Play';
          status('Stream playback failed. Press Sources to try another available server.');
        });
        hls.loadSource(src.url);hls.attachMedia(video);
      }else{video.src=https(src.url);video.load()}
      status('Press Play to start '+state.selected.name+'. Sources always stays available.');
    }catch(error){if(job===state.sourceJob){status(error.message||'Cannot play this source. Try another.');$('zflPlay').disabled=true;}}
  }
  function togglePlayback() {
    if(state.selected?.sportsEvent&&!$('zflEmbedHost').hidden&&state.sourceIndex>=0){void playSource(state.sourceIndex);return;}
    const video=$('zflVideo');if(video.hidden||!state.selected)return;
    if(video.paused){
      const job=state.sourceJob;state.playing=false;$('zflPlay').textContent='Starting…';
      status('Starting playback for '+state.selected.name+'…');
      clearTimeout(playbackStartTimer);
      playbackStartTimer=setTimeout(()=>{
        if(job===state.sourceJob&&!state.playing&&!video.hidden){
          $('zflPlay').textContent='▶ Play';
          status('No video playback was confirmed. The source may be offline or incompatible; press Sources to try another.');
        }
      },12000);
      video.play().catch(()=>{
        clearTimeout(playbackStartTimer);playbackStartTimer=0;state.playing=false;
        $('zflPlay').textContent='▶ Play';status('Unable to start playback. Try Sources or another channel.');
      });
    } else {
      clearTimeout(playbackStartTimer);playbackStartTimer=0;video.pause();state.playing=false;
      $('zflPlay').textContent='▶ Play';status('Paused '+state.selected.name);
    }
  }
  function stopPlayback(){if(!state.selected)return;exitFullscreen({restoreFocus:false});destroyVideo();$('zflSources').disabled=!state.sources.length;
    status('Playback stopped. Choose Play or Sources to restart.');$('zflEmpty').querySelector('h2').textContent='Playback stopped';
    if(state.sources.length){$('zflPlay').disabled=true;focus($('zflSources'))}
  }
  function setFavoritesMode(){state.favoritesOnly=!state.favoritesOnly;
    $('zflFavorites').textContent=state.favoritesOnly?'★ Favourites':'☆ Favourites';
    $('zflListHeading').textContent=state.favoritesOnly?'Saved channels':(state.category?state.category+' channels':'Live channels');
    if(state.favoritesOnly)drawFavoriteRows();else void loadChannels(false).then(()=>focus(document.querySelector('#zflList .zfl-channel')));
  }
  function back() {
    if(state.modal){if(state.modal==='country'&&!state.country){window.location.assign('/tv');return true}closeModal();return true}
    if (fullscreenVisible()){exitFullscreen();return true}
    if(state.activeType || !$('zflVideo').hidden || !$('zflEmbedHost').hidden){stopPlayback();focus($('zflFocusList'));return true}
    if(sports.enabled){void switchSports(false);return true}
    window.location.assign('/tv');return true;
  }
  window.zorviTvBack=back;
  window.zorviTvRestoreFocus=()=>{if(fullscreenVisible() && !state.modal){showFullscreenControls({focusControl:true});return true}
    if(state.modal)focus($('zflDialog').querySelector(':focus')||document.querySelector('#zflDialogOptions button')||$('zflModalClose'));
    else if(!document.activeElement || document.activeElement===document.body)focus(document.querySelector('#zflList .zfl-channel')||(sports.enabled?$('zflSportsToggle'):$('zflCountry')));return true};
  function zoneItems(zone) {
    if (fullscreenVisible() && !state.modal && zone !== 'controls') return [];
    const root=state.modal?$('zflDialog'):$('zflApp');
    return [...root.querySelectorAll('[data-zone="'+zone+'"]')].filter(x=>!x.disabled && !x.closest('[hidden]') && x.getClientRects().length && getComputedStyle(x).visibility!=='hidden');
  }
  function visibleItems() {const root=state.modal?$('zflDialog'):(fullscreenVisible() ? $('zflControls') : $('zflApp'));
    return [...root.querySelectorAll('button:not([disabled]),input:not([disabled])')].filter(x=>!x.closest('[hidden]')&&x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden');}
  function spatial(from,key,items) {
    if(!from||!from.getBoundingClientRect)return items[0];
    const a=from.getBoundingClientRect(),ax=a.left+a.width/2,ay=a.top+a.height/2;
    const horizontal=key==='ArrowLeft'||key==='ArrowRight',sgn=(key==='ArrowRight'||key==='ArrowDown')?1:-1;
    let best=null,score=Infinity;
    for(const it of items){if(it===from)continue;const b=it.getBoundingClientRect(),dx=b.left+b.width/2-ax,dy=b.top+b.height/2-ay;
      const primary=(horizontal?dx:dy)*sgn; if(primary<8)continue;
      const cross=Math.abs(horizontal?dy:dx);const dist=primary+cross*2.3;if(dist<score){score=dist;best=it}}
    return best;
  }
  let lastBridgeKey='',lastBridgeTime=0;
  function handleKey(key,event,bridge=false) {
    const now=Date.now();
    if(now<fullscreenKeyUntil&&['Enter','NumpadEnter'].includes(key)){event?.preventDefault?.();event?.stopPropagation?.();return true;}
    if(bridge){lastBridgeKey=key;lastBridgeTime=now}
    else if(lastBridgeKey===key && now-lastBridgeTime<75){event?.preventDefault?.();return true}
    if(fullscreenVisible() && !state.modal && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','NumpadEnter'].includes(key) && app.classList.contains('zfl-controls-idle')) {
      showFullscreenControls({focusControl:true});event?.preventDefault?.();return true;
    }
    if(fullscreenVisible() && !state.modal && !event?.repeat) showFullscreenControls();
    if(['MediaPlayPause','MediaPlay','MediaPause','MediaStop'].includes(key) && !state.modal){
      const video=$('zflVideo');
      if(key==='MediaStop'){if(!video.hidden||!$('zflEmbedHost').hidden){stopPlayback();return true}return false}
      if(video.hidden || $('zflPlay').disabled)return false;
      if(key==='MediaPlayPause' || (key==='MediaPlay'&&video.paused) || (key==='MediaPause'&&!video.paused)){
        togglePlayback();event?.preventDefault?.();return true;
      }
      return false;
    }
    if(['Escape','GoBack','BrowserBack','Backspace'].includes(key) && !(state.modal==='search'&&key==='Backspace')){
      event?.preventDefault?.();back();return true;
    }
    const el=document.activeElement;
    if(key==='Enter'||key==='NumpadEnter'){
      if(state.modal==='search'&&el===$('zflSearchInput')){$('zflSearchApply').click();event?.preventDefault?.();return true}
      if(el?.matches('button')&&!el.disabled){el.click();event?.preventDefault?.();return true}
    }
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key))return false;
    if(el===$('zflSearchInput') && ['ArrowLeft','ArrowRight'].includes(key))return false;
    const all=visibleItems();let target=null;
    if(state.modal){target=spatial(el,key,all);if(!target && !all.includes(el))target=all[0]}
    else{
      const top=zoneItems('top'),list=zoneItems('list'),controls=zoneItems('controls');
      const zone=el?.dataset.zone;
      if(zone==='top')target=(key==='ArrowDown'?list[0]||controls[0]:spatial(el,key,top));
      else if(zone==='list'){
        const style=document.documentElement.dataset.tvExperience;
        const playerControl=()=>controls.find(x=>x.id==='zflPlay'&&!x.disabled)||(!$('zflSources').disabled?$('zflSources'):$('zflFocusList'));
        if(style==='netflix'&&!sports.enabled){
          target=spatial(el,key,list);
          if(!target&&key==='ArrowRight')target=playerControl();
          if(!target&&key==='ArrowUp')target=top.find(x=>x.id==='zflCategory')||top[0];
        }else if(style==='prime'){
          if(key==='ArrowLeft')target=playerControl();
          else if(key==='ArrowRight')target=null;
          else target=spatial(el,key,list)||(key==='ArrowUp'?top.find(x=>x.id==='zflCategory')||top[0]:null);
        }else{
          if(key==='ArrowRight')target=playerControl();
          else if(key==='ArrowLeft')target=top[1]||top[0];
          else target=spatial(el,key,list)||(key==='ArrowUp'?top.find(x=>x.id==='zflCategory')||top[0]:null);
        }
      }else if(zone==='controls'){
        const prime=document.documentElement.dataset.tvExperience==='prime';
        if(key==='ArrowUp'&&!prime||(!prime&&key==='ArrowLeft'&&el===controls[0])||(prime&&key==='ArrowRight'&&el===controls[controls.length-1]))target=list.find(x=>x.dataset.channelId===state.lastRowId)||list[0]||top[1];
        else if(prime&&key==='ArrowUp')target=top[0];
        else target=spatial(el,key,controls);
      }else target=controls[0]||list[0]||top[0];
      if(!target){target=spatial(el,key,all);if(!all.includes(el))target=all[0]}
    }
    event?.preventDefault?.();if(target)focus(target);return true;
  }
  const translate=(event)=>({37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',13:'Enter',23:'Enter',66:'Enter',4:'GoBack',27:'Escape',461:'GoBack',10009:'GoBack',415:'MediaPlay',19:'MediaPause',10252:'MediaPlayPause',85:'MediaPlayPause',126:'MediaPlay',127:'MediaPause'}[event.keyCode]||event.key);
  document.addEventListener('keydown',event=>{if(event.repeat && ['Enter','GoBack','Escape','BrowserBack'].includes(translate(event))){event.preventDefault();return}
    handleKey(translate(event),event)},true);
  window.zorviTvRemoteKey=key=>handleKey(key,null,true);
  document.addEventListener('pointermove',()=>{if(fullscreenVisible())showFullscreenControls()},{passive:true});
  $('zflControls').addEventListener('focusin',e=>{if(fullscreenVisible()){fullscreenControlsFocus=e.target;showFullscreenControls()} });
  $('zflBack').addEventListener('click',()=>window.location.assign('/tv'));
  $('zflCountry').addEventListener('click',()=>openModal('country',$('zflCountry')));
  $('zflCategory').addEventListener('click',()=>openModal('category',$('zflCategory')));
  $('zflSearch').addEventListener('click',()=>openModal('search',$('zflSearch')));
  $('zflFavorites').addEventListener('click',setFavoritesMode);
  $('zflLoadMore').addEventListener('click',()=>{const last=document.activeElement;void loadChannels(true).then(()=>focus(last.disabled||last.hidden?document.querySelector('#zflList .zfl-channel:last-of-type')||$('zflCountry'):last))});
  $('zflPlay').addEventListener('click',togglePlayback);
  $('zflSources').addEventListener('click',()=>openModal('sources',$('zflSources')));
  $('zflStop').addEventListener('click',stopPlayback);
  $('zflFullscreen').addEventListener('click',event=>{if(stableSportsPreview()){event.preventDefault();event.stopPropagation();}enterFullscreen();});
  document.addEventListener('keyup',event=>{if(Date.now()<fullscreenKeyUntil&&['Enter','NumpadEnter'].includes(translate(event))){event.preventDefault();event.stopImmediatePropagation();}},true);
  $('zflExitFullscreen').addEventListener('click',()=>exitFullscreen());
  $('zflFavorite').addEventListener('click',toggleFavorite);
  $('zflFocusList').addEventListener('click',()=>{exitFullscreen({restoreFocus:false});focus(document.querySelector('#zflList .zfl-channel')||(sports.enabled?$('zflSportsToggle'):$('zflCountry')));});
  $('zflModalClose').addEventListener('click',()=>{if(state.modal==='country'&&!state.country)window.location.assign('/tv');else closeModal()});
  $('zflSearchApply').addEventListener('click',()=>{if(sports.enabled){sports.query=$('zflSearchInput').value.trim();closeModal();drawSports(true);return;}state.q=$('zflSearchInput').value.trim();state.favoritesOnly=false;
    $('zflFavorites').textContent='☆ Favourites';$('zflListHeading').textContent=state.q?'Search results':'Live channels';
    closeModal();void loadChannels(false).then(()=>focus(document.querySelector('#zflList .zfl-channel')))});
  $('zflSearchClear').addEventListener('click',()=>{if(sports.enabled)sports.query='';else state.q='';$('zflSearchInput').value='';focus($('zflSearchInput'))});
  $('zflVideo').addEventListener('playing',()=>{
    if($('zflVideo').hidden||!state.selected)return;
    clearTimeout(playbackStartTimer);playbackStartTimer=0;state.playing=true;
    $('zflPlay').textContent='Ⅱ Pause';status('Playing '+state.selected.name);
  });
  $('zflVideo').addEventListener('waiting',()=>{
    if(!$('zflVideo').hidden&&!$('zflVideo').paused)status('Buffering '+(state.selected?.name||'channel')+'…');
  });
  $('zflVideo').addEventListener('error',()=>{
    if(!$('zflVideo').hidden){
      clearTimeout(playbackStartTimer);playbackStartTimer=0;state.playing=false;
      $('zflPlay').textContent='▶ Play';
      status('The stream did not produce playable video. Choose Sources to try another channel.');
    }
  });
  $('zflVideo').addEventListener('ended',()=>{
    clearTimeout(playbackStartTimer);playbackStartTimer=0;state.playing=false;
    $('zflPlay').textContent='▶ Play';status('Stream ended. Try Sources or another channel.');
  });

  function eventTime(value){return new Date(value).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}
  function sportsFrame(value,kind,id){
    try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&['matchora.st','matchora.to','matchora.pro','es.matchora.pro'].includes(u.hostname)&&/^\d{1,20}$/.test(String(id))&&u.pathname==='/embed/'+kind+'/'+id?u.href:'';}catch{return '';}
  }
  function sportsSources(event){
    if(!event||!/^matchora:\d{1,20}$/.test(String(event.id)))return [];
    const channels=(Array.isArray(event.channels)?event.channels:[]).filter(c=>!c.dead).map(c=>({type:'iframe',url:sportsFrame(c.embed,'channel',String(c.id)),provider:'Matchora',label:[c.name,c.lang,c.quality].filter(Boolean).join(' · ')||'Channel'})).filter(c=>c.url);
    // TV devices use individual broadcast channels only, never the match-level auto player.
    return channels;
  }
  function allowSportsFrame(src,row,hostname){
    return sportsTvHost(hostname)&&row?.sportsEvent===true&&src?.provider==='Matchora'&&src?.type==='iframe'&&sportsSources(row.event).some(x=>x.url===src.url);
  }
  const fixturePreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  function sportsEvent(raw){
    if(!raw||!raw.title||!raw.sport||!['live','scheduled'].includes(raw.status)||!Number.isFinite(Date.parse(raw.start)))return null;
    const id=String(raw.id||'');
    const scheduleOnly=fixturePreview&&raw.source==='Schedule directory'&&/^(?:espn:[a-z0-9_-]{1,40}:\d{1,32}|tsdb:\d{1,32}|custom:[a-zA-Z0-9_-]{1,60})$/.test(id);
    if(!scheduleOnly&&!/^matchora:\d{1,20}$/.test(id))return null;
    if(raw.status==='scheduled'&&Date.parse(raw.start)<Date.now())return null;
    const row={...raw,title:safeText(raw.title),sport:safeText(raw.sport),league:safeText(raw.league||'Other competitions')};
    return scheduleOnly?{...row,sourceCount:0,channelCount:0,channels:[],embed:'',video:false,scheduleOnly:true}:{...row,sourceCount:sportsSources(raw).length};
  }
  function filteredSports(ignoreSport=false,ignoreLeague=false){
    const q=sports.query.toLowerCase();
    return sports.events.filter(e=>(sports.mode==='all'||e.status===sports.mode)&&(ignoreSport||!sports.filter||e.sport===sports.filter)&&(ignoreLeague||!sports.league||e.league===sports.league)&&(!q||[e.title,e.sport,e.league].join(' ').toLowerCase().includes(q)));
  }
  function sportsRow(event){
    return {id:event.id,name:event.title,category:event.sport,browseCategory:event.sport,league:event.league,country:'SPORTS',sportsEvent:true,event,logo:event.home?.logo||event.away?.logo||'',providers:[event.scheduleOnly?'Schedule directory':'Matchora'],description:[event.league,eventTime(event.start),event.scheduleOnly?'Schedule only · Playback unavailable':event.sourceCount?event.sourceCount+' playback options · Provider advertising may appear':'No player available yet'].join(' · ')};
  }
  function eventRow(event){
    const row=sportsRow(event),b=document.createElement('button');b.type='button';b.dataset.zone='list';b.className='zfl-channel zfl-sports-event';b.dataset.channelId=row.id;
    b.setAttribute('role','option');b.setAttribute('aria-selected',String(isCurrent(row)));
    b.setAttribute('aria-label',event.title+', '+event.sport+', '+(event.status==='live'?'live':'upcoming')+(event.sourceCount?'':' no playback source'));
    const teams=document.createElement('span');teams.className='zfl-event-teams';
    for(const t of [event.home,event.away].filter(t=>t?.name)){const icon=document.createElement('span');logo(icon,{name:t.name,logo:t.logo},'zfl-event-logo');teams.append(icon);}
    if(!teams.childElementCount){const icon=document.createElement('span');logo(icon,{name:event.sport},'zfl-event-logo');teams.append(icon);}
    const copy=document.createElement('span');copy.className='zfl-channel-text';const title=document.createElement('strong');title.textContent=event.title;
    const desc=document.createElement('small');desc.textContent=[event.sport,event.league,event.status==='live'?event.score||'Live now':eventTime(event.start)].filter(Boolean).join(' · ');copy.append(title,desc);
    const badge=document.createElement('span');badge.className='zfl-event-badge'+(event.status==='live'?' is-live':'');badge.textContent=event.scheduleOnly?'SCHEDULE':event.status==='live'?(event.sourceCount?'LIVE':'NO SOURCE'):'UPCOMING';
    b.append(teams,copy,badge);b.addEventListener('focus',()=>{state.lastRowId=row.id;if(!state.selected||!state.activeType)displayInfo(row);});b.addEventListener('click',()=>void selectSportsEvent(event));return b;
  }
  function drawSports(autoFocus=false){
    if(!sports.enabled)return;
    // Keep the user's category even when a refresh temporarily has no events.
    const events=filteredSports().sort((a,b)=>Number(b.status==='live')-Number(a.status==='live')||Date.parse(a.start)-Date.parse(b.start));
    $('zflCategoryName').textContent=sports.league||sports.filter||'All sports';$('zflSportsStatus').textContent=sports.mode==='live'?'Live now':sports.mode==='scheduled'?'Upcoming':'All events';
    $('zflListHeading').textContent=sports.filter||'Live sports';$('zflCount').textContent=events.length+' events';
    const wrap=$('zflList'),active=document.activeElement,focusId=wrap.contains(active)?active.dataset.channelId:null,top=wrap.scrollTop;
    const signature=JSON.stringify(events);
    if(signature!==sports.signature){sports.signature=signature;wrap.replaceChildren(...events.map(eventRow));if(!events.length)emptyList('No events match these filters. New events appear automatically.');wrap.scrollTop=top;}
    if((autoFocus||focusId)&&!state.modal&&!fullscreenVisible()){const target=[...wrap.querySelectorAll('[data-channel-id]')].find(b=>b.dataset.channelId===focusId)||wrap.querySelector('.zfl-channel')||$('zflSportsToggle');focus(target);}
  }
  function sportPickerOptions(events){
    const totals=new Map();
    for(const event of events){const current=totals.get(event.sport)||{name:event.sport,count:0,live:0};current.count++;if(event.status==='live'&&event.sourceCount)current.live++;totals.set(event.sport,current);}
    return [...totals.values()].sort((a,b)=>a.name.localeCompare(b.name));
  }
  function drawSportPicker(){
    const holder=$('zflDialogOptions');holder.replaceChildren();
    const all=button('All sports',()=>void chooseSport(''),sports.enabled&&!sports.filter);
    all.dataset.sportChoice='';holder.append(all);
    for(const item of sportPickerOptions(sports.events)){
      const option=button('',()=>void chooseSport(item.name),sports.enabled&&sports.filter===item.name);
      const name=document.createElement('span');name.textContent=item.name;
      const count=document.createElement('small');count.textContent=item.live?item.live+' live · '+item.count+' events':item.count+' events';
      option.append(name,count);option.dataset.sportChoice=item.name;holder.append(option);
    }
    if(sportPickerLoading||sportPickerError||!sports.events.length){
      const note=document.createElement('p');note.className='zfl-picker-note';
      note.textContent=sportPickerLoading?'Loading sports…':sportPickerError?'Sports feed unavailable. Close and reopen to retry.':'No sports events listed right now.';
      holder.append(note);
    }
    if(sports.enabled){const channels=button('← Return to Live TV',()=>void switchSports(false));channels.classList.add('zfl-picker-return');holder.append(channels);}
  }
  async function openSportPicker(){
    if(!sports.member)return;
    sportPickerError=false;sportPickerLoading=!sports.events.length;
    const job=++sportPickerJob;
    openModal('sportPicker',$('zflSportsToggle'));
    // Fetch the menu without changing the current playback or switching modes.
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),16000);
    try{
      const data=await json('/api/web-live/sports/matchora',controller.signal);
      if(job!==sportPickerJob||state.modal!=='sportPicker')return;
      if(!Array.isArray(data.events))throw Error('Invalid events feed');
      sports.events=data.events.map(sportsEvent).filter(Boolean);if(fixturePreview&&data.unavailable)sportPickerError=true;
    }catch(e){if(job===sportPickerJob&&state.modal==='sportPicker'){sportPickerError=true;signedOut(e);}}
    finally{
      clearTimeout(timer);
      if(job===sportPickerJob&&state.modal==='sportPicker'){
        sportPickerLoading=false;
        const choice=document.activeElement?.dataset.sportChoice;
        const hadOption=$('zflDialogOptions').contains(document.activeElement);
        drawSportPicker();
        if(hadOption)focus([...$('zflDialogOptions').querySelectorAll('button')].find(b=>b.dataset.sportChoice===choice)||$('zflDialogOptions').querySelector('button'));
      }
    }
  }
  async function chooseSport(name){
    closeModal({restore:false});
    if(!sports.enabled){await switchSports(true,name);return;}
    sports.filter=name;sports.league='';sports.query='';sports.mode='all';
    drawSports(true);
  }
  function drawSportsMenu(){
    const holder=$('zflDialogOptions');holder.replaceChildren();const rows=filteredSports(true,true);
    const options=[...new Set(rows.map(e=>e.sport))].sort();
    holder.append(button('All sports',()=>{sports.filter='';sports.league='';closeModal();drawSports(true);},!sports.filter));
    for(const name of options)holder.append(button(name+' · '+rows.filter(e=>e.sport===name).length,()=>{sports.filter=name;sports.league='';drawSports();drawSportsMenu();focus($('zflDialogOptions').querySelector('[data-competition="all"]')||$('zflModalClose'));},sports.filter===name&&!sports.league));
    if(sports.filter){const all=button('All '+sports.filter+' competitions',()=>{sports.league='';closeModal();drawSports(true);},!sports.league);all.dataset.competition='all';holder.append(all);
      for(const league of [...new Set(rows.filter(e=>e.sport===sports.filter).map(e=>e.league))].sort())holder.append(button(league,()=>{sports.league=league;closeModal();drawSports(true);},sports.league===league));}
  }
  function drawSportsStatusMenu(){for(const [value,label] of [['all','All events'],['live','Live now'],['scheduled','Upcoming']])$('zflDialogOptions').append(button(label,()=>{sports.mode=value;closeModal();drawSports(true);},sports.mode===value));}
  async function refreshSports(){
    if(!sports.enabled||!sports.member||sports.busy)return;sports.busy=true;const job=++sports.job;const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),16000);
    try{const data=await json('/api/web-live/sports/matchora',controller.signal);if(!sports.enabled||job!==sports.job)return;
      if(!Array.isArray(data.events))throw Error('Invalid events feed');sports.events=data.events.map(sportsEvent).filter(Boolean);
      drawSports();footer(data.fallback&&fixturePreview?(data.unavailable?'Sports schedule temporarily unavailable':'Backup sports schedule · Playback unavailable')+' · Updates every minute':'Sports · '+sports.events.filter(e=>e.status==='live'&&e.sourceCount).length+' live events with sources · Updates every minute'+(data.partial?' · Some listings unavailable':''));
    }catch(e){if(!sports.enabled||job!==sports.job)return;if(!signedOut(e)){if(!sports.events.length)emptyList('Sports feed temporarily unavailable. Please try again shortly.');footer('Sports feed temporarily unavailable. Retrying automatically.');}}
    finally{clearTimeout(timer);if(job===sports.job)sports.busy=false;}
  }
  async function selectSportsEvent(event){
    if(!sports.enabled||!sports.member)return;const row=sportsRow(event);
    if(event.scheduleOnly){if(!state.activeType){displayInfo(row);status('Schedule only. Playback is not available for this fixture.');}else footer('Schedule only · Playback unavailable for '+row.name);return;}
    exitFullscreen({restoreFocus:false});destroyVideo();state.selected=row;state.sources=[];state.sourceIndex=-1;displayInfo(row);updateFavButton();
    for(const b of $('zflList').querySelectorAll('[data-channel-id]'))b.setAttribute('aria-selected',String(b.dataset.channelId===row.id));
    $('zflSources').disabled=true;if(event.status!=='live'||!event.sourceCount){status(event.status==='live'?'No playback source listed. Try another event.':'This event has not started.');return;}
    state.sources=sportsSources(event);if(!state.sources.length){status('No valid provider player available.');return;}
    $('zflSources').disabled=false;await playSource(0);focus($('zflFullscreen').disabled?$('zflSources'):$('zflFullscreen'));
  }
  async function switchSports(enabled,initialSport=''){
    if(!sportsPreview||!sports.member||enabled===sports.enabled)return;
    closeModal({restore:false});resetPlayer();state.selected=null;state.sources=[];state.sourceIndex=-1;$('zflSources').disabled=true;$('zflPlay').textContent='▶ Play';++state.listJob;++sports.job;sports.busy=false;
    sports.enabled=enabled;updateFavButton();state.lastRowId='';sports.signature='';$('zflApp').classList.toggle('zfl-sports-mode',enabled);
    $('zflSportsToggle').textContent='⚑ Sports ▾';$('zflSportsToggle').setAttribute('aria-pressed',String(enabled));
    $('zflSportsStatus').hidden=!enabled;$('zflCountry').hidden=enabled;$('zflFavorites').hidden=enabled;$('zflFavorite').hidden=enabled;
    $('zflFocusList').textContent=enabled?'☰ Events':'☰ Channels';$('zflList').setAttribute('aria-label',enabled?'Sports events':'Available channels');
    document.querySelector('.zfl-channel-panel .zfl-eyebrow').textContent=enabled?'LIVE SPORTS':'BROWSE CHANNELS';
    $('zflEmpty').querySelector('h2').textContent=enabled?'Choose an event':'Choose a channel';
    $('zflEmpty').querySelector('p').textContent=enabled?'Highlight an event and press OK to watch. Use Sources to switch channels.':'Highlight a channel and press OK to watch.';
    $('zflSelectedTitle').textContent=enabled?'Live sports':'Your live TV, your choice';$('zflSelectedMeta').textContent=enabled?'Live now · Upcoming · All sports':'Country · Categories · 24/7 shows';
    $('zflDescription').textContent=enabled?'Choose a live event to watch. New events appear automatically.':'Choose a country and highlight a channel to see its information here.';
    clearInterval(sports.timer);sports.timer=0;
    if(enabled){sports.filter=initialSport;sports.league='';sports.mode='all';sports.query='';state.favoritesOnly=false;$('zflLoadMore').hidden=true;emptyList('Loading live sports…');$('zflListHeading').textContent=initialSport||'Live sports';$('zflCount').textContent='';focus($('zflSportsToggle'));if(sports.events.length)drawSports(true);await refreshSports();if(sports.enabled&&!sports.timer){sports.timer=setInterval(()=>{if(!document.hidden)void refreshSports();},60000);if(document.activeElement===$('zflSportsToggle'))focus($('zflList').querySelector('.zfl-channel')||$('zflSportsToggle'));}}
    else{$('zflCategoryName').textContent=state.category||'All categories';$('zflListHeading').textContent=state.category?state.category+' channels':'Live channels';$('zflFavorites').textContent='☆ Favourites';$('zflCount').textContent='';if(state.country){await loadChannels(false);focus($('zflList').querySelector('.zfl-channel')||$('zflSportsToggle'));}else openModal('country',$('zflCountry'));}
  }
  if(sportsPreview){
    const toggle=document.createElement('button');toggle.type='button';toggle.id='zflSportsToggle';toggle.dataset.zone='top';toggle.textContent='⚑ Sports ▾';toggle.disabled=true;toggle.setAttribute('aria-pressed','false');toggle.setAttribute('aria-haspopup','dialog');toggle.setAttribute('aria-expanded','false');toggle.addEventListener('click',()=>void openSportPicker());$('zflBack').after(toggle);
    const mode=document.createElement('button');mode.type='button';mode.id='zflSportsStatus';mode.dataset.zone='top';mode.textContent='All events';mode.hidden=true;mode.addEventListener('click',()=>openModal('sportsStatus',mode));$('zflCategory').after(mode);
    window.addEventListener('pagehide',()=>clearInterval(sports.timer));
  }

  async function init() {
    try{
      // Account pairing on /tv establishes the same secure session for this page.
      const data=await json('/api/web-live/countries');
      state.countries=Array.isArray(data.countries)?data.countries:[];
      if(!state.countries.length)throw Error('Country directory is temporarily unavailable.');
      sports.member=true;
      if($('zflSportsToggle'))$('zflSportsToggle').disabled=false;
      if(sportsPreview&&new URLSearchParams(location.search).get('view')==='sports'){let saved='';try{saved=localStorage.getItem(countryKey)||''}catch{}if(state.countries.some(x=>x.code===saved)){state.country=saved;state.countryName=countryLabel(saved);$('zflCountryName').textContent=state.countryName;}await switchSports(true);return;}
      let saved='';try{saved=localStorage.getItem(countryKey)||''}catch{}
      if(saved&&state.countries.some(x=>x.code===saved)){
        state.country=saved;state.countryName=countryLabel(saved);$('zflCountryName').textContent=state.countryName;
        await loadChannels(false);focus(document.querySelector('#zflList .zfl-channel')||$('zflCountry'));
      }else{openModal('country',$('zflCountry'))}
    }catch(error){
      signedOut(error);footer(error.message||'Unable to start Live TV.');
      $('zflList').replaceChildren();emptyList(error.message||'Could not load Live TV. Return to TV Home to try again.');
      focus($('zflBack'));
    }
  }
  void init();
})();
