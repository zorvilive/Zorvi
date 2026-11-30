(() => {
  'use strict';
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()))return;
  const key='zorvi:viewing-profile:v1';
  const rawFetch=window.fetch.bind(window);
  const read=()=>{try{const p=JSON.parse(sessionStorage.getItem(key)||'null');return p&&typeof p.account==='string'&&(p.id==='main'||/^[1-9]\d{0,15}$/.test(p.id))?p:null}catch{return null}};
  let selected=read();
  const clear=()=>{selected=null;try{sessionStorage.removeItem(key)}catch{}};
  Object.defineProperty(window,'ZorviViewingProfile',{get:()=>selected});
  const tv=/^\/(tv\/?|firetv\/?|cinema\/?|zorvi-tv\.html)$/.test(location.pathname);
  const auth=/^\/(login|register|forgot-password|reset-password)$/.test(location.pathname);
  const home=/^\/(?:index\.html|movies|series|anime|discover|my-list|trending|coming-soon|watch\/.*|movie\/.*|series\/.*)?$/.test(location.pathname);
  const chooser=()=>'/viewing-profiles?return='+encodeURIComponent(location.pathname+location.search+location.hash);
  let redirecting=false;
  const redirect=()=>{if(!redirecting){redirecting=true;location.replace(chooser())}};
  let sessionJob=null,sessionCache=null,sessionEpoch=0;
  // Shared TV session recovery for staging and both production hostnames.
  const tvSessionRecovery=tv;
  const restorePreview=tv&&location.hostname==='zorvi.onrender.com';
  function sessionCheck(fresh=false){
    if(sessionJob){if(!tvSessionRecovery||!fresh)return sessionJob;return sessionJob.catch(()=>null).then(()=>sessionCheck(true));}
    if(!fresh&&sessionCache&&Date.now()-sessionCache.time<1500)return Promise.resolve(sessionCache.data);
    const controller=tvSessionRecovery&&typeof AbortController==='undefined'?null:new AbortController(),timer=controller?setTimeout(()=>controller.abort(),restorePreview?12000:8000):null;
    const epoch=sessionEpoch;
    const request=rawFetch('/api/auth/me',{credentials:'same-origin',cache:'no-store',...(controller?{signal:controller.signal}:{})}).then(async res=>{
      if(!res.ok)throw Object.assign(Error('Session unavailable'),{status:res.status});
      const data=await res.json();
      if(!data||!Object.prototype.hasOwnProperty.call(data,'user'))throw Error('Session response incomplete');
      return data;
    });
    let hardTimeout;
    const bounded=tvSessionRecovery?Promise.race([request,new Promise((_,reject)=>{hardTimeout=setTimeout(()=>{controller?.abort();reject(Error('Session check timed out'));},restorePreview?12000:4000);})]):request;
    sessionJob=bounded.then(data=>{if(!tvSessionRecovery||epoch===sessionEpoch)sessionCache={time:Date.now(),data};return data;}).finally(()=>{clearTimeout(timer);clearTimeout(hardTimeout);sessionJob=null;});
    return sessionJob;
  }
  window.ZorviSessionCheck=sessionCheck;
  // Check ownership before any profile-scoped requests from the current page.
  async function verify(allowRedirect){
    try{
      let data;
      const attempts=tv?3:1;
      for(let attempt=0;attempt<attempts;attempt++){
        try{
          data=await sessionCheck();
          break;
        }catch(error){if(attempt===attempts-1)throw error;await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)));}
      }
      const account=data.user?.id==null?null:String(data.user.id);
      if(!account){const wasSelected=Boolean(selected);clear();if(wasSelected&&allowRedirect&&!restorePreview){redirecting=true;location.reload();return false;}return true;}
      if(selected?.account!==account)clear();
      if(!selected&&allowRedirect){if(tvSessionRecovery&&window.ZorviTVPairing?.isLocked())return false;redirect();return false;}
      return true;
    }catch{return false;}
  }
  const shouldChoose=home||tv||location.pathname.startsWith('/profile');
  if(shouldChoose&&!selected&&!tvSessionRecovery){
    document.documentElement.classList.add('zvp-checking');
    const style=document.createElement('style');style.textContent='html.zvp-checking body{visibility:hidden}html.zvp-checking{background:#090714}html.zvp-checking body #tvStartup:not([hidden]){visibility:visible!important}';
    document.head.append(style);
  }
  let verified=auth,verification=null,retryAt=0;
  function ensureVerified(){
    if(redirecting)return Promise.resolve(false);
    if(verified)return Promise.resolve(true);
    if(verification)return verification;
    if(Date.now()<retryAt)return Promise.resolve(false);
    verification=verify(shouldChoose).then(ok=>{verified=ok;if(!ok)retryAt=Date.now()+1000;return ok;}).finally(()=>{verification=null;if(!redirecting)document.documentElement.classList.remove('zvp-checking');});
    return verification;
  }
  let ready=ensureVerified();
  window.addEventListener('online',()=>{if(!verified)ready=ensureVerified();});
  window.addEventListener('focus',()=>{if(!verified)ready=ensureVerified();});
  window.fetch=async function(input,init){
    let url;
    try{url=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href)}catch{return rawFetch(input,init)}
    if(url.origin!==location.origin)return rawFetch(input,init);
    const method=String(init?.method||(input instanceof Request?input.method:'GET')).toUpperCase();
    const warm=window.ZorviProfileWarmup;
    if(method==='GET'&&warm&&selected&&!redirecting){
      const path=warm.canonical(url.href,location.origin);
      if(path){try{const cached=warm.take(sessionStorage,path);if(cached!==null)return new Response(cached,{status:200,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})}catch{}}
    }
    if(/^\/api\/(watchlist(?:\/|$)|progress(?:\/|$)|discovery\/feedback(?:\/|$)|profile\/settings$)/.test(url.pathname)){
      if(!await ensureVerified()||redirecting)throw Error(redirecting?'Choose a viewing profile first':'Account connection unavailable. Please retry.');
      if(selected){
        const headers=new Headers(init?.headers||(input instanceof Request?input.headers:undefined));
        headers.set('X-Zorvi-Viewing-Profile',selected.id);
        headers.set('X-Zorvi-Viewing-Account',selected.account);
        const scopedSelection=selected;
        const response=await rawFetch(input,{...init,headers});
        if(response.status===403&&selected===scopedSelection){clear();if(shouldChoose)redirect();}
        return response;
      }
    }
    const response=await rawFetch(input,init);
    if(response.ok&&url.pathname==='/api/tv/device/poll'){sessionCache=null;sessionEpoch++;}
    if(response.ok&&/^\/api\/auth\/(logout|login|register)$/.test(url.pathname)){
      sessionCache=null;sessionEpoch++;verified=false;retryAt=0;clear();
      if(!auth&&url.pathname!=='/api/auth/logout'&&shouldChoose&&!(tvSessionRecovery&&window.ZorviTVPairing?.isLocked()))redirect();
    }
    return response;
  };
  document.addEventListener('DOMContentLoaded',()=>{
    if(tv&&window.ZorviTVPairing?.isApp){
      // Register even when pairing has already unlocked. Fast TV sign-in can
      // finish before DOMContentLoaded; gating on isLocked() missed that event
      // and left the TV on its home/login surface without opening Who's Watching.
      window.ZorviTVPairing.onUnlock(()=>{sessionCache=null;verified=false;retryAt=0;if(tvSessionRecovery){const pending=verification;ready=Promise.resolve(pending).catch(()=>false).then(()=>{sessionCache=null;verified=false;retryAt=0;return ensureVerified()});}else ready=ensureVerified()});
    }
    const update=()=>{
      if(!selected){for(const link of document.querySelectorAll('[data-viewing-profile-switch]'))link.hidden=true;return;}
      for(const link of document.querySelectorAll('[data-viewing-profile-switch]')){
        link.hidden=false;link.style.removeProperty('display');link.href=chooser();
      }
      const mobile=document.querySelector('.zorvi-mobile-more-links');
      if(mobile&&!mobile.querySelector('[data-viewing-profile-switch]')){
        const link=document.createElement('a');link.href=chooser();link.textContent='Switch profile';link.dataset.viewingProfileSwitch='';mobile.append(link);
      }
    };
    document.addEventListener('zorvi:account',update);
    void ready.then(update);
    if(shouldChoose){
      const observer=new MutationObserver(update);observer.observe(document.body,{childList:true,subtree:true});
      window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
    }
  });
})();
