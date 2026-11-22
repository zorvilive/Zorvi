/* Zorvi TV app account pairing. Existing cookie-based Zorvi login is reused; no password is entered on the TV. */
(() => {
  'use strict';
  // OnRender-only trial: keep the existing live domain pairing unchanged.
  if (location.hostname === 'zorvi.onrender.com' || location.hostname === 'zorvi.live') return;
  const isApp = /\bZorviTV\//i.test(navigator.userAgent);
  const $ = id => document.getElementById(id);
  const noop = () => {};
  if (!isApp || !$('tvPairDialog')) {
    window.ZorviTVPairing = { isApp:false, isLocked:()=>false, onUnlock:noop, focus:noop, signOut:noop };
    return;
  }
  const dialog=$('tvPairDialog'), code=$('tvPairCode'), status=$('tvPairMessage'), qr=$('tvPairQR');
  const signup=$('tvPairSignUp'), signin=$('tvPairSignIn'), retry=$('tvPairRetry');
  const phoneText=$('tvPairPhoneInstructions'), qrCaption=$('tvPairQRCaption');
  const shell=document.querySelector('.tv-shell');
  let locked=true, version=0, secret='', timer=null, expires=0, unlockHandlers=[];
  let mode='login';
  function message(s) { status.textContent=s; }
  function clearTimer() { if(timer!==null)clearTimeout(timer); timer=null; }
  function focus(){if(!locked)return; (mode==='register'?signin:signup).focus({preventScroll:true});}
  function lock(){locked=true;dialog.hidden=false;document.body.classList.add('tv-auth-locked');if(shell)shell.inert=true;}
  function unlock(){
    if(!locked)return;
    locked=false;secret='';clearTimer();version++;
    dialog.hidden=true;document.body.classList.remove('tv-auth-locked');
    if(shell)shell.inert=false;
    for(const callback of unlockHandlers.splice(0)){try{callback()}catch(e){console.error('TV onboarding:',e)}}
  }
  async function json(path, body) {
    const response=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
    const data=await response.json().catch(()=>({}));
    if(!response.ok && response.status!==202)throw Error(data.error||'Unable to connect. Check your internet and try again.');
    return data;
  }
  function setMode(next){
    mode=next;
    const create=next==='register';
    qr.src=create?'/assets/zorvi-tv-register-qr.png':'/assets/zorvi-tv-activate-qr.png';
    qr.alt=create?'Scan to create a free Zorvi account on your phone':'Scan with your phone to activate this TV';
    qrCaption.textContent=create?'Create your free account on your phone':'Scan with your phone camera';
    phoneText.innerHTML=create?'Scan the QR code and create your account, then return to <strong>zorvi.live/tv/activate</strong> and enter the TV code.':'Scan the QR code and sign in, or open <strong>zorvi.live/tv/activate</strong>.';
    signup.hidden=create;signin.hidden=!create;
    focus();
  }
  async function start(){
    const current=++version;
    clearTimer();secret='';code.textContent='·····–·····';message('Creating a one-time TV code…');
    retry.disabled=true;
    try{
      const data=await json('/api/tv/device/start',{deviceName:'Zorvi Fire TV'});
      if(current!==version || !locked)return;
      if(!/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/.test(data.code||'') || !/^[a-f0-9]{64}$/.test(data.deviceSecret||''))throw Error('The TV code was unavailable. Please try again.');
      secret=data.deviceSecret;expires=Date.now()+Math.min(600,Number(data.expiresIn)||600)*1000;
      code.textContent=data.code;
      message('Waiting for your phone to connect…');
      timer=setTimeout(()=>poll(current),4000);
    }catch(e){if(current===version)message(e.message||'Connection error. Try another code.');}
    finally{if(current===version)retry.disabled=false;}
  }
  async function poll(current){
    if(current!==version||!locked||!secret)return;
    if(Date.now()>=expires){secret='';message('This TV code expired. Select New TV code.');return;}
    try{
      const data=await json('/api/tv/device/poll',{deviceSecret:secret});
      if(current!==version||!locked)return;
      if(data.status==='approved'){
        message('Connecting your Zorvi account…');
        const me=await json('/api/auth/me');
        if(current!==version||!locked)return;
        if(!me.user?.id){secret='';message('Account connected, but this TV could not save its sign-in. Select New TV code and retry.');return;}
        unlock();return;
      }
      if(data.status!=='pending'){message('Unexpected pairing response. Select New TV code.');secret='';return;}
    }catch(e){if(current!==version)return;message(e.message||'Connection error. Select New TV code.');secret='';return;}
    if(current===version && locked)timer=setTimeout(()=>poll(current),4000);
  }
  async function check(){
    try{
      const data=await json('/api/auth/me');
      if(data.user?.id){unlock();return;}
      message('Scan to sign in on your phone, or choose Sign up.');
    }catch(_){message('Cannot check your Zorvi account. Check your connection.');}
    void start();
    focus();
  }
  async function signOut(){
    version++;clearTimer();lock();setMode('login');message('Signing out…');
    try{await json('/api/auth/logout',{});message('Signed out of this TV. Connect another account.');}
    catch(e){message('Could not sign out. '+(e.message||'Try again.'));return;}
    void start();
  }
  signup.addEventListener('click',()=>setMode('register'));
  signin.addEventListener('click',()=>setMode('login'));
  retry.addEventListener('click',()=>{void start();focus()});
  document.addEventListener('keydown',event=>{
    if(!locked)return;
    const key=({37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',13:'Enter',23:'Enter',66:'Enter',27:'Escape',4:'GoBack',461:'GoBack',10009:'GoBack'}[event.keyCode]||event.key);
    const controls=[signup,signin,retry].filter(el=>!el.hidden&&!el.disabled);
    if(['ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(key)){
      event.preventDefault();event.stopImmediatePropagation();
      const current=controls.indexOf(document.activeElement);
      const delta=key==='ArrowUp'||key==='ArrowLeft'?-1:1;
      (controls[(current<0?0:(current+delta+controls.length)%controls.length)]||controls[0])?.focus({preventScroll:true});
    } else if(['Escape','GoBack','BrowserBack'].includes(key)){
      event.preventDefault();event.stopImmediatePropagation();focus();
    }
  },true);
  // Do not allow browsing focus behind the mandatory pairing overlay.
  dialog.addEventListener('focusout',()=>{if(locked && !dialog.contains(document.activeElement))requestAnimationFrame(focus)});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && locked && !secret)void start();});
  window.ZorviTVPairing={isApp:true,isLocked:()=>locked,onUnlock:fn=>{if(!locked)fn();else unlockHandlers.push(fn)},focus,signOut};
  lock();
  void check();
})();
