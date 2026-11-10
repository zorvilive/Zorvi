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
    const redraw=async()=>{
      const [response,parties]=await Promise.all([api('/api/social/overview'),api('/api/party/mine')]);state=response;
      const own=$('myUsername'),form=$('usernameForm');own.textContent=response.username?`@${response.username}`:'You haven’t chosen a username yet.';
      form.hidden=Boolean(response.username);
      const all=response.friends||[],friends=all.filter(x=>x.direction==='friend'),incoming=all.filter(x=>x.direction==='incoming'),outgoing=all.filter(x=>x.direction==='outgoing');
      const list=$('friendsList');list.replaceChildren();if(!friends.length)empty(list,'No friends yet. Add someone using their Zorvi username.');
      for(const f of friends)list.append(person('@'+f.username,'Friend',[
        btn('Remove',async()=>{if(!confirm(`Remove @${f.username} from friends?`))return;await api(`/api/social/friends/${f.id}`,undefined,'DELETE');await redraw();},'danger')]));
      const a=$('incomingList');a.replaceChildren();if(!incoming.length)empty(a,'No pending requests.');
      for(const f of incoming)a.append(person('@'+f.username,'Wants to add you',[
        btn('Accept',async()=>{await api(`/api/social/friend-requests/${f.id}/respond`,{accept:true},'POST');await redraw();},''),
        btn('Decline',async()=>{await api(`/api/social/friend-requests/${f.id}/respond`,{accept:false},'POST');await redraw();})]));
      const o=$('outgoingList');o.replaceChildren();if(!outgoing.length)empty(o,'No pending outgoing requests.');
      for(const f of outgoing)o.append(person('@'+f.username,'Waiting for acceptance'));
      const invitations=$('partyInvites');invitations.replaceChildren();if(!(response.party_invites||[]).length)empty(invitations,'No new party invitations.');
      for(const invite of response.party_invites||[])invitations.append(person(invite.title,'Invited by @'+invite.host,[
        btn('Join party',async()=>{await api(`/api/party/${invite.id}/join`,{},'POST');location.assign(`/party/${invite.id}`);},''),
        btn('Decline',async()=>{await api(`/api/party/${invite.id}/decline`,{},'POST');await redraw();})]));
      const rooms=$('myParties');rooms.replaceChildren();if(!(parties.results||[]).length)empty(rooms,'You have no active rooms. Open a movie and select Watch Together to host one.');
      for(const room of parties.results||[])rooms.append(person(room.title,room.is_host?'Your private party':'Hosted by @'+room.host,[
        btn('Open room',async()=>location.assign(`/party/${room.id}`),'') ]));
    };
    $('usernameForm').addEventListener('submit',async e=>{e.preventDefault();try{const name=$('usernameInput').value.trim();await api('/api/social/username',{username:name},'PUT');notice('usernameStatus','Username set successfully.');await redraw();}catch(x){notice('usernameStatus',x.message,true);}});
    $('friendForm').addEventListener('submit',async e=>{e.preventDefault();const input=$('friendInput');try{await api('/api/social/friend-requests',{username:input.value.trim()},'POST');input.value='';notice('friendStatus','Friend request sent.');await redraw();}catch(x){notice('friendStatus',x.message,true);}});
    try{await redraw();}catch(e){notice('usernameStatus',e.message,true);}
    let refreshing=false;setInterval(async()=>{if(document.visibilityState!=='visible'||refreshing)return;refreshing=true;try{await redraw();}catch(_){}finally{refreshing=false;}},30000);
  }
  async function partyPage(){
    const id=/^\/party\/([a-f0-9]{32})$/.exec(location.pathname)?.[1];
    if(!id){$('partyTitle').textContent='Invalid party address';return;}
    let video=null,host=false,allowSync=false,silent=false,lastSent=0,loaded=false,loop=false,lastPoll=0;
    const status=text=>notice('partyStatus',text);
    const send=async action=>{if(!host||!video||silent||!Number.isFinite(video.currentTime))return;
      const now=Date.now();if(action==='sync'&&now-lastSent<4500)return;lastSent=now;
      try{await api(`/api/party/${id}/state`,{action,position_seconds:Math.max(0,Math.min(86400,video.currentTime))},'POST');}catch(e){status('Could not synchronize: '+e.message);}
    };
    const prepareVideo=(url)=>{
      if(loaded)return;loaded=true;const shell=$('videoShell');shell.replaceChildren();
      video=el('video');video.src=url;video.controls=true;video.preload='metadata';video.playsInline=true;video.setAttribute('aria-label','Synchronized watch party player');shell.append(video);
      video.addEventListener('play',()=>void send('play'));
      video.addEventListener('pause',()=>void send('pause'));
      video.addEventListener('seeked',()=>void send('seek'));
      video.addEventListener('timeupdate',()=>void send('sync'));
      video.addEventListener('ended',()=>void send('pause'));
      video.addEventListener('error',()=>status('Video could not load. Check your authorized media source.'));
      if(!host){video.controls=true;video.addEventListener('play',()=>{if(!allowSync){video.pause();status('Only the host controls the synchronized playback.');}});}
    };
    const noSource=()=>{if(loaded)return;loaded=true;const shell=$('videoShell');shell.replaceChildren();const box=el('div','video-none');
      box.append(el('span','mark','✦'),el('h2','','Party connected'),el('p','',
        'The room is connected, but this title has no supported synchronized source. Each friend can open the movie in Zorvi using the button below and start playback manually. Embedded players cannot be synchronized automatically.'));
      shell.append(box);status('Room connected · sync unavailable for embedded sources');};
    const apply=async data=>{
      const p=data.party;host=Boolean(data.viewer.host);allowSync=Boolean(p.source_url);$('partyTitle').textContent=p.title;
      $('partyMediaType').textContent=p.media_type==='movie'?'FEATURE FILM':'TV SERIES · S'+p.season_number+' E'+p.episode_number;
      $('partyHost').textContent='Hosted by @'+p.host_username;
      $('partyDescription').textContent='An invitation-only movie night. Host controls are shared when a supported native source is present.';
      const poster=$('partyPoster');if(/^\/[A-Za-z0-9_.-]+$/.test(p.poster_path||'')){poster.hidden=false;poster.src='https://image.tmdb.org/t/p/w342'+p.poster_path;}
      $('originalTitle').href=(p.media_type==='movie'?'/movie/':'/series/')+p.media_id;
      $('memberCount').textContent=(data.members?.filter(x=>x.role==='host'||x.role==='joined').length||1)+' / 8 MEMBERS';
      const people=$('partyPeople');people.replaceChildren();for(const member of data.members||[]) {
        const caption=member.role==='host'?'Host · '+(member.online?'Online':'Away'):
          member.role==='joined'?(member.online?'Watching':'Away'):
          member.role==='pending'?'Invited':'Left or declined';
        people.append(person('@'+member.username,caption));
      }
      if(p.source_url)prepareVideo(p.source_url);else noSource();
      if(video && Number.isFinite(video.duration)&&video.readyState>=1 && !host){
        const elapsed=p.is_playing?Math.max(0,(data.server_now-p.state_at)/1000):0;
        const target=Math.min(video.duration, Math.max(0,p.position_seconds+elapsed));
        if(Math.abs(video.currentTime-target)>1.8){silent=true;video.currentTime=target;setTimeout(()=>{silent=false;},150);}
        if(p.is_playing && video.paused){silent=true;try{await video.play();status('Synchronized with host.');}catch{status('Press Play once to enable playback in this browser.');}finally{silent=false;}}
        if(!p.is_playing&&!video.paused){silent=true;video.pause();silent=false;}
      } else if(video&&host){status('You are the host. Your video controls synchronize the room.');}
      $('invitePanel').hidden=!host;
    };
    const refreshFriends=async()=>{
      if(!host)return;const d=await api('/api/social/overview');const select=$('friendSelect');const selected=select.value;select.replaceChildren(el('option','','Choose friend'));
      for(const f of d.friends||[])if(f.direction==='friend'){const o=el('option','', '@'+f.username);o.value=String(f.id);select.append(o);}
      if(selected&&select.querySelector(`option[value="${selected}"]`))select.value=selected;
    };
    try{await api(`/api/party/${id}/join`,{},'POST');const snapshot=await api(`/api/party/${id}`);await apply(snapshot);await refreshFriends();}
    catch(e){$('partyTitle').textContent='Unable to enter watch party';$('partyDescription').textContent=e.message;status(e.message);return;}
    $('inviteForm').addEventListener('submit',async e=>{e.preventDefault();const other=Number($('friendSelect').value);try{await api(`/api/party/${id}/invite`,{user_id:other},'POST');notice('inviteStatus','Friend invited.');await refresh();}catch(x){notice('inviteStatus',x.message,true);}});
    $('leaveParty').addEventListener('click',async()=>{if(host&&!confirm('End this party for everyone?'))return;try{await api(`/api/party/${id}/leave`,{},'POST');}catch(_){}location.assign('/friends');});
    async function refresh(){if(loop||document.visibilityState!=='visible')return;loop=true;try{const data=await api(`/api/party/${id}`);await apply(data);lastPoll=Date.now();}catch(e){status(e.message);if(/expired|ended|not a member|403|404/i.test(e.message)){clearInterval(pollTimer);}}finally{loop=false;}}
    // Keep server state across Render restarts. Polling (rather than per-instance sockets)
    // avoids per-process room state and permits different instances to participate.
    const pollTimer=setInterval(()=>void refresh(),2500);
    const presenceTimer=setInterval(()=>{if(document.visibilityState==='visible')void api(`/api/party/${id}/presence`,{},'POST').catch(()=>{});},12000);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh();});
    window.addEventListener('pagehide',()=>{clearInterval(pollTimer);clearInterval(presenceTimer);});
  }
  if(document.body.dataset.socialPage==='friends')void friendsPage();
  if(document.body.dataset.socialPage==='party')void partyPage();
})();
