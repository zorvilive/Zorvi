'use strict';
/* Friends and private watch party screens. No third-party embed control or cross-origin circumvention. */
(() => {
  const $ = id => document.getElementById(id);
  const el = (tag, className, text) => {const x=document.createElement(tag);if(className)x.className=className;if(text!==undefined)x.textContent=String(text);return x;};
  async function api(path, data, method='GET') {
    const r=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:{...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)});
    const j=await r.json().catch(()=>({}));if(r.status===401){location.href='/login';throw new Error('Sign in to use Watch Together.');}
    if(!r.ok)throw new Error(j.error||`Request failed (${r.status})`);return j;
  }
  const notice=(id,message,error=false)=>{const n=$(id);if(n){n.textContent=message;n.classList.toggle('error',error);}};
  const empty=(target,text)=>target.replaceChildren(el('p','empty',text));
  const btn=(name,callback,cls='alt')=>{const b=el('button','btn small '+cls,name);b.type='button';b.addEventListener('click',async()=>{b.disabled=true;try{await callback();}catch(e){alert(e.message);}finally{b.disabled=false;}});return b;};
  function person(username,subtitle,actions){const row=el('div','person'),avatar=el('div','avatar',(username||'?').slice(0,1).toUpperCase()),text=el('div','person-copy');text.append(el('div','person-name',username),el('div','muted small',subtitle));row.append(avatar,text);if(actions?.length){const box=el('div','actions');actions.forEach(a=>box.append(a));row.append(box);}return row;}
  async function friendsPage(){
    let state=null;
    let selectedFriend=null;
    let selectedMovie=null;
    let searchSequence=0;
    let pickerBusy=false;
    const picker=$('moviePicker');
    const pickerStatus=(message,error=false)=>notice('moviePickerStatus',message,error);
    const movieButton=$('moviePickerSend');
    const pickerResults=$('movieSearchResults');
    const movieLabel=$('moviePickerSelected');
    let lastOwnRoom=null;
    $('testFriendToggle').addEventListener('click',async()=>{
      const button=$('testFriendToggle');button.disabled=true;
      try{
        const remove=button.dataset.enabled==='true';
        await api('/api/social/test-friend',remove?undefined:{},remove?'DELETE':'POST');
        notice('testFriendStatus',remove?'Test friend removed.':'Test friend added. Choose Watch together beside @ZorviTestBot.');
        await redraw();
      }catch(e){notice('testFriendStatus',e.message,true);}finally{button.disabled=false;}
    });
    $('previewInvite').addEventListener('click',()=>{
      if(!window.ZorviInvitePreview?.show){notice('testFriendStatus','Invitation preview is unavailable. Refresh the page.',true);return;}
      window.ZorviInvitePreview.show({host:state?.username||'Your username',
        title:lastOwnRoom?.title||'Zorvi movie night',roomId:lastOwnRoom?.id||null});
      notice('testFriendStatus','Previewing the corner popup your guest would see. This preview does not send a real invite.');
    });
    let lastPickerFocus=null;

    function closePicker(){
      if(pickerBusy)return;
      ++searchSequence;
      picker.hidden=true;
      document.body.style.overflow='';
      lastPickerFocus?.focus({preventScroll:true});
    }
    function selectedMovieChanged(){
      movieButton.disabled=!selectedMovie||pickerBusy;
      movieLabel.textContent=selectedMovie?`${selectedMovie.title} · ${selectedMovie.year||'Film'}`:'No film selected yet';
    }
    function usableMovies(raw){
      const seen=new Set();
      return (Array.isArray(raw)?raw:[]).filter(x=>{
        if(!x||!Number.isSafeInteger(Number(x.id))||Number(x.id)<=0||!x.title||x.media_type==='tv'||x.media_type==='person')return false;
        if(seen.has(String(x.id)))return false;
        seen.add(String(x.id));return true;
      }).map(x=>({id:Number(x.id),title:String(x.title).slice(0,160),
        year:String(x.release_date||'').slice(0,4),poster: /^\/[A-Za-z0-9_.-]+$/.test(x.poster_path||'')?x.poster_path:''})).slice(0,24);
    }
    function drawMovies(items){
      pickerResults.replaceChildren();
      if(!items.length){empty(pickerResults,'No matching movies found. Try a different title.');return;}
      for(const movie of items){
        const option=el('button','movie-option');option.type='button';option.setAttribute('aria-pressed',String(selectedMovie?.id===movie.id));
        const art=el('div','movie-art');
        if(movie.poster){
          const img=el('img');img.src=`https://image.tmdb.org/t/p/w342${movie.poster}`;
          img.alt='';img.loading='lazy';img.decoding='async';
          img.addEventListener('error',()=>art.replaceChildren(el('div','movie-placeholder','✦')),{once:true});
          art.append(img);
        }else art.append(el('div','movie-placeholder','✦'));
        const info=el('div','movie-info');info.append(el('strong','',movie.title),el('small','',movie.year||'Movie'));
        option.title=movie.title;option.append(art,info);
        if(selectedMovie?.id===movie.id)option.append(el('span','picked','✓ Selected'));
        option.dataset.movieId=String(movie.id);
        option.addEventListener('click',()=>{
          selectedMovie=movie;
          // Updating only selection state preserves the scroll position and loaded posters.
          for(const card of pickerResults.querySelectorAll('.movie-option')){
            const isSelected=card.dataset.movieId===String(movie.id);
            card.setAttribute('aria-pressed',String(isSelected));
            card.querySelector('.picked')?.remove();
            if(isSelected)card.append(el('span','picked','✓ Selected'));
          }
          selectedMovieChanged();
        });
        pickerResults.append(option);
      }
    }
    async function listMovies(term=''){
      const serial=++searchSequence;
      pickerStatus(term?'Searching movies…':'Finding popular films…');
      pickerResults.replaceChildren(el('p','empty','Loading films…'));
      try{
        const data=await api(term?`/api/search?q=${encodeURIComponent(term)}`:'/api/movies');
        if(serial!==searchSequence||picker.hidden)return;
        const items=usableMovies(data.results);
        if(selectedMovie&&!items.some(x=>x.id===selectedMovie.id))selectedMovie=null;
        drawMovies(items);selectedMovieChanged();
        pickerStatus(items.length?'Choose a film, then send the invitation.':'');
      }catch(e){if(serial!==searchSequence||picker.hidden)return;empty(pickerResults,'Film search is temporarily unavailable.');pickerStatus(e.message,true);}
    }
    function openPicker(friend){
      selectedFriend=friend;selectedMovie=null;
      lastPickerFocus=document.activeElement;
      $('moviePickerSubtitle').textContent=`Pick a film to invite @${friend.username} to watch.`;
      $('movieQuery').value='';pickerStatus('');picker.hidden=false;
      document.body.style.overflow='hidden';selectedMovieChanged();
      $('movieQuery').focus();void listMovies();
    }
    async function sendMovieInvite(){
      if(pickerBusy||!selectedFriend||!selectedMovie)return;
      pickerBusy=true;selectedMovieChanged();
      pickerStatus(`Creating a private movie room for ${selectedMovie.title}…`);
      try{
        const room=await api('/api/party',{media_type:'movie',media_id:selectedMovie.id,season_number:0,episode_number:0},'POST');
        if(!room?.id||!/^[a-f0-9]{32}$/.test(room.id))throw new Error('Could not create the watch room.');
        try{await api(`/api/party/${room.id}/invite`,{user_id:selectedFriend.id},'POST');}
        catch(e){await api(`/api/party/${room.id}/leave`,{},'POST').catch(()=>{});throw e;}
        pickerStatus(`Invitation sent to @${selectedFriend.username}. Opening your room…`);
        location.assign(`/party/${room.id}`);
      }catch(e){pickerStatus(e.message,true);}
      finally{pickerBusy=false;selectedMovieChanged();}
    }
    movieButton.addEventListener('click',()=>void sendMovieInvite());
    $('moviePickerClose').addEventListener('click',closePicker);
    $('moviePickerCancel').addEventListener('click',closePicker);
    picker.addEventListener('click',e=>{if(e.target===picker)closePicker();});
    document.addEventListener('keydown',e=>{
      if(picker.hidden)return;
      if(e.key==='Escape'){e.preventDefault();closePicker();}
      if(e.key==='Tab'){
        const focusables=[...picker.querySelectorAll('button:not([disabled]),input:not([disabled])')].filter(x=>x.getClientRects().length);
        if(!focusables.length)return;
        const first=focusables[0],last=focusables[focusables.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
      }
    });
    $('movieSearchForm').addEventListener('submit',e=>{e.preventDefault();void listMovies($('movieQuery').value.trim());});
    let movieSearchTimer=0;
    $('movieQuery').addEventListener('input',()=>{
      clearTimeout(movieSearchTimer);
      movieSearchTimer=setTimeout(()=>void listMovies($('movieQuery').value.trim()),380);
    });

    const redraw=async()=>{
      const [response,parties]=await Promise.all([api('/api/social/overview'),api('/api/party/mine')]);
      state=response;
      lastOwnRoom=(parties.results||[]).find(x=>x.is_host)||null;
      const adminTest=response.admin_test;
      $('testFriendPanel').hidden=!adminTest;
      if(adminTest){
        const toggle=$('testFriendToggle');toggle.dataset.enabled=String(Boolean(adminTest.enabled));
        toggle.textContent=adminTest.enabled?'Remove test friend':'Add test friend';
      }
      $('setupCard').hidden=Boolean(response.username);
      $('friendsDashboard').hidden=!response.username;
      if(!response.username)return;
      $('myUsername').textContent='@'+response.username;
      const all=response.friends||[],friends=all.filter(x=>x.direction==='friend'),incoming=all.filter(x=>x.direction==='incoming'),outgoing=all.filter(x=>x.direction==='outgoing');
      $('friendsCount').textContent=String(friends.length);
      const list=$('friendsList');list.replaceChildren();if(!friends.length)empty(list,'No friends yet. Send someone a request using their Zorvi username.');
      for(const f of friends)list.append(person('@'+f.username,
        f.test_bot?'ADMIN TEST · Simulated guest, auto-joins rooms':'Ready for your next movie night',[
        btn('Watch together ✦',async()=>openPicker(f),'invite-button'),
        btn('Remove',async()=>{
          if(f.test_bot){await api('/api/social/test-friend',undefined,'DELETE');await redraw();return;}
          if(!confirm(`Remove @${f.username} from friends?`))return;
          await api(`/api/social/friends/${f.id}`,undefined,'DELETE');await redraw();
        },'danger')
      ]));
      const a=$('incomingList');a.replaceChildren();if(!incoming.length)empty(a,'No new friend requests.');
      for(const f of incoming)a.append(person('@'+f.username,'Wants to add you',[
        btn('Accept',async()=>{await api(`/api/social/friend-requests/${f.id}/respond`,{accept:true},'POST');await redraw();},''),
        btn('Decline',async()=>{await api(`/api/social/friend-requests/${f.id}/respond`,{accept:false},'POST');await redraw();})]));
      const o=$('outgoingList');o.replaceChildren();if(!outgoing.length)empty(o,'No pending requests.');
      for(const f of outgoing)o.append(person('@'+f.username,'Awaiting their response'));
      const invitations=$('partyInvites');invitations.replaceChildren();if(!(response.party_invites||[]).length)empty(invitations,'No current movie invitations.');
      for(const invite of response.party_invites||[])invitations.append(person(invite.title,'Invited by @'+invite.host,[
        btn('Join',async()=>{await api(`/api/party/${invite.id}/join`,{},'POST');location.assign(`/party/${invite.id}`);},''),
        btn('Ignore',async()=>{await api(`/api/party/${invite.id}/decline`,{},'POST');await redraw();})]));
      const rooms=$('myParties');rooms.replaceChildren();if(!(parties.results||[]).length)empty(rooms,'No active rooms. Invite a friend from the Friends list.');
      for(const room of parties.results||[])rooms.append(person(room.title,room.is_host?'Your private room':'Hosted by @'+room.host,[
        btn('Open room',async()=>location.assign(`/party/${room.id}`),'') ]));
    };
    $('usernameForm').addEventListener('submit',async e=>{
      e.preventDefault();const button=$('usernameForm').querySelector('button');button.disabled=true;
      try{const name=$('usernameInput').value.trim();await api('/api/social/username',{username:name},'PUT');notice('usernameStatus','Username saved. Welcome to Zorvi Friends.');await redraw();}
      catch(x){notice('usernameStatus',x.message,true);}finally{button.disabled=false;}
    });
    $('friendForm').addEventListener('submit',async e=>{
      e.preventDefault();const input=$('friendInput'),button=$('friendForm').querySelector('button');button.disabled=true;
      try{await api('/api/social/friend-requests',{username:input.value.trim()},'POST');input.value='';notice('friendStatus','Friend request sent.');await redraw();}
      catch(x){notice('friendStatus',x.message,true);}finally{button.disabled=false;}
    });
    try{await redraw();}catch(e){notice('usernameStatus',e.message,true);}
    let refreshing=false;
    setInterval(async()=>{
      if(document.visibilityState!=='visible'||refreshing||!picker.hidden)return;
      refreshing=true;try{await redraw();}catch(_){}finally{refreshing=false;}
    },20000);
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible'&&picker.hidden)void redraw().catch(()=>{});
    });
  }
  async function partyPage(){
    const roomId=/^\/party\/([a-f0-9]{32})$/.exec(location.pathname)?.[1];
    if(!roomId){$('partyTitle').textContent='Invalid party address';return;}
    const status=text=>notice('partyStatus',text);
    let host=false,video=null,loaded=false,loop=false,closed=false,latest=null,hostRestored=false;
    let lastSent=0,lastVersion=-1,lastAppliedState=-1,sendQueue=Promise.resolve(),playBlocked=false,autoplayAttempt=0,playInFlight=false;
    let pollTimer=null,presenceTimer=null,clockTimer=null;
    const clock=$('partyClock'), role=$('syncRole'), live=$('syncState'), delta=$('syncOffset');
    const enable=$('enablePartyPlayback'), syncButton=$('partyResync');
    const timeLabel=seconds=>{
      const t=Math.max(0,Math.floor(Number(seconds)||0)),h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;
      return (h?String(h)+':':'')+String(m).padStart(h?2:1,'0')+':'+String(s).padStart(2,'0');
    };
    function hostTime(){
      if(!latest)return 0;
      const {party,baseSeconds,receivedAt}=latest;
      let current=baseSeconds+(party.is_playing?Math.max(0,(performance.now()-receivedAt)/1000):0);
      if(video&&Number.isFinite(video.duration)&&video.duration>0)current=Math.min(current,video.duration);
      return Math.max(0,current);
    }
    function renderSync(){
      if(!latest)return;
      const {party}=latest;
      const target=host?Number(video?.currentTime||0):hostTime();
      const total=video&&Number.isFinite(video.duration)?' / '+timeLabel(video.duration):'';
      clock.textContent=timeLabel(target)+total;
      live.textContent=party.is_playing?'● PLAYING':'❚❚ PAUSED';
      live.classList.toggle('playing',Boolean(party.is_playing));
      if(!party.source_url){delta.textContent='Waiting for a compatible video source';return;}
      if(host){delta.textContent='Your actions control the room';return;}
      if(playBlocked){delta.textContent='Browser needs one tap to allow playback';return;}
      if(video&&video.readyState>=1){
        const drift=Math.abs((video.currentTime||0)-hostTime());
        delta.textContent=drift<1.2?'In sync with host':'Resynchronizing · '+drift.toFixed(1)+'s difference';
      }else delta.textContent='Loading the shared video…';
    }
    function send(action){
      if(!host||!video||closed||!Number.isFinite(video.currentTime))return;
      const now=Date.now();
      if(action==='sync'&&now-lastSent<4500)return;
      lastSent=now;
      // Serialize writes to prevent a slow heartbeat from arriving after a pause or seek.
      const position=Math.max(0,Math.min(86400,Number(video.currentTime)));
      sendQueue=sendQueue.catch(()=>{}).then(()=>api(`/api/party/${roomId}/state`,{
        action,position_seconds:position
      },'POST')).catch(e=>status('Could not synchronize: '+e.message));
    }
    function prepareVideo(url){
      if(loaded)return;
      loaded=true;
      const shell=$('videoShell');shell.replaceChildren();
      video=el('video');
      video.src=url;video.controls=host;video.preload='auto';video.playsInline=true;
      video.setAttribute('aria-label',host?'Host video player':'Shared video (host controlled)');
      shell.append(video);
      video.addEventListener('loadedmetadata',()=>{
        if(host&&!hostRestored&&latest){
          hostRestored=true;
          try{video.currentTime=Math.min(video.duration||Infinity,hostTime());}catch(_){}
          // A returning host must explicitly resume playback; do not silently let
          // a room continue playing while their player is paused or disconnected.
          if(latest.party.is_playing)send('pause');
        }else if(!host)void reconcile(true);
        renderSync();
      });
      video.addEventListener('playing',()=>{if(host){send('play');status('Playing for everyone in the room.');}});
      video.addEventListener('pause',()=>{if(host){send('pause');status('Paused for everyone in the room.');}});
      video.addEventListener('seeked',()=>{if(host)send('seek');else void reconcile(true);});
      video.addEventListener('timeupdate',()=>{if(host)send('sync');});
      video.addEventListener('waiting',()=>{if(host&&!video.paused){send('pause');status('Host is buffering. Waiting together…');}});
      video.addEventListener('ended',()=>{if(host)send('pause');});
      video.addEventListener('ratechange',()=>{if(video.playbackRate!==1)video.playbackRate=1;});
      video.addEventListener('error',()=>status('Unable to load this video source. Make sure the file is accessible to every guest.'));
      $('partyVideoActions').hidden=host;
      role.textContent=host?'HOST CONTROLS':'FOLLOWING HOST';
      if(host)status('You are the host. Play, pause or seek using the video controls.');
      else status('Following the host. If your browser blocks autoplay, press Enable playback.');
    }
    function showUnsupported(){
      if(loaded)return;loaded=true;
      const shell=$('videoShell');shell.replaceChildren();
      const box=el('div','video-none');
      box.append(el('span','mark','✦'),el('h2','','Friends are connected'),
        el('p','','The selected movie uses an embedded player without a supported synchronization API. This room can invite up to eight friends, but automatic play, pause and timestamp matching require a shared supported video source. Open the title separately below to watch manually.'));
      shell.append(box);
      $('partyVideoActions').hidden=true;
      role.textContent=host?'HOST':'GUEST';
      status('Room ready · automatic video sync unavailable for this source.');
    }
    async function reconcile(force=false){
      if(host||!video||!latest||video.readyState<1||closed)return;
      const state=latest.party;
      const target=hostTime();
      const difference=target-video.currentTime;
      // Immediate correction for late joins and host seeking; gentle tolerance for normal network jitter.
      if(Math.abs(difference)>(force?0.35:1.15)){
        try{video.currentTime=target;}catch(_){}
      }
      if(!state.is_playing||!state.host_online){
        if(!video.paused)video.pause();
        enable.hidden=!playBlocked;
        renderSync();return;
      }
      if(video.paused&&!playBlocked&&!playInFlight){
        playInFlight=true;
        const attempt=++autoplayAttempt;
        try{
          await video.play();
          if(attempt!==autoplayAttempt||!latest?.party.is_playing)video.pause();
          else{enable.hidden=true;status('Synchronized with the host.');}
        }catch(_){
          if(latest?.party.is_playing){playBlocked=true;enable.hidden=false;status('Press Enable playback once to allow your browser to play the movie.');}
        }finally{playInFlight=false;}
      }
      renderSync();
    }
    async function apply(data,requestStarted){
      if(closed||!data?.party)return;
      const p=data.party;
      if(Number(p.state_version)<lastVersion)return;
      lastVersion=Number(p.state_version);
      host=Boolean(data.viewer?.host);
      // The server's own clock avoids different users' device clock offsets.
      const flightMs=Math.min(2000,Math.max(0,performance.now()-requestStarted));
      const approxServerNow=Number(data.server_now)+flightMs/2;
      const baseSeconds=Number(p.position_seconds)+(p.is_playing?Math.max(0,(approxServerNow-Number(p.state_at))/1000):0);
      latest={party:p,baseSeconds,receivedAt:performance.now()};
      $('partyTitle').textContent=p.title;
      $('partyMediaType').textContent=p.media_type==='movie'?'FEATURE FILM':'TV SERIES · S'+p.season_number+' E'+p.episode_number;
      $('partyHost').textContent='Hosted by @'+p.host_username;
      $('partyDescription').textContent='Host-controlled movie night · everyone follows the same video timestamp when a supported source is available.';
      const poster=$('partyPoster');
      if(/^\/[A-Za-z0-9_.-]+$/.test(p.poster_path||'')){poster.hidden=false;poster.src='https://image.tmdb.org/t/p/w342'+p.poster_path;}
      $('originalTitle').href=(p.media_type==='movie'?'/movie/':'/series/')+p.media_id;
      const max=Number(p.max_members)||8;
      $('memberCount').textContent=(data.members?.filter(x=>x.role==='host'||x.role==='joined').length||1)+' / '+max+' MEMBERS';
      const people=$('partyPeople');people.replaceChildren();
      for(const member of data.members||[]){
        const caption=member.simulated?(member.role==='joined'?'TEST BOT · Auto-joined (simulation)':'TEST BOT · Joining shortly…'):
          member.role==='host'?'Host · '+(member.online?'Online':'Away'):
          member.role==='joined'?(member.online?'Watching':'Away'):
          member.role==='pending'?'Invited':'Left or declined';
        people.append(person('@'+member.username,caption));
      }
      $('invitePanel').hidden=!host;
      if(p.source_url)prepareVideo(p.source_url);else showUnsupported();
      if(video){video.controls=host;
        if(!host)void reconcile(Number(p.state_version)!==lastAppliedState);
      }
      lastAppliedState=Number(p.state_version);
      if(!host&&p.source_url&&!p.host_online)
        status('Host is away. Playback will catch up when they return.');
      renderSync();
    }
    async function refreshFriends(){
      if(!host)return;
      const d=await api('/api/social/overview');
      const select=$('friendSelect'),selected=select.value;
      select.replaceChildren(el('option','','Choose friend'));
      for(const f of d.friends||[])if(f.direction==='friend'){
        const option=el('option','', '@'+f.username);option.value=String(f.id);select.append(option);
      }
      if(selected&&select.querySelector(`option[value="${selected}"]`))select.value=selected;
    }
    async function refresh(force=false){
      if(loop||closed||(!force&&document.visibilityState!=='visible'))return;
      loop=true;const started=performance.now();
      try{const response=await api(`/api/party/${roomId}`);await apply(response,started);}
      catch(e){status(e.message);if(/expired|ended|not a member|403|404|not found/i.test(e.message)){
        closed=true;clearInterval(pollTimer);clearInterval(presenceTimer);clearInterval(clockTimer);
        if(video&&!video.paused)video.pause();
      }}finally{loop=false;}
    }
    try{
      await api(`/api/party/${roomId}/join`,{},'POST');
      await api(`/api/party/${roomId}/presence`,{},'POST');
      await refresh(true);
      if(closed)return;
      await refreshFriends();
    }catch(e){$('partyTitle').textContent='Unable to enter watch party';$('partyDescription').textContent=e.message;status(e.message);return;}
    $('inviteForm').addEventListener('submit',async e=>{
      e.preventDefault();
      const selection=$('friendSelect').value;
      const other=selection==='test-bot'?'test-bot':Number(selection);
      try{
        await api(`/api/party/${roomId}/invite`,{user_id:other},'POST');
        notice('inviteStatus',other==='test-bot'?'Test friend invited. It will auto-join in about 3 seconds.':'Friend invited.');
        await refresh(true);
      }
      catch(x){notice('inviteStatus',x.message,true);}
    });
    $('leaveParty').addEventListener('click',async()=>{
      if(host&&!confirm('End this party for everyone?'))return;
      try{await api(`/api/party/${roomId}/leave`,{},'POST');}catch(_){}
      closed=true;location.assign('/friends');
    });
    syncButton.addEventListener('click',()=>{
      if(host&&video)send('seek');
      else{playBlocked=false;void refresh(true).then(()=>reconcile(true));}
    });
    enable.addEventListener('click',async()=>{
      if(host||!video||!latest)return;
      playBlocked=false;
      try{
        const target=hostTime();
        video.currentTime=target;
        // The click is a user gesture: unlocks browser autoplay/audio permission.
        await video.play();
        if(!latest.party.is_playing)video.pause();
        enable.hidden=true;
        status('Playback enabled. Following the host.');
        await reconcile(true);
      }catch(_){playBlocked=true;enable.hidden=false;status('Your browser blocked playback. Tap Enable playback again after the movie loads.');}
    });
    $('partyFullscreen').addEventListener('click',()=>{if(video?.requestFullscreen)void video.requestFullscreen().catch(()=>{});});
    $('partyMute').addEventListener('click',()=>{
      if(!video)return;video.muted=!video.muted;
      $('partyMute').textContent=video.muted?'Unmute':'Mute';
    });
    // Use database-backed polling, not per-instance in-memory sockets, so rooms survive Render restarts.
    pollTimer=setInterval(()=>void refresh(),1800);
    presenceTimer=setInterval(()=>{
      if(!closed&&document.visibilityState==='visible')void api(`/api/party/${roomId}/presence`,{},'POST').catch(()=>{});
    },12000);
    clockTimer=setInterval(()=>{
      if(closed)return;renderSync();
      if(!host&&video&&latest&&latest.party.source_url&&!playBlocked)void reconcile();
    },1000);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh(true);});
    window.addEventListener('focus',()=>void refresh(true));
    window.addEventListener('pagehide',()=>{closed=true;clearInterval(pollTimer);clearInterval(presenceTimer);clearInterval(clockTimer);});
  }
  if(document.body.dataset.socialPage==='friends')void friendsPage();
  if(document.body.dataset.socialPage==='party')void partyPage();
})();
