'use strict';
/* Zorvi Shared Watchlists V2: server-backed publishing, curated movie moods,
 * public playlist viewing, accessible controls, no new authentication system. */
(() => {
  const $ = id => document.getElementById(id);
  if (!$('sharedLists')) return;
  const choices = [
    {id:'christmas',name:'Christmas Magic',line:'The coziest films for a night under the lights.',mood:'HOLIDAY FAVORITES',icon:'❄',accent:'linear-gradient(125deg,#2e5b53,#b85d6b)',url:'/api/collections'},
    {id:'horror',name:'After Dark',line:'Lights off. Volume up. Sleep is optional.',mood:'HORROR NIGHT',icon:'☾',accent:'linear-gradient(125deg,#592139,#b95a67)',genre:27},
    {id:'romance',name:'Date Night',line:'Love stories worth watching together.',mood:'ROMANCE',icon:'♥',accent:'linear-gradient(125deg,#a23f71,#c88a9e)',genre:10749},
    {id:'scifi',name:'Beyond the Stars',line:'Big worlds, wild futures and space adventures.',mood:'SCI-FI',icon:'✧',accent:'linear-gradient(125deg,#244e83,#6c63cb)',genre:878},
    {id:'comedy',name:'Laugh Out Loud',line:'Easy laughs and feel-good favorites.',mood:'COMEDY',icon:'✺',accent:'linear-gradient(125deg,#bf8242,#ac5d67)',genre:35},
    {id:'action',name:'Adrenaline Rush',line:'Chases, daring escapes and nonstop action.',mood:'ACTION',icon:'⚡',accent:'linear-gradient(125deg,#784b35,#aa5154)',genre:28},
    {id:'family',name:'Family Movie Night',line:'Popcorn picks for a cozy night in.',mood:'FAMILY',icon:'★',accent:'linear-gradient(125deg,#277c8b,#8265a5)',genre:10751},
    {id:'adventure',name:'Adventure Awaits',line:'Go somewhere unforgettable from your sofa.',mood:'ADVENTURE',icon:'✦',accent:'linear-gradient(125deg,#386b65,#988152)',genre:12}
  ];
  let user = null, myLists = [], mySaved = [], transientTimer = null;
  const templateItems = new Map();
  const html = (tag, className, text) => {const n=document.createElement(tag);if(className)n.className=className;if(text!==undefined)n.textContent=String(text);return n;};
  const add = (parent,...children) => {parent.append(...children.filter(Boolean));return parent;};
  const textButton = (label, className, handler) => {const b=html('button',className,label);b.type='button';b.addEventListener('click',handler);return b;};
  const safeId = id => typeof id==='string' && /^(movie|tv)-[1-9]\d{0,9}$/.test(id);
  const safeImage = url => typeof url==='string' && /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d+|original)\/[A-Za-z0-9_.-]+$/.test(url) ? url : '';
  const posterUrl = path => typeof path==='string' && /^\/[A-Za-z0-9_.-]+$/.test(path) ? 'https://image.tmdb.org/t/p/w342'+path : '';
  const signin = () => '/login?return='+encodeURIComponent(location.pathname+location.search);
  const pause = async (path,opts={}) => {
    const signal=AbortSignal.timeout ? AbortSignal.timeout(18000) : undefined;
    const r=await fetch(path,{credentials:'same-origin',cache:'no-store',signal,...opts,headers:opts.body?{'Content-Type':'application/json'}:undefined});
    const data=r.status===204?{}:await r.json().catch(()=>({}));
    if(!r.ok) throw Object.assign(new Error(data.error||`Request failed (${r.status}).`),{status:r.status});
    return data;
  };
  function alertStatus(message){
    const bar=$('sharedStatus');bar.textContent=message;
    clearTimeout(transientTimer);transientTimer=setTimeout(()=>{bar.textContent='';},6500);
  }
  function anchors(title,href,cls){const a=html('a',cls,title);a.href=href;return a;}
  function coverWall(images,classname='zl-covers'){
    const wall=html('div',classname);
    for(let i=0;i<3;i++){
      const src=safeImage(images[i]);
      if(src){const img=html('img','zl-cover');img.src=src;img.alt='';img.loading='lazy';img.decoding='async';img.addEventListener('error',()=>img.replaceWith(html('span','zl-cover-placeholder','✦')),{once:true});wall.append(img);}
      else wall.append(html('span','zl-cover-placeholder',i===1?'✦':i===0?'✧':'★'));
    }
    return wall;
  }
  const detailLink = item => {
    if(!safeId(item?.id)) return '/';
    const [kind,id]=item.id.split('-');return (kind==='tv'?'/series/':'/movie/')+id;
  };
  const normalizeFilm = raw => {
    if(!Number.isInteger(raw?.id)||raw.id<1||raw.adult===true||!(raw.title||raw.name))return null;
    const image=posterUrl(raw.poster_path);if(!image)return null;
    const date=raw.release_date||raw.first_air_date||'';
    return {id:'movie-'+raw.id,title:String(raw.title||raw.name),type:'Movie',image,year:String(date).slice(0,4),rating:Number(raw.vote_average)||0};
  };
  function movieChoice(item,checked,change){
    const label=html('label','zl-choice');const cb=document.createElement('input');cb.type='checkbox';cb.checked=checked;cb.value=item.id;
    cb.addEventListener('change',()=>change(cb));const img=html('img');const src=safeImage(item.image);
    if(src){img.src=src;img.alt='';img.loading='lazy';img.addEventListener('error',()=>img.remove(),{once:true});}
    const short=html('small','',item.title||'Untitled');add(label,cb,src?img:null,short);return label;
  }
  function renderCollections(){
    $('zlCountOwned').textContent=String(myLists.filter(x=>x.owned).length);
    $('zlCountSaved').textContent=String(myLists.filter(x=>!x.owned).length);
    $('zlCountMovies').textContent=String(mySaved.length);
    const host=$('zlCollectionGrid');host.replaceChildren();
    if(!myLists.length){
      const empty=html('div','zl-empty');add(empty,html('strong','','Your first collection starts here.'),html('p','','Turn your favorite films into a beautiful playlist, or start with a suggested movie-night mood.'),anchors('Explore suggested playlists ↗','#zlInspiration','zl-btn zl-btn-outline'));host.append(empty);return;
    }
    for(const item of myLists){
      if(!/^[a-f0-9-]{36}$/i.test(item.id))continue;
      const card=html('article','zl-collection-card');const images=[item.cover_image,item.cover_image_2,item.cover_image_3];
      const body=html('div','zl-card-body');const top=html('div','zl-card-top');
      add(top,html('span','zl-mini-tag'+(item.owned?'':' saved'),item.owned?'✦ YOUR PLAYLIST':'✧ SAVED PLAYLIST'),html('span','zl-mini-count',`${item.item_count??'?'} titles`));
      const title=html('h3','',item.title),date=item.created_at ? new Date(Number(item.created_at)).toLocaleDateString(undefined,{month:'short',year:'numeric'}) : '';
      const actions=html('div','zl-card-actions');const open=anchors('View playlist ↗','/lists/'+item.id,'zl-action primary');
      const share=textButton('Share','zl-action',()=>copyLink(new URL('/lists/'+item.id,location.origin).href));
      const remove=textButton(item.owned?'Unpublish':'Unsave','zl-action danger',async()=>{
        if(item.owned&&!confirm('Unpublish this playlist? Its public link will stop working.'))return;
        remove.disabled=true;
        try{await pause('/api/shared-lists/'+item.id,{method:'DELETE'});myLists=myLists.filter(x=>x.id!==item.id);renderCollections();alertStatus(item.owned?'Playlist unpublished.':'Playlist removed from your saved lists.');}
        catch(e){remove.disabled=false;alertStatus(e.message);}
      });
      add(actions,open,share,remove);add(body,top,title,html('p','',date?'Created '+date:'Share this collection with friends'),actions);add(card,coverWall(images),body);host.append(card);
    }
  }
  function renderBuilder(){
    const root=$('zlBuilderCard');root.replaceChildren();
    if(!user){
      add(root,html('h3','','Sign in to start collecting'),html('p','','Your movie playlists are saved to your free Zorvi account, so you can share them across devices.'),anchors('Sign in or create a free account ↗',signin(),'zl-btn zl-btn-main'));return;
    }
    if(!mySaved.length){
      add(root,html('h3','','Your watchlist is ready for some films'),html('p','','Add a few movies to My List first, or publish a suggested playlist above. Suggested playlists do not change My List.'),anchors('Find films for My List ↗','/movies','zl-btn zl-btn-outline'));return;
    }
    add(root,html('h3','','A playlist with your favorites'),html('p','','Select up to 50 titles from My List to publish a custom collection.'));
    const form=html('form');const nameLabel=html('label','zl-field-label','Playlist name');nameLabel.htmlFor='zlNewTitle';
    const name=html('input','zl-title-input');name.id='zlNewTitle';name.name='playlistTitle';name.type='text';name.required=true;name.maxLength=80;name.placeholder='e.g. My perfect movie marathon';
    const choiceLabel=html('div','zl-field-label','Choose your titles');const scroll=html('div','zl-choice-scroll');
    const selected=new Set();const count=html('span','zl-builder-count','0 / 50 selected');
    const sync=()=>{count.textContent=`${selected.size} / 50 selected`;scroll.querySelectorAll('input[type=checkbox]').forEach(x=>{x.disabled=!x.checked&&selected.size>=50;});};
    for(const item of mySaved.filter(x=>safeId(x.id))){
      scroll.append(movieChoice(item,false,input=>{
        if(input.checked)selected.add(item.id);else selected.delete(item.id);sync();
      }));
    }
    const bottom=html('div','zl-builder-bottom');const publish=html('button','zl-btn zl-btn-main','Publish my playlist ↗');publish.type='submit';add(bottom,count,publish);
    const filter=html('input','zl-title-input');filter.type='search';filter.placeholder='Find a title in My List';filter.setAttribute('aria-label','Filter saved titles');
    const filterStatus=html('small','zl-builder-count');filterStatus.setAttribute('role','status');
    filter.addEventListener('input',()=>{
      const term=filter.value.trim().toLocaleLowerCase();let visible=0;
      for(const row of scroll.querySelectorAll('.zl-choice')){
        const match=!term||row.textContent.toLocaleLowerCase().includes(term);
        row.hidden=!match;row.style.display=match?'':'none';if(match)visible++;
      }
      filterStatus.textContent=visible+' matching titles. Your selected titles are preserved.';
    });
    add(form,nameLabel,name,choiceLabel,filter,filterStatus,scroll,bottom);
    form.addEventListener('submit',async e=>{
      e.preventDefault();const title=name.value.trim();if(!title||!selected.size){alertStatus('Give your playlist a name and select at least one title.');return;}
      publish.disabled=true;publish.textContent='Publishing…';
      try{const data=await pause('/api/shared-lists',{method:'POST',body:JSON.stringify({title,ids:[...selected]})});location.assign('/lists/'+data.id);}
      catch(err){if(err.status===401){location.assign(signin());return;}alertStatus(err.message);publish.disabled=false;publish.textContent='Publish my playlist ↗';}
    });root.append(form);
  }
  function renderTemplates(){
    const host=$('zlTemplateGrid');host.replaceChildren();
    for(const theme of choices){
      const card=textButton('','zl-template',()=>void previewTheme(theme));card.setAttribute('aria-label','Preview '+theme.name+' movie playlist');card.style.setProperty('--theme-glow',theme.accent);
      const wall=coverWall([]);wall.id='zlWall-'+theme.id;
      const copy=html('div','zl-template-text');const title=html('h3','',theme.name);const subtitle=html('p','',theme.line);
      const footer=html('div','zl-template-meta');add(footer,html('span','','Explore playlist'),html('span','','↗'));
      add(copy,html('span','zl-template-category',theme.icon+'  '+theme.mood),title,subtitle,footer);add(card,wall,copy);host.append(card);
    }
  }
  async function getTheme(theme){
    if(templateItems.has(theme.id))return templateItems.get(theme.id);
    const load=async()=>{
      let data;
      if(theme.id==='christmas'){
        data=await pause('/api/collections');
        const category=(data.collections||[]).find(x=>x.id==='christmas');
        if(!category)throw new Error('Christmas picks are temporarily unavailable.');
        data=category;
      }else data=await pause(`/api/browse/movies?genre=${theme.genre}&sort=rating&page=1`);
      const seen=new Set();return (data.results||[]).map(normalizeFilm).filter(item=>item&&!seen.has(item.id)&&seen.add(item.id)).slice(0,10);
    };
    const promise=load();templateItems.set(theme.id,promise);
    promise.catch(()=>{if(templateItems.get(theme.id)===promise)templateItems.delete(theme.id);});
    return promise;
  }
  async function loadTemplates(){
    renderTemplates();
    await Promise.all(choices.map(async theme=>{
      try{const items=await getTheme(theme);const wall=$('zlWall-'+theme.id);
        if(wall)wall.replaceWith(Object.assign(coverWall(items.slice(0,3).map(x=>x.image)),{id:'zlWall-'+theme.id}));
      }catch(err){console.warn('Zorvi playlist suggestions unavailable:',theme.id,err.message);}
    }));
  }
  async function previewTheme(theme){
    const modal=$('zlPreview'),body=$('zlDialogContent');body.replaceChildren();
    const title=html('h2','',theme.name);title.id='zlDialogTitle';
    add(body,html('div','zl-eyebrow',theme.icon+' '+theme.mood),title,html('p','zl-dialog-lead','Choose the titles you want. Your new public playlist will not change My List.'));
    if(typeof modal.showModal==='function')modal.showModal();else modal.setAttribute('open','');
    const loading=html('p','zl-dialog-note','Finding movie picks…');body.append(loading);
    let items;
    try{items=await getTheme(theme);}catch(e){loading.textContent=e.message+' Please try again later.';return;}
    loading.remove();
    if(!items.length){body.append(html('p','zl-dialog-note','No movie picks are available for this theme right now.'));return;}
    const selected=new Set(items.slice(0,8).map(x=>x.id));const grid=html('div','zl-choice-scroll');
    const controls=html('div','zl-dialog-actions');const count=html('span','zl-dialog-count');
    const sync=()=>{count.textContent=`${selected.size} of 10 selected`;grid.querySelectorAll('input').forEach(x=>{x.disabled=!x.checked&&selected.size>=10;});};
    for(const item of items){grid.append(movieChoice(item,selected.has(item.id),input=>{
      if(input.checked)selected.add(item.id);else selected.delete(item.id);sync();
    }));}
    const inputLabel=html('label','zl-field-label','Your playlist name');inputLabel.htmlFor='zlSuggestionName';
    const name=html('input','zl-title-input');name.id='zlSuggestionName';name.maxLength=80;name.value=theme.name+' · My Picks';
    const publish=textButton(user?'Publish this playlist ↗':'Sign in to publish ↗','zl-btn zl-btn-main',async()=>{
      if(!user){location.assign(signin());return;}
      if(!selected.size){message.textContent='Choose at least one movie.';return;}
      const title=name.value.trim();if(!title){message.textContent='Give your playlist a name.';return;}
      publish.disabled=true;publish.textContent='Creating playlist…';message.textContent='Verifying movie information and saving your playlist…';
      try{const data=await pause('/api/shared-lists/suggested',{method:'POST',body:JSON.stringify({title,ids:[...selected]})});location.assign('/lists/'+data.id);}
      catch(e){if(e.status===401){location.assign(signin());return;}message.textContent=e.message;publish.disabled=false;publish.textContent='Publish this playlist ↗';}
    });
    const message=html('div','zl-dialog-error');sync();add(controls,publish,count);
    add(body,grid,inputLabel,name,controls,html('p','zl-dialog-note','Suggested titles are verified before publishing. Playback availability is not guaranteed.'),message);
  }
  async function copyLink(url){
    try{
      if(!navigator.clipboard?.writeText)throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(url);alertStatus('Playlist link copied.');
    }catch{window.prompt('Copy this public playlist link:',url);}
  }
  function renderPublic(list,owns=false){
    $('zlHome').hidden=true;const host=$('zlPublicPage');host.hidden=false;host.replaceChildren();
    add(host,anchors('← Back to all playlists','/lists','zl-public-back'));
    const hero=html('div','zl-public-hero');const copy=html('div');
    const items=(Array.isArray(list.items)?list.items:[]).filter(x=>safeId(x.id));
    const tag=html('div','zl-eyebrow','✦ A ZORVI SHARED COLLECTION');const title=html('h1','',list.title||'Shared playlist');
    const text=html('p','',`${items.length} ${items.length===1?'title':'titles'} · Made to watch, save and share. Streaming availability depends on each provider.`);
    const actions=html('div','zl-public-actions');
    const share=textButton('↗ Copy share link','zl-btn zl-btn-main',()=>copyLink(location.href));
    const save=textButton(owns?'Your playlist ✓':'♡ Save playlist','zl-btn zl-btn-outline',async()=>{
      if(!user){location.assign(signin());return;}
      save.disabled=true;
      try{await pause('/api/shared-lists/'+list.id+'/save',{method:'PUT'});alertStatus('Playlist added to your saved lists.');save.textContent='Saved ✓';}
      catch(err){if(err.status===401){location.assign(signin());return;}alertStatus(err.message);save.disabled=false;}
    });save.disabled=owns;
    add(actions,share,save,anchors('Explore more playlists','/lists#zlInspiration','zl-btn zl-btn-muted'));
    add(copy,tag,title,text,actions);
    add(hero,coverWall(items.slice(0,3).map(x=>x.image)),copy);host.append(hero);
    const header=html('div','zl-section-heading');header.style.marginTop='35px';add(header,html('h2','','Inside this playlist'),html('span','zl-curated-tag',`${items.length} PICKS`));host.append(header);
    const grid=html('div','zl-public-gallery');
    if(!items.length)grid.append(html('p','zl-empty','This playlist is empty.'));
    for(const item of items){
      const link=anchors('',detailLink(item),'zl-film'),src=safeImage(item.image);
      if(src){const img=html('img');img.src=src;img.alt='Poster for '+item.title;img.loading='lazy';img.decoding='async';add(link,img);}
      else link.append(html('div','zl-film-placeholder','✦'));
      const meta=html('div','zl-film-meta');add(meta,html('div','zl-film-title',item.title),html('div','zl-film-year',`${item.year||''} · ${item.type||'Movie'}`));add(link,meta);grid.append(link);
    }
    host.append(grid);
  }
  async function loadSession(){
    try{const data=await pause('/api/auth/me');user=data.user||null;}
    catch(e){console.warn('Zorvi account unavailable:',e.message);user=null;}
    const account=$('zlAccountLink');if(user){account.href='/profile';account.textContent='My account ↗';}else{account.href=signin();account.textContent='Sign in ↗';}
  }
  async function home(){
    const result=await Promise.allSettled(user?[pause('/api/shared-lists'),pause('/api/watchlist')]:[]);
    myLists=result[0]?.status==='fulfilled'?result[0].value.results||[]:[];
    mySaved=result[1]?.status==='fulfilled'?result[1].value.results||[]:[];
    if(result.some(x=>x.status==='rejected'))alertStatus('Some saved lists could not be loaded. Please refresh to try again.');
    if(!user){myLists=[];mySaved=[];}
    renderCollections();renderBuilder();
  }
  async function publicPage(id){
    try{const list=await pause('/api/shared-lists/'+encodeURIComponent(id));
      let owns=false;
      if(user){try{const data=await pause('/api/shared-lists');owns=(data.results||[]).some(x=>x.id===id&&x.owned);}catch{}}
      renderPublic(list,owns);
      document.title=(list.title||'Shared playlist')+' | Zorvi';
    }catch(e){$('zlHome').hidden=true;const page=$('zlPublicPage');page.hidden=false;page.replaceChildren(html('h1','','Playlist unavailable'),html('p','',e.message),anchors('Browse playlists ↗','/lists','zl-btn zl-btn-main'));}
  }
  $('zlCloseDialog')?.addEventListener('click',()=>$('zlPreview').close());
  const path=location.pathname.match(/^\/lists\/([^/]+)\/?$/);
  if(!path)void loadTemplates();
  (async()=>{await loadSession();if(path)await publicPage(path[1]);else await home();})().catch(err=>alertStatus('Could not load shared lists: '+err.message));
})();
