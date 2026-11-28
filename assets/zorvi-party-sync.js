'use strict';
/* Zorvi Watch Together. One host chooses the provider and controls room state.
   Cross-origin iframe commands are enabled only for a specifically supported protocol.
   No stream extraction, iframe DOM access, retransmission or DRM bypass is attempted. */
(() => {
  if (document.body.dataset.socialPage !== 'party') return;
  const elementCache=new Map();
  const $ = id => {
    if(!elementCache.has(id))elementCache.set(id,document.getElementById(id));
    return elementCache.get(id);
  };
  // Do not invalidate whole panels on every 1.5-second room poll.
  const setText = (id,value) => {const node=$(id);if(!node)return;const next=String(value);if(node.textContent!==next)node.textContent=next;};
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
    if(!parts.length||parts.length>3||parts.some(x=>!/^\d{1,5}$/.test(x))||parts.slice(1).some(x=>Number(x)>=60))return NaN;
    return parts.reduce((total,x)=>total*60+Number(x),0);
  };
  const request = async (path, body, method='GET') => {
    const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',...(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?{signal:AbortSignal.timeout(12000)}:{}),headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
    const data=await response.json().catch(()=>({}));
    // An invited visitor may not have a Zorvi account. The guest join dialog handles 401.
    if(!response.ok){const error=new Error(data.error||(response.status===401?'Join this room first.':`Request failed (${response.status})`));error.status=response.status;error.retryAfter=Math.max(1,Math.min(60,Number(response.headers.get('Retry-After'))||3));throw error;}
    return data;
  };
  if(!roomId){$('partyTitle').textContent='Invalid watch-party address';return;}

  let room=null, currentSourceKey='', isHost=false, closed=false, busy=false;
  let viewerIsGuest=false;
  let guestJoinInProgress=false;
  async function requestGuestEntry(){
    const preview=await request(`/api/party/${roomId}/public`);
    if(!preview.guest_join_enabled)throw new Error('Guest link is not available.');
    const dialog=$('partyGuestJoin');
    setText('partyGuestJoinTitle',`Join ${preview.title||'Watch Together'}`);
    setText('partyGuestJoinInfo',`Hosted by ${preview.host}. Join without a Zorvi account.`);
    setText('partyGuestJoinError','');
    dialog.querySelector('.party-guest-signin').href='/login?return='+encodeURIComponent(location.pathname+location.search);
    dialog.hidden=false;
    document.body.classList.add('party-guest-joining');
    $('partyGuestName').focus({preventScroll:true});
    await new Promise(resolve=>{
      const form=$('partyGuestJoinForm');
      const handle=async event=>{
        event.preventDefault();if(guestJoinInProgress)return;
        guestJoinInProgress=true;
        const button=$('partyGuestJoinSubmit');button.disabled=true;
        setText('partyGuestJoinError','');
        try{
          await request(`/api/party/${roomId}/guest-join`,{name:$('partyGuestName').value.trim()},'POST');
          form.removeEventListener('submit',handle);
          dialog.hidden=true;document.body.classList.remove('party-guest-joining');
          resolve();
        }catch(error){setText('partyGuestJoinError',error.message);}
        finally{guestJoinInProgress=false;button.disabled=false;}
      };
      form.addEventListener('submit',handle);
    });
  }
  async function joinRoom(){
    try{await request(`/api/party/${roomId}/join`,{},'POST');}
    catch(error){
      try{
        await requestGuestEntry();
        await request(`/api/party/${roomId}/join`,{},'POST');
      }catch(guestError){
        // Preserve the original signed-in Friends invitation behavior, while
        // avoiding a login redirect for links explicitly shared with visitors.
        if(!new URLSearchParams(location.search).has('guest')){
          try{
            const auth=await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'});
            if(auth.status===401){
              location.assign('/login?return='+encodeURIComponent(location.pathname+location.search));
              return;
            }
          }catch(_){}
        }
        throw new Error(guestError.message||error.message);
      }
    }
  }
  async function copyRoomLink(){
    const link=`${location.origin}/party/${roomId}?guest=1`;
    try{await navigator.clipboard.writeText(link);setText('partyShareStatus','Guest link copied. Send it to your friends.');}
    catch(_){
      // Clipboard permission may be unavailable on an older browser.
      const promptText=$('partyShareStatus');
      promptText.textContent=`Copy this link: ${link}`;
    }
  }
  // The watch-page time tracker is loaded on this route but does not know
  // which title the party is watching until this controller emits the usual
  // Zorvi watch-page lifecycle events. Do this for BOTH host and guests;
  // party membership, not playback ability, identifies the watch page.
  let trackedWatchIdentity = '';
  function reportWatchPage(p){
    if(!p || !['movie','tv'].includes(p.media_type))return;
    const mediaId=Number(p.media_id);
    const season=p.media_type==='tv'?Number(p.season_number):0;
    const episode=p.media_type==='tv'?Number(p.episode_number):0;
    if(!Number.isSafeInteger(mediaId)||mediaId<=0 ||
       !Number.isInteger(season)||!Number.isInteger(episode)||
       (p.media_type==='tv'&&(season<1||episode<1)))return;
    const key=[p.media_type,mediaId,season,episode].join('/');
    if(trackedWatchIdentity===key)return; // Polls must not restart sessions.
    const event=trackedWatchIdentity?'zorvi:watch-page-changed':'zorvi:watch-page-opened';
    trackedWatchIdentity=key;
    document.dispatchEvent(new CustomEvent(event,{detail:{
      media_type:p.media_type,media_id:mediaId,
      season_number:season,episode_number:episode,
      title:String(p.title||'').slice(0,250)
    }}));
  }
  function stopWatchPage(){
    if(!trackedWatchIdentity)return;
    trackedWatchIdentity='';
    document.dispatchEvent(new Event('zorvi:watch-page-closed'));
  }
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
  let guestUnexpectedStateAt=0,lastGuestRepairAt=0,lastGuestDesiredPlaying=null;
  // First-time embedded players sometimes emit no ready/status message until after
  // playback begins. Do not deadlock guest Play on that same readiness signal.
  // A few bounded startup attempts are allowed ONLY until playback is confirmed.
  let guestStartFirstAt=0,guestStartLastAt=0,guestStartTries=0,guestStartNotice=false;
  function resetGuestStart(){guestStartFirstAt=0;guestStartLastAt=0;guestStartTries=0;guestStartNotice=false;}
  function sentGuestStart(now){if(!guestStartFirstAt)guestStartFirstAt=now;guestStartLastAt=now;guestStartTries++;}
  let lastSentProgress=0,lastSeekCommand=0,lastSeekTarget=NaN,lastControlCommand=0,lastNativeRestore=false;
  let browserBlocked=false, playInFlight=false, applyAttempt=0, suppressNativeEvents=0;
  let hostRequest=null,hostCommandAt=0,localCinema=false,cinemaOptOut=false,lastSharedCinema=false;
  let pendingHostStart=null,pendingHostStartTimeout=null;
  // Embedded episode players may become controllable only after their actual
  // media has loaded. The host's first Play must survive that delay.
  let lastHostPlayPressedAt=0,lastHostRearmAt=0;
  let lastGuestMediaReadyKickAt=0;
  // TV episodes need a separate PREPARING state. The shared playhead must not
  // advance while the host iframe is still black at 0:00.
  let episodeFailureAt=0,episodeFailureSource='',guestEpisodePendingAt=0;
  const episodePreparing = () => room?.media_type==='tv' && Boolean(room?.play_requested);
  function episodePlayerFailed(reason){
    if(!room||room.media_type!=='tv')return;
    const message=reason||'This episode has not started. Try another server.';
    episodeFailureAt=Date.now();episodeFailureSource=currentSourceKey;reportPlayerStatus('error');
    if(isHost){
      if(pendingHostStart){clearPendingHostStart();sendState('pause',hostPosition());}
      $('partyVideoActions').hidden=false;
      $('enablePartyPlayback').hidden=false;
      $('enablePartyPlayback').textContent='▶ Try episode again';
    }else showPlaybackHelp('▶ Enable episode playback');
    status(message,true);
  }
  const HOST_PLAY_LABEL='▶ Play for everyone';
  function resetHostPlayButton(){
    const button=$('partyHostPlay');if(button){button.disabled=false;button.textContent=HOST_PLAY_LABEL;}
  }
  function clearPendingHostStart(){
    pendingHostStart=null;clearTimeout(pendingHostStartTimeout);pendingHostStartTimeout=null;
    resetHostPlayButton();refreshHostReadiness();
  }
  let polling=null,presence=null,ticker=null,frameStatusTimer=null,roomEvents=null,streamRefreshPending=false;
  let streamConnected=false,lastRoomRefreshAt=0,refreshRetryAt=0;
  let membersSignature='',lastPosterPath=null,lastAppliedCinemaState=null,lastHostOffline=false;
  let roomWasHost=false;
  let localPlayerStatus='loading',lastPostedPlayerStatus='',lastPostedPlayerAt=0,frameOpenedAt=0;
  let playerReportPending=false,pendingPlayerReport='',readyMembers=[],readinessKnown=false;
  const acceptablePlayerStatuses=new Set(['opened','ready','playing']);
  // A loaded iframe alone is only "opened". A provider event is needed for "ready".
  function reportPlayerStatus(next,force=false){
    if(!room||closed||!['loading','opened','ready','playing','needs_tap','error'].includes(next))return;
    localPlayerStatus=next;
    const now=Date.now();
    if(playerReportPending){pendingPlayerReport=next;return;}
    if(!force&&next===lastPostedPlayerStatus&&now-lastPostedPlayerAt<10500)return;
    lastPostedPlayerAt=now;const previous=lastPostedPlayerStatus;lastPostedPlayerStatus=next;
    playerReportPending=true;
    void request(`/api/party/${roomId}/player-status`,{provider_id:room.provider_id,status:next,previous_status:previous},'POST')
      .catch(()=>{lastPostedPlayerStatus='';}).finally(()=>{
        playerReportPending=false;
        const queued=pendingPlayerReport;pendingPlayerReport='';
        if(queued&&queued!==lastPostedPlayerStatus)reportPlayerStatus(queued,true);
      });
  }
  function playerReadyForHost(){
    return true; // A stalled viewer must not disable host playback; readiness is advisory.
  }
  function refreshHostReadiness(){
    const label=$('partyReadiness');if(!label)return;
    if(!isHost){label.hidden=true;return;}
    label.hidden=false;
    const waiting=readyMembers.filter(m=>!acceptablePlayerStatuses.has(m.player_status||'loading'));
    const available=readyMembers.length-waiting.length;
    if(!readinessKnown){label.textContent='Checking viewers…';}
    else if(!readyMembers.length){label.textContent='No guests waiting · Ready to start';}
    else if(waiting.length){
      const names=waiting.map(m=>'@'+m.username).slice(0,2).join(', ');
      const needsTap=waiting.some(m=>m.player_status==='needs_tap');
      label.textContent=`${available}/${readyMembers.length} viewers loaded · ${names} ${needsTap?'may need to start their player':'still loading'}`;
    }else if(readyMembers.some(m=>m.player_status==='opened')){
      label.textContent=`${available}/${readyMembers.length} players opened · Checking video readiness`;
    }else{
      label.textContent=`${available}/${readyMembers.length} viewers ready · You can press Play`;
    }
    const play=$('partyHostPlay');
    if(play&&!pendingHostStart){play.disabled=!supportsControl(room)||closed;
      play.title=play.disabled?'This source does not support shared playback controls':
        readyMembers.some(m=>m.player_status==='opened')?'Player opened; video readiness is not yet confirmed':'';}
    refreshQuickControls();
  }
  let slowConnectionTimer=null;
  function showPending(button,pendingLabel){
    const original=button.textContent;
    button.disabled=true;
    button.textContent=pendingLabel;
    slowConnectionTimer=setTimeout(()=>status('The server is taking longer than usual to respond. Your connection or Render may be slow.'),3500);
    return ()=>{clearTimeout(slowConnectionTimer);slowConnectionTimer=null;button.textContent=original;button.disabled=false;};
  }
  function showPlaybackHelp(message){
    if(isHost)return;
    $('partyVideoActions').hidden=false;
    $('enablePartyPlayback').hidden=false;
    $('enablePartyPlayback').textContent=message||'▶ Start my video';
  }
  const supportsControl = p => p?.source_kind==='video'||['documented','experimental'].includes(p?.sync_capability);
  function estimatedFrameTime(){
    if(!Number.isFinite(reportedTime))return NaN;
    const age=Date.now()-lastTimeSampleAt;
    if(age<0||age>GUEST_SAMPLE_MAX_AGE_MS)return NaN;
    return reportedTime+(reportedPlaying===true?age/1000:0);
  }
  function isExplicitHostTransition(previous,next,sourceChanged){
    if(sourceChanged||!previous)return true;
    // The backend increments control_version ONLY for deliberate host commands.
    // Routine progress reports must never be mistaken for a new seek or play.
    if(Number.isFinite(Number(next.control_version)) && Number.isFinite(Number(previous.control_version)))
      return Number(next.control_version)!==Number(previous.control_version);
    // Compatibility with an older backend during a rolling deployment.
    return Boolean(previous.is_playing)!==Boolean(next.is_playing);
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
    setText('partyClock',toClock(isHost&&video?video.currentTime:isHost&&Number.isFinite(reportedTime)?reportedTime:sharedTime())+
      (video&&Number.isFinite(video.duration)?' / '+toClock(video.duration):''));
    setText('syncRole',isHost?'HOST':'WATCH TOGETHER');
    // The room's desired state can be PLAYING while a TV episode is still
    // initializing or blocked by a provider check. Do not claim it is playing.
    const waitingForEmbed=room.is_playing&&room.source_kind==='embed'&&isFrameControlled()&&reportedPlaying!==true;
    setText('syncState',episodePreparing()||Boolean(isHost&&pendingHostStart&&room.media_type==='tv')?'● Starting…':!room.is_playing?'❚❚ Paused':waitingForEmbed?'● Starting…':'● Playing');
    $('syncState').classList.toggle('playing',room.is_playing&&!waitingForEmbed);
    // Raw provider messages, measured drift, iframe telemetry, and API details
    // are intentionally never surfaced in the customer-facing movie screen.
  }
  function removePlayer(){
    clearPendingHostStart();
    if(frame){frame.src='about:blank';frame.remove();}
    if(video){suppressNativeEvents=Date.now()+5000;video.pause();video.remove();}
    frame=null;video=null;frameReady=false;iframeOrigin='';reportedTime=NaN;reportedPlaying=null;lastTelemetryAt=0;lastTimeSampleAt=0;playerReady=false;driftStartedAt=0;nativeDriftStartedAt=0;lastNativeGuestSeekAt=0;
    lastHostPlayPressedAt=0;lastHostRearmAt=0;lastGuestMediaReadyKickAt=0;
    guestEpisodePendingAt=0;episodeFailureAt=0;episodeFailureSource='';
    localPlayerStatus='loading';lastPostedPlayerStatus='';lastPostedPlayerAt=0;frameOpenedAt=0;
    lastAppliedVersion=-1;lastNativeRestore=false;lastSeekCommand=0;lastSeekTarget=NaN;lastControlCommand=0;guestUnexpectedStateAt=0;lastGuestRepairAt=0;lastGuestDesiredPlaying=null;resetGuestStart();browserBlocked=false;hostRequest=null;hostCommandAt=0;
    $('enablePartyPlayback').hidden=true;
    $('partyVideoActions').hidden=true;
    $('partyEmbedControls').hidden=true;
    refreshQuickControls();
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
      const choices={getStatus:'getCurrentTime',getDuration:'getDuration',play:'play',pause:'pause',seek:'seek',mute:'setMuted',unmute:'setMuted'};
      if(!choices[command])return false;
      const args=command==='seek'?[Math.max(0,Math.round(Number(time)*10)/10)]:command==='mute'?[true]:command==='unmute'?[false]:[];
      try{
        frame.contentWindow?.postMessage({type:'cinesrc:command',command:choices[command],args},iframeOrigin);
        if(command==='getStatus')frame.contentWindow?.postMessage({type:'cinesrc:command',command:'getPaused',args:[]},iframeOrigin);
        return true;
      }catch(_){return false;}
    }
    if(room.provider_id==='vidsrcsh'){
      if(!['play','pause','seek','mute','unmute'].includes(command))return false;
      const action=command==='seek'?'seek'+Math.max(0,Math.round(Number(time)||0)):command;
      try{frame.contentWindow?.postMessage({player:true,action},iframeOrigin);return true;}catch(_){return false;}
    }
    // Legacy experimental VidFast path is retained only for pre-existing rooms.
    const message=command==='seek'?{command:'seek',time:Math.max(0,Math.round(Number(time)*10)/10)}:{command};
    try{frame.contentWindow?.postMessage(message,iframeOrigin);return true;}catch(_){return false;}
  }
  function sendState(action,seconds){
    if(!isHost||closed||!room||!['play','pause','seek','sync','resync','prepare'].includes(action))return;
    if(!Number.isFinite(seconds)||seconds<0||seconds>86400)return;
    const at=Date.now();
    if(action==='sync'&&at-lastSentProgress<4500)return;
    if(action==='sync')lastSentProgress=at;
    // Serialized writes keep delayed progress reports from overtaking a host pause.
    const source=currentSourceKey,provider=room.provider_id;
    const playing=video?!video.paused:reportedPlaying===null?Boolean(room.is_playing):reportedPlaying;
    sendQueue=sendQueue.catch(()=>{}).then(()=>{
      if(closed||!isHost||source!==currentSourceKey||room?.provider_id!==provider)return;
      return request(`/api/party/${roomId}/state`,{
      action,position_seconds:Math.round(seconds*10)/10,
      provider_id:provider,...(action==='resync'?{is_playing:playing}:{})
    },'POST');}).then(()=>{if(action!=='sync')void refresh(true);}).catch(e=>status('Could not share playback state: '+e.message,true));
  }
  function hostPosition(){
    if(video)return video.currentTime;
    // Use the iframe's current estimated playhead instead of its last stale sample.
    const estimated=estimatedFrameTime();
    return Number.isFinite(estimated)?estimated:Number.isFinite(reportedTime)?reportedTime:sharedTime();
  }
  // Unlike the guest, the original host implementation never reconciled its own
  // embedded player after sending a room action. Retry its command while waiting
  // for actual player telemetry, but never override manual controls indefinitely.
  function reconcileHost(force=false){
    if(!isHost||!hostRequest||!room||closed)return;
    const wanted=hostRequest,now=Date.now();
    if(now-wanted.createdAt>10000){hostRequest=null;status('If the movie did not respond, try Play inside the movie.',true);return;}
    if(wanted.provider!==room.provider_id){hostRequest=null;return;}
    const timeOk=Number.isFinite(reportedTime)&&Math.abs(reportedTime-wanted.time)<2.25;
    const playOk=wanted.action==='seek'||(wanted.action==='play'?reportedPlaying===true:reportedPlaying===false);
    if(playOk&&(wanted.action!=='seek'||timeOk)){
      hostRequest=null;status(wanted.action==='pause'?'Paused for everyone.':'Updated for everyone.');return;
    }
    if(!frame||!frameReady||!playerReady||!isFrameControlled()||now-hostCommandAt<(force?700:2200))return;
    if(wanted.action==='seek' && !timeOk)
      sendToFrame('seek',wanted.time);
    if(wanted.action!=='seek')sendToFrame(wanted.action);
    hostCommandAt=now;
  }
  function applyCinema(){
    if(!room)return;
    const enabled=Boolean(room.cinema_mode);
    if(enabled!==lastSharedCinema){lastSharedCinema=enabled;cinemaOptOut=false;}
    const effective=localCinema||(enabled&&!cinemaOptOut);
    if(lastAppliedCinemaState!==effective){document.body.classList.toggle('party-cinema',effective);lastAppliedCinemaState=effective;}
    setText('partyCinemaEveryone',enabled?'⛶ End cinema for everyone':'⛶ Cinema for everyone');
    if($('partyCinemaEveryone').getAttribute('aria-pressed')!==String(enabled))$('partyCinemaEveryone').setAttribute('aria-pressed',String(enabled));
  }
  function exitCinema(){
    localCinema=false;if(room?.cinema_mode)cinemaOptOut=true;
    document.body.classList.remove('party-cinema');lastAppliedCinemaState=false;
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
  // One host click should request the same source preparation as the old
  // separate Enable Playback button. We only publish PLAY to the room when
  // the host's embedded player actually reports that it started.
  function attemptPendingHostStart(){
    const intent=pendingHostStart;
    if(!intent||!isHost||closed||!room||intent.source!==currentSourceKey||!frame||!frameReady)return;
    const now=Date.now();
    if(now-intent.lastAttemptAt<1800||intent.attempts>=9)return;
    intent.lastAttemptAt=now;
    if(!playerReady||room?.provider_id==='cinesrcst')sendToFrame('getStatus');
    // Sending the initial seek also initializes players that don't send a
    // playerstatus event until after receiving their first control message.
    // Do not repeatedly seek an already-playing player: that chops its audio.
    const measured=estimatedFrameTime();
    if(intent.attempts===0 && (!Number.isFinite(measured)||Math.abs(measured-intent.time)>2))
      sendToFrame('seek',intent.time);
    sendToFrame('play');
    intent.attempts++;
  }
  function startHostWithOneClick(time){
    if(!playerReadyForHost()){
      refreshHostReadiness();status('Waiting for your friends to load their players.');return;
    }
    if(!frame||!isFrameControlled()){status('This server cannot be played for everyone automatically.',true);return;}
    clearPendingHostStart();
    pendingHostStart={time,source:currentSourceKey,createdAt:Date.now(),lastAttemptAt:0,attempts:0};
    lastHostPlayPressedAt=Date.now();
    const button=$('partyHostPlay');button.textContent='▶ Starting…';button.disabled=true;refreshQuickControls();
    // Publish the room command immediately: do not wait for the host iframe to acknowledge
    // Play before guests even receive a start instruction. Provider response can
    // confirm the local stream later, but is not a precondition for room playback.
    // Movie playback remains unchanged. For TV, share a PREPARE command so
    // guests start initializing immediately, but the shared clock stays at 0:00
    // until the host actually reports playback.
    sendState(room.media_type==='tv'?'prepare':'play',time);
    status(room.media_type==='tv'?'Starting the episode for everyone…':'Playing for everyone…');
    attemptPendingHostStart();
    pendingHostStartTimeout=setTimeout(()=>{
      if(!pendingHostStart)return;
      // A cross-origin movie player's ad or first-click overlay cannot be
      // dismissed by the host website. Never claim a stream started here.
      if(room?.media_type==='tv'){
        episodePlayerFailed('Episode could not start. Try Play inside the video once or choose another server.');
      }else{
        clearPendingHostStart();sendState('pause',hostPosition());
        $('partyVideoActions').hidden=false;
        $('enablePartyPlayback').hidden=false;
        $('enablePartyPlayback').textContent='▶ Try playing again';
        status('Video not started? Complete any player check, or try another server.',true);
      }
    },22000);
  }
  function hostControl(action,seconds){
    if(!isHost||!room||closed)return;
    const time=Math.max(0,Math.min(86400,video&&Number.isFinite(video.duration)?video.duration:86400,Number.isFinite(seconds)?seconds:hostPosition()));
    if(action==='play'){
      if(pendingHostStart)return;
      if(!playerReadyForHost()){
        refreshHostReadiness();status('Waiting for your friends to load their players.');return;
      }
      if(room.source_kind==='video'&&video){
        // A direct-video play is activated by this actual host click.
        const activeVideo=video,source=currentSourceKey;
        void activeVideo.play().then(()=>{if(activeVideo===video&&source===currentSourceKey&&!activeVideo.paused)sendState('play',activeVideo.currentTime);})
          .catch(()=>status('Your browser blocked playback. Press Play on the video to activate it.',true));
        return;
      }
      if(isFrameControlled()){
        // Unlike the old handler, don't refuse a click while the player is
        // still warming up: queue it and retry when the iframe becomes ready.
        startHostWithOneClick(time);return;
      }
      status('This movie server does not support host-controlled Play.',true);return;
    }
    if(action==='pause'){clearPendingHostStart();lastHostPlayPressedAt=0;hostRequest=null;}
    if(room.source_kind==='video'&&video){
      if(action==='seek'){try{video.currentTime=time;}catch(_){status('The video is not ready to jump yet.',true);return;}}
      else if(action==='pause')video.pause();
    }else if(isFrameControlled()){
      if(!frame||!frameReady){
        if(action==='pause'){sendState('pause',time);status('Room paused. The embedded player is still loading.');}
        else status('The video player is still loading. Try the timestamp once the player is ready.',true);
        return;
      }
      if(!sendToFrame(action,time)){status('Could not send the control command to this player.',true);return;}
      hostRequest={action,time,createdAt:Date.now(),provider:room.provider_id};
      hostCommandAt=Date.now();
    }else return;
    sendState(action,time);
    if(room.source_kind==='embed'&&isFrameControlled())
      status(action==='pause'?'Paused for everyone.':'Updated for everyone.');
  }
  // These buttons never scrape or click inside third-party iframes.
  // Only documented player APIs, or our own HTML video, can receive commands.
  function quickControlCapabilities(){
    const native=Boolean(video);
    const remote=Boolean(frame&&frameReady&&isFrameControlled()&&['vidspark','vidscene','cinesrcst','vidsrcsh'].includes(room?.provider_id));
    return {transport:native||remote,mute:native||(remote&&['vidspark','cinesrcst','vidsrcsh'].includes(room.provider_id)),volume:native||(remote&&room.provider_id==='vidspark')};
  }
  function refreshQuickControls(){
    const panel=$('partyQuickControls');if(!panel)return;
    panel.hidden=!room||closed;
    if(panel.hidden)return;
    const support=quickControlCapabilities();
    $('partyQuickHost').hidden=!isHost;
    $('partyQuickAudio').hidden=!support.mute;
    for(const id of ['partyQuickBack','partyQuickForward','partyQuickPause'])$(''+id).disabled=!isHost||!support.transport;
    $('partyQuickPlay').disabled=!isHost||!support.transport||Boolean(pendingHostStart);
    $('partyQuickMute').setAttribute('aria-pressed',String(video?video.muted:$('partyQuickMute').dataset.muted==='1'));
    $('partyQuickVolume').disabled=!support.volume;
    $('partyQuickVolume').hidden=!support.volume;
    const volumeLabel=panel.querySelector('.party-quick-volume-label');if(volumeLabel)volumeLabel.hidden=!support.volume;
    $('partyQuickHint').textContent=support.transport?'':isHost?'Use the playback controls inside this server.':'The host controls this movie.';
    if(video){$('partyQuickVolume').value=String(Math.round(video.volume*100));$('partyQuickMute').textContent=video.muted?'🔇 Unmute':'🔊 Sound';}
  }
  function changeQuickMute(){
    const support=quickControlCapabilities();if(!support.mute)return;
    if(video){video.muted=!video.muted;refreshQuickControls();$('partyMute').textContent=video.muted?'Unmute':'Mute';return;}
    if(room.provider_id==='vidspark'||room.provider_id==='cinesrcst'){
      const nowMuted=$('partyQuickMute').dataset.muted==='1';
      if(sendToFrame(nowMuted?'unmute':'mute')){$('partyQuickMute').dataset.muted=nowMuted?'0':'1';$('partyQuickMute').textContent=nowMuted?'🔊 Sound':'🔇 Unmute';}
    }else if(room.provider_id==='vidsrcsh'){
      // This provider's documented command accepts the mute action.
      const muted=$('partyQuickMute').dataset.muted==='1';
      if(sendToFrame(muted?'unmute':'mute')){$('partyQuickMute').dataset.muted=muted?'0':'1';$('partyQuickMute').textContent=muted?'🔊 Sound':'🔇 Unmute';}
    }
    $('partyMute').textContent=$('partyQuickMute').dataset.muted==='1'?'Unmute':'Mute';
    refreshQuickControls();
  }
  function setupVideo(src){
    if(!/^\/assets\/videos\/[A-Za-z0-9_./-]+\.(?:mp4|webm)$/.test(src)||src.includes('..'))return false;
    video=make('video'); video.src=src;video.playsInline=true;video.preload='auto';video.controls=isHost;
    video.setAttribute('aria-label',isHost?'Host video player':'Host-controlled group video');
    $('videoShell').replaceChildren(video);
    $('partyVideoActions').hidden=false;
    $('partyEmbedControls').hidden=!isHost;
    $('partyMute').disabled=false;
    reportPlayerStatus('loading',true);
    video.addEventListener('loadedmetadata',()=>{
      reportPlayerStatus('ready');
      if(isHost&&!lastNativeRestore&&latest){
        lastNativeRestore=true;suppressNativeEvents=Date.now()+1500;
        try{video.currentTime=sharedTime();}catch(_){}
        if(room.is_playing)sendState('pause',video.currentTime);
      }else if(!isHost)void followNative(true);
    });
    video.addEventListener('playing',()=>{reportPlayerStatus('playing');if(isHost&&Date.now()>suppressNativeEvents)sendState('play',video.currentTime);});
    video.addEventListener('pause',()=>{if(video.readyState>=1)reportPlayerStatus('ready');if(isHost&&Date.now()>suppressNativeEvents)sendState('pause',video.currentTime);});
    video.addEventListener('seeked',()=>{if(isHost&&Date.now()>suppressNativeEvents)sendState('seek',video.currentTime);else if(!isHost)void followNative();});
    video.addEventListener('timeupdate',()=>{if(isHost&&Date.now()>suppressNativeEvents&&room.is_playing)sendState('sync',video.currentTime);});
    video.addEventListener('waiting',()=>{if(isHost&&!video.paused)sendState('pause',video.currentTime);});
    video.addEventListener('ended',()=>{if(isHost)sendState('pause',video.currentTime);});
    video.addEventListener('error',()=>{reportPlayerStatus('error');status('Video file could not load for this room.',true);});
    video.addEventListener('ratechange',()=>{if(video.playbackRate!==1)video.playbackRate=1;});
    video.addEventListener('volumechange',()=>{if(video){refreshQuickControls();$('partyMute').textContent=video.muted?'Unmute':'Mute';}});
    status(isHost?'You control playback for everyone.':'Ready to watch.');
    refreshQuickControls();
    return true;
  }
  function setupFrame(p){
    const url=verifiedEmbed(p);if(!url)return false;
    frame=make('iframe');const attachedFrame=frame;frame.title=`${p.provider_name} watch-party ${p.media_type==='tv'?'episode':'movie'} player`;
    frame.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';frame.allowFullscreen=true;
    frame.referrerPolicy='strict-origin-when-cross-origin';
    iframeOrigin=url.origin;frame.src=url.href;
    reportPlayerStatus('loading',true);
    $('videoShell').replaceChildren(frame);
    $('partyVideoActions').hidden=false;
    $('enablePartyPlayback').hidden=true;
    $('enablePartyPlayback').textContent=isHost?'▶ Retry my player':'▶ Try to start my movie';
    $('partyEmbedControls').hidden=!isHost||!isFrameControlled();
    $('partyMute').disabled=!['vidspark','cinesrcst','vidsrcsh'].includes(p.provider_id);
    $('partyQuickMute').dataset.muted='0';$('partyQuickMute').textContent='Mute';$('partyMute').textContent='Mute';
    attachedFrame.addEventListener('load',()=>{
      if(frame!==attachedFrame)return;
      frameReady=true;frameOpenedAt=Date.now();
      refreshQuickControls();
      // Loading the iframe shell is observable, but is NOT evidence of usable media.
      reportPlayerStatus('opened');
      if(['documented','experimental'].includes(p.sync_capability)){
        if(['vidspark','vidscene','cinesrcst'].includes(p.provider_id)||p.sync_capability==='experimental')sendToFrame('getStatus');
        if(p.provider_id==='cinesrcst')sendToFrame('getDuration');
        if(p.provider_id==='cinesrcst' && latest){
          // New rooms begin at zero; guests joining an active room seek to its clock.
          // This avoids carrying a previous session's player position when the API obeys seek.
          sendToFrame('seek',sharedTime());
        }
        if(isHost&&pendingHostStart)attemptPendingHostStart();
        // If the host already requested PLAY before a slow episode iframe loaded,
        // do not lose that request after the initial startup window.
        else if(isHost&&room.is_playing&&Date.now()-lastHostRearmAt>2500){
          lastHostRearmAt=Date.now();sendToFrame('play');
        }
        if(!isHost){setTimeout(()=>{if(!closed&&frame===attachedFrame)followFrame(true,'initial');},750);}
      }
    });
    // Iframe's load event alone is NOT proof the movie is playable or that playback commands worked.
    status(p.sync_capability==='documented'?
      (p.media_type==='tv'?'Episode player is loading…':'Movie player is loading…'):
      p.sync_capability==='experimental'?(p.media_type==='tv'?'Episode player is loading…':'Movie player is loading…'):
      `Server ready. Use the controls inside the movie.`);
    return true;
  }
  function mountSource(p){
    const key=[p.provider_id,p.source_kind,p.source_url].join('|');
    if(key===currentSourceKey)return;
    removePlayer();currentSourceKey=key;
    let okay=false;
    if(p.source_kind==='video'&&p.source_url)okay=setupVideo(p.source_url);
    else if(p.source_kind==='embed'&&p.source_url)okay=setupFrame(p);
    refreshQuickControls();
    if(!okay){
      reportPlayerStatus('error');
      $('videoShell').replaceChildren(make('div','video-none','This server has no usable media source for the selected title.'));
      status('Host: select another server to start the party.',true);
    }
    $('partyProviderNote').hidden=supportsControl(p);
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
      if(action==='error'&&room.media_type==='tv'){episodePlayerFailed('This episode could not load on VidSpark. Choose another server.');return;}
      if(action==='playerstatus')reportedPlaying=typeof root.paused==='boolean'?!root.paused:reportedPlaying;
      playerReady=true;
    }else if(room?.provider_id==='vidscene'){
      if(root.type!=='VIDSCENE_PLAYER_EVENT' || !root.data || typeof root.data!=='object' ||
        typeof root.data.event!=='string')return;
      payload=root.data;
      action=payload.event.toLowerCase();rawTime=payload.currentTime;
      if(typeof payload.paused==='boolean')reportedPlaying=!payload.paused;
      if(['loadedmetadata','status','timeupdate','play','pause','seeked','sourcechange'].includes(action))playerReady=true;
      if(action==='error'){
        if(room.media_type==='tv')episodePlayerFailed('Episode unavailable on VidScene. Choose another server.');
        else status('VidScene player could not load. Try another server.',true);
        return;
      }
    }else if(room?.provider_id==='cinesrcst'){
      if(typeof root.type!=='string'||!root.type.startsWith('cinesrc:'))return;
      action=root.type.slice(8).toLowerCase();
      if(action==='error'){
        if(room.media_type==='tv')episodePlayerFailed('CineSrc could not load this episode. Choose another server.');
        else status('CineSrc could not load this video. Try another server.',true);
        return;
      }
      if(['ready','loadedmetadata','timeupdate','play','pause','playing','seeked'].includes(action))playerReady=true;
      if(action==='response'){
        if(root.command==='getCurrentTime'){rawTime=root.result;playerReady=true;}
        else if(root.command==='getDuration'&&Number(root.result)>0)playerReady=true;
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
    // Provider-originated events distinguish usable players from a loaded iframe shell.
    // A mere "pause" on page load is not enough; playerstatus must include a real duration.
    const duration=Number(payload?.duration??root?.duration);
    const mediaConfirmed=['ready','loadedmetadata','timeupdate','playing','play','seeked'].includes(action)||
      (action==='playerstatus'&&Number.isFinite(duration)&&duration>0)||
      (room.provider_id==='cinesrcst'&&action==='response'&&root.command==='getDuration'&&Number(root.result)>0);
    if(mediaConfirmed&&localPlayerStatus!=='playing')reportPlayerStatus('ready');
    if(['play','playing'].includes(action)){
      reportPlayerStatus('playing');
      if(browserBlocked&&room.provider_id==='cinesrcst'&&!isHost){
        $('partyVideoActions').hidden=false;$('partyMute').textContent='Unmute';
        status('Playback started muted. Tap Unmute for sound.');
      }
    }
    if(['pause','paused','ended','completed'].includes(action)){
      reportedPlaying=false;
      if(playerReady&&localPlayerStatus==='playing')reportPlayerStatus('ready');
    }
    // A user-initiated seek inside a guest iframe is never authoritative.
    // Return to the host immediately, subject to a short anti-loop safeguard.
    if(!isHost&&['seeked','seeking'].includes(action)&&Number.isFinite(reportedTime)&&latest&&
       Math.abs(reportedTime-sharedTime())>2 && Date.now()-lastSeekCommand>1800){
      const position=sharedTime();
      if(sendToFrame('seek',position)){lastSeekCommand=Date.now();lastSeekTarget=position;}
    }
    lastTelemetryAt=Date.now();
    if(!isHost&&playerReady&&!wasReady)followFrame(true,'initial');
    // The FIRST host Play must align + start each guest automatically, without
    // requiring a separate Sync press. All supported embeds can discard commands
    // before their inner media player is ready. Replay a seek + Play after actual
    // readiness, even if the guest already received the initial room command.
    // Never send PAUSE here while a TV episode's preparation is in progress.
    if(!isHost&&latest&&(room.media_type==='tv'||room.provider_id==='cinesrcst')&&room.host_online&&(room.is_playing||episodePreparing())&&
       reportedPlaying!==true && playerReady &&
       (action==='loadedmetadata'||action==='ready'||(!wasReady&&playerReady))&&
       Date.now()-lastGuestMediaReadyKickAt>1200){
      lastGuestMediaReadyKickAt=Date.now();
      const target=sharedTime();
      if(sendToFrame('seek',target)){lastSeekCommand=Date.now();lastSeekTarget=target;}
      if(sendToFrame('play')){lastControlCommand=Date.now();sentGuestStart(Date.now());}
    }
    if(isHost&&room?.is_playing&&['ready','loadedmetadata'].includes(action)&&!pendingHostStart&&
       Date.now()-lastHostPlayPressedAt<45000&&Date.now()-lastHostRearmAt>1800){
      lastHostRearmAt=Date.now();sendToFrame('play');
    }
    if(isHost&&pendingHostStart&&playerReady&&reportedPlaying!==true&&
       (action==='loadedmetadata'||(!wasReady&&playerReady))){
      // First seek may have reached the outer iframe before its video existed.
      // Repeat the seek and Play once media readiness is observed.
      const intent=pendingHostStart;
      if(!intent.lastMediaReadyKickAt||Date.now()-intent.lastMediaReadyKickAt>1600){
        intent.lastMediaReadyKickAt=Date.now();
        sendToFrame('seek',intent.time);
        sendToFrame('play');
      }
    }
    if(isHost&&pendingHostStart){
      if(reportedPlaying===true&&(['playing','play'].includes(action)||(action==='playerstatus'&&root.paused===false)||(room?.provider_id==='cinesrcst'&&action==='response'&&root.command==='getPaused'&&root.result===false))){
        const startedAt=Number.isFinite(reportedTime)?reportedTime:pendingHostStart.time;
        clearPendingHostStart();$('enablePartyPlayback').hidden=true;
        status('Playing for everyone.');
        sendState('play',startedAt);
        syncLabel();return;
      }
      // A readiness/status reply is the right time to try a previously
      // queued Play click, not to silently discard the user's intent.
      if(playerReady)attemptPendingHostStart();
    }
    if(isHost&&hostRequest)reconcileHost();
    if(isHost){
      // A paused initial iframe (especially TV) can emit PAUSE immediately after
      // a host Play click. That stale event must not cancel the shared Play state.
      if(['pause','paused'].includes(action)&&
         (Boolean(pendingHostStart)||Date.now()-lastHostPlayPressedAt<23000))return;
      if(!Number.isFinite(reportedTime))return;
      // A stale pause/play callback can otherwise undo a new host button press.
      if(hostRequest&&Date.now()-hostRequest.createdAt<10000 &&
        ((hostRequest.action==='play'&&['pause','paused'].includes(action))||
         (hostRequest.action==='pause'&&['play','playing'].includes(action))))return;
      if(['play','playing'].includes(action))sendState('play',reportedTime);
      else if(['pause','paused','ended','completed'].includes(action))sendState('pause',reportedTime);
      else if(['seek','seeked'].includes(action))sendState('seek',reportedTime);
      else if(['timeupdate','progress'].includes(action)&&room.is_playing)sendState('sync',reportedTime);
    }else if(reportedPlaying===true){
      // Confirmed movie playback: stop startup retries immediately. Host commands
      // after this point use the normal low-frequency sync path.
      resetGuestStart();$('enablePartyPlayback').hidden=true;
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
      catch(_){browserBlocked=true;showPlaybackHelp('▶ Start my video');status('Tap Start my video once to join playback.');}
      finally{playInFlight=false;}
    }
  }
  function followFrame(force=false,action=''){
    if(isHost||!frame||!frameReady||!isFrameControlled()||!latest||closed)return;
    // Sending a command does not require a playerstatus event. Some embeds only
    // start returning telemetry *after* the first Play — waiting for ready here
    // meant the guest never got the host's initial Play on mobile.
    const at=Date.now(),target=sharedTime(),estimate=estimatedFrameTime();
    const drift=Number.isFinite(estimate)?Math.abs(target-estimate):NaN;
    const desired=Boolean((room.is_playing||episodePreparing())&&room.host_online);
    const freshTelemetry=at-lastTelemetryAt<14000;
    const explicitStart=force&&room?.media_type==='tv'&&(action==='play'||action==='prepare');
    const explicitSeek=force&&(action==='seek'||action==='initial'||explicitStart);
    if(explicitSeek){
      driftStartedAt=0;
      const needSeek=action==='seek'||explicitStart||!Number.isFinite(drift)||drift>2;
      // An initial seek sent to an iframe before its own API has initialized
      // might disappear. Re-issue it only when the player actually reports ready.
      if(needSeek && (playerReady||action==='seek'||explicitStart||(action==='initial'&&room.media_type==='tv')) && (action==='seek'||explicitStart||at-lastSeekCommand>=2200)){
        if(sendToFrame('seek',target)){lastSeekCommand=at;lastSeekTarget=target;}
      }
    }else if(freshTelemetry&&Number.isFinite(drift)&&drift>3.5&&(reportedPlaying===true||!desired)){
      if(!driftStartedAt)driftStartedAt=at;
      // Large independent seeks revert within ~1 second; smaller natural drift
      // is corrected more gently to avoid buffering/repeated seek loops.
      const sustained=drift>12?1100:3500;
      if(at-driftStartedAt>sustained && at-lastSeekCommand>4500){
        if(sendToFrame('seek',target)){lastSeekCommand=at;lastSeekTarget=target;driftStartedAt=0;}
      }
    }else driftStartedAt=0;
    if(lastGuestDesiredPlaying!==desired){
      lastGuestDesiredPlaying=desired;guestUnexpectedStateAt=0;resetGuestStart();
      if(sendToFrame(desired?'play':'pause')){
        lastControlCommand=at;
        if(desired)sentGuestStart(at);
      }
      return;
    }
    if(force&&(action==='play'||action==='pause')){
      if(sendToFrame(desired?'play':'pause')){
        lastControlCommand=at;
        if(desired){resetGuestStart();sentGuestStart(at);}
        else resetGuestStart();
      }
      guestUnexpectedStateAt=0;
      return;
    }
    // A bounded initial warmup: never keep calling Play every 5 seconds.
    // Once the player reports 'playing', all startup retries stop.
    if(desired&&guestStartTries>0&&reportedPlaying!==true){
      // On CineSrc, try an explicitly supported muted start once if audible autoplay
      // was rejected. This may work under browser policy, but cannot be guaranteed.
      if(room.provider_id==='cinesrcst'&&guestStartTries===2&&at-guestStartLastAt>=2000&&!browserBlocked){
        if(sendToFrame('mute')){$('partyQuickMute').dataset.muted='1';$('partyQuickMute').textContent='Unmute';$('partyMute').textContent='Unmute';refreshQuickControls();}browserBlocked=true;
        if(sendToFrame('play')){sentGuestStart(at);lastControlCommand=at;}
      }
      if(guestStartTries<3 && at-guestStartLastAt>=3000 && at-guestStartFirstAt<11000){
        if(sendToFrame('play')){sentGuestStart(at);lastControlCommand=at;}
        return;
      }
      if(guestStartTries>=3 && at-guestStartLastAt>=3000 && !guestStartNotice){
        guestStartNotice=true;
        reportPlayerStatus('needs_tap');
        showPlaybackHelp(room.media_type==='tv'?'▶ Enable episode playback':'▶ Enable playback');
        status('Tap Play inside the video once if your player is still waiting.',true);
      }
    }
    if(episodePreparing()&&reportedPlaying!==true){
      if(!guestEpisodePendingAt)guestEpisodePendingAt=at;
      if(at-guestEpisodePendingAt>12500&&!guestStartNotice){
        guestStartNotice=true;
        reportPlayerStatus('needs_tap');
        showPlaybackHelp('▶ Enable episode playback');
        status('Episode not playing? Tap Play inside the video once or ask the host to switch servers.');
      }
    }else guestEpisodePendingAt=0;
    if(!freshTelemetry||reportedPlaying===null||reportedPlaying===desired){guestUnexpectedStateAt=0;return;}
    if(!guestUnexpectedStateAt)guestUnexpectedStateAt=at;
    // Repair a confirmed prolonged wrong state, not a short ad/buffer pause.
    if(at-guestUnexpectedStateAt>=12000 && at-lastGuestRepairAt>=30000){
      if(sendToFrame(desired?'play':'pause')){
        lastGuestRepairAt=at;lastControlCommand=at;guestUnexpectedStateAt=0;
      }
    }
  }
  function updateMembers(list){
    const members=list||[];
    // Presence changes matter; identical member data does not need a DOM rebuild.
    readyMembers=members.filter(m=>m.online&&!m.simulated&&m.role==='joined');
    readinessKnown=true;
    refreshHostReadiness();
    refreshQuickControls();
    const signature=JSON.stringify(members.map(m=>[m.id,m.username,m.role,Boolean(m.online),Boolean(m.simulated),Boolean(m.guest),m.player_status]));
    if(signature===membersSignature)return;
    membersSignature=signature;
    const root=$('partyPeople');const fragment=document.createDocumentFragment();
    for(const m of members){
      const row=make('div','person');const avatar=make('div','avatar',(m.username||'?').charAt(0).toUpperCase());
      const info=make('div','person-copy');
      const label=m.simulated?(m.role==='joined'?'Test bot · Joined (simulated)':'Test bot · Joining…'):
        m.role==='host'?'Host · '+(m.online?'Online':'Away'):
        m.role==='joined'?(m.online?(m.player_status==='playing'?'Watching':m.player_status==='ready'?'Ready':m.player_status==='opened'?'Player opened':m.player_status==='needs_tap'?'Needs a tap':m.player_status==='error'?'Player error':'Loading player…'):'Away'):m.role==='pending'?'Invited':'Left';
      info.append(make('div','person-name',(m.guest?'':'@')+(m.username||'Friend')+(m.guest?' · Guest':'')),make('div','muted small',label));row.append(avatar,info);fragment.append(row);
    }
    root.replaceChildren(fragment);
    setText('memberCount',`${members.filter(m=>m.role==='joined'||m.role==='host').length} / 8 MEMBERS`);
  }
  function showHostLeft(){
    const show=Boolean(room&&!isHost&&!room.host_online);
    $('partyHostLeft').hidden=!show;
    $('partyTakeHost').hidden=viewerIsGuest;
    if(viewerIsGuest)setText('partyHostLeftDescription','The host has left and the movie is paused. You can leave the room.');
    document.body.classList.toggle('party-host-away',show);
    if(show){
      document.body.classList.remove('party-host');
      if(video&&!video.paused)video.pause();
      if(frame&&frameReady&&lastHostOffline!==show)sendToFrame('pause');
    }
    lastHostOffline=show;
  }
  let guideRole=null;
  function hideGuide(){
    const guide=$('partyGuide');if(guide.hidden)return;
    guide.hidden=true;document.body.classList.remove('party-guide-open');
    $('partyHelp').focus({preventScroll:true});
  }
  function showGuide(role,firstVisit=false){
    if(closed)return;
    const title=role==='host'?'You control the movie':'Watch movies together';
    const lines=role==='host' ? [
      'Invite your friends to the room.',
      'Press Play for everyone to start the movie.',
      'Use Pause or Match everyone to my time when needed.'
    ]:[
      'The host starts, pauses, and changes the movie time.',
      'Your movie follows the host automatically.',
      'If the movie asks you to, tap Play inside it once.'
    ];
    setText('partyGuideTitle',title);
    setText('partyGuideIntro',role==='host'?'Everyone in this room watches together.':'You are watching with your friends.');
    const list=$('partyGuideSteps');list.replaceChildren(...lines.map(line=>make('li','',line)));
    setText('partyGuideHint',role==='host'?'New rooms always start at the beginning.':'You can leave whenever you want.');
    $('partyGuide').hidden=false;document.body.classList.add('party-guide-open');
    $('partyGuideClose').focus({preventScroll:true});
    if(firstVisit){try{sessionStorage.setItem(`zorvi-guide-${roomId}-${role}`,'seen');}catch(_){}}
  }
  function checkFirstGuide(){
    const role=isHost?'host':'guest';if(guideRole===role)return;guideRole=role;
    try{if(sessionStorage.getItem(`zorvi-guide-${roomId}-${role}`)==='seen')return;}catch(_){}
    showGuide(role,true);
  }
  function updateRoom(data,requestAt){
    const p=data.party;if(!p||Number(p.state_version)<lastVersion)return;
    const previousProvider=room?.provider_id;
    const previousRoom=room;
    lastVersion=Number(p.state_version);room=p;isHost=Boolean(data.viewer?.host);viewerIsGuest=Boolean(data.viewer?.guest);
    if(!viewerIsGuest)reportWatchPage(p);
    document.body.classList.toggle('party-visitor',viewerIsGuest);
    document.body.classList.toggle('party-host',isHost);
    refreshQuickControls();
    if(isHost&&!roomWasHost){
      roomWasHost=true;
      $('partyVideoActions').hidden=true;
      if(video){video.controls=true;video.setAttribute('aria-label','Host video player');}
      if(frame&&isFrameControlled())$('partyEmbedControls').hidden=false;
      void populateFriends().catch(()=>{});
    }
    if(!isHost){roomWasHost=false;if(video)video.controls=false;}
    $('partyEmbedControls').hidden=!isHost||!supportsControl(p);
    const elapsed=Math.min(1800,Math.max(0,performance.now()-requestAt));
    latest={party:p,seconds:Number(p.position_seconds)+(p.is_playing?Math.max(0,(Number(data.server_now)+elapsed/2-Number(p.state_at))/1000):0),arrived:performance.now()};
    setText('partyTitle',p.title);
    setText('partyHost','Hosted by @'+p.host_username);
    setText('partyMediaType',p.media_type==='movie'?'FEATURE FILM':`TV SERIES · S${p.season_number} E${p.episode_number}`);
    setText('partyDescription',`Watch together · ${p.provider_name} · ${isHost?'you control the room':'following the host'}`);
    const posterPath=/^\/[A-Za-z0-9_.-]+$/.test(p.poster_path||'')?p.poster_path:'';
    if(posterPath!==lastPosterPath){
      const poster=$('partyPoster');
      if(posterPath){poster.src='https://image.tmdb.org/t/p/w342'+posterPath;poster.hidden=false;}
      else {poster.removeAttribute('src');poster.hidden=true;}
      lastPosterPath=posterPath;
    }
    const titleUrl=(p.media_type==='movie'?'/movie/':'/series/')+p.media_id;
    if($('originalTitle').getAttribute('href')!==titleUrl)$('originalTitle').setAttribute('href',titleUrl);
    if($('partyHostTools').hidden===isHost)$('partyHostTools').hidden=!isHost;
    $('partyResync').hidden=!isHost||!supportsControl(p);
    if($('invitePanel').hidden===isHost)$('invitePanel').hidden=!isHost;
    $('partySharePanel').hidden=!isHost;
    $('partyGuestLinkEnabled').checked=Boolean(isHost&&p.guest_access_enabled);
    $('partyCopyGuestLink').disabled=!Boolean(isHost&&p.guest_access_enabled);
    $('originalTitle').hidden=viewerIsGuest;
    // Do not override a dropdown the host is actively touching when a poll arrives.
    if(isHost && document.activeElement!==$('partyServerSelect') && $('partyServerSelect').value!==p.provider_id)$('partyServerSelect').value=p.provider_id;
    updateMembers(data.members);
    checkFirstGuide();
    showHostLeft();
    applyCinema();
    const newSource=[p.provider_id,p.source_kind,p.source_url].join('|')!==currentSourceKey;
    mountSource(p);
    if(!newSource&&Date.now()-lastPostedPlayerAt>10000)reportPlayerStatus(localPlayerStatus,true);
    if(!isHost&&supportsControl(p)){
      const hostCommand=isExplicitHostTransition(previousRoom,p,newSource);
      if(video)void followNative(hostCommand);
      if(frame)followFrame(hostCommand,hostCommand?(newSource||!previousRoom?'initial':p.control_action||''): '');
    }
    if(previousProvider&&previousProvider!==p.provider_id)status(`${p.provider_name} selected by host. Loading the same server for everyone.`);
    syncLabel();
  }
  async function refresh(force=false){
    if(closed||Date.now()<refreshRetryAt||(!force&&document.visibilityState!=='visible'))return;
    if(!force&&streamConnected&&Date.now()-lastRoomRefreshAt<5000)return;
    if(busy){if(force)streamRefreshPending=true;return;}
    busy=true;const started=performance.now();
    try{const data=await request(`/api/party/${roomId}`);if(!closed){updateRoom(data,started);lastRoomRefreshAt=Date.now();}}
    catch(e){if(closed)return;status(e.message,true);if(e.status===429){refreshRetryAt=Date.now()+e.retryAfter*1000;}else if(e.status===404||e.status===401){closed=true;closeTimers();}}
    finally{busy=false;
      if(streamRefreshPending&&!closed){streamRefreshPending=false;queueMicrotask(()=>void refresh(true));}
    }
  }
  function openRoomEvents(){
    if(!('EventSource' in window)||roomEvents||closed)return;
    const stream=new EventSource(`/api/party/${roomId}/events`);
    roomEvents=stream;
    stream.addEventListener('open',()=>{streamConnected=true;void refresh(true);});
    stream.addEventListener('error',()=>{streamConnected=false;});
    stream.addEventListener('room-update',()=>{
      if(closed||document.visibilityState!=='visible')return;
      // Server notifications bypass the normal polling interval. If a request
      // is already running, schedule a follow-up so the command isn't missed.
      if(busy){streamRefreshPending=true;return;}
      void refresh(true);
    });
    // Native EventSource auto-reconnects. The 1.5s polling remains a fallback.
  }
  // Host navigation should release the controls without ending the entire room.
  // A real End room action still closes it for all participants.
  function markHostAway(){
    if(closed||!isHost||!room)return;
    const url=`/api/party/${roomId}/host-away`;
    try{
      if(navigator.sendBeacon){navigator.sendBeacon(url,new Blob(['{}'],{type:'application/json'}));return;}
      void fetch(url,{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},body:'{}'});
    }catch(_){}
  }
  function closeTimers(){stopWatchPage();for(const id of [polling,presence,ticker,frameStatusTimer])clearInterval(id);clearTimeout(slowConnectionTimer);roomEvents?.close();roomEvents=null;streamConnected=false;removePlayer();}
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
      await joinRoom();
      await request(`/api/party/${roomId}/presence`,{},'POST').catch(()=>{});
      for(let attempt=0;attempt<3&&!room&&!closed;attempt++){
        await refresh(true);if(!room&&!closed)await new Promise(resolve=>setTimeout(resolve,800));
      }
      if(!room)return;
      openRoomEvents();
      void populateFriends().catch(()=>inviteStatus('Friends list unavailable. You can still share the guest link.',true));
    }catch(e){$('partyTitle').textContent='Unable to enter watch party';status(e.message,true);return;}
    $('partyHelp').addEventListener('click',()=>showGuide(isHost?'host':'guest'));
    $('partyGuestLinkEnabled').addEventListener('change',async()=>{
      if(!isHost)return;
      const check=$('partyGuestLinkEnabled');const enabled=check.checked;
      check.disabled=true;
      setText('partyShareStatus','Updating guest access…');
      try{
        await request(`/api/party/${roomId}/guest-access`,{enabled},'POST');
        setText('partyShareStatus',enabled?'Guest link enabled. Share it with anyone you want to invite.':'Guest link closed to new visitors.');
        await refresh(true);
      }catch(error){check.checked=!enabled;setText('partyShareStatus',error.message);}
      finally{check.disabled=false;}
    });
    $('partyCopyGuestLink').addEventListener('click',()=>{if(isHost&&room?.guest_access_enabled)void copyRoomLink();});
    $('partyGuideClose').addEventListener('click',hideGuide);
    $('partyGuide').addEventListener('click',event=>{if(event.target===$('partyGuide'))hideGuide();});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('partyGuide').hidden){event.preventDefault();hideGuide();}});
    $('partyServerSelect').addEventListener('change',()=>{if(isHost&&!closed)$('partyApplyServer').click();});
    $('partyApplyServer').addEventListener('click',async()=>{
      if(!isHost||$('partyApplyServer').disabled)return;
      const choice=$('partyServerSelect').value,button=$('partyApplyServer');
      const done=showPending(button,'Switching…');
      $('partyServerSelect').disabled=true;
      status('Changing server for everyone…');
      try{await request(`/api/party/${roomId}/source`,{provider_id:choice},'POST');
        status('Server changed. Ready to play from the beginning.');
        await refresh(true);
      }catch(e){status(e.message,true);$('partyServerSelect').value=room?.provider_id||choice;}
      finally{done();$('partyServerSelect').disabled=false;}
    });
    $('partyQuickPlay')?.addEventListener('click',()=>{if(isHost&&!$('partyQuickPlay').disabled)$('partyHostPlay').click();});
    $('partyQuickPause')?.addEventListener('click',()=>{if(isHost&&!$('partyQuickPause').disabled)$('partyHostPause').click();});
    for(const [id,offset] of [['partyQuickBack',-10],['partyQuickForward',10]]){
      $(id)?.addEventListener('click',()=>{if(isHost&&room&&quickControlCapabilities().transport)hostControl('seek',Math.min(86400,Math.max(0,hostPosition()+offset)));});
    }
    $('partyQuickMute')?.addEventListener('click',changeQuickMute);
    $('partyQuickVolume')?.addEventListener('input',()=>{
      const amount=Math.max(0,Math.min(1,Number($('partyQuickVolume').value)/100));
      if(video){video.volume=amount;video.muted=amount===0;$('partyQuickMute').textContent=video.muted?'🔇 Unmute':'🔊 Sound';}
      else if(room?.provider_id==='vidspark'&&frame&&frameReady&&iframeOrigin){
        // VidSpark's documented setVolume command. Volume never changes the room state.
        frame.contentWindow?.postMessage({action:'setVolume',volume:amount},iframeOrigin);
      }
    });
    $('partyHostPlay').addEventListener('click',()=>hostControl('play'));
    $('partyHostPause').addEventListener('click',()=>hostControl('pause'));
    $('partyHostSeek').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();$('partyHostSeekGo').click();}});
    $('partyHostSeekGo').addEventListener('click',()=>{
      const time=fromClock($('partyHostSeek').value);
      if(!Number.isFinite(time)||time>86400){status('Enter a timestamp such as 42:15.',true);return;}
      hostControl('seek',time);
    });
    $('partyCinemaEveryone').addEventListener('click',async()=>{
      if(!isHost||!room||closed||$('partyCinemaEveryone').disabled)return;
      const button=$('partyCinemaEveryone');const done=showPending(button,'Updating view…');
      try{await request(`/api/party/${roomId}/cinema`,{enabled:!Boolean(room.cinema_mode)},'POST');await refresh(true);}
      catch(e){status('Could not change cinema view: '+e.message,true);}
      finally{done();}
    });
    $('partyCinemaExit').addEventListener('click',exitCinema);
    $('partyTakeHost').addEventListener('click',async()=>{
      if(isHost||closed||room?.host_online)return;
      const button=$('partyTakeHost');button.disabled=true;
      setText('partyHandoverStatus','Making you the host…');
      try{
        await request(`/api/party/${roomId}/take-host`,{},'POST');
        await refresh(true);
        setText('partyHandoverStatus','');
        status('You are now the host. Everyone follows your controls.');
      }catch(e){setText('partyHandoverStatus',e.message);}
      finally{button.disabled=false;}
    });
    $('partyLeaveOffline').addEventListener('click',async()=>{
      await request(`/api/party/${roomId}/leave`,{},'POST').catch(()=>{});
      closed=true;closeTimers();location.assign(viewerIsGuest?'/':'/friends');
    });
    $('partyResync').addEventListener('click',()=>{
      if(!isHost||closed||!room||!supportsControl(room))return;
      // A deliberate, host-only synchronization event, not an ordinary progress
      // snapshot. The backend increments control_version and guests are forced
      // to seek to this position regardless of their normal drift tolerance.
      if(episodePreparing()){status('Start the episode before matching playback times.');return;}
      if(frame)sendToFrame('getStatus');
      const position=Math.max(0,Math.min(86400,hostPosition()));
      sendState('resync',position);
      status('Syncing everyone to the host at '+toClock(position)+'…');
    });
    $('enablePartyPlayback').addEventListener('click',async()=>{
      browserBlocked=false;
      if(video&&isHost){hostControl('play');return;}
      if(video){try{video.currentTime=sharedTime();await video.play();if(!room.is_playing||!room.host_online)video.pause();$('enablePartyPlayback').hidden=true;}catch(_){browserBlocked=true;status('Tap play on the video to allow playback.',true);}}
      else if(frame){
        if(isHost)startHostWithOneClick(hostPosition());
        else{
          resetGuestStart();
          sendToFrame('seek',sharedTime());
          const startNow=Boolean((room.is_playing||episodePreparing())&&room.host_online);
          sendToFrame(startNow?'play':'pause');
          if(startNow)sentGuestStart(Date.now());
          status('Trying to start your video. If it stays paused, tap Play inside the video once.');
        }
      }
    });
    $('partyFullscreen').addEventListener('click',requestLocalFullscreen);
    $('partyMute').addEventListener('click',()=>{
      if(video){changeQuickMute();}
      else if(quickControlCapabilities().mute){changeQuickMute();$('partyMute').textContent=$('partyQuickMute').dataset.muted==='1'?'Unmute':'Mute';}
    });
    $('inviteForm').addEventListener('submit',async event=>{
      event.preventDefault();const selected=$('friendSelect').value,other=selected==='test-bot'?'test-bot':Number(selected);
      try{await request(`/api/party/${roomId}/invite`,{user_id:other},'POST');inviteStatus(other==='test-bot'?'Test bot invited. It joins in a few seconds.':'Invitation sent.');await refresh(true);}
      catch(e){inviteStatus(e.message,true);}
    });
    $('leaveParty').addEventListener('click',async()=>{
      if(isHost&&!confirm('End this party for everyone?'))return;
      const button=$('leaveParty');if(button.disabled)return;button.disabled=true;
      try{await request(`/api/party/${roomId}/leave`,{},'POST');closed=true;closeTimers();location.assign(viewerIsGuest?'/':'/friends');}
      catch(e){status('Could not leave the room: '+e.message,true);button.disabled=false;}
    });
    polling=setInterval(()=>void refresh(),1500);
    presence=setInterval(()=>{if(!closed){void request(`/api/party/${roomId}/presence`,{},'POST').catch(()=>{});reportPlayerStatus(localPlayerStatus,true);}},12000);
    ticker=setInterval(()=>{if(closed||document.visibilityState!=='visible')return;syncLabel();
      if(!isHost&&frame&&frameReady&&frameOpenedAt&&localPlayerStatus==='opened'&&
         Date.now()-frameOpenedAt>9500){
        reportPlayerStatus('needs_tap');
        showPlaybackHelp('▶ Enable playback');
        status('Your player may need one tap inside the video before the host can start.');
      }
      if(isHost&&episodePreparing()&&!pendingHostStart&&reportedPlaying!==true&&Date.now()-Number(room.state_at)>13000&&episodeFailureSource!==currentSourceKey){
        episodePlayerFailed('Episode did not start. Try Play inside the video once or change servers.');
      }if(isHost&&hostRequest)reconcileHost();if(isHost&&pendingHostStart&&Date.now()-pendingHostStart.lastAttemptAt>2400)attemptPendingHostStart();if(!isHost&&room){if(video)void followNative();if(frame)followFrame();}},1000);
    frameStatusTimer=setInterval(()=>{if(closed||document.visibilityState!=='visible'||!frame)return;
      if(Date.now()-lastTelemetryAt<18000)return; // Healthy players do not need a 5-second status interrogation.
      if(['vidspark','vidscene','cinesrcst'].includes(room?.provider_id)||room?.sync_capability==='experimental')sendToFrame('getStatus');
    },15000);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh(true);});
    window.addEventListener('focus',()=>void refresh(true));
    window.addEventListener('pagehide',()=>{markHostAway();closed=true;closeTimers();});
    // A bfcache-restored document retains its old closed controller. Rejoin via
    // a fresh page instead of duplicating handlers or leaving a dead room UI.
    window.addEventListener('pageshow',event=>{if(event.persisted&&closed)location.reload();});
  }
  void boot();
})();
