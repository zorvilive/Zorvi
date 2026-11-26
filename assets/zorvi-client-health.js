/* Low-cardinality client health metrics: no URLs, messages, stacks, IDs or fingerprint. */
(()=>{'use strict';
 if(window.ZorviClientHealth||!['zorvi.live','www.zorvi.live','zorvi.onrender.com'].includes(location.hostname))return;
 const started=performance.now(),isTv=/^\/(tv|firetv|cinema)(\/|$)|^\/zorvi-tv\.html$/.test(location.pathname);
 const device=isTv?'tv':matchMedia('(max-width:760px)').matches?'mobile':'desktop';
 let sentStartup=false,recovered=false,errors=0;
 function send(data){try{void fetch('/api/client-health',{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},body:JSON.stringify({device,...data})}).catch(()=>{});}catch{}}
 function finish(outcome='ready'){
  if(sentStartup)return;sentStartup=true;
  send({kind:'startup',outcome:['ready','setup','watchdog','connection'].includes(outcome)?outcome:'ready',duration_ms:Math.min(120000,Math.round(performance.now()-started)),recovered});
 }
 function error(kind){if(errors>=5)return;errors++;send({kind});}
 window.addEventListener('error',event=>{if(event.target===window||event instanceof ErrorEvent)error('script_error');});
 window.addEventListener('unhandledrejection',()=>error('promise_error'));
 window.ZorviClientHealth={finish,connectionRetry:()=>{recovered=true;}};
 if(!isTv)window.addEventListener('load',()=>finish('ready'),{once:true});
})();