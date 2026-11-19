"use strict";
/* Replaces provider selection dropdowns with accessible Zorvi-styled buttons.
   Keeps the existing select and change events for backwards compatibility. */
(() => {
  const targets=['partyServerSelect','moviePickerServer','serverSelect'];
  const names={vidspark:'VidSpark',vidscene:'VidScene',cinesrcst:'CineSrc',vidsrcsh:'VidSrc','my-server':'My Server'};
  function decorate(select){
    if(!select||select.dataset.zorviChoices==='ready')return;
    const wrap=document.createElement('div');wrap.className='zorvi-source-choices';
    wrap.setAttribute('role','group');wrap.setAttribute('aria-label',select.getAttribute('aria-label')||'Choose a server');
    select.insertAdjacentElement('afterend',wrap);
    select.dataset.zorviChoices='ready';
    let lastSignature='';
    function refresh(){
      const values=[...select.options].filter(o=>o.value && !o.disabled).map(o=>[o.value,o.textContent.trim()]);
      const signature=JSON.stringify(values);
      if(signature!==lastSignature){
        lastSignature=signature;wrap.replaceChildren();
        for(const [value,label] of values){
          const choice=document.createElement('button');choice.type='button';choice.className='zorvi-source-choice';
          choice.dataset.value=value;choice.textContent=names[value]||label;
          choice.title=label;choice.addEventListener('click',()=>{
            if(select.disabled||select.value===value)return;
            select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));refresh();
          });
          wrap.append(choice);
        }
      }
      for(const button of wrap.querySelectorAll('button')){
        const pressed=button.dataset.value===select.value;
        button.setAttribute('aria-pressed',String(pressed));button.disabled=select.disabled;
      }
      wrap.hidden=!values.length;
    }
    select.addEventListener('change',refresh);
    const observer=new MutationObserver(refresh);observer.observe(select,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','selected','label']});
    // Programmatic selection does not emit change: lightweight refresh only while visible.
    const timer=setInterval(()=>{if(!wrap.isConnected){clearInterval(timer);observer.disconnect();return;}refresh();},900);
    refresh();
  }
  const init=()=>targets.forEach(id=>decorate(document.getElementById(id)));
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
