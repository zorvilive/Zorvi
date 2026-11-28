'use strict';
// Actual public production pages and catalogue metadata. No provider frames,
// playback, registration, sessions or other state-changing requests.
const test=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const origin='https://zorvi.live';
const looks=['zorvi','netflix','prime'];
test('live desktop, phone and TV browser smoke across all appearances', {timeout:180000},async()=>{
 const browser=await chromium.launch({headless:true});
 const issues=[];
 try{
  for(const style of looks){
   for(const device of ['desktop','phone','tv']){
    const viewport=device==='desktop'?{width:1440,height:900}:device==='phone'?{width:390,height:844}:{width:1280,height:720};
    const context=await browser.newContext({viewport,isMobile:device==='phone',hasTouch:device==='phone',serviceWorkers:'block'});
    const prefix=style+'/'+device;
    try{
     await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(!['GET','HEAD'].includes(req.method())||url.pathname.startsWith('/api/guest/')||req.resourceType()==='media')return route.abort('blockedbyclient');
      if(url.origin!==origin){
       if(['image','font','stylesheet'].includes(req.resourceType()))return route.continue();
       return route.abort('blockedbyclient');
      }
      return route.continue();
     });
     await context.addInitScript(style=>{
      localStorage.setItem('zorvi:browse-style:v1',style);
      localStorage.setItem('zorvi:interface-intro:v1','1');
      localStorage.setItem('zorvi:free-account-welcome:skipped:v1','yes');
      localStorage.setItem('zorvi:tv:preferences-v1',JSON.stringify({language:'en',region:'US',audio:'en'}));
     },style);
     const page=await context.newPage();
     page.on('pageerror',e=>issues.push(prefix+' uncaught: '+e.message.slice(0,180)));
     page.on('response',r=>{const u=new URL(r.url());if(u.origin===origin&&(r.status()>=500||r.status()===429||r.status()===404&&['script','stylesheet','document'].includes(r.request().resourceType())))issues.push(prefix+' HTTP '+r.status()+' '+u.pathname);});
     const response=await page.goto(origin+(device==='tv'?'/tv':'/'),{waitUntil:'domcontentloaded',timeout:25000});
     assert.equal(response.status(),200);
     if(device==='tv'){
      await page.waitForFunction(()=>window.ZorviTVMainReady===true,{},{timeout:20000});
      assert.equal(await page.locator('html').getAttribute('data-tv-experience'),style);
      const card=page.locator('.tv-row .tv-card').first();
      await card.waitFor({state:'attached',timeout:20000});
      await card.focus();await page.keyboard.press('ArrowRight');
      assert.ok(await page.evaluate(()=>document.activeElement?.classList.contains('tv-card')),'TV focus should remain on a card');
     }else{
      await page.locator('#zorviSurprise').waitFor({state:'attached',timeout:20000});
      assert.equal(await page.locator('html').getAttribute('data-zsite-style'),style);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'homepage overflow');
      await page.evaluate(()=>document.getElementById('openSearch').click());
      await page.locator('#searchInput').waitFor({state:'visible',timeout:10000});
      if(device==='phone'){
       await page.locator('#searchInput').fill('Inception');
       await page.locator('#searchInput').press('Enter');
       await page.waitForFunction(()=>document.querySelector('#searchResults')?.children.length>0,{},{timeout:20000});
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'search overflow');
     }
     console.log('PASS browser '+prefix);
    }catch(e){issues.push(prefix+': '+e.message.slice(0,300))}
    finally{await context.close();}
   }
  }
  assert.deepEqual(issues,[]);
 }finally{await browser.close()}
});
