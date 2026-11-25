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
  // Check ownership before any profile-scoped requests from the current page.
  async function verify(allowRedirect){
    try{
      const res=await rawFetch('/api/auth/me',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
      if(!res.ok)throw Error('Session unavailable');
      const data=await res.json();
      const account=data.user?.id==null?null:String(data.user.id);
      if(!account){const wasSelected=Boolean(selected);clear();if(wasSelected&&allowRedirect){redirecting=true;location.reload();return false;}return true;}
      if(selected?.account!==account)clear();
      if(!selected&&allowRedirect){redirect();return false;}
      return true;
    }catch{return false;}
  }
  const shouldChoose=home||tv||location.pathname.startsWith('/profile');
  if(shouldChoose&&!selected){
    document.documentElement.classList.add('zvp-checking');
    const style=document.createElement('style');style.textContent='html.zvp-checking body{visibility:hidden}html.zvp-checking{background:#090714}';
    document.head.append(style);
  }
  let ready=auth?Promise.resolve(true):verify(shouldChoose).finally(()=>{if(!redirecting)document.documentElement.classList.remove('zvp-checking')});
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
      if(!await ready||redirecting)throw Error('Choose a viewing profile first');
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
    if(response.ok&&/^\/api\/auth\/(logout|login|register)$/.test(url.pathname)){
      clear();
      if(!auth&&url.pathname!=='/api/auth/logout'&&shouldChoose)redirect();
    }
    return response;
  };
  document.addEventListener('DOMContentLoaded',()=>{
    if(tv&&window.ZorviTVPairing?.isApp&&window.ZorviTVPairing.isLocked()){
      window.ZorviTVPairing.onUnlock(()=>{ready=verify(true)});
    }
    const avatarScript=document.createElement('script');avatarScript.src='/assets/zorvi-avatar-catalog.js?v=photos-20261125';
    const update=()=>{
      if(!selected){for(const el of document.querySelectorAll('[data-zvp-icon]')){el.textContent='Z';delete el.dataset.zvpIcon;el.style.removeProperty('background');}for(const link of document.querySelectorAll('[data-viewing-profile-switch]'))link.hidden=true;return;}
      const catalog=window.ZorviAvatarCatalog,choice=catalog?.parse(selected.avatar);
      if(choice){
        for(const el of document.querySelectorAll('#openAccount>span,#tvLanguageSettings>span,.profile-hero>.avatar')){
          if(el.dataset.zvpIcon===choice.value&&el.querySelector('svg,img'))continue;
          el.dataset.zvpIcon=choice.value;el.innerHTML=catalog.svg(choice.value);el.style.background='linear-gradient(145deg,'+catalog.colors[choice.color].join(',')+')';
          const art=el.querySelector('svg,img');if(art){art.style.width=choice.image?'100%':'82%';art.style.height=choice.image?'100%':'82%';art.style.display='block';art.style.margin='auto';if(choice.image){art.style.objectFit='cover';art.style.objectPosition='50% 28%';art.style.borderRadius='inherit';el.style.overflow='hidden';}}
        }
      }
      for(const link of document.querySelectorAll('[data-viewing-profile-switch]')){
        link.hidden=false;link.style.removeProperty('display');link.href=chooser();
      }
      const mobile=document.querySelector('.zorvi-mobile-more-links');
      if(mobile&&!mobile.querySelector('[data-viewing-profile-switch]')){
        const link=document.createElement('a');link.href=chooser();link.textContent='Switch profile';link.dataset.viewingProfileSwitch='';mobile.append(link);
      }
    };
    avatarScript.onload=update;document.head.append(avatarScript);
    document.addEventListener('zorvi:account',update);
    void ready.then(update);
    if(shouldChoose){
      const observer=new MutationObserver(update);observer.observe(document.body,{childList:true,subtree:true});
      window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
    }
  });
})();
