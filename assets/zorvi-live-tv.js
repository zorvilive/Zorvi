'use strict';
(() => {
  const $ = id => document.getElementById(id);
  if (!$('zltv')) return;
  // Keep the country/channel interface; no directory attribution in the public UI.
  document.querySelector('#zltv .zltv-credit')?.remove();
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
  const qualitySelect = $('zltvQuality');
  const qualityInfo = $('zltvQualityInfo');
  const playerStatus = $('zltvPlayerStatus');
  const state = { country: '', page: 1, hasMore: false, query: '', current: null,
    sources: [], sourceIndex: 0, controller: null, hls: null, timer: null, listJob: 0,
    streamJob: 0, qualityPreference: 'auto', bestHeight: 0, shownHeight: 0,
    catalogVersion: '', lastCountry: '', currentPageIds: [], refreshJob: 0 };

  function option(value, label) { const o = document.createElement('option'); o.value = value; o.textContent = label; return o; }
  function node(tag, cls, text) { const el = document.createElement(tag); if(cls)el.className=cls; if(text!==undefined)el.textContent=text; return el; }
  function setMessage(text, visible = true) { playerStatus.textContent = text; playerStatus.hidden = !visible; }
  function storedCountry() { try { return localStorage.getItem('zorvi-live-tv-country') || ''; } catch { return ''; } }
  function saveCountry(value) { try { localStorage.setItem('zorvi-live-tv-country', value); } catch {} }
  function humanCountry(code) { return [...select.options].find(o => o.value === code)?.textContent || code; }
  function cleanupStream() {
    state.streamJob++;
    if(state.hls) { try { state.hls.destroy(); } catch {} state.hls=null; }
    video.pause(); video.removeAttribute('src'); video.load();
    embed.replaceChildren(); embed.hidden=true; video.hidden=false;
    qualitySelect.replaceChildren(option('auto', 'Auto'));
    qualitySelect.value = 'auto'; qualitySelect.disabled = true;
    state.bestHeight = 0; state.shownHeight = 0;
  }
  function closePlayer() {
    cleanupStream(); player.hidden=true; state.current=null; state.sources=[];
    grid.querySelectorAll('[aria-pressed="true"]').forEach(el=>el.setAttribute('aria-pressed','false'));
    qualityInfo.textContent = 'Select a channel to check the available picture quality.';
  }
  async function fetchJSON(url, signal) {
    const r=await fetch(url, { signal });
    if (!r.ok) throw new Error(r.status === 503 ? 'Live TV listings are temporarily unavailable. Please try again.' : 'Unable to load channels.');
    return r.json();
  }
  // Browser-side fallback: the service host may be unable to reach GitHub even
  // when a viewer can reach Famelack's read-only CDN. Never proxy, rewrite or
  // bypass third-party streams; only use HTTPS browser-compatible URLs.
  const backupCache = new Map();
  function publicHttps(input) {
    if(typeof input !== 'string' || input.length > 2048) return null;
    try { const u = new URL(input); return u.protocol === 'https:' && !u.username && !u.password && !u.port
      && u.hostname.includes('.') && !/^(?:localhost|127\.|10\.|192\.168\.|172\.)/.test(u.hostname)
      ? u : null; } catch { return null; }
  }
  function advertisedHeight(meta) {
    if (!meta || typeof meta !== 'object') return 0;
    const n = Number(meta.height || meta.videoHeight || 0);
    if (Number.isFinite(n) && n >= 144 && n <= 4320) return Math.round(n);
    const hints = [meta.quality, meta.resolution, meta.label, meta.name].filter(x => x != null).join(' ');
    const match = hints.match(/\b(2160|1440|1080|720|576|540|480|360|240)p\b/i);
    return match ? Number(match[1]) : 0;
  }
  function advertisedQuality(meta) {
    const height = advertisedHeight(meta);
    return height ? height + 'p' : '';
  }
  function backupSources(channel) {
    if(!channel || typeof channel !== 'object' || channel.drm || channel.requiresAuth || channel.requiresLogin
      || channel.subscriptionRequired || channel.loginRequired || channel.paywalled
      || channel.referrer || channel.user_agent) return [];
    const src = channel.sources && typeof channel.sources === 'object' ? channel.sources : {};
    const candidates = [];
    const push = x => {
      if(Array.isArray(x)) candidates.push(...x.slice(0, 10));
      else if(typeof x === 'string') candidates.push(x);
    };
    push(src.streams); push(src.youtube); push(src.youtubes); push(src.embeds);
    push(channel.stream_urls); push(channel.youtube_urls); push(channel.streams); push(channel.youtube); push(channel.youtubes);
    if(!candidates.length) push(channel.streams);
    const found = []; const seen = new Set();
    for(const candidate of candidates) {
      if(found.length >= 5) break;
      if(candidate && typeof candidate === 'object' && (candidate.drm || candidate.referrer
        || candidate.user_agent || candidate.requiresAuth || candidate.subscriptionRequired))continue;
      const url=publicHttps(typeof candidate === 'string' ? candidate : candidate?.url);
      if(!url) continue;
      let type = /\.m3u8?$/i.test(url.pathname) ? 'hls' : /\.mp4$/i.test(url.pathname) ? 'mp4'
        : /\.webm$/i.test(url.pathname) ? 'webm' : '';
      let href=url.href;
      if(!type) {
        const host=url.hostname.replace(/^www\./, '');
        let id='';
        if(host==='youtu.be') id=url.pathname.split('/')[1] || '';
        else if(['youtube.com','m.youtube.com','youtube-nocookie.com'].includes(host))
          id=url.pathname === '/watch' ? url.searchParams.get('v') || '' : /^\/(?:embed|live)\//.test(url.pathname) ? url.pathname.split('/')[2] : '';
        if(!/^[A-Za-z0-9_-]{11}$/.test(id)) continue;
        type='youtube'; href='https://www.youtube-nocookie.com/embed/'+id;
      }
      if(seen.has(href))continue;seen.add(href);
      const meta = candidate && typeof candidate === 'object' ? candidate : {};
      found.push({type,url:href,label:'Live stream',geoRestricted:channel.isGeoBlocked===true,
        advertisedQuality:advertisedQuality(meta), _height:advertisedHeight(meta), _index:found.length});
    }
    return found.sort((a,b)=>b._height-a._height || a._index-b._index)
      .map(({_height,_index,...source})=>source);
  }
  function unpackBackup(json) {
    if(Array.isArray(json))return json;
    if(json && typeof json==='object')for(const name of ['channels','data','entries','items','results']) {
      if(Array.isArray(json[name]))return json[name];
      if(Array.isArray(json[name]?.channels))return json[name].channels;
    }
    throw new Error('Live TV backup format changed');
  }
  async function backupCountry(code, signal) {
    if(backupCache.has(code))return backupCache.get(code);
    const slug=code==='GB'?'uk':code.toLowerCase();
    const urls=[
      'https://cdn.jsdelivr.net/gh/famelack/famelack-data@main/tv/countries/'+slug+'.json',
      'https://raw.githubusercontent.com/famelack/famelack-data/main/tv/countries/'+slug+'.json'
    ];
    let lastError;
    for(const url of urls) {
      try {
        const response=await fetch(url,{signal,mode:'cors'});
        if(!response.ok)throw new Error('Backup source '+response.status);
        const json=unpackBackup(await response.json());
        const list=[];
        for(const [index,item] of json.slice(0,4000).entries()) {
          const name=String(item?.name || item?.title || '').trim().slice(0,110);
          if(!name || item?.closed || item?.is_nsfw)continue;
          const sources=backupSources(item);
          if(!sources.length)continue;
          list.push({id:'backup-'+code+'-'+index,name,category:String(item.category || item.categories?.[0] || item.group || 'Live TV').slice(0,50),
            logo:publicHttps(item.logo_url || item.logo || item.image || item.thumbnail)?.href || '',
            geoRestricted:item.isGeoBlocked===true,_sources:sources});
        }
        list.sort((a,b)=>a.name.localeCompare(b.name));
        backupCache.set(code,list);
        return list;
      } catch(err) {if(signal?.aborted)throw err;lastError=err;}
    }
    // Final browser-side recovery using IPTV-org public country playlists.
    // No stream proxying, geo-unblocking or DRM workarounds.
    try {
      const slug=code==='GB'?'uk':code.toLowerCase();
      const response=await fetch('https://iptv-org.github.io/iptv/countries/'+slug+'.m3u',
        {signal,mode:'cors'});
      if(!response.ok)throw new Error('Alternate country feed unavailable');
      const body=await response.text();
      if(body.length>8*1024*1024 || !body.startsWith('#EXTM3U'))throw new Error('Invalid country playlist');
      const entries=[];
      let meta=null;
      for(const line of body.split(/\r?\n/)){
        const raw=line.trim();
        if(raw.startsWith('#EXTINF:')){
          const value=key=>raw.match(new RegExp('(?:^|\\s)'+key+'="([^"]{0,200})"','i'))?.[1]||'';
          meta={name:raw.slice(raw.indexOf(',')+1).trim(),logo:value('tvg-logo'),category:value('group-title')};
        }else if(raw && !raw.startsWith('#') && meta){
          const url=publicHttps(raw);
          if(url && /\.(?:m3u8?|mp4|webm)$/i.test(url.pathname) && meta.name){
            entries.push({id:'backup-'+code+'-iptv-'+entries.length,
              name:meta.name.slice(0,110),logo:publicHttps(meta.logo)?.href||'',
              category:meta.category.slice(0,50)||'Live TV',
              geoRestricted:false,_sources:[{url:url.href,
                type:/\.m3u8?$/i.test(url.pathname)?'hls':/\.mp4$/i.test(url.pathname)?'mp4':'webm',
                label:'Live stream'}]});
          }
          meta=null;
          if(entries.length>=4000)break;
        }
      }
      if(!entries.length)throw new Error('No playable channels in alternate feed');
      entries.sort((a,b)=>a.name.localeCompare(b.name));
      backupCache.set(code,entries);
      return entries;
    }catch(err){if(signal?.aborted)throw err;throw lastError || err;}
  }
  async function fallbackPage(country, query, page, signal) {
    const channels=await backupCountry(country,signal);
    const term=query.toLocaleLowerCase();
    const all=term ? channels.filter(c=>(c.name+' '+c.category).toLocaleLowerCase().includes(term)) : channels;
    const limit=48;
    return {channels:all.slice((page-1)*limit,page*limit),count:all.length,hasMore:page*limit<all.length,backup:true};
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
      let data;
      try { data=await fetchJSON(url,controller.signal); }
      catch(apiError) {
        if(controller.signal.aborted)throw apiError;
        try {data=await fallbackPage(state.country,state.query,state.page,controller.signal);}
        catch {throw apiError;}
      }
      if(job!==state.listJob)return;
      // A 200 response with no entries can mean that an older backend parser
      // discarded all stream_urls fields. Try the client fallback before blanking.
      if(!data.count && !data.channels?.length && !data.backup) {
        try { const alternative=await fallbackPage(state.country,state.query,state.page,controller.signal);
          if(alternative.count) data=alternative; } catch {}
      }
      if(job!==state.listJob)return;
      const oldIds = !append && state.lastCountry === state.country ? state.currentPageIds : [];
      const incoming = Array.isArray(data.channels) ? data.channels : [];
      if(!append)grid.replaceChildren();
      for(const ch of incoming)grid.append(card(ch));
      if(!append) {
        const ids = incoming.map(c=>c.id);
        const newCount = oldIds.length && !state.query ? ids.filter(id=>!oldIds.includes(id)).length : 0;
        state.currentPageIds = ids;
        state.lastCountry = state.country;
        if(newCount)state.newChannels = newCount;
      }
      if(typeof data.version === 'string' && data.version)state.catalogVersion = data.version;
      state.hasMore=Boolean(data.hasMore);
      more.hidden=!state.hasMore;
      browse.textContent=data.count ? (state.newChannels ? state.newChannels+' newly available · ' : '') + data.count+' available channels · '+humanCountry(state.country)+(data.stale?' · Cached listings':data.fallback || data.backup?' · Backup feed':'') : 'No compatible streams listed for '+humanCountry(state.country)+'. Try another location.';
      state.newChannels = 0;
    } catch(err) {
      if(controller.signal.aborted || job!==state.listJob)return;
      browse.textContent=err.message || 'Unable to load live channels.';
      if(!append){ grid.replaceChildren(); const btn=node('button','zltv-action','Try again');btn.type='button';btn.addEventListener('click',()=>void loadChannels(false));grid.append(btn); }
    }
  }
  // Refresh the selected country's catalog automatically. The current video
  // source is never replaced mid-playback; only the channel cards are updated.
  async function checkForNewChannels() {
    if(document.hidden || !state.country || state.controller?.signal?.aborted) return;
    const thisJob = ++state.refreshJob;
    const country = state.country;
    try {
      const data = await fetchJSON('/api/live-tv/updates?country='+encodeURIComponent(country));
      if(thisJob!==state.refreshJob || country!==state.country || data.stale) return;
      if(!state.catalogVersion) {
        state.catalogVersion = data.version || '';
        // A browser-only fallback can recover to the site's proper API later.
        if(state.currentPageIds.length) await loadChannels(false);
        return;
      }
      if(data.version && data.version !== state.catalogVersion) {
        state.catalogVersion = data.version;
        state.page=1;
        await loadChannels(false);
      }
    }catch{/* preserve the last good grid when the upstream directory is down */}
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
  function showQuality(text) { qualityInfo.textContent=text; }
  function currentSourceInfo() {
    const source = state.sources[state.sourceIndex];
    return source && state.sources.length > 1 ? 'Source '+(state.sourceIndex+1)+' of '+state.sources.length+' · ' : '';
  }
  function sourceHint() {
    const src=state.sources[state.sourceIndex];
    return src?.advertisedQuality ? ' · Listed '+src.advertisedQuality+' (not verified)' : '';
  }
  function updateQualityNotice() {
    const source = state.sources[state.sourceIndex]; if (!source) return;
    const prefix=currentSourceInfo();
    if(source.type==='youtube') {showQuality(prefix+'YouTube controls the available quality.');return;}
    const hls=state.hls;
    if (hls && Array.isArray(hls.levels) && hls.levels.length) {
      const best=Math.max(0,...hls.levels.map(level=>Number(level.height)||0));
      let selected = Number(hls.currentLevel);
      if(selected<0 || !hls.levels[selected])selected = Number(hls.loadLevel);
      const now=selected>=0 && hls.levels[selected] ? Number(hls.levels[selected].height)||0 : 0;
      const mode = qualitySelect.value==='auto' ? 'Auto' : qualitySelect.selectedOptions[0]?.textContent||'Selected';
      const range=best ? 'Up to '+best+'p available' : 'Multiple stream qualities';
      showQuality(prefix+range+' · '+mode+(now?' · Now '+now+'p':'')+sourceHint());
      return;
    }
    const height=Number(video.videoHeight)||0;
    showQuality(prefix+(height ? 'Video '+height+'p (measured)' :
      source.type==='hls' ? 'Quality managed by your browser' : 'Fixed-quality source; resolution not reported')+sourceHint());
  }
  function setupQualityLevels(hls) {
    const levels=Array.isArray(hls.levels)?hls.levels:[];
    const ranked=levels.map((l,i)=>({i,height:Number(l.height)||0,bitrate:Number(l.bitrate)||0}))
      .sort((a,b)=>b.height-a.height || b.bitrate-a.bitrate);
    const options=[option('auto','Auto (recommended)')];
    if(ranked.length>1) {
      options.push(option('best','Best available'));
      const seen=new Set();
      for(const level of ranked) {
        if(level.height<144||seen.has(level.height))continue;
        seen.add(level.height);
        options.push(option('level-'+level.i,level.height+'p'));
      }
    }
    qualitySelect.replaceChildren(...options);
    qualitySelect.disabled=ranked.length<=1;
    const requested=state.qualityPreference;
    if(requested==='best' && ranked.length>1) qualitySelect.value='best';
    else if(requested.startsWith('level-') && [...qualitySelect.options].some(o=>o.value===requested)) qualitySelect.value=requested;
    else qualitySelect.value='auto';
    applyQualityPreference();
    updateQualityNotice();
  }
  function applyQualityPreference() {
    const hls=state.hls; if(!hls)return;
    const selection=qualitySelect.value;
    if(selection==='auto') hls.nextLevel=-1;
    else if(selection==='best') {
      const levels=hls.levels||[];
      const ranked=levels.map((l,i)=>({i,h:Number(l.height)||0,b:Number(l.bitrate)||0}))
        .sort((a,b)=>b.h-a.h||b.b-a.b);
      if(ranked[0]) hls.nextLevel=ranked[0].i;
    } else if(/^level-\d+$/.test(selection)) {
      const i=Number(selection.slice(6));if(i>=0&&i<(hls.levels||[]).length) hls.nextLevel=i;
    }
    updateQualityNotice();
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
    cleanupStream();
    const streamJob=state.streamJob;
    state.sourceIndex=index;
    showControls();
    setMessage('Connecting to '+state.current.name+'…');
    updateQualityNotice();
    try {
      if(src.type==='youtube'){
        video.hidden=true; embed.hidden=false;
        const frame=document.createElement('iframe');frame.title=state.current.name+' live broadcast';
        // Shield limits external player pop-ups and unwanted top-page navigation.
        // It cannot strip ads rendered within YouTube itself.
        try {
          if (localStorage.getItem('zorvi:shield:mode') !== 'compatibility')
            frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation allow-pointer-lock');
        } catch (_) {
          frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms allow-presentation allow-pointer-lock');
        }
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
      if(src.type==='hls') {
        const nativeSupport=Boolean(video.canPlayType('application/vnd.apple.mpegurl'));
        let Hls=null;
        try { Hls=await loadHlsLibrary(); } catch(err) { if(!nativeSupport)throw err; }
        if(streamJob!==state.streamJob || player.hidden)return;
        if(Hls && Hls.isSupported()) {
        // Automatic HLS adaptation is the safest default; do not cap quality to a small player box.
        const hls=new Hls({enableWorker:true,lowLatencyMode:false,capLevelToPlayerSize:false,
          maxBufferLength:30});state.hls=hls;
        hls.on(Hls.Events.MANIFEST_PARSED,async()=>{
          if(state.hls!==hls || streamJob!==state.streamJob || player.hidden)return;
          setupQualityLevels(hls);
          try {await video.play();setMessage('',false)}
          catch {setMessage('Press Play to start this channel.');}
          setPlayingUI();updateQualityNotice();
        });
        if(Hls.Events.LEVEL_SWITCHED)hls.on(Hls.Events.LEVEL_SWITCHED,()=>{
          if(state.hls===hls)updateQualityNotice();
        });
        hls.on(Hls.Events.ERROR,(_ev,data)=>{if(data.fatal && state.hls===hls)
          setMessage('This channel failed to play. Try the next source.');});
        hls.loadSource(src.url);hls.attachMedia(video);
        // Do not call video.play() before the HLS manifest is attached.
        } else if(nativeSupport) {
          video.src=src.url;
          try { await video.play();setMessage('',false); }
          catch {setMessage('Press Play to start this channel.');}
          if(streamJob===state.streamJob){setPlayingUI();updateQualityNotice();}
        } else throw new Error('This TV stream is not supported by your browser.');
      } else {
        video.src=src.url;
        try {await video.play();setMessage('',false)}
        catch {setMessage('Press Play to start this channel. Your browser may block automatic playback.');}
        if(streamJob===state.streamJob) {setPlayingUI();updateQualityNotice();}
      }
    }catch(err){if(streamJob===state.streamJob)
      setMessage(err.message||'Unable to play this channel. Try another source.');}
  }
  async function openChannel(channel,button) {
    closePlayer(); state.current=channel; player.hidden=false;
    grid.querySelectorAll('.zltv-card').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    $('zltvPlayingTitle').textContent=channel.name;
    $('zltvPlayingMeta').textContent=humanCountry(state.country)+' · '+(channel.category||'Live TV')+(channel.geoRestricted?' · Region limited':'');
    setMessage('Loading '+channel.name+'…');player.scrollIntoView({behavior:'smooth',block:'nearest'});
    const chosenCountry=state.country;
    try {
      const data=Array.isArray(channel._sources) ? {sources:channel._sources} :
        await fetchJSON('/api/live-tv/channels/'+encodeURIComponent(chosenCountry)+'/'+channel.id+'/sources');
      if(state.current?.id!==channel.id || state.country!==chosenCountry)return;
      state.sources=Array.isArray(data.sources)?data.sources:[];
      // The backend puts a higher *advertised* resolution first when the dataset supplies it.
      // A source without metadata is not falsely labelled HD.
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
    state.country=code;saveCountry(code);state.page=1;state.query='';find.value='';
    state.catalogVersion='';state.lastCountry='';state.currentPageIds=[];state.refreshJob++;
    closePlayer();void loadChannels(false);
  });
  more.addEventListener('click',()=>{state.page++;void loadChannels(true)});
  $('zltvClose').addEventListener('click',()=>{closePlayer();select.focus()});
  playButton.addEventListener('click',()=>void togglePlay());
  muteButton.addEventListener('click',()=>{video.muted=!video.muted;setPlayingUI();showControls()});
  retryButton.addEventListener('click',()=>{
    if(!state.sources.length)return;
    void loadSource((state.sourceIndex+1)%state.sources.length);
  });
  qualitySelect.addEventListener('change',()=>{
    state.qualityPreference=qualitySelect.value;
    applyQualityPreference();
    showControls();
  });
  $('zltvFullscreen').addEventListener('click',()=>{if(document.fullscreenElement)void document.exitFullscreen();else if(wrap.requestFullscreen)void wrap.requestFullscreen();showControls()});
  video.addEventListener('playing',()=>{setMessage('',false);setPlayingUI();updateQualityNotice();showControls()});
  video.addEventListener('loadedmetadata',updateQualityNotice);
  video.addEventListener('resize',updateQualityNotice);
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
  // No manual Refresh button needed: check every four minutes and when the
  // viewer returns to Zorvi. Browser throttling may delay backgrounded tabs.
  const catalogTimer=setInterval(()=>void checkForNewChannels(),4*60*1000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkForNewChannels()});
  window.addEventListener('focus',()=>void checkForNewChannels());
  window.addEventListener('pagehide',()=>clearInterval(catalogTimer),{once:true});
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
