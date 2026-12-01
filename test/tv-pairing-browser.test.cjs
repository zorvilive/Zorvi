'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const pairingScript=path.join(__dirname,'..','assets','zorvi-tv-pairing-live.js');
const fs=require('node:fs');
const guestRoutes=fs.readFileSync(path.join(__dirname,'..','zorvi-guest-routes.js'),'utf8');
const tvRuntime=fs.readFileSync(path.join(__dirname,'..','assets','zorvi-tv.js'),'utf8');
const playerRuntime=fs.readFileSync(path.join(__dirname,'..','assets','zorvi-player.js'),'utf8');
test('Fire TV navigation never exposes the website-only sign-in-to-sync page',()=>{
 const tvHtml=fs.readFileSync(path.join(__dirname,'..','zorvi-tv.html'),'utf8');
 assert.doesNotMatch(tvHtml,/tv-sync-link|Sign in to sync/i);
 assert.equal(tvHtml.includes('/login?return=%2Ftv'),false);
});
test('guest-first TV startup uses the existing private guest identity and keeps TV playback unlocked',()=>{
 assert.match(guestRoutes,/allowedPages = new Set\(\['home','tv'/);
 assert.match(guestRoutes,/app\.post\('\/api\/guest\/ping'/);
 assert.match(guestRoutes,/httpOnly: true/);
 assert.match(tvRuntime,/window\.zorviTvPlayback = \{/);
 assert.match(playerRuntime,/const premiumLocked = source => !tvPlayback && premiumProviders\.has\(source\?\.provider\) && !premiumSignedIn/);
});
const markup=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>
<div class="tv-shell"><button id="home">Home</button></div>
<section id="tvPairDialog" class="tv-pair-dialog" role="dialog" aria-modal="true" hidden>
 <div class="tv-pair-panel">
  <div class="tv-pair-left"><h1 id="tvPairTitle">Welcome to Zorvi</h1><img id="tvPairQR" alt="QR"><p id="tvPairQRCaption"></p></div>
  <div class="tv-pair-right">
   <p class="tv-pair-step">Step one</p><p id="tvPairPhoneInstructions"></p>
   <div id="tvPairCode">----</div><p class="tv-pair-expiry"></p>
   <p id="tvPairMessage" role="status"></p>
   <div class="tv-pair-actions">
    <button id="tvPairSignIn" type="button">Sign in</button>
    <button id="tvPairSignUp" type="button">Create account</button>
    <button id="tvPairRetry" type="button" hidden disabled aria-hidden="true" tabindex="-1">Legacy</button>
   </div>
  </div>
 </div>
</section></body></html>`;
async function openTv(sessionMode,query='?tvremote=1',agent='Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36'){
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1920,height:1080},userAgent:agent});
 let guestAttempts=0;
 await page.addInitScript(()=>{window.__guestPings=0;window.__deviceStarts=0;});
 await page.route('https://zorvi.live/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/tv')return route.fulfill({status:200,contentType:'text/html',body:markup});
  if(url.pathname==='/api/guest/ping'){
   await page.evaluate(()=>window.__guestPings++);
   guestAttempts++;
   if(sessionMode==='pending')await new Promise(resolve=>setTimeout(resolve,1500));
   if(sessionMode==='guest-offline'||(sessionMode==='guest-retry'&&guestAttempts===1))
    return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Guest service unavailable'})});
   if(sessionMode==='signed-in')return route.fulfill({status:204,body:''});
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({type:'guest',tag:'Guest-TEST1234'})});
  }
  if(url.pathname==='/api/tv/device/start'){
   await page.evaluate(()=>window.__deviceStarts++);
   return route.fulfill({status:201,contentType:'application/json',body:JSON.stringify({code:'3141',deviceSecret:'a'.repeat(64),expiresIn:300})});
  }
  if(url.pathname==='/api/auth/logout')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true})});
  return route.fulfill({status:404,contentType:'application/json',body:'{}'});
 });
 await page.goto('https://zorvi.live/tv'+query);
 await page.evaluate(()=>{
  window.ZorviTVStartup={stage(){},finish(value){window.__startupOutcome=value}};
  window.ZorviClientHealth={connectionRetry(){}};
 });
 await page.addScriptTag({path:pairingScript});
 return {browser,page};
}
test('Fire TV device user-agent is recognized on production without a query flag',async()=>{
 const {browser,page}=await openTv('signed-out','','Mozilla/5.0 (Linux; Android 11; AFTMM) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36');
 try{
  await page.waitForFunction(()=>window.ZorviTVPairing?.isApp===true);
  await page.waitForFunction(()=>window.__startupOutcome==='ready');
  assert.equal(await page.evaluate(()=>typeof window.zorviTvRemoteKey),'function');
  assert.equal(await page.evaluate(()=>document.querySelector('.tv-shell').inert),false);
 }finally{await browser.close();}
});
test('Fire TV opens directly as a guest without showing login or creating a TV pairing code',async()=>{
 const {browser,page}=await openTv('signed-out');
 try{
  await page.waitForFunction(()=>window.__startupOutcome==='ready');
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairDialog').hidden),true);
  assert.equal(await page.evaluate(()=>document.querySelector('.tv-shell').inert),false);
  assert.equal(await page.evaluate(()=>window.ZorviTVGuest?.tag),'Guest-TEST1234');
  assert.equal(await page.evaluate(()=>window.__guestPings),1);
  assert.equal(await page.evaluate(()=>window.__deviceStarts),0);
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairSignIn').hidden),true);
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairSignUp').hidden),true);
 }finally{await browser.close();}
});
test('Fire TV keeps a neutral startup surface while guest identity is being created',async()=>{
 const {browser,page}=await openTv('pending');
 try{
  await page.waitForFunction(()=>window.ZorviTVPairing?.isLocked()===true);
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairDialog').hidden),false);
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairDialog').classList.contains('tv-pair-guest-startup')),true);
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairSignIn').hidden),true);
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairSignUp').hidden),true);
  assert.equal(await page.locator('#tvPairMessage').textContent(),'Opening Zorvi…');
  assert.equal(await page.evaluate(()=>window.__deviceStarts),0);
  assert.equal(await page.evaluate(()=>window.__guestPings),1);
  await page.waitForFunction(()=>window.__startupOutcome==='ready');
  assert.equal(await page.evaluate(()=>window.ZorviTVGuest?.tag),'Guest-TEST1234');
 }finally{await browser.close();}
});
test('Fire TV offers retry rather than forcing login if guest startup cannot reach the server',async()=>{
 const {browser,page}=await openTv('guest-offline');
 try{
  await page.waitForFunction(()=>document.getElementById('tvPairDialog').classList.contains('tv-pair-session-recovery'));
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairSignIn').hidden),true);
  assert.equal(await page.locator('#tvPairRetry').textContent(),'Retry connection');
  assert.equal(await page.evaluate(()=>typeof window.zorviTvRemoteKey),'function');
  assert.equal(await page.evaluate(()=>window.__deviceStarts),0);
 }finally{await browser.close();}
});
test('Fire TV retries guest startup and enters playback without offering login',async()=>{
 const {browser,page}=await openTv('guest-retry');
 try{
  await page.waitForFunction(()=>document.getElementById('tvPairDialog').classList.contains('tv-pair-session-recovery'));
  await page.locator('#tvPairRetry').click();
  await page.waitForFunction(()=>window.__startupOutcome==='ready');
  assert.equal(await page.evaluate(()=>window.__guestPings),2);
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairDialog').hidden),true);
  assert.equal(await page.evaluate(()=>document.querySelector('.tv-shell').inert),false);
 }finally{await browser.close();}
});
test('Fire TV restores a valid existing member session without creating a guest',async()=>{
 const {browser,page}=await openTv('signed-in');
 try{
  await page.waitForFunction(()=>window.__startupOutcome==='ready');
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairDialog').hidden),true);
  assert.equal(await page.evaluate(()=>document.querySelector('.tv-shell').inert),false);
  assert.equal(await page.evaluate(()=>window.__guestPings),1);
  assert.equal(await page.evaluate(()=>window.ZorviTVGuest),null);
 }finally{await browser.close();}
});
