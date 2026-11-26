(() => {
 'use strict';
 const $=id=>document.getElementById(id),grid=$('vpGrid'),editor=$('vpEditor'),form=$('vpForm');
 const key='zorvi:viewing-profile:v1',catalog=window.ZorviAvatarCatalog;
 const raw=new URLSearchParams(location.search).get('return')||'/';
 let target='/';
 try{const u=new URL(raw,location.origin);if(u.origin===location.origin&&/^\/(?:$|index\.html$|movies\/?$|series(?:\/|$)|anime\/?$|discover\/?$|my-list\/?$|trending\/?$|coming-soon\/?$|watch\/|movie\/|profile(?:\/|$)|tv(?:\/|$)|firetv(?:\/|$)|cinema\/?$|zorvi-tv\.html$)/.test(u.pathname)&&u.pathname!=='/viewing-profiles')target=u.pathname+u.search+u.hash}catch{}
 // Preserve legitimate viewer destinations without allowing arbitrary redirects.
 if(location.hostname.toLowerCase()==='zorvi.onrender.com'&&target==='/'){
   try{const u=new URL(raw,location.origin);if(u.origin===location.origin&&/^\/(?:livetv|sports|music|friends|lists(?:\/[A-Za-z0-9_-]+)?|party\/[A-Za-z0-9_-]+|help|support|donate|get-app|report-issue)\/?$/.test(u.pathname))target=u.pathname+u.search+u.hash;}catch{}
 }
 const tv=/^\/(tv(?:\/|\?|$)|firetv(?:\/|\?|$)|cinema(?:\/|\?|$)|zorvi-tv\.html)/.test(target)||/ZorviTV|Fire TV|AFT[A-Z0-9]/i.test(navigator.userAgent);
 if(tv)document.documentElement.classList.add('vp-tv');
 if(tv&&['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){
  const paint=()=>{let style='zorvi';try{const saved=localStorage.getItem('zorvi:browse-style:v1');if(['netflix','prime'].includes(saved))style=saved;}catch{}document.documentElement.dataset.tvExperience=style;};
  paint();window.addEventListener('storage',event=>{if(event.key==='zorvi:browse-style:v1'||event.key===null)paint();});
 }
 const tvProfileEditor=tv&&['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
 // Branding is decorative and must not bypass profile selection.
 // Warm public metadata and the actual destination's static assets. Do not
 // initialize a hidden logged-in homepage or fetch anyone's private history.
 function warmDestination(){
   const helper=window.ZorviProfileWarmup;if(!helper)return;
   const connection=navigator.connection;
   if(connection?.saveData||['slow-2g','2g'].includes(connection?.effectiveType))return;
   for(const src of (tv?["/assets/zorvi-tv.js?v=stability-audit-v79","/assets/zorvi-tv.css?v=stability-audit-v79","/assets/zorvi-tv-pairing-live.js?v=stability-audit-v79","/assets/zorvi-site-language.js?v=tv-no-language-button-20261125"]:["/app.js?v=20261126-all-appearances-v71","/styles.css?v=desktop-more-live-20261122-1","/assets/zorvi-progress.js?v=continue-scroll-arrows-20261124","/assets/zorvi-progress.css?v=continue-scroll-arrows-20261124","/assets/zorvi-site-language.js?v=global-profile-pictures-20261125","/assets/zorvi-mobile.js?v=web-live-rollout-20261122-1"])){
     const link=document.createElement('link');link.rel='prefetch';link.href=src;link.as=src.includes('.css?')?'style':'script';document.head.append(link);
   }
   let urls=[];try{urls=helper.requests(tv,location.hostname.toLowerCase(),localStorage)}catch{}
   // At most three concurrent catalogue requests; warm only the current locale.
   // The browser handoff is optional, one-use and expires after 90 seconds.
   const queue=[...urls];
   async function worker(){
     while(queue.length){
       const path=queue.shift(),canonical=helper.canonical(path,location.origin);
       const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
       try{if(!canonical)continue;const response=await fetch(path,{credentials:'same-origin',cache:'no-store',signal:controller.signal});
         if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))continue;
         const body=await response.text();JSON.parse(body);helper.save(sessionStorage,canonical,body);
       }catch{}finally{clearTimeout(timer);}
     }
   }
   void Promise.allSettled(Array.from({length:Math.min(3,queue.length)},worker));
 }
 let didWarm=false;

 let profiles=[],account=null,manage=false,editing=null,avatar='',busy=false,confirmDelete=false;
 const categories=[['movies','Movies · cast photos'],['television','TV characters'],['anime','Anime characters']];
 const galleries=new Map();let category='movies',galleryRequest=0;
 function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
 function tile(name){const t=node('span','vp-tile');if(name==='plus'){t.innerHTML='<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 20v60M20 50h60" stroke="#d0b6ff" stroke-width="10" stroke-linecap="round"/></svg>';return t}const p=catalog.parse(name)||catalog.parse('nova');t.dataset.avatar=p.shape;const colors=catalog.colors[p.color];t.style.setProperty('--light',colors[0]);t.style.setProperty('--dark',colors[1]);t.innerHTML=catalog.svg(p.value);if(t.querySelector('.zvp-photo'))t.classList.add('vp-photo-tile');return t}
 async function api(path,options={}){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),35000);
  let res;try{res=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,headers:{'Content-Type':'application/json',...(options.headers||{})},signal:controller.signal});}finally{clearTimeout(timer);}
  if(res.status===204)return {};
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw Object.assign(Error(data.error||'Could not load profiles. Try again.'),{status:res.status});
  return data;
 }
 function choose(p){
  try{sessionStorage.setItem(key,JSON.stringify({account,id:p.id,name:p.name,avatar:p.avatar}));location.replace(target);}
  catch{$('vpStatus').textContent='Profile selection requires browser session storage. Please enable it.'}
 }
 function editPrimary(p){try{sessionStorage.setItem(key,JSON.stringify({account,id:p.id,name:p.name,avatar:p.avatar}));location.assign('/profile/settings')}catch{$('vpStatus').textContent='Profile selection requires browser session storage.'}}
 function render(){
  grid.replaceChildren();
  $('vpTitle').textContent=manage?'Manage profiles':"Who's watching?";
  $('vpDescription').textContent=manage?'Choose a profile to change its name or avatar.':'Choose your profile to pick up right where you left off.';
  $('vpManage').textContent=manage?'Done':'Manage profiles';
  for(const p of profiles){
   const card=node('button','vp-card');card.type='button';card.dataset.profile=p.id;
   const art=tile(p.avatar);if(manage)art.append(node('span','vp-edit-mark','✎'));
   card.append(art,node('span','vp-labelname',p.name));
   if(p.primary)card.append(node('small','','Main profile'));
   card.setAttribute('aria-label',(manage?'Manage ':'Watch as ')+p.name);
   card.addEventListener('click',()=>manage?openEditor(p):choose(p));
   grid.append(card);
  }
  if(profiles.length<5){const add=node('button','vp-card vp-add');add.type='button';add.append(tile('plus'),node('span','vp-labelname','Add profile'));add.addEventListener('click',()=>openEditor(null));grid.append(add)}
  if(tv)grid.querySelector('button')?.focus({preventScroll:true});
 }
 async function load(){
  try{const data=await api('/api/viewing-profiles');profiles=data.profiles||[];account=data.account_id;$('vpStatus').textContent='';$('vpManage').hidden=false;$('vpTvSignOut').hidden=!tv;render();if(!didWarm){didWarm=true;warmDestination()}}
  catch(e){$('vpStatus').textContent=e.status===401?'Sign in to choose a viewing profile. ':e.message+' ';const link=node('a','',e.status===401?'Sign in':'Try again');link.href=e.status===401?'/login?return='+encodeURIComponent(location.pathname+location.search):location.href;$('vpStatus').append(link)}
 }
 let tvKeyboard=null,tvPictures=null,tvPictureToggle=null,tvShift=false,editorReturnFocus=null;
 function updateTvName(value,key,shift=false){
   if(key==='Backspace')return Array.from(value).slice(0,-1).join('');
   if(key==='Clear')return '';
   if(key==='Space')key=' ';
   if(!/^[a-z0-9 .'_-]$/i.test(key))return value;
   const next=value+(shift?key.toUpperCase():key.toLowerCase());
   return next.length<=24?next:value;
 }
 function initTvEditor(){
   const input=$('vpName');input.readOnly=true;input.tabIndex=-1;input.setAttribute('aria-label','Profile name');
   tvKeyboard=node('div','vp-tv-keyboard');tvKeyboard.setAttribute('role','group');tvKeyboard.setAttribute('aria-label','Remote name keyboard');
   input.after(tvKeyboard);
   const makeKey=(label,key,wide=false)=>{
     const b=node('button','vp-tv-key'+(wide?' vp-tv-key-wide':''),label);b.type='button';b.dataset.nameKey=key;
     b.addEventListener('click',()=>{
       if(busy)return;
       if(key==='Shift'){tvShift=!tvShift;renderTvKeys();tvKeyboard.querySelector('[data-name-key="Shift"]')?.focus({preventScroll:true});return;}
       input.value=updateTvName(input.value,key,tvShift);$('vpEditorStatus').textContent='';
     });
     return b;
   };
   function renderTvKeys(){
     tvKeyboard.replaceChildren();
     for(const key of 'abcdefghijklmnopqrstuvwxyz0123456789')tvKeyboard.append(makeKey(tvShift?key.toUpperCase():key,key));
     for(const [label,key] of [[tvShift?'ABC':'abc','Shift'],['Space','Space'],['⌫','Backspace'],['Clear','Clear'],["'","'"],['-','-']])tvKeyboard.append(makeKey(label,key,true));
   }
   renderTvKeys();
   const preview=$('vpPreview'),actions=form.querySelector('.vp-editor-actions'),status=$('vpEditorStatus');
   tvPictureToggle=node('button','vp-outline vp-tv-picture-toggle','Change picture');tvPictureToggle.type='button';tvPictureToggle.setAttribute('aria-expanded','false');
   tvPictures=node('div','vp-tv-pictures');tvPictures.hidden=true;
   form.insertBefore(tvPictures,preview);
   while(tvPictures.nextElementSibling&&tvPictures.nextElementSibling!==status)tvPictures.append(tvPictures.nextElementSibling);
   form.insertBefore(status,tvPictures);form.insertBefore(actions,tvPictures);form.insertBefore(tvPictureToggle,tvPictures);
   tvPictureToggle.addEventListener('click',()=>{
     const open=tvPictures.hidden;tvPictures.hidden=!open;tvPictureToggle.setAttribute('aria-expanded',String(open));
     tvPictureToggle.textContent=open?'Hide pictures':'Change picture';
     if(open){renderAvatarEditor();tvPictures.querySelector('button:not(:disabled)')?.focus();}
     else tvPictureToggle.focus({preventScroll:true});
   });
 }
 if(tvProfileEditor)initTvEditor();
 function closeEditor(){if(editor.open)editor.close();if(tvProfileEditor&&editorReturnFocus?.isConnected)editorReturnFocus.focus({preventScroll:true});}
 function openEditor(p){
  editorReturnFocus=document.activeElement;
  editing=p;avatar=catalog.parse(p?.avatar)?.value||(tvProfileEditor?catalog.parse('nova').value:'');category='movies';confirmDelete=false;$('vpName').value=p?.name||'';
  $('vpEditorTitle').textContent=p?'Edit profile':'Add profile';
  $('vpDelete').hidden=!p||p.primary;$('vpDelete').textContent='Delete profile';$('vpEditorStatus').textContent='';
  if(tvProfileEditor){tvPictures.hidden=true;tvPictureToggle.setAttribute('aria-expanded','false');tvPictureToggle.textContent='Change picture';}
  else renderAvatarEditor();
  editor.showModal();(tvProfileEditor?tvKeyboard.querySelector('button'):$('vpName')).focus({preventScroll:true});editor.scrollTop=0;
 }
 function renderAvatarEditor(){
  const choice=catalog.parse(avatar),host=$('vpAvatars'),palette=$('vpColors'),tabs=$('vpCollections');
  $('vpPreview').replaceChildren(choice?tile(choice.value):node('span','vp-empty-photo','Choose a picture'));
  tabs.replaceChildren();palette.replaceChildren();
  for(const [id,label] of categories){
   const tab=node('button','vp-collection-tab',label);tab.type='button';tab.dataset.category=id;tab.setAttribute('aria-pressed',String(category===id));
   tab.addEventListener('click',()=>{category=id;renderAvatarEditor();tabs.querySelector('[data-category="'+id+'"]')?.focus()});tabs.append(tab);
  }
  for(const [color,colors] of Object.entries(catalog.colors)){
    const b=node('button','vp-color');b.type='button';b.dataset.color=color;b.style.setProperty('--swatch',colors[0]);b.setAttribute('aria-label',color+' background');b.setAttribute('aria-pressed',String((choice?.color||'violet')===color));b.disabled=!choice;
    b.addEventListener('click',()=>{if(!choice)return;avatar=choice.shape+':'+color;renderAvatarEditor();palette.querySelector('[data-color="'+color+'"]')?.focus({preventScroll:true})});palette.append(b);
  }
  function show(groups){
    host.replaceChildren();
    for(const group of groups){
      const heading=node('h3','vp-pack-heading',group.name);host.append(heading);
      for(const entry of group.items||[]){
       const photo=catalog.parse(entry.id+':'+(choice?.color||'violet'));if(!photo?.image)continue;
       const b=node('button','vp-photo-card');b.type='button';b.dataset.shape=entry.id;b.title=entry.name+(entry.subtitle?' · '+entry.subtitle:'');b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(choice?.shape===entry.id));
       const art=tile(photo.value);const img=art.querySelector('img');if(img){img.loading='lazy';img.addEventListener('error',()=>{b.hidden=true},{once:true});}
       b.append(art,node('span','vp-character-name',entry.name));
       b.addEventListener('click',()=>{avatar=photo.value;renderAvatarEditor();[...host.querySelectorAll('[data-shape]')].find(el=>el.dataset.shape===entry.id)?.focus()});host.append(b);
      }
    }
    if(!host.querySelector('button'))host.append(node('p','vp-gallery-status','No images are available in this collection right now. Try another collection.'));
  }
  const request=++galleryRequest,current=category;
  if(galleries.has(current)){show(galleries.get(current));return;}
  host.replaceChildren(node('p','vp-gallery-status','Loading character pictures…'));
  api('/api/viewing-profiles/avatar-gallery?category='+encodeURIComponent(current)).then(data=>{
   const groups=Array.isArray(data.groups)?data.groups:[];
   if(groups.length)galleries.set(current,groups);
   if(request===galleryRequest&&category===current)show(groups);
  }).catch(()=>{if(request!==galleryRequest)return;host.replaceChildren();const retry=node('button','vp-outline','Retry loading pictures');retry.type='button';retry.addEventListener('click',renderAvatarEditor);host.append(retry);});
 }
 function setBusy(value){busy=value;$('vpSave').disabled=value;$('vpCancel').disabled=value;$('vpDelete').disabled=value}
 $('vpManage').addEventListener('click',()=>{manage=!manage;render()});
 $('vpTvSignOut').addEventListener('click',async()=>{
  if(!tv||busy)return;
  const button=$('vpTvSignOut');button.disabled=true;
  try{
   await api('/api/auth/logout',{method:'POST',body:'{}'});
   try{sessionStorage.removeItem(key)}catch{}
   location.replace(/^\/(tv|firetv|cinema|zorvi-tv\.html)(?:[/?#]|$)/.test(target)?target:'/tv');
  }catch(e){$('vpStatus').textContent=e.message||'Unable to sign out. Please try again.';button.disabled=false;button.focus({preventScroll:true})}
 });
 $('vpCancel').addEventListener('click',()=>{if(!busy)closeEditor()});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;const name=$('vpName').value.trim();if(!name){$('vpEditorStatus').textContent='Enter a profile name first.';if(tvProfileEditor)tvKeyboard.querySelector('button')?.focus();return;}
  if(!catalog.parse(avatar)){ $('vpEditorStatus').textContent='Choose a profile picture first.';return;}
  setBusy(true);$('vpEditorStatus').textContent='';
  try{const result=await api('/api/viewing-profiles'+(editing?'/'+editing.id:''),{method:editing?'PUT':'POST',body:JSON.stringify({name,avatar})});closeEditor();await load();if(tvProfileEditor&&result.profile?.id)[...grid.querySelectorAll('[data-profile]')].find(b=>b.dataset.profile===String(result.profile.id))?.focus({preventScroll:true})}
  catch(e){$('vpEditorStatus').textContent=e.message}finally{setBusy(false)}
 });
 $('vpDelete').addEventListener('click',async()=>{
  if(busy||!editing||editing.primary)return;
  if(!confirmDelete){confirmDelete=true;$('vpDelete').textContent='Confirm deletion';$('vpEditorStatus').textContent='This removes this profile’s viewing history and watchlist permanently.';return}
  setBusy(true);try{await api('/api/viewing-profiles/'+editing.id,{method:'DELETE'});closeEditor();await load()}catch(e){$('vpEditorStatus').textContent=e.message}finally{setBusy(false)}
 });
 editor.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 const focusables=()=>[...(editor.open?editor:document.querySelector('.vp-main')).querySelectorAll('button:not(:disabled),a[href],input:not(:disabled):not([readonly])')].filter(el=>el.getClientRects().length&&!el.closest('[hidden],.vp-credits,.vp-brand'));
 function move(direction){
  const controls=focusables(),active=document.activeElement;
  if(!controls.includes(active)){controls[0]?.focus();return true}
  const r=active.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  let best=null,score=Infinity;
  for(const c of controls){if(c===active)continue;const b=c.getBoundingClientRect(),dx=b.left+b.width/2-x,dy=b.top+b.height/2-y;
   const along=direction==='ArrowLeft'?-dx:direction==='ArrowRight'?dx:direction==='ArrowUp'?-dy:dy;
   const across=direction==='ArrowLeft'||direction==='ArrowRight'?Math.abs(dy):Math.abs(dx);
   if(along>5&&along+across*3<score){best=c;score=along+across*3}
  }
  if(best){best.focus({preventScroll:true});if(editor.open)best.scrollIntoView({block:'nearest',inline:'nearest'});}return true
 }
 const directions=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
 document.addEventListener('keydown',e=>{
  if(!tv)return;
  if(!tvProfileEditor){if(!directions.includes(e.key))return;if(e.target.matches('input')&&['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();move(e.key);return;}
  const k=({37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',13:'Enter',23:'Enter',66:'Enter',27:'Escape',4:'GoBack',461:'GoBack'})[e.keyCode]||e.key;
  if(['Escape','GoBack','BrowserBack'].includes(k)){if(window.zorviTvBack()){e.preventDefault();e.stopImmediatePropagation()}return;}
  if(!directions.includes(k)&&k!=='Enter')return;
  if(e.repeat&&k==='Enter'){e.preventDefault();return;}
  if(window.zorviTvRemoteKey(k)){e.preventDefault();e.stopImmediatePropagation();}
 },true);
 window.zorviTvRemoteKey=k=>{if(directions.includes(k)){if(document.activeElement?.matches('input')&&['ArrowLeft','ArrowRight'].includes(k))return false;return move(k)}if(k==='Enter'){const a=document.activeElement;if(a?.matches('button,a[href]')&&focusables().includes(a)){a.click();return true}return false}return false};
 window.zorviTvBack=()=>{if(editor.open){if(!busy){if(tvProfileEditor&&!tvPictures.hidden){tvPictureToggle.click();}else closeEditor();}return true}if(manage){manage=false;render();return true}return false};
 window.zorviTvRestoreFocus=()=>{if(!focusables().includes(document.activeElement))focusables()[0]?.focus();return true};
 window.ZorviTVMainReady=true;
 void load();
})();
