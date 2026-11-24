/* Zorvi CineSrc documented-control lab. Staging only. No video scraping or iframe introspection. */
(() => {
  'use strict';
  if (location.hostname !== 'zorvi.onrender.com') return;
  const sheet=document.createElement('link');
  sheet.rel='stylesheet';sheet.href='/assets/zorvi-cinesrc-controls-preview.css?v=1';
  document.head.append(sheet);
  const ORIGIN = 'https://cinesrc.st';
  let frame = null, panel = null, caption = null, current = 0, duration = 0, paused = true, ready = false;
  let cues = [], offset = 0, lastClock = 0, activeFile = '';
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const format = value => {
    const n = Math.max(0, Math.floor(Number(value) || 0));
    return (n >= 3600 ? Math.floor(n / 3600) + ':' + String(Math.floor(n % 3600 / 60)).padStart(2,'0') :
      Math.floor(n / 60) + ':') + String(n % 60).padStart(2,'0');
  };
  function send(command, args = []) {
    if (!frame || !frame.isConnected || frame.src.startsWith('about:')) return false;
    try {
      frame.contentWindow.postMessage({type:'cinesrc:command',command,args}, ORIGIN);
      return true;
    } catch (_) { return false; }
  }
  function safeSeconds(value) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 && n <= 86400 ? n : null;
  }
  function timestamp(t) {
    const match = String(t).trim().replace(',','.').match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/);
    if (!match) return null;
    const h = Number(match[1] || 0), m = Number(match[2]), s = Number(match[3]), ms = Number((match[4] || '0').padEnd(3,'0'));
    if (m > 59 || s > 59) return null;
    return h * 3600 + m * 60 + s + ms / 1000;
  }
  function parseSubtitles(input) {
    // Parse SRT and WebVTT cue timing lines. Display plain text only; no HTML is interpreted.
    const lines = String(input).replace(/\r\n?/g,'\n').replace(/^\uFEFF/,'').split('\n');
    const result = [];
    for (let i = 0; i < lines.length && result.length < 8000; i++) {
      const match = lines[i].trim().match(/^((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})(?:\s+.*)?$/);
      if (!match) continue;
      const start = timestamp(match[1]), end = timestamp(match[2]);
      if (start === null || end === null || end <= start || end > 86400) continue;
      let text = '';
      while (++i < lines.length && lines[i].trim()) {
        text += (text ? '\n' : '') + lines[i].replace(/<[^>]*>/g,'').replace(/\{\\[^}]+\}/g,'').trim();
      }
      if (text) result.push({start,end,text:text.slice(0,1400)});
    }
    return result.sort((a,b)=>a.start-b.start);
  }
  function renderCaptions() {
    if (!caption) return;
    const t = current + offset;
    const active = cues.find(c => c.start <= t && t < c.end);
    caption.textContent = active ? active.text : '';
    caption.hidden = !active;
  }
  function setStatus(msg) {
    if (!panel) return;
    const node = panel.querySelector('#zcsState');
    if (node) node.textContent = msg;
  }
  function syncUi() {
    if (!panel) return;
    panel.querySelector('#zcsPlay').textContent = paused ? '▶ Play' : 'Ⅱ Pause';
    panel.querySelector('#zcsClock').textContent = format(current) + ' / ' + (duration ? format(duration) : '—');
    const seek = panel.querySelector('#zcsSeek');
    seek.max = String(duration || 100);
    if (!seek.matches(':active')) seek.value = String(Math.min(current,duration || 100));
    panel.querySelector('#zcsOffset').textContent = (offset > 0 ? '+' : '') + offset.toFixed(1) + 's';
    renderCaptions();
  }
  function remove() {
    panel?.remove();panel=null;caption?.remove();caption=null;
    frame=null;ready=false;current=duration=0;paused=true;cues=[];offset=0;activeFile='';
  }
  function button(text, action, cls) {
    const b=el('button','zcs-btn'+(cls?' '+cls:''),text);
    b.type='button';b.addEventListener('click',action);return b;
  }
  function attach(next) {
    if (next === frame) return;
    remove();
    if (!next) return;
    const overlay=next.closest('.zpv-overlay');
    const screen=next.closest('.zpv-screen');
    const theater=next.closest('.zpv-theater');
    if (!overlay || !screen || !theater) return;
    frame=next;
    caption=el('div','zcs-caption');caption.hidden=true;caption.setAttribute('aria-live','off');
    screen.append(caption);
    panel=el('section','zcs-lab');panel.setAttribute('aria-label','CineSrc integration controls');
    const top=el('div','zcs-header');
    const brand=el('div','zcs-brand');
    brand.append(el('span','zcs-head-icon','♫'));
    const copy=el('div','zcs-header-copy');
    copy.append(el('strong','','CineSrc · Zorvi controls'),el('small','','Documented integration • Test only'));
    brand.append(copy);
    const state=el('span','zcs-state','Connecting…');state.id='zcsState';
    top.append(brand,state);
    const row=el('div','zcs-action-row');
    const play=button('▶ Play',()=>{
      if (send(paused ? 'play' : 'pause')) setStatus('Command sent…');
    },'zcs-primary');play.id='zcsPlay';
    const back=button('↶ 10s',()=>{send('seek',[Math.max(0,current-10)]);},'');
    const forward=button('10s ↷',()=>{send('seek',[Math.min(duration || 86400,current+10)]);},'');
    const muted=button('◖)) Mute',()=>{send('getMuted');},'');
    const speed=el('select','zcs-select');
    speed.setAttribute('aria-label','Playback speed');
    for(const rate of [0.5,0.75,1,1.25,1.5,2]){
      const opt=el('option','',rate+'×');opt.value=String(rate);speed.append(opt);
    }
    speed.value='1';
    speed.addEventListener('change',()=>send('setPlaybackRate',[Number(speed.value)]));
    const volume=el('input','zcs-volume');volume.type='range';volume.min='0';volume.max='1';volume.step='0.05';volume.value='1';
    volume.setAttribute('aria-label','Volume');
    volume.addEventListener('input',()=>send('setVolume',[Number(volume.value)]));
    const clock=el('span','zcs-clock','0:00 / —');clock.id='zcsClock';
    row.append(play,back,forward,muted,speed,volume,clock);
    const scrub=el('input','zcs-seek');
    scrub.type='range';scrub.id='zcsSeek';scrub.min='0';scrub.max='100';scrub.step='0.1';scrub.value='0';
    scrub.setAttribute('aria-label','Seek through CineSrc video');
    scrub.addEventListener('change',()=>send('seek',[Number(scrub.value)]));
    const subRow=el('div','zcs-sub-row');
    const fileLabel=el('label','zcs-upload','CC · Load SRT / VTT');
    const input=el('input','');input.type='file';input.accept='.srt,.vtt,text/vtt';
    input.setAttribute('aria-label','Load your subtitle file');
    fileLabel.append(input);
    const fileStatus=el('span','zcs-file','No external subtitles loaded');
    input.addEventListener('change',async()=>{
      const file=input.files && input.files[0];
      if(!file) return;
      if(file.size > 2*1024*1024 || !/\.(srt|vtt)$/i.test(file.name)){
        fileStatus.textContent='Choose a .srt or .vtt file under 2 MB';return;
      }
      try {
        const parsed=parseSubtitles(await file.text());
        if(!parsed.length){fileStatus.textContent='No valid timed captions found';return;}
        cues=parsed;activeFile=file.name;
        fileStatus.textContent=parsed.length+' cues loaded · '+activeFile.slice(0,45);
        send('getCurrentTime');renderCaptions();
      }catch(_){fileStatus.textContent='Could not read subtitle file';}
    });
    const minus=button('−0.5s',()=>{offset=Math.max(-30,Math.round((offset-.5)*10)/10);syncUi();});
    const offsetLabel=el('span','zcs-offset','+0.0s');offsetLabel.id='zcsOffset';
    const plus=button('+0.5s',()=>{offset=Math.min(30,Math.round((offset+.5)*10)/10);syncUi();});
    const clear=button('Remove',()=>{cues=[];activeFile='';input.value='';fileStatus.textContent='No external subtitles loaded';renderCaptions();});
    subRow.append(fileLabel,fileStatus,minus,offsetLabel,plus,clear);
    const note=el('p','zcs-note','Subtitles are read from your device only. They are synchronized to CineSrc timeupdate events, not added inside its player. Use Zorvi’s outer fullscreen control to keep the captions visible; CineSrc’s own iframe fullscreen may hide them. Audio-track and embedded-caption selection are not documented.');
    panel.append(top,row,scrub,subRow,note);
    theater.insertBefore(panel, theater.querySelector('.zpv-episode'));
    muted.addEventListener('cinesrc:muted',()=>{});
    panel.dataset.cinesrcReady='false';
    setStatus('Waiting for CineSrc…');
  }
  window.addEventListener('message', event=>{
    if(event.origin!==ORIGIN || !frame || !frame.isConnected || event.source!==frame.contentWindow) return;
    const data=event.data;
    if(!data || typeof data!=='object' || typeof data.type!=='string' || !data.type.startsWith('cinesrc:')) return;
    if(data.type==='cinesrc:ready'){ready=true;setStatus('Connected');send('getCurrentTime');send('getDuration');send('getPaused');}
    if(data.type==='cinesrc:play'){paused=false;setStatus('Playing');syncUi();}
    if(data.type==='cinesrc:pause'){paused=true;setStatus('Paused');syncUi();}
    if(data.type==='cinesrc:ended'){paused=true;setStatus('Ended');syncUi();}
    if(data.type==='cinesrc:timeupdate' || data.type==='cinesrc:seeked' || data.type==='cinesrc:seeking'){
      const t=safeSeconds(data.currentTime), d=safeSeconds(data.duration);
      if(t!==null) current=t;
      if(d!==null && d>0) duration=d;
      lastClock=Date.now();syncUi();
    }
    if(data.type==='cinesrc:loadedmetadata'){
      const d=safeSeconds(data.duration);if(d!==null&&d>0){duration=d;syncUi();}
    }
    if(data.type==='cinesrc:response'){
      const result=data.result;
      if(data.command==='getCurrentTime'){
        const t=safeSeconds(result);if(t!==null){current=t;syncUi();}
      }
      if(data.command==='getDuration'){
        const d=safeSeconds(result);if(d!==null&&d>0){duration=d;syncUi();}
      }
      if(data.command==='getPaused'&&typeof result==='boolean'){paused=result;syncUi();}
      if(data.command==='getMuted'&&typeof result==='boolean'){
        send('setMuted',[!result]);
        const b=panel?.querySelector('.zcs-action-row button:nth-child(4)');
        if(b)b.textContent=result?'◖)) Mute':'◖× Unmute';
      }
    }
    if(data.type==='cinesrc:volumechange'&&typeof data.muted==='boolean'){
      const b=panel?.querySelector('.zcs-action-row button:nth-child(4)');
      if(b)b.textContent=data.muted?'◖× Unmute':'◖)) Mute';
    }
    if(data.type==='cinesrc:ratechange'&&Number.isFinite(Number(data.playbackRate))){
      const s=panel?.querySelector('.zcs-select');
      if(s)s.value=String(data.playbackRate);
    }
    if(data.type==='cinesrc:error')setStatus('CineSrc reported a playback error');
    if(data.type==='cinesrc:nextepisode'){cues=[];activeFile='';caption.textContent='';caption.hidden=true;setStatus('Episode changed · reload matching captions');}
  });
  let scheduled=false;
  function scan(){
    scheduled=false;
    const overlay=document.querySelector('.zpv-overlay');
    const candidate=overlay?.querySelector('.zpv-screen iframe');
    const matching=candidate && candidate.src.startsWith(ORIGIN+'/embed/') ? candidate : null;
    if(matching!==frame)attach(matching);
    if(!overlay && frame)remove();
  }
  const observer=new MutationObserver(()=>{
    if(scheduled)return;
    scheduled=true;requestAnimationFrame(scan);
  });
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});
  scan();
})();