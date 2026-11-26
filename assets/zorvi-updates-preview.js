/* Recent Updates premium SVG artwork on all Zorvi website domains. */
(() => {
  'use strict';
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) return;
  const entries=[
    {icon:'✧',symbol:'founder',tone:'gold',featured:true,badge:'NEW LOOK',date:'NOV 22',title:'A galaxy made for Zorvi',
      desc:'Founder’s Galaxy brings animated stars, glowing gold details and a new look. Members can turn it on or off in Appearance settings.',
      action:'Try the Founder theme',href:'/profile/settings#appearance'},
    {icon:'✦',symbol:'ideas',tone:'violet',badge:'YOUR IDEAS',date:'NOV 22',title:'Request what you want next',
      desc:'Missing a movie or show? You can now request it—or suggest a feature you would love to see on Zorvi.',
      action:'Make a request',href:'/?request=1'},
    {icon:'▣',symbol:'tv',tone:'blue',badge:'TV APP',date:'NOV 21',title:'Zorvi on Fire TV',
      desc:'The Fire TV app has an official downloadable release. Our new guide makes setup simpler, with the right steps for your device.',
      action:'Get the app',href:'/get-app#fire-tv'},
    {icon:'♡',symbol:'together',tone:'pink',badge:'WATCH TOGETHER',date:'NOV 18',title:'Movie night, together',
      desc:'Watch a movie or series with friends in a shared room. The host can control playback and sync everyone’s viewing.',
      action:'Find something to watch',href:'/?search=1'},
    {icon:'◉',symbol:'personalize',tone:'violet',badge:'PERSONALIZE',date:'NOVEMBER',title:'Make Zorvi yours',
      desc:'Pick your colors and layout using Appearance settings, while keeping your account, watchlist and familiar controls.',
      action:'Customize Zorvi',href:'/profile/settings#appearance'}
  ];
  // Always display the newest five highlights. Add new announcements at the front:
  // introducing a new one automatically retires the oldest visible update.
  const MAX_VISIBLE_UPDATES = 5;
  // Approved for all Zorvi website domains: newest entry replaces oldest.
  entries[0].featured = false;
  entries.unshift({
    icon:'↓',symbol:'download',tone:'blue',featured:true,badge:'FIRE TV UPDATE',date:'NOV 22',
    title:'Zorvi TV just got better',
    desc:'Our Fire TV app has a fresh update! Enjoy a smaller download, smoother remote navigation and easier sign-in or account creation right on your TV. Already have Zorvi? Install the latest version to enjoy the improvements.',
    action:'Get the updated app',href:'/get-app#fire-tv'
  });
  entries.splice(MAX_VISIBLE_UPDATES);
  // Newest feature replaces the oldest highlight, keeping exactly five.
  entries[0].featured = false;
  entries.unshift({
    icon:'◎',symbol:'language',tone:'violet',featured:true,badge:'LANGUAGES',date:'NOV 23',
    title:'Zorvi now speaks your language',
    desc:'Choose from 13 languages for Zorvi’s menus and available translated title details. Change your language whenever you like in Language or Account Settings—your choice is saved to your account.',
    action:'Choose your language',href:'/?language=1'
  });
  entries.splice(MAX_VISIBLE_UPDATES);
  // Latest viewer-facing update replaces the oldest visible highlight.
  entries[0].featured = false;
  entries.unshift({
    icon:'⚑',symbol:'sports',tone:'violet',featured:true,badge:'LIVE SPORTS',date:'NOV 24',
    title:'Live sports, all in one place',
    desc:'Explore worldwide live sports from the Live TV country picker. Browse football, basketball, American football and more by sport or competition, with live and upcoming events and a guide that refreshes every minute.',
    action:'Explore Live Sports',href:'/livetv'
  });
  entries.splice(MAX_VISIBLE_UPDATES);
  // Stability release: replace the oldest highlight, preserving five visible updates.
  entries[0].featured = false;
  entries.unshift({
    icon:'◉',symbol:'personalize',tone:'violet',featured:true,badge:'EXPERIENCE UPDATE',date:'NOV 26',
    title:'A smoother Zorvi experience',
    desc:'Make Zorvi yours with three distinct interfaces: Original Zorvi, Netflix-inspired and Prime-inspired. This update also improves browsing, profile loading and Fire TV navigation, with refreshed home collections and easier access to your favorite titles.',
    action:'Explore your appearance options',href:'/profile/settings#appearance'
  });
  entries.splice(MAX_VISIBLE_UPDATES);
  // Five bespoke vector logos shared by both Zorvi web domains.
  const previewIcons = ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  const richIcons=Object.freeze({"founder":"<svg viewBox=\"0 0 64 64\" role=\"presentation\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"32\" cy=\"32\" r=\"17\" stroke-opacity=\".22\" stroke-dasharray=\"2 5\"/><circle cx=\"32\" cy=\"32\" r=\"10.8\" fill=\"currentColor\" fill-opacity=\".15\" stroke-opacity=\".65\"/><path d=\"M25 28c5-8 14-8 18-2M23 34c7 7 13 8 19 2\" stroke-opacity=\".48\"/><ellipse class=\"zvu-symbol-orbit\" cx=\"32\" cy=\"32\" rx=\"23\" ry=\"9.3\" transform=\"rotate(-27 32 32)\" stroke-width=\"2\"/><path class=\"zvu-symbol-glint\" d=\"M32 5v7m-3.5-3.5h7M47 12v5m-2.5-2.5h5\"/><path d=\"m29 30 3-6 3 6 6 2-6 3-3 6-3-6-6-3z\" fill=\"currentColor\" fill-opacity=\".86\" stroke=\"none\"/></svg>","ideas":"<svg viewBox=\"0 0 64 64\" role=\"presentation\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M13 18c0-3.5 2.7-6 6.2-6H43c3.5 0 6 2.5 6 6v20c0 3.4-2.5 6-6 6H29L19 52v-8c-3.5-.3-6-2.7-6-6V18z\" fill=\"currentColor\" fill-opacity=\".10\"/><path d=\"m31 20 2.8 6.2L40 29l-6.2 2.8L31 38l-2.8-6.2L22 29l6.2-2.8z\" fill=\"currentColor\" fill-opacity=\".78\" stroke=\"none\"/><path class=\"zvu-symbol-glint\" d=\"M49 9v7m-3.5-3.5h7M52 44v6m-3-3h6\"/><path d=\"M21 45v5l7-6\" stroke-opacity=\".55\"/></svg>","tv":"<svg viewBox=\"0 0 64 64\" role=\"presentation\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"9\" y=\"15\" width=\"46\" height=\"32\" rx=\"6.7\" fill=\"currentColor\" fill-opacity=\".10\"/><rect x=\"14.2\" y=\"20.1\" width=\"35.6\" height=\"22\" rx=\"4.5\" stroke-opacity=\".70\"/><path d=\"m28 25.8 12 5.2-12 6.2z\" fill=\"currentColor\" fill-opacity=\".86\" stroke-width=\".8\"/><path d=\"M24 53h16m-8-6v6\" stroke-width=\"2.1\"/><path class=\"zvu-symbol-glint\" d=\"M5 11v6m-3-3h6M54 7v8m-4-4h8\"/><path d=\"M19 24c3-2 8-3 11-3\" stroke-opacity=\".52\"/></svg>","together":"<svg viewBox=\"0 0 64 64\" role=\"presentation\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"7.2\" y=\"15\" width=\"49.6\" height=\"35\" rx=\"8.4\" fill=\"currentColor\" fill-opacity=\".10\"/><circle cx=\"23.5\" cy=\"27.7\" r=\"5.3\"/><circle cx=\"40.5\" cy=\"27.7\" r=\"5.3\"/><path d=\"M14.5 42c0-5.1 3.5-8.5 9-8.5 5 0 8.5 3.4 8.5 8.5M32 42c0-5.1 3.5-8.5 8.5-8.5 5.5 0 9 3.4 9 8.5\" stroke-opacity=\".75\"/><path d=\"m31.9 22.5 3-3.1c1.5-1.4 4-.9 4.4 1.1.6 2-1.7 4.1-7.4 8.4-5.7-4.3-8-6.4-7.4-8.4.5-2 2.9-2.5 4.4-1.1z\" fill=\"currentColor\" fill-opacity=\".8\" stroke=\"none\"/><path class=\"zvu-symbol-glint\" d=\"M54 8v7m-3.5-3.5h7M10 51v5m-2.5-2.5h5\"/></svg>","personalize":"<svg viewBox=\"0 0 64 64\" role=\"presentation\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"10\" y=\"13\" width=\"44\" height=\"39\" rx=\"9\" fill=\"currentColor\" fill-opacity=\".10\"/><path d=\"M18 24h28M18 33h28M18 42h28\" stroke-opacity=\".58\"/><circle cx=\"27.5\" cy=\"24\" r=\"4.1\" fill=\"currentColor\" stroke-width=\".7\"/><circle cx=\"40.5\" cy=\"33\" r=\"4.1\" fill=\"currentColor\" stroke-width=\".7\"/><circle cx=\"25\" cy=\"42\" r=\"4.1\" fill=\"currentColor\" stroke-width=\".7\"/><path class=\"zvu-symbol-glint\" d=\"M51 7v7m-3.5-3.5h7M8 52v5m-2.5-2.5h5\"/></svg>"});
  const sportsIcon='<svg viewBox="0 0 64 64" role="presentation" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 13h22v13c0 8-4.8 13-11 13s-11-5-11-13z" fill="currentColor" fill-opacity=".14"/><path d="M21 17H12v5c0 7 4 11 12 12m19-17h9v5c0 7-4 11-12 12M32 39v9m-10 5h20m-16-5h12"/><path d="m32 19 2 4 4.5.6-3.3 3.2.8 4.5-4-2.1-4 2.1.8-4.5-3.3-3.2 4.5-.6z" fill="currentColor" fill-opacity=".8" stroke="none"/><path class="zvu-symbol-glint" d="M52 7v8m-4-4h8M10 44v6m-3-3h6"/></svg>';
  const languageIcon='<svg viewBox="0 0 64 64" role="presentation" focusable="false" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="32" cy="32" r="22" fill="currentColor" fill-opacity=".1"/><path d="M10 32h44M32 10c-8 8-12 16-12 22s4 14 12 22c8-8 12-16 12-22S40 18 32 10zM16 22h32M16 42h32"/><path d="M45 9v8m-4-4h8" stroke-opacity=".85"/></svg>';
  const downloadIcon="<svg viewBox=\"0 0 64 64\" role=\"presentation\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"8\" y=\"12\" width=\"48\" height=\"35\" rx=\"7\" fill=\"currentColor\" fill-opacity=\".11\"/><path d=\"M20 52h24m-12-5v5\" stroke-opacity=\".7\"/><path d=\"M32 18v17m-7-7 7 7 7-7\" stroke-width=\"2.7\"/><path d=\"M22 38v2h20v-2\" stroke-opacity=\".7\"/><path class=\"zvu-symbol-glint\" d=\"M52 6v7m-3.5-3.5h7M8 7v5m-2.5-2.5h5\"/><circle cx=\"49\" cy=\"43\" r=\"4.2\" fill=\"currentColor\" fill-opacity=\".75\" stroke=\"none\"/></svg>";
  let overlay=null,closeButton=null,lastFocus=null;
  function element(tag,cls,txt){
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(typeof txt==='string')e.textContent=txt;
    return e;
  }
  function create(){
    if(overlay)return;
    overlay=element('div','zvu-modal');overlay.id='zvuUpdatesDialog';overlay.hidden=true;
    if(previewIcons)overlay.classList.add('zvu-icons-v2');
    overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
    overlay.setAttribute('aria-labelledby','zvuTitle');overlay.setAttribute('aria-describedby','zvuSubtitle');
    overlay.innerHTML=
      '<div class="zvu-panel" tabindex="-1">'+
       '<header class="zvu-head"><div>'+
        '<span class="zvu-kicker">ZORVI · RECENT UPDATES</span>'+
        '<h2 id="zvuTitle">What’s <em>new on Zorvi?</em></h2>'+
        '<p class="zvu-desc" id="zvuSubtitle">Big improvements worth knowing about—only the features you can enjoy.</p>'+
       '</div><button type="button" class="zvu-close" aria-label="Close recent updates">×</button></header>'+
       '<div class="zvu-scroll" tabindex="0"><p class="zvu-section-note">Latest highlights</p>'+
        '<ul class="zvu-updates"></ul></div>'+
       '<footer class="zvu-footer"><span>Updates that matter to viewers.</span>'+
        '<button type="button" class="zvu-done">Got it</button></footer>'+
      '</div>';
    const list=overlay.querySelector('.zvu-updates');
    for(const data of entries){
      const li=element('li','zvu-card'+(data.featured?' featured':''));
      const icon=element('span','zvu-card-icon'+(data.tone==='gold'?'':' '+data.tone),previewIcons?'':data.icon);
      icon.setAttribute('aria-hidden','true');
      if(previewIcons) {
        icon.classList.add('zvu-card-icon-v2');
        icon.innerHTML=data.symbol==='language'?languageIcon:
          data.symbol==='download'?downloadIcon:data.symbol==='sports'?sportsIcon:(richIcons[data.symbol]||'');
      }
      const main=element('div','zvu-card-main');
      const meta=element('div','zvu-date');meta.append(element('strong','',data.badge),element('span','',data.date));
      const title=element('h3','',data.title);
      const desc=element('p','',data.desc);
      const link=element('a','',data.action+' ↗');link.href=data.href;
      main.append(meta,title,desc,link);li.append(icon,main);list.append(li);
    }
    closeButton=overlay.querySelector('.zvu-close');
    closeButton.addEventListener('click',close);
    overlay.querySelector('.zvu-done').addEventListener('click',close);
    overlay.addEventListener('click',event=>{if(event.target===overlay)close();});
    overlay.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();close();return;}
      if(event.key!=='Tab')return;
      const controls=[...overlay.querySelectorAll('button:not([disabled]),a[href],.zvu-scroll[tabindex]')];
      const first=controls[0],last=controls[controls.length-1];
      if(!first||!last)return;
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    });
    document.body.append(overlay);
  }
  function open(){
    if(!document.body)return;
    create();
    if(!overlay.hidden)return;
    lastFocus=document.activeElement;overlay.hidden=false;
    document.body.classList.add('zvu-open');
    closeButton.focus({preventScroll:true});
    try{
      const url=new URL(location.href);
      if(url.searchParams.has('updates')){
        url.searchParams.delete('updates');
        history.replaceState(history.state,'',url.pathname+url.search+url.hash);
      }
    }catch(_){}
  }
  function close(){
    if(!overlay||overlay.hidden)return;
    overlay.hidden=true;document.body.classList.remove('zvu-open');
    if(lastFocus&&lastFocus.isConnected&&typeof lastFocus.focus==='function')
      lastFocus.focus({preventScroll:true});
  }
  window.ZorviUpdates=Object.freeze({open,close});
  document.addEventListener('zorvi:updates:open',open);
  document.addEventListener('click',event=>{
    const target=event.target.closest?.('[data-zorvi-updates-open]');
    if(!target)return;
    event.preventDefault();
    open();
  });
  function boot(){if(new URLSearchParams(location.search).get('updates')==='1')open();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();