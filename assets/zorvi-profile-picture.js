(() => {
'use strict';
if(window.ZorviProfilePictures||!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()))return;
window.ZorviProfilePictures=true;
const key='zorvi:viewing-profile:v1';
const directSelector='#openAccount,#tvProfileButton,.profile-hero>.avatar';
const navSelector='.zorvi-mobile-dock a[href="/profile"],.zwlt-mobile-nav a[href="/profile"],.zwlt-user[href="/profile"],[data-zvp-nav]';
const original=new WeakMap(),navFrames=new Map(),activeFrames=new Set(),failed=new Set();
let verified=null,generation=0,queued=false,checking=null;
function read(){
 try{const p=JSON.parse(sessionStorage.getItem(key)||'null');return p&&typeof p.account==='string'&&typeof p.avatar==='string'&&(p.id==='main'||/^[1-9]\d{0,15}$/.test(p.id))?p:null}catch{return null}
}
function same(a,b){return !!a&&!!b&&a.account===b.account&&a.id===b.id&&a.avatar===b.avatar}
function uploadedId(p){return p&&p.avatar==='upload:'+p.id&&(p.id==='main'||/^[1-9]\d{0,15}$/.test(p.id))?p.id:null}
function restore(frame){
 const old=original.get(frame);
 if(old){frame.replaceChildren(...old.children);if(old.background)frame.style.setProperty('background',old.background);else frame.style.removeProperty('background');frame.classList.remove('zvp-picture-frame');delete frame.dataset.zvpPicture;original.delete(frame);}
 activeFrames.delete(frame);
}
function clear(){
 for(const frame of activeFrames)restore(frame);
 for(const [link,info] of navFrames){if(info.frame.isConnected)info.frame.replaceWith(...info.replaced);link.classList.remove('zvp-profile-link-inline');}
 navFrames.clear();
}
function paint(frame,p){
 const catalog=window.ZorviAvatarCatalog,choice=catalog?.parse(p.avatar),profileId=uploadedId(p),picture=profileId?p.avatar:choice?.value;
 if(!picture||failed.has(picture))return;
 const existing=frame.querySelector(':scope > .zvp-picture-art');
 if(frame.dataset.zvpPicture===picture&&existing)return;
 if(!original.has(frame))original.set(frame,{children:[...frame.childNodes].map(n=>n.cloneNode(true)),background:frame.style.getPropertyValue('background')});
 let art;
 if(profileId){art=document.createElement('img');art.src='/api/viewing-profiles/'+encodeURIComponent(profileId)+'/avatar';}
 else{const template=document.createElement('template');template.innerHTML=catalog.svg(choice.value);art=template.content.firstElementChild;}
 if(!art)return;
 art.classList.add('zvp-picture-art');art.setAttribute('aria-hidden','true');
 if(art.tagName==='IMG'){art.alt='';art.addEventListener('error',()=>{if(frame.dataset.zvpPicture===picture&&art.isConnected){failed.add(picture);clear()}},{once:true})}
 frame.classList.add('zvp-picture-frame');frame.dataset.zvpPicture=picture;
 frame.style.background=choice?'linear-gradient(145deg,'+catalog.colors[choice.color].join(',')+')':'linear-gradient(145deg,#ab75ff,#442073)';
 frame.replaceChildren(art);activeFrames.add(frame);
}
function nav(link,p){
 let info=navFrames.get(link);
 if(info&&!info.frame.isConnected){navFrames.delete(link);info=null}
 if(!info){
  const frame=document.createElement('span');frame.className='zvp-nav-picture';frame.setAttribute('aria-hidden','true');
  const icon=link.querySelector(':scope > svg,:scope > [data-zvp-placeholder]');
  const replaced=icon?[icon.cloneNode(true)]:[];
  if(icon)icon.replaceWith(frame);
  else {link.prepend(frame);if(!link.closest('.zorvi-mobile-dock,.zwlt-mobile-nav'))link.classList.add('zvp-profile-link-inline');}
  info={frame,replaced};navFrames.set(link,info);
 }
 paint(info.frame,p);
}
function render(){
 const p=read();if(!same(p,verified)){clear();return}
 if(!window.ZorviAvatarCatalog)return;
 const choice=window.ZorviAvatarCatalog.parse(p.avatar),custom=uploadedId(p);if((!custom&&!choice)||(custom&&failed.has(p.avatar))||(!custom&&failed.has(choice?.value))){clear();return;}
 for(const frame of [...activeFrames])if(!frame.isConnected){activeFrames.delete(frame);original.delete(frame)}
 for(const [link] of navFrames)if(!link.isConnected)navFrames.delete(link);
 for(const frame of document.querySelectorAll(directSelector))paint(frame,p);
 for(const link of document.querySelectorAll(navSelector))nav(link,p);
}
function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;render()})}
async function verify(){
 const p=read();if(!p){generation++;checking=null;verified=null;clear();return}
 if(same(p,verified)){schedule();return}
 if(checking&&same(checking,p))return;
 checking=p;const revision=++generation;
 try{
  const res=await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});
  const data=res.ok?await res.json():null;
  if(revision!==generation||!same(p,read()))return;
  verified=data?.user?.id!=null&&String(data.user.id)===p.account?p:null;
  schedule();
 }catch{if(revision===generation){verified=null;clear()}}
 finally{if(revision===generation)checking=null}
}
function boot(){
 const css=document.createElement('link');css.rel='stylesheet';css.href='/assets/zorvi-profile-picture.css?v=profile-image-upload-20261209';document.head.append(css);
 const catalog=document.createElement('script');catalog.src='/assets/zorvi-avatar-catalog.js?v=photos-20261125';catalog.onload=schedule;
 if(!window.ZorviAvatarCatalog)document.head.append(catalog);
 const observer=new MutationObserver(schedule);observer.observe(document.body,{childList:true,subtree:true});
 document.addEventListener('zorvi:account',()=>{verified=null;void verify()});
 window.addEventListener('pageshow',()=>{verified=null;void verify()});
 window.addEventListener('focus',()=>{verified=null;void verify()});
 window.addEventListener('storage',e=>{if(e.key===key){verified=null;void verify()}});
 // Retain observer across back-forward cache restores; normal navigation destroys the document.
 void verify();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
