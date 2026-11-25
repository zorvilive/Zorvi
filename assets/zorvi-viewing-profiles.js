(() => {
 'use strict';
 const $=id=>document.getElementById(id),grid=$('vpGrid'),editor=$('vpEditor'),form=$('vpForm');
 const key='zorvi:viewing-profile:v1',icons={nova:'<path d="M50 8 61 37 91 50 61 63 50 92 39 63 9 50 39 37Z" fill="#fff1ff"/><path d="M50 25 57 43 75 50 57 57 50 75 43 57 25 50 43 43Z" fill="#c59dff"/>',luna:'<path d="M69 12C33 13 16 44 31 70 44 91 73 95 89 73 61 83 35 55 49 29Z" fill="#e4eeff"/><path d="M77 17 81 29 93 33 81 37 77 49 73 37 61 33 73 29Z" fill="#fff"/>',orbit:'<circle cx="50" cy="50" r="26" fill="#c8fbf8"/><ellipse cx="50" cy="50" rx="45" ry="14" transform="rotate(-30 50 50)" fill="none" stroke="#fff" stroke-width="7"/><circle cx="40" cy="39" r="7" fill="#74d8da"/>',ember:'<path d="M53 7C58 27 33 34 34 49c-6-3-10-10-10-18C7 49 15 83 41 91 70 103 93 78 82 49c-2 11-8 15-11 17C76 41 65 18 53 7Z" fill="#ffe0a2"/><path d="M50 46c-14 20-18 29-3 43 17 5 30-16 13-28 0 11-10 10-10-15Z" fill="#f98d69"/>',aurora:'<path d="M11 65C23 18 43 17 54 46s22 14 35-23c-1 46-19 66-36 40S24 44 11 65Z" fill="#ffe4f8"/><path d="M11 77c19-26 30-21 44-4s26-1 35-17" fill="none" stroke="#baffec" stroke-width="7" stroke-linecap="round"/>',cosmic:'<path d="M50 9 88 31 88 69 50 91 12 69 12 31Z" fill="#e0e9ff"/><path d="m50 9 0 82M12 31 88 69M88 31 12 69" stroke="#9caaf0" stroke-width="4"/><path d="m50 31 19 19-19 19-19-19Z" fill="#fff"/>',plus:'<path d="M50 20v60M20 50h60" stroke="#d0b6ff" stroke-width="10" stroke-linecap="round"/>'};
 const raw=new URLSearchParams(location.search).get('return')||'/';
 let target='/';
 try{const u=new URL(raw,location.origin);if(u.origin===location.origin&&/^\/(?:$|index\.html$|movies\/?$|series(?:\/|$)|anime\/?$|discover\/?$|my-list\/?$|trending\/?$|coming-soon\/?$|watch\/|movie\/|profile(?:\/|$)|tv(?:\/|$)|firetv(?:\/|$)|cinema\/?$|zorvi-tv\.html$)/.test(u.pathname)&&u.pathname!=='/viewing-profiles')target=u.pathname+u.search+u.hash}catch{}
 const tv=/^\/(tv(?:\/|\?|$)|firetv(?:\/|\?|$)|cinema(?:\/|\?|$)|zorvi-tv\.html)/.test(target)||/ZorviTV|Fire TV|AFT[A-Z0-9]/i.test(navigator.userAgent);
 if(tv)document.documentElement.classList.add('vp-tv');
 $('vpBrand').href=target;
 let profiles=[],account=null,manage=false,editing=null,avatar='nova',busy=false,confirmDelete=false;
 function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e}
 function tile(name){const t=node('span','vp-tile');t.dataset.avatar=name;t.innerHTML='<svg viewBox="0 0 100 100" aria-hidden="true">'+(icons[name]||icons.nova)+'</svg>';return t}
 async function api(path,options={}){
  const res=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,headers:{'Content-Type':'application/json',...(options.headers||{})},signal:AbortSignal.timeout(10000)});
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
   const art=tile(p.avatar);if(manage&&!p.primary)art.append(node('span','vp-edit-mark','✎'));
   card.append(art,node('span','vp-labelname',p.name));
   if(p.primary)card.append(node('small','','Main profile'));
   card.setAttribute('aria-label',(manage?'Manage ':'Watch as ')+p.name);
   card.addEventListener('click',()=>manage?(p.primary?editPrimary(p):openEditor(p)):choose(p));
   grid.append(card);
  }
  if(profiles.length<5){const add=node('button','vp-card vp-add');add.type='button';add.append(tile('plus'),node('span','vp-labelname','Add profile'));add.addEventListener('click',()=>openEditor(null));grid.append(add)}
  if(tv)grid.querySelector('button')?.focus({preventScroll:true});
 }
 async function load(){
  try{const data=await api('/api/viewing-profiles');profiles=data.profiles||[];account=data.account_id;$('vpStatus').textContent='';$('vpManage').hidden=false;render()}
  catch(e){$('vpStatus').textContent=e.status===401?'Sign in to choose a viewing profile. ':e.message+' ';const link=node('a','',e.status===401?'Sign in':'Try again');link.href=e.status===401?'/login?return='+encodeURIComponent(location.pathname+location.search):location.href;$('vpStatus').append(link)}
 }
 function openEditor(p){
  editing=p;avatar=p?.avatar||'nova';confirmDelete=false;$('vpName').value=p?.name||'';
  $('vpEditorTitle').textContent=p?'Edit profile':'Add profile';
  $('vpDelete').hidden=!p;$('vpDelete').textContent='Delete profile';$('vpEditorStatus').textContent='';
  $('vpAvatars').replaceChildren();
  for(const name of Object.keys(icons).filter(x=>x!=='plus')){
   const b=node('button');b.type='button';b.setAttribute('aria-label',name+' avatar');b.setAttribute('aria-pressed',String(avatar===name));b.append(tile(name));
   b.addEventListener('click',()=>{avatar=name;for(const el of $('vpAvatars').children)el.setAttribute('aria-pressed',String(el===b))});$('vpAvatars').append(b)
  }
  editor.showModal();$('vpName').focus();
 }
 function setBusy(value){busy=value;$('vpSave').disabled=value;$('vpCancel').disabled=value;$('vpDelete').disabled=value}
 $('vpManage').addEventListener('click',()=>{manage=!manage;render()});
 $('vpCancel').addEventListener('click',()=>{if(!busy)editor.close()});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy)return;const name=$('vpName').value.trim();if(!name)return;
  setBusy(true);$('vpEditorStatus').textContent='';
  try{await api('/api/viewing-profiles'+(editing?'/'+editing.id:''),{method:editing?'PUT':'POST',body:JSON.stringify({name,avatar})});editor.close();await load()}
  catch(e){$('vpEditorStatus').textContent=e.message}finally{setBusy(false)}
 });
 $('vpDelete').addEventListener('click',async()=>{
  if(busy||!editing)return;
  if(!confirmDelete){confirmDelete=true;$('vpDelete').textContent='Confirm deletion';$('vpEditorStatus').textContent='This removes this profile’s viewing history and watchlist permanently.';return}
  setBusy(true);try{await api('/api/viewing-profiles/'+editing.id,{method:'DELETE'});editor.close();await load()}catch(e){$('vpEditorStatus').textContent=e.message}finally{setBusy(false)}
 });
 editor.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 const focusables=()=>[...(editor.open?editor:document).querySelectorAll('button:not(:disabled),a[href],input:not(:disabled)')].filter(el=>el.getClientRects().length&&!el.closest('[hidden]'));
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
  best?.focus();return true
 }
 const directions=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'];
 document.addEventListener('keydown',e=>{if(!tv||!directions.includes(e.key))return;if(e.target.matches('input')&&['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();move(e.key)});
 window.zorviTvRemoteKey=k=>{if(directions.includes(k)){if(document.activeElement?.matches('input')&&['ArrowLeft','ArrowRight'].includes(k))return false;return move(k)}if(k==='Enter'){const a=document.activeElement;if(a?.matches('button,a[href]')){a.click();return true}return false}return false};
 window.zorviTvBack=()=>{if(editor.open){if(!busy)editor.close();return true}if(manage){manage=false;render();return true}return false};
 window.zorviTvRestoreFocus=()=>{if(!focusables().includes(document.activeElement))focusables()[0]?.focus();return true};
 window.ZorviTVMainReady=true;
 void load();
})();
