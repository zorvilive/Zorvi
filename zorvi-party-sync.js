'use strict';
/* Zorvi Watch Together. One host chooses the provider and controls room state.
   Cross-origin iframe commands are enabled only for a specifically supported protocol.
   No stream extraction, iframe DOM access, retransmission or DRM bypass is attempted. */
(() => {
  if (document.body.dataset.socialPage !== 'party') return;
  const $ = id => document.getElementById(id);
  const make = (tag, cls='', copy) => {const n=document.createElement(tag);if(cls)n.className=cls;if(copy!==undefined)n.textContent=String(copy);return n;};
  const roomId = /^\/party\/([a-f0-9]{32})$/.exec(location.pathname)?.[1];
  const trustedProviders = Object.freeze({
    vidspark:'vidspark.to',vidscene:'player.vidscene.app',cinesrcst:'cinesrc.st',vidsrcsh:'vidsrc.sh',vidlink:'vidlink.pro',embedwave:'embedwave.cc',vidcore:'vidcore.org',stellar:'stellar.rip',
    vidsrc:'vidsrc.to',vidfast:'vidfast.vc',vixsrc:'vixsrc.to',nontongo:'www.nontongo.win',vidnest:'vidnest.fun'
  });
  const status = (message, error=false) => {const n=$('partyStatus');n.textContent=message;n.classList.toggle('error',error);};
  const inviteStatus = (message, error=false) => {const n=$('inviteStatus');n.textContent=message;n.classList.toggle('error',error);};
  const toClock = seconds => {const t=Math.max(0,Math.floor(Number(seconds)||0));const h=Math.floor(t/3600),m=Math.floor(t/60)%60,s=t%60;return h?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`;};
  const fromClock = value => {
    const parts=String(value||'').trim().split(':');
    if(!parts.length||parts.length>3||parts.some(x=>!/^\d{1,5}$/.test(x)))return NaN;
    return parts.reduce((total,x)=>total*60+Number(x),0);
  };
  const request = async (path, body, method='GET') => {
    const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    const data=await response.json().catch(()=>({}));
    if(response.status===401){location.assign('/login');throw new Error('Please sign in to join the party.');}
    if(!response.ok)throw new Error(data.error||`Request failed (${response.status})`);
    return data;
  };
  if(!roomId){$('partyTitle').textContent='Invalid watch-party address';return;}

  let room=null, currentSourceKey='', isHost=false, closed=false, busy=false;
  let latest=null, lastVersion=-1, lastAppliedVersion=-1, sendQueue=Promise.resolve();
  let frame=null, video=null, frameReady=false, iframeOrigin='';
  let reportedTime=NaN,reportedPlaying=null,lastTelemetryAt=0,lastTimeSampleAt=0,playerReady=false;
  // Embedded player timestamps are snapshots, not a continuously advancing clock.
  // Comparing a 5-second-old snapshot against the live host clock was causing
  // repeated seeks (and audio buffer underruns) on guests.
  const GUEST_SEEK_COOLDOWN_MS=15000;
  const GUEST_HARD_DRIFT_SECONDS=7;
  const GUEST_DRIFT_HOLD_MS=5000;
  const GUEST_SAMPLE_MAX_AGE_MS=12000;
  let driftStartedAt=0,nativeDriftStartedAt=0,lastNativeGuestSeekAt=0;
  let lastSentProgress=0,lastSeekCommand=0,lastSeekTarget=NaN,lastControlCommand=0,lastNativeRestore=false;
  let browserBlocked=false, playInFlight=false, applyAttempt=0, suppressNativeEvents=0;
  let hostRequest=null,hostCommandAt=0,localCinema=false,cinemaOptOut=false,lastSharedCinema=false;
  let polling=null,presence=null,ticker=null,frameStatusTimer=null;
  const supportsControl = p => p?.source_kind==='video'||['documented','experimental'].includes(p?.sync_capability);
  function estimatedFrameTime(){
    if(!Number.isFinite(reportedTime))return NaN;
    const age=Date.now()-lastTimeSampleAt;
    if(age<0||age>GUEST_SAMPLE_MAX_AGE_MS)return NaN;
    return reportedTime+(reportedPlaying===true?age/1000:0);
  }
  function isExplicitHostTransition(previous,next,sourceChanged){
    if(sourceChanged||!previous)return true;
    if(Boolean(previous.is_playing)!==Boolean(next.is_playing))return true;
    // Backend progress broadcasts advance the room version too. A small clock
    // correction or progress update is NOT a seek command.
    const elapsed=Math.max(0,(Number(next.state_at)-Number(previous.state_at))/1000);
    const expected=Number(previous.position_seconds)+(previous.is_playing?elapsed:0);
    return Math.abs(Number(next.position_seconds)-expected)>3.5;
  }
  const isFrameControlled = () => ['documented','experimental'].includes(room?.sync_capability);
  function sharedTime(){
    if(!latest)return 0;
    let t=latest.seconds+(latest.party.is_playing?Math.max(0,(performance.now()-latest.arrived)/1000):0);
    if(video&&Number.isFinite(video.duration)&&video.duration>0)t=Math.min(t,video.duration);
    return Math.max(0,t);
  }
  function syncLabel(){
    if(!room)return;
    $('partyClock').textContent=toClock(isHost&&video?video.currentTime:isHost&&Number.isFinite(reportedTime)?reportedTime:sharedTime())+
      (video&&Number.isFinite(video.duration)?' / '+toClock(video.duration):'');
    $('syncRole').textContent=isHost?'HOST CONTROLS':'FOLLOWING HOST';
    $('syncState').textContent=room.is_playing?'● PLAYING':'❚❚ PAUSED';
    $('syncState').classList.toggle('playing',room.is_playing);
    const provider=$('syncOffset');
    if(!room.source_url){provider.textContent='No playable source configured';return;}
    if(room.source_kind==='video'){
      const drift=video&&!isHost?Math.abs(video.currentTime-sharedTime()):0;
      provider.textContent=isHost?'Your video controls the group':browserBlocked?'Press Enable playback to follow host':drift>1.2?`Correcting ${drift.toFixed(1)}s difference`:'Synchronized video';
      return;
    }
    if(!isFrameControlled()){
      provider.textContent='Shared server · remote playback unavailable';return;
    }
    const responded=Date.now()-lastTelemetryAt<14000;
    provider.textContent=responded?
      (isHost?'Player is responding · sharing host actions':room.is_playing&&reportedPlaying===false?'Guest player is paused while host is playing':`Player reports ${reportedPlaying===true?'playing':reportedPlaying===false?'paused':'ready'} · following host`):
      'No confirmed player response yet · playback synchronization not verified';
  }
  function removePlayer(){
    if(frame){frame.src='about:blank';frame.remove();}
    if(video){suppressNativeEvents=Date.now()+5000;video.pause();video.remove();}
    frame=null;video=null;frameReady=false;iframeOrigin='';reportedTime=NaN;reportedPlaying=null;lastTelemetryAt=0;lastTimeSampleAt=0;playerReady=false;driftStartedAt=0;nativeDriftStartedAt=0;lastNativeGuestSeekAt=0;
    lastAppliedVersion=-1;lastNativeRestore=false;lastSeekCommand=0;lastSeekTarget=NaN;lastControlCommand=0;browserBlocked=false;hostRequest=null;hostCommandAt=0;
    $('enablePartyPlayback').hidden=true;
    $('partyVideoActions').hidden=true;
    $('partyEmbedControls').hidden=true;
  }
  function verifiedEmbed(p){
    if(p.source_kind!=='embed'||typeof p.source_url!=='string'||!trustedProviders[p.provider_id])return null;
    try{const src=new URL(p.source_url);return src.protocol==='https:'&&src.hostname===trustedProviders[p.provider_id]&&src.username===''&&src.password===''?src:null;}catch(_){return null;}
  }
  function sendToFrame(command,time){
    if(!room||!isFrameControlled()||!frame||!frameReady||!iframeOrigin)return false;
    if(room.provider_id==='vidspark'){
      if(!['getStatus','play','pause','seek','mute','unmute'].includes(command))return false;
      const message={action:command};if(command==='seek')message.time=Math.max(0,Math.round(Number(time)*10)/10);
      try{frame.contentWindow?.postMessage(message,iframeOrigin);return true;}catch(_){return false;}
    }
    if(room.provider_id==='vidscene'){
      if(!['getStatus','play','pause','seek'].includes(command))return false;
      const mapped=command==='seek'?'seekTo':command;
      const data={command:mapped};
      if(command==='seek')data.time=Math.max(0,Math.round(Number(time)*10)/10);
      // Include both documented envelope and flat command keys for integrations
      // that read the outer object. Never post to any other origin.
      const message={type:'VIDSCENE_PLAYER_COMMAND',command:mapped,data};
      if(command==='seek')message.time=data.time;
      try{frame.contentWindow?.postMessage(message,iframeOrigin);return true;}catch(_){return false;}
    }
    if(room.provider_id==='cinesrcst'){
      const choices={getStatus:'getCurrentTime',play:'play',pause:'pause',seek:'seek',mute:'setMuted',unmute:'setMuted'};
      if(!choices[command])return false;
      const args=command==='seek'?[Math.max(0,Math.round(Number(time)*10)/10)]:command==='mute'?[true]:command==='unmute'?[false]:[];
      try{frame.contentWindow?.postMessage({type:'cinesrc:command',command:choices[command],args},iframeOrigin);return true;}catch(_){return false;}
    }
    if(room.provider_id==='vidsrcsh'){
      if(!['play','pause','seek'].includes(command))return false;
      const action=command==='seek'?'seek'+Math.max(0,Math.round(Number(time)||0)):command;
      try{frame.contentWindow?.postMessage({player:true,action},iframeOrigin);return true;}catch(_){return false;}
    }
    // Legacy experimental VidFast path is retained only for pre-existing rooms.
    const message=command==='seek'?{command:'seek',time:Math.max(0,Math.round(Number(time)*10)/10)}:{command};
    try{frame.contentWindow?.postMessage(message,iframeOrigin);return true;}catch(_){return false;}
  }
  function sendState(action,seconds){
    if(!isHost||closed||!room||!['play','pause','seek','sync'].includes(action))return;
    if(!Number.isFinite(seconds)||seconds<0||seconds>86400)return;
    const at=Date.now();
    if(action==='sync'&&at-lastSentProgress<4500)return;
    if(action==='sync')lastSentProgress=at;
    // Serialized writes keep delayed progress reports from overtaking a host pause.
    sendQueue=sendQueue.catch(()=>{}).then(()=>request(`/api/party/${roomId}/state`,{
      action,position_seconds:Math.round(seconds*10)/10
    },'POST')).then(()=>{if(action!=='sync')void refresh(true);}).catch(e=>status('Could not share playback state: '+e.message,true));
  }
  function hostPosition(){return video?video.currentTime:Number.isFinite(reportedTime)?reportedTime:sharedTime();}
  // Unlike the guest, the original host implementation never reconciled its own
  // embedded player after sending a room action. Retry its command while waiting
  // for actual player telemetry, but never override manual controls indefinitely.
  function reconcileHost(force=false){
    if(!isHost||!hostRequest||!room||closed)return;
    const wanted=hostRequest,now=Date.now();
    if(now-wanted.createdAt>10000){hostRequest=null;status('The room received your command, but your player did not confirm it. Try the embedded player controls.',true);return;}
    if(wanted.provider!==room.provider_id){hostRequest=null;return;}
    const timeOk=Number.isFinite(reportedTime)&&Math.abs(reportedTime-wanted.time)<2.25;
    const playOk=wanted.action==='seek'||(wanted.action==='play'?reportedPlaying===true:reportedPlaying===false);
    if(playOk&&(wanted.action!=='seek'||timeOk)){
      hostRequest=null;status('Host player confirmed '+wanted.action+'.');return;
    }
    if(!frame||!frameReady||!playerReady||!isFrameControlled()||now-hostCommandAt<(force?300:1050))return;
    if(wanted.action==='seek' && !timeOk)
      sendToFrame('seek',wanted.time);
    if(wanted.action!=='seek')sendToFrame(wanted.action);
    hostCommandAt=now;
  }
  function applyCinema(){
    if(!room)return;
    const enabled=Boolean(room.cinema_mode);
    if(enabled!==lastSharedCinema){lastSharedCinema=enabled;cinemaOptOut=false;}
    document.body.classList.toggle('party-cinema',localCinema||(enabled&&!cinemaOptOut));
    $('partyCinemaEveryone').textContent=enabled?'⛶ End cinema view for everyone':'⛶ Cinema view for everyone';
    $('partyCinemaEveryone').setAttribute('aria-pressed',String(enabled));
  }
  function exitCinema(){
    localCinema=false;if(room?.cinema_mode)cinemaOptOut=true;
    document.body.classList.remove('party-cinema');
    if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
  }
  function requestLocalFullscreen(){
    const target=video||$('videoShell');
    if(document.fullscreenElement){exitCinema();return;}
    // Native video fullscreen is the only option exposed on some iOS builds.
    if(video&&typeof video.webkitEnterFullscreen==='function'&&!target.requestFullscreen){
      try{video.webkitEnterFullscreen();return;}catch(_){}
    }
    if(document.fullscreenEnabled&&typeof target?.requestFullscreen==='function'){
      try{const result=target.requestFullscreen();
        if(result&&typeof result.catch==='function')result.catch(()=>{localCinema=true;applyCinema();status('Cinema view enabled. Your browser does not allow native fullscreen for this embed.');});
        return;
      }catch(_){}
    }
    // iPhone Safari and other restricted browsers: a real, working full-viewport UI.
    localCinema=true;applyCinema();status('Cinema view enabled. Use Exit cinema to return to the room.');
  }
  function hostControl(action,seconds){
    if(!isHost||!room)return;
    if(room.sync_capability==='documented' && !playerReady){
      status('Waiting for the embedded player to confirm it is ready. If it stays here, its API is not responding.',true);return;
    }
    const time=Number.isFinite(seconds)?seconds:hostPosition();
    if(room.source_kind==='video'&&video){
      if(action==='seek')video.currentTime=time;
      else if(action==='play')void video.play().catch(()=>status('Press Play on the video first.'));
      else if(action==='pause')video.pause();
    }else if(isFrameControlled()){
      if(!sendToFrame(action, time)){status('Could not send the control command to this player.',true);return;}
      // Include the host itself in the same control loop used to drive guests.
      hostRequest={action,time,createdAt:Date.now(),provider:room.provider_id};
      hostCommandAt=Date.now();
    }else return;
    // Only publish a requested state if the player accepted a message; guest telemetry
    // still determines whether the requested action actually took effect.
    sendState(action,time);
    if(room.source_kind==='embed'&&isFrameControlled())
      status('Sent '+action+' to the room. Waiting for the embedded player to confirm.');
  }
  function setupVideo(src){
    if(!/^\/assets\/videos\/[A-Za-z0-9_./-]+\.(?:mp4|webm)$/.test(src)||src.includes('..'))return false;
    video=make('video'); video.src=src;video.playsInline=true;video.preload='auto';video.controls=isHost;
    video.setAttribute('aria-label',isHost?'Host video player':'Host-controlled group video');
    $('videoShell').replaceChildren(video);
    $('partyVideoActions').hidden=isHost;
    video.addEventListener('loadedmetadata',()=>{
      if(isHost&&!lastNativeRestore&&latest){
        lastNativeRestore=true;suppressNativeEvents=Date.now()+1500;
        try{video.currentTime=sharedTime();}catch(_){}
        if(room.is_playing)sendState('pause',video.currentTime);
      }else if(!isHost)void followNative(true);
    });
    video.addEventListener('playing',()=>{if(isHost&&Date.now()>suppressNativeEvents)sendState('play',video.currentTime);});
    video.addEventListener('pause',()=>{if(isHost&&Date.now()>suppressNativeEvents)sendState('pause',video.currentTime);});
    video.addEventListener('seeked',()=>{if(isHost&&Date.now()>suppressNativeEvents)sendState('seek',video.currentTime);else if(!isHost)void followNative();});
    video.addEventListener('timeupdate',()=>{if(isHost&&Date.now()>suppressNativeEvents&&room.is_playing)sendState('sync',video.currentTime);});
    video.addEventListener('waiting',()=>{if(isHost&&!video.paused)sendState('pause',video.currentTime);});
    video.addEventListener('ended',()=>{if(isHost)sendState('pause',video.currentTime);});
    video.addEventListener('error',()=>status('Video file could not load for this room.',true));
    video.addEventListener('ratechange',()=>{if(video.playbackRate!==1)video.playbackRate=1;});
    status(isHost?'Your playback controls everyone in this room.':'Video loaded. Following host position.');
    return true;
  }
  function setupFrame(p){
    const url=verifiedEmbed(p);if(!url)return false;
    frame=make('iframe');const attachedFrame=frame;frame.title=`${p.provider_name} watch-party movie player`;
    frame.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';frame.allowFullscreen=true;
    frame.referrerPolicy='strict-origin-when-cross-origin';
    iframeOrigin=url.origin;frame.src=url.href;
    $('videoShell').replaceChildren(frame);
    $('partyVideoActions').hidden=false;
    $('enablePartyPlayback').hidden=false;
    $('partyEmbedControls').hidden=!isHost||!isFrameControlled();
    $('partyMute').disabled=p.sync_capability==='plain';
    attachedFrame.addEventListener('load',()=>{
      if(frame!==attachedFrame)return;
      frameReady=true;
      if(['documented','experimental'].includes(p.sync_capability)){
        if(['vidspark','vidscene','cinesrcst'].includes(p.provider_id)||p.sync_capability==='experimental')sendToFrame('getStatus');
        if(!isHost){setTimeout(()=>{if(!closed&&frame)followFrame(true);},750);}
      }
    });
    // Iframe's load event alone is NOT proof the movie is playable or that playback commands worked.
    status(p.sync_capability==='documented'?
      'Player frame loaded; waiting for a readiness signal. Host controls need a valid player response.':
      p.sync_capability==='experimental'?`${p.provider_name} loaded. Playback commands are experimental until confirmed by player events.`:
      `Everyone has the same ${p.provider_name} server. Its embedded player doesn't expose verified remote controls.`);
    return true;
  }
  function mountSource(p){
    const key=[p.provider_id,p.source_kind,p.source_url].join('|');
    if(key===currentSourceKey)return;
    removePlayer();currentSourceKey=key;
    let okay=false;
    if(p.source_kind==='video'&&p.source_url)okay=setupVideo(p.source_url);
    else if(p.source_kind==='embed'&&p.source_url)okay=setupFrame(p);
    if(!okay){
      $('videoShell').replaceChildren(make('div','video-none','This server has no usable media source for the selected title.'));
      status('Host: select another server to start the party.',true);
    }
    $('partyProviderNote').textContent= p.provider_id==='vidscene'?
      'VidScene trial: provider says it adds no ads of its own, but upstream interruptions may occur. Compare actual ad interruptions with VidSpark before switching permanently.':
      p.source_kind==='video'?
      `All participants load your configured media file. Host play, pause and seek are synchronized.`:
      p.sync_capability==='documented'?
        `${p.provider_name}: two-way playback controls are documented. Guest autoplay, ads and video availability still require live testing.`:
      p.sync_capability==='experimental'?
        `${p.provider_name}: legacy experimental control; live verification required.`:
        `${p.provider_name}: everyone loads the same movie server, but automatic playback following is NOT supported by a verified control API.`;
  }
  function receivePlayerMessage(event){
    if(!frame||event.source!==frame.contentWindow||event.origin!==iframeOrigin||!isFrameControlled())return;
    const root=event.data;
    if(!root||typeof root!=='object')return;
    const wasReady=playerReady;
    let payload=root, action='', rawTime;
    if(room?.provider_id==='vidspark'){
      if(root.source!=='vidspark-player'||typeof root.event!=='string')return;
      action=root.event.toLowerCase();rawTime=root.currentTime;
      if(action==='playerstatus')reportedPlaying=typeof root.paused==='boolean'?!root.paused:reportedPlaying;
      playerReady=true;
    }else if(room?.provider_id==='vidscene'){
      if(root.type!=='VIDSCENE_PLAYER_EVENT' || !root.data || typeof root.data!=='object' ||
        typeof root.data.event!=='string')return;
      payload=root.data;
      action=payload.event.toLowerCase();rawTime=payload.currentTime;
      if(typeof payload.paused==='boolean')reportedPlaying=!payload.paused;
      if(['loadedmetadata','status','timeupdate','play','pause','seeked','sourcechange'].includes(action))playerReady=true;
      if(action==='error')status('VidScene player error: '+String(payload.message||'Video unavailable').slice(0,180)+'. Try switching back to VidSpark.',true);
    }else if(room?.provider_id==='cinesrcst'){
      if(typeof root.type!=='string'||!root.type.startsWith('cinesrc:'))return;
      action=root.type.slice(8).toLowerCase();
      if(action==='ready')playerReady=true;
      if(action==='response'){
        if(root.command==='getCurrentTime'){rawTime=root.result;playerReady=true;}
        else if(root.command==='getPaused'&&typeof root.result==='boolean')reportedPlaying=!root.result;
      } else rawTime=root.currentTime;
    }else{
      if(!['PLAYER_EVENT','MEDIA_DATA','PLAYER_STATUS'].includes(root.type))return;
      payload=(root.data&&typeof root.data==='object')?root.data:root;
      action=String(payload.event||payload.player_status||payload.status||'').toLowerCase();
      rawTime=payload.currentTime??payload.player_progress??payload.time??payload.progress;
      playerReady=true;
    }
    const t=rawTime===undefined||rawTime===null?NaN:Number(rawTime);
    if(Number.isFinite(t)&&t>=0&&t<=86400){reportedTime=t;lastTimeSampleAt=Date.now();}
    if(['play','playing'].includes(action))reportedPlaying=true;
    if(['pause','paused','ended','completed'].includes(action))reportedPlaying=false;
    lastTelemetryAt=Date.now();
    if(!isHost&&playerReady&&!wasReady)followFrame(true);
    if(isHost&&hostRequest)reconcileHost();
    if(isHost){
      if(!Number.isFinite(reportedTime))return;
      // A stale pause/play callback can otherwise undo a new host button press.
      if(hostRequest&&Date.now()-hostRequest.createdAt<10000 &&
        ((hostRequest.action==='play'&&['pause','paused'].includes(action))||
         (hostRequest.action==='pause'&&['play','playing'].includes(action))))return;
      if(['play','playing'].includes(action))sendState('play',reportedTime);
      else if(['pause','paused','ended','completed'].includes(action))sendState('pause',reportedTime);
      else if(['seek','seeked'].includes(action))sendState('seek',reportedTime);
      else if(['timeupdate','progress'].includes(action)&&room.is_playing)sendState('sync',reportedTime);
    }else if(action==='playing'||action==='play'){
      browserBlocked=false;$('enablePartyPlayback').hidden=true;
    }
    syncLabel();
  }
  window.addEventListener('message',receivePlayerMessage);
  async function followNative(force=false){
    if(isHost||!video||!latest||closed||video.readyState<1)return;
    const target=sharedTime(),difference=target-video.currentTime,at=Date.now();
    const offset=Math.abs(difference);
    if(force){nativeDriftStartedAt=0;}
    else if(offset>5 && video.readyState>=3){
      if(!nativeDriftStartedAt)nativeDriftStartedAt=at;
    }else nativeDriftStartedAt=0;
    const shouldSeek=force?offset>1.5:
      nativeDriftStartedAt>0&&at-nativeDriftStartedAt>4000&&offset>5;
    if(shouldSeek&&at-lastNativeGuestSeekAt>(force?1000:12000)){
      try{video.currentTime=target;lastNativeGuestSeekAt=at;nativeDriftStartedAt=0;}catch(_){}
    }
    if(!room.is_playing||!room.host_online){if(!video.paused)video.pause();return;}
    if(video.paused&&!browserBlocked&&!playInFlight){
      playInFlight=true;const attempt=++applyAttempt;
      try{await video.play();if(attempt!==applyAttempt||!latest.party.is_playing)video.pause();else $('enablePartyPlayback').hidden=true;}
      catch(_){browserBlocked=true;$('enablePartyPlayback').hidden=false;status('Your browser requires one tap on Enable playback.');}
      finally{playInFlight=false;}
    }
  }
  function followFrame(force=false){
    if(isHost||!frame||!frameReady||!isFrameControlled()||!latest||closed)return;
    if(['vidspark','vidscene','cinesrcst'].includes(room?.provider_id)&&!playerReady)return;
    const at=Date.now(),target=sharedTime(),estimate=estimatedFrameTime();
    const drift=Number.isFinite(estimate)?Math.abs(target-estimate):NaN;
    // Seek on an explicit host jump/late join, not on every routine room poll.
    // Outside deliberate jumps, only a sustained and LARGE drift can seek.
    // Ads, buffering, and infrequent status samples must not cause seek loops.
    let needSeek=false;
    if(force){
      driftStartedAt=0;
      needSeek=(!Number.isFinite(drift)||drift>1.5);
    }else if(room.is_playing && room.host_online && reportedPlaying===true &&
      Number.isFinite(drift) && drift>GUEST_HARD_DRIFT_SECONDS){
      if(!driftStartedAt)driftStartedAt=at;
      needSeek=at-driftStartedAt>=GUEST_DRIFT_HOLD_MS;
    }else driftStartedAt=0;
    const differentExplicitTarget=force&&(!Number.isFinite(lastSeekTarget)||Math.abs(target-lastSeekTarget)>3);
    const cooldown=force?(differentExplicitTarget?0:1800):GUEST_SEEK_COOLDOWN_MS;
    if(needSeek && at-lastSeekCommand>=cooldown){
      if(sendToFrame('seek',target)){
        lastSeekCommand=at;lastSeekTarget=target;driftStartedAt=0;
      }
    }
    // Host play/pause is discrete. Don't repeatedly send 'play' to a provider
    // that already confirms playing: it can reset audio decoder state.
    if(force||at-lastControlCommand>3000){
      let delivered=false;
      if(!room.is_playing||!room.host_online){
        if(force||reportedPlaying!==false)delivered=sendToFrame('pause');
      }else if(force||reportedPlaying!==true){
        delivered=sendToFrame('play');
        $('enablePartyPlayback').hidden=at-lastTelemetryAt<13000&&reportedPlaying===true;
      }
      if(delivered)lastControlCommand=at;
    }
  }
  function updateMembers(list){
    const root=$('partyPeople');root.replaceChildren();
    for(const m of list||[]){
      const row=make('div','person');const avatar=make('div','avatar',(m.username||'?').charAt(0).toUpperCase());
      const info=make('div','person-copy');
      const label=m.simulated?(m.role==='joined'?'Test bot · Joined (simulated)':'Test bot · Joining…'):
        m.role==='host'?'Host · '+(m.online?'Online':'Away'):
        m.role==='joined'?(m.online?'Watching':'Away'):m.role==='pending'?'Invited':'Left';
      info.append(make('div','person-name','@'+(m.username||'Friend')),make('div','muted small',label));row.append(avatar,info);root.append(row);
    }
    $('memberCount').textContent=`${(list||[]).filter(m=>m.role==='joined'||m.role==='host').length} / 8 MEMBERS`;
  }
  function updateRoom(data,requestAt){
    const p=data.party;if(!p||Number(p.state_version)<lastVersion)return;
    const previousProvider=room?.provider_id;
    const previousRoom=room;
    lastVersion=Number(p.state_version);room=p;isHost=Boolean(data.viewer?.host);
    const elapsed=Math.min(1800,Math.max(0,performance.now()-requestAt));
    latest={party:p,seconds:Number(p.position_seconds)+(p.is_playing?Math.max(0,(Number(data.server_now)+elapsed/2-Number(p.state_at))/1000):0),arrived:performance.now()};
    $('partyTitle').textContent=p.title;
    $('partyHost').textContent='Hosted by @'+p.host_username;
    $('partyMediaType').textContent=p.media_type==='movie'?'FEATURE FILM':`TV SERIES · S${p.season_number} E${p.episode_number}`;
    $('partyDescription').textContent=`Watch together · ${p.provider_name} · ${isHost?'you control the room':'following the host'}`;
    const poster=$('partyPoster');
    if(/^\/[A-Za-z0-9_.-]+$/.test(p.poster_path||'')){poster.src='https://image.tmdb.org/t/p/w342'+p.poster_path;poster.hidden=false;}
    $('originalTitle').href=(p.media_type==='movie'?'/movie/':'/series/')+p.media_id;
    $('partyHostTools').hidden=!isHost;$('invitePanel').hidden=!isHost;
    if(isHost)$('partyServerSelect').value=p.provider_id;
    updateMembers(data.members);
    applyCinema();
    const newSource=[p.provider_id,p.source_kind,p.source_url].join('|')!==currentSourceKey;
    mountSource(p);
    if(!isHost&&supportsControl(p)){
      const hostCommand=isExplicitHostTransition(previousRoom,p,newSource);
      if(video)void followNative(hostCommand);
      if(frame)followFrame(hostCommand);
    }
    if(previousProvider&&previousProvider!==p.provider_id)status(`${p.provider_name} selected by host. Loading the same server for everyone.`);
    syncLabel();
  }
  async function refresh(force=false){
    if(closed||busy||(!force&&document.visibilityState!=='visible'))return;
    busy=true;const started=performance.now();
    try{const data=await request(`/api/party/${roomId}`);updateRoom(data,started);}
    catch(e){status(e.message,true);if(/404|not found|ended|expired/i.test(e.message)){closeTimers();closed=true;}}
    finally{busy=false;}
  }
  function closeTimers(){for(const id of [polling,presence,ticker,frameStatusTimer])clearInterval(id);removePlayer();}
  async function populateFriends(){
    if(!isHost)return;
    const overview=await request('/api/social/overview');const dropdown=$('friendSelect');
    dropdown.replaceChildren(make('option','','Choose friend'));
    for(const f of overview.friends||[]){if(f.direction!=='friend')continue;
      const opt=make('option','',`@${f.username}`);opt.value=String(f.id);dropdown.append(opt);
    }
  }
  async function boot(){
    try{
      await request(`/api/party/${roomId}/join`,{},'POST');
      await request(`/api/party/${roomId}/presence`,{},'POST');
      await refresh(true);if(!room)return;
      await populateFriends();
    }catch(e){$('partyTitle').textContent='Unable to enter watch party';status(e.message,true);return;}
    $('partyApplyServer').addEventListener('click',async()=>{
      if(!isHost)return;
      const choice=$('partyServerSelect').value,button=$('partyApplyServer');button.disabled=true;
      try{await request(`/api/party/${roomId}/source`,{provider_id:choice},'POST');
        $('partyServerStatus').textContent='Server changed for everyone. Playback paused at 0:00.';
        await refresh(true);
      }catch(e){$('partyServerStatus').textContent=e.message;}
      finally{button.disabled=false;}
    });
    $('partyHostPlay').addEventListener('click',()=>hostControl('play'));
    $('partyHostPause').addEventListener('click',()=>hostControl('pause'));
    $('partyHostSeekGo').addEventListener('click',()=>{
      const time=fromClock($('partyHostSeek').value);
      if(!Number.isFinite(time)||time>86400){status('Enter a timestamp such as 42:15.',true);return;}
      hostControl('seek',time);
    });
    $('partyCinemaEveryone').addEventListener('click',async()=>{
      if(!isHost||!room)return;
      const button=$('partyCinemaEveryone');button.disabled=true;
      try{await request(`/api/party/${roomId}/cinema`,{enabled:!Boolean(room.cinema_mode)},'POST');await refresh(true);}
      catch(e){status('Could not change cinema view: '+e.message,true);}
      finally{button.disabled=false;}
    });
    $('partyCinemaExit').addEventListener('click',exitCinema);
    $('partyResync').addEventListener('click',()=>{
      if(isHost){if(video)sendState('seek',video.currentTime);else if(frame){sendToFrame('getStatus');sendState('sync',hostPosition());}}
      else if(video){browserBlocked=false;void followNative(true);}
      else if(frame)followFrame(true);
      void refresh(true);
    });
    $('enablePartyPlayback').addEventListener('click',async()=>{
      browserBlocked=false;
      if(video){try{video.currentTime=sharedTime();await video.play();if(!room.is_playing)video.pause();$('enablePartyPlayback').hidden=true;}catch(_){browserBlocked=true;status('Tap play on the video to allow playback.',true);}}
      else if(frame){sendToFrame('seek',sharedTime());sendToFrame(room.is_playing?'play':'pause');status('If video does not start, press Play inside the embedded movie once to activate playback.');}
    });
    $('partyFullscreen').addEventListener('click',requestLocalFullscreen);
    $('partyMute').addEventListener('click',()=>{
      if(video){video.muted=!video.muted;$('partyMute').textContent=video.muted?'Unmute':'Mute';}
      else if(frame&&frameReady&&iframeOrigin&&room?.provider_id==='vidsrcsh'){frame.contentWindow?.postMessage({player:true,action:'mute'},iframeOrigin);$('partyMute').textContent='Muted';}
    });
    $('inviteForm').addEventListener('submit',async event=>{
      event.preventDefault();const selected=$('friendSelect').value,other=selected==='test-bot'?'test-bot':Number(selected);
      try{await request(`/api/party/${roomId}/invite`,{user_id:other},'POST');inviteStatus(other==='test-bot'?'Test bot invited. It joins in a few seconds.':'Invitation sent.');await refresh(true);}
      catch(e){inviteStatus(e.message,true);}
    });
    $('leaveParty').addEventListener('click',async()=>{
      if(isHost&&!confirm('End this party for everyone?'))return;
      await request(`/api/party/${roomId}/leave`,{},'POST').catch(()=>{});closed=true;closeTimers();location.assign('/friends');
    });
    polling=setInterval(()=>void refresh(),1500);
    presence=setInterval(()=>{if(!closed)void request(`/api/party/${roomId}/presence`,{},'POST').catch(()=>{});},12000);
    ticker=setInterval(()=>{if(closed)return;syncLabel();if(isHost&&hostRequest)reconcileHost();if(!isHost&&room){if(video)void followNative();if(frame)followFrame();}},1000);
    frameStatusTimer=setInterval(()=>{if(!closed&&frame&&['vidspark','vidscene','cinesrcst'].includes(room?.provider_id))sendToFrame('getStatus');
      else if(!closed&&frame&&room?.sync_capability==='experimental')sendToFrame('getStatus');},5000);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh(true);});
    window.addEventListener('focus',()=>void refresh(true));
    window.addEventListener('pagehide',()=>{closed=true;closeTimers();},{once:true});
  }
  void boot();
})();
