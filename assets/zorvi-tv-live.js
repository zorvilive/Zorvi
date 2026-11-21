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
  const app = $('zflApp');
  let fullscreenTimer = 0;
  let fullscreenRestoreFocus = null;
  let fullscreenControlsFocus = null;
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
    app.classList.add('zfl-fullscreen');
    $('zflFullscreen').hidden=true;
    $('zflExitFullscreen').hidden=false;
    $('zflFullscreen').setAttribute('aria-pressed','true');
    showFullscreenControls({focusControl:true});
  }
  function exitFullscreen({restoreFocus=true}={}) {
    if (!fullscreenVisible()) return false;
    clearFullscreenTimer();
    app.classList.remove('zfl-fullscreen','zfl-controls-idle');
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
    $('zflFavorite').disabled=!state.selected;
    $('zflFavorite').textContent=hasFav(state.selected)?'★ Saved':'☆ Save';
  }
  function toggleFavorite() {
    if(!state.selected)return;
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
    $('zflSelectedMeta').textContent=[row.browseCategory||row.category||'Live TV',countryLabel(row.country),...(row.providers||[]).slice(0,2)].join(' · ');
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
    state.modal='';state.modalFocus=null;$('zflDialog').hidden=true;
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
    $('zflSearchPanel').hidden=type!=='search';$('zflDialogOptions').replaceChildren();
    $('zflDialogEyebrow').textContent='ZORVI LIVE TV';
    const titles={country:'Where would you like to watch?',category:'Choose a category',search:'Search Live TV',sources:'Change channel source'};
    $('zflDialogTitle').textContent=titles[type]||'Live TV';
    $('zflDialogSubtitle').textContent={country:'Choose once now. Change country anytime from the top bar.',category:'Choose a genre or a 24/7 entertainment channel.',search:'Type with your remote or a connected keyboard.',sources:'Source selection stays available while watching.'}[type]||'';
    if(type==='country')drawCountryMenu();
    if(type==='category')drawCategoryMenu();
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
    $('zflSearchInput').value=state.q;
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
      const name=src.provider||src.label||('Source '+(i+1));
      const kind=direct?'✓ Zorvi remote controls':'⚠ External player · limited controls';
      holder.append(button((i+1)+'. '+name+' — '+kind,()=>{
        closeModal({restore:false});void playSource(i);focus($('zflPlay').disabled?$('zflSources'):$('zflPlay'));
      },i===state.sourceIndex));
    });
  }
  function destroyVideo() {
    state.sourceJob++;
    if(state.hls){try{state.hls.destroy()}catch{}state.hls=null}
    const video=$('zflVideo');try{video.pause()}catch{}video.removeAttribute('src');video.load();video.hidden=true;
    $('zflEmbedHost').replaceChildren();$('zflEmbedHost').hidden=true;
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
      const host=$('zflEmbedHost');const iframe=document.createElement('iframe');iframe.src=https(src.url);
      iframe.title='External channel player';iframe.tabIndex=-1;iframe.referrerPolicy='strict-origin-when-cross-origin';
      iframe.setAttribute('allow','autoplay; fullscreen; encrypted-media; picture-in-picture');iframe.setAttribute('sandbox','allow-forms allow-scripts allow-same-origin allow-presentation');
      iframe.allowFullscreen=true;host.hidden=false;host.append(iframe);
      $('zflPlay').disabled=true;$('zflStop').disabled=false;
      status('External player selected. Zorvi cannot control its Play/Pause or seek buttons. Sources and Back remain available.');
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
          status('Stream playback failed. Press Sources to try another available server.');
        });
        hls.loadSource(src.url);hls.attachMedia(video);
      }else{video.src=https(src.url);video.load()}
      status('Press Play to start '+state.selected.name+'. Sources always stays available.');
    }catch(error){if(job===state.sourceJob){status(error.message||'Cannot play this source. Try another.');$('zflPlay').disabled=true;}}
  }
  function togglePlayback() {
    const video=$('zflVideo');if(video.hidden||!state.selected)return;
    if(video.paused){video.play().then(()=>{state.playing=true;$('zflPlay').textContent='Ⅱ Pause';status('Playing '+state.selected.name)}).catch(()=>status('Unable to start playback. Try Sources or another channel.'))}
    else{video.pause();state.playing=false;$('zflPlay').textContent='▶ Play';status('Paused '+state.selected.name)}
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
    window.location.assign('/tv');return true;
  }
  window.zorviTvBack=back;
  window.zorviTvRestoreFocus=()=>{if(fullscreenVisible() && !state.modal){showFullscreenControls({focusControl:true});return true}
    if(state.modal)focus($('zflDialog').querySelector(':focus')||document.querySelector('#zflDialogOptions button')||$('zflModalClose'));
    else if(!document.activeElement || document.activeElement===document.body)focus(document.querySelector('#zflList .zfl-channel')||$('zflCountry'));return true};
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
    const now=Date.now();if(bridge){lastBridgeKey=key;lastBridgeTime=now}
    else if(lastBridgeKey===key && now-lastBridgeTime<75){event?.preventDefault?.();return true}
    if(fullscreenVisible() && !state.modal && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','NumpadEnter'].includes(key) && app.classList.contains('zfl-controls-idle')) {
      showFullscreenControls({focusControl:true});event?.preventDefault?.();return true;
    }
    if(fullscreenVisible() && !state.modal && !event?.repeat) showFullscreenControls();
    if(['MediaPlayPause','MediaPlay','MediaPause','MediaStop'].includes(key) && !state.modal){
      const video=$('zflVideo');
      if(key==='MediaStop'){if(!video.hidden){stopPlayback();return true}return false}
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
        if(key==='ArrowRight')target=controls.find(x=>x.id==='zflPlay'&&!x.disabled) || (!$('zflSources').disabled ? $('zflSources') : $('zflFocusList'));
        else if(key==='ArrowLeft')target=top[1]||top[0];
        else target=spatial(el,key,list);
      }else if(zone==='controls'){
        if(key==='ArrowUp'||key==='ArrowLeft'&&el===controls[0])target=list.find(x=>x.dataset.channelId===state.lastRowId)||list[0]||top[1];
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
  $('zflReplays').addEventListener('click',()=>window.location.assign('/tv/live/replays'));
  $('zflCountry').addEventListener('click',()=>openModal('country',$('zflCountry')));
  $('zflCategory').addEventListener('click',()=>openModal('category',$('zflCategory')));
  $('zflSearch').addEventListener('click',()=>openModal('search',$('zflSearch')));
  $('zflFavorites').addEventListener('click',setFavoritesMode);
  $('zflLoadMore').addEventListener('click',()=>{const last=document.activeElement;void loadChannels(true).then(()=>focus(last))});
  $('zflPlay').addEventListener('click',togglePlayback);
  $('zflSources').addEventListener('click',()=>openModal('sources',$('zflSources')));
  $('zflStop').addEventListener('click',stopPlayback);
  $('zflFullscreen').addEventListener('click',enterFullscreen);
  $('zflExitFullscreen').addEventListener('click',()=>exitFullscreen());
  $('zflFavorite').addEventListener('click',toggleFavorite);
  $('zflFocusList').addEventListener('click',()=>{exitFullscreen({restoreFocus:false});focus(document.querySelector('#zflList .zfl-channel')||$('zflCountry'));});
  $('zflModalClose').addEventListener('click',()=>{if(state.modal==='country'&&!state.country)window.location.assign('/tv');else closeModal()});
  $('zflSearchApply').addEventListener('click',()=>{state.q=$('zflSearchInput').value.trim();state.favoritesOnly=false;
    $('zflFavorites').textContent='☆ Favourites';$('zflListHeading').textContent=state.q?'Search results':'Live channels';
    closeModal();void loadChannels(false).then(()=>focus(document.querySelector('#zflList .zfl-channel')))});
  $('zflSearchClear').addEventListener('click',()=>{state.q='';$('zflSearchInput').value='';focus($('zflSearchInput'))});
  $('zflVideo').addEventListener('error',()=>{if(!$('zflVideo').hidden)status('The stream cannot be decoded. Choose Sources to try an alternative.')});
  $('zflVideo').addEventListener('ended',()=>{state.playing=false;$('zflPlay').textContent='▶ Play';status('Stream ended. Try Sources or another channel.')});
  async function init() {
    try{
      // Account pairing on /tv establishes the same secure session for this page.
      const data=await json('/api/web-live/countries');
      state.countries=Array.isArray(data.countries)?data.countries:[];
      if(!state.countries.length)throw Error('Country directory is temporarily unavailable.');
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
