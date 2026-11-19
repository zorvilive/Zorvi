'use strict';
/* Zorvi private watch invitations. No sockets, no external providers, no player manipulation. */
(() => {
  if (window.__zorviInviteOverlayLoaded) return;
  window.__zorviInviteOverlayLoaded = true;
  const ENDPOINT='/api/party/invites';
  const POLL_MS=12000;
  const ID_RE=/^[a-f0-9]{32}$/;
  const make=(tag,className,text)=>{
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(text!==undefined)node.textContent=String(text);
    return node;
  };
  let active=null;
  let shell=null;
  let busy=false;
  let inFlight=false;
  let enabled=true;
  let unseenCount=0;
  function updateNavCount(count){
    document.querySelectorAll('a[href="/friends"]').forEach(link=>{
      let badge=link.querySelector('.zi-nav-badge');
      if(!badge&&count){badge=make('span','zi-nav-badge');link.append(badge);}
      if(badge){badge.textContent=String(count);badge.hidden=count===0;}
    });
  }
  async function post(url){
    const res=await fetch(url,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Accept':'application/json'}});
    const value=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(value.error||'Unable to respond. Please retry.');
    return value;
  }
  async function respond(kind){
    if(busy||!active)return;
    const id=active.id;
    if(active.preview){
      const room=active.roomId;
      if(kind==='join' && ID_RE.test(room||'')){
        active=null;shell?.remove();shell=null;location.assign(`/party/${room}`);
      }else if(kind==='join'){
        const status=shell?.querySelector('.zi-message');
        if(status)status.textContent='This is a preview. Invite @ZorviTestBot to a film to create a real test room.';
      }else {active=null;shell?.remove();shell=null;void check(true);}
      return;
    }
    busy=true;
    if(shell){shell.querySelectorAll('button').forEach(b=>{b.disabled=true;});}
    const status=shell?.querySelector('.zi-message');
    if(status)status.textContent=kind==='join'?'Joining movie night…':'Ignoring invitation…';
    try{
      await post(`/api/party/${id}/${kind==='join'?'join':'decline'}`);
      active=null;
      if(kind==='join')location.assign(`/party/${id}`);
      else{shell?.remove();shell=null;void check(true);}
    }catch(e){if(status)status.textContent=e.message;}
    finally{
      busy=false;
      if(shell)shell.querySelectorAll('button').forEach(b=>{b.disabled=false;});
    }
  }
  function render(invite,extra){
    if(busy)return;
    if(!invite){active=null;shell?.remove();shell=null;return;}
    if(!invite.preview&&!ID_RE.test(invite.id))return;
    if(active?.id===invite.id&&shell)return;
    active=invite;
    shell?.remove();
    shell=make('aside','zi-toast');
    shell.setAttribute('role','status');
    shell.setAttribute('aria-label','New private movie invitation');
    shell.setAttribute('aria-live','polite');
    const kicker=make('div','zi-kicker');
    kicker.append(make('span','zi-orb','✦'),make('span','','ZORVI · WATCH TOGETHER'),make('span','zi-live',invite.preview?'TEST PREVIEW':'NEW INVITE'));
    const title=make('h2','zi-title','You’re invited to a movie night');
    const text=make('p','zi-copy',`@${String(invite.host||'Friend').slice(0,40)} invited you to watch`);
    const film=make('strong','zi-film',String(invite.title||'a movie').slice(0,140));
    const message=make('p','zi-message',invite.preview?'Admin preview — no invitation was sent. Try Join or Ignore.':
      extra?`+${extra} more invite${extra===1?'':'s'} waiting in Friends`:'Choose Join or Ignore.');
    const actions=make('div','zi-actions');
    const ignore=make('button','zi-btn zi-ignore','Ignore');ignore.type='button';ignore.addEventListener('click',()=>void respond('ignore'));
    const join=make('button','zi-btn zi-join','Join ✦');join.type='button';join.addEventListener('click',()=>void respond('join'));
    actions.append(ignore,join);
    shell.append(kicker,title,text,film,message,actions);
    document.body.append(shell);
  }
  async function check(force=false){
    // Keep admin previews visible until Join/Ignore; a background poll must not erase them.
    if(active?.preview)return;
    if(inFlight||!enabled||busy||document.visibilityState==='hidden')return;
    inFlight=true;
    try{
      const response=await fetch(ENDPOINT,{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'}});
      if(response.status===401){updateNavCount(0);render(null,0);return;}
      if(!response.ok)throw new Error(`HTTP ${response.status}`);
      const result=await response.json();
      const invites=Array.isArray(result.results)?result.results.filter(x=>x&&ID_RE.test(x.id)):[];
      unseenCount=invites.length;
      updateNavCount(unseenCount);
      const first=active&&invites.find(x=>x.id===active.id)||invites[0];
      render(first,Math.max(0,unseenCount-1));
    }catch(_){/* Network failure should never interrupt browsing or the player. */}
    finally{inFlight=false;}
  }
  // Visual preview uses the EXACT same toast markup as genuine invitations, but
  // cannot join or decline a real invitation unless a valid host room is supplied.
  window.ZorviInvitePreview=Object.freeze({show(options={}){
    render({id:'demo-invite',preview:true,roomId:ID_RE.test(options.roomId||'')?options.roomId:null,
      host:String(options.host||'Your friend').slice(0,40),
      title:String(options.title||'Movie night').slice(0,140)},0);
  }});
  function init(){
    if(!document.body)return;
    void check(true);
    setInterval(()=>void check(),POLL_MS);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void check(true);});
    window.addEventListener('focus',()=>void check(true));
    window.addEventListener('zorvi:invites-refresh',()=>void check(true));
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
