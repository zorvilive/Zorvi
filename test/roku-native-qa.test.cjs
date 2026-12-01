'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const mount=require('../zorvi-tv-device-auth');
function harness(user){
 const routes={},queries=[];
 const app={get(p,...handlers){routes[p]=handlers.at(-1)},post(p,...handlers){routes[p]=handlers.at(-1)}};
 mount(app,{pool:{},userFromRequest:()=>null,query:async(sql,args)=>{
  queries.push({sql,args});
  if(sql.includes('FROM sessions'))return {rows:user?[user]:[]};
  if(sql.includes('FROM zorvi_profile_settings'))return {rows:[{display_name:'Main profile',viewing_avatar:'nova'}]};
  if(sql.includes('FROM zorvi_viewing_profiles'))return {rows:[{id:7,name:'Second profile',avatar:'luna'}]};
  throw Error('Unexpected SQL');
 }});
 async function call(route,host,token){
  const response={status:200,body:null,headers:{}};
  const res={status(v){response.status=v;return this},set(k,v){response.headers[k]=v;return this},json(v){response.body=v;return this},end(){return this}};
  await routes[route]({hostname:host,get:k=>k==='authorization'?token||'':''},res,e=>{throw e});
  return response;
 }
 return {queries,call};
}
test('profiles require bearer authentication and are scoped to the authenticated owner',async()=>{
 const h=harness({id:42,email:'qa@example.test'});
 const route='/api/tv/device/profiles';
 for(const host of ['evil.test','localhost',''])assert.equal((await h.call(route,host,'Bearer '+'a'.repeat(64))).status,404);
 assert.equal((await h.call(route,'zorvi.onrender.com','')).status,401);
 const r=await h.call(route,'zorvi.onrender.com','Bearer '+'a'.repeat(64));
 assert.equal(r.status,200);assert.equal(r.headers['Cache-Control'],'no-store');
 assert.deepEqual(r.body.profiles.map(p=>[p.id,p.name]),[['main','Main profile'],['7','Second profile']]);
 assert.ok(h.queries.filter(q=>q.sql.includes('zorvi_')).every(q=>q.args[0]===42));
 assert.equal((await harness(null).call(route,'zorvi.onrender.com','Bearer '+'b'.repeat(64))).status,401);
});
test('Roku update config is restricted to approved hosts and contains only bounded theme data',async()=>{
 const h=harness(null),route='/api/tv/roku/config';
 assert.equal((await h.call(route,'evil.test')).status,404);
 for(const host of ['zorvi.live','www.zorvi.live'])assert.equal((await h.call(route,host)).status,200);
 const r=await h.call(route,'zorvi.onrender.com');
 assert.equal(r.status,200);assert.equal(r.body.schema,1);assert.equal(r.body.revision,2);assert.ok([4,5,6].includes(r.body.latestBuild));
 assert.equal(r.body.themes.length,3);
 for(const t of r.body.themes)for(const k of ['background','panel','detail','accent'])assert.match(t[k],/^0x[A-F0-9]{8}$/);
 assert.deepEqual(r.body.browse.labels,['Trending','Movies','Series']);
 assert.equal(r.body.browse.headings.length,3);
 assert.ok(r.body.player.controlsSeconds>=3&&r.body.player.controlsSeconds<=15);
 for(const t of r.body.themes){assert.ok(t.columns>=3&&t.columns<=5);assert.ok(t.posterWidth>=110&&t.posterWidth<=225);assert.ok(t.posterHeight>=110&&t.posterHeight<=220);assert.ok(t.columns*t.posterWidth+(t.columns-1)*15<=720);}
 assert.ok(!JSON.stringify(r.body).includes('https://'));
});
test('Roku player controls and UI panels are wired to native functions',()=>{
 const xml=read('sources/roku/components/ZorviScene.xml'),brs=read('sources/roku/components/ZorviScene.brs');
 for(const id of ['playerPlay','playerRewind','playerForward','playerSources','playerRetry','playerClose','profilesPanel','appearancePanel','loginPanel','serverList']){assert.ok(xml.includes('id="'+id+'"'));assert.ok(brs.includes('"'+id+'"'))}
 for(const fn of ['togglePlayback','rewindVideo','forwardVideo','openServers','retryVideo','closePlayer','videoStateChanged','chooseProfile','applyConfig'])assert.ok(brs.includes('sub '+fn+'('));
 assert.match(brs,/if not m.active and not m.loginPanel.visible and not m.appearancePanel.visible and not m.profilesPanel.visible then applyConfig/);
 assert.match(brs,/m.triedSources.DoesExist/);
 assert.match(brs,/m.video.state = "playing"/);
 assert.match(xml,/Netflix style/);assert.match(xml,/Prime style/);
 assert.match(read('sources/roku/manifest'),/build_version=6/);
});

test('live layout configuration defers changes and keeps existing native controls',()=>{
 const brs=read('sources/roku/components/ZorviScene.brs');
 assert.match(brs,/if m.active or m.loginPanel.visible or m.appearancePanel.visible or m.profilesPanel.visible or m.episodeList.visible then return/);
 assert.match(brs,/theme.columns \* theme.posterWidth \+ \(theme.columns-1\)\*15 > 720/);
 assert.match(brs,/m.hideTimer.duration = data.player.controlsSeconds/);
 assert.match(brs,/m.grid.jumpToItem = oldItem/);
 assert.doesNotMatch(brs,/\bpos\s*=/i);
});

test('Roku viewer navigation matches the Fire TV browse destinations without diagnostic controls',()=>{
 const xml=read('sources/roku/components/ZorviScene.xml'),brs=read('sources/roku/components/ZorviScene.brs');
 for(const id of ['navHome','navMovies','navSeries','navList','navGenres','navSubscriptions','navSearch','navAppearance','navAccount','heroArt','discoveryPanel']){assert.ok(xml.includes('id="'+id+'"'));assert.ok(brs.includes('"'+id+'"'))}
 assert.doesNotMatch(xml,/Test player/);
 assert.doesNotMatch(brs,/m\.demo|iframe embeds cannot play|Ready for compatible MP4/);
 for(const name of ['goHome','goMovies','goSeries','goList','openSearch','openGenres','openSubscriptions','openAppearance','openAccountMenu','saveTitle','resultsReady'])assert.ok(brs.includes('sub '+name+'('));
 const task=read('sources/roku/components/CatalogTask.brs');
 assert.match(task,/\/api\/search\?q=/);assert.match(task,/\/api\/browse\//);
 assert.match(brs,/m.actions.buttonFocused=1/);
});

test('compact Roku navigation preserves destinations and safe margins',()=>{const xml=read('sources/roku/components/ZorviScene.xml'),brs=read('sources/roku/components/ZorviScene.brs');assert.match(brs,/m.visibleNav = \[0,1,2,3,6,8\]/);assert.match(brs,/sub openMore\(\)/);for(const id of ['navGenres','navSubscriptions','navAppearance'])assert.match(xml,new RegExp('id="'+id+'"[^>]*visible="false"'));assert.match(xml,/id="navAccount"[^>]*text="More"/);});


test('Fire TV poll sets its HttpOnly session cookie even when native WebView omits Origin',async()=>{
 const routes={};let cookie=null;const calls=[];
 const app={get(p,...handlers){routes[p]=handlers.at(-1)},post(p,...handlers){routes[p]=handlers.at(-1)}};
 const pool={connect:async()=>({query:async(sql,args)=>{
   calls.push(sql);
   if(sql.startsWith('SELECT * FROM zorvi_tv_pairing'))return {rows:[{user_id:42,expires_at:Date.now()+300000,consumed_at:null}],rowCount:1};
   return {rows:[],rowCount:1};
 },release(){}})};
 mount(app,{pool,userFromRequest:async()=>null,query:async()=>({rows:[],rowCount:1})});
 const req={body:{deviceSecret:'a'.repeat(64)},hostname:'zorvi.live',get:name=>{
   if(name==='host')return 'zorvi.live';
   if(name==='sec-fetch-site')return 'none';
   return '';
 }};
 const response={status:200,body:null,cookie:null,status(v){this.statusCode=v;return this},cookie(name,value,options){this.cookie={name,value,options};return this},json(value){this.body=value;return this}};
 await routes['/api/tv/device/poll'](req,response,error=>{throw error});
 assert.equal(response.body.status,'approved');
 assert.equal(response.cookie.name,'zorvi_sid');
 assert.equal(response.cookie.options.httpOnly,true);
 assert.equal(response.cookie.options.secure,true);
 assert.equal(response.cookie.options.sameSite,'strict');
 assert.ok(calls.includes('COMMIT'));
});

test('Fire TV startup uses guest identity and does not require a pairing code',()=>{
 const src=read('assets/zorvi-tv-pairing-live.js');
 assert.match(src,/json\('\/api\/guest\/ping',\{page:'tv'\}\)/);
 assert.match(src,/identity\?\.type==='guest'/);
 assert.match(src,/response\.status!==204&&data\?\.type!=='guest'/);
 assert.match(src,/\block\(\);[\s\S]*?void check\(\);/);
 assert.doesNotMatch(src,/\block\(\);[\s\S]*?void start\(\);/);
});
