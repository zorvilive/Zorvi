'use strict';
/* Native video reports time. Embedded players report the title or episode opened. */
(() => {
  const processed = new WeakSet();
  let signedIn = false;
  function fetchWithDeadline(url, options={}, ms=8000) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timer;
    const timeout = new Promise((_,reject) => {
      timer = setTimeout(() => { controller?.abort(); reject(new Error('Request timed out')); }, ms);
    });
    const request=Promise.resolve().then(() => fetch(url,{...options,...(controller?{signal:controller.signal}:{})}))
      .then(async response=>{
        const body=await response.json().catch(()=>({}));
        return {ok:response.ok,status:response.status,json:async()=>body};
      });
    return Promise.race([request,timeout]).finally(() => clearTimeout(timer));
  }
  const sessionReady = fetchWithDeadline('/api/auth/me',{credentials:'same-origin',cache:'no-store'},8000)
    .then(r=>r.ok?r.json():{})
    .then(data=>{signedIn=Boolean(data.user);})
    .catch(()=>{});
  const continueItems = document.getElementById('zorvi-continue-items');
  const continueStatus = document.getElementById('zorvi-continue-status');
  const viewAll = document.getElementById('zorvi-continue-view-all');
  let refreshVersion = 0;
  function continueArrowState(left,scrollWidth,clientWidth){
    const max=Math.max(0,scrollWidth-clientWidth);
    return {previous:left>2,next:left<max-2,overflow:max>2};
  }
  function setupContinueArrows(){
    const row=document.getElementById('zcontinueArrowRow');
    const previous=document.getElementById('zcontinuePrev');
    const next=document.getElementById('zcontinueNext');
    if(!continueItems||!row||!previous||!next)return;
    const update=()=>{
      const visible=continueItems.children.length>0;
      row.hidden=!visible;
      const state=continueArrowState(continueItems.scrollLeft,continueItems.scrollWidth,continueItems.clientWidth);
      previous.disabled=!visible||!state.previous;
      next.disabled=!visible||!state.next;
      row.classList.toggle('has-overflow',visible&&state.overflow);
    };
    const move=direction=>continueItems.scrollBy({left:direction*Math.max(120,continueItems.clientWidth*.8),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    previous.addEventListener('click',()=>move(-1));
    next.addEventListener('click',()=>move(1));
    continueItems.addEventListener('scroll',update,{passive:true});
    new MutationObserver(update).observe(continueItems,{childList:true});
    if(typeof ResizeObserver==='function')new ResizeObserver(update).observe(continueItems);
    window.addEventListener('resize',update);
    update();
  }
  setupContinueArrows();


  // Preview styles: landscape artwork when available; preserve the original poster for Zorvi.
  const artworkEnabled=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname);
  const stagedBrowseStyle=()=>artworkEnabled&&['netflix','prime'].includes(document.documentElement.dataset.zstyle);
  if(artworkEnabled)document.documentElement.classList.add('zcontinue-art-fit-preview');
  const continueArtworkCache=new Map();
  const validBackdrop=path=>typeof path==='string'&&/^\/[A-Za-z0-9_.-]+$/.test(path)?'https://image.tmdb.org/t/p/w780'+path:'';
  function cachedBackdrop(kind,id){
    try{const value=byId.get(kind+'-'+id)?.backdrop;
      if(typeof value==='string'&&/^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\/[A-Za-z0-9_.-]+$/.test(value))return value.replace(/\/t\/p\/(?:w\d+|original)\//,'/t/p/w780/');
    }catch{}
    return '';
  }
  function loadContinueBackdrop(kind,id){
    const cached=cachedBackdrop(kind,id);if(cached)return Promise.resolve(cached);
    const key=kind+'-'+id;
    if(!continueArtworkCache.has(key)){
      const request=Promise.resolve().then(()=>fetchWithDeadline('/api/media/'+kind+'/'+id,{credentials:'same-origin'},6000)).then(r=>r.ok?r.json():null).then(d=>validBackdrop(d?.backdrop_path)).catch(()=> '').then(url=>{if(!url)continueArtworkCache.delete(key);return url;});
      continueArtworkCache.set(key,request);
    }
    return continueArtworkCache.get(key);
  }
  function updateContinueArt(card,row,art,poster){
    if(!stagedBrowseStyle()){if(poster&&art.src!==poster)art.src=poster;card.classList.remove('zcontinue-wide-art');return;}
    const immediate=validBackdrop(row.backdrop_path)||cachedBackdrop(row.media_type,Number(row.media_id));
    const apply=url=>{if(!url||!stagedBrowseStyle()||card.zorviFailedBackdrop===url)return;if(art.src!==url)art.src=url;card.classList.add('zcontinue-wide-art');};
    if(immediate)apply(immediate);else void loadContinueBackdrop(row.media_type,Number(row.media_id)).then(apply);
  }
  function continueCard(row) {
    const kind = row.media_type;
    const id = Number(row.media_id);
    if (!['movie', 'tv'].includes(kind) || !Number.isSafeInteger(id) || id < 1) return null;
    const params = kind === 'tv' ? '?' + new URLSearchParams({ season: row.season_number, episode: row.episode_number }) : '';
    const card = document.createElement('a');
    card.className = 'zorvi-continue-card';
    card.href = location.hostname==='zorvi.onrender.com'&&String(row.source_id||'').startsWith('native-')?'/player/preview?'+new URLSearchParams({type:kind,id:String(id),...(kind==='tv'?{season:row.season_number,episode:row.episode_number}:{})}):`/watch/${kind}/${id}${params}`;
    const staged=artworkEnabled;
    const validPoster=/^\/[A-Za-z0-9_.-]+$/.test(row.poster_path||'');
    if(validPoster||staged){
      const art=document.createElement('img');
      const poster=validPoster?'https://image.tmdb.org/t/p/w342'+row.poster_path:'';
      art.alt='';art.loading='lazy';art.decoding='async';
      if(staged){
        const placeholder=document.createElement('span');placeholder.className='zcontinue-art-placeholder';placeholder.textContent=row.title||'Untitled';placeholder.hidden=Boolean(poster);
        art.hidden=!poster;card.append(art,placeholder);
        const reveal=()=>{art.hidden=false;placeholder.hidden=true;};
        art.addEventListener('load',reveal);
        art.addEventListener('error',()=>{if(card.classList.contains('zcontinue-wide-art'))card.zorviFailedBackdrop=art.src;card.classList.remove('zcontinue-wide-art');if(poster&&art.src!==poster){art.src=poster;}else{art.hidden=true;placeholder.hidden=false;}});
        if(poster)art.src=poster;
        card.zorviUpdateArtwork=()=>updateContinueArt(card,row,art,poster);card.zorviUpdateArtwork();
      }else{
        art.src=poster;
        art.addEventListener('error',()=>{if(art.src!==poster){card.classList.remove('zcontinue-wide-art');art.src=poster;}else art.remove();});card.append(art);
      }
    }
    const label = document.createElement('div');
    label.className = 'zcontinue-info';
    const name = document.createElement('strong');
    name.className = 'zcontinue-title';
    name.textContent = row.title || 'Untitled';
    name.title = name.textContent;
    const detail = document.createElement('span');
    detail.className = 'zcontinue-episode';
    detail.textContent = kind === 'tv'
      ? `S${row.season_number} · E${row.episode_number}${row.episode_title ? ' · ' + row.episode_title : ''}`
      : 'Movie';
    label.append(name, detail);
    const duration = Number(row.duration_seconds);
    const position = Number(row.position_seconds);
    if (Number.isFinite(duration) && duration > 0 && Number.isFinite(position) && position >= 5) {
      const percent = Math.max(0, Math.min(100, Math.round(100 * position / duration)));
      const resume = document.createElement('span');
      resume.className = 'zcontinue-resume';
      resume.textContent = `Resume · ${Math.floor(position / 60)} min  ·  ${percent}%`;
      label.append(resume);
      const progress = document.createElement('progress');
      progress.max = duration;
      progress.value = Math.max(0, Math.min(position, duration));
      progress.setAttribute('aria-label', `${percent}% watched`);
      label.append(progress);
    } else {
      const resume = document.createElement('span');
      resume.className = 'zcontinue-resume zcontinue-start';
      resume.textContent = 'Continue watching';
      label.append(resume);
    }
    card.append(label);
    return window.zorviContinueActions(card, row, refreshContinue);
  }

  if(artworkEnabled)window.addEventListener('zorvi:browse-style-changed',()=>{continueItems?.querySelectorAll('.zorvi-continue-card').forEach(card=>card.zorviUpdateArtwork?.());});
  async function refreshContinue() {
    if (!continueItems) return;
    const version = ++refreshVersion;
    try {
      const response = await fetchWithDeadline('/api/progress/continue', { credentials: 'same-origin', cache: 'no-store' }, 8000);
      if (version !== refreshVersion) return;
      if (response.status === 401) {
        signedIn = false;
        continueItems.replaceChildren();
        viewAll.hidden = true;
        const signIn = document.createElement('a');
        signIn.href = '/login?return=%2F%23continue-watching';
        signIn.textContent = 'Sign in';
        continueStatus.replaceChildren(signIn, ' to see your Continue Watching list.');
        continueStatus.hidden = false;
        return;
      }
      if (!response.ok) throw new Error('Progress unavailable');
      const data = await response.json();
      if (version !== refreshVersion) return;
      signedIn = true;
      const seen = new Set();
      const cards = [];
      for (const row of data.results || []) {
        const id = row.media_type + '-' + row.media_id;
        if (seen.has(id)) continue;
        seen.add(id);
        if (row.completed || row.continue_hidden) continue;
        const card = continueCard(row);
        if (!card) continue;
        cards.push(card);
        if (cards.length >= 8) break;
      }
      continueItems.replaceChildren(...cards);
      viewAll.hidden = !cards.length;
      continueStatus.hidden = Boolean(cards.length);
      if (!cards.length) continueStatus.textContent = 'Movies and episodes you start will appear here.';
    } catch {
      if (version === refreshVersion && !continueItems.children.length) {
        continueStatus.hidden = false;
        continueStatus.textContent = 'Could not load your watch list. Refresh to retry.';
      }
    }
  }

  function mediaIdentity(overlay){
    let mediaId='';
    try { mediaId=typeof currentDetail==='string'?currentDetail:''; }catch(_){}
    const match=/^(movie|tv)-([1-9]\d{0,9})$/.exec(mediaId);
    if(!match)return null;
    const season=match[1]==='tv'?Number(overlay.querySelector('[data-episode="season"]')?.value):0;
    const episode=match[1]==='tv'?Number(overlay.querySelector('[data-episode="episode"]')?.value):0;
    if(match[1]==='tv'&&(!Number.isInteger(season)||season<1||!Number.isInteger(episode)||episode<1))return null;
    const poster=document.getElementById('heroPoster')?.getAttribute('src')||'';
    const posterMatch=/^https:\/\/image\.tmdb\.org\/t\/p\/[^/]+(\/[A-Za-z0-9_.-]+)$/.exec(poster);
    return {
      media_type:match[1],media_id:Number(match[2]),season_number:season,episode_number:episode,
      title:document.getElementById('detailTitle')?.textContent?.trim()?.slice(0,250)||'Untitled',
      poster_path:posterMatch?.[1]||'',episode_title:''
    };
  }
  async function existingRecord(identity){
    try{
      const response=await fetchWithDeadline('/api/progress',{credentials:'same-origin',cache:'no-store'},8000);
      if(!response.ok)return null;
      const data=await response.json();
      return (data.results||[]).find(row=>row.media_type===identity.media_type &&
        row.media_id===identity.media_id && row.season_number===identity.season_number &&
        row.episode_number===identity.episode_number)||null;
    }catch(_){return null;}
  }
  function attach(video,overlay){
    if(processed.has(video))return;
    processed.add(video);
    let lastSavedAt=0,lastPosition=-1,restoring=true;
    const identity = mediaIdentity(overlay);
    const demoIsSelected=()=>{
      const pressed=overlay.querySelector('.zpv-source[aria-pressed="true"]');
      return pressed && /demo|sample video/i.test(pressed.textContent||'');
    };
    const send=async(force=false,ended=false)=>{
      if(!hasAccount() || !identity || restoring || demoIsSelected())return;
      const position=Number(video.currentTime),duration=Number(video.duration);
      if(!Number.isFinite(position)||!Number.isFinite(duration)||duration<1)return;
      if(position<0||position>duration+2)return;
      const now=Date.now();
      if(!force && (now-lastSavedAt<20000 || Math.abs(position-lastPosition)<3))return;
      if(force && !ended && Math.abs(position-lastPosition)<.5)return;
      lastSavedAt=now;lastPosition=position;
      const payload={...identity,position_seconds:Math.min(position,duration),duration_seconds:duration,completed:ended};
      try {
        const response = await fetch('/api/progress', {
          method:'PUT', credentials:'same-origin', keepalive:force,
          headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)
        });
        if (!response.ok) throw new Error(`Progress save failed (${response.status})`);
        void refreshContinue();
      } catch (_) {
        if (lastSavedAt === now) { lastSavedAt = 0; lastPosition = -1; }
      }
    };
    const restore = async () => {
      await sessionReady;
      if(!hasAccount() || !identity || demoIsSelected()){restoring=false;return;}
      const captured=identity;
      const record=await existingRecord(captured);
      // Never seek to a different episode if the controls changed during the request.
      const live=mediaIdentity(overlay);
      if(video.isConnected && record && live && record.media_type===live.media_type && record.media_id===live.media_id &&
        record.season_number===live.season_number && record.episode_number===live.episode_number &&
        !record.completed && Number.isFinite(record.position_seconds) && record.position_seconds>=5 &&
        record.position_seconds<video.duration-10){
        try{video.currentTime=record.position_seconds;}catch(_){}
      }
      restoring=false;
    };
    if (video.readyState >= 1) void restore();
    else video.addEventListener('loadedmetadata', restore, { once:true });
    video.addEventListener('timeupdate',()=>{void send();});
    video.addEventListener('pause',()=>{void send(true);});
    video.addEventListener('ended',()=>{void send(true,true);});
    const finalSave=()=>{if(video.isConnected)void send(true);};
    window.addEventListener('pagehide',finalSave,{once:true});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')finalSave();});
  }
  function scan(){
    const open = document.querySelectorAll('.zpv-overlay');
    open.forEach(overlay=>{
      overlay.querySelectorAll('video').forEach(video=>attach(video,overlay));
    });
    if (wasOpen && !open.length) void refreshContinue();
    wasOpen = Boolean(open.length);
  }
  let wasOpen = false;
  function hasAccount() {
    return typeof authReady !== 'undefined' && authReady ? Boolean(currentUser) : signedIn;
  }

  // Secure time data from providers that expose a documented player event API.
  // The player validates message origin and iframe identity before emitting this event.
  const reported = new WeakMap();
  document.addEventListener('zorvi:provider-progress', event => {
    const overlay = event.target;
    const data = event.detail;
    if (!overlay?.matches?.('.zpv-overlay') || !data || !hasAccount()) return;
    const identity = mediaIdentity(overlay);
    if (!identity || !['stellar','cinesrc','vidcore'].includes(data.source_id)) return;
    const position=Number(data.position_seconds),duration=Number(data.duration_seconds);
    if (!Number.isFinite(position) || !Number.isFinite(duration) || duration<1 ||
        duration>86400 || position<0 || position>duration+2 || position<5) return;
    const key=[identity.media_type,identity.media_id,identity.season_number,identity.episode_number,data.source_id].join(':');
    const previous=reported.get(overlay);
    const now=Date.now();
    if (!data.completed && previous?.key === key &&
        (now-previous.time<20000 || Math.abs(position-previous.position)<3)) return;
    reported.set(overlay,{key,time:now,position});
    void fetch('/api/progress', {method:'PUT',credentials:'same-origin',keepalive:Boolean(data.completed),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({...identity,
        position_seconds:Math.min(position,duration),duration_seconds:duration,
        completed:data.completed===true,source_id:data.source_id})
    }).then(response=>{if(response.ok)void refreshContinue();}).catch(()=>{});
  });
  let pendingOpen = Promise.resolve();
  let lastOpened = null;
  document.addEventListener('zorvi:embed-opened', event => {
    const overlay = event.target;
    if (!overlay.matches?.('.zpv-overlay')) return;
    const identity = mediaIdentity(overlay);
    if (!identity) return;
    const key = [identity.media_type, identity.media_id, identity.season_number, identity.episode_number].join(':');
    pendingOpen = pendingOpen.then(async () => {
      await sessionReady;
      if (!hasAccount()) { lastOpened = null; return; }
      const account = typeof currentUser !== 'undefined' ? currentUser?.id : null;
      if (lastOpened?.key === key && lastOpened.account === account && Date.now() - lastOpened.time < 15000) return;
      try {
        const response = await fetchWithDeadline('/api/progress/open', {
          method:'POST', credentials:'same-origin', keepalive:true, 
          headers:{'Content-Type':'application/json'}, body:JSON.stringify(identity)
        },8000);
        if (!response.ok) return;
        lastOpened = { key, account, time:Date.now() };
        void refreshContinue();
      } catch (_) { /* The next selection can retry. */ }
    });
  });
  new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});
  scan();
  void refreshContinue();
  window.addEventListener('pageshow', () => void refreshContinue());
  if(location.hostname==='zorvi.onrender.com'&&continueItems){let lastFocus=0;const refreshVisible=()=>{if(document.hidden||Date.now()-lastFocus<15000)return;lastFocus=Date.now();void refreshContinue();};document.addEventListener('visibilitychange',refreshVisible);window.addEventListener('focus',refreshVisible);}
})();
