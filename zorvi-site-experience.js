'use strict';
// Apply only to existing, allowlisted viewer HTML responses on staging.
// No route, authentication, authorization, stream or asset handling is replaced.
const fs=require('node:fs'),path=require('node:path');
const pages=Object.freeze({
 'index.html':'browse','zorvi-profile.html':'profile','zorvi-auth.html':'auth',
 'zorvi-lists.html':'lists','zorvi-friends.html':'friends','zorvi-party.html':'party',
 'zorvi-music.html':'music','zorvi-sports.html':'sports','zorvi-help.html':'help',
 'zorvi-support.html':'support','zorvi-preview-get-app.html':'install',
 'zorvi-viewing-profiles.html':'viewing-profiles','zorvi-web-live.html':'live',
 'zorvi-native-player-preview.html':'player','zorvi-security.html':'security','zorvi-report-issue.html':'report'
});
const version='20261128-mobile-startup-v76';
const comingSoonNavigationVersion='catalog-recovery-20261218b';
function decorate(html,page){
 const head=/<head(?:\s[^>]*)?>/i;
 if(!head.test(html)||!/<\/head\s*>/i.test(html))return null;
 const profileVersion=page==='viewing-profiles'?'profile-image-upload-web-20261209':version;
 const bootstrap='<script src="/assets/zorvi-site-experience.js?v='+version+'" data-zsite-page="'+page+'"></script>';
 const stylesheet='<link rel="stylesheet" href="/assets/zorvi-site-experience.css?v='+version+'"><link rel="stylesheet" href="/assets/zorvi-flat-experience.css?v='+version+'-get-app-1">';
 return html.replace(/\/assets\/(zorvi-appearance|zorvi-founder|zorvi-viewing-profiles|zorvi-progress|zorvi-mobile|zorvi-browse-experiences|zorvi-player)\.js\?v=[^"']+/g,(_,name)=>'/assets/'+name+'.js?v='+(name==='zorvi-viewing-profiles'?profileVersion:name==='zorvi-progress'?'continue-artwork-live-20261128':name==='zorvi-browse-experiences'?comingSoonNavigationVersion:version)).replace(/\/assets\/(zorvi-viewing-profiles|zorvi-browse-experiences)\.css\?v=[^"']+/g,(_,name)=>'/assets/'+name+'.css?v='+(name==='zorvi-viewing-profiles'?profileVersion:version)).replace(/\/app\.js\?v=[^"']+/g,'/app.js?v='+comingSoonNavigationVersion).replace(head,m=>m+bootstrap).replace(/<\/head\s*>/i,m=>stylesheet+m);
}
function install(app,root=__dirname){
 const allowed=new Map(Object.entries(pages).map(([file,kind])=>[path.resolve(root,file),kind]));
 const cache=new Map();
 app.use((req,res,next)=>{
  const host=String(req.get('host')||'').toLowerCase().split(':')[0];
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(host)||!['GET','HEAD'].includes(req.method))return next();
  const sendFile=res.sendFile;
  res.sendFile=function(filename,...args){
   const kind=typeof filename==='string'&&path.isAbsolute(filename)?allowed.get(path.normalize(filename)):null;
   // Preserve special options/callback behavior and other files.
   if(!kind||args.length||res.headersSent)return sendFile.call(this,filename,...args);
   let decorated;
   try{
    if(cache.has(filename))decorated=cache.get(filename);
    else{decorated=decorate(fs.readFileSync(filename,'utf8'),kind);if(decorated)cache.set(filename,decorated);}
   }catch{return sendFile.call(this,filename);}
   if(!decorated)return sendFile.call(this,filename);
   this.set('Cache-Control','private, no-store');
   return this.type('html').send(decorated);
  };
  next();
 });
}
module.exports=Object.assign(install,{decorate,pages});
