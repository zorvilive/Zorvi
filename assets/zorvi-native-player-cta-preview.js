'use strict';
/* The new Zorvi player is test-only until the owner approves it for live. */
(() => {
  if (location.hostname !== 'zorvi.onrender.com') return;
  const main=document.querySelector('.hero-actions'), watch=document.getElementById('detailWatch'),panel=document.getElementById('featurePanel');
  if (!main || !watch || !panel)return;
  const button=document.createElement('button');
  button.id='zorviNativePreviewButton';button.type='button';button.className='btn btn-glass';
  button.innerHTML='<span aria-hidden="true">✦</span> Zorvi Player <small style="font-size:10px;opacity:.78">PREVIEW</small>';
  button.setAttribute('aria-label','Open the new Zorvi Player preview for this title');
  button.title='Test Zorvi’s own player alongside the existing servers';
  const style=document.createElement('style');
  style.textContent='#zorviNativePreviewButton{border:1px solid rgba(219,166,255,.64);background:linear-gradient(115deg,rgba(86,55,135,.94),rgba(48,37,85,.95));color:#f9f0ff;box-shadow:0 9px 32px rgba(141,94,214,.14);display:inline-flex;align-items:center;gap:8px}#zorviNativePreviewButton:hover{background:linear-gradient(115deg,#7650af,#4d367a);border-color:#e4c3ff}#zorviNativePreviewButton[hidden]{display:none!important}';
  document.head.append(style);
  watch.insertAdjacentElement('afterend',button);
  let selected='';
  function refresh() {
    let id='';
    try { if (typeof currentDetail==='string') id=currentDetail; } catch (_) {}
    selected=/^(movie|tv)-[1-9]\d{0,9}$/.test(id)?id:'';
    button.hidden=panel.hidden||!selected;
  }
  button.addEventListener('click',()=>{
    if(!selected)return;
    const split=selected.split('-');
    const kind=split[0],id=split[1];
    const params=new URLSearchParams({type:kind,id:id});
    if(kind==='tv'){
      let s=1,e=1;
      try { if(typeof currentSeason==='number')s=currentSeason; if(typeof currentEpisode==='number')e=currentEpisode; } catch (_) {}
      params.set('season',String(Math.min(999,Math.max(1,s))));
      params.set('episode',String(Math.min(999,Math.max(1,e))));
    }
    location.assign('/player/preview?'+params.toString());
  });
  document.addEventListener('zorvi:title',()=>setTimeout(refresh,0));
  new MutationObserver(refresh).observe(panel,{attributes:true,attributeFilter:['hidden']});
  refresh();
})();