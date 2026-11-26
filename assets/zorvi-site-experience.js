/* Shared preference bootstrap, loaded before the page paints. */
(function(){
'use strict';
if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()))return;
const script=document.currentScript,kind=script?.dataset.zsitePage||'';
const ua=navigator.userAgent||'',mobilePreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
const tvDevice=/Fire[ -]?TV|\bAFT[A-Z0-9]{3,}\b|Android[ -]?TV|GoogleTV|SHIELD Android TV|BRAVIA|SMART[ -]?TV|HbbTV|Tizen|webOS|Roku|Vega[ -]?OS/i.test(ua);
const shortSide=Math.min(Number(window.screen?.width)||innerWidth,Number(window.screen?.height)||innerHeight);
const phoneApp=mobilePreview&&/ZorviTV/i.test(ua)&&/Android/i.test(ua)&&!tvDevice&&((navigator.maxTouchPoints>0&&shortSide<=1050)||(/Mobile|Phone/i.test(ua)&&shortSide<=700));
if(!kind||tvDevice||(/ZorviTV/i.test(ua)&&!phoneApp))return;
if(kind==='viewing-profiles'){
 const target=new URLSearchParams(location.search).get('return')||new URLSearchParams(location.search).get('next')||'';
 if(/^\/(tv(?:\/|\?|$)|firetv(?:\/|\?|$)|cinema(?:\/|\?|$)|zorvi-tv\.html)/.test(target))return;
}
const root=document.documentElement,key='zorvi:browse-style:v1',choices=[['zorvi','Original Zorvi'],['netflix','Netflix-inspired'],['prime','Prime Video-inspired']];
const valid=v=>choices.some(([id])=>id===v);
function read(){try{const s=localStorage.getItem(key);return valid(s)?s:'zorvi';}catch{return 'zorvi';}}
function apply(value){const style=valid(value)?value:'zorvi';root.dataset.zsiteStyle=style;return style;}
root.classList.add('zsite-style');if(mobilePreview)root.classList.add('zs-mobile-refinement');root.dataset.zsitePage=kind;apply(read());
const styleNames={zorvi:'Original Zorvi',netflix:'Netflix-inspired',prime:'Prime Video-inspired'};
function setStyle(value){
 const style=apply(value);try{localStorage.setItem(key,style);localStorage.setItem('zorvi:interface-intro:v1','1');}catch{}
 if(kind==='browse'){root.dataset.zstyle=style;window.dispatchEvent(new Event('zorvi:browse-style-changed'));}
 window.dispatchEvent(new CustomEvent('zorvi:site-style-changed',{detail:{style}}));
 return style;
}
// One shared, illustrative preview renderer for onboarding and Appearance settings.
let previewRequest=null;
const previewNodes=new Set();
function previewEl(tag,cls,copy){const n=document.createElement(tag);if(cls)n.className=cls;if(copy)n.textContent=copy;return n;}
function previewImage(path,size){return typeof path==='string'&&/^\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(path)?'https://image.tmdb.org/t/p/'+size+path:'';}
function previewArt(src,cls){const img=previewEl('img',cls);img.alt='';img.decoding='async';img.draggable=false;img.addEventListener('error',()=>{img.hidden=true;});if(src)img.src=src;else img.hidden=true;return img;}
function renderInterfacePreview(node,items=[]){
 const style=node.dataset.look,original=style==='zorvi',prime=style==='prime';
 const hero=items.find(x=>x.backdrop_path)||null;
 const nav=previewEl('span','zip-nav');nav.append(previewEl('b','zip-brand',original?'ZORVI ✦':'ZORVI'));
 for(const word of ['Home','Movies','TV Shows',prime?'My Stuff':'My List'])nav.append(previewEl('span','zip-nav-link',word));
 nav.append(previewEl('span','zip-nav-search','⌕'));
 const stage=previewEl('span','zip-hero');
 stage.append(previewArt(previewImage(hero?.backdrop_path,'w780')||'/assets/hero.webp','zip-backdrop'));
 const copy=previewEl('span','zip-hero-copy');copy.append(previewEl('span','zip-kicker',original?'✦ FEATURED ON ZORVI':prime?'FEATURED':'TOP PICKS'),previewEl('b','zip-hero-name',hero?.title||hero?.name||'Discover your next favourite'),previewEl('span','zip-hero-meta',hero?[(hero.release_date||hero.first_air_date||'').slice(0,4),hero.media_type==='tv'?'Series':'Movie'].filter(Boolean).join(' · '):'Movies & TV Shows'));
 const actions=previewEl('span','zip-actions');actions.append(previewEl('span','zip-play','▶ Play'),previewEl('span','zip-info',prime?'+':'ⓘ More info'));copy.append(actions);stage.append(copy);
 if(original){const poster=previewArt(previewImage(hero?.poster_path,'w342'),'zip-hero-poster');stage.append(poster);}
 if(prime){const icons=previewEl('span','zip-quick-icons','⌕\n▦\n▣');stage.append(icons);}
 const shelf=previewEl('span','zip-shelf');shelf.append(previewEl('span','zip-row-title',original?'Trending in the universe':prime?'Popular movies':'Trending Now'));
 const rail=previewEl('span','zip-tiles');
 const picks=items.filter(x=>x!==hero&&(original?x.poster_path:x.backdrop_path)).slice(0,original?5:4);
 for(const item of picks){const tile=previewEl('span','zip-tile');tile.append(previewArt(previewImage(original?item.poster_path:item.backdrop_path,original?'w185':'w300'),'zip-tile-image'),previewEl('span','zip-tile-caption',item.title||item.name));rail.append(tile);}
 if(!picks.length)rail.append(previewEl('span','zip-preview-note','Catalog artwork temporarily unavailable'));
 shelf.append(rail);node.replaceChildren(nav,stage,shelf);
}
function createInterfacePreview(style){
 const node=previewEl('span','zorvi-interface-preview');node.dataset.look=valid(style)?style:'zorvi';node.setAttribute('aria-hidden','true');renderInterfacePreview(node);previewNodes.add(node);return node;
}
function loadInterfacePreviews(){
 if(!previewRequest){
   previewRequest=fetch('/api/trending',{credentials:'same-origin',cache:'default'}).then(r=>{if(!r.ok)throw Error('Preview catalog unavailable');return r.json();}).then(data=>(Array.isArray(data.results)?data.results:[]).filter(x=>x&&x.adult!==true&&['movie','tv'].includes(x.media_type)&&(x.title||x.name)&&previewImage(x.backdrop_path,'w300')).slice(0,16)).catch(()=>{previewRequest=null;return [];});
 }
 return previewRequest.then(items=>{if(!items.length)return;for(const node of previewNodes){if(node.isConnected)renderInterfacePreview(node,items);else previewNodes.delete(node);}});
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
  const visual=createInterfacePreview(id);
  const label=make('span','zsite-look-copy');const top=make('span','zsite-look-top');top.append(make('strong','',styleNames[id]),make('span','zsite-look-check','Selected'));label.append(top,make('small','',info[id][1]));
  b.append(visual,label);b.addEventListener('click',()=>{setStyle(id);location.assign('/');});buttons.push(b);cards.append(b);
 }
 const note=make('p','zsite-appearance-note');note.setAttribute('role','status');
 section.append(heading,cards,note);host.prepend(section);void loadInterfacePreviews();
 const sync=()=>{const style=root.dataset.zsiteStyle;for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.look===style));note.textContent=styleNames[style]+' is active on this browser.'+(style==='zorvi'?' Customize the original design below.':' This interface uses its own layout and colors.');};
 window.addEventListener('zorvi:site-style-changed',sync);sync();
}
window.ZorviSiteExperience=Object.freeze({mountAppearance,setStyle,createInterfacePreview,loadInterfacePreviews});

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
