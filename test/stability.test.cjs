'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8').replace(/\r\n/g,'\n');
const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};

test('Fire TV opens a usable email/password sign-in form and preserves native remote keyboard handling',()=>{
 const pairing=read('assets/zorvi-tv-pairing-live.js');
 const tv=read('assets/zorvi-tv.js');
 const html=read('zorvi-tv.html');
 assert.doesNotThrow(()=>new vm.Script(pairing,{filename:'zorvi-tv-pairing-live.js'}));
 assert.doesNotThrow(()=>new vm.Script(tv,{filename:'zorvi-tv.js'}));
 assert.match(pairing,/dialog\.classList\.add\('tv-pair-login-startup','tv-pair-direct'\)/);
 assert.match(pairing,/form\.hidden = false/);
 assert.match(pairing,/focusControl\(email\)/);
 assert.match(pairing,/id="tvPairEmail"/);
 assert.match(pairing,/id="tvPairPassword"/);
 assert.match(pairing,/id="tvPairSubmit"/);
 assert.match(pairing,/function continueAsGuest\(\)/);
 assert.match(pairing,/json\('\/api\/guest\/ping',\{page:'tv'\}\)/);
 assert.match(pairing,/identity\?\.type==='guest'/);
 assert.match(pairing,/sessionRetryTimer=setTimeout/);
 assert.match(pairing,/function clearTimers\(includeSessionRetry=true\)/);
 assert.match(pairing,/ZorviSessionCheck\(sessionUnavailable\)/);
 assert.match(pairing,/window\.zorviTvRemoteKey = key => window\.ZorviTVPairing\.remoteKey\(key\)/);
 assert.match(pairing,/if\(normalized==='Enter'&&dialog\.contains\(document\.activeElement\)&&document\.activeElement\.tagName==='INPUT'\)return false/);
 assert.match(tv,/if\(window\.ZorviTVPairing\?\.isLocked\(\)\)return window\.ZorviTVPairing\.remoteKey\?\.\(key\)\?\?true/);
 assert.match(pairing,/DPAD_CENTER:'Enter',Select:'Enter',Back:'GoBack'/);
 assert.ok(pairing.includes("params.get('tvremote')==='1'"));
 assert.ok(tv.includes("appParams.get('tvremote') === '1'"));
 assert.ok(html.includes("params.get('tvremote')!=='1'"));
 assert.ok(html.includes("firetv-direct-login-20261201-v1"),"Fire TV login script URL must be cache-busted");
 assert.match(tv,/DPAD_CENTER:'Enter',Select:'Enter',Back:'GoBack'/);
});

test('profile verification recovers after outage, preserves scope, and coalesces requests',async()=>{
 let now=100000,authCalls=0,profileCalls=0,online=false,redirects=0;
 const listeners={};
 const window={addEventListener:(name,fn)=>{listeners[name]=fn},fetch:async(url,init)=>{
  if(url==='/api/auth/me'){authCalls++;if(!online)throw Error('offline');return {ok:true,json:async()=>({user:{id:1}})};}
  profileCalls++;assert.equal(init.headers.get('X-Zorvi-Viewing-Profile'),'main');assert.equal(init.headers.get('X-Zorvi-Viewing-Account'),'1');return {ok:true,status:200};
 }};
 const location={hostname:'zorvi.live',origin:'https://zorvi.live',href:'https://zorvi.live/',pathname:'/',search:'',hash:'',replace(){redirects++},reload(){redirects++}};
 const document={documentElement:{classList:{add(){},remove(){}}},head:{append(){}},createElement:()=>({}),addEventListener(){}};
 const sessionStorage={getItem:()=>JSON.stringify({account:'1',id:'main'}),removeItem(){}};
 vm.runInNewContext(read('assets/zorvi-viewing-profile-bootstrap.js'),{window,location,document,sessionStorage,URL,Request,Headers,Response,AbortController,Date:{now:()=>now},setTimeout:()=>1,clearTimeout(){}});
 await flush();
 await assert.rejects(window.fetch('/api/watchlist'),/connection unavailable/);
 assert.equal(profileCalls,0);
 online=true;now+=2000;await window.fetch('/api/watchlist');assert.equal(profileCalls,1);assert.equal(redirects,0);
 now+=2000;const before=authCalls;
 await Promise.all([window.ZorviSessionCheck(),window.ZorviSessionCheck()]);
 assert.equal(authCalls,before+1);
});

test('TV controls fade after 5 seconds, wake on input and remain visible during an open menu',()=>{
 const source=read('assets/zorvi-tv.js');
 const start=source.indexOf('  let lastControlsInput=0;'),end=source.indexOf('  function restoreHiddenControlsFocus()',start);
 assert.ok(start>=0&&end>start);
 let now=0,sequence=0,menu=false,focused=0;const pending=new Map(),classes=new Set();
 const player={isConnected:true,querySelector:()=>({}),contains:()=>true,focus:()=>{focused++},classList:{add:x=>classes.add(x),remove:x=>classes.delete(x)}};
 const context={overlay:player,hideControlsTimer:null,controlsIdleMs:5000,activeMedia:{},document:{hidden:false,activeElement:{}},performance:{now:()=>now},tvMenuOpen:()=>menu,setTimeout:(fn,delay)=>{const id=++sequence;pending.set(id,{fn,at:now+delay});return id},clearTimeout:id=>pending.delete(id)};
 vm.createContext(context);
 vm.runInContext(source.slice(start,end)+';globalThis.wake=showControls;',context);
 function tick(delta){const target=now+delta;while(true){const item=[...pending].sort((a,b)=>a[1].at-b[1].at)[0];if(!item||item[1].at>target)break;now=item[1].at;pending.delete(item[0]);item[1].fn();}now=target;}
 context.wake();tick(4999);assert.equal(classes.has('tv-controls-hidden'),false);
 tick(1);assert.equal(classes.has('tv-controls-hidden'),true);assert.equal(focused,1);
 context.wake();assert.equal(classes.has('tv-controls-hidden'),false);
 menu=true;tick(15000);assert.equal(classes.has('tv-controls-hidden'),false);
 menu=false;tick(5000);assert.equal(classes.has('tv-controls-hidden'),true);
});

test('startup/exception telemetry sends bounded, categorical reports only',()=>{
 const sent=[],listeners={};let now=0;
 const window={addEventListener:(type,fn)=>listeners[type]=fn};
 const location={hostname:'zorvi.live',pathname:'/tv'};
 vm.runInNewContext(read('assets/zorvi-client-health.js'),{window,location,performance:{now:()=>now},matchMedia:()=>({matches:false}),ErrorEvent:class{},fetch:async(url,opts)=>{sent.push([url,JSON.parse(opts.body)]);return {ok:true}}});
 window.ZorviClientHealth.connectionRetry();now=1200;
 window.ZorviClientHealth.finish('ready');window.ZorviClientHealth.finish('ready');
 for(let i=0;i<10;i++)listeners.unhandledrejection({reason:'private text'});
 assert.equal(sent.length,6);assert.equal(sent[0][1].duration_ms,1200);assert.equal(sent[0][1].recovered,true);
 assert.ok(sent.every(([url,payload])=>url==='/api/client-health'&&!JSON.stringify(payload).includes('private text')));
});

test('member heartbeat timestamp query works against PostgreSQL', {skip:!process.env.TEST_DATABASE_URL},async()=>{
 const {Client}=require('pg');
 const client=new Client({connectionString:process.env.TEST_DATABASE_URL});
 await client.connect();
 try{
  await client.query(`CREATE TEMP TABLE zorvi_user_activity(
    user_id bigint PRIMARY KEY,last_seen_at bigint,last_page text,last_device_label text,
    last_media_title text,last_media_type text,last_media_id bigint,last_season_number integer,
    last_episode_number integer,last_playback_state text,last_ui text,ui_seen_at bigint)`);
  const source=read('zorvi-admin-routes.js');
  const start=source.indexOf("app.post('/api/activity/ping'");
  const match=source.slice(start).match(/await query\(`(INSERT INTO zorvi_user_activity[\s\S]*?)`,/);
  assert.ok(start>=0&&match);
  const args=[1,1000,'home','Desktop',null,null,null,null,null,null,'prime',1000];
  await client.query(match[1],args);
  await client.query(match[1],[1,2000,'home','Desktop',null,null,null,null,null,null,null,null]);
  const row=(await client.query('SELECT last_seen_at,last_ui,ui_seen_at FROM zorvi_user_activity')).rows[0];
  assert.equal(row.last_seen_at,'2000');assert.equal(row.last_ui,'prime');assert.equal(row.ui_seen_at,'1000');
  await client.query(match[1],[1,3000,'home','Desktop',null,null,null,null,null,null,'netflix',3000]);
  const changed=(await client.query('SELECT last_ui,ui_seen_at FROM zorvi_user_activity')).rows[0];
  assert.equal(changed.last_ui,'netflix');assert.equal(changed.ui_seen_at,'3000');
 }finally{await client.end();}
});

test('batched member and guest daily presence preserves identity, UI, device and both date records', {skip:!process.env.TEST_DATABASE_URL},async()=>{
 const {Client}=require('pg');
 const client=new Client({connectionString:process.env.TEST_DATABASE_URL});
 await client.connect();
 try{
  for(const config of [
   {file:'zorvi-admin-routes.js',ui:'zorvi_member_ui_daily',utc:'zorvi_user_activity_daily',pacific:'zorvi_user_activity_pacific_daily',column:'user_id',type:'bigint',id:17},
   {file:'zorvi-guest-routes.js',ui:'zorvi_guest_ui_daily',utc:'zorvi_guest_daily',pacific:'zorvi_guest_pacific_daily',column:'guest_id',type:'text',id:'guest-test'}
  ]){
   const {file,ui,utc,pacific,column,type,id}=config;
   await client.query(`CREATE TEMP TABLE ${ui}(${column} ${type},day date,ui text,device text,PRIMARY KEY(${column},day,ui,device))`);
   for(const name of [utc,pacific])await client.query(`CREATE TEMP TABLE ${name}(${column} ${type},day date,PRIMARY KEY(${column},day))`);
   const match=read(file).match(/(?:client\.)?query\(`(WITH ui_day AS \([\s\S]*?ON CONFLICT DO NOTHING)`,/);
   assert.ok(match,file);
   for(const appearance of [null,'prime','prime','netflix'])await client.query(match[1],[id,appearance,'desktop']);
   assert.deepEqual((await client.query(`SELECT ui,device FROM ${ui} ORDER BY ui`)).rows,[{ui:'netflix',device:'desktop'},{ui:'prime',device:'desktop'}]);
   assert.equal((await client.query(`SELECT count(*)::int AS n FROM ${utc} WHERE day=(now() AT TIME ZONE 'UTC')::date`)).rows[0].n,1);
   assert.equal((await client.query(`SELECT count(*)::int AS n FROM ${pacific} WHERE day=(now() AT TIME ZONE 'America/Los_Angeles')::date`)).rows[0].n,1);
  }
 }finally{await client.end();}
});

test('web discovery artwork starts loading and preserves fallback behavior',()=>{
 const source=read('app.js');
 const start=source.indexOf(' const attachArt=(tile,url)=>');
 const end=source.indexOf('\n if(!choice){',start);
 assert.ok(start>=0&&end>start);
 let valid=true;const images=[];
 const context={valid:()=>valid,wdNode:(tag,cls)=>{
  const listeners=new Map();
  const img={tag,cls,src:'',removed:false,addEventListener(type,fn){listeners.set(type,fn)},emit(type){const fn=listeners.get(type);listeners.delete(type);fn?.()},remove(){this.removed=true}};
  images.push(img);return img;
 }};
 vm.runInNewContext(source.slice(start,end)+';globalThis.attach=attachArt;',context);
 const classes=new Set(),tile={prepend(img){this.img=img},classList:{add(c){classes.add(c)}}};
 const original='https://image.tmdb.org/t/p/original/provider.png';
 context.attach(tile,original);
 assert.equal(tile.img.src,original);
 tile.img.emit('load');assert.ok(classes.has('wd-has-art'));
 context.attach(tile,original);tile.img.emit('error');
 assert.equal(tile.img.src,'https://image.tmdb.org/t/p/w185/provider.png');
 tile.img.emit('error');assert.equal(tile.img.removed,true);
 context.attach(tile,'https://image.tmdb.org/t/p/w780/genre.jpg');
 assert.equal(tile.img.src,'https://image.tmdb.org/t/p/w780/genre.jpg');
 tile.img.emit('error');assert.equal(tile.img.removed,true);
 valid=false;context.attach(tile,original);assert.equal(images.length,3);
});


test('sports schedule outage preserves only future fixture metadata and respects backoff',async()=>{
 const {createEventFeed}=require('../zorvi-cinevid-events');
 let now=Date.parse('2026-11-27T10:00:00Z'),calls=0,fail=false,logs=0;
 const rows=[
  {id:'a',title:'One vs Two',sport:'soccer',date:'2026-11-27',time:'12:00',status:'ns',score:'1:0'},
  {id:'b',title:'Three vs Four',sport:'soccer',date:'2026-11-27',time:'09:00',status:'live',score:'2:1'}
 ];
 const load=createEventFeed({clock:()=>now,warn:()=>logs++,request:async()=>{
  calls++;
  if(fail)return {ok:false,status:503,headers:new Headers({'Retry-After':'120'})};
  return {ok:true,json:async()=>({events:rows})};
 }});
 const fresh=await Promise.all([load(),load()]);assert.equal(calls,1);assert.equal(fresh[0].events.length,2);
 now+=60001;fail=true;
 const stale=await load();assert.equal(stale.stale,true);assert.equal(stale.partial,true);assert.equal(stale.unavailable,false);
 assert.equal(stale.events.length,1);assert.equal(stale.events[0].id,'cinevid:a');assert.equal(stale.events[0].video,false);assert.equal(stale.events[0].home.score,undefined);
 assert.equal(stale.retryAfter,120);assert.equal(calls,2);assert.equal(logs,1);
 await Promise.all(Array.from({length:30},()=>load()));assert.equal(calls,2);
 now+=119999;await load();assert.equal(calls,2);
 now+=1;fail=false;const recovered=await load();assert.equal(calls,3);assert.equal(recovered.stale,false);assert.equal(recovered.partial,false);
 now+=7*60*60*1000;fail=true;const expired=await load();assert.equal(expired.unavailable,true);assert.equal(expired.events.length,0);
});

test('cold sports schedule outage is explicit and does not hammer the provider',async()=>{
 const {createEventFeed}=require('../zorvi-cinevid-events');
 let now=Date.parse('2026-11-27T10:00:00Z'),calls=0;
 const load=createEventFeed({clock:()=>now,warn:()=>{},request:async()=>{calls++;return {ok:false,status:503,headers:new Headers()};}});
 const results=await Promise.all(Array.from({length:20},()=>load()));
 assert.ok(results.every(x=>x.unavailable===true&&x.events.length===0));assert.equal(calls,1);assert.equal(results[0].retryAfter,60);
 now+=60000;const second=await load();assert.equal(calls,2);assert.equal(second.retryAfter,120);
});


test('sports admin diagnostics distinguish idle, fresh, stale, and recovered without probing upstream',async()=>{
 const {createEventFeed}=require('../zorvi-cinevid-events');
 let now=Date.parse('2026-11-27T10:00:00Z'),calls=0,fail=false;
 const load=createEventFeed({clock:()=>now,warn:()=>{},request:async()=>{
   calls++;
   return fail?{ok:false,status:503,headers:new Headers()}:{
     ok:true,status:200,json:async()=>({events:[{id:'a',title:'One vs Two',sport:'soccer',date:'2026-11-27',time:'12:00',status:'ns'}]})};
 }});
 assert.equal(load.healthSnapshot().state,'not_checked');assert.equal(calls,0);
 await load();assert.equal(load.healthSnapshot().state,'fresh');assert.equal(load.healthSnapshot().successful_attempts,1);
 now+=60001;assert.equal(load.healthSnapshot().state,'expired');
 fail=true;await load();await load();
 const stale=load.healthSnapshot();assert.equal(stale.state,'stale');assert.equal(stale.upstream_status,503);
 assert.equal(stale.failed_attempts,1);assert.equal(stale.cooldown_requests,1);assert.equal(stale.cached_upcoming,1);
 assert.equal(stale.retry_at,now+60000);assert.equal(calls,2);
 now+=60000;fail=false;await load();
 const recovered=load.healthSnapshot();assert.equal(recovered.state,'fresh');assert.equal(recovered.recovered_attempts,1);
 assert.equal(recovered.retry_at,null);assert.equal(recovered.upstream_status,200);assert.equal(calls,3);
});

test('CineVid retries automatically after an upstream 503 without waiting for another viewer request',async()=>{
 const {createEventFeed}=require('../zorvi-cinevid-events');
 let now=Date.parse('2026-11-30T10:00:00Z'),calls=0;const timers=[];
 const load=createEventFeed({clock:()=>now,warn:()=>{},request:async()=>{
  calls++;
  if(calls===1)return {ok:false,status:503,headers:new Headers()};
  return {ok:true,status:200,json:async()=>({events:[{id:'recovered',title:'One vs Two',sport:'soccer',date:'2026-11-30',time:'12:00',status:'ns'}]})};
 },schedule:(fn,ms)=>{const timer={fn,at:now+ms,cancelled:false};timers.push(timer);return timer;},cancelSchedule:timer=>{timer.cancelled=true;}});
 const unavailable=await load();assert.equal(unavailable.unavailable,true);assert.equal(calls,1);
 assert.equal(load.healthSnapshot().retry_scheduled,true);
 const timer=timers.find(item=>!item.cancelled);assert.ok(timer);assert.ok(timer.at>now+60000);
 now=timer.at+1;await timer.fn();
 assert.equal(calls,2);assert.equal(load.healthSnapshot().state,'fresh');
 assert.equal(load.healthSnapshot().recovered_attempts,1);assert.equal(load.healthSnapshot().retry_scheduled,false);
});

test('admin sports health distinguishes missing, cached, and unavailable schedule state',()=>{
 const s=read('zorvi-admin.html'),start=s.indexOf('function simpleHealth('),end=s.indexOf('async function refreshSystemHealth',start);
 assert.ok(start>=0&&end>start);
 const ctx={};vm.runInNewContext(s.slice(start,end)+';globalThis.health=simpleHealth;',ctx);
 const base={recent:{},database_pool:{waiting:0},backup:{verified:false}};
 for(const [state,label] of [['fresh','Working normally'],['stale','Cached upcoming fixtures'],['unavailable','Provider unavailable'],['expired','Not checked recently']]){
  const result=ctx.health({...base,sports_schedule:{state}},0);
  assert.equal(result.rows.find(x=>x.name==='Sports schedule').value,label);
  assert.equal(result.rows.find(x=>x.name==='Database backups').value,'Not verified');
 }
 assert.equal(ctx.health(base,0).rows.some(x=>x.name==='Sports schedule'),false);
});

test('audience retention counts completed LA periods without double-counting converted guests', {skip:!process.env.TEST_DATABASE_URL},async()=>{
 const {Client}=require('pg');
 const {retentionSql}=require('../zorvi-audience-retention');
 const client=new Client({connectionString:process.env.TEST_DATABASE_URL});
 await client.connect();
 try{
  await client.query(`CREATE TEMP TABLE zorvi_user_activity_pacific_daily(user_id bigint,day date,PRIMARY KEY(user_id,day));
  CREATE TEMP TABLE zorvi_guests(id text PRIMARY KEY,converted_user_id bigint);
  CREATE TEMP TABLE zorvi_guest_pacific_daily(guest_id text,day date,PRIMARY KEY(guest_id,day));`);
  assert.deepEqual((await client.query(retentionSql)).rows[0],{day_base:0,day_returned:0,week_base:0,week_returned:0,week_active:0});
  await client.query(`INSERT INTO zorvi_guests VALUES ('repeat',NULL),('converted',1),('lost',NULL),('new',NULL);
  INSERT INTO zorvi_user_activity_pacific_daily SELECT user_id,(now() AT TIME ZONE 'America/Los_Angeles')::date-age FROM (VALUES (1,14),(1,8),(1,2),(1,1),(2,9),(2,2),(3,1),(4,0),(5,15)) AS v(user_id,age);
  INSERT INTO zorvi_guest_pacific_daily SELECT guest_id,(now() AT TIME ZONE 'America/Los_Angeles')::date-age FROM (VALUES ('repeat',8),('repeat',2),('repeat',1),('converted',8),('converted',2),('converted',1),('lost',7),('lost',8),('lost',2),('new',1)) AS v(guest_id,age);`);
  assert.deepEqual((await client.query(retentionSql)).rows[0],{day_base:4,day_returned:2,week_base:4,week_returned:4,week_active:6});
 }finally{await client.end();}
});

test('retention dashboard supports approved hosts and renders missing denominators as unavailable',()=>{
 const routes=read('zorvi-admin-routes.js'),html=read('zorvi-admin.html');
 assert.match(routes,/\['zorvi\.onrender\.com','zorvi\.live','www\.zorvi\.live'\]\.includes\(req\.hostname\.toLowerCase\(\)\)\s*\? await optionalMetrics\('audience_retention'/);
 assert.match(html,/id="audienceRetention" hidden/);
 const helper=html.match(/function showReturnRate\([\s\S]*?\n    \}/)?.[0];assert.ok(helper);
 const nodes={rate:{},count:{}};
 const ctx={ $:id=>nodes[id], integer:String };
 vm.createContext(ctx);vm.runInContext(helper,ctx);
 ctx.showReturnRate('rate','count',2,4);assert.equal(nodes.rate.textContent,'50.0%');assert.equal(nodes.count.textContent,'2 of 4 returned');
 ctx.showReturnRate('rate','count',0,0);assert.equal(nodes.rate.textContent,'—');
 ctx.showReturnRate('rate','count',undefined,undefined);assert.equal(nodes.count.textContent,'Unavailable');
 ctx.showReturnRate('rate','count',0,4);assert.equal(nodes.rate.textContent,'0.0%');
});

test('admin request summary uses a single aggregate query and does not overlap request list polling',async()=>{
 const routes=read('zorvi-admin-routes.js'),html=read('zorvi-admin.html');
 const summary=routes.match(/if\(\['zorvi\.onrender\.com','zorvi\.live','www\.zorvi\.live'\]\.includes\(req\.hostname\.toLowerCase\(\)\) && req\.query\.summary==='1'\)\{([\s\S]*?)\n    \}/)?.[1];
 assert.ok(summary);assert.equal((summary.match(/await query\(/g)||[]).length,1);assert.doesNotMatch(summary,/requester_email/);
 for(const hostname of ['zorvi.onrender.com','zorvi.live','www.zorvi.live']){
 const calls=[],state={tab:'overview'};let resolve;
 const context={location:{hostname},state,api:url=>{calls.push(url);return new Promise(r=>{resolve=r})},renderRequestSummary:()=>{}};
 const badge=html.match(/let requestBadgePending=false;[\s\S]*?\n  \}\n  void updateRequestBadge\(\);/)?.[0]?.replace(/\n  void updateRequestBadge\(\);$/,'');assert.ok(badge);
 vm.createContext(context);vm.runInContext(badge,context);
 const first=context.updateRequestBadge();await context.updateRequestBadge();assert.equal(calls.length,1);
 resolve({counts:{pending:1}});await first;
 state.tab='requests';await context.updateRequestBadge();assert.equal(calls.length,1);
 assert.equal(calls[0],'/api/admin/title-requests?summary=1');
 }
});
test('feedback hub reuses existing request and staff reporting routes on approved hosts',()=>{
 const help=read('zorvi-help.html');
 const hub=help.match(/<section id="zFeedbackCenter"[\s\S]*?<\/section>/)?.[0];assert.ok(hub);
 assert.match(hub,/\bhidden\b/);
 assert.match(hub,/href="\/\?request=1"/);assert.match(hub,/href="\/report-issue"/);
 assert.match(help,/\['zorvi\.onrender\.com','zorvi\.live','www\.zorvi\.live'\]\.includes\(location\.hostname\.toLowerCase\(\)\)\)document\.getElementById\('zFeedbackCenter'\)\.hidden=false/);
});

test('older mobile browsers can check availability without AbortSignal.timeout and do not block on a failed request',async()=>{
 const source=read('app.js');
 const start=source.indexOf('function apiWithDeadline('),end=source.indexOf('window.zorviCheckTitleAvailability=checkTitleAvailability;',start);
 assert.ok(start>=0&&end>start);
 let requests=0,timers=0;const callbacks=new Map();
 const context={window:{},location:{hostname:'zorvi.live'},document:{documentElement:{classList:{contains:()=>false}}},URLSearchParams,AbortSignal:{},AbortController:undefined,
  setTimeout:(fn)=>{const id=++timers;callbacks.set(id,fn);return id;},clearTimeout:id=>callbacks.delete(id),
  api:async()=>{requests++;throw Error('Unavailable');}};
 vm.runInNewContext(source.slice(start,end)+';globalThis.check=checkTitleAvailability;globalThis.deadline=apiWithDeadline;',context);
 const result=await context.check('movie-123');
 assert.equal(result.status,'unconfirmed');assert.equal(result.check_failed,true);assert.equal(requests,1);assert.equal(callbacks.size,0);
 await context.check('movie-123');assert.equal(requests,2,'failed checks must be retryable');
 context.api=()=>new Promise(()=>{});
 const pending=context.deadline('/api/auth/me',5000);
 await flush();
 assert.equal(callbacks.size,1);[...callbacks.values()][0]();
 await assert.rejects(pending,/timed out/);assert.equal(callbacks.size,0);
});
test('player session startup is bounded on mobile and a timeout cannot unlock premium access',async()=>{
 const source=read('assets/zorvi-player.js');
 const start=source.indexOf('  function playerRequestDeadline('),end=source.indexOf('  function openPremiumUnlock()',start);
 assert.ok(start>=0&&end>start);
 let timers=0,requests=0,online=false;const callbacks=new Map();
 const context={tvPlayback:null,authRequest:null,premiumSignedIn:false,premiumAuthReady:false,overlay:null,AbortSignal:{},AbortController:undefined,
  setTimeout:fn=>{const id=++timers;callbacks.set(id,fn);return id;},clearTimeout:id=>callbacks.delete(id),
  fetch:async()=>{requests++;if(!online)return new Promise(()=>{});return {ok:true,json:async()=>({user:{email:'fixture@example.test'}})};}};
 vm.runInNewContext(source.slice(start,end)+';globalThis.check=checkPremiumSession;',context);
 const first=context.check();assert.equal(context.check(),first);
 await flush();assert.equal(requests,1);assert.equal(callbacks.size,1);
 [...callbacks.values()][0]();
 assert.equal(await first,false);assert.equal(context.premiumSignedIn,false);assert.equal(context.authRequest,null);
 online=true;assert.equal(await context.check(),true);assert.equal(context.premiumSignedIn,true);assert.equal(callbacks.size,0);
});

test('default favicon request serves the existing Zorvi tab icon before the 404 fallback',()=>{
 const server=read('server.js');
 const icon=read('zorvi-tab-icon.svg');
 const route=server.indexOf("app.get('/favicon.ico'");
 const fallback=server.indexOf("app.use((req, res) => res.status(404).json");
 assert.ok(route>=0&&fallback>route,'favicon fallback must be registered before the catch-all 404');
 assert.match(server,/app\.get\('\/favicon\.ico',[\s\S]*?sendFile\(page\('zorvi-tab-icon\.svg'\)\)/);
 assert.ok(icon.startsWith('<svg '),'existing tab icon must be a valid SVG asset');
});

test('a rejected sports feed stops unattended requests and can recover on demand',async()=>{
 const {createEventFeed}=require('../zorvi-cinevid-events');
 let now=Date.now(),calls=0;
 const feed=createEventFeed({clock:()=>now,warn:()=>{},request:async()=>++calls===1
   ?{ok:false,status:406,headers:new Headers()}
   :{ok:true,status:200,json:async()=>({events:[]})}});
 const first=await feed();assert.equal(first.unavailable,true);
 assert.equal(feed.healthSnapshot().retry_scheduled,false);
 await feed();assert.equal(calls,1);
 now+=first.retryAfter*1000+1;await feed();assert.equal(calls,2);
});

test('TV refresh updates both the active chart and companion without stealing remote focus',async()=>{
 const src=read('assets/zorvi-tv.js');
 for(const style of ['prime','netflix']){
  const chart=style+'-top-picks',network='network-'+style;
  const sandbox={catalog:{curated:[]},readTvStyle:()=>style,tvHostname:'zorvi.live',expandedTvHome:true,
   preferences:{},catalogLoading:false,document:{hidden:false},overlay:false,modal:{hidden:true},window:{},
   view:'home',catalogRevision:1,deadlineSignal:()=>null,shelves:{contains:()=>true},byTitle:new Map(),
   titleKey:item=>item.id,catalogTitle:item=>item,preferContentTitles:items=>items,
   api:async()=>({collections:[{id:chart,results:[{id:1}]},{id:network,results:[{id:2}]}]})};
  vm.runInNewContext(src.slice(src.indexOf('const normalized = (rows, hint)'),src.indexOf('function applyTvReleases'))+';globalThis.refresh=refreshNetflixRanking;',sandbox);
  await sandbox.refresh();
  assert.equal(sandbox.catalog.curated.find(r=>r.id===chart).items[0].id,1);
  assert.equal(sandbox.catalog.curated.find(r=>r.id===network).items[0].id,2);
 }
});
