'use strict';
/* Zorvi watch-progress observer. ONLY native <video> elements report real time.
   Third-party iframes without an official time API are deliberately untracked. */
(() => {
  const processed = new WeakSet();
  let signedIn = false;
  fetch('/api/auth/me',{credentials:'same-origin'})
    .then(r=>r.ok?r.json():{})
    .then(data=>{signedIn=Boolean(data.user);})
    .catch(()=>{});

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
      const response=await fetch('/api/progress',{credentials:'same-origin',cache:'no-store'});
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
    let lastSavedAt=0,lastPosition=-1,restoring=true,identity=null;
    const demoIsSelected=()=>{
      const pressed=overlay.querySelector('.zpv-source[aria-pressed="true"]');
      return pressed && /demo|sample video/i.test(pressed.textContent||'');
    };
    const updateIdentity=()=>{identity=mediaIdentity(overlay);};
    const send=async(force=false,ended=false)=>{
      if(!signedIn || !identity || restoring || demoIsSelected())return;
      const position=Number(video.currentTime),duration=Number(video.duration);
      if(!Number.isFinite(position)||!Number.isFinite(duration)||duration<1)return;
      if(position<0||position>duration+2)return;
      const now=Date.now();
      if(!force && (now-lastSavedAt<20000 || Math.abs(position-lastPosition)<3))return;
      if(force && !ended && Math.abs(position-lastPosition)<.5)return;
      lastSavedAt=now;lastPosition=position;
      const payload={...identity,position_seconds:Math.min(position,duration),duration_seconds:duration,completed:ended};
      try {await fetch('/api/progress',{method:'PUT',credentials:'same-origin',keepalive:force,
        headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});}catch(e){console.warn('Zorvi progress save failed',e);}
    };
    video.addEventListener('loadedmetadata',async()=>{
      updateIdentity();
      if(!signedIn || !identity || demoIsSelected()){restoring=false;return;}
      const captured=identity;
      const record=await existingRecord(captured);
      // Never seek to a different episode if the controls changed during the request.
      const live=mediaIdentity(overlay);
      if(record && live && record.media_type===live.media_type && record.media_id===live.media_id &&
        record.season_number===live.season_number && record.episode_number===live.episode_number &&
        !record.completed && Number.isFinite(record.position_seconds) && record.position_seconds>=5 &&
        record.position_seconds<video.duration-10){
        try{video.currentTime=record.position_seconds;}catch(_){}
      }
      restoring=false;
    },{once:true});
    video.addEventListener('timeupdate',()=>{void send();});
    video.addEventListener('pause',()=>{void send(true);});
    video.addEventListener('ended',()=>{void send(true,true);});
    const finalSave=()=>{if(video.isConnected)void send(true);};
    window.addEventListener('pagehide',finalSave,{once:true});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')finalSave();});
  }
  function scan(){
    document.querySelectorAll('.zpv-overlay').forEach(overlay=>{
      overlay.querySelectorAll('video').forEach(video=>attach(video,overlay));
    });
  }
  new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});
  scan();
})();
