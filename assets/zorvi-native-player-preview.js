'use strict';
/* Zorvi first-party video playback preview. Reuses documented external embeds without copying their streams. */
(() => {
  if (location.hostname !== 'zorvi.onrender.com') return;
  const $ = id => document.getElementById(id);
  const input = new URL(location.href);
  const nativeOnly=input.pathname.replace(/\/$/,'')==='/player/native'||/^\/embed\/(?:movie|tv)\//.test(input.pathname);
  if(nativeOnly)document.documentElement.classList.add('zorvi-native-cinema');
  const embedded=nativeOnly&&input.searchParams.get('embedded')==='1'&&window.parent!==window;
  if(embedded)document.documentElement.classList.add('zorvi-native-embedded');
  const staffInline=!nativeOnly&&input.searchParams.get('staff_test')==='1'&&window.parent!==window;
  const staffStandalone=input.pathname==='/staff/playback-test'&&window.parent===window;
  const staffTest=staffInline||staffStandalone;
  const requestedProvider=staffTest?input.searchParams.get('provider'):null;
  if(staffInline)document.documentElement.classList.add('zorvi-staff-test');
  const routeMovie = /^\/embed\/movie\/([1-9]\d{0,9})\/?$/.exec(input.pathname);
  const routeTV = /^\/embed\/tv\/([1-9]\d{0,9})\/([1-9]\d{0,2})\/([1-9]\d{0,2})\/?$/.exec(input.pathname);
  const demo = input.searchParams.get('demo') === '1' && !routeMovie && !routeTV;
  const type = routeMovie ? 'movie' : routeTV ? 'tv' : input.searchParams.get('type');
  const id = routeMovie ? routeMovie[1] : routeTV ? routeTV[1] : input.searchParams.get('id');
  const season = routeTV ? Number(routeTV[2]) : Number(input.searchParams.get('season') || 1);
  const episode = routeTV ? Number(routeTV[3]) : Number(input.searchParams.get('episode') || 1);
  const valid = /^(movie|tv)$/.test(String(type || '')) && /^[1-9]\d{0,9}$/.test(String(id || '')) &&
    (type !== 'tv' || (Number.isInteger(season) && season>=1 && season<=999 &&
      Number.isInteger(episode) && episode>=1 && episode<=999));
  const preview = demo || valid;
  const titleKey = !demo && valid ? type + '-' + id + (type === 'tv' ? '-s' + season + '-e' + episode : '') : 'demo';
  const video = $('video'), iframe = $('providerFrame'), screen = $('screen');
  let hls = null, selected = null, sourceOptions = [], nativeOptions = [], signedIn = false;
  let blocked = new Set(), staffDefault = '', lastStored = 0, captionNumber = -1, activeTextTracks = [];
  let accountId='',profileId='',resumeRevision=null,resumePosition=0,savePending=false,resumeConflict=false,metadata=null;
  let generation=0,retryUsed=false,retryTimer=null,resetting=false,nativeStarted=false,attemptId='',attemptStart=0,failureSent=false,recoveryPosition=0;
  let preferred={audio:'',subtitle:''};
  const storageRead=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}};
  const storageWrite=(key,value)=>{if(staffTest)return;try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
  const prefKey=()=> 'zorvi:native:preferences:'+ (accountId?accountId+':'+profileId:'guest');
  const sourceKey=()=> 'zorvi:native:success:'+ (accountId?accountId+':'+profileId:'guest')+':'+titleKey;
  const guestResumeKey=()=> 'zorvi:native:resume:guest:'+titleKey;
  const profileHeaders=()=> accountId&&profileId?{'X-Zorvi-Viewing-Account':accountId,'X-Zorvi-Viewing-Profile':profileId}:{};
  const validLang=x=>typeof x==='string'&&/^[a-z]{2,3}(?:-[a-z0-9]{2,8}){0,2}$/i.test(x);
  const lang=x=>validLang(x)?x.toLowerCase():'';
  function trackIndex(tracks,wanted){if(!wanted||!tracks)return -1;const values=Array.from(tracks,t=>lang(t.lang||t.language));const exact=values.indexOf(wanted);return exact>=0?exact:values.findIndex(x=>x&&x.split('-')[0]===wanted.split('-')[0]);}
  function remember(kind,value){preferred[kind]=value;storageWrite(prefKey(),preferred);}
  function telemetry(event){
    if(staffTest||!selected?.native||selected.demo||!attemptId)return;
    const body={provider:'zorvi-native',native_source:selected.rawId,event,device:matchMedia('(max-width:768px)').matches?'mobile':'web',media_type:type,media_id:Number(id),season:type==='tv'?season:0,episode:type==='tv'?episode:0,attempt_id:attemptId,startup_ms:Math.min(300000,Math.max(0,Math.round(performance.now()-attemptStart)))};
    void fetch('/api/playback/events',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),keepalive:true}).catch(()=>{});
  }
  function nativeFailure(message,transient=true){
    if(!selected?.native||resetting||retryTimer)return;
    if(!failureSent){failureSent=true;telemetry('provider_error');}
    if(!transient||retryUsed){fail(message+' Select Retry or another authorized source.');return;}
    retryUsed=true;const current=selected,job=generation;
    recoveryPosition=nativeStarted&&Number.isFinite(video.currentTime)?video.currentTime:recoveryPosition;
    setStatus('Temporary playback problem. Reconnecting once…');
    retryTimer=setTimeout(()=>{retryTimer=null;if(job!==generation||selected!==current)return;telemetry('retry');choose(current,true);},1200);
  }
  async function loadResume(){
    if(!signedIn||!accountId||!profileId)return;
    try{const q=new URLSearchParams({type,id,season:String(season),episode:String(episode)});const r=await fetch('/api/progress/native-resume?'+q,{credentials:'same-origin',cache:'no-store',headers:profileHeaders(),signal:AbortSignal.timeout(5000)});if(!r.ok)return;const data=await r.json();resumeRevision=Number(data.record?.last_watched_at||0);resumePosition=data.record&&!Number(data.record.completed)?Number(data.record.position_seconds)||0:0;}catch{}
  }
  async function saveResume(final=false){
    if(staffTest||!selected?.native||selected.demo||!nativeStarted||resumeConflict||savePending)return;
    const time=video.currentTime,duration=video.duration;
    if(!Number.isFinite(duration)||duration<1||duration>86400||!Number.isFinite(time)||time<5||time>duration+2)return;
    if(!signedIn){if(!accountId)storageWrite(guestResumeKey(),video.ended||time/duration>=.93?0:time);return;}
    if(resumeRevision===null||!metadata)return;
    savePending=true;
    const body={media_type:type,media_id:Number(id),season_number:type==='tv'?season:0,episode_number:type==='tv'?episode:0,title:String(metadata.title||metadata.name||'Untitled'),poster_path:/^\/[a-zA-Z0-9_.-]{1,200}$/.test(metadata.poster_path||'')?metadata.poster_path:'',position_seconds:time,duration_seconds:duration,completed:video.ended,source_id:'native-'+selected.rawId,native_source:selected.rawId,native_revision:resumeRevision};
    try{const r=await fetch('/api/progress',{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json',...profileHeaders()},body:JSON.stringify(body),keepalive:final,signal:AbortSignal.timeout(6000)});if(r.status===409){resumeConflict=true;setStatus('Progress was updated on another device. Your current playback continues.');return;}if(r.ok){const data=await r.json();if(Number.isSafeInteger(data.revision))resumeRevision=data.revision;}}catch{}finally{savePending=false;}
  }
  const show = (element, visible) => { element.hidden = !visible; };
  const setStatus = value => { $('playerStatus').textContent = nativeOnly&&/^(Loading Zorvi (?:player demo|Native video)…|Zorvi Native playback started\.|Playing Zorvi test clip\.)$/.test(value)?'':value; };
  const fail = value => { $('playerError').textContent = value; show($('playerError'), true); setStatus(value); if(nativeOnly){cinemaLoading(false);cinemaReveal();} };
  function formatTime(value) {
    if (!Number.isFinite(value) || value < 0) return '00:00';
    const total=Math.floor(value),minutes=Math.floor(total/60),seconds=total%60;
    return (minutes >= 60 ? Math.floor(minutes/60)+':' : '') + String(minutes%60).padStart(2,'0')+':'+String(seconds).padStart(2,'0');
  }
  async function getJson(url) {
    const controller=nativeOnly?new AbortController():null;
    const timer=controller?setTimeout(()=>controller.abort(),8000):null;
    try{const response=await fetch(url,{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},...(controller?{signal:controller.signal}:{})});
      if(!response.ok)throw Error('Request returned '+response.status);return await response.json();
    }finally{if(timer)clearTimeout(timer);}
  }
  const embedProviders = [
    {id:'cinesrc',name:'CineSrc',host:'cinesrc.st',premium:true,
      link:()=> type==='movie' ? '/embed/movie/'+id+'?autoplay=false&autonext=false&continueprompt=false&color=%23b78cf5'
        : '/embed/tv/'+id+'?s='+season+'&e='+episode+'&autoplay=false&autonext=false&continueprompt=false&color=%23b78cf5'},
    {id:'stellar',name:'Stellar',host:'stellar.rip',premium:true,
      link:()=>type==='movie' ? '/en/watch/embed/movie/'+id+'?theme=9B8CFF&autoPlay=false'
        : '/en/watch/embed/tv/'+id+'-'+season+'-'+episode+'?theme=9B8CFF&autoPlay=false&nextButton=false&autoNext=false'},
    {id:'vidlink',name:'VidLink',host:'vidlink.pro',premium:true,
      link:()=>type==='movie'?'/movie/'+id:'/tv/'+id+'/'+season+'/'+episode},
    {id:'embedwave',name:'EmbedWave',host:'embedwave.cc',premium:true,
      link:()=>type==='movie'?'/embed/movie/'+id:'/embed/tv/'+id+'/'+season+'/'+episode},
    {id:'vidcore',name:'VidCore',host:'vidcore.org',premium:true,
      link:()=>type==='movie'?'/embed/movie/'+id:'/embed/tv/'+id+'/'+season+'/'+episode},
    {id:'vidsrc',name:'VidSrc.to',host:'vidsrc.to',premium:false,
      link:()=>type==='movie'?'/embed/movie/'+id:'/embed/tv/'+id+'/'+season+'/'+episode},
    {id:'vidfast',name:'VidFast',host:'vidfast.vc',premium:false,
      link:()=>type==='movie'?'/movie/'+id+'?autoPlay=false':'/tv/'+id+'/'+season+'/'+episode+'?autoPlay=false'},
    {id:'vixsrc',name:'VixSrc',host:'vixsrc.to',premium:false,
      link:()=>type==='movie'?'/movie/'+id+'?autoplay=false':'/tv/'+id+'/'+season+'/'+episode+'?autoplay=false'},
    {id:'nontongo',name:'NontonGo',host:'www.nontongo.win',premium:false,
      link:()=>type==='movie'?'/embed/movie/'+id:'/embed/tv/'+id+'/'+season+'/'+episode},
    {id:'vidnest',name:'VidNest',host:'vidnest.fun',premium:false,
      link:()=>type==='movie'?'/movie/'+id:'/tv/'+id+'/'+season+'/'+episode},
    {id:'superembed',name:'SuperEmbed',host:'multiembed.mov',premium:false,
      link:()=>type==='movie'? '/?video_id='+id+'&tmdb=1' : '/?video_id='+id+'&tmdb=1&s='+season+'&e='+episode}
  ];
  function stopping() {
    resetting=true;generation++;clearTimeout(retryTimer);retryTimer=null;
    if(nativeOnly){cinemaLoading(false);clearTimeout(cinemaTimer);screen.classList.remove('cinema-idle');}
    try { video.pause(); } catch (_) {}
    video.removeAttribute('src');
    video.querySelectorAll('track').forEach(track=>track.remove());
    video.load();
    if(hls){try{hls.destroy()}catch(_){}hls=null}
    iframe.src='about:blank';
    show(video,false);show(iframe,false);show($('videoHud'),false);show($('placeholder'),false);
    show($('playerError'),false);show($('retry'),false);
    $('audioSelect').hidden=true;$('qualitySelect').hidden=true;$('captions').hidden=true;
    $('volume').value='1';captionNumber=-1;activeTextTracks=[];
    const cine = $('cineCommands');
    if(cine) cine.remove();
    resetting=false;
  }
  function commandCine(command,args) {
    if(selected?.id !== 'cinesrc' || iframe.hidden || !iframe.contentWindow) return;
    iframe.contentWindow.postMessage({type:'cinesrc:command',command:command,args:args || []},'https://cinesrc.st');
  }
  function cineControls() {
    const row=document.createElement('span');row.id='cineCommands';row.className='player-footer-actions';
    const play=document.createElement('button');play.type='button';play.className='mini-btn';play.textContent='▶ Play';play.title='Ask CineSrc to play the current video';
    play.addEventListener('click',()=>commandCine('play'));
    const pause=document.createElement('button');pause.type='button';pause.className='mini-btn';pause.textContent='Ⅱ Pause';
    pause.addEventListener('click',()=>commandCine('pause'));
    const skip=document.createElement('button');skip.type='button';skip.className='mini-btn';skip.textContent='↻ +10s';
    skip.addEventListener('click',()=>{commandCine('getCurrentTime');window.__zorviCinePendingSeek=true});
    row.append(play,pause,skip);
    $('frameFullscreen').parentNode.prepend(row);
  }
  window.addEventListener('message',event=>{
    if(event.origin!=='https://cinesrc.st' || event.source!==iframe.contentWindow || selected?.id!=='cinesrc')return;
    const body=event.data;
    if(!body||typeof body!=='object')return;
    if(body.type==='cinesrc:ready')setStatus('CineSrc player ready. Select Play to begin.');
    if(body.type==='cinesrc:play')setStatus('CineSrc reports playback started.');
    if(body.type==='cinesrc:pause')setStatus('CineSrc paused.');
    if(body.type==='cinesrc:error')fail('CineSrc reported a playback error. Choose another source.');
    if(body.type==='cinesrc:response' && body.command==='getCurrentTime' && window.__zorviCinePendingSeek){
      window.__zorviCinePendingSeek=false;
      const value=Number(body.result);
      if(Number.isFinite(value)&&value>=0)commandCine('seek',[value+10]);
    }
  });
  function renderSources() {
    const list=$('sourceList');list.replaceChildren();
    sourceOptions = nativeOptions.map(entry => ({
      id:'native:'+entry.id,rawId:entry.id,name:entry.label,format:entry.format,url:entry.url,subtitles:entry.subtitles,
      category: demo?'DEMO':'NATIVE',native:true,demo
    }));
    if(!demo&&!nativeOnly){
      for(const provider of embedProviders) {
        if(blocked.has(provider.id))continue;
        sourceOptions.push(Object.assign({category:provider.premium?'PREMIUM':'EXTERNAL',native:false},provider));
      }
    }
    if(staffTest)sourceOptions=sourceOptions.filter(s=>!s.native&&s.id===requestedProvider);
    $('sourceCount').textContent=String(sourceOptions.length);
    if(nativeOnly){const toggle=$('nativeOptionsToggle');toggle.hidden=sourceOptions.length<2;if(sourceOptions.length<2){$('nativeSourcesPanel').hidden=true;toggle.setAttribute('aria-expanded','false');}}
    if(!sourceOptions.length){
      const p=document.createElement('p');p.className='source-skeleton';p.textContent='No configured sources for this title.';list.append(p);return;
    }
    sourceOptions.forEach(entry=>{
      const locked=entry.premium&&!signedIn;
      const btn=document.createElement('button');btn.type='button';btn.className='source-card';btn.setAttribute('aria-pressed',String(selected?.id===entry.id));
      btn.title=locked?'Sign in to use this source':'Choose '+entry.name;
      const ico=document.createElement('span');ico.className='source-icon';ico.textContent=entry.native?'✦':entry.id==='cinesrc'?'▶':'◈';
      const detail=document.createElement('span');detail.className='source-details';
      const strong=document.createElement('strong');strong.textContent=entry.name;
      const small=document.createElement('small');
      small.textContent=entry.native ? (entry.demo?'Play a local test video; not this movie':entry.format.toUpperCase()+(storageRead(sourceKey(),null)?.id===entry.id&&Date.now()-Number(storageRead(sourceKey(),null)?.at)<7*86400000?' · Played on this device':' · Playback unverified')) :
        (locked?'Free account required':'External embed · availability unverified');
      const tag=document.createElement('span');tag.className='source-tag';tag.textContent=locked?'SIGN IN':entry.category;
      detail.append(strong,small);btn.append(ico,detail,tag);
      btn.addEventListener('click',()=>{
        if(locked){
          location.assign('/login?return='+encodeURIComponent(location.pathname+location.search));
          return;
        }
        choose(entry);
      });
      list.append(btn);
    });
  }
  function choose(entry,recovering=false) {
    if(!entry||(nativeOnly&&!entry.native))return;
    if(!recovering){retryUsed=false;recoveryPosition=0;void saveResume(true);}
    stopping();selected=entry;nativeStarted=false;failureSent=false;attemptId=globalThis.crypto?.randomUUID?.()||'';attemptStart=performance.now();renderSources();show($('retry'),true);
    if(!staffTest&&!entry.demo&&!entry.native) {try{localStorage.setItem('zorvi:preview-player-source:'+titleKey,entry.id)}catch(_){}}
    if(entry.native){telemetry('selected');return void startNative(entry);}
    const url='https://'+entry.host+entry.link();
    const destination=new URL(url);
    if(destination.hostname!==entry.host || destination.protocol!=='https:')return fail('The selected server URL could not be validated.');
    iframe.title='External playback provider: '+entry.name;
    iframe.src=destination.href;
    show(iframe,true);
    setStatus('Opening '+entry.name+'. Stream availability has not been verified.');
    iframe.onload=()=>{if(selected===entry)setStatus(entry.name+' loaded its player. This does not confirm playback.')};
    if(entry.id==='cinesrc')cineControls();
    $('sourceNotice').textContent='You selected '+entry.name+'. It controls its own video stream, subtitle languages and advertising. Zorvi cannot inspect or extract video data from this external player.';
    $('aboutText').textContent='This title is displayed through '+entry.name+"'s embedded player. Use the embedded video's subtitle and audio settings where offered. Switch to Zorvi Native if a verified direct stream is configured.";
  }
  let libraryPromise=null;
  function loadHls() {
    if(window.Hls)return Promise.resolve(window.Hls);
    if(libraryPromise)return libraryPromise;
    libraryPromise=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      // Pinned official hls.js release. Loaded only when a licensed HLS stream needs it.
      script.src='https://cdn.jsdelivr.net/npm/hls.js@1.7.4/dist/hls.min.js';
      script.crossOrigin='anonymous';
      script.onload=()=>window.Hls?resolve(window.Hls):reject(Error('HLS library unavailable'));
      script.onerror=()=>reject(Error('HLS library could not load'));
      document.head.append(script);
    }).catch(error=>{libraryPromise=null;throw error});
    return libraryPromise;
  }
  function addTracks(tracks) {
    activeTextTracks=[];
    for(const item of Array.isArray(tracks)?tracks:[]){
      if(!item||!item.url||!/^[a-z]{2,3}(?:-[a-zA-Z]{2,4})?$/.test(String(item.lang)))continue;
      const track=document.createElement('track');track.kind='subtitles';track.label=String(item.label||item.lang);track.srclang=item.lang;
      track.src=item.url;video.append(track);activeTextTracks.push(track);
    }
    show($('captions'),activeTextTracks.length>0);
    $('captions').textContent='CC Off';
    $('captions').title=activeTextTracks.length?'Cycle subtitle languages':'No subtitles configured';
    if(preferred.subtitle&&preferred.subtitle!=='off'){
      const wanted=trackIndex(activeTextTracks.map(t=>({lang:t.srclang})),preferred.subtitle);
      if(wanted>=0){captionNumber=wanted;activeTextTracks[wanted].track.mode='showing';$('captions').textContent='CC '+activeTextTracks[wanted].srclang.toUpperCase();}
    }
  }
  function populateAudio() {
    const tracks=hls&&hls.audioTracks?.length?hls.audioTracks:video.audioTracks;
    const select=$('audioSelect');select.replaceChildren();
    if(!tracks||tracks.length<=1){select.hidden=true;return}
    for(let i=0;i<tracks.length;i++){
      const opt=document.createElement('option');opt.value=String(i);
      opt.textContent=String(tracks[i].name||tracks[i].lang||tracks[i].language||'Track '+(i+1));select.append(opt);
    }
    const wanted=trackIndex(tracks,preferred.audio);
    if(wanted>=0){if(hls)hls.audioTrack=wanted;else for(let i=0;i<tracks.length;i++)tracks[i].enabled=i===wanted;}
    select.value=String(wanted>=0?wanted:hls?hls.audioTrack:0);select.hidden=false;
  }
  function populateQuality() {
    const select=$('qualitySelect');select.replaceChildren();
    if(!hls||!hls.levels||hls.levels.length<2){select.hidden=true;return}
    const auto=document.createElement('option');auto.value='-1';auto.textContent='Auto quality';select.append(auto);
    hls.levels.forEach((level,index)=>{
      const opt=document.createElement('option');opt.value=String(index);
      opt.textContent=(level.height?String(level.height)+'p':'Level '+(index+1));select.append(opt);
    });select.value='-1';select.hidden=false;
  }
  async function startNative(entry) {
    video.muted=false;video.volume=Number($('volume').value)||1;
    show(video,true);show($('videoHud'),true);
    if(nativeOnly){cinemaLoading(true);cinemaReveal();}
    $('modeLabel').textContent=entry.demo?'CC0 TEST CLIP':entry.format.toUpperCase()+' PLAYBACK';
    $('sourceNotice').textContent=entry.demo?
      'This is a test clip for evaluating Zorvi’s original video controls; it is NOT the selected movie or show.':
      'Native video and captions are served from the verified stream configured for this title. Availability depends on that licensed stream.';
    $('aboutText').textContent=entry.demo?'A short first-party demo of Zorvi playback, volume, seeking, fullscreen and resume controls. This clip is not a full movie.':
      'Zorvi Native playback supports local resume, caption tracks and selectable audio/quality options when supplied by your approved stream.';
    addTracks(entry.subtitles);
    setStatus(entry.demo?'Loading Zorvi player demo…':'Loading Zorvi Native video…');
    const playWhenReady=()=>{
      const job=generation;const pending=video.play();
      if(pending&&typeof pending.catch==='function')pending.catch(()=>{if(job===generation&&!failureSent){if(nativeOnly){cinemaLoading(false);cinemaReveal();}setStatus('Tap Play to start Zorvi video.');}});
    };
    try {
      if(entry.format==='hls' && !video.canPlayType('application/vnd.apple.mpegurl')){
        const job=generation;const Hls=await loadHls();
        if(selected!==entry||job!==generation)return;
        if(!Hls.isSupported())throw Error('HLS playback is unsupported in this browser');
        hls=new Hls({enableWorker:true,lowLatencyMode:false});
        hls.on(Hls.Events.MEDIA_ATTACHED,()=>{if(selected===entry)hls.loadSource(entry.url)});
        hls.on(Hls.Events.MANIFEST_PARSED,()=>{if(selected!==entry||job!==generation)return;populateQuality();populateAudio();if(nativeOnly)playWhenReady();});
        if(Hls.Events.AUDIO_TRACKS_UPDATED)hls.on(Hls.Events.AUDIO_TRACKS_UPDATED,populateAudio);
        hls.on(Hls.Events.ERROR,(_,data)=>{if(data?.fatal&&job===generation)nativeFailure('Video stream error.',data.type===Hls.ErrorTypes.NETWORK_ERROR)});
        hls.attachMedia(video);
      }else{video.src=entry.url;video.load()}
      // Selection is a user gesture; autoplay is attempted but never required.
      if(!nativeOnly||!hls)playWhenReady();
    }catch(error){if(selected===entry&&!resetting)nativeFailure(error.message||'Unable to load this video.',false);}
  }
  function applyMetadata(data) {
    if(!data)return;
    metadata=data;
    const name=String(data.title||data.name||'Untitled');
    $('title').textContent=name;document.title=name+' · Zorvi Player';
    $('aboutTitle').textContent='About '+name;
    const overview=String(data.overview||'No synopsis is available for this title.');
    $('subtitle').textContent=overview.length>180?overview.slice(0,177)+'…':overview;
    const year=String(data.release_date||data.first_air_date||'').slice(0,4);
    $('titleMeta').replaceChildren();
    for(const value of [type==='movie'?'MOVIE':'TV SERIES',year||'YEAR UNAVAILABLE',data.original_language?String(data.original_language).toUpperCase()+' ORIGINAL AUDIO':null].filter(Boolean)){
      const chip=document.createElement('span');chip.textContent=value;$('titleMeta').append(chip);
    }
    if(/^\/[a-zA-Z0-9_.\/-]+$/.test(String(data.poster_path||''))&&!String(data.poster_path).includes('..')){
      $('poster').src='https://image.tmdb.org/t/p/w342'+data.poster_path;
      $('poster').alt='Poster for '+name;show($('poster'),true);show($('posterPlaceholder'),false);
    }
    $('aboutText').textContent=overview;
    if(type==='tv'){populateSeasons(data);}
  }
  let seasons=[],loadedEpisodes=[];
  function populateSeasons(data){
    const list=Array.isArray(data.seasons)?data.seasons.filter(s=>s?.season_number>0):[];
    seasons=list.sort((a,b)=>a.season_number-b.season_number);
    const select=$('seasonSelect');select.replaceChildren();
    for(const row of seasons){const option=document.createElement('option');option.value=String(row.season_number);option.textContent='Season '+row.season_number;select.append(option)}
    if(seasons.length&&!seasons.some(row=>row.season_number===season)){
      const option=document.createElement('option');option.value=String(season);option.textContent='Season '+season;select.append(option)}
    select.value=String(season);
    show($('episodePanel'),true);
    populateEpisodes(season);
  }
  async function populateEpisodes(target){
    const select=$('episodeSelect');select.replaceChildren();
    try{
      const data=await getJson('/api/media/tv/'+id+'/season/'+target);
      if(type!=='tv')return;
      loadedEpisodes=Array.isArray(data.episodes)?data.episodes.filter(x=>Number.isInteger(x.episode_number)&&x.episode_number>0):[];
    }catch(_){loadedEpisodes=[]}
    if(!loadedEpisodes.length){loadedEpisodes=[{episode_number:episode,name:'Episode '+episode}]}
    for(const ep of loadedEpisodes){const opt=document.createElement('option');opt.value=String(ep.episode_number);opt.textContent='Episode '+ep.episode_number+(ep.name?' · '+ep.name:'');select.append(opt)}
    if(!loadedEpisodes.some(e=>e.episode_number===episode)){
      const extra=document.createElement('option');extra.value=String(episode);extra.textContent='Episode '+episode;select.append(extra)}
    select.value=String(target===season?episode:loadedEpisodes[0].episode_number);
  }
  function episodeUrl(nextSeason,nextEpisode){
    if(!Number.isInteger(nextSeason)||!Number.isInteger(nextEpisode)||nextSeason<1||nextEpisode<1||nextSeason>999||nextEpisode>999)return null;
    return (nativeOnly?'/player/native':'/player/preview')+'?type=tv&id='+encodeURIComponent(id)+'&season='+nextSeason+'&episode='+nextEpisode+(embedded?'&embedded=1':'');
  }
  function changeEpisode(s,e){const target=episodeUrl(s,e);if(target)location.assign(target)}
  function episodeStep(dir){
    if(type!=='tv')return;
    const episodes=loadedEpisodes.map(x=>x.episode_number),i=episodes.indexOf(episode);
    const next=episodes[i+dir];if(next)changeEpisode(season,next);
    else if(dir===1&&seasons.some(x=>x.season_number===season+1))changeEpisode(season+1,1);
    else if(dir===-1&&season>1)changeEpisode(season-1,1);
    else setStatus('No more episodes are listed in this direction.');
  }
  let cinemaTimer=null;
  function cinemaLoading(active){
    if(!nativeOnly)return;
    $('cinemaLoader').hidden=!active;
    screen.setAttribute('aria-busy',String(active));
  }
  function cinemaReveal(){
    if(!nativeOnly)return;
    clearTimeout(cinemaTimer);
    screen.classList.remove('cinema-idle');
    if(!video.hidden&&!video.paused&&!video.ended&&$('cinemaLoader').hidden&&$('playerError').hidden){
      cinemaTimer=setTimeout(()=>{
        if(!video.paused&&!video.ended&&$('cinemaLoader').hidden&&$('playerError').hidden&&!screen.querySelector('button:focus-visible,select:focus-visible,input:focus-visible'))screen.classList.add('cinema-idle');
      },5000);
    }
  }
  function wireCinema(){
    if(!nativeOnly)return;
    $('nativeSourcesPanel').hidden=true;
    $('cinemaWake').hidden=false;
    $('nativeOptionsToggle').addEventListener('click',()=>{
      const panel=$('nativeSourcesPanel');panel.hidden=!panel.hidden;
      $('nativeOptionsToggle').setAttribute('aria-expanded',String(!panel.hidden));
      if(!panel.hidden)panel.scrollIntoView({block:'nearest',behavior:'auto'});
    });
    for(const name of ['pointermove','pointerdown','touchstart','focusin','keydown'])screen.addEventListener(name,cinemaReveal);
    $('cinemaWake').addEventListener('click',cinemaReveal);
    video.addEventListener('canplay',()=>{cinemaLoading(false);cinemaReveal();});
    video.addEventListener('playing',()=>{cinemaLoading(false);cinemaReveal();});
    for(const name of ['pause','ended','error'])video.addEventListener(name,()=>{cinemaLoading(false);cinemaReveal();});
    video.addEventListener('waiting',()=>{if(!video.paused&&!resetting){cinemaLoading(true);cinemaReveal();}});
    window.addEventListener('pagehide',()=>clearTimeout(cinemaTimer));
  }
  function wire() {
    wireCinema();
    $('tryDemo').addEventListener('click',()=>location.assign((nativeOnly?'/player/native':'/player/preview')+'?demo=1'));
    $('retry').addEventListener('click',()=>choose(selected));
    $('frameFullscreen').addEventListener('click',()=>screen.requestFullscreen?.().catch(()=>setStatus('Fullscreen is not available here.')));
    $('fullscreen').addEventListener('click',()=>screen.requestFullscreen?.().catch(()=>setStatus('Fullscreen is not available here.')));
    $('share').addEventListener('click',()=>{
      const url=location.href;
      navigator.clipboard?.writeText(url).then(()=>setStatus('Player link copied.'),()=>setStatus('Copy this address: '+url));
    });
    $('playPause').addEventListener('click',()=>video.paused?video.play().catch(()=>{}):video.pause());
    $('rewind').addEventListener('click',()=>{if(Number.isFinite(video.duration))video.currentTime=Math.max(0,video.currentTime-10)});
    $('forward').addEventListener('click',()=>{if(Number.isFinite(video.duration))video.currentTime=Math.min(video.duration,video.currentTime+10)});
    $('seek').addEventListener('input',()=>{if(Number.isFinite(video.duration)&&video.duration>0)video.currentTime=Number($('seek').value)/100*video.duration});
    $('volume').addEventListener('input',()=>{video.volume=Number($('volume').value);video.muted=false;$('mute').textContent='◖))'});
    $('mute').addEventListener('click',()=>{video.muted=!video.muted;$('mute').textContent=video.muted?'◖×':'◖))'});
    $('audioSelect').addEventListener('change',()=>{
      const index=Number($('audioSelect').value);const tracksForChoice=hls?hls.audioTracks:video.audioTracks;const chosen=tracksForChoice?.[index];const code=lang(chosen?.lang||chosen?.language);if(code)remember('audio',code);
      if(hls){hls.audioTrack=index;return}
      const tracks=video.audioTracks;
      if(tracks)for(let i=0;i<tracks.length;i++)tracks[i].enabled=i===index;
    });
    $('qualitySelect').addEventListener('change',()=>{if(hls)hls.currentLevel=Number($('qualitySelect').value)});
    $('captions').addEventListener('click',()=>{
      if(!video.textTracks?.length)return;
      captionNumber=captionNumber>=activeTextTracks.length-1?-1:captionNumber+1;
      for(let i=0;i<video.textTracks.length;i++)video.textTracks[i].mode=i===captionNumber?'showing':'disabled';
      $('captions').textContent=captionNumber<0?'CC Off':'CC '+String(activeTextTracks[captionNumber].srclang).toUpperCase();
      remember('subtitle',captionNumber<0?'off':lang(activeTextTracks[captionNumber].srclang));
    });
    $('seasonSelect').addEventListener('change',()=>{populateEpisodes(Number($('seasonSelect').value))});
    $('episodeSelect').addEventListener('change',()=>changeEpisode(Number($('seasonSelect').value),Number($('episodeSelect').value)));
    $('nextEpisode').addEventListener('click',()=>episodeStep(1));
    $('prevEpisode').addEventListener('click',()=>episodeStep(-1));
    video.addEventListener('loadedmetadata',()=>{
      const max=video.duration;
      if(Number.isFinite(max)&&max>0&&!selected?.demo){
        const previous=recoveryPosition||resumePosition;
        if(Number.isFinite(previous)&&previous>4&&previous<max-10)video.currentTime=previous;
      }
      populateAudio();
    });
    video.addEventListener('playing',()=>{if(!selected?.native||resetting)return;setStatus(selected.demo?'Playing Zorvi test clip.':'Zorvi Native playback started.');$('playPause').textContent='Ⅱ';if(!nativeStarted){nativeStarted=true;telemetry('confirmed_start');if(!selected.demo){storageWrite(sourceKey(),{id:selected.rawId,at:Date.now()});renderSources();}}});
    video.addEventListener('pause',()=>{$('playPause').textContent='▶';if(!resetting)void saveResume(true);});
    video.addEventListener('waiting',()=>setStatus('Buffering video…'));
    video.addEventListener('ended',()=>{setStatus('Playback finished.');void saveResume(true);});
    window.addEventListener('pagehide',()=>void saveResume(true));
    document.addEventListener('visibilitychange',()=>{if(document.hidden)void saveResume(true);});
    video.addEventListener('error',()=>{if(selected?.native&&video.error&&!resetting)nativeFailure('The direct video could not play.',video.error.code===2);});
    video.addEventListener('timeupdate',()=>{
      const time=video.currentTime,duration=video.duration;
      $('clock').textContent=formatTime(time)+' / '+formatTime(duration);
      if(Number.isFinite(duration)&&duration>0)$('seek').value=String(Math.min(100,Math.max(0,time/duration*100)));
      if(!selected?.native||selected.demo||!Number.isFinite(time)||time<1||Date.now()-lastStored<8000)return;
      lastStored=Date.now();
      if(nativeStarted){resumePosition=time;void saveResume();}
    });
    video.addEventListener('click',()=>{if(!video.hidden)video.paused?video.play().catch(()=>{}):video.pause()});
    document.addEventListener('keydown',event=>{
      if(embedded&&event.key==='Escape'&&!document.fullscreenElement){event.preventDefault();window.parent.postMessage({type:'zorvi:native-close'},location.origin);return;}
      if(!selected?.native||video.hidden||event.target?.closest?.('input,select,button,a'))return;
      if(event.key===' '){event.preventDefault();video.paused?video.play().catch(()=>{}):video.pause()}
      if(event.key==='ArrowRight'){event.preventDefault();video.currentTime=Math.min(video.duration||video.currentTime+10,video.currentTime+10)}
      if(event.key==='ArrowLeft'){event.preventDefault();video.currentTime=Math.max(0,video.currentTime-10)}
    });
  }
  async function boot() {
    wire();
    if(!preview) {
      $('screenHeadline').textContent='Choose a movie or TV episode';
      $('screenHint').textContent='Open a title from Zorvi, or try the native playback demo.';
      $('sourceList').textContent='Select a title to display its configured sources.';
      $('sourceCount').textContent='0';return;
    }
    if(demo) {
      $('title').textContent='Zorvi Native · Player Demo';
      $('subtitle').textContent='A real, first-party video control test. This clip is NOT a movie or TV episode.';
      $('returnLink').href='/';
      $('aboutTitle').textContent='Try the original Zorvi player';
    } else {
      $('returnLink').href=staffStandalone?'/staff':'/#'+type+'-'+id;
      if(staffStandalone)$('returnLink').textContent='← Staff Center';
      $('title').textContent='Loading title details…';
    }
    const jobs=[getJson('/api/player/native-preview'+(demo?'?demo=1':'?type='+type+'&id='+id+'&season='+season+'&episode='+episode))];
    if(!demo)jobs.push(getJson('/api/media/'+type+'/'+id));
    if(!demo)jobs.push(getJson('/api/auth/me'));
    if(!demo)jobs.push(getJson('/api/player/source-policy?media_type='+type+'&media_id='+id+'&season='+(type==='tv'?season:0)+'&episode='+(type==='tv'?episode:0)));
    const result=await Promise.allSettled(jobs);
    if(result[0].status==='fulfilled')nativeOptions=Array.isArray(result[0].value.sources)?result[0].value.sources:[];
    if(!demo && result[1]?.status==='fulfilled')applyMetadata(result[1].value);
    if(!demo && result[2]?.status==='fulfilled'){
      const user=result[2].value.user;signedIn=Boolean(user?.email);accountId=user?.id==null?'':String(user.id);
      try{const p=JSON.parse(sessionStorage.getItem('zorvi:viewing-profile:v1')||'null');if(p?.account===accountId&&(p.id==='main'||/^[1-9]\d{0,15}$/.test(p.id)))profileId=p.id;}catch{}
      if(signedIn&&!profileId){profileId='';}
    }
    preferred=storageRead(prefKey(),{audio:'',subtitle:''});if(!preferred||typeof preferred!=='object')preferred={audio:'',subtitle:''};
    if(!demo&&!staffTest){if(signedIn)await loadResume();else if(result[2]?.status==='fulfilled')resumePosition=Number(storageRead(guestResumeKey(),0))||0;}
    if(!demo && result[3]?.status==='fulfilled'){
      const p=result[3].value;
      blocked=new Set(Array.isArray(p.blocked)?p.blocked:[]);
      staffDefault=typeof p.default_provider==='string'?p.default_provider:'';
    }
    if(staffTest){
      $('tryDemo').hidden=true;
      if(demo||!valid||result[3]?.status!=='fulfilled'||(staffInline&&['stellar','vidlink'].includes(requestedProvider))){setStatus('Unable to verify title settings.');$('screenHeadline').textContent='Test unavailable';$('screenHint').textContent='Check the ticket and try again.';return;}
      renderSources();
      const exactSource=sourceOptions.find(s=>s.id===requestedProvider&&(!s.premium||signedIn));
      if(exactSource)choose(exactSource);else{$('screenHeadline').textContent='Selected server unavailable';$('screenHint').textContent='Choose another server in the ticket.';setStatus('No playback started.');}
      return;
    }
    if(nativeOnly&&blocked.has('zorvi-native'))nativeOptions=[];
    renderSources();
    if(nativeOnly&&!nativeOptions.length){
      $('title').textContent=demo?'Zorvi Native · Player Demo':metadata?String(metadata.title||metadata.name||'Zorvi Native'):'Zorvi Native';
      $('screenHeadline').textContent=demo?'The test clip is unavailable':'No native stream available';
      $('screenHint').textContent=demo?'Please try again later.':'No approved direct stream is configured for this exact title or episode.';
      $('tryDemo').hidden=demo||embedded;
      setStatus('');return;
    }
    let stored='';
    try {stored=localStorage.getItem('zorvi:preview-player-source:'+titleKey)||''}catch(_){}
    const successful=storageRead(sourceKey(),null);
    let chosen=sourceOptions.find(s=>s.native&&!s.demo&&successful?.id===s.rawId&&Date.now()-Number(successful?.at)<7*86400000)||sourceOptions.find(s=>s.native&&!s.demo)||
      sourceOptions.find(s=>s.id===(staffDefault||stored) && (!s.premium||signedIn))||
      sourceOptions.find(s=>s.id==='cinesrc'&&signedIn)||
      sourceOptions.find(s=>s.id==='vidsrc')||sourceOptions[0];
    if(chosen && chosen.premium && !signedIn)chosen=sourceOptions.find(s=>!s.premium);
    if(chosen)choose(chosen);
    else{
      $('screenHeadline').textContent='No usable player sources configured';
      $('screenHint').textContent='The current title has no verified Zorvi Native stream. You can still try the native player demo.';
      setStatus('No source selected.');
    }
    if(demo && !nativeOptions.length)fail('The local test clip is missing from this deployment.');
  }
  void boot();
})();
