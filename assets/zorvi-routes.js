'use strict';
/* Real addressable Zorvi routes over the existing frontend. Deep links and
   browser Back/Forward work without replacing the current catalog/app. */
(() => {
  const toPage={ '/':'home','/movies':'movies','/series':'series','/discover':'trending',
    '/my-list':'list','/anime':'anime','/trending':'trending','/coming-soon':'coming-soon'};
  const toPath={home:'/',movies:'/movies',series:'/series',trending:'/discover',anime:'/anime',list:'/my-list','coming-soon':'/coming-soon'};
  const detailPattern=/^\/(movie|series)\/([1-9]\d{0,9})\/?$/;
  const watchPattern=/^\/watch\/(movie|tv)\/([1-9]\d{0,9})\/?$/;
  const staging=location.hostname.toLowerCase()==='zorvi.onrender.com';
  let internalNav=false;
  function publishPath(path){
    if(internalNav || location.pathname===path)return;
    history.pushState({},'',path);
  }
  // In staging, publish a detail URL only after the real click handlers have
  // opened that title. A canceled drag or a click on a disabled control is not navigation.
  function publishDetailAfterClick(event,path,id){
    setTimeout(()=>{
      if(event.defaultPrevented)return;
      try{if(typeof currentDetail==='string'&&currentDetail===id&&typeof detailMode!=='undefined'&&detailMode)publishPath(path);}catch{}
    },0);
  }
  document.addEventListener('click',event=>{
    const control=event.target.closest?.('[data-page],.poster-card,#heroExplore,#heroPosterButton,#detailBack,#detailWatch');
    if(!control || !control.isConnected)return;
    if (control.matches('a') && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
    if(control.matches('[data-page]')) {publishPath(toPath[control.dataset.page]||'/discover');return;}
    if(control.matches('.poster-card')&&control.dataset.id){
      const match=/^(movie|tv)-([1-9]\d{0,9})$/.exec(control.dataset.id);
      if(match){const path=`/${match[1]==='tv'?'series':'movie'}/${match[2]}`;
        if(staging){if(event.detail!==0&&control.closest('.rail-track')?.dataset.dragClick==='1')return;publishDetailAfterClick(event,path,control.dataset.id);}
        else publishPath(path);
      }
      return;
    }
    if(control.id==='detailBack'){publishPath('/');return;}
    let id;
    try {id=typeof currentDetail==='string'?currentDetail:'';}catch(_){}
    const match=/^(movie|tv)-([1-9]\d+)$/.exec(id);
    if(!match)return;
    if(control.id==='detailWatch'){
      publishPath(`/watch/${match[1]}/${match[2]}`);
    }else{const path=`/${match[1]==='tv'?'series':'movie'}/${match[2]}`;if(staging)publishDetailAfterClick(event,path,id);else publishPath(path);}
  },true);
  // Restore detail location after the existing player is closed.
  let previouslyOpen=false;
  new MutationObserver(()=>{
    const open=Boolean(document.querySelector('.zpv-overlay'));
    if(previouslyOpen&&!open && location.pathname.startsWith('/watch/')){
      const match=watchPattern.exec(location.pathname);
      if(match)history.replaceState({},'',`/${match[1]==='tv'?'series':'movie'}/${match[2]}`);
    }
    previouslyOpen=open;
  }).observe(document.body,{subtree:true,childList:true});
  async function restorePath(){
    const path=staging?(location.pathname.replace(/\/$/,'')||'/'):location.pathname;
    if(path in toPage){
      if(path!=='/' && typeof navigate==='function')navigate(toPage[path]);
      return;
    }
    const movie=detailPattern.exec(path),watch=watchPattern.exec(path);
    const match=movie||watch;
    if(!match)return;
    const type=(match[1]==='series'||match[1]==='tv')?'tv':'movie';
    const id=Number(match[2]);
    internalNav=true;
    try{
      let item=typeof byId!=='undefined'?byId.get(`${type}-${id}`):null;
      if(!item){
        const response=await fetch(`/api/media/${type}/${id}`,{credentials:'same-origin'});
        if(!response.ok)throw new Error('Media details unavailable');
        const data=await response.json();
        if(typeof normalize!=='function')throw new Error('Missing catalog integration');
        item=normalize(data,type==='movie'?'movies':'series');
      }
      if(!item||typeof selectTitle!=='function')return;
      await selectTitle(item,false,true);
      if (watch || new URLSearchParams(location.search).get('resume') === '1') {
        if (type === 'tv') {
          const params = new URLSearchParams(location.search);
          const season = params.get('season');
          const episode = params.get('episode');
          if (/^[1-9]\d{0,2}$/.test(season) && /^[1-9]\d{0,3}$/.test(episode)) {
            currentSeason = Number(season);
            currentEpisode = Number(episode);
          }
        }
        document.getElementById('detailWatch')?.click();
      }
    }catch(error){console.warn('Could not open Zorvi route',error.message);}
    finally{internalNav=false;}
  }
  const path=location.pathname;
  // The app loads its catalog asynchronously. Wait for it to finish drawing
  // its first rail before restoring route-specific content.
  if(path==='/coming-soon' || path==='/coming-soon/'){
    navigate('coming-soon');
  }else if(path!=='/'){
    let settled=false;
    const ready=()=>{
      if(settled)return;
      const rails=document.querySelector('#rails');
      if(rails && (rails.querySelector('.rail') || rails.querySelector('.empty-state'))){
        settled=true;observer.disconnect();void restorePath();
      }
    };
    const observer=new MutationObserver(ready);
    const rails=document.getElementById('rails');
    if(rails)observer.observe(rails,{childList:true,subtree:true});
    ready();
    // Don't leave observers alive indefinitely after network failure.
    setTimeout(()=>{if(!settled){observer.disconnect();void restorePath();}},10000);
  }
  window.addEventListener('popstate',()=>location.reload());
})();
