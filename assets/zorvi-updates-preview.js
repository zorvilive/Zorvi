/* Zorvi web: relevant viewer updates in an accessible in-page popup. */
(() => {
  'use strict';
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) return;
  const entries=[
    {icon:'✧',tone:'gold',featured:true,badge:'NEW LOOK',date:'NOV 22',title:'A galaxy made for Zorvi',
      desc:'Founder’s Galaxy brings animated stars, glowing gold details and a new look. Members can turn it on or off in Appearance settings.',
      action:'Try the Founder theme',href:'/profile/settings#appearance'},
    {icon:'✦',tone:'violet',badge:'YOUR IDEAS',date:'NOV 22',title:'Request what you want next',
      desc:'Missing a movie or show? You can now request it—or suggest a feature you would love to see on Zorvi.',
      action:'Make a request',href:'/?request=1'},
    {icon:'▣',tone:'blue',badge:'TV APP',date:'NOV 21',title:'Zorvi on Fire TV',
      desc:'The Fire TV app has an official downloadable release. Our new guide makes setup simpler, with the right steps for your device.',
      action:'Get the app',href:'/get-app#fire-tv'},
    {icon:'♡',tone:'pink',badge:'WATCH TOGETHER',date:'NOV 18',title:'Movie night, together',
      desc:'Watch a movie or series with friends in a shared room. The host can control playback and sync everyone’s viewing.',
      action:'Find something to watch',href:'/?search=1'},
    {icon:'◉',tone:'violet',badge:'PERSONALIZE',date:'NOVEMBER',title:'Make Zorvi yours',
      desc:'Pick your colors and layout using Appearance settings, while keeping your account, watchlist and familiar controls.',
      action:'Customize Zorvi',href:'/profile/settings#appearance'}
  ];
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
      const icon=element('span','zvu-card-icon'+(data.tone==='gold'?'':' '+data.tone),data.icon);
      icon.setAttribute('aria-hidden','true');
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