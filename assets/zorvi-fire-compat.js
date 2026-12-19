// The APK may use an older Android System WebView.
(function(){
  'use strict';
  if(!Element.prototype.replaceChildren)Element.prototype.replaceChildren=function(){
    while(this.firstChild)this.removeChild(this.firstChild);
    this.append.apply(this,arguments);
  };
  if(!Array.prototype.flatMap)Object.defineProperty(Array.prototype,'flatMap',{configurable:true,writable:true,value:function(fn,ctx){
    return this.reduce(function(out,x,i,arr){return out.concat(fn.call(ctx,x,i,arr));},[]);
  }});
  if(!Object.fromEntries)Object.fromEntries=function(entries){
    return Array.from(entries).reduce(function(out,pair){
      Object.defineProperty(out,pair[0],{value:pair[1],enumerable:true,configurable:true,writable:true});return out;
    },{});
  };
  if(!Promise.allSettled)Promise.allSettled=function(values){
    return Promise.all(Array.from(values,function(v){return Promise.resolve(v).then(
      function(value){return {status:'fulfilled',value:value};},function(reason){return {status:'rejected',reason:reason};}
    );}));
  };
  if(!window.queueMicrotask)window.queueMicrotask=function(fn){Promise.resolve().then(fn);};
  function retry(){
    var url=new URL(location.href);
    url.searchParams.set('tvSafe','1');
    url.searchParams.set('retry',String(Date.now()));
    location.replace(url.href);
  }
  function ready(){
    return window.ZorviTVMainReady&&window.ZorviTVPairing&&window.ZorviTVPairing.isApp;
  }
  var stalled=false;
  function recover(){
    if(ready()||stalled)return;
    stalled=true;
    var box=document.getElementById('tvBootRetry');
    var btn=document.getElementById('tvBootReload');
    if(!box||!btn)return;
    var startup=document.getElementById('tvStartup');
    if(startup)startup.hidden=true;
    var dialog=document.getElementById('tvPairDialog');
    if(dialog)dialog.hidden=true;
    document.body.appendChild(box);
    box.hidden=false;btn.onclick=retry;btn.focus();
    window.zorviTvRemoteKey=function(key){
      if(stalled&&(key==='Enter'||key==='DPAD_CENTER'||key==='Select'))retry();
      return stalled;
    };
    document.addEventListener('keydown',function(e){
      if(stalled&&(e.key==='Enter'||e.keyCode===23||e.keyCode===13)){e.preventDefault();e.stopImmediatePropagation();retry();}
    },true);
  }
  setTimeout(recover,16000);
  document.addEventListener('DOMContentLoaded',function(){
    if(!ready()){recover();return;}
    if(stalled){
      stalled=false;document.getElementById('tvBootRetry').hidden=true;
      if(window.ZorviTVPairing.isLocked()){
        document.getElementById('tvPairDialog').hidden=false;window.ZorviTVPairing.focus();
      }
    }
  });
})();
