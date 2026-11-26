/* Shared preference bootstrap, loaded before the page paints. */
(function(){
'use strict';
if(location.hostname.toLowerCase()!=='zorvi.onrender.com')return;
const script=document.currentScript,kind=script?.dataset.zsitePage||'';
if(!kind||/ZorviTV|Fire TV|AFT[A-Z0-9]/i.test(navigator.userAgent))return;
if(kind==='viewing-profiles'){
 const target=new URLSearchParams(location.search).get('return')||new URLSearchParams(location.search).get('next')||'';
 if(/^\/(tv(?:\/|\?|$)|firetv(?:\/|\?|$)|cinema(?:\/|\?|$)|zorvi-tv\.html)/.test(target))return;
}
const root=document.documentElement,key='zorvi:browse-style:v1',choices=[['zorvi','Original Zorvi'],['netflix','Netflix-inspired'],['prime','Prime Video-inspired']];
const valid=v=>choices.some(([id])=>id===v);
function read(){try{const s=localStorage.getItem(key);return valid(s)?s:'zorvi';}catch{return 'zorvi';}}
function apply(value){const style=valid(value)?value:'zorvi';root.dataset.zsiteStyle=style;return style;}
root.classList.add('zsite-style');root.dataset.zsitePage=kind;apply(read());
const styleNames={zorvi:'Original Zorvi',netflix:'Netflix-inspired',prime:'Prime Video-inspired'};
function setStyle(value){
 const style=apply(value);try{localStorage.setItem(key,style);}catch{}
 if(kind==='browse'){root.dataset.zstyle=style;window.dispatchEvent(new Event('zorvi:browse-style-changed'));}
 window.dispatchEvent(new CustomEvent('zorvi:site-style-changed',{detail:{style}}));
 return style;
}
function mountAppearance(host){
 if(!host||host.querySelector('.zsite-appearance'))return;
 const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt)e.textContent=txt;return e;};
 const section=make('section','zsite-appearance');section.setAttribute('aria-label','Website interface');
 const heading=make('div','zsite-appearance-heading');heading.append(make('h3','','Website interface'),make('p','','Choose your interface anytime. Your account, saved titles and viewing progress stay the same. This choice is saved on this browser or device.'));
 const cards=make('div','zsite-appearance-options'),buttons=[];
 const info={netflix:['Cinema','Compact navigation, wide artwork and clean browsing rows.'],prime:['Prime Video','Spacious collections, navy surfaces and detailed cards.'],zorvi:['Zorvi','The original purple galaxy with customizable colors and layouts.']};
 for(const id of ['netflix','prime','zorvi']){
  const b=make('button','zsite-look');b.type='button';b.dataset.look=id;
  const visual=make('span','zsite-look-preview');visual.dataset.look=id;visual.setAttribute('aria-hidden','true');
  const bar=make('span','zsite-look-bar');bar.append(make('b','','ZORVI'),make('i'),make('i'),make('i'));
  const hero=make('span','zsite-look-hero');const copy=make('span','zsite-look-hero-copy');copy.append(make('b','','Featured'),make('i'),make('em','','Play'));hero.append(copy);
  const rail=make('span','zsite-look-rail');for(let i=0;i<4;i++)rail.append(make('i'));
  visual.append(bar,hero,rail);
  const label=make('span','zsite-look-copy');const top=make('span','zsite-look-top');top.append(make('strong','',styleNames[id]),make('span','zsite-look-check','Selected'));label.append(top,make('small','',info[id][1]));
  b.append(visual,label);b.addEventListener('click',()=>setStyle(id));buttons.push(b);cards.append(b);
 }
 const note=make('p','zsite-appearance-note');note.setAttribute('role','status');
 section.append(heading,cards,note);host.prepend(section);
 const sync=()=>{const style=root.dataset.zsiteStyle;for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.look===style));note.textContent=styleNames[style]+' is active on this browser.'+(style==='zorvi'?' Customize the original design below.':' This interface uses its own layout and colors.');};
 window.addEventListener('zorvi:site-style-changed',sync);sync();
}
window.ZorviSiteExperience=Object.freeze({mountAppearance,setStyle});

window.addEventListener('storage',e=>{if(e.key===key||e.key===null){const style=apply(read());if(kind==='browse'&&root.dataset.zstyle!==style){root.dataset.zstyle=style;window.dispatchEvent(new Event('zorvi:browse-style-changed'));}window.dispatchEvent(new CustomEvent('zorvi:site-style-changed',{detail:{style}}));}});
window.addEventListener('zorvi:browse-style-changed',()=>apply(root.dataset.zstyle||read()));
function mount(){
 if(kind==='browse'||root.classList.contains('vp-tv')||root.classList.contains('zorvi-tv')||document.querySelector('[data-zsite-style-control]'))return;
 const header=document.querySelector(kind==='live'?'.zwlt-nav':'header, .masthead, .topbar, .bar, .pv-top, .vp-top, .zl-nav, .top');
 const host=kind==='lists'?document.querySelector('.zl-nav')||header:header;
 const control=document.createElement('a');control.className='zsite-style-control zsite-style-link';control.dataset.zsiteStyleControl='';control.href='/profile/settings#appearance';control.textContent='Appearance';control.setAttribute('aria-label','Change website interface');

 if(host){host.append(control);host.classList.add('zsite-style-host');}
 else{const main=document.querySelector('main')||document.body;const row=document.createElement('div');row.className='zsite-standalone-control';row.append(control);main.prepend(row);}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
