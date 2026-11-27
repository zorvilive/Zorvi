'use strict';
/* Dedicated web/mobile TV guide. Never loaded by Fire TV, /tv or /sports. */
(() => {
  const $ = id => document.getElementById(id);
  if (!$('zwltApp')) return;
  const liveRetryPreview=location.hostname.toLowerCase()==='zorvi.onrender.com';
  const quick = [
    ['US','🇺🇸','United States'],['GB','🇬🇧','United Kingdom'],['CA','🇨🇦','Canada'],['AU','🇦🇺','Australia'],
    ['IN','🇮🇳','India'],['FR','🇫🇷','France'],['DE','🇩🇪','Germany'],['MX','🇲🇽','Mexico']
  ];
  const state = { country:'', name:'', page:1, query:'', category:'', filter:'all', rows:[],
    counts:0, hasMore:false, categories:[], listJob:0, streamJob:0, listAbort:null,
    channel:null, sources:[], sourceIndex:0, hls:null, searchTimer:null, refreshTimer:null,
    favorites:{}, inFlight:false, countryFocus:null, categoryCounts:{}, categoryOpen:false, member:false };
  const el = (tag, cls, text) => { const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e; };
  const opt = (value,text) => {const e=document.createElement('option');e.value=value;e.textContent=text;return e;};
  const get = async (path, {signal}={}) => {
    const response=await fetch(path,{cache:'no-store',credentials:'same-origin',signal});
    const data=await response.json().catch(()=>({}));
    if(response.status===401 && path.startsWith('/api/web-live/')) showMemberGate();
    if(!response.ok)throw Error(data.error || 'Live TV is temporarily unavailable.');
    return data;
  };
  const safeHref = value => {try{const u=new URL(value);return u.protocol==='https:' && !u.username && !u.password ? u.href : ''; }catch{return '';} };
  // A guest cannot load country listings or source URLs, even if they bypass
  // this interface: the server checks the real signed-in cookie for every API.
  function showMemberGate() {
    state.member=false;
    document.body.classList.add('zwlt-gated');
    resetPlayer();
    $('zwltMemberGate').hidden=false;
    $('zwltGateActions').hidden=false;
    $('zwltGateRetry').hidden=true;
    $('zwltGateStatus').textContent='A free account is required to use Zorvi Live TV.';
    $('zwltHero').hidden=true;
    $('zwltGuide').hidden=true;
    $('zwltCountryCover').hidden=true;
    document.body.style.overflow='';
  }
  function showVerificationError() {
    state.member=false;
    document.body.classList.add('zwlt-gated');
    $('zwltGateActions').hidden=true;
    $('zwltGateRetry').hidden=false;
    $('zwltGateStatus').textContent='We could not check your sign-in. Check your connection and try again.';
    $('zwltMemberGate').hidden=false;
    $('zwltHero').hidden=true;
    $('zwltCountryCover').hidden=true;
    $('zwltGuide').hidden=true;
    document.body.style.overflow='';
  }
  function revealMemberGuide() {
    state.member=true;
    document.body.classList.remove('zwlt-gated');
    $('zwltMemberGate').hidden=true;
    $('zwltHero').hidden=false;
  }
  function readFavorites() {
    try {const value=JSON.parse(localStorage.getItem('zorvi-web-live-favorites-v1')||'{}');
      return value && typeof value==='object' && !Array.isArray(value) ? value : {};
    }catch{return {};}
  }
  state.favorites=readFavorites();
  function saveFavorites() {
    try {localStorage.setItem('zorvi-web-live-favorites-v1',JSON.stringify(state.favorites));}catch{}
  }
  function favoriteRows() {
    const value=state.favorites[state.country];return value && typeof value==='object' ? Object.values(value) : [];
  }
  function isFavorite(row) {return Boolean(state.favorites[state.country]?.[row.id]);}
  function toggleFavorite(row) {
    const bucket=state.favorites[state.country] || (state.favorites[state.country]={});
    if(bucket[row.id])delete bucket[row.id];
    else bucket[row.id]={id:row.id,name:row.name,category:row.category,browseCategory:row.browseCategory,
      is247:row.is247,description:row.description,country:row.country,
      logo:row.logo,providers:row.providers,sourceCount:row.sourceCount,hasExternal:row.hasExternal,guide:row.guide||[]};
    saveFavorites();drawRows();
  }
  function timeStr(date) {
    try {return new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit'}).format(new Date(date));}
    catch{return '';}
  }
  function readableTime() {
    $('zwltTimeLocal').textContent='Your time · '+timeStr(Date.now());
    $('zwltSlot0').textContent='ON NOW / CHANNEL DETAILS';
  }
  function visibleRows() {
    let list=state.filter==='favorites' ? favoriteRows():state.rows;
    if(state.filter==='favorites') {
      const search=state.query.trim().toLowerCase();
      list=list.filter(r=>(!search || (r.name+' '+r.category+' '+(r.description||'')).toLowerCase().includes(search)) &&
        (!state.category||r.browseCategory===state.category));
    }
    if(state.filter==='playable')list=list.filter(r=>r.sourceCount>0);
    return list;
  }
  function currentProgramme(row) {
    const programmes=Array.isArray(row.guide)?row.guide:[];
    const now=Date.now();
    return programmes.find(p=>
      p.title && p.title.trim() &&
      Number.isFinite(Date.parse(p.start)) && Number.isFinite(Date.parse(p.end)) &&
      Date.parse(p.start)<=now && Date.parse(p.end)>now
    ) || null;
  }
  function progressWidth(p) {
    if(!p)return 0;
    const start=new Date(p.start).getTime(),end=new Date(p.end).getTime();
    return end>start?Math.max(0,Math.min(100,Math.round((Date.now()-start)/(end-start)*100))):0;
  }
  function describeChannel(row) {
    return row.description || (row.name+' is listed under '+(row.category||'Live TV')+'. Select it to see available sources.');
  }
  function progCell(program,kind,row) {
    const c=el('div','zwlt-programme'+(kind==='now' && program?' is-active':'')+(!program?' is-empty':''));
    c.setAttribute('role','cell');
    if(!program){
      c.append(el('span','zwlt-prog-title',kind==='now'?'About this channel':'No schedule supplied'));
      c.append(el('span','zwlt-prog-summary',kind==='now'?describeChannel(row):'Programme times not available from this source.'));
      return c;
    }
    c.append(el('span','zwlt-prog-title',program.title||'Untitled programme'),
      el('span','zwlt-prog-time',timeStr(program.start)+' – '+timeStr(program.end)));
    if(program.description)c.append(el('span','zwlt-prog-summary',program.description));
    if(kind==='now'){const bar=el('span','zwlt-prog-progress');const inner=el('span');inner.style.width=progressWidth(program)+'%';bar.append(inner);c.append(bar);}
    return c;
  }
  function logoFor(row){
    const words=String(row.name||'TV').trim().replace(/\s+(?:HD|FHD|UHD|4K)$/i,'').split(/\s+/).filter(Boolean);
    const symbol=(words[0] && /\d/.test(words[0])) ? words[0].slice(0,5).toUpperCase() :
      (words.length===1 ? words[0].slice(0,5).toUpperCase() : words.slice(0,4).map(w=>w[0]).join('').toUpperCase());
    const holder=el('span','zwlt-channel-icon zwlt-icon-fallback',symbol||'TV');
    holder.setAttribute('aria-hidden','true');
    holder.title=row.name;
    const src=safeHref(row.logo);if(!src)return holder;
    const img=el('img','zwlt-channel-icon zwlt-channel-logo');img.src=src;img.alt='';
    img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
    img.addEventListener('error',()=>{if(img.isConnected)img.replaceWith(holder);},{once:true});
    return img;
  }
  // Logo metadata is fetched separately so a slow logo catalogue cannot delay TV channels.
  async function enrichLogos(rows,country){
    const missing=rows.filter(row=>!safeHref(row.logo));
    if(!missing.length)return;
    const ids=missing.map(row=>row.id).filter(id=>/^[a-f0-9]{24}$/.test(id));
    if(!ids.length)return;
    try{
      const data=await get('/api/web-live/logos?'+new URLSearchParams({country,ids:ids.join(',')}));
      if(state.country!==country || !data.logos || typeof data.logos!=='object')return;
      let changed=false, savedChanged=false;
      for(const row of missing){
        const current=state.rows.find(item=>item.id===row.id);
        const saved=state.favorites[country]?.[row.id];
        const href=safeHref(data.logos[row.id]);
        if(!href)continue;
        if(current && !current.logo){current.logo=href;changed=true;}
        if(saved && !saved.logo){saved.logo=href;savedChanged=true;}
      }
      if(savedChanged)saveFavorites();
      if(changed || savedChanged)drawRows();
    }catch{/* Lack of third-party artwork must never block channel playback. */}
  }
  function guideRow(row) {
    const r=el('div','zwlt-guide-row');r.setAttribute('role','row');
    const info=el('div','zwlt-channel-cell');info.setAttribute('role','cell');
    const open=el('button','zwlt-channel-open');open.type='button';
    open.setAttribute('aria-label','View '+row.name+' channel');
    open.append(logoFor(row));
    const copy=el('span','zwlt-channel-text');copy.append(el('span','zwlt-cell-name',row.name));
    const label=Array.isArray(row.providers)?row.providers[0]:'Live TV';
    copy.append(el('span','zwlt-cell-meta',[row.browseCategory||row.category,label,row.country==='INT'?'Region not confirmed':''].filter(Boolean).join(' · ')));
    copy.append(el('span','zwlt-channel-summary',describeChannel(row)));
    if(liveRetryPreview&&Number(row.sourceCount)===0)copy.append(el('span','zwlt-cell-meta','Channel listing · No playback source currently available'));
    if(row.is247)copy.append(el('span','zwlt-247-badge','24/7 STREAM'));
    open.append(copy);open.addEventListener('click',()=>void selectChannel(row));
    const fav=el('button','zwlt-favorite',isFavorite(row)?'★':'☆');fav.type='button';
    fav.setAttribute('aria-label',isFavorite(row)?'Remove '+row.name+' from favorites':'Add '+row.name+' to favorites');
    fav.setAttribute('aria-pressed',String(isFavorite(row)));fav.addEventListener('click',()=>toggleFavorite(row));
    info.append(open,fav);r.append(info);
    r.append(progCell(currentProgramme(row),'now',row));
    return r;
  }
  function drawRows() {
    const visible=visibleRows();
    const fragment=document.createDocumentFragment();
    for(const row of visible)fragment.append(guideRow(row));
    const parent=$('zwltGuideRows');parent.replaceChildren(fragment);
    if(!visible.length){const empty=el('div','zwlt-programme is-empty',state.category==='24/7'?
      'No specifically identified 24/7 or marathon feeds are listed for this country yet. Try another country or category.':
      'No matching channels in this view. Try another category or country.');
      empty.style.padding='28px';parent.append(empty);}
    const label=state.filter==='favorites'?'saved favorites':state.filter==='playable'?'playable channels':'channels';
    $('zwltCount').textContent=(state.filter==='all'?state.counts:visible.length)+' '+label;
    $('zwltMore').hidden=!state.hasMore || state.filter==='favorites';
  }
  const categoryIcons={'24/7':'◉',News:'◷',Sports:'⚑',Entertainment:'✦',Movies:'▣',
    'Kids & Family':'☼',Music:'♫',Documentaries:'◇',Lifestyle:'⌂',Education:'◈',Faith:'✧',Local:'◎',General:'☷'};
  function closeCategoryMenu(focus=false){
    state.categoryOpen=false;$('zwltCategoryPanel').hidden=true;
    $('zwltCategoryButton').setAttribute('aria-expanded','false');
    if(focus)$('zwltCategoryButton').focus();
  }
  function applyCategory(value){
    if(value && !state.categories.includes(value))return;
    state.category=value;state.page=1;closeCategoryMenu();renderCategories();
    if(state.filter==='favorites')drawRows();else void loadChannels(false);
  }
  function renderCategories() {
    const selected=state.category;
    $('zwltCategoryLabel').textContent=selected==='24/7'?'24/7 Channels':selected||'All categories';
    $('zwltCategoryButton').classList.toggle('is-selected',Boolean(selected));
    const panel=$('zwltCategoryPanel');const fragment=document.createDocumentFragment();
    const items=[['','All categories'],...state.categories.map(x=>[x,x==='24/7'?'24/7 Channels':x])];
    for(const [value,label] of items){
      const count=value?Number(state.categoryCounts[value]||0):null;
      const b=el('button','zwlt-category-option'+(value===selected?' is-active':''));
      b.type='button';b.dataset.category=value;b.setAttribute('aria-pressed',String(value===selected));
      b.append(el('span','zwlt-category-symbol',value?categoryIcons[value]||'✦':'▤'),
        el('span','zwlt-category-name',label));
      if(count!==null)b.append(el('span','zwlt-category-number',String(count)));
      b.addEventListener('click',()=>applyCategory(value));
      fragment.append(b);
    }
    panel.replaceChildren(fragment);
    $('zwlt247Shortcut').setAttribute('aria-pressed',String(selected==='24/7'));
  }
  async function loadChannels(append=false,{quiet=false}={}) {
    if(!state.country)return;
    const job=++state.listJob;
    if(state.listAbort)state.listAbort.abort();
    const controller=new AbortController();state.listAbort=controller;
    if(!quiet)$('zwltStatus').textContent='Loading channels in '+state.name+'…';
    const p=new URLSearchParams({country:state.country,page:String(state.page)});
    if(state.query && state.filter!=='favorites')p.set('q',state.query);
    if(state.category && state.filter!=='favorites')p.set('category',state.category);
    if(state.filter==='playable')p.set('playable','1');
    $('zwltMore').disabled=true;
    try{
      const data=await get('/api/web-live/channels?'+p.toString(),{signal:controller.signal});
      if(job!==state.listJob)return;
      const entries=Array.isArray(data.channels)?data.channels:[];
      const newSet=new Map((append?state.rows:[]).map(r=>[r.id,r]));
      for(const channel of entries)newSet.set(channel.id,channel);
      void enrichLogos(entries,state.country);
      state.rows=[...newSet.values()];state.hasMore=Boolean(data.hasMore);state.counts=data.count||0;
      state.categories=Array.isArray(data.categories)?data.categories:[];
      state.categoryCounts=data.categoryCounts&&typeof data.categoryCounts==='object'?data.categoryCounts:{};
      renderCategories();drawRows();
      $('zwltStatus').textContent=data.partial ? 'Showing available channels. One existing directory is temporarily unreachable.' :
        state.counts+' channel listings in '+state.name+(data.stale?' · Some cached':'')+(data.fallback?' · Backup source active':'');
      $('zwltTopStats').textContent=state.counts+' channels listed';
    }catch(error){if(controller.signal.aborted||job!==state.listJob)return;
      $('zwltStatus').textContent=error.message||'Unable to load channels.';
      if(!append){state.rows=[];state.counts=0;drawRows();}
    }finally{if(job===state.listJob){$('zwltMore').disabled=false;}}
  }
  function resetPlayer() {
    state.streamJob++;
    if(state.hls){try{state.hls.destroy();}catch{}state.hls=null;}
    const video=$('zwltVideo');video.pause();video.removeAttribute('src');video.load();video.hidden=true;
    $('zwltIframeHost').replaceChildren();$('zwltIframeHost').hidden=true;
    $('zwltPlaceholder').hidden=false;
  }
  function status(message) {$('zwltPlaybackStatus').textContent=message;}
  async function getHls() {
    if(window.Hls)return window.Hls;
    if(window.__zorviWebHls)return window.__zorviWebHls;
    window.__zorviWebHls=new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/hls.js@1.6.15/dist/hls.min.js';s.async=true;
      s.onload=()=>window.Hls?resolve(window.Hls):reject(Error('HLS library missing'));
      s.onerror=()=>reject(Error('Could not load HLS playback library'));
      document.head.append(s);
    }).catch(err=>{window.__zorviWebHls=null;throw err;});return window.__zorviWebHls;
  }
  async function playSource(index) {
    const src=state.sources[index];if(!src)return;
    state.sourceIndex=index;resetPlayer();const job=state.streamJob;
    $('zwltSource').value=String(index);
    status('Connecting to '+(src.provider||src.label||'source')+'…');
    const video=$('zwltVideo');const iframeHost=$('zwltIframeHost');
    try {
      if(['iframe','youtube'].includes(src.type)) {
        const url=safeHref(src.url);if(!url)throw Error('Source URL is invalid.');
        const frame=el('iframe');frame.src=url;frame.title=state.channel.name+' player';frame.loading='eager';
        frame.allowFullscreen=true;frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
        // The documented Matchora preview player rejects sandboxed frames.
        // Never relax this policy for normal Live TV or unapproved player hosts.
        const matchoraPreview=allowUnsandboxedMatchora(src,url,state.channel,location.hostname);
        if(!matchoraPreview)frame.sandbox='allow-forms allow-scripts allow-same-origin allow-presentation';
        frame.referrerPolicy='strict-origin-when-cross-origin';
        iframeHost.hidden=false;iframeHost.append(frame);$('zwltPlaceholder').hidden=true;
        status('External player loaded. If it does not start, try another source.');return;
      }
      const url=safeHref(src.url);if(!url)throw Error('Source URL is invalid.');
      video.hidden=false;video.controls=true;video.autoplay=false;video.playsInline=true;
      $('zwltPlaceholder').hidden=true;
      if(src.type==='hls') {
        if(video.canPlayType('application/vnd.apple.mpegurl')) {video.src=url;video.load();}
        else {
          const Hls=await getHls();
          if(job!==state.streamJob)return;
          if(!Hls.isSupported())throw Error('HLS is unsupported in this browser.');
          const hls=new Hls({enableWorker:true,lowLatencyMode:false});state.hls=hls;
          hls.on(Hls.Events.ERROR,(_evt,data)=>{
            if(data.fatal && job===state.streamJob){
              status('This source cannot play. Trying the next source…');
              const next=state.sources.findIndex((_,i)=>i>state.sourceIndex);
              if(next!==-1)void playSource(next);else status('No other available source. Try another channel.');
            }
          });
          hls.loadSource(url);hls.attachMedia(video);
        }
      } else {video.src=url;video.load();}
      status('Press Play on the video to begin. Browser autoplay restrictions may apply.');
    }catch(error){if(job===state.streamJob)status(error.message||'Playback failed. Try another source.');}
  }
  function detailGuide(row) {
    const now=currentProgramme(row);
    $('zwltNowTitle').textContent=now?.title||'Channel overview';
    $('zwltProgress').style.width=progressWidth(now)+'%';
    $('zwltProgress').parentElement.hidden=!now;
    $('zwltNowTime').textContent=now?timeStr(now.start)+' – '+timeStr(now.end):'Channel information · No current schedule supplied';
    $('zwltNowDescription').textContent=now?.description||describeChannel(row);
  }
  async function selectChannel(row) {
    resetPlayer();state.channel=row;state.sources=[];state.sourceIndex=0;
    $('zwltViewer').hidden=false;$('zwltChannelTitle').textContent=row.name;
    $('zwltChannelInfo').textContent=[row.browseCategory||row.category,row.country==='INT'?'Region unconfirmed':state.name,...(row.providers||[])].join(' · ');
    $('zwltChannelDescription').textContent=describeChannel(row);
    detailGuide(row);const choose=$('zwltSource');choose.replaceChildren(opt('','Checking sources…'));
    if(liveRetryPreview){choose.disabled=true;$('zwltRetry').disabled=true;}
    $('zwltExternal').hidden=true;status('Loading available streaming sources…');
    $('zwltViewer').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    const job=state.streamJob,country=state.country;
    try {
      const data=await get('/api/web-live/channels/'+encodeURIComponent(country)+'/'+encodeURIComponent(row.id)+'/sources');
      if(state.streamJob!==job || state.channel?.id!==row.id || state.country!==country)return;
      const sources=Array.isArray(data.sources)?data.sources:[];
      state.sources=sources;
      choose.replaceChildren();
      for(let i=0;i<sources.length;i++)choose.add(opt(String(i),(sources[i].provider||sources[i].label||'Source')+(sources[i].verified?' · verified':'')+' · '+(i+1)));
      choose.disabled=!sources.length;
      const provider=safeHref(data.providerUrl);
      if(provider){const a=$('zwltExternal');a.href=provider;a.hidden=false;}
      if(sources.length)void playSource(0);
      else {if(liveRetryPreview)choose.add(opt('','No playback source'));status(liveRetryPreview&&data.stale?'Channel directory is temporarily unavailable. Try again shortly.':provider?'No approved in-page stream. Open the provider to watch independently.':'No approved playback source for this channel yet.');}
    }catch(error){if(state.streamJob===job){if(liveRetryPreview)choose.replaceChildren(opt('','Could not check sources'));status(error.message||'Could not load the channel.');}}
    finally{if(liveRetryPreview&&state.channel?.id===row.id&&state.country===country)$('zwltRetry').disabled=false;}
  }
  function closePlayer() {resetPlayer();state.channel=null;state.sources=[];if(liveRetryPreview)$('zwltRetry').disabled=false;$('zwltViewer').hidden=true;}
  async function chooseCountry(code,name) {
    if(!state.member || !/^(?:ALL|[A-Z]{2})$/.test(code))return;
    state.country=code;state.name=name||code;state.page=1;state.query='';state.category='';state.filter='all';
    state.rows=[];state.counts=0;state.hasMore=false;state.categoryCounts={};closeCategoryMenu();
    $('zwltSearch').value='';$('zwltGuide').hidden=false;
    $('zwltCountryLabel').textContent='📍 '+state.name;
    document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter==='all')));
    $('zwltCountryCover').hidden=true;document.body.style.overflow='';
    switchFootball(false);closePlayer();drawRows();await loadChannels(false);$('zwltSearch').focus({preventScroll:true});
  }
  function chooseLiveSports(){
    if(!state.member||!allSportsEnabled())return;
    clearTimeout(state.searchTimer);
    ++state.listJob;if(state.listAbort)state.listAbort.abort();
    closeCategoryMenu();
    $('zwltGuide').hidden=false;
    $('zwltCountryCover').hidden=true;document.body.style.overflow='';
    switchFootball(true,'all');
    $('zwltCountryLabel').textContent='⚑ Live Sports';
    $('zwltTopStats').textContent='Live and upcoming sports worldwide';
    $('zwltSportsTitle').focus({preventScroll:true});
  }
  function returnToLiveChannels(){
    if(!allSportsEnabled()){switchFootball(false);return;}
    if(!state.country){showCountryPicker();return;}
    switchFootball(false);
    $('zwltCountryLabel').textContent='📍 '+state.name;
    $('zwltTopStats').textContent=state.counts+' channels listed';
    state.page=1;void loadChannels(false);
  }
  function setupLiveSportsChoice(){
    if(!allSportsEnabled())return;
    const button=$('zwltChooseSports');
    button.hidden=false;
    $('zwltCountryTitle').textContent='What would you like to watch?';
    document.querySelector('.zwlt-country-description').textContent='Choose Live Sports or select a country for live TV. Change your choice anytime.';
    button.addEventListener('click',chooseLiveSports);
  }
  function showCountryPicker() {
    if(!state.member)return;
    state.countryFocus=document.activeElement;
    $('zwltCountryCover').hidden=false;document.body.style.overflow='hidden';
    (allSportsEnabled()?$('zwltChooseSports'):$('zwltAllCountries')).focus({preventScroll:true});
  }
  function setupCountries(countries) {
    const names=new Map(countries.map(c=>[c.code,c.name]));
    const target=$('zwltAllCountries');
    target.replaceChildren(opt('','Select a country…'));
    const common=new Set(quick.map(([code])=>code));
    for(const entry of countries){if(!/^(?:ALL|[A-Z]{2})$/.test(entry.code))continue;target.append(opt(entry.code,entry.name));}
    const quickGrid=$('zwltQuickCountries');
    for(const [code,flag,label] of quick){if(!names.has(code))continue;
      const b=el('button','zwlt-quick');b.type='button';b.append(el('span','zwlt-flag',flag),el('span','',label));
      b.addEventListener('click',()=>void chooseCountry(code,names.get(code)));
      quickGrid.append(b);
    }
    target.addEventListener('change',()=>{const code=target.value;if(code)void chooseCountry(code,names.get(code)||code);});
  }
  $('zwltChangeCountry').addEventListener('click',showCountryPicker);
  $('zwltRefresh').addEventListener('click',()=>{state.page=1;void loadChannels(false);});
  $('zwltCategoryButton').addEventListener('click',()=>{
    state.categoryOpen=!state.categoryOpen;
    $('zwltCategoryPanel').hidden=!state.categoryOpen;
    $('zwltCategoryButton').setAttribute('aria-expanded',String(state.categoryOpen));
    if(state.categoryOpen)$('zwltCategoryPanel').querySelector('button.is-active')?.focus();
  });
  $('zwltCategoryPanel').addEventListener('keydown',event=>{
    const buttons=[...$('zwltCategoryPanel').querySelectorAll('button')];
    let index=buttons.indexOf(document.activeElement);
    if(event.key==='Escape'){event.preventDefault();closeCategoryMenu(true);return;}
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
      event.preventDefault();
      index=event.key==='Home'?0:event.key==='End'?buttons.length-1:
        (index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
      buttons[index]?.focus();
    }
  });
  document.addEventListener('pointerdown',event=>{
    if(state.categoryOpen&&!$('zwltCategoryPicker').contains(event.target))closeCategoryMenu();
  });
  $('zwlt247Shortcut').addEventListener('click',()=>applyCategory(state.category==='24/7'?'':'24/7'));
  $('zwltSearch').addEventListener('input',()=>{
    clearTimeout(state.searchTimer);
    state.searchTimer=setTimeout(()=>{state.query=$('zwltSearch').value.trim().slice(0,80);state.page=1;
      if(state.filter==='favorites')drawRows();else void loadChannels(false);
    },260);
  });
  document.querySelectorAll('[data-filter]').forEach(b=>b.addEventListener('click',()=>{
    state.filter=b.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach(button=>button.setAttribute('aria-pressed',String(button===b)));
    if(state.filter==='favorites'){drawRows();void enrichLogos(favoriteRows(),state.country);$('zwltStatus').textContent='Your saved channels in '+state.name;}else{state.page=1;void loadChannels(false);}
  }));
  $('zwltMore').addEventListener('click',()=>{if(state.hasMore){state.page++;void loadChannels(true);}});
  $('zwltClosePlayer').addEventListener('click',closePlayer);
  $('zwltSource').addEventListener('change',()=>{const value=Number($('zwltSource').value);if(Number.isInteger(value))void playSource(value);});
  $('zwltRetry').addEventListener('click',()=>{if(liveRetryPreview&&state.channel&&!state.channel.football){void selectChannel(state.channel);return;}if(state.sources.length)void playSource(state.sourceIndex);});
  const video=$('zwltVideo');video.addEventListener('error',()=>{
    if(!state.channel || !state.sources.length)return;
    const next=state.sourceIndex+1;
    if(next<state.sources.length){status('Source unavailable; switching to the next available source…');void playSource(next);}
    else status('This source is unavailable. Try another channel.');
  });
  window.addEventListener('pagehide',()=>{resetPlayer();clearInterval(state.refreshTimer);});
  state.refreshTimer=setInterval(()=>{
    readableTime();if(!document.hidden && !football.active && state.country && state.filter!=='favorites' && state.page===1)
      void loadChannels(false,{quiet:true});
    if(state.channel&&!state.channel.football)detailGuide(state.channel);
  },240000);
  readableTime();

  // Football is a separate view of the existing live directory, not a replacement for TV.
  const football={active:false,scope:'Football',sport:'',mode:'all',league:'',fixtures:[],curated:[],busy:false,timer:null};
  const allSportsEnabled=()=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  const mobileSportsViewport=window.matchMedia('(max-width:700px)');
  const sportsRecoveryPreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  const conditionalCompetitionsEnabled=()=>location.hostname.toLowerCase()==='zorvi.onrender.com'||(['zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&mobileSportsViewport.matches);
  function eventSport(value){const name=String(value||'').trim().slice(0,70);if(/^(football|soccer|association football)$/i.test(name))return 'Football';if(/^(hockey|ice hockey)$/i.test(name))return 'Ice Hockey';if(/^(nfl|gridiron|american football)$/i.test(name))return 'American Football';return name;}
  const footballSport=x=>eventSport(x)==='Football';
  const activeMatch=x=>x.status==='live'||(x.status==='scheduled'&&Date.parse(x.start)>=Date.now());
  const matchDate=x=>new Date(x.start).toLocaleString(undefined,{weekday:'short',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  function validPartnerEmbed(value,kind,id){
    try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&['matchora.st','matchora.to','matchora.pro','es.matchora.pro'].includes(u.hostname)&&u.pathname==='/embed/'+kind+'/'+id&&/^\d{1,20}$/.test(id)?u.href:'';}catch{return '';}
  }
  const footballEnabledHost=hostname=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(hostname||'').toLowerCase());
  function allowUnsandboxedMatchora(src,url,channel,hostname){
    if(!footballEnabledHost(hostname)||src?.type!=='iframe'||src?.provider!=='Matchora'||!channel?.football||!channel.match?.partnerPreview||channel.match.curated)return false;
    const matchId=String(channel.match.id||'').replace(/^matchora:/,'');
    if(validPartnerEmbed(url,'match',matchId)&&url===validPartnerEmbed(channel.match.embed,'match',matchId))return true;
    return (Array.isArray(channel.match.channels)?channel.match.channels:[]).some(c=>url===validPartnerEmbed(c.embed,'channel',String(c.id)));
  }
  const normalizeFootball=(x,curated=false)=>{
    if(!x||!x.title||!x.id||(curated&&x.kind!=='event'))return null;
    const sport=eventSport(x.sport);if(!sport||(!allSportsEnabled()&&!footballSport(sport)))return null;
    const start=curated?x.startsAt:x.start;
    if(!Number.isFinite(Date.parse(start))||!['live','scheduled'].includes(x.status))return null;
    const partnerPreview=!curated&&footballEnabledHost(location.hostname)&&x.source==='Matchora'&&/^matchora:\d{1,20}$/.test(String(x.id))&&Number(x.channelCount)>0;
    const configured=sportsRecoveryPreview&&!curated&&!partnerPreview&&x.video===true&&/^(espn|tsdb|zorvi):[a-zA-Z0-9:_-]+$/.test(String(x.id));
    return {...x,sport,start,league:x.league||'Other competitions',curated,partnerPreview,configured,playable:curated&&Number(x.sourceCount)>0||partnerPreview||configured};
  };
  function matchKey(x){
    return eventSport(x.sport).toLowerCase()+'|'+String(x.title).toLowerCase().replace(/\bversus\b|\bvs\.?\b/g,'v').replace(/[^a-z0-9]+/g,'').trim()+'|'+Date.parse(x.start);
  }
  function footballMatches(){
    const map=new Map();
    for(const x of football.fixtures.filter(activeMatch))map.set(matchKey(x),x);
    for(const x of football.curated.filter(activeMatch)){
      const key=matchKey(x),old=map.get(key);
      if(old?.partnerPreview&&!x.playable)continue;
      map.set(key,{...old,...x,home:x.home||old?.home,away:x.away||old?.away,status:old?.status||x.status});
    }
    return [...map.values()].sort((a,b)=>Number(b.status==='live')-Number(a.status==='live')||Date.parse(a.start)-Date.parse(b.start));
  }
  function footballButton(text,pressed,callback){
    const b=el('button','',text);b.type='button';b.setAttribute('aria-pressed',String(pressed));b.addEventListener('click',callback);return b;
  }
  function footballTeam(team){
    const side=el('div','zwlt-football-team');
    const url=safeHref(team?.logo);
    if(url){const img=el('img');img.src=url;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.remove());side.append(img);}
    side.append(el('strong','',team?.name||''));return side;
  }
  function drawFootball(){
    const rows=footballMatches().filter(x=>football.scope==='all'||x.sport==='Football');
    const all=football.scope==='all';
    const groups=[['all',all?'All events':'All matches'],['live','Live now'],['scheduled','Upcoming']];
    const eligible=rows.filter(x=>football.mode==='all'||x.status===football.mode);
    const sports=[...new Set([...(sportsRecoveryPreview?['Football','Basketball','American Football','Baseball','Ice Hockey','MMA','Motorsport','Boxing']:[]),...eligible.map(x=>x.sport)])].sort((a,b)=>a.localeCompare(b));
    if(football.sport&&!sports.includes(football.sport)){if(allSportsEnabled())sports.push(football.sport);else football.sport='';}
    const sportRows=eligible.filter(x=>!football.sport||x.sport===football.sport);
    const leagues=[...new Set(sportRows.map(x=>x.league))].sort();
    if(football.league&&!leagues.includes(football.league)){if(allSportsEnabled())leagues.push(football.league);else football.league='';}
    const modes=$('zwltFootballModes'),tabs=$('zwltFootballLeagues');
    const modeItems=groups.map(([v,label])=>[v,label+' · '+rows.filter(x=>v==='all'||x.status===v).length]);
    const leagueItems=[['',all?'All competitions':'All leagues'],...leagues.map(l=>[l,l+' · '+sportRows.filter(x=>x.league===l).length])];
    const sportItems=[['','All sports · '+eligible.length],...sports.map(name=>[name,name+' · '+eligible.filter(x=>x.sport===name).length])];
    const populate=(node,items,value,choose)=>{
      const signature=JSON.stringify([items,value]);
      if(node.dataset.signature===signature)return;
      const focus=document.activeElement;
      const focused=node.contains(focus)?focus.dataset.key:null;
      node.replaceChildren(...items.map(([key,label])=>{
        const b=footballButton(label,key===value,()=>choose(key));b.dataset.key=key;return b;
      }));
      node.dataset.signature=signature;
      if(focused!==null)[...node.children].find(b=>b.dataset.key===focused)?.focus({preventScroll:true});
    };
    populate(modes,modeItems,football.mode,v=>{football.mode=v;drawFootball();});
    const sportTabs=$('zwltSportTypes');
    if(sportTabs){sportTabs.hidden=!all; if(all)populate(sportTabs,sportItems,football.sport,v=>{football.sport=v;football.league='';if(conditionalCompetitionsEnabled())tabs.scrollLeft=0;drawFootball();});}
    const hideCompetitions=conditionalCompetitionsEnabled()&&all&&(!football.sport||(sportsRecoveryPreview&&leagues.length<=1));
    tabs.hidden=hideCompetitions;
    const competitionRow=tabs.closest('.zwlt-sports-arrow-row');
    if(competitionRow)competitionRow.hidden=hideCompetitions;
    for(const node of [tabs,competitionRow].filter(Boolean)){if(hideCompetitions)node.style.setProperty('display','none','important');else node.style.removeProperty('display');}
    if(hideCompetitions){football.league='';tabs.replaceChildren();delete tabs.dataset.signature;}
    else populate(tabs,leagueItems,football.league,v=>{football.league=v;drawFootball();});
    const filtered=sportRows.filter(x=>!football.league||x.league===football.league);
    const grid=$('zwltFootballGrid');
    const signature=JSON.stringify(filtered);
    if(grid.dataset.signature===signature)return;
    grid.dataset.signature=signature;
    const focus=document.activeElement,focusId=grid.contains(focus)?focus.dataset.match:null;
    grid.replaceChildren();
    for(const match of filtered){
      const card=el('article','zwlt-football-card');
      const top=el('div','zwlt-football-card-top');
      top.append(el('span','',all?match.sport+' · '+match.league:match.league),el('span',match.status==='live'?'zwlt-football-live':'',match.status==='live'?'● LIVE'+(match.minute?' · '+match.minute+(footballSport(match.sport)?'′':''):''):'UPCOMING'));
      card.append(top);
      if(match.home?.name&&match.away?.name){
        const teams=el('div','zwlt-football-teams');
        teams.append(footballTeam(match.home),el('span','zwlt-football-versus',match.status==='live'&&match.score?match.score:'VS'),footballTeam(match.away));card.append(teams);
      }else card.append(el('h3','',match.title));
      card.append(el('p','zwlt-football-time',matchDate(match)));
      const detail=match.partnerPreview?'Matchora player · '+match.channelCount+' listed channels · provider ads may appear':match.playable?'Approved playback available':match.broadcast?'Broadcast: '+match.broadcast:sportsRecoveryPreview&&match.status==='scheduled'?'Check for playback when the event starts':'No approved stream available yet';
      card.append(el('p','zwlt-football-detail',detail));
      const canWatch=match.playable&&match.status==='live';
      const watch=el('button','zwlt-ghost',canWatch?(all?'Watch event':'Watch match'):(match.playable||(sportsRecoveryPreview&&match.status==='scheduled'))?'Not started':'Playback unavailable');watch.type='button';watch.disabled=!canWatch;watch.dataset.match=String(match.id);
      if(canWatch)watch.addEventListener('click',()=>void selectFootball(match));card.append(watch);grid.append(card);
    }
    if(!filtered.length)grid.append(el('p','zwlt-football-empty',all?'No events in this view. New sports events will appear automatically.':'No matches in this view. New fixtures will appear automatically when the feed updates.'));
    if(focusId)[...grid.querySelectorAll('button')].find(b=>b.dataset.match===focusId)?.focus({preventScroll:true});
  }
  async function refreshFootball(){
    if(!state.member||!football.active||football.busy||document.hidden)return;
    football.busy=true;
    $('zwltFootballRefresh').disabled=true;
    $('zwltFootballStatus').textContent=allSportsEnabled()?'Updating live sports…':'Checking the match directory…';
    try{
      const paths=['/api/sports/events','/api/live/catalog',allSportsEnabled()?'/api/web-live/sports/matchora':'/api/web-live/football/matchora'];
      const results=await Promise.allSettled(paths.map(path=>get(path,{signal:AbortSignal.timeout(14000)})));
      football.fixtures=results[0].status==='fulfilled'&&Array.isArray(results[0].value.events)?results[0].value.events.map(x=>normalizeFootball(x)).filter(Boolean):[];
      if(results[2].status==='fulfilled'&&Array.isArray(results[2].value.events)){
        const incoming=results[2].value.events.map(x=>normalizeFootball(x)).filter(Boolean);
        const map=new Map(football.fixtures.map(x=>[matchKey(x),x]));
        for(const x of incoming){const k=matchKey(x),old=map.get(k);if(sportsRecoveryPreview&&old?.configured&&!x.playable)continue;map.set(k,x);}
        football.fixtures=[...map.values()];
      }
      football.curated=results[1].status==='fulfilled'&&Array.isArray(results[1].value.entries)?results[1].value.entries.map(x=>normalizeFootball(x,true)).filter(Boolean):[];
      if(!state.member||!football.active)return;
      const unavailable=results.some(x=>x.status==='rejected'||x.value?.partial===true);
      const feed=results[2].status==='fulfilled'?results[2].value:null;
      const providerStatus=feed?.fallback?(feed.unavailable?'Provider schedule unavailable':'Showing backup fixtures · provider playback unavailable'):feed&&Array.isArray(feed.events)?'Matchora: '+feed.events.filter(x=>x.channelCount>0&&(football.scope==='all'||footballSport(x.sport))).length+' events with provider channels':'Matchora feed unavailable';
      $('zwltFootballStatus').textContent=providerStatus+(results[0].status==='fulfilled'&&results[0].value.stale?' · Cached upcoming fixtures':'')+(unavailable?' · Some feeds unavailable':' · Updated '+timeStr(Date.now()))+' · Refreshes every minute';
      if(allSportsEnabled()&&football.scope==='all')$('zwltTopStats').textContent=footballMatches().filter(x=>x.status==='live'&&x.playable).length+' live events with playback';
      drawFootball();
    }finally{
      football.busy=false;$('zwltFootballRefresh').disabled=false;
    }
  }
  async function selectFootball(match){
    if(!state.member||!football.active||!match.playable||match.status!=='live')return;
    closePlayer();state.channel={id:match.id,name:match.title,football:true,match};
    $('zwltViewer').hidden=false;
    $('zwltViewer').querySelector('.zwlt-on-air').textContent=match.status==='live'?(footballSport(match.sport)?'LIVE MATCH':'LIVE EVENT'):match.sport.toUpperCase();
    $('zwltChannelTitle').textContent=match.title;
    $('zwltChannelInfo').textContent=match.sport+' · '+match.league+' · '+matchDate(match);
    $('zwltChannelDescription').textContent=match.summary||'';
    $('zwltNowTitle').textContent=match.title;$('zwltNowTime').textContent=matchDate(match);
    $('zwltNowDescription').textContent=match.summary||match.sport+' broadcast';$('zwltProgress').parentElement.hidden=true;
    const choose=$('zwltSource');choose.replaceChildren(opt('','Checking sources…'));choose.disabled=true;
    $('zwltExternal').hidden=true;status('Loading approved playback sources…');
    $('zwltViewer').scrollIntoView({behavior:'auto',block:'start'});
    const job=state.streamJob;
    try{
      if(match.partnerPreview&&!match.curated&&footballEnabledHost(location.hostname)&&/^matchora:\d{1,20}$/.test(String(match.id))){
        const id=String(match.id).slice('matchora:'.length);
        const auto=validPartnerEmbed(match.embed,'match',id);
        const channels=(Array.isArray(match.channels)?match.channels:[]).map(c=>({type:'iframe',url:validPartnerEmbed(c.embed,'channel',String(c.id)),label:[c.name,c.lang,c.quality].filter(Boolean).join(' · '),provider:'Matchora'})).filter(c=>c.url);
        state.sources=[...(auto?[{type:'iframe',url:auto,label:'Matchora · Automatic channel',provider:'Matchora'}]:[]),...channels];
        choose.replaceChildren(...state.sources.map((source,i)=>opt(String(i),source.label)));choose.disabled=!state.sources.length;
        if(!state.sources.length){status('No valid provider player is available.');return;}
        await playSource(0);
        return;
      }
      const result=await get(sportsRecoveryPreview&&match.configured?'/api/sports/stream/'+encodeURIComponent(match.id):'/api/live/'+encodeURIComponent(match.id)+'/sources',{signal:AbortSignal.timeout(14000)});
      if(job!==state.streamJob||!football.active||!state.member)return;
      const raw=Array.isArray(result.sources)?result.sources:[];
      state.sources=raw.filter(s=>['hls','mp4','webm','iframe','youtube'].includes(s.type)&&safeHref(s.url));
      const external=raw.find(s=>s.type==='external'&&safeHref(s.url));
      choose.replaceChildren(...state.sources.map((s,i)=>opt(String(i),s.label||s.provider||'Source '+(i+1))));
      choose.disabled=!state.sources.length;
      if(external){$('zwltExternal').href=safeHref(external.url);$('zwltExternal').hidden=false;}
      if(state.sources.length)void playSource(0);
      else status(external?'Open the authorized broadcast provider.':'No approved in-page stream is available.');
    }catch(error){if(job===state.streamJob)status(error.message||'Unable to load match playback.');}
  }
  function switchFootball(active,scope='Football'){
    if(!state.member||!$('zwltFootballToggle'))return;
    if(scope==='all'&&!allSportsEnabled())scope='Football';
    if(football.active!==active||(active&&football.scope!==scope)){closePlayer();$('zwltViewer').querySelector('.zwlt-on-air').textContent='LIVE CHANNEL';football.sport='';football.league='';football.mode='all';}
    football.active=active;football.scope=scope;
    $('zwltFootballToggle').setAttribute('aria-pressed',String(active&&scope==='Football'));
    $('zwltSportsToggle')?.setAttribute('aria-pressed',String(active&&scope==='all'));
    if($('zwltSportsTitle'))$('zwltSportsTitle').textContent=scope==='all'?'Live Sports':'Football';
    $('zwltChannelsToggle').setAttribute('aria-pressed',String(!active));
    $('zwltFootballPanel').hidden=!active;
    $('zwltGuide').querySelector('.zwlt-filters').hidden=active;
    $('zwltGuide').querySelector('.zwlt-guide-area').hidden=active;
    if(active){drawFootball();void refreshFootball();}
  }
  function scrollArrowState(scrollLeft,scrollWidth,clientWidth){
    const max=Math.max(0,scrollWidth-clientWidth);
    return {left:scrollLeft>2,right:scrollLeft<max-2,overflow:max>2};
  }
  function sportsArrowRow(track,label){
    const row=el('div','zwlt-sports-arrow-row');
    const left=el('button','zwlt-sports-arrow','‹'),right=el('button','zwlt-sports-arrow','›');
    for(const [b,direction] of [[left,'left'],[right,'right']]){
      b.type='button';b.setAttribute('aria-label','Scroll '+label+' '+direction);b.setAttribute('aria-controls',track.id);
      b.addEventListener('click',()=>track.scrollBy({left:(direction==='left'?-1:1)*Math.max(120,track.clientWidth*.8),behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}));
    }
    row.append(left,track,right);
    const update=()=>{
      row.hidden=track.hidden;
      const a=scrollArrowState(track.scrollLeft,track.scrollWidth,track.clientWidth);
      left.disabled=!a.left;right.disabled=!a.right;
      row.classList.toggle('has-overflow',a.overflow);
    };
    track.addEventListener('scroll',update,{passive:true});
    if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(update);observer.observe(track);}
    if(typeof MutationObserver==='function'){const observer=new MutationObserver(update);observer.observe(track,{childList:true,attributes:true,attributeFilter:['hidden']});}
    window.addEventListener('resize',update);
    requestAnimationFrame(update);
    return row;
  }
  function setupFootball(){
    const guide=$('zwltGuide');
    const nav=el('nav','zwlt-tabs zwlt-football-nav');nav.setAttribute('aria-label','Live TV sections');
    const tv=footballButton('Live TV',true,returnToLiveChannels);tv.id='zwltChannelsToggle';
    const fb=footballButton('⚽ Football',false,()=>switchFootball(true));fb.id='zwltFootballToggle';
    nav.append(tv,fb);
    if(allSportsEnabled()){fb.hidden=true;const sports=footballButton('⚑ Live Sports',false,chooseLiveSports);sports.id='zwltSportsToggle';nav.append(sports);}
    guide.prepend(nav);
    const panel=el('section','zwlt-football-panel');panel.id='zwltFootballPanel';panel.hidden=true;
    const header=el('div','zwlt-filter-head'),title=el('div');
    const heading=el('h2','','Football');heading.id='zwltSportsTitle';heading.tabIndex=-1;title.append(el('p','zwlt-overline','WORLDWIDE SPORTS DIRECTORY'),heading);
    const refresh=el('button','zwlt-ghost','⟳ Refresh');refresh.id='zwltFootballRefresh';refresh.type='button';refresh.addEventListener('click',()=>void refreshFootball());
    header.append(title,refresh);
    const modes=el('div','zwlt-tabs');modes.id='zwltFootballModes';modes.setAttribute('role','group');modes.setAttribute('aria-label','Match status');
    const leagues=el('div','zwlt-tabs zwlt-football-leagues');leagues.id='zwltFootballLeagues';leagues.hidden=conditionalCompetitionsEnabled()&&allSportsEnabled();leagues.setAttribute('role','group');leagues.setAttribute('aria-label','Football competitions');
    const info=el('p','zwlt-football-detail','Select Football to load fixtures.');info.id='zwltFootballStatus';info.setAttribute('role','status');
    const grid=el('div','zwlt-football-grid');grid.id='zwltFootballGrid';
    const types=el('div','zwlt-tabs zwlt-sports-types');types.id='zwltSportTypes';types.hidden=true;types.setAttribute('role','group');types.setAttribute('aria-label','Sport categories');
    panel.append(header,modes,allSportsEnabled()?sportsArrowRow(types,'sports'):types,allSportsEnabled()?sportsArrowRow(leagues,'competitions'):leagues,info,grid);guide.querySelector('.zwlt-guide-area').before(panel);
    const viewportChanged=()=>{if(football.active)drawFootball();};
    if(mobileSportsViewport.addEventListener)mobileSportsViewport.addEventListener('change',viewportChanged);else mobileSportsViewport.addListener(viewportChanged);
    football.timer=setInterval(()=>{if(football.active&&!document.hidden)void refreshFootball();},60000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&football.active)void refreshFootball();});
    window.addEventListener('pagehide',()=>clearInterval(football.timer));
  }

  if(footballEnabledHost(location.hostname))setupFootball();
  setupLiveSportsChoice();
  async function startMemberGuide() {
    // The anonymous guest tracking cookie is not proof of a registered account.
    let member;
    try {const auth=await get('/api/auth/me'); member=auth?.user && auth.user.id;}
    catch {showVerificationError();return;}
    if(!member){showMemberGate();return;}
    revealMemberGuide();
    try {
      const data=await get('/api/web-live/countries');
      if(!Array.isArray(data.countries)||!data.countries.length)throw Error('No countries available');
      $('zwltQuickCountries').replaceChildren();
      setupCountries(data.countries);
      showCountryPicker();
    } catch(error) {
      if(!state.member)return; // API returned 401: guest gate is already visible.
      $('zwltCountryError').textContent='Unable to load countries. Please try again.';
      showCountryPicker();
    }
  }
  $('zwltGateRetry').addEventListener('click',()=>void startMemberGuide());
  void startMemberGuide();
})();
