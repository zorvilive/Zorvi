'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const movies=Array.from({length:15},(_,i)=>({id:i+1,title:'Fixture Movie '+(i+1),name:'Fixture Movie '+(i+1),media_type:'movie',original_language:'en',overview:'Fixture synopsis for local layout testing.',poster_path:'/fixture.jpg',backdrop_path:'/fixture.jpg',release_date:'2025-01-01',vote_average:7,genre_ids:[28,18]}));
const series=movies.map(x=>({...x,id:x.id+100,media_type:'tv',name:'Fixture Series '+x.id,first_air_date:'2025-01-01'}));
const json=(route,body)=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="100%" height="100%" fill="#26334b"/></svg>';
async function fixture(context){
 await context.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(!['zorvi.live','zorvi.onrender.com'].includes(url.hostname)){if(route.request().resourceType()==='image')return route.fulfill({status:200,contentType:'image/svg+xml',body:svg});return route.abort();}
  const p=url.pathname;
  if(p.startsWith('/api/')){
   if(p==='/api/auth/me')return json(route,{user:null});
   if(p==='/api/tv/catalog')return json(route,{movies,series,trending:movies,regional:movies,languageTitles:movies,languageSeries:series});
   if(p==='/api/collections')return json(route,{collections:[]});
   if(p==='/api/just-released')return json(route,{movies,series});
   if(p==='/api/tv/provider-logos')return json(route,{logos:{}});
   if(p.startsWith('/api/media/'))return json(route,{id:1,media_type:'movie',title:'Fixture',runtime:100});
   if(p==='/api/guest/ping')return json(route,{type:'guest',tag:'Guest-TEST1234'});
   return json(route,{results:movies,total_pages:1,page:1,items:[],profiles:[],rows:[],progress:[],watchlist:[],user:null});
  }
  const file=path.resolve(root,p==='/'?'index.html':p==='/tv'?'zorvi-tv.html':p==='/get-app'?'zorvi-preview-get-app.html':'.'+p);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:'Fixture not found'});
  if(p==='/')return route.fulfill({status:200,contentType:'text/html',body:require(path.join(root,'zorvi-site-experience.js')).decorate(fs.readFileSync(file,'utf8'),'browse')});
  return route.fulfill({path:file});
 });
}
async function testTv(browser,style,width,height){
 const context=await browser.newContext({viewport:{width,height}});
 try{
  await fixture(context);
  await context.addInitScript(({style})=>{
   localStorage.setItem('zorvi:browse-style:v1',style);
   localStorage.setItem('zorvi:tv:preferences-v1',JSON.stringify({language:'en',audio:'en',region:'US'}));
  },{style});
  const page=await context.newPage();
  await page.goto('https://zorvi.live/tv',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.ZorviTVMainReady===true,{},{timeout:15000});
  await page.locator('.tv-row .tv-card').first().waitFor({state:'attached',timeout:15000});
  assert.equal(await page.locator('html').getAttribute('data-tv-experience'),style);
  const header=await page.locator('.tv-header').boundingBox();
  const tools=await page.locator('.tv-tools').boundingBox();
  const nav=await page.locator('.tv-nav').boundingBox();
  assert.ok(header&&tools&&nav,'header lanes must exist');
  assert.ok(nav.x+nav.width<=tools.x+2,'navigation must not overlap utilities');
  assert.ok(tools.x+tools.width<=width+1,'utility lane must remain inside viewport');
  for(const tab of ['genres','subscriptions']){
   const button=page.locator('[data-tv-view="'+tab+'"]');assert.equal(await button.count(),1);await button.focus();await page.keyboard.press('Enter');
   await page.locator('.tv-discovery-page').waitFor({state:'visible',timeout:10000});
  }
  await page.locator('[data-tv-view="home"]').focus();await page.keyboard.press('Enter');
  await page.locator('.tv-row .tv-card').first().waitFor({state:'attached',timeout:10000});
  const card=page.locator('.tv-row .tv-card').first();await card.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.evaluate(()=>document.activeElement?.classList.contains('tv-card')),true,'D-pad focus remains on a catalogue card');
 }finally{await context.close();}
}
test('TV header, discovery and remote navigation at representative resolutions',async()=>{
 const browser=await chromium.launch({headless:true});
 try{for(const [width,height] of [[960,540],[1280,720],[1920,1080]])for(const style of ['zorvi','netflix','prime'])await testTv(browser,style,width,height);}
 finally{await browser.close();}
});

test('native TV previews support all three appearances and consistent remote browsing',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const platform of ['lg-webos','samsung-tizen','vidaa-hosted']){
   const context=await browser.newContext({viewport:{width:960,height:540}});
   try{
    await fixture(context);
    const page=await context.newPage();
    const url='https://zorvi.live/sources/'+platform+'/index.html';
    await page.goto(url,{waitUntil:'domcontentloaded'});
    await page.locator('#items .tile').first().waitFor();
    for(const look of ['zorvi','netflix','prime']){
     await page.locator('#appearance-open').focus();await page.keyboard.press('Enter');
     await page.locator('#appearance-dialog').waitFor({state:'visible'});
     await page.locator('[data-look="'+look+'"]').focus();await page.keyboard.press('Enter');
     assert.equal(await page.locator('html').getAttribute('data-tv-experience'),look);
     assert.equal(await page.evaluate(()=>document.activeElement.id),'appearance-open');
     await page.locator('[data-tab="movies"]').focus();await page.keyboard.press('Enter');
     assert.equal(await page.locator('#section-title').textContent(),'Movies');
     await page.locator('#items .tile').first().focus();await page.keyboard.press('ArrowRight');
     assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('tile')),true);
     const nav=await page.locator('.top .nav').boundingBox(),appearance=await page.locator('#appearance-open').boundingBox(),account=await page.locator('#account-open').boundingBox();
     assert.ok(nav.x+nav.width<=appearance.x+2,'native nav cannot overlap appearance');
     assert.ok(account.x+account.width<=961,'account stays on screen');
     await page.locator('[data-tab="search"]').focus();await page.keyboard.press('Enter');
     await page.locator('#search-text').fill('Fixture Movie 1');await page.locator('#search-text').press('Enter');
     await page.locator('#items .tile').first().waitFor();
     assert.match(await page.locator('#items .tile').first().getAttribute('aria-label'),/Fixture Movie 1/);
     await page.locator('[data-tab="series"]').focus();await page.keyboard.press('Enter');
     assert.equal(await page.locator('#section-title').textContent(),'Series');
     await page.locator('#appearance-open').focus();await page.keyboard.press('Enter');await page.keyboard.press('Escape');
     assert.equal(await page.locator('#appearance-dialog').isVisible(),false);
    }
    await page.reload({waitUntil:'domcontentloaded'});await page.locator('#items .tile').first().waitFor();
    assert.equal(await page.locator('html').getAttribute('data-tv-experience'),'prime','appearance must persist after restart');
   }finally{await context.close()}
  }
 }finally{await browser.close()}
});

test('staging download center groups devices and keeps setup and theme in sync',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const style of ['zorvi','netflix','prime']){
   const context=await browser.newContext({viewport:{width:390,height:844}});
   try{
    await context.addInitScript(style=>localStorage.setItem('zorvi:browse-style:v1',style),style);
    await context.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.hostname!=='zorvi.onrender.com')return route.abort();
      const file=path.resolve(root,u.pathname==='/get-app'?'zorvi-preview-get-app.html':'.'+u.pathname);
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
      return route.fulfill({path:file});
    });
    const page=await context.newPage();await page.goto('https://zorvi.onrender.com/get-app',{waitUntil:'domcontentloaded'});
    await page.locator('[data-device-group="tv"]').waitFor();
    assert.equal(await page.locator('html').getAttribute('data-pv-look'),style);
    await page.locator('[data-device-group="tv"]').click();
    assert.equal(await page.locator('[data-device="samsung"]').isVisible(),true);
    assert.equal(await page.locator('[data-device="iphone"]').isVisible(),false);
    await page.locator('[data-device="samsung"]').click();
    await page.getByRole('button',{name:'Tizen',exact:true}).click();
    assert.equal(await page.locator('#pvGuideAction').getAttribute('href'),'/tv-preview/download/Zorvi-Samsung-DEVELOPER-UNSIGNED.wgt');
    assert.equal(await page.locator('#pvGuideInstaller').getAttribute('href'),'https://apps2samsung.com/');
    await page.locator('[data-device-group="mobile"]').click();
    assert.equal(await page.locator('[data-device="android-phone"]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#pvGuideInstaller').count(),0);
    assert.equal(await page.locator('[data-device="samsung"]').isVisible(),false);
    await page.locator('[data-device-group="other"]').click();
    assert.equal(await page.locator('[data-device="apple"]').isVisible(),true);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile install center must not overflow horizontally');
   }finally{await context.close()}
  }
 }finally{await browser.close()}
});

test('Get App is theme-native, accessible and absent from television navigation',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const host of ['zorvi.onrender.com','zorvi.live']) for(const style of ['netflix','prime']){
   for(const width of [1440,390]){
    const context=await browser.newContext({viewport:{width,height:900}});
    try{
     await fixture(context);
     await context.addInitScript(style=>{localStorage.setItem('zorvi:browse-style:v1',style);localStorage.setItem('zorvi:interface-intro:v1','1');localStorage.setItem('zorvi:free-account-welcome:skipped:v1','yes');},style);
     const page=await context.newPage();await page.goto('https://'+host+'/',{waitUntil:'domcontentloaded'});
     const button=page.locator('.zs-cinema-get-app');
     await button.waitFor({state:'visible'});
     assert.equal(await button.count(),1);
     assert.equal(await button.getAttribute('href'),'/get-app');
     assert.equal(await button.getAttribute('aria-label'),'Get Zorvi app');
     const rect=await button.boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width+1,'Get App fits in header');
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No horizontal overflow');
     await button.click();await page.waitForURL('**/get-app');
    }finally{await context.close()}
   }
   const context=await browser.newContext({viewport:{width:1280,height:720},userAgent:'Mozilla/5.0 (Linux; Android 11; AFTDEC012E) AppleWebKit/537.36 ZorviTV/1.7'});
   try{
    await fixture(context);
    await context.addInitScript(style=>{localStorage.setItem('zorvi:browse-style:v1',style);localStorage.setItem('zorvi:interface-intro:v1','1');localStorage.setItem('zorvi:free-account-welcome:skipped:v1','yes');localStorage.setItem('zorvi:tv:preferences-v1',JSON.stringify({language:'en',region:'US',audio:'en'}));},style);
    const page=await context.newPage();await page.goto('https://'+host+'/?desktop=1',{waitUntil:'domcontentloaded'});
    await page.locator('html.zs-clean-ready.zorvi-tv-device').waitFor({state:'attached'});
    assert.equal(await page.locator('.zs-cinema-get-app,.z-universal-install-trigger,a[href="/get-app"]').count(),0,'TV browser has no Get App navigation');
    await page.goto('https://'+host+'/tv',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ZorviTVMainReady===true);
    assert.equal(await page.locator('.zs-cinema-get-app,.z-universal-install-trigger,a[href="/get-app"]').count(),0,'TV app has no Get App navigation');
   }finally{await context.close()}
  }
 }finally{await browser.close()}
});

test('clean admin and staff workspaces preserve navigation, roles and tools without overflowing mobile',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const [host,width,owner] of [['zorvi.onrender.com',1440,true],['zorvi.onrender.com',390,false],['zorvi.live',1440,true]]){
   const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
   try{
    await fixture(context);
    await context.route('**/admin',route=>route.fulfill({path:path.join(root,'zorvi-admin.html')}));
    await context.route('**/workspace-fixture/staff',route=>route.fulfill({status:200,contentType:'text/html; charset=utf-8',body:fs.readFileSync(path.join(root,'zorvi-staff.html'),'utf8')}));
    const ticket={id:'52',type:'support',title:'TV app login report',description:'Remote cannot select login.',status:'new',priority:'normal',source_type:'member_report',reporter_email:'fixture@example.test',assigned_to:null,due_at:null,created_at:Date.now(),updated_at:Date.now()};
    const film={...ticket,id:'53',type:'playback',title:'Playback issue: Example film',media_type:'movie',media_id:'12345',media_title:'Example film',reported_provider:'cinesrc'};
    const series={...ticket,id:'54',type:'playback',title:'Playback issue: Example series',media_type:'tv',media_id:'4321',media_title:'Example series',season_number:2,episode_number:4,reported_provider:'stellar'};
    await context.route('**/api/**',async route=>{
     const p=new URL(route.request().url()).pathname;
     const responses={
      '/api/auth/me':{user:{id:owner?1:2,email:'staff@example.test',role:'admin'}},
      '/api/profile/language':{language:'en',shouldPrompt:false},
      '/api/admin/me':{owner},
      '/api/admin/overview':{as_of:Date.now(),counts:{registered_users:2,active_today:1},daily:[],popular:[],appearances:[],interface_history:[],client_health:[],audience_retention:{day_base:2,day_returned:1,week_base:2,week_returned:1,week_active:2}},
      '/api/admin/backend-health':{recent:{},backup:{verified:false}},
      '/api/admin/title-requests':{counts:{pending:1},requests:[],pages:1,page:1},
      '/api/admin/users':{users:[],total:0,page:1,pages:1},
      '/api/admin/audit':{events:[]},
      '/api/staff/me':{role:owner?'owner':'support',owner,permissions:owner?['repair','support','playback','community','homepage','playlist','request','general','audit','team']:['support','playback','repair']},
      '/api/staff/dashboard':{summary:[{status:'new',priority:'high',total:2}],recent:[ticket],new_reports:1,pending_requests:owner?3:null},
      '/api/staff/cases':{cases:[ticket,film,series],page:1,pages:1,total:3},
      '/api/staff/cases/53':{case:film,notes:[],messages:[]},
      '/api/staff/cases/54':{case:series,notes:[],messages:[]},
      '/api/staff/source-policy':{blocks:[],defaults:[],allowed_providers:['cinesrc','stellar']},
      '/api/staff/cases/52':{case:ticket,notes:[],messages:[]},
      '/api/staff/team':{team:[],owner}
     };
     if(Object.hasOwn(responses,p))return json(route,responses[p]);return route.fallback();
    });
    const page=await context.newPage();
    await page.goto('https://'+host+'/admin',{waitUntil:'domcontentloaded'});
    const staged=host==='zorvi.onrender.com';
    if(staged){
     await page.locator('html.z-workspace-clean.z-workspace-admin').waitFor({state:'attached'});
     await page.locator('#systemHealthPanel').waitFor({state:'visible'});
     const detail=page.locator('details.zw-detail').filter({has:page.locator('#interfaceUsage')});
     assert.equal(await detail.count(),1);
     assert.equal(await detail.getAttribute('open'),null);
     await detail.locator('summary').click();await page.locator('#interfaceUsage').waitFor({state:'visible'});
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'admin viewport must fit');
     await page.locator('[data-tab="users"]').click();
     await page.locator('#usersPage').waitFor({state:'visible'});
     await page.locator('[data-audience="activity"]').click();
     await page.locator('#audienceRetention').waitFor({state:'visible'});
     assert.equal(await page.locator('.zw-owner-log').isVisible(),owner,'owner audit disclosure follows authenticated role');
     if(owner){await page.locator('.zw-owner-log summary').click();await page.locator('#adminAuditPanel').waitFor({state:'visible'});}
    }else assert.equal(await page.locator('html.z-workspace-clean').count(),0,'production admin unchanged');
    await page.close();
    const staffPage=await context.newPage();
    const staffResponse=await staffPage.goto('https://'+host+'/workspace-fixture/staff',{waitUntil:'domcontentloaded'});
    assert.equal(staffResponse.status(),200);
    assert.match(await staffResponse.text(),/id="metricOpen"/,'Authenticated staff layout fixture must serve the actual staff template');
    await staffPage.locator('#metricOpen').waitFor({state:'visible',timeout:10000}).catch(async err=>{throw new Error('Staff layout at '+staffPage.url()+': '+(await staffPage.locator('body').innerText()).slice(0,300),{cause:err})});
    await staffPage.waitForFunction(()=>document.getElementById('metricOpen')?.textContent==='2');
    if(staged){
     await staffPage.locator('html.z-workspace-clean.z-workspace-staff').waitFor({state:'attached'});
     const guide=staffPage.locator('details.zw-detail').filter({hasText:'Staff guide'});
     assert.equal(await guide.getAttribute('open'),null);
     await guide.locator('summary').click();assert.ok(await guide.locator('.zsc-guide').first().isVisible());
     assert.ok(await staffPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'staff viewport must fit');
     assert.equal(await staffPage.locator('#workQueueTabs').isVisible(),false);
     assert.equal(await staffPage.locator('.zsc-sidebar [data-source="member_report"],.zsc-sidebar [data-view="requests"],.zsc-sidebar [data-view="playback"]').count(),0);
     await staffPage.locator('#workQueueNav').click();
     await staffPage.locator('#workQueueTabs').waitFor({state:'visible'});
     assert.equal(await staffPage.locator('[data-view="requests"]').isVisible(),owner);
     assert.equal(await staffPage.locator('[data-view="playback"], [data-source="member_report"]').count(),0);
     assert.equal(await staffPage.locator('#ticketDiagnostics').getAttribute('open'),null);
     assert.equal(await staffPage.locator('#caseStatus').inputValue(),'open');
     assert.equal(await staffPage.locator('.zsc-work-filters').getAttribute('open'),null);
     await staffPage.locator('#viewCases').waitFor({state:'visible'});
     assert.equal(await staffPage.locator('#caseOrigin').inputValue(),'all');
     assert.equal(await staffPage.locator('#workQueueTasks').getAttribute('aria-pressed'),'true');
     assert.equal(await staffPage.locator('#workQueueNav').getAttribute('aria-current'),'page');
     await staffPage.locator('.zsc-work-filters summary').click();
     assert.equal(await staffPage.locator('#caseAssigned').isVisible(),false);
     await staffPage.locator('#caseType').selectOption('support');
     await staffPage.locator('#workQueueTasks').click();
     assert.equal(await staffPage.locator('#caseOrigin').inputValue(),'all');
     assert.equal(await staffPage.locator('#caseType').inputValue(),'all');
     assert.ok(await staffPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'unified work queue must fit viewport');
     await staffPage.locator('#zscNewCase').click();await staffPage.locator('#caseDialog').waitFor({state:'visible'});
     await staffPage.keyboard.press('Escape');await staffPage.locator('#caseDialog').waitFor({state:'hidden'});
     await staffPage.locator('#caseList button').first().click();
     await staffPage.locator('#ticketResolution').waitFor({state:'visible'});
     assert.equal(await staffPage.locator('#ticketProvider').count(),0,'general support has no selected title yet');
     assert.ok(await staffPage.locator('#ticketPlaybackTools summary').isVisible(),'playback tools are discoverable in support ticket');
     assert.equal(await staffPage.locator('#editCaseForm').isVisible(),false,'advanced fields are collapsed');
     const dialog=await staffPage.locator('.zsc-dialog').boundingBox();
     assert.ok(dialog&&dialog.x>=0&&dialog.x+dialog.width<=width+1,'ticket fits horizontally');
     assert.ok(dialog.y>=0&&dialog.y+dialog.height<=901,'ticket fits viewport vertically');
     assert.equal(await staffPage.locator('#noteForm').isVisible(),false,'notes are removed from ticket workflow');
     assert.equal(await staffPage.locator('#ticketPassOwner').count(),1);
     assert.equal(await staffPage.locator('#ticketPassOwner').textContent(),owner?'Move to owner inbox':'Pass to owner');
     await staffPage.locator('#ticketPlaybackTools summary').click();
     assert.ok(await staffPage.locator('#ticketTitleSearch').isVisible());
     await staffPage.locator('#ticketPlaybackTools summary').click();
     await staffPage.locator('details.zsc-ticket-fold').filter({has:staffPage.locator('#memberThread')}).locator('summary').click();
     assert.ok(await staffPage.locator('#replyForm').isVisible(),'member replies remain available');
     await staffPage.keyboard.press('Escape');await staffPage.locator('#caseDialog').waitFor({state:'hidden'});
     for(const [name,href] of [['Example film','/watch/movie/12345'],['Example series','/watch/tv/4321?season=2&episode=4']]){
      await staffPage.locator('#caseList .zsc-item').filter({hasText:name}).getByRole('button',{name:'Open →'}).click();
      await staffPage.locator('#ticketProvider').waitFor({state:'visible'});
      assert.equal(await staffPage.locator('.zsc-ticket-test').getAttribute('href'),href);
      assert.ok(await staffPage.locator('#ticketSaveDefault').isVisible());
      assert.equal(await staffPage.locator('#ticketPassOwner').count(),1);
     assert.equal(await staffPage.locator('#ticketPassOwner').textContent(),owner?'Move to owner inbox':'Pass to owner');
      assert.equal(await staffPage.locator('#viewPlayback').isVisible(),false);
      assert.equal(await staffPage.locator('#viewCases').isVisible(),true);
      assert.equal(await staffPage.locator('#ticketDiagnostics').getAttribute('open'),null);
      const bounds=await staffPage.locator('.zsc-dialog').boundingBox();
      assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=width+1&&bounds.y>=0&&bounds.y+bounds.height<=901,'playback ticket fits viewport');
      await staffPage.keyboard.press('Escape');await staffPage.locator('#caseDialog').waitFor({state:'hidden'});
     }
    }else assert.equal(await staffPage.locator('html.z-workspace-clean').count(),0,'production staff unchanged');
   }finally{await context.close();}
  }
 }finally{await browser.close();}
});

test('mobile audit: search grids fit all appearances at narrow widths and new discovery is available on both Zorvi hosts',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const style of ['zorvi','netflix','prime'])for(const width of [320,390,480]){
   const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
   try{
    await fixture(context);
    await context.addInitScript(style=>{localStorage.setItem('zorvi:browse-style:v1',style);localStorage.setItem('zorvi:interface-intro:v1','1');localStorage.setItem('zorvi:free-account-welcome:skipped:v1','yes');},style);
    const page=await context.newPage();await page.goto('https://zorvi.onrender.com/',{waitUntil:'domcontentloaded'});
    await page.locator('#zorviSurprise').waitFor({state:'attached'});
    assert.equal(await page.locator('#zorviSurprise').count(),1);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'mobile homepage must fit viewport');
    await page.evaluate(()=>{document.getElementById('openSearch').click()});
    await page.locator('#searchInput').waitFor({state:'visible'});
    await page.locator('#searchInput').fill('Fixture');
    await page.locator('#searchInput').press('Enter');
    await page.waitForFunction(()=>document.querySelector('#searchResults')?.children.length>0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'search must fit viewport');
   }finally{await context.close()}
  }
  const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  try{await fixture(context);const page=await context.newPage();await page.goto('https://zorvi.live/',{waitUntil:'domcontentloaded'});await page.locator('#zorviSurprise').waitFor({state:'attached'});assert.equal(await page.locator('#zorviSurprise').count(),1);}finally{await context.close()}
 }finally{await browser.close()}
});

test('Continue Watching landscape cards fill their frames on live and staging',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const host of ['zorvi.live','zorvi.onrender.com'])for(const style of ['netflix','prime'])for(const width of [390,1440]){
   const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
   try{
    await fixture(context);
    await context.addInitScript(style=>{localStorage.setItem('zorvi:browse-style:v1',style);localStorage.setItem('zorvi:interface-intro:v1','1');localStorage.setItem('zorvi:free-account-welcome:skipped:v1','yes');},style);
    await context.route('**/api/progress/continue',route=>json(route,{results:[
      {media_type:'movie',media_id:99001,title:'Wide fixture',poster_path:'/portrait.jpg',backdrop_path:'/landscape.jpg',position_seconds:300,duration_seconds:900},
      {media_type:'movie',media_id:99002,title:'Poster fallback',poster_path:'/portrait.jpg',position_seconds:600,duration_seconds:900}
    ]}));
    const page=await context.newPage();await page.goto('https://'+host+'/',{waitUntil:'domcontentloaded'});
    const cards=page.locator('#continue-watching .zorvi-continue-card');
    await cards.nth(1).waitFor({state:'attached'});
    await page.waitForFunction(()=>document.querySelector('#continue-watching .zcontinue-wide-art img')?.src.includes('/landscape.jpg'));
    assert.equal(await page.locator('html').getAttribute('data-zstyle'),style);
    for(let i=0;i<2;i++){
     const card=cards.nth(i),img=card.locator('img');
     assert.equal(await img.evaluate(el=>getComputedStyle(el).objectFit),'cover');
     const bounds=await img.boundingBox(),frame=await card.boundingBox();
     assert.ok(bounds&&frame&&Math.abs(bounds.width-frame.width)<4,'artwork fills card width');
     assert.ok(Math.abs(bounds.width/bounds.height-16/9)<.05,'landscape aspect ratio');
     assert.equal(await card.locator('progress').count(),1);
     assert.equal(await card.locator('..').locator('.zcontinue-trigger').count(),1);
    }
   }finally{await context.close()}
  }
 }finally{await browser.close()}
});

test('subscription overview fills available width on both hosts with compact logos and mobile fit',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  for(const host of ['zorvi.live','zorvi.onrender.com'])for(const width of [390,1440,1848]){
   const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
   try{
    await fixture(context);
    await context.addInitScript(()=>{localStorage.setItem('zorvi:browse-style:v1','netflix');localStorage.setItem('zorvi:interface-intro:v1','1');localStorage.setItem('zorvi:free-account-welcome:skipped:v1','yes');});
    const page=await context.newPage();await page.goto('https://'+host+'/?browse=subscriptions',{waitUntil:'domcontentloaded'});
    const grid=page.locator('#webDiscovery .wd-provider-choices');
    await grid.waitFor({state:'visible'});
    assert.equal(await grid.locator('.wd-choice').count(),8);
    const layout=await grid.evaluate(el=>({width:el.getBoundingClientRect().width,parent:el.parentElement.getBoundingClientRect().width,cols:getComputedStyle(el).gridTemplateColumns.split(' ').length,overflow:el.scrollWidth>el.clientWidth+1}));
    assert.ok(layout.width>=layout.parent-3);
    assert.equal(layout.cols,width<=760?2:4);
    assert.equal(layout.overflow,false);
    const tile=grid.locator('.wd-choice').first();
    assert.ok(await tile.evaluate(el=>el.getBoundingClientRect().height<=191),'cards remain compact');
    assert.equal(await tile.locator('.wd-choice-name').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
   }finally{await context.close()}
  }
 }finally{await browser.close()}
});

test('Netflix Top 10 uses ranked network titles, preserves order and isolates other looks',async()=>{
 const browser=await chromium.launch({headless:true});
 const ranked=series.slice(0,10).map((x,i)=>({...x,id:8000+i,name:'Netflix fixture '+(i+1),popularity:100-i}));
 const prime=series.slice(0,10).map((x,i)=>({...x,id:9000+i,name:'Prime fixture '+(i+1),popularity:100-i}));
 const collections=[{id:'netflix-top-picks',title:'Netflix Top 10 picks',type:'tv',results:ranked},{id:'network-netflix',title:'From Netflix',type:'tv',results:ranked.slice().reverse()},{id:'network-prime',title:'From Prime Video',type:'tv',results:[...prime,{...prime[0],id:11001,name:'Extra Prime title'}]}];
 try{
  for(const host of ['zorvi.onrender.com','zorvi.live'])for(const width of [390,1440]){
   const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
   try{
    await fixture(context);
    await context.route('**/api/collections',route=>json(route,{collections}));
    await context.addInitScript(()=>{localStorage.setItem('zorvi:browse-style:v1','netflix');localStorage.setItem('zorvi:interface-intro:v1','1');localStorage.setItem('zorvi:free-account-welcome:skipped:v1','yes');});
    const page=await context.newPage();await page.goto('https://'+host+'/',{waitUntil:'domcontentloaded'});
    const row=page.locator('#rail-netflix-top-picks');
    await row.waitFor({state:'attached'});
    assert.deepEqual(await row.locator('.cinema-numbered').evaluateAll(cards=>cards.map(c=>c.dataset.id)),ranked.map(x=>'tv-'+x.id));
    assert.deepEqual(await row.locator('.cinema-rank-number').allTextContents(),ranked.map((_,i)=>String(i+1)));
    assert.equal(await page.locator('#rail-popular.cinema-top-ten').count(),0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   }finally{await context.close();}
  }
  for(const style of ['netflix','prime','zorvi']){
   const context=await browser.newContext({viewport:{width:1280,height:720},serviceWorkers:'block'});
   try{
    await fixture(context);
    await context.route('**/api/collections',route=>json(route,{collections}));
    await context.addInitScript(style=>{localStorage.setItem('zorvi:browse-style:v1',style);localStorage.setItem('zorvi:tv:preferences-v1',JSON.stringify({language:'en',audio:'en',region:'US'}));},style);
    const page=await context.newPage();await page.goto('https://zorvi.live/tv',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.ZorviTVMainReady===true);
    if(style==='netflix'){
     const row=page.locator('.tv-netflix-ranked');await row.waitFor({state:'attached'});
     assert.deepEqual(await row.locator('.tv-card').evaluateAll(cards=>cards.map(c=>c.dataset.titleKey)),ranked.map(x=>'tv-'+x.id));
     assert.deepEqual(await row.locator('.tv-card').evaluateAll(cards=>cards.map(c=>c.dataset.rank)),ranked.map((_,i)=>String(i+1)));
     await row.locator('.tv-card').first().focus();await page.keyboard.press('ArrowRight');
     assert.ok(await page.evaluate(()=>document.activeElement?.classList.contains('tv-card')));
    }else{
     await page.getByRole('heading',{name:'From Prime Video',exact:true}).first().waitFor({state:'attached',timeout:10000});
     assert.equal(await page.locator('.tv-netflix-ranked').count(),0);
    }
   }finally{await context.close();}
  }
 }finally{await browser.close();}
});
