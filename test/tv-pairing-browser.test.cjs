'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {chromium}=require('playwright');
const pairingScript=path.join(__dirname,'..','assets','zorvi-tv-pairing-live.js');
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
 let startAttempts=0;
 await page.route('https://zorvi.live/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/tv')return route.fulfill({status:200,contentType:'text/html',body:markup});
  if(url.pathname==='/api/tv/device/start'){
   if(sessionMode==='pending')await new Promise(resolve=>setTimeout(resolve,2500));
   if(sessionMode==='rate-limited'&&startAttempts++===0)return route.fulfill({status:429,headers:{'Retry-After':'3'},contentType:'application/json',body:JSON.stringify({error:'Too many requests. Try again later.'})});
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({code:'3141',deviceSecret:'a'.repeat(64),expiresIn:300})});
  }
  if(url.pathname==='/api/tv/device/poll')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({status:'pending'})});
  if(url.pathname==='/api/auth/login')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true})});
  if(url.pathname==='/assets/zorvi-tv-activate-qr.svg')return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1"/></svg>'});
  return route.fulfill({status:404,contentType:'application/json',body:'{}'});
 });
 await page.goto('https://zorvi.live/tv'+query);
 await page.evaluate(mode=>{
  window.ZorviTVStartup={stage(){},finish(value){window.__startupOutcome=value}};
  window.ZorviClientHealth={connectionRetry(){}};
  window.ZorviSessionCheck=async()=>{
   if(mode==='signed-out'||mode==='rate-limited')throw Object.assign(new Error('Signed out'),{status:401});
   if(mode==='offline')throw new Error('offline');
   if(mode==='pending')return new Promise(()=>{});
   return {user:{id:'42'}};
  };
 },sessionMode);
 await page.addScriptTag({path:pairingScript});
 return {browser,page};
}
test('Fire TV device user-agent is recognized on production without a query flag',async()=>{
 const {browser,page}=await openTv('signed-out','','Mozilla/5.0 (Linux; Android 11; AFTMM) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36');
 try{
  await page.waitForFunction(()=>window.ZorviTVPairing?.isApp===true);
  assert.equal(await page.evaluate(()=>typeof window.zorviTvRemoteKey),'function');
 }finally{await browser.close();}
});

test('Fire TV login remains visible and remote-navigable while session and code requests are pending',async()=>{
 const {browser,page}=await openTv('pending');
 try{
  await page.waitForFunction(()=>window.ZorviTVPairing?.isLocked()===true);
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairDialog').hidden),false);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'tvPairSignIn');
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairCode').textContent),'----');
  assert.equal(await page.evaluate(()=>window.zorviTvRemoteKey('ArrowLeft')),true);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'tvPairSignUp');
  assert.equal(await page.evaluate(()=>window.zorviTvRemoteKey('Enter')),true);
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairDirectForm').hidden),false);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'tvPairEmail');
 }finally{await browser.close();}
});

test('Fire TV respects Retry-After instead of hammering a rate-limited code endpoint',async()=>{
 const {browser,page}=await openTv('rate-limited');
 try{
  await page.waitForFunction(()=>document.getElementById('tvPairMessage').textContent.includes('Retrying in 3 seconds'));
  assert.equal(await page.locator('#tvPairCode').textContent(),'----');
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('#tvPairCode').textContent(),'----');
  await page.waitForFunction(()=>document.getElementById('tvPairCode').textContent==='3141',null,{timeout:5000});
 }finally{await browser.close();}
});

test('Fire TV direct login is remote-navigable and passes Select to the native keyboard',async()=>{
 const {browser,page}=await openTv('signed-out');
 try{
  await page.waitForFunction(()=>!document.getElementById('tvPairDialog').hidden&&document.getElementById('tvPairCode').textContent==='3141');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'tvPairSignIn');
  assert.equal(await page.evaluate(()=>window.zorviTvRemoteKey('Enter')),true);
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairDirectForm').hidden),false);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'tvPairEmail');
  assert.equal(await page.evaluate(()=>window.zorviTvRemoteKey('Enter')),false,'Select must pass through to Fire OS when an input has focus');
  await page.locator('#tvPairEmail').fill('member@example.com');
  await page.locator('#tvPairPassword').fill('correct horse battery staple');
  await page.evaluate(()=>{window.ZorviSessionCheck=async()=>({user:{id:'42'}})});
  await page.locator('#tvPairSubmit').click();
  await page.waitForFunction(()=>document.getElementById('tvPairDialog').hidden);
  assert.equal(await page.locator('.tv-shell').getAttribute('inert'),null);
  assert.equal(await page.evaluate(()=>window.__startupOutcome),'ready');
 }finally{await browser.close();}
});
test('Fire TV shows a retry surface, not forced login, during a session outage',async()=>{
 const {browser,page}=await openTv('offline');
 try{
  await page.waitForFunction(()=>document.getElementById('tvPairDialog').classList.contains('tv-pair-session-recovery'));
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairSignIn').hidden),true);
  assert.equal(await page.locator('#tvPairRetry').textContent(),'Retry connection');
  assert.equal(await page.evaluate(()=>typeof window.zorviTvRemoteKey),'function');
  assert.equal(await page.evaluate(()=>window.zorviTvRemoteKey('Enter')),true);
 }finally{await browser.close();}
});
test('Fire TV restores a valid existing session without showing login',async()=>{
 const {browser,page}=await openTv('signed-in');
 try{
  await page.waitForFunction(()=>window.__startupOutcome==='ready');
  assert.equal(await page.evaluate(()=>document.getElementById('tvPairDialog').hidden),true);
  assert.equal(await page.locator('.tv-shell').getAttribute('inert'),null);
 }finally{await browser.close();}
});
