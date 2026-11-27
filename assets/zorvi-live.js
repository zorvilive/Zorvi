'use strict';
/* Zorvi Live hub. Uses existing Raptor listings, public fixture metadata and
 * explicitly rights-cleared streams managed in the Zorvi admin panel.
 * No TimStreams scraping or advertisement-removal techniques.
 */
(() => {
  const $ = id => document.getElementById(id);
  const state = { entries: [], view: 'all', sport: '', query: '', limit: 18, busy: false,
    selected: null, sources: [], sourceIndex: 0, hls: null, lastFocus: null };
  const timeFormat = new Intl.DateTimeFormat(undefined, { weekday:'short', month:'short', day:'numeric', hour:'numeric', minute:'2-digit' });
  const el = (tag, cls, txt) => { const n = document.createElement(tag); if(cls)n.className=cls; if(txt!==undefined)n.textContent=String(txt); return n; };
  const dateLabel = date => { try{return date?timeFormat.format(new Date(date)):'Always available';}catch{return 'Time to be announced';} };
  const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
  const safeId = id => typeof id === 'string' && /^[\w:-]{1,110}$/.test(id);
  const sourceLabel = item => (item?.provider ? item.provider + ' · ' : '') + (item?.label || 'Watch stream');
  const notice = message => { $('notice').textContent=message; };
  async function request(url) {
    const response = await fetch(url, { credentials:'same-origin', cache:'no-store', signal:AbortSignal.timeout(14000) });
    const data = await response.json().catch(() => ({}));
    if(!response.ok)throw Error(data.error || `Unavailable (${response.status})`);
    return data;
  }
  function normalize(row, origin) {
    if(!row || !row.title || !safeId(String(row.id)))return null;
    if(origin==='curated')return { id:row.id, origin, title:row.title, sport:row.sport||'Other sports',
      league:row.league||'', summary:row.summary||'', start:iso(row.startsAt), kind:row.kind,
      status:row.status, ppv:row.ppv===true,
      video:row.sourceCount>0, featured:row.featured===true, artwork:row.artwork||null, provider:row.provider||'' };
    if(origin==='fixtures')return { id:row.id, origin, title:row.title, sport:row.sport||'Sports',
      league:row.league||'', summary:row.broadcast ? `Broadcast: ${row.broadcast}` : 'Fixture information · Source not yet configured',
      start:iso(row.start), kind:'event', status:row.status||'scheduled',ppv:row.ppv===true, video:false, featured:false,provider:''};
    return {id:row.id,origin:'raptor', title:row.title, sport:row.category||'Live Sports',
      league:row.league||'', summary:'Partner listing · Availability depends on its provider',
      start:iso(row.start), kind:row.channel?'channel':'event',
      status:row.live?'live':'scheduled', ppv:row.ppv===true, video:row.video===true,
      featured:false,provider:'Partner listing'};
  }
  function label(item) {
    if(item.kind==='channel')return '24/7 CHANNEL';
    if(item.status==='live')return '● LIVE NOW';
    if(item.ppv)return 'PPV EVENT';
    if(item.status==='ended')return 'ENDED';
    return 'SCHEDULED';
  }
  function tagClass(item) { return item.status==='live'?'small-tag onair':'small-tag'; }
  function buildCard(item) {
    const card=el('article','event-card');
    const head=el('div','card-header');
    head.append(el('span','card-category',(item.sport||'Sports').toUpperCase()),el('span',tagClass(item),label(item)));
    if(item.artwork){const picture=el('img','card-art');picture.src=item.artwork;picture.alt='';picture.loading='lazy';card.append(picture);}
    const title=el('h3','',item.title);
    const desc=el('p','', [item.league,item.summary].filter(Boolean).join(' · ').slice(0,190));
    const bottom=el('div','card-bottom');
    bottom.append(el('small','',item.kind==='channel'?'Around the clock':dateLabel(item.start)));
    const watch=el('button','', item.video?'Watch now ↗':item.status==='live'?'Source unavailable':'Details soon');
    watch.type='button'; watch.disabled=!item.video;
    if(item.video)watch.addEventListener('click',()=>void openPlayer(item));
    bottom.append(watch); card.append(head,title,desc,bottom);return card;
  }
  function matches(item) {
    if(state.view==='live' && (item.kind==='channel' || item.status!=='live'))return false;
    if(state.view==='ppv' && !item.ppv)return false;
    if(state.view==='schedule' && (item.kind==='channel' || item.status==='live'))return false;
    if(state.view==='channels' && item.kind!=='channel')return false;
    if(state.sport && state.sport!==item.sport)return false;
    const text=[item.title,item.sport,item.league,item.summary].join(' ').toLowerCase();
    return !state.query || text.includes(state.query);
  }
  const sortEntries = (a,b) => {
    const weight = x => x.status==='live'?0:x.kind==='channel'?1:2;
    return weight(a)-weight(b) || (a.start||'9999').localeCompare(b.start||'9999') || a.title.localeCompare(b.title);
  };
  function draw() {
    const sportSelect=$('sportFilter');
    const sports=[...new Set(state.entries.map(e=>e.sport).filter(Boolean))].sort();
    sportSelect.replaceChildren(new Option('Every sport',''));
    for(const name of sports)sportSelect.add(new Option(name,name));
    if(state.sport && !sports.includes(state.sport))state.sport='';
    sportSelect.value=state.sport;
    for(const button of $('tabs').querySelectorAll('button[data-view]'))button.setAttribute('aria-pressed',String(state.view===button.dataset.view));
    const titles={all:'Explore all listings',live:'On air now',ppv:'Pay-per-view events',schedule:'Upcoming schedule',channels:'Live TV channels'};
    $('resultsHeading').textContent=titles[state.view];
    const rows=state.entries.filter(matches).sort(sortEntries);
    $('count').textContent=String(rows.length);
    const grid=$('grid');grid.replaceChildren();
    for(const item of rows.slice(0,state.limit))grid.append(buildCard(item));
    $('empty').hidden=rows.length!==0;
    $('showMore').hidden=rows.length<=state.limit;
    const live=state.entries.filter(e=>e.status==='live' && e.kind==='event').length;
    const ppv=state.entries.filter(e=>e.ppv).length;
    const channels=state.entries.filter(e=>e.kind==='channel').length;
    $('summary').textContent=`${live} live · ${ppv} PPV · ${channels} channels`;
    const feature=$('featured');feature.replaceChildren();
    if(state.view==='all' && !state.query && !state.sport){
      const spotlight=state.entries.filter(e=>e.video && (e.featured || e.status==='live')).sort((a,b)=>Number(b.featured)-Number(a.featured)).slice(0,2);
      for(const entry of spotlight){
        const card=el('article','featured-card');
        if(entry.artwork){const picture=el('img','featured-art');picture.src=entry.artwork;picture.alt='';picture.loading='lazy';card.append(picture);}
        card.append(el('span',tagClass(entry),label(entry)),el('h3','',entry.title),
          el('p','',[entry.league,entry.kind==='channel'?'Live 24/7':dateLabel(entry.start)].filter(Boolean).join(' · ')));
        const btn=el('button','','Watch live ↗');btn.addEventListener('click',()=>void openPlayer(entry));card.append(btn);feature.append(card);
      }
    }
  }
  async function refresh() {
    if(state.busy)return;state.busy=true;
    $('refresh').disabled=true;notice('Updating live schedule and broadcast listings…');
    const urls=[['curated','/api/live/catalog'],['raptor','/api/sports/raptor'],['fixtures','/api/sports/events']];
    const results=await Promise.allSettled(urls.map(async ([name,path])=>({ name, data:await request(path) })));
    const loaded=[];const failed=[];let staleSchedule=false;
    for(let i=0;i<results.length;i++){
      const outcome=results[i];
      if(outcome.status!=='fulfilled'){failed.push(urls[i][0]);continue;}
      const {name,data}=outcome.value;
      if(name==='fixtures'&&data.stale)staleSchedule=true;
      const rows=name==='fixtures'?data.events:data.entries;
      if(Array.isArray(rows))for(const row of rows){const item=normalize(row,name);if(item)loaded.push(item);}
    }
    if(!failed.length || loaded.length || !state.entries.length)state.entries=loaded;
    state.busy=false;$('refresh').disabled=false;
    notice(staleSchedule?'Showing last known upcoming fixtures. Live scores may be unavailable.':failed.length?`Some listing feeds are unavailable (${failed.join(', ')}). Showing available results.`:
      `Updated ${new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})} · Video availability depends on provider permissions.`);
    draw();
  }
  function cleanPlayer() {
    if(state.hls){try{state.hls.destroy();}catch{}state.hls=null;}
    const video=$('playerScreen').querySelector('video');
    if(video){try{video.pause();video.removeAttribute('src');video.load();}catch{}}
    const iframe=$('playerScreen').querySelector('iframe');
    if(iframe)iframe.src='about:blank';
    $('playerScreen').replaceChildren();
  }
  function status(message){$('playerStatus').textContent=message;}
  const playerMessage=message=>{cleanPlayer();$('playerScreen').append(el('div','player-message',message));};
  function ensureHlsScript() {
    if(window.Hls)return Promise.resolve(window.Hls);
    if(window.zorviHlsPromise)return window.zorviHlsPromise;
    window.zorviHlsPromise=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/hls.js@1.6.15/dist/hls.min.js';
      script.async=true;script.onload=()=>window.Hls?resolve(window.Hls):reject(Error('HLS support unavailable'));
      script.onerror=()=>reject(Error('HLS library could not be loaded'));document.head.append(script);
    }).catch(error=>{window.zorviHlsPromise=null;throw error;});
    return window.zorviHlsPromise;
  }
  async function play(index) {
    const source=state.sources[index];if(!source)return playerMessage('No active source is available for this listing.');
    state.sourceIndex=index; $('serverSelect').value=String(index);
    cleanPlayer(); const type=source.type;
    status('Selected ' + sourceLabel(source) + '.');
    if(type==='external'){
      const container=el('div','player-message');container.append(el('h3','','External viewing provider'),
        el('p','',`This broadcast opens on ${source.provider||'the provider'}’s website. Its advertising and playback restrictions are controlled by that provider.`));
      const url=new URL(source.url);
      const link=el('a','primary','Open provider ↗');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';
      link.style.cssText='display:inline-block;margin-top:20px;padding:10px 15px;border-radius:10px;background:#704ca7;color:#fff;font-weight:800';
      container.append(link);$('playerScreen').append(container);return;
    }
    if(type==='iframe'){
      const frame=el('iframe');frame.title=(state.selected?.title||'Live')+' playback · '+sourceLabel(source);
      frame.src=source.url;frame.allowFullscreen=true;frame.loading='eager';frame.referrerPolicy='strict-origin-when-cross-origin';
      frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
      $('playerScreen').append(frame);status('Third-party players may have their own restrictions. Use Change source if playback fails.');return;
    }
    const video=el('video');video.controls=true;video.playsInline=true;video.autoplay=false;
    video.setAttribute('controlsList','nodownload');
    video.addEventListener('error',()=>status('Playback failed on this source. Choose another server or retry.'));
    $('playerScreen').append(video);
    if(type==='hls'){
      if(video.canPlayType('application/vnd.apple.mpegurl')){video.src=source.url;video.load();return;}
      try{
        const Hls=await ensureHlsScript();
        if(state.selected===null || state.sources[state.sourceIndex]!==source || !video.isConnected)return;
        if(!Hls.isSupported())throw Error('HLS is unavailable in this browser');
        state.hls=new Hls({ enableWorker:true, lowLatencyMode:true });
        state.hls.on(Hls.Events.ERROR,(_event,data)=>{if(data.fatal)status('Stream error. Try changing the source.');});
        state.hls.loadSource(source.url);state.hls.attachMedia(video);
      }catch(err){if(video.isConnected)status(err.message+'; try a different browser or server.');}
      return;
    }
    video.src=source.url;video.load();
  }
  async function openPlayer(item) {
    state.lastFocus=document.activeElement;state.selected=item;state.sources=[];state.sourceIndex=0;
    $('playerTitle').textContent=item.title;
    $('playerSubtitle').textContent=[item.sport,item.league,item.kind==='channel'?'24/7 channel':dateLabel(item.start)].filter(Boolean).join(' · ');
    $('playerModal').hidden=false;document.body.classList.add('modal-open');
    $('playerClose').focus();$('serverSelect').replaceChildren();playerMessage('Checking available playback sources…');status('Loading player information…');
    try{
      let sources=[];
      if(item.origin==='curated'){
        const data=await request('/api/live/'+encodeURIComponent(item.id)+'/sources');sources=data.sources||[];
      } else if(item.origin==='raptor'){
        const data=await request('/api/sports/raptor/'+encodeURIComponent(item.id));
        if(data.embed){
          const url=new URL(data.embed);
          if(url.origin==='https://ntv.st' && url.pathname==='/embed') sources=[{label:'Partner player',provider:'Partner',type:'iframe',url:url.href}];
        }
      }
      if(state.selected!==item)return;
      state.sources=sources;
      if(!sources.length){playerMessage('There is no approved playable source for this broadcast right now.');status('Try another listing or return later.');return;}
      sources.forEach((source,i)=>$('serverSelect').add(new Option(sourceLabel(source),String(i))));
      await play(0);
    }catch(error){if(state.selected===item){playerMessage('This stream is temporarily unavailable.');status(error.message);}}
  }
  function closePlayer() {
    cleanPlayer();state.selected=null;state.sources=[];$('playerModal').hidden=true;document.body.classList.remove('modal-open');
    if(state.lastFocus?.isConnected)state.lastFocus.focus({preventScroll:true});
  }
  $('tabs').addEventListener('click',event=>{
    const button=event.target.closest('[data-view]');if(!button)return;
    state.view=button.dataset.view;state.limit=18;draw();
  });
  $('sportFilter').addEventListener('change',()=>{state.sport=$('sportFilter').value;state.limit=18;draw();});
  $('search').addEventListener('input',()=>{state.query=$('search').value.trim().toLowerCase();state.limit=18;draw();});
  $('refresh').addEventListener('click',()=>void refresh());
  $('showMore').addEventListener('click',()=>{state.limit+=18;draw();});
  $('playerClose').addEventListener('click',closePlayer);
  $('playerModal').addEventListener('click',event=>{if(event.target.hasAttribute('data-close'))closePlayer();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape' && !$('playerModal').hidden)closePlayer();});
  $('serverSelect').addEventListener('change',()=>void play(Number($('serverSelect').value)));
  $('retryPlayer').addEventListener('click',()=>void play(state.sourceIndex));
  $('fullscreenPlayer').addEventListener('click',()=>{
    const screen=$('playerScreen');if(screen.requestFullscreen)screen.requestFullscreen().catch(()=>status('Fullscreen is unavailable in this browser.'));
  });
  const hash=new URLSearchParams(location.search).get('view');
  if(['all','live','ppv','schedule','channels'].includes(hash))state.view=hash;
  void refresh();
  setInterval(()=>{if(!document.hidden && $('playerModal').hidden)void refresh();},120_000);
})();
