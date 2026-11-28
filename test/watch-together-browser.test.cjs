'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),id='a'.repeat(32),base='/api/party/'+id;
const html=fs.readFileSync(path.join(root,'zorvi-party.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,tag=>tag.includes('zorvi-party-sync.js')?tag:'');
const controller=fs.readFileSync(path.join(root,'assets/zorvi-party-sync.js'),'utf8');
test('all playback control IDs referenced by the controller exist on the page',()=>{
 const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
 for(const m of controller.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.has(m[1]),'Missing #'+m[1]);
 for(const name of ['partyQuickBack','partyQuickForward','partyQuickPlay','partyQuickPause','partyQuickMute','partyQuickVolume'])assert.ok(ids.has(name),name);
});
test('host and guest controls share play, pause, seek and cinema while audio stays local',async()=>{
 const browser=await chromium.launch({headless:true});
 let room={id,host_id:1,host_username:'Host',media_type:'movie',media_id:1,title:'Synthetic test film',poster_path:'',is_playing:false,position_seconds:0,state_at:Date.now(),state_version:1,control_version:0,control_action:'pause',expires_at:Date.now()+3600000,cinema_mode:false,max_members:8,guest_access_enabled:true,host_online:true,provider_id:'my-server',provider_name:'Test video',source_kind:'video',source_url:'/assets/videos/test-fixture.mp4',sync_capability:'native'};
 const writes=[],errors=[];
 async function open(host){
  const context=await browser.newContext({viewport:host?{width:1366,height:900}:{width:390,height:844},serviceWorkers:'block'});
  await context.addInitScript(({id,host})=>{
   sessionStorage.setItem('zorvi-guide-'+id+'-'+(host?'host':'guest'),'seen');
   const states=new WeakMap(),state=v=>{if(!states.has(v))states.set(v,{paused:true,time:0});return states.get(v)};
   Object.defineProperties(HTMLMediaElement.prototype,{readyState:{configurable:true,get(){return 4}},duration:{configurable:true,get(){return 3600}},paused:{configurable:true,get(){return state(this).paused}},currentTime:{configurable:true,get(){return state(this).time},set(v){state(this).time=Number(v);queueMicrotask(()=>this.dispatchEvent(new Event('seeked')))}}});
   HTMLMediaElement.prototype.play=function(){state(this).paused=false;queueMicrotask(()=>this.dispatchEvent(new Event('playing')));return Promise.resolve()};
   HTMLMediaElement.prototype.pause=function(){if(!state(this).paused){state(this).paused=true;queueMicrotask(()=>this.dispatchEvent(new Event('pause')))}};
  },{id,host});
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url()),p=u.pathname,method=route.request().method();
   const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
   if(p==='/party/'+id)return route.fulfill({contentType:'text/html',body:html});
   if(p==='/api/social/overview')return json({error:'Friends unavailable'},503);
   if(p===base+'/events')return route.abort();
   if(p===base)return json({party:room,viewer:{id:host?1:'guest:fixture',host,guest:!host},members:[{id:1,role:'host',username:'Host',online:true,player_status:'ready'},{id:'guest:fixture',role:'joined',username:'Guest',online:true,player_status:'needs_tap',guest:true}],server_now:Date.now()});
   if(p===base+'/state'&&method==='POST'){
    const body=route.request().postDataJSON();writes.push({host,...body});if(!host)return json({error:'Only host'},403);
    room={...room,state_version:room.state_version+1,control_version:room.control_version+(body.action==='sync'?0:1),control_action:body.action==='resync'?'seek':body.action,position_seconds:body.position_seconds,state_at:Date.now(),is_playing:body.action==='play'?true:body.action==='pause'?false:body.action==='resync'?body.is_playing:room.is_playing};
    return json({success:true});
   }
   if(p===base+'/cinema'){const body=route.request().postDataJSON();room={...room,cinema_mode:body.enabled,state_version:room.state_version+1};return json({success:true})}
   if(p.startsWith('/api/'))return json({success:true});
   if(p.startsWith('/assets/videos/'))return route.abort();
   const file=path.resolve(root,'.'+p);if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
   return route.fulfill({status:404,body:''});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto('https://zorvi.onrender.com/party/'+id,{waitUntil:'domcontentloaded'});
  await page.locator('#videoShell video').waitFor({state:'attached'});await page.waitForFunction(()=>!document.getElementById('partyQuickControls').hidden);
  return {context,page};
 }
 const wait=async(page,fn)=>page.waitForFunction(fn,undefined,{timeout:10000});
 try{
  const h=await open(true),g=await open(false);
  assert.equal(await g.page.locator('#partyHostTools').isHidden(),true);assert.equal(await g.page.locator('#partyQuickHost').isHidden(),true);
  assert.equal(await h.page.locator('#partyHostPlay').isEnabled(),true,'a stalled guest must not block host');
  await h.page.locator('#partyHelp').click();await h.page.locator('#partyGuideClose').click();
  await h.page.locator('#partyHostPlay').click();
  await wait(g.page,()=>document.querySelector('#videoShell video').paused===false);
  assert.ok(writes.some(x=>x.action==='play'&&x.host));
  await h.page.locator('#partyHostSeek').fill('12:30');await h.page.locator('#partyHostSeek').press('Enter');
  await wait(g.page,()=>document.querySelector('#videoShell video').currentTime>=748);
  assert.ok(writes.some(x=>x.action==='seek'&&x.position_seconds===750));
  await h.page.locator('#partyQuickPause').click();await wait(g.page,()=>document.querySelector('#videoShell video').paused);
  await h.page.locator('#partyQuickForward').click();await wait(g.page,()=>document.querySelector('#videoShell video').currentTime>=758);
  await h.page.locator('#partyResync').click();await wait(h.page,()=>document.getElementById('partyStatus').textContent.includes('Syncing'));
  await g.page.locator('#partyQuickMute').click();assert.equal(await g.page.locator('video').evaluate(v=>v.muted),true);assert.equal(await h.page.locator('video').evaluate(v=>v.muted),false);
  await h.page.locator('#partyCinemaEveryone').click();await wait(g.page,()=>document.body.classList.contains('party-cinema'));
  await g.page.locator('#partyCinemaExit').click();await wait(g.page,()=>!document.body.classList.contains('party-cinema'));
  assert.equal(writes.some(x=>!x.host),false);assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
