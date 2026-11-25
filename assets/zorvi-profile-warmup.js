(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ZorviProfileWarmup=api})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const key='zorvi:profile-warmup:v1',ttl=90000,cap=1100000;
const paths=new Set(['/api/trending','/api/movies','/api/series','/api/anime','/api/just-released','/api/collections','/api/tv/catalog']);
const locale={en:'en-US',es:'es-ES',fr:'fr-FR',de:'de-DE',it:'it-IT',pt:'pt-BR',hi:'hi-IN',ja:'ja-JP',ko:'ko-KR',ar:'ar-SA',tr:'tr-TR',nl:'nl-NL',pl:'pl-PL'};
function canonical(input,origin){
 try{const u=new URL(input,origin);if(u.origin!==origin||!paths.has(u.pathname))return null;
  const keys=u.pathname==='/api/tv/catalog'?new Set(['language','region','languageSort','contentLanguage']):new Set(['ui_language']);
  if([...u.searchParams.keys()].some(k=>!keys.has(k)))return null;
  u.searchParams.sort();return u.pathname+u.search;
 }catch{return null}
}
function load(storage,now=Date.now()){
 try{const data=JSON.parse(storage.getItem(key)||'null');return data&&Number.isFinite(data.time)&&data.time<=now&&now-data.time<=ttl&&data.items&&typeof data.items==='object'?data:{time:now,items:{}}}catch{return {time:now,items:{}}}
}
function save(storage,url,body,now=Date.now()){
 try{if(typeof body!=='string'||body.length>cap/2)return false;
  const data=load(storage,now);data.items[url]=body;
  const encoded=JSON.stringify(data);if(encoded.length>cap)return false;
  storage.setItem(key,encoded);return true
 }catch{return false}
}
function take(storage,url,now=Date.now()){
 const data=load(storage,now);
 if(!Object.hasOwn(data.items,url))return null;
 const body=data.items[url];delete data.items[url];
 try{storage.setItem(key,JSON.stringify(data))}catch{}
 return typeof body==='string'?body:null
}
function requests(tv,host,local){
 let code='en',consent=false,prefs=null;
 try{consent=local.getItem('zorvi:site-language-chosen-v2')==='yes';code=local.getItem('zorvi:site-language-v2')||'en';prefs=JSON.parse(local.getItem('zorvi:tv:preferences-v1')||'null')}catch{}
 if(tv){
  if(!prefs||!locale[prefs.language]||!locale[prefs.audio]||! /^[A-Z]{2}$/.test(prefs.region))return [];
  const p=new URLSearchParams({language:consent&&locale[code]?code:prefs.language,region:prefs.region});
  if(host==='zorvi.onrender.com'||consent){p.set('languageSort','1');p.set('contentLanguage',prefs.audio||prefs.language)}
  return ['/api/tv/catalog?'+p.toString()];
 }
 const lang=consent&&locale[code]&&code!=='en'?'?ui_language='+locale[code]:'';
 return ['/api/trending','/api/movies','/api/series','/api/anime','/api/just-released','/api/collections'].map(p=>p+lang)
}
return {canonical,load,save,take,requests,key};
});