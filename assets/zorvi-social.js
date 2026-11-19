'use strict';
/* Friends dashboard: username setup, invite flow, movie and host-server selection. */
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
    let selectedMovie=null,selectedSeason=0,selectedEpisode=0,selectedEpisodeVerified=false,episodeLoadId=0;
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
      const episodeReady=selectedMovie?.type!=='tv'||(selectedSeason>0&&selectedEpisode>0&&selectedEpisodeVerified);
      movieButton.disabled=!selectedMovie||!episodeReady||pickerBusy;
      const label=selectedMovie?(selectedMovie.type==='tv'
        ? `${selectedMovie.title}${selectedEpisode>0?` · Season ${selectedSeason}, Episode ${selectedEpisode}`:' · Choose episode'}`
        : `${selectedMovie.title} · ${selectedMovie.year||'Movie'}`):'Select a movie or episode';
      movieLabel.textContent=label;
      $('pickerEpisodes').hidden=!selectedMovie||selectedMovie.type!=='tv';
    }
    function usableTitles(raw){
      const seen=new Set();
      return (Array.isArray(raw)?raw:[]).filter(x=>{
        const type=x?.media_type==='tv'?'tv':'movie';
        const id=Number(x?.id);
        if(!x||!Number.isSafeInteger(id)||id<=0||!(x.title||x.name)||x.media_type==='person')return false;
        const key=type+':'+id;
        if(seen.has(key))return false;seen.add(key);return true;
      }).map(x=>({id:Number(x.id),type:x.media_type==='tv'?'tv':'movie',
        title:String(x.title||x.name).slice(0,160),
        year:String(x.release_date||x.first_air_date||'').slice(0,4),
        poster:/^\/[A-Za-z0-9_.-]+$/.test(x.poster_path||'')?x.poster_path:''})).slice(0,30);
    }
    const chooseOption=(select,number,label)=>{
      const option=el('option','',label);option.value=String(number);select.append(option);
    };
    function resetEpisodes(){
      ++episodeLoadId;selectedSeason=0;selectedEpisode=0;selectedEpisodeVerified=false;
      $('movieSeason').replaceChildren(el('option','','Choose season'));
      $('movieEpisode').replaceChildren(el('option','','Choose episode'));
      $('pickerEpisodeStatus').textContent='Choose a season and episode to continue.';
      selectedMovieChanged();
    }
    async function chooseShow(show){
      resetEpisodes();$('pickerEpisodeTitle').textContent='Choose episode · '+show.title;
      const sequence=episodeLoadId;
      $('pickerEpisodeStatus').textContent='Loading seasons…';
      try{
        const details=await api(`/api/media/tv/${show.id}`);
        if(sequence!==episodeLoadId||selectedMovie!==show)return;
        const seasons=(details?.seasons||[]).filter(s=>Number.isInteger(Number(s.season_number))&&Number(s.season_number)>=1&&Number(s.episode_count)>0&&Number(s.season_number)<=99);
        for(const season of seasons)chooseOption($('movieSeason'),Number(season.season_number),`Season ${season.season_number}`);
        $('pickerEpisodeStatus').textContent=seasons.length?'Select a season.':'No episodes found for this show.';
      }catch(error){if(sequence===episodeLoadId)$('pickerEpisodeStatus').textContent='Could not load seasons: '+error.message;}
    }
    async function loadSeason(){
      const show=selectedMovie;if(!show||show.type!=='tv')return;
      const season=Number($('movieSeason').value);const seq=++episodeLoadId;
      selectedSeason=season;selectedEpisode=0;selectedEpisodeVerified=false;
      $('movieEpisode').replaceChildren(el('option','','Choose episode'));selectedMovieChanged();
      if(!season)return;
      $('pickerEpisodeStatus').textContent='Loading episodes…';
      try{
        const data=await api(`/api/media/tv/${show.id}/season/${season}`);
        if(seq!==episodeLoadId||selectedMovie!==show)return;
        const episodes=(data?.episodes||[]).filter(e=>Number(e.episode_number)>0&&Number(e.episode_number)<=999);
        for(const episode of episodes)chooseOption($('movieEpisode'),Number(episode.episode_number),`Episode ${episode.episode_number}${episode.name?' · '+episode.name:''}`);
        $('pickerEpisodeStatus').textContent=episodes.length?'Select the episode.':'No episodes listed for this season.';
      }catch(error){if(seq===episodeLoadId)$('pickerEpisodeStatus').textContent='Could not load episodes: '+error.message;}
    }
    async function checkEpisode(){
      const show=selectedMovie,season=selectedSeason,episode=Number($('movieEpisode').value),seq=++episodeLoadId;
      selectedEpisode=episode;selectedEpisodeVerified=false;selectedMovieChanged();
      if(!show||show.type!=='tv'||!season||!episode)return;
      const provider=$('moviePickerServer').value;
      if(provider==='cinesrcst'){
        selectedEpisodeVerified=true;selectedMovieChanged();
        $('pickerEpisodeStatus').textContent='Episode selected.';
        return;
      }
      $('pickerEpisodeStatus').textContent='Checking episode availability…';
      try{
        const data=await api(`/api/party/available?provider=${encodeURIComponent(provider)}&type=tv&ids=${show.id}&season=${season}&episode=${episode}`);
        if(seq!==episodeLoadId||selectedMovie!==show)return;
        selectedEpisodeVerified=(data.available||[]).includes(show.id);
        $('pickerEpisodeStatus').textContent=selectedEpisodeVerified
          ? 'Episode selected. Ready to invite.'
          : 'Episode is not listed by this server. Choose another episode or server.';
      }catch(error){if(seq===episodeLoadId)$('pickerEpisodeStatus').textContent='Could not verify episode: '+error.message;}
      selectedMovieChanged();
    }
    $('movieSeason').addEventListener('change',()=>void loadSeason());
    $('movieEpisode').addEventListener('change',()=>void checkEpisode());
    function drawMovies(items){
      pickerResults.replaceChildren();
      if(!items.length){empty(pickerResults,'No matching movies found. Try a different title.');return;}
      for(const movie of items){
        const option=el('button','movie-option');option.type='button';option.setAttribute('aria-pressed',String(selectedMovie?.id===movie.id&&selectedMovie?.type===movie.type));
        const art=el('div','movie-art');
        if(movie.poster){
          const img=el('img');img.src=`https://image.tmdb.org/t/p/w342${movie.poster}`;
          img.alt='';img.loading='lazy';img.decoding='async';
          img.addEventListener('error',()=>art.replaceChildren(el('div','movie-placeholder','✦')),{once:true});
          art.append(img);
        }else art.append(el('div','movie-placeholder','✦'));
        const info=el('div','movie-info');info.append(el('strong','',movie.title),el('small','',`${movie.type==='tv'?'TV series':'Movie'}${movie.year?' · '+movie.year:''}`));
        option.title=movie.title;option.append(art,info);
        if(selectedMovie?.id===movie.id&&selectedMovie?.type===movie.type)option.append(el('span','picked','✓ Selected'));
        option.dataset.movieId=movie.type+':'+movie.id;
        option.addEventListener('click',()=>{
          selectedMovie=movie;
          if(movie.type==='tv')void chooseShow(movie);else resetEpisodes();
          // Updating only selection state preserves the scroll position and loaded posters.
          for(const card of pickerResults.querySelectorAll('.movie-option')){
            const isSelected=card.dataset.movieId===movie.type+':'+movie.id;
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
      pickerStatus(term?'Searching movies and shows…':'Finding movies and TV shows…');
      pickerResults.replaceChildren(el('p','empty','Loading titles…'));
      try{
        const sources=term?[await api(`/api/search?q=${encodeURIComponent(term)}`)]:await Promise.all([
          api('/api/movies'),api('/api/series')
        ]);
        if(serial!==searchSequence||picker.hidden)return;
        const raw=term?sources[0].results:[...(sources[0].results||[]).map(x=>({...x,media_type:'movie'})),
          ...(sources[1].results||[]).map(x=>({...x,media_type:'tv'}))];
        const candidates=usableTitles(raw);
        if(!candidates.length){selectedMovie=null;resetEpisodes();drawMovies([]);pickerStatus('No matching titles.',true);return;}
        const provider=$('moviePickerServer').value;
        const movies=candidates.filter(x=>x.type==='movie');
        let movieAllowed=new Set(movies.map(x=>x.id));
        if(provider!=='cinesrcst'&&movies.length){
          pickerStatus('Checking movie availability…');
          try{
            const data=await api('/api/party/available?provider='+encodeURIComponent(provider)+'&ids='+movies.map(x=>x.id).join(','));
            movieAllowed=new Set(data.available||[]);
          }catch(_){movieAllowed=new Set();}
        }
        if(serial!==searchSequence||picker.hidden)return;
        const items=candidates.filter(x=>x.type==='tv'||movieAllowed.has(x.id));
        if(selectedMovie&&!items.some(x=>x.id===selectedMovie.id&&x.type===selectedMovie.type)){
          selectedMovie=null;resetEpisodes();
        }
        drawMovies(items);selectedMovieChanged();
        pickerStatus(items.length?`${items.length} results. Choose a show to pick an episode.`:
          'No titles available for this provider. Try another search.',!items.length);
      }catch(e){
        if(serial!==searchSequence||picker.hidden)return;
        selectedMovie=null;resetEpisodes();empty(pickerResults,'Could not load titles. Please retry.');pickerStatus(e.message,true);
      }
    }
    function openPicker(friend){
      selectedFriend=friend;selectedMovie=null;resetEpisodes();
      lastPickerFocus=document.activeElement;
      $('moviePickerSubtitle').textContent=friend?`Choose a movie or episode to watch with @${friend.username}.`:'Choose a movie or episode, then share your guest link.';
      movieButton.textContent=friend?'Send invitation ✦':'Create lobby ✦';
      $('movieQuery').value='';pickerStatus('');picker.hidden=false;
      document.body.style.overflow='hidden';selectedMovieChanged();
      $('movieQuery').focus();void listMovies();
    }
    async function sendMovieInvite(){
      if(pickerBusy||!selectedMovie||(selectedMovie.type==='tv'&&!selectedEpisodeVerified))return;
      pickerBusy=true;selectedMovieChanged();
      pickerStatus(`Creating a private room for ${selectedMovie.title}…`);
      try{
        const room=await api('/api/party',{media_type:selectedMovie.type,media_id:selectedMovie.id,season_number:selectedMovie.type==='tv'?selectedSeason:0,episode_number:selectedMovie.type==='tv'?selectedEpisode:0,provider_id:$('moviePickerServer').value},'POST');
        if(!room?.id||!/^[a-f0-9]{32}$/.test(room.id))throw new Error('Could not create the watch room.');
        try{
          if(selectedFriend)await api(`/api/party/${room.id}/invite`,{user_id:selectedFriend.id},'POST');
          else await api(`/api/party/${room.id}/guest-access`,{enabled:true},'POST');
        }catch(e){await api(`/api/party/${room.id}/leave`,{},'POST').catch(()=>{});throw e;}
        pickerStatus(selectedFriend?`Invitation sent to @${selectedFriend.username}. Opening your room…`:'Your guest lobby is ready. Opening room…');
        location.assign(`/party/${room.id}`);
      }catch(e){pickerStatus(e.message,true);}
      finally{pickerBusy=false;selectedMovieChanged();}
    }
    movieButton.addEventListener('click',()=>void sendMovieInvite());
    $('createLinkRoom').addEventListener('click',()=>openPicker(null));
    $('moviePickerClose').addEventListener('click',closePicker);
    $('moviePickerCancel').addEventListener('click',closePicker);
    picker.addEventListener('click',e=>{if(e.target===picker)closePicker();});
    document.addEventListener('keydown',e=>{
      if(picker.hidden)return;
      if(e.key==='Escape'){e.preventDefault();closePicker();}
      if(e.key==='Tab'){
        const focusables=[...picker.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled])')].filter(x=>x.getClientRects().length);
        if(!focusables.length)return;
        const first=focusables[0],last=focusables[focusables.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
      }
    });
    $('movieSearchForm').addEventListener('submit',e=>{e.preventDefault();void listMovies($('movieQuery').value.trim());});
    $('moviePickerServer').addEventListener('change',()=>{selectedMovie=null;resetEpisodes();void listMovies($('movieQuery').value.trim());});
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
      const rooms=$('myParties');rooms.replaceChildren();if(!(parties.results||[]).length)empty(rooms,'No rooms yet. Click Create lobby to share a link with guests.');
      for(const room of parties.results||[]){
        const actions=[btn('Open room',async()=>location.assign(`/party/${room.id}`),'')];
        if(room.is_host)actions.push(btn('Close room',async()=>{
          if(!confirm(`Close the watch room for ${room.title}? Everyone will be disconnected.`))return;
          await api(`/api/party/${room.id}/close`,{},'POST');
          await redraw();
        },'danger'));
        rooms.append(person(room.title,room.is_host?'Your private room':'Hosted by @'+room.host,actions));
      }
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
  if(document.body.dataset.socialPage==='friends')void friendsPage();
})();
