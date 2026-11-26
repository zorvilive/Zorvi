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
  if(url.hostname!=='zorvi.live'){if(route.request().resourceType()==='image')return route.fulfill({status:200,contentType:'image/svg+xml',body:svg});return route.abort();}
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
  const file=path.resolve(root,p==='/'?'index.html':p==='/tv'?'zorvi-tv.html':'.'+p);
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
