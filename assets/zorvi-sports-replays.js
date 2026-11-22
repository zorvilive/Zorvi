'use strict';
/* Shared Zorvi Sports Replays category for web, mobile and Fire TV. */
(() => {
  const $ = id => document.getElementById(id), tv = location.pathname.startsWith('/tv/');
  if (tv) { document.documentElement.classList.add('zr-tv');$('zrBrand').href='/tv/live';$('zrBack').href='/tv/live';$('zrLiveTab').href='/tv/live';$('zrReplayTab').href='/tv/live/replays'; }
  const app=$('zrApp'), video=$('zrVideo'), embed=$('zrEmbed'), list=$('zrList');
  const state={sport:'all',rows:[],selected:null,sources:[],selectedSource:-1,hls:null,fetchId:0,playId:0,full:false};
  let hideTimer=0,searchTimer=0,lastFocus=null,rememberFull=null;
  const setStatus=(s)=>{$('zrStatus').textContent=s;},playStatus=(s)=>{$('zrPlaybackStatus').textContent=s;};
  const safeUrl=s=>{try{const x=new URL(s);return x.protocol==='https:'&&!x.username&&!x.password?x.href:''}catch{return ''}};
  async function get(url){const r=await fetch(url,{credentials:'same-origin',cache:'no-store'});const json=await r.json().catch(()=>({}));if(r.status===401){$('zrGate').hidden=false;throw Error('Please sign in to browse Sports Replays.')}if(!r.ok)throw Error(json.error||json.notice||'Replay catalogue is unavailable.');return json;}
  function formatDate(date){if(!date)return 'Date not provided';const d=new Date(date);return Number.isNaN(d.getTime())?'Date unavailable':d.toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});}
  function icon(s){return ({football:'⚽',basketball:'🏀',nba:'🏀',nfl:'🏈',nhl:'🏒',mlb:'⚾',baseball:'⚾',rugby:'🏉',motorsport:'🏎'})[s]||'🏆'};
  function setControls(enabled){for(const id of ['zrPlay','zrPause','zrFull','zrStop'])$(id).disabled=!enabled;$('zrSource').disabled=!enabled;}
  function destroyPlayer(){state.playId++;if(state.hls){try{state.hls.destroy()}catch{}state.hls=null;}try{video.pause()}catch{}video.removeAttribute('src');video.load();video.hidden=true;embed.replaceChildren();embed.hidden=true;setControls(false);}
  function clearFullscreen(){clearTimeout(hideTimer);hideTimer=0;}
  function showControls(){if(!state.full)return;app.classList.remove('zr-controls-idle');clearFullscreen();hideTimer=setTimeout(hideControls,5000);}
  function hideControls(){if(!state.full)return;if($('zrControls').contains(document.activeElement))document.activeElement.blur();app.classList.add('zr-controls-idle');}
  function enterFull(){if(!state.sources.length||state.full)return;state.full=true;rememberFull=document.activeElement;app.classList.add('zr-fullscreen');$('zrFull').hidden=true;$('zrExitFull').hidden=false;showControls();$('zrExitFull').focus({preventScroll:true});}
  function exitFull(){if(!state.full)return false;state.full=false;clearFullscreen();app.classList.remove('zr-fullscreen','zr-controls-idle');$('zrExitFull').hidden=true;$('zrFull').hidden=false;const next=rememberFull?.isConnected?rememberFull:$('zrFull');next.focus({preventScroll:true});return true;}
  function back(){if(exitFull())return true;location.assign(tv?'/tv/live':'/livetv');return true;}
  window.zorviTvBack=back;
  window.zorviTvRestoreFocus=()=>{if(!document.activeElement||document.activeElement===document.body)($('zrBack')||list.querySelector('button'))?.focus();return true};
  window.zorviTvRemoteKey=key=>{if(typeof key!=='string')return false;const idle=state.full&&app.classList.contains('zr-controls-idle');if(idle){showControls();$('zrExitFull').focus({preventScroll:true});return true;}if(key==='Enter'){const active=document.activeElement;if(active&&typeof active.click==='function')active.click();return true;}return handleKey(key);};
  async function loadHls(){if(window.Hls)return window.Hls;if(!window.__zrHls){window.__zrHls=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/hls.js@1.6.15/dist/hls.min.js';s.onload=()=>window.Hls?resolve(window.Hls):reject(Error('HLS player missing'));s.onerror=()=>reject(Error('HLS player is unavailable'));document.head.append(s);}).catch(e=>{window.__zrHls=null;throw e});}return window.__zrHls;}
  async function playSource(index){const src=state.sources[index];if(!src)return;destroyPlayer();const job=state.playId;state.selectedSource=index;playStatus('Connecting to replay source…');
    try{
      if(src.type==='iframe'){
        const iframe=document.createElement('iframe');iframe.src=safeUrl(src.url);iframe.title='Sports replay provider';iframe.allow='autoplay; fullscreen; encrypted-media';iframe.allowFullscreen=true;iframe.tabIndex=-1;iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.sandbox='allow-scripts allow-same-origin allow-presentation';embed.append(iframe);embed.hidden=false;setControls(true);$('zrPlay').disabled=true;$('zrPause').disabled=true;playStatus(src.pageEmbed?'ReplayZone replay page opened inside Zorvi. Its player may require a click and may block embedding.':'External player loaded. Player controls depend on the provider.');return;
      }
      const url=safeUrl(src.url);if(!url)throw Error('Invalid video source');video.hidden=false;video.controls=!tv;video.playsInline=true;
      if(src.type==='hls'&&!video.canPlayType('application/vnd.apple.mpegurl')){
        const Hls=await loadHls();if(job!==state.playId)return;if(!Hls.isSupported())throw Error('This browser cannot play HLS. Try another source.');const h=new Hls();state.hls=h;h.loadSource(url);h.attachMedia(video);
      }else{video.src=url;video.load()}
      setControls(true);
      // Selecting a replay starts permitted direct media when the browser allows it.
      // Fire TV and mobile browsers may require a second user gesture; keep Play available.
      try { await video.play(); if(job===state.playId)playStatus('Playing replay.'); }
      catch { if(job===state.playId)playStatus('Replay ready. Press Play to start if your device blocked autoplay.'); }
    }catch(e){if(job===state.playId){setControls(false);playStatus(e.message||'Replay player unavailable');}}
  }
  async function selectMatch(row){state.selected=row;state.sources=[];state.selectedSource=-1;destroyPlayer();$('zrTitle').textContent=row.title;$('zrMeta').textContent=[row.league,formatDate(row.date),row.score,row.provider].filter(Boolean).join(' · ');playStatus('Checking full-match replay availability…');
    $('zrEmpty').hidden=false;for(const button of list.querySelectorAll('.zr-match'))button.setAttribute('aria-pressed',String(button.dataset.match===row.sport+'|'+row.id));const job=++state.fetchId;
    try{const payload=await get('/api/web-live/replays/'+encodeURIComponent(row.sport)+'/'+encodeURIComponent(row.id)+'/sources');if(job!==state.fetchId)return;
      state.sources=Array.isArray(payload.sources)?payload.sources.filter(s=>safeUrl(s.url)&&['hls','mp4','webm','iframe'].includes(s.type)):[];
      $('zrSource').replaceChildren();if(!state.sources.length){const o=document.createElement('option');o.textContent='No replay available';$('zrSource').append(o);playStatus(payload.message||'Replay not available for this match.');return;}
      state.sources.forEach((s,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=s.label||'Server '+(i+1);$('zrSource').append(o)});$('zrEmpty').hidden=true;await playSource(0);
      if(tv)($('zrPlay').disabled?$('zrFull'):$('zrPlay')).focus({preventScroll:true});else $('zrStage').scrollIntoView({block:'center',behavior:'smooth'});
    }catch(e){if(job===state.fetchId)playStatus(e.message||'Unable to check replay.');}
  }
  function card(row){const b=document.createElement('button');b.type='button';b.className='zr-match';b.dataset.match=row.sport+'|'+row.id;b.setAttribute('aria-pressed','false');const emblem=document.createElement('span');emblem.className='zr-match-icon';emblem.textContent=icon(row.sport);const copy=document.createElement('span');copy.className='zr-match-text';const title=document.createElement('strong');title.className='zr-match-title';title.textContent=row.title;const details=document.createElement('small');details.className='zr-match-sub';details.textContent=[row.league,formatDate(row.date),row.score,row.provider].filter(Boolean).join(' · ');copy.append(title,details);const go=document.createElement('span');go.className='zr-match-go';go.textContent='Watch replay ›';b.append(emblem,copy,go);b.addEventListener('click',()=>void selectMatch(row));return b;}
  async function load(){const job=++state.fetchId;state.selected=null;state.rows=[];destroyPlayer();$('zrTitle').textContent='Sports replays, in one place';$('zrMeta').textContent='Select a match to get started.';playStatus('');$('zrEmpty').hidden=false;list.replaceChildren();$('zrCount').textContent='–';setStatus('Loading finished matches…');
    const params=new URLSearchParams({sport:state.sport});const date=$('zrDate').value,q=$('zrSearch').value.trim();if(date)params.set('date',date);if(q)params.set('q',q.slice(0,80));
    try{const d=await get('/api/web-live/replays?'+params.toString());if(job!==state.fetchId)return;state.rows=d.items||[];$('zrCount').textContent=state.rows.length+' matches';setStatus(d.notice&&d.partial?d.notice:(state.rows.length?'Choose a match to check replay availability. Compatible sources open in the Zorvi player.':'No finished matches were returned. Try another date or sport.'));
      for(const row of state.rows)list.append(card(row));
    }catch(e){if(job===state.fetchId){setStatus(e.message);$('zrCount').textContent='Unavailable';}}
  }
  $('zrRefresh').addEventListener('click',()=>void load());$('zrRecent').addEventListener('click',()=>{$('zrDate').value='';void load()});$('zrDate').addEventListener('change',()=>void load());
  $('zrSearch').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>void load(),350)});
  for(const btn of document.querySelectorAll('[data-sport]'))btn.addEventListener('click',()=>{state.sport=btn.dataset.sport;for(const b of document.querySelectorAll('[data-sport]'))b.setAttribute('aria-pressed',String(b===btn));void load()});
  $('zrSource').addEventListener('change',()=>void playSource(Number($('zrSource').value)));
  $('zrPlay').addEventListener('click',()=>{if(video.hidden)return;video.play().then(()=>playStatus('Playing replay.')).catch(()=>playStatus('Playback was blocked or failed. Choose another source.'));showControls()});
  $('zrPause').addEventListener('click',()=>{video.pause();playStatus('Paused.');showControls()});
  $('zrStop').addEventListener('click',()=>{exitFull();destroyPlayer();playStatus('Stopped. Choose the match again to reload it.');$('zrEmpty').hidden=false;});
  $('zrFull').addEventListener('click',enterFull);$('zrExitFull').addEventListener('click',exitFull);
  video.addEventListener('error',()=>{if(!video.hidden)playStatus('Replay playback failed. Try another available source.')});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearFullscreen();else if(state.full)showControls()});
  document.addEventListener('mousemove',()=>{if(state.full)showControls()});
  function visible(){return [...app.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled])')].filter(el=>!el.closest('[hidden]')&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'&&(state.full?$('zrControls').contains(el):true));}
  function nearest(active,key){const r=active.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,horizontal=key==='ArrowLeft'||key==='ArrowRight',sgn=key==='ArrowLeft'||key==='ArrowUp'?-1:1;let best=null,min=Infinity;
    for(const el of visible()){if(el===active)continue;const c=el.getBoundingClientRect(),dx=c.left+c.width/2-x,dy=c.top+c.height/2-y,d=sgn*(horizontal?dx:dy),cross=Math.abs(horizontal?dy:dx);if(d<4)continue;const score=d+cross*2.4;if(score<min){min=score;best=el;}}return best;}
  function handleKey(key,e){if(key==='Escape'||key==='GoBack'||key==='BrowserBack'){e?.preventDefault();back();return true;}if(state.full){const idle=app.classList.contains('zr-controls-idle');showControls();if(idle){e?.preventDefault();$('zrExitFull').focus({preventScroll:true});return true;}}if(!tv)return false;
    if(!/^Arrow(Left|Right|Up|Down)$/.test(key))return false;
    e?.preventDefault();const elements=visible(),active=document.activeElement;if(!elements.includes(active)){elements[0]?.focus({preventScroll:true});return true;}nearest(active,key)?.focus({preventScroll:true});return true;
  }
  document.addEventListener('keydown',e=>{if(e.repeat&&['Enter','Escape'].includes(e.key))return;const map={4:'GoBack',27:'Escape',461:'GoBack',10009:'GoBack',37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown'};handleKey(map[e.keyCode]||e.key,e)},true);
  // Member session validation uses the same /api/auth/me endpoint as Live TV.
  (async()=>{try{const r=await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('Unable to check your account.');const j=await r.json();if(!j.user){$('zrGate').hidden=false;setStatus('Sign in with your Zorvi account to see sports replays.');return;}await load();}catch(e){setStatus(e.message||'Unable to verify sign-in.');}})();
  if(tv)requestAnimationFrame(()=>{$('zrBack').focus({preventScroll:true})});
})();
