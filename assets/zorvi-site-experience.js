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
let select;
function apply(value){const style=valid(value)?value:'zorvi';root.dataset.zsiteStyle=style;if(select)select.value=style;return style;}
root.classList.add('zsite-style');root.dataset.zsitePage=kind;apply(read());
window.addEventListener('storage',e=>{if(e.key===key||e.key===null)apply(read());});
window.addEventListener('zorvi:browse-style-changed',()=>apply(root.dataset.zstyle||read()));
function mount(){
 if(kind==='browse'||root.classList.contains('vp-tv')||root.classList.contains('zorvi-tv')||document.querySelector('[data-zsite-style-control]'))return;
 const header=document.querySelector(kind==='live'?'.zwlt-nav':'header, .masthead, .topbar, .bar, .pv-top, .vp-top, .zl-nav, .top');
 const host=kind==='lists'?document.querySelector('.zl-nav')||header:header;
 const control=document.createElement('label');control.className='zsite-style-control';control.dataset.zsiteStyleControl='';
 const label=document.createElement('span');label.textContent='Style';select=document.createElement('select');select.setAttribute('aria-label','Website interface style');
 for(const [id,name] of choices){const option=document.createElement('option');option.value=id;option.textContent=name;select.append(option);}
 select.value=root.dataset.zsiteStyle;
 select.addEventListener('change',()=>{const style=apply(select.value);try{localStorage.setItem(key,style);}catch{}window.dispatchEvent(new CustomEvent('zorvi:site-style-changed',{detail:{style}}));});
 control.append(label,select);
 if(host){host.append(control);host.classList.add('zsite-style-host');}
 else{const main=document.querySelector('main')||document.body;const row=document.createElement('div');row.className='zsite-standalone-control';row.append(control);main.prepend(row);}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
