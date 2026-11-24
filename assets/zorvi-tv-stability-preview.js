'use strict';
/* Staging-only Fire TV resilience: avoid dead remote focus and header collisions. */
(()=>{
 if(location.hostname.toLowerCase()!=='zorvi.onrender.com')return;
 if(!document.documentElement.classList.contains('zorvi-tv'))return;
 const style=document.createElement('style');style.id='ztvStabilityPreview';style.textContent="\n/* Three bounded header columns: the old absolute-centred nav was able to\n   paint across the brand and the search/account buttons on Fire TV. */\nhtml.zorvi-tv .tv-header{\n  display:grid !important;\n  grid-template-columns:minmax(0,max-content) minmax(0,1fr) minmax(0,max-content) !important;\n  align-items:center !important;\n  gap:clamp(8px,calc(1.05 * var(--u)),22px) !important;\n  padding-inline:calc(3 * var(--u)) !important;\n  box-sizing:border-box !important;\n}\nhtml.zorvi-tv .tv-header > .tv-brand{\n  grid-column:1;\n  justify-self:start;\n  min-width:0;\n  white-space:nowrap;\n}\nhtml.zorvi-tv .tv-header > .tv-nav{\n  grid-column:2;\n  position:static !important;\n  inset:auto !important;\n  left:auto !important;\n  top:auto !important;\n  transform:none !important;\n  width:100%;\n  min-width:0 !important;\n  max-width:100% !important;\n  justify-self:stretch;\n  overflow-x:auto !important;\n  overflow-y:hidden !important;\n  scroll-behavior:auto !important;\n  overscroll-behavior-x:contain;\n  scrollbar-width:none;\n  flex-wrap:nowrap;\n}\nhtml.zorvi-tv .tv-nav::-webkit-scrollbar{display:none}\nhtml.zorvi-tv .tv-header > .tv-tools{\n  grid-column:3;\n  margin-left:0 !important;\n  justify-self:end;\n  min-width:0;\n  max-width:max-content;\n  flex-shrink:0;\n  white-space:nowrap;\n}\nhtml.zorvi-tv .tv-nav > :is(a,button){flex-shrink:0}\nhtml.zorvi-tv .tv-header .tv-wordmark{letter-spacing:.2em}\nhtml.zorvi-tv .tv-header .tv-spark{display:none}\nhtml.zorvi-tv.ztv-app-safe .tv-nav .tv-sync-link{display:none !important}\n@media(max-width:1500px){\n html.zorvi-tv .tv-header{padding-inline:calc(2.15 * var(--u)) !important;gap:calc(.65 * var(--u)) !important}\n html.zorvi-tv .tv-nav button{padding-inline:calc(.92 * var(--u)) !important;gap:calc(.4 * var(--u))}\n html.zorvi-tv .tv-nav .tv-nav-live{padding-inline:calc(.78 * var(--u)) !important}\n html.zorvi-tv .tv-nav .tv-sync-link{padding-inline:calc(.6 * var(--u))}\n html.zorvi-tv .tv-nav{gap:calc(.2 * var(--u))}\n html.zorvi-tv .tv-tools{gap:calc(.22 * var(--u))}\n}\n@media(max-width:900px){\n html.zorvi-tv .tv-header{padding-inline:calc(1.25 * var(--u)) !important;gap:calc(.3 * var(--u)) !important}\n html.zorvi-tv .tv-header .tv-wordmark{letter-spacing:.07em}\n html.zorvi-tv .tv-header .tv-planet{width:calc(3.8 * var(--u))}\n html.zorvi-tv .tv-nav button{padding-inline:calc(.6 * var(--u)) !important;gap:calc(.28 * var(--u))}\n html.zorvi-tv .tv-nav .tv-nav-live{padding-inline:calc(.5 * var(--u)) !important}\n html.zorvi-tv .tv-tools .tv-donate-link{display:none !important}\n}\n/* Reserve the area under the header for the hero instead of allowing long\n   translated titles/summaries to rise behind the navigation bar. */\nhtml.zorvi-tv .tv-hero-copy{\n  top:calc(6.6 * var(--u)) !important;\n  bottom:calc(1.25 * var(--u)) !important;\n  max-height:calc(31 * var(--u) - 7.85 * var(--u)) !important;\n  justify-content:flex-end;\n  overflow:hidden;\n}\nhtml.zorvi-tv .tv-hero-copy #detailTitle{\n  flex:0 1 auto;\n  max-height:calc(9 * var(--u));\n  overflow:hidden;\n}\nhtml.zorvi-tv .tv-hero-copy #tvDescription{\n  max-height:calc(5.4 * var(--u));\n  overflow:hidden;\n}\n@media(max-height:650px){\n html.zorvi-tv .tv-hero-copy{top:calc(6 * var(--u)) !important}\n html.zorvi-tv .tv-hero-copy #tvDescription{max-height:calc(4.6 * var(--u))}\n}\nhtml.zorvi-tv .ztv-recovery{\n  box-sizing:border-box;\n  position:fixed;z-index:2147483600;right:3vw;bottom:4vh;\n  width:min(440px,94vw);padding:17px 19px;\n  border:1px solid #d6afff;\n  border-radius:15px;\n  background:#1a1231f2;box-shadow:0 16px 55px #000b;\n  color:#f9efff;font:15px/1.5 system-ui,sans-serif;\n}\nhtml.zorvi-tv .ztv-recovery[hidden]{display:none!important}\nhtml.zorvi-tv .ztv-recovery h2{margin:0 0 6px;font:750 20px/1.2 system-ui,sans-serif}\nhtml.zorvi-tv .ztv-recovery p{margin:0 0 13px;color:#d9cce6;font-size:13px}\nhtml.zorvi-tv .ztv-recovery-actions{display:flex;flex-wrap:wrap;gap:10px}\nhtml.zorvi-tv .ztv-recovery button{min-height:44px;padding:8px 15px;background:#6b3fc3;border:1px solid #d4a5ff;border-radius:9px;color:white;font:750 14px system-ui,sans-serif}\nhtml.zorvi-tv .ztv-recovery button:focus{outline:3px solid #fff;outline-offset:3px}\n";document.head.append(style);
 const app=/\bZorviTV\//i.test(navigator.userAgent)||new URLSearchParams(location.search).get('app')==='firetv';
 if(app)document.documentElement.classList.add('ztv-app-safe');
 const shell=document.querySelector('.tv-shell');const pairing=document.getElementById('tvPairDialog');
 const locale=document.getElementById('tvLanguageDialog');const home=document.querySelector('.tv-header [data-tv-view="home"]');
 if(!shell||!home)return;
 const locked=()=>{try{return Boolean(window.ZorviTVPairing?.isLocked?.()||(pairing&&!pairing.hidden))}catch(_){return Boolean(pairing&&!pairing.hidden)}};
 const player=()=>Boolean(document.querySelector('.zpv-overlay'));
 const canRecover=()=>!locked()&&!player()&&(!locale||locale.hidden);
 function recover(){
   if(locked()){window.ZorviTVPairing?.focus?.();return;}
   if(player())return;
   if(locale&&!locale.hidden){if(!locale.contains(document.activeElement))locale.querySelector('select,button')?.focus({preventScroll:true});return;}
   if(shell.hasAttribute('inert'))shell.removeAttribute('inert');
   document.documentElement.classList.remove('tv-playing');
   if(document.activeElement===document.body||document.activeElement===document.documentElement||
       !document.activeElement?.isConnected||document.activeElement?.closest?.('[hidden],[inert]')){
      home.focus({preventScroll:true});
   }
 }
 // When a nav item is reached by the D-pad, make it visible inside the bounded nav lane.
 const nav=shell.querySelector('.tv-nav');
 nav?.addEventListener('focusin',event=>{
   const item=event.target;
   if(!item||!nav.contains(item))return;
   const lane=nav.getBoundingClientRect(),target=item.getBoundingClientRect();
   if(target.left<lane.left+4)nav.scrollLeft+=target.left-lane.left-4;
   else if(target.right>lane.right-4)nav.scrollLeft+=target.right-lane.right+4;
 });
 function fallback(key){
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','MediaPlay','MediaPause','MediaPlayPause'].includes(key))return false;
   if(locked()){
     document.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
     // Pairing's own key handler activates buttons. Do not double-submit logins.
     if(key==='Enter'&&!window.ZorviTVPairing){const a=document.activeElement;if(a?.tagName==='BUTTON'&&pairing?.contains(a))a.click();}
     return true;
   }
   recover();
   if(locale&&!locale.hidden){document.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));return true;}
   const controls=[...shell.querySelectorAll('.tv-header button:not([disabled]),.tv-header a[href]')].filter(x=>!x.hidden&&x.getClientRects().length);
   const i=controls.indexOf(document.activeElement);
   if(key==='Enter'){if(i>=0)controls[i].click();return true;}
   if(key==='ArrowLeft'||key==='ArrowRight'){const next=controls[Math.max(0,Math.min(controls.length-1,(i<0?0:i)+(key==='ArrowRight'?1:-1)))];next?.focus({preventScroll:true});return true;}
   if(key==='ArrowDown'){(shell.querySelector('.tv-hero button:not([hidden])')||shell.querySelector('.tv-card'))?.focus({preventScroll:true});return true;}
   if(key==='ArrowUp'){home.focus({preventScroll:true});return true;}
   return true;
 }
 if(typeof window.zorviTvRemoteKey!=='function')window.zorviTvRemoteKey=fallback;
 let failures=0;
 window.addEventListener('error',e=>{if(String(e.filename||'').includes('zorvi-tv'))failures++});
 window.addEventListener('unhandledrejection',()=>{failures++});
 function recoveryPanel(){
   if(!app||locked()||player()||window.ZorviTVMainReady)return;
   if(document.getElementById('ztvRecovery'))return;
   const panel=document.createElement('section');panel.id='ztvRecovery';panel.className='ztv-recovery';
   panel.setAttribute('role','alert');
   const heading=document.createElement('h2');heading.textContent='TV navigation needs a restart';
   const info=document.createElement('p');info.textContent='Zorvi did not finish starting. Try a reduced home screen if this device becomes unresponsive.';
   const actions=document.createElement('div');actions.className='ztv-recovery-actions';
   const safe=document.createElement('button');safe.textContent='Open lighter home';safe.addEventListener('click',()=>location.assign('/tv?app=firetv&tvSafe=1'));
   const reload=document.createElement('button');reload.textContent='Retry loading';reload.addEventListener('click',()=>location.reload());
   actions.append(safe,reload);panel.append(heading,info,actions);document.body.append(panel);safe.focus({preventScroll:true});
 }
 // Browser reopening a stale player can leave the shell inert even though the player is gone.
 window.addEventListener('pageshow',()=>{if(canRecover())recover();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&canRecover())recover();});
 document.addEventListener('keydown',()=>{if(canRecover()&&shell.hasAttribute('inert'))recover();},true);
 window.setTimeout(()=>{if(canRecover())recover();if(app&&window.zorviTvRemoteKey===fallback)recoveryPanel();},3200);
 window.setTimeout(()=>{if(app&&!window.ZorviTVMainReady)recoveryPanel();},8000);
})();
