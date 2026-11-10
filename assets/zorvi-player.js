'use strict';
/* Zorvi Cinema Mode. Replaces the old oversized sidebar player.
   Keeps the existing documented adapters, but does not certify their rights,
   availability or ability to report progress. Only owner-authorized sources
   added to SOURCES_BY_TITLE are auto-selected.
*/
(() => {
  const PROVIDERS = [
    {id:'vidlink',name:'VidLink',host:'vidlink.pro',group:'Other sources',path:(kind,id,s,e)=>kind==='movie'?`/movie/${id}`:`/tv/${id}/${s}/${e}`},
    {id:'cinesrc',name:'CineSrc',host:'cinesrc.st',group:'Other sources',path:(kind,id,s,e)=>kind==='movie'?`/embed/movie/${id}`:`/embed/tv/${id}?s=${s}&e=${e}`},
    {id:'vidsrc',name:'VidSrc.to',host:'vidsrc.to',group:'Other sources',path:(kind,id,s,e)=>kind==='movie'?`/embed/movie/${id}`:`/embed/tv/${id}/${s}/${e}`},
    {id:'vidfast',name:'VidFast',host:'vidfast.vc',group:'Other sources',path:(kind,id,s,e)=>kind==='movie'?`/movie/${id}?autoPlay=false`:`/tv/${id}/${s}/${e}?autoPlay=false`},
    {id:'vixsrc',name:'VixSrc',host:'vixsrc.to',group:'Other sources',path:(kind,id,s,e)=>kind==='movie'?`/movie/${id}?autoplay=false`:`/tv/${id}/${s}/${e}?autoplay=false`},
    {id:'nontongo',name:'NontonGo',host:'www.nontongo.win',group:'Other sources',path:(kind,id,s,e)=>kind==='movie'?`/embed/movie/${id}`:`/embed/tv/${id}/${s}/${e}`},
    {id:'vidnest',name:'VidNest',host:'vidnest.fun',group:'Other sources',path:(kind,id,s,e)=>kind==='movie'?`/movie/${id}`:`/tv/${id}/${s}/${e}`},
    {id:'my-server',name:'Zorvi Media',group:'Your sources',local:true}
  ];
  // Fill ONLY with video files or streaming URLs you are authorized to distribute.
  // movie key: movie-12345 | episode key: tv-60735-s1-e12
  const SOURCES_BY_TITLE = {
    // 'movie-12345': [{provider:'my-server',kind:'mp4',url:'/assets/videos/film.mp4'}]
  };
  const $ = id => document.getElementById(id);
  const elt = (tag,cls,text) => { const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=text;return x; };
  const hosts = new Set(PROVIDERS.filter(p=>p.host).map(p=>p.host));
  const baseURL = location.origin === 'null' ? 'https://zorvi.invalid' : location.origin;
  const safeText=x=>String(x??'').trim();
  const clampInt=(n,min,max,fallback)=>Number.isInteger(Number(n))?Math.min(max,Math.max(min,Number(n))):fallback;
  let overlay=null,mediaId='',mediaTitle='',source=null,season=1,episode=1,cardId=null,priorFocus=null;
  let ambient=true,menuOpen=false,playingKey='',lastSave=0;

  const css = `
  .zpv-overlay{position:fixed;inset:0;z-index:2147483000;overflow:auto;color:#f6f2ff;font-family:Outfit,'DM Sans',system-ui,sans-serif;background:#070612;isolation:isolate}
  .zpv-ambient{position:fixed;inset:0;z-index:0;pointer-events:none;background-color:#0a0715;background-position:center 22%;background-size:cover;transform:scale(1.035);filter:blur(3px);opacity:.76;transition:opacity .35s ease,filter .35s ease}
  .zpv-overlay:before{content:'';position:fixed;inset:0;z-index:1;pointer-events:none;background:linear-gradient(180deg,rgba(5,4,15,.35) 0%,rgba(5,4,15,.89) 62%,#060611 100%),linear-gradient(90deg,rgba(16,8,35,.64),transparent 55%,rgba(13,7,31,.55))}
  .zpv-overlay:after{content:'';position:fixed;inset:0;z-index:1;pointer-events:none;opacity:.35;background:radial-gradient(ellipse at 20% 3%,rgba(179,99,255,.28),transparent 43%),radial-gradient(ellipse at 85% 75%,rgba(58,160,211,.16),transparent 45%)}
  .zpv-overlay.zpv-no-ambient .zpv-ambient{opacity:0}
  .zpv-shell{position:relative;z-index:2;width:min(100% - 40px,1330px);margin:0 auto;padding:26px 0 76px}
  .zpv-header{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:30px}
  .zpv-brand{font-weight:800;letter-spacing:.26em;font-size:19px;color:#f5e9ff;text-shadow:0 0 24px rgba(202,140,255,.55)}
  .zpv-brand span{color:#df91ff}
  .zpv-utilities{display:flex;align-items:center;gap:10px}
  .zpv-btn,.zpv-source,.zpv-episode button,.zpv-episode input{font:inherit}
  .zpv-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:9px 15px;border:1px solid rgba(220,184,255,.28);border-radius:14px;background:rgba(27,19,45,.56);color:#f6f0ff;backdrop-filter:blur(14px);font-size:13px;font-weight:650;cursor:pointer;transition:background .2s,border-color .2s,transform .2s}
  .zpv-btn:hover{border-color:#d9a6ff;background:rgba(109,61,160,.35)}.zpv-btn:active{transform:scale(.98)}
  .zpv-btn:focus-visible,.zpv-source:focus-visible,.zpv-episode input:focus-visible{outline:2px solid #f2baff;outline-offset:3px}
  .zpv-btn.primary{border-color:rgba(228,175,255,.7);background:linear-gradient(120deg,rgba(129,89,228,.88),rgba(218,99,195,.8));box-shadow:0 5px 26px rgba(171,102,235,.23)}
  .zpv-heading{display:grid;gap:9px;margin-bottom:18px}
  .zpv-kicker{font-size:11px;letter-spacing:.29em;color:#d8b0fe;font-weight:750;text-transform:uppercase}
  .zpv-title{margin:0;font-size:clamp(28px,3.3vw,48px);font-weight:750;letter-spacing:-.035em;line-height:1.06;overflow-wrap:anywhere}
  .zpv-episode-caption{font-size:13px;color:#cfc3e0}
  .zpv-theater{margin:0 auto;width:min(100%,1180px);position:relative}
  .zpv-frame{overflow:hidden;border-radius:19px;border:1px solid rgba(220,180,255,.32);background:#080711;box-shadow:0 30px 100px rgba(0,0,0,.6),0 0 65px rgba(123,57,180,.11)}
  .zpv-screen{width:100%;aspect-ratio:16 / 9;display:grid;place-items:center;background:radial-gradient(ellipse at center,rgba(70,39,105,.3),rgba(5,4,12,.98) 67%);position:relative}
  .zpv-screen video,.zpv-screen iframe{width:100%;height:100%;border:0;background:#000;display:block}
  .zpv-empty{display:grid;justify-items:center;gap:15px;text-align:center;max-width:480px;padding:30px 18px;color:#c4b6d5}
  .zpv-empty-mark{width:74px;height:74px;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle at 34% 27%,rgba(255,193,255,.5),rgba(153,92,214,.18) 70%);border:1px solid rgba(215,160,255,.57);box-shadow:0 0 45px rgba(191,93,242,.21);color:#fff;font-size:28px}
  .zpv-empty strong{font-size:clamp(18px,2vw,25px);color:#f9f2ff}.zpv-empty p{margin:0;line-height:1.6;font-size:13px}
  .zpv-screen .zpv-cta{padding:12px 24px;border-radius:100px;background:linear-gradient(115deg,#8967ee,#db72bf);box-shadow:0 8px 32px rgba(189,103,222,.22);color:#fff;border:1px solid #d9b2ff;font:inherit;cursor:pointer}
  .zpv-controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:13px 17px;border-top:1px solid rgba(220,180,255,.18);background:rgba(16,12,30,.86)}
  .zpv-left,.zpv-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .zpv-state{font-size:12px;color:#c7b8d8;max-width:330px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .zpv-dot{width:7px;height:7px;display:inline-block;border-radius:50%;margin-right:8px;background:#a789cf;box-shadow:0 0 9px rgba(170,132,240,.5)}
  .zpv-menu-anchor{position:relative}
  .zpv-source-menu{position:absolute;bottom:calc(100% + 12px);left:0;width:min(330px,calc(100vw - 48px));max-height:min(390px,62vh);overflow:auto;z-index:4;border:1px solid rgba(226,186,255,.37);border-radius:17px;padding:13px;background:rgba(16,11,32,.98);box-shadow:0 25px 70px rgba(0,0,0,.65);backdrop-filter:blur(28px)}
  .zpv-source-menu[hidden]{display:none}
  .zpv-source-heading{font-size:10px;text-transform:uppercase;letter-spacing:.2em;font-weight:800;color:#d5b3f4;margin:11px 6px 9px}
  .zpv-source{width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:11px 12px;margin:5px 0;border-radius:10px;border:1px solid transparent;background:rgba(64,45,86,.42);color:#f1e8fa;cursor:pointer;font-size:13px;text-align:left}
  .zpv-source:hover,.zpv-source[aria-pressed=true]{border-color:rgba(218,151,254,.7);background:rgba(117,76,160,.33)}
  .zpv-source small{font-size:10px;color:#af9abe}.zpv-source:disabled{opacity:.5;cursor:not-allowed}
  .zpv-source-note{margin:9px 5px 2px;color:#ac99b8;line-height:1.45;font-size:10px}
  .zpv-episode{display:flex;align-items:center;gap:9px;flex-wrap:wrap;border-top:1px solid rgba(205,160,255,.16);padding:15px 0 0;margin-top:14px}
  .zpv-episode label{display:flex;align-items:center;gap:7px;color:#d4c2e8;font-size:12px}
  .zpv-episode input{width:64px;min-height:38px;border:1px solid rgba(228,181,255,.25);border-radius:10px;background:rgba(30,20,50,.75);color:#fff;padding:7px 9px}
  .zpv-bottom{display:flex;justify-content:space-between;align-items:start;gap:16px;flex-wrap:wrap;margin-top:22px;color:#bdb0d4}
  .zpv-bottom small{font-size:11px;line-height:1.6;max-width:760px}
  .zpv-bottom .zpv-tag{padding:8px 11px;border-radius:20px;background:rgba(85,52,120,.25);border:1px solid rgba(205,154,248,.16);font-size:11px}
  @media(max-width:660px){.zpv-shell{width:min(100% - 22px,1330px);padding:16px 0 38px}.zpv-header{margin-bottom:23px}.zpv-brand{font-size:14px}.zpv-heading{margin-bottom:12px}.zpv-controls{padding:11px}.zpv-btn{font-size:12px;min-height:38px;padding:8px 11px}.zpv-frame{border-radius:11px}.zpv-title{font-size:29px}.zpv-state{max-width:160px}.zpv-episode{gap:7px}.zpv-episode label{font-size:11px}}
  @media(prefers-reduced-motion:reduce){.zpv-overlay *{transition:none!important;animation:none!important}}
  `;
  const stylesheet=elt('style');stylesheet.textContent=css;document.head.append(stylesheet);

  function latestMediaId(){
    try{if(typeof currentDetail==='string'&&/^(movie|tv)-[1-9]\d*$/.test(currentDetail))return currentDetail;}catch(_){}
    return cardId;
  }
  function latestTitle(){
    try{if(typeof featured!=='undefined'&&featured?.title)return String(featured.title);}catch(_){}
    return $('detailTitle')?.textContent?.trim()||'Selected title';
  }
  function getBackdrop(){
    const raw=$('heroBackdrop')?.currentSrc||$('heroBackdrop')?.src||'';
    try{const u=new URL(raw,baseURL);if(u.origin===baseURL||u.hostname==='image.tmdb.org')return u.href;}catch(_){}
    return '';
  }
  function key(){return mediaId.startsWith('tv-')?`${mediaId}-s${season}-e${episode}`:mediaId;}
  function isSeries(){return mediaId.startsWith('tv-');}
  function sources(){
    const parsed=/^(movie|tv)-([1-9]\d*)$/.exec(mediaId);
    if(!parsed)return [];
    const kind=parsed[1],id=Number(parsed[2]);if(!Number.isSafeInteger(id))return [];
    const configured=Array.isArray(SOURCES_BY_TITLE[key()])?SOURCES_BY_TITLE[key()]:[];
    const verified=configured.filter(s=>s&&s.provider==='my-server'&&allowedURL(s));
    const documented=PROVIDERS.filter(p=>p.host).map(p=>({provider:p.id,name:p.name,kind:'iframe',url:`https://${p.host}${p.path(kind,id,season,episode)}`,unverified:true})).filter(allowedURL);
    return [...verified,...documented];
  }
  function allowedURL(s){
    if(!s||typeof s.url!=='string'||!['mp4','webm','iframe'].includes(s.kind))return false;
    try{const u=new URL(s.url,baseURL);if(u.username||u.password)return false;
      if(s.kind==='iframe')return u.protocol==='https:'&&hosts.has(u.hostname);
      return (u.origin===baseURL&&u.pathname.startsWith('/assets/'))||(u.protocol==='https:'&&!s.unverified);
    }catch(_){return false;}
  }
  function saveBeforeLeaving(){
    const video=overlay?.querySelector('.zpv-screen video');
    if(video&&!video.paused){video.pause();}
    // Existing zorvi-progress.js listens to pause and pagehide; it uses
    // fetch(...,keepalive:true) and records only actual direct-video timing.
  }
  function profile(){
    saveBeforeLeaving();
    fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'})
      .then(r=>r.ok?r.json():{user:null}).then(data=>location.assign(data.user?'/profile':'/login'))
      .catch(()=>location.assign('/login'));
  }
  function getScreen(){return overlay?.querySelector('.zpv-screen');}
  function status(text){const item=overlay?.querySelector('.zpv-state');if(item)item.textContent=text;}
  function stopMedia(){
    const stage=getScreen();if(!stage)return;
    const video=stage.querySelector('video');if(video){video.pause();video.removeAttribute('src');video.load();}
    const frame=stage.querySelector('iframe');if(frame)frame.src='about:blank';
  }
  function empty(message){
    if(!overlay)return;const stage=getScreen();stopMedia();stage.replaceChildren();
    const content=elt('div','zpv-empty');
    content.append(elt('span','zpv-empty-mark','▶'),elt('strong','', 'Ready when you are'),elt('p','',message));
    const btn=elt('button','zpv-cta','Change Source');btn.type='button';btn.addEventListener('click',()=>toggleMenu(true));content.append(btn);stage.append(content);
  }
  function closeMenu(){menuOpen=false;const m=overlay?.querySelector('.zpv-source-menu');if(m)m.hidden=true;const b=overlay?.querySelector('#zpv-change');if(b)b.setAttribute('aria-expanded','false');}
  function toggleMenu(force){
    const m=overlay?.querySelector('.zpv-source-menu');if(!m)return;
    menuOpen=typeof force==='boolean'?force:!menuOpen;m.hidden=!menuOpen;overlay.querySelector('#zpv-change')?.setAttribute('aria-expanded',String(menuOpen));
    if(menuOpen)m.querySelector('.zpv-source:not(:disabled)')?.focus();
  }
  function renderMenu(){
    const menu=overlay?.querySelector('.zpv-source-menu');if(!menu)return;menu.replaceChildren();
    const choices=sources();
    if(choices.some(s=>!s.unverified)){
      menu.append(elt('div','zpv-source-heading','Your configured sources'));
      for(const s of choices.filter(s=>!s.unverified))addOption(s,menu);
    }
    if(choices.some(s=>s.unverified)){
      menu.append(elt('div','zpv-source-heading','Other sources'));
      for(const s of choices.filter(s=>s.unverified))addOption(s,menu);
      menu.append(elt('p','zpv-source-note','External embeds are unverified. Loading an iframe does not prove a movie plays or that a provider has distribution rights.'));
    }
    if(!choices.length)menu.append(elt('p','zpv-source-note','No sources available for this title.'));
  }
  function addOption(s,menu){
    const b=elt('button','zpv-source');b.type='button';b.dataset.provider=s.provider;
    b.setAttribute('aria-pressed',String(source?.provider===s.provider));
    b.append(elt('span','',s.name||PROVIDERS.find(p=>p.id===s.provider)?.name||s.provider),elt('small','',s.unverified?'External':'Configured'));
    b.addEventListener('click',()=>play(s));menu.append(b);
  }
  function play(s){
    if(!overlay||!allowedURL(s))return;
    stopMedia();const stage=getScreen();stage.replaceChildren();source=s;playingKey=key();closeMenu();renderMenu();
    const url=new URL(s.url,baseURL);
    if(s.kind==='iframe'){
      const frame=elt('iframe');frame.title=`External streaming provider: ${s.name||s.provider}`;frame.src=url.href;frame.referrerPolicy='no-referrer';frame.allow='autoplay; fullscreen; picture-in-picture';frame.allowFullscreen=true;
      // Deliberately no broad sandbox override. Existing external providers
      // have varied requirements; NEVER assume they are safe or licensed.
      stage.append(frame);
      frame.addEventListener('load',()=>status(`Embedded page loaded · ${s.name||s.provider} · playback unverified`),{once:true});
      status(`Opening external source · ${s.name||s.provider}`);
    }else{
      const video=elt('video');video.controls=true;video.preload='metadata';video.playsInline=true;video.src=url.href;
      if(Array.isArray(s.subtitles))for(const t of s.subtitles){if(!t||typeof t.url!=='string')continue;
        try{const u=new URL(t.url,baseURL);if(u.origin!==baseURL||!u.pathname.startsWith('/assets/'))continue;
          const track=elt('track');track.kind='subtitles';track.label=String(t.label||'Subtitles');track.srclang=String(t.lang||'en');track.src=u.href;video.append(track);
        }catch(_){}
      }
      stage.append(video);
      video.addEventListener('playing',()=>status('Playing · progress available for signed-in accounts'));
      video.addEventListener('waiting',()=>status('Buffering…'));
      video.addEventListener('ended',()=>status('Playback finished'));
      video.addEventListener('error',()=>status('Playback failed. Try another authorized source.'));
      status('Loading video…');
      void video.play().catch(()=>status('Press Play to begin.'));
    }
  }
  function switchEpisode(s,e){
    if(!isSeries()||!overlay)return;
    season=clampInt(s,1,99,season);episode=clampInt(e,1,999,episode);
    overlay.querySelector('[data-episode=season]').value=String(season);
    overlay.querySelector('[data-episode=episode]').value=String(episode);
    overlay.querySelector('.zpv-episode-caption').textContent=`Season ${season} · Episode ${episode}`;
    source=null;stopMedia();renderMenu();empty('Select a source for this episode. Progress will be tracked only when its player reports real playback time.');
    status('Episode changed · waiting for source');
    const preferred=sources().find(s=>!s.unverified);if(preferred)play(preferred);
    if(location.pathname.startsWith('/watch/tv/')){
      const url=new URL(location.href);url.searchParams.set('season',String(season));url.searchParams.set('episode',String(episode));history.replaceState(history.state,'',url);
    }
  }
  function close(){
    if(!overlay)return;saveBeforeLeaving();stopMedia();overlay.remove();overlay=null;source=null;closeMenu();
    document.body.classList.remove('zpv-open');
    if(location.pathname.startsWith('/watch/')){
      const match=/^\/watch\/(movie|tv)\/(\d+)/.exec(location.pathname);
      if(match)history.replaceState(null,'',`/${match[1]==='tv'?'series':'movie'}/${match[2]}`);
    }
    priorFocus?.isConnected&&priorFocus.focus();
  }
  function btn(text,cssClass,click){const b=elt('button',`zpv-btn ${cssClass||''}`,text);b.type='button';if(typeof click==='function')b.addEventListener('click',click);return b;}
  function open(){
    if(overlay)return;
    mediaId=latestMediaId();if(!/^(movie|tv)-[1-9]\d+$/.test(mediaId))return;
    mediaTitle=latestTitle();
    try{if(isSeries()&&typeof currentSeason!=='undefined')season=clampInt(currentSeason,1,99,1);else season=1;
      if(isSeries()&&typeof currentEpisode!=='undefined')episode=clampInt(currentEpisode,1,999,1);else episode=1;
    }catch(_){season=1;episode=1;}
    priorFocus=document.activeElement;ambient=true;menuOpen=false;source=null;
    overlay=elt('div','zpv-overlay');overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label',`Watch ${mediaTitle}`);
    const bg=elt('div','zpv-ambient');const image=getBackdrop();if(image)bg.style.backgroundImage=`url(${JSON.stringify(image)})`;overlay.append(bg);
    const shell=elt('div','zpv-shell');const header=elt('header','zpv-header');
    const brand=elt('div','zpv-brand');brand.innerHTML='ZORVI<span>✦</span>';
    const right=elt('div','zpv-utilities');right.append(btn('← Back','',close),btn('◯ Profile','',profile));header.append(brand,right);
    const heading=elt('div','zpv-heading');heading.append(elt('div','zpv-kicker','ZORVI · CINEMA MODE'));
    const title=elt('h1','zpv-title',mediaTitle);heading.append(title);
    const epCaption=elt('div','zpv-episode-caption',isSeries()?`Season ${season} · Episode ${episode}`:'');heading.append(epCaption);
    const theater=elt('main','zpv-theater');const frame=elt('section','zpv-frame');const stage=elt('div','zpv-screen');
    const toolbar=elt('div','zpv-controls');const left=elt('div','zpv-left');
    const state=elt('div','zpv-state','Waiting for source');state.prepend(elt('i','zpv-dot'));
    left.append(state);const rightToolbar=elt('div','zpv-right');
    const sourceAnchor=elt('div','zpv-menu-anchor');const sourceBtn=btn('⇄ Change Source','',()=>toggleMenu());sourceBtn.id='zpv-change';sourceBtn.setAttribute('aria-haspopup','true');sourceBtn.setAttribute('aria-expanded','false');
    const menu=elt('div','zpv-source-menu');menu.hidden=true;menu.id='zpv-source-menu';sourceBtn.setAttribute('aria-controls',menu.id);
    sourceAnchor.append(sourceBtn,menu);
    rightToolbar.append(sourceAnchor,btn('↻ Retry','',()=>source?play(source):toggleMenu(true)),btn('▣ Fullscreen','',()=>{const element=stage.querySelector('video,iframe')||frame;if(typeof element.requestFullscreen==='function')void element.requestFullscreen().catch(()=>{});}),btn('✧ Ambient','',()=>{ambient=!ambient;overlay?.classList.toggle('zpv-no-ambient',!ambient);}));
    toolbar.append(left,rightToolbar);frame.append(stage,toolbar);theater.append(frame);
    if(isSeries()){
      const controls=elt('div','zpv-episode');
      for(const [name,label,value] of [['season','Season',season],['episode','Episode',episode]]){
        const wrap=elt('label','',label);const input=elt('input');input.type='number';input.min='1';input.max=name==='season'?'99':'999';input.value=String(value);input.dataset.episode=name;input.setAttribute('aria-label',label);
        input.addEventListener('change',()=>switchEpisode(controls.querySelector('[data-episode=season]').value,controls.querySelector('[data-episode=episode]').value));wrap.append(input);controls.append(wrap);
      }
      controls.append(btn('← Previous','',()=>episode>1?switchEpisode(season,episode-1):null),btn('Next Episode →','',()=>switchEpisode(season,episode+1)));
      theater.append(controls);
    }
    const bottom=elt('div','zpv-bottom');bottom.append(elt('small','','Use Change Source if playback is unavailable. Third-party embeds may not expose play status, seeking, or timestamps. Zorvi never invents watch progress.'));
    bottom.append(elt('span','zpv-tag','Powered by your existing Zorvi catalog'));theater.append(bottom);
    shell.append(header,heading,theater);overlay.append(shell);document.body.append(overlay);document.body.classList.add('zpv-open');
    renderMenu();empty('Choose a configured source to start watching. External providers may require separate verification.');
    // Autoselect sources the Zorvi operator explicitly configured.
    const preferred=sources().find(s=>!s.unverified);if(preferred)play(preferred);
    overlay.querySelector('.zpv-utilities button')?.focus();
  }
  document.addEventListener('click',event=>{
    const card=event.target.closest?.('.poster-card');if(card?.dataset?.id)cardId=card.dataset.id;
    const watch=event.target.closest?.('#detailWatch');if(!watch)return;
    event.preventDefault();event.stopImmediatePropagation();open();
  },true);
  document.addEventListener('keydown',event=>{
    if(!overlay)return;
    if(event.key==='Escape'||event.key==='BrowserBack'||event.key==='GoBack'){
      event.preventDefault();event.stopImmediatePropagation();if(menuOpen)closeMenu();else close();return;
    }
    if(event.key==='Tab'){
      const controls=[...overlay.querySelectorAll('button:not([disabled]),input:not([disabled]),video[controls]')].filter(x=>x.offsetParent!==null);
      if(!controls.length)return;
      if(event.shiftKey&&document.activeElement===controls[0]){event.preventDefault();controls.at(-1).focus();}
      if(!event.shiftKey&&document.activeElement===controls.at(-1)){event.preventDefault();controls[0].focus();}
    }
  },true);
})();
