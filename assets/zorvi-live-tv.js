'use strict';
(() => {
  const $ = id => document.getElementById(id);
  if (!$('zltv')) return;
  const select = $('zltvCountry');
  const grid = $('zltvGrid');
  const browse = $('zltvBrowseStatus');
  const find = $('zltvFind');
  const more = $('zltvLoadMore');
  const player = $('zltvPlayer');
  const video = $('zltvVideo');
  const embed = $('zltvEmbed');
  const wrap = $('zltvVideoWrap');
  const controls = $('zltvControls');
  const playButton = $('zltvPlay');
  const muteButton = $('zltvMute');
  const retryButton = $('zltvRetry');
  const playerStatus = $('zltvPlayerStatus');
  const state = { country: '', page: 1, hasMore: false, query: '', current: null,
    sources: [], sourceIndex: 0, controller: null, hls: null, timer: null, listJob: 0 };

  function option(value, label) { const o = document.createElement('option'); o.value = value; o.textContent = label; return o; }
  function node(tag, cls, text) { const el = document.createElement(tag); if(cls)el.className=cls; if(text!==undefined)el.textContent=text; return el; }
  function setMessage(text, visible = true) { playerStatus.textContent = text; playerStatus.hidden = !visible; }
  function storedCountry() { try { return localStorage.getItem('zorvi-live-tv-country') || ''; } catch { return ''; } }
  function saveCountry(value) { try { localStorage.setItem('zorvi-live-tv-country', value); } catch {} }
  function humanCountry(code) { return [...select.options].find(o => o.value === code)?.textContent || code; }
  function cleanupStream() {
    if(state.hls) { try { state.hls.destroy(); } catch {} state.hls=null; }
    video.pause(); video.removeAttribute('src'); video.load();
    embed.replaceChildren(); embed.hidden=true; video.hidden=false;
  }
  function closePlayer() {
    cleanupStream(); player.hidden=true; state.current=null; state.sources=[];
    grid.querySelectorAll('[aria-pressed="true"]').forEach(el=>el.setAttribute('aria-pressed','false'));
  }
  async function fetchJSON(url, signal) {
    const r=await fetch(url, { signal });
    if (!r.ok) throw new Error(r.status === 503 ? 'Channel directory temporarily unavailable.' : 'Unable to load channels.');
    return r.json();
  }
  function card(channel) {
    const b=node('button','zltv-card'); b.type='button'; b.setAttribute('aria-pressed', String(state.current?.id===channel.id));
    b.setAttribute('aria-label','Watch '+channel.name);
    const logo=channel.logo ? document.createElement('img') : node('span','zltv-logo zltv-logo-fallback','✦');
    if(channel.logo) { logo.className='zltv-logo'; logo.src=channel.logo; logo.loading='lazy'; logo.alt=''; logo.referrerPolicy='no-referrer'; logo.addEventListener('error',()=>logo.replaceWith(node('span','zltv-logo zltv-logo-fallback','✦')),{once:true}); }
    const box=node('span','zltv-card-content'); box.append(node('span','zltv-card-title',channel.name));
    const note=(channel.category || 'Live TV')+(channel.geoRestricted?' · Region limited':'');
    box.append(node('span','zltv-card-type',note));
    b.append(logo,box);
    b.addEventListener('click',()=>void openChannel(channel,b));
    return b;
  }
  async function loadChannels(append=false) {
    if(!state.country)return;
    const job=++state.listJob;
    if(state.controller)state.controller.abort();
    const controller=new AbortController(); state.controller=controller;
    browse.textContent='Loading live channels…'; more.hidden=true;
    const url='/api/live-tv/channels?country='+encodeURIComponent(state.country)+'&page='+state.page+'&q='+encodeURIComponent(state.query);
    try {
      const data=await fetchJSON(url,controller.signal);
      if(job!==state.listJob)return;
      if(!append)grid.replaceChildren();
      for(const ch of data.channels || [])grid.append(card(ch));
      state.hasMore=Boolean(data.hasMore);
      more.hidden=!state.hasMore;
      browse.textContent=data.count ? data.count+' available channels · '+humanCountry(state.country) : 'No compatible streams listed for '+humanCountry(state.country)+'. Try another location.';
    } catch(err) {
      if(controller.signal.aborted || job!==state.listJob)return;
      browse.textContent=err.message || 'Unable to load live channels.';
      if(!append){ grid.replaceChildren(); const btn=node('button','zltv-action','Try again');btn.type='button';btn.addEventListener('click',()=>void loadChannels(false));grid.append(btn); }
    }
  }
  function showControls() {
    controls.classList.remove('zltv-controls-hidden');
    clearTimeout(state.timer);
    if (!player.hidden) state.timer=setTimeout(()=>{
      if (!controls.contains(document.activeElement)) controls.classList.add('zltv-controls-hidden');
    },5000);
  }
  function setPlayingUI() {
    playButton.textContent=video.paused?'▶ Play':'❚❚ Pause';
    muteButton.textContent=video.muted?'Unmute':'Mute';
  }
  function loadHlsLibrary() {
    if(window.Hls)return Promise.resolve(window.Hls);
    if(window.__zltvHlsPromise)return window.__zltvHlsPromise;
    window.__zltvHlsPromise=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.async=true;
      script.src='https://cdn.jsdelivr.net/npm/hls.js@1.7.4/dist/hls.min.js';
      script.onload=()=>window.Hls?resolve(window.Hls):reject(new Error('HLS player unavailable'));
      script.onerror=()=>reject(new Error('HLS player could not load'));
      document.head.append(script);
    }).catch(err=>{window.__zltvHlsPromise=null;throw err;});
    return window.__zltvHlsPromise;
  }
  async function loadSource(index) {
    const src=state.sources[index];if(!src)return setMessage('No compatible player is available for this channel.');
    state.sourceIndex=index;
    cleanupStream();
    showControls();
    setMessage('Connecting to '+state.current.name+'…');
    try {
      if(src.type==='youtube'){
        video.hidden=true; embed.hidden=false;
        const frame=document.createElement('iframe');frame.title=state.current.name+' live broadcast';
        frame.loading='eager';frame.referrerPolicy='strict-origin-when-cross-origin';
        frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;
        frame.src=src.url+(src.url.includes('?')?'&':'?')+'autoplay=1';
        embed.append(frame);
        playButton.disabled=true;muteButton.disabled=true;
        setMessage('',false);
        return;
      }
      playButton.disabled=false;muteButton.disabled=false;
      video.autoplay=true;video.controls=false;video.playsInline=true;
      if(src.type==='hls'&&!video.canPlayType('application/vnd.apple.mpegurl')) {
        const Hls=await loadHlsLibrary();
        if(state.sources[state.sourceIndex]!==src || player.hidden)return;
        if(!Hls.isSupported())throw new Error('This TV stream is not supported by your browser.');
        const hls=new Hls({enableWorker:true,lowLatencyMode:true,maxBufferLength:20});state.hls=hls;
        hls.loadSource(src.url);hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, async () => {
          if (state.hls !== hls || player.hidden) return;
          try { await video.play();setMessage('',false); }
          catch { setMessage('Press Play to start this channel.'); }
          setPlayingUI();
        });
        hls.on(Hls.Events.ERROR,(_ev,data)=>{ if(data.fatal) setMessage('This channel failed to play. Try the next source.'); });
      } else video.src=src.url;
      try { await video.play(); setMessage('',false); }
      catch { setMessage('Press Play to start this channel. Your browser may block automatic playback.'); }
      setPlayingUI();
    }catch(err){setMessage(err.message||'Unable to play this channel. Try another source.');}
  }
  async function openChannel(channel,button) {
    closePlayer(); state.current=channel; player.hidden=false;
    grid.querySelectorAll('.zltv-card').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    $('zltvPlayingTitle').textContent=channel.name;
    $('zltvPlayingMeta').textContent=humanCountry(state.country)+' · '+(channel.category||'Live TV')+(channel.geoRestricted?' · Region limited':'');
    setMessage('Loading '+channel.name+'…');player.scrollIntoView({behavior:'smooth',block:'nearest'});
    const chosenCountry=state.country;
    try {
      const data=await fetchJSON('/api/live-tv/channels/'+encodeURIComponent(chosenCountry)+'/'+channel.id+'/sources');
      if(state.current?.id!==channel.id || state.country!==chosenCountry)return;
      state.sources=Array.isArray(data.sources)?data.sources:[];
      if(!state.sources.length)return setMessage('No playable source is available for this channel.');
      await loadSource(0);
    } catch {if(state.current?.id===channel.id)setMessage('The channel cannot be loaded right now. Please try another.');}
  }
  async function togglePlay() {
    if(!state.current||!state.sources.length || state.sources[state.sourceIndex]?.type==='youtube')return;
    try { if(video.paused){await video.play();setMessage('',false)}else video.pause(); }
    catch{setMessage('Playback was blocked or the channel is unavailable. Try another source.');}
    setPlayingUI();showControls();
  }
  let searchTimer;
  find.addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{state.query=find.value.trim().slice(0,80);state.page=1;void loadChannels(false)},280)});
  select.addEventListener('change',()=>{
    const code=select.value;if(!code)return;
    state.country=code;saveCountry(code);state.page=1;state.query='';find.value='';closePlayer();void loadChannels(false);
  });
  more.addEventListener('click',()=>{state.page++;void loadChannels(true)});
  $('zltvClose').addEventListener('click',()=>{closePlayer();select.focus()});
  playButton.addEventListener('click',()=>void togglePlay());
  muteButton.addEventListener('click',()=>{video.muted=!video.muted;setPlayingUI();showControls()});
  retryButton.addEventListener('click',()=>{
    if(!state.sources.length)return;
    void loadSource((state.sourceIndex+1)%state.sources.length);
  });
  $('zltvFullscreen').addEventListener('click',()=>{if(document.fullscreenElement)void document.exitFullscreen();else if(wrap.requestFullscreen)void wrap.requestFullscreen();showControls()});
  video.addEventListener('playing',()=>{setMessage('',false);setPlayingUI();showControls()});
  video.addEventListener('pause',setPlayingUI);
  video.addEventListener('error',()=>{if(state.current)setMessage('This feed is unavailable or blocked here. Try next source.');setPlayingUI()});
  ['mousemove','pointerdown','touchstart','focusin','keydown'].forEach(evt=>wrap.addEventListener(evt,showControls,{passive:evt!=='keydown'}));
  document.addEventListener('keydown',event=>{
    if(player.hidden)return;
    if(event.key==='Escape' && document.activeElement?.tagName!=='SELECT') {closePlayer();return;}
    if(['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
    if(event.key.toLowerCase()==='m') {video.muted=!video.muted;setPlayingUI()}
    if(event.key.toLowerCase()==='f') $('zltvFullscreen').click();
  });
  void(async()=>{
    try{
      const data=await fetchJSON('/api/live-tv/countries');
      const list=Array.isArray(data.countries)?data.countries:[];
      for(const c of list)if(/^[A-Z]{2}$/.test(c.code))select.append(option(c.code,c.name));
      const locale=(navigator.language||'').split('-')[1]?.toUpperCase()||'';
      const preferred=storedCountry();
      const defaultCountry=[preferred,locale,'GB'].find(x=>x && [...select.options].some(o=>o.value===x));
      if(defaultCountry){select.value=defaultCountry;state.country=defaultCountry;void loadChannels(false)}
    }catch{browse.textContent='Live TV countries could not load. Refresh to try again.'}
  })();
})();
