'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
function accountHarness(platform,initialToken=null){
 const nodes={},calls=[],timers=new Map(),saved=new Map();
 if(initialToken)saved.set('zorvi_tv_access_token',initialToken);
 let sequence=0,now=1000;
 function node(id){if(nodes[id])return nodes[id];const classes=new Set();return nodes[id]={textContent:'',hidden:false,disabled:false,classList:{add(c){classes.add(c)},remove(c){classes.delete(c)},contains(c){return classes.has(c)}},focus(){ctx.document.activeElement=this},addEventListener(){}}}
 function XHR(){this.open=(method,url)=>{this.route=url.split('/').pop()};this.setRequestHeader=()=>{};this.send=body=>calls.push({xhr:this,route:this.route,body:body?JSON.parse(body):null})}
 const ctx={window:{},document:{readyState:'complete',getElementById:node},localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},XMLHttpRequest:XHR,Date:{now:()=>now},setTimeout:(fn,ms)=>{const id=++sequence;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(read('sources/'+platform+'/tv-account.js'),ctx);
 function reply(status,data){const c=calls.shift();assert.ok(c);c.xhr.status=status;c.xhr.responseText=JSON.stringify(data);c.xhr.onload();return c}
 function tick(){const next=timers.entries().next().value;assert.ok(next);timers.delete(next[0]);now+=next[1].ms;next[1].fn()}
 return {api:ctx.window.ZorviTVAccount,calls,timers,saved,node,reply,tick,advance:ms=>now+=ms};
}
for(const platform of ['lg-webos','samsung-tizen','vidaa-hosted']){
 test(platform+' pairing honors five-minute expiry, retries and cancellation',()=>{
  const h=accountHarness(platform),secret='a'.repeat(64),token='b'.repeat(64);
  assert.equal(h.node('account-dialog').classList.contains('open'),true);assert.equal(h.node('account-close').textContent,'Continue as guest');h.api.open();h.api.start();h.api.start();assert.equal(h.calls.length,1);
  h.reply(201,{code:'ABCDE-FGHJK',deviceSecret:secret,expiresIn:300,pollAfter:4});
  assert.match(h.node('account-message').textContent,/5 minutes/);h.tick();
  assert.equal(h.calls[0].route,'poll');h.reply(503,{});assert.equal(h.timers.size,1);
  h.tick();h.reply(202,{status:'pending'});h.tick();
  h.reply(200,{status:'approved',accessToken:token});assert.equal(h.saved.get('zorvi_tv_access_token'),token);
  h.reply(200,{user:{email:'viewer@example.test'}});assert.equal(h.node('account-open').textContent,'Account');assert.equal(h.node('account-dialog').classList.contains('open'),false);
  h.api.open();h.reply(200,{user:{email:'viewer@example.test'}});assert.equal(h.node('account-dialog').classList.contains('open'),true);
  h.api.signout();h.reply(200,{ok:true});assert.equal(h.saved.size,0);
  h.api.start();h.reply(201,{code:'ABCDE-FGHJK',deviceSecret:secret,expiresIn:300});
  h.advance(301000);h.tick();assert.equal(h.calls.length,0);assert.match(h.node('account-message').textContent,/expired/i);
  h.api.start();h.api.close();h.reply(201,{code:'ABCDE-FGHJK',deviceSecret:secret,expiresIn:300});
  assert.equal(h.timers.size,0);
 });
 test(platform+' preserves saved session through transient outages, clears invalid sessions',()=>{
  const token='b'.repeat(64),h=accountHarness(platform,token);
  h.reply(503,{});assert.equal(h.saved.get('zorvi_tv_access_token'),token);
  h.api.open();h.reply(401,{});assert.equal(h.saved.size,0);assert.equal(h.node('account-dialog').classList.contains('open'),true);
 });
 test(platform+' media keys use separate forward, rewind, play and pause actions',()=>{
  const source=read('sources/'+platform+'/tv-native.js');
  assert.ok(!source.includes('?.'),'older engine optional chaining removed');
  const start=source.indexOf('function keys(e)'),end=source.indexOf('window.ZorviNativeTest',start);
  let actions=[],video={paused:true};const ctx={window:{},document:{getElementById:()=>null,activeElement:null},state:{playerOpen:true},$:id=>id==='video'?video:null,seek:n=>actions.push(n),wake:()=>{},togglePause:()=>{video.paused=!video.paused;actions.push('toggle')},closeVideo:()=>actions.push('close')};
  vm.runInNewContext(source.slice(start,end)+';globalThis.keys=keys;',ctx);
  for(const keyCode of [412,417,415,415,19,19,413])ctx.keys({keyCode,preventDefault(){},stopPropagation(){}});
  assert.deepEqual(actions,[-10,10,'toggle','toggle','close']);
 });
}
test('installation center presents native builds without disguising browser access as installation',()=>{
 const src=read('assets/zorvi-preview-app.js');
 assert.match(src,/const deviceGuidePreview = location.hostname.toLowerCase\(\) === 'zorvi.onrender.com'/);
 const start=src.indexOf('    // Native app availability,'),end=src.indexOf('    const grid =',start);
 assert.ok(start>=0&&end>start);
 const ctx={steps:{roku:{lines:['','','','','','']},shield:{lines:['','','']},'android-tv':{lines:['','']}}};
 vm.runInNewContext(src.slice(start,end),ctx);
 assert.equal(ctx.steps.lg.url,'/tv-preview/download/Zorvi-LG-DEVELOPER.ipk');
 assert.equal(ctx.steps.lg.installer[1],'https://symonxdd.github.io/aphanes/');
 assert.match(ctx.steps.lg.notice,/Developer preview only/);
 assert.match(ctx.steps.lg.lines[1],/Android phone/);
 assert.match(ctx.steps.samsung.notice,/must be signed/);
 assert.equal(ctx.steps.samsung.url,'/tv-preview/download/Zorvi-Samsung-DEVELOPER-UNSIGNED.wgt');
 assert.equal(ctx.steps.samsung.installer[1],'https://apps2samsung.com/');
 assert.match(ctx.steps.samsung.lines[3],/Custom WGT\/TPK/);
 for(const key of ['vidaa','vizio','titan','tivo','smart-tv'])assert.equal(ctx.steps[key].url,null);
 assert.match(ctx.steps.roku.lines[3],/phone/);assert.match(ctx.steps.roku.notice,/Developer Mode/);
 assert.match(ctx.steps.vega.notice,/do not run/);assert.match(ctx.steps.apple.notice,/No installable/);
 assert.match(src,/action.hidden = !data.url/);
 assert.match(src,/nativeTestDownloadsEnabled && data.installer/);
 const server=read('server.js');
 assert.match(server,/\['zorvi.onrender.com','zorvi.live','www.zorvi.live'\]\.includes\(String\(req.hostname/);
});

test('developer package route is allowlisted on approved domains and returns exact bytes',()=>{
 const src=read('server.js'),start=src.indexOf("  app.get('/tv-preview/download/:filename'");
 const end=src.indexOf("  // Dedicated VIDAA hosted application runtime",start);
 assert.ok(start>=0&&end>start);
 let handler,reads=0;
 const fixture={'Zorvi-LG-DEVELOPER.ipk':Buffer.from('test IPK').toString('base64'),'Zorvi-Samsung-DEVELOPER-UNSIGNED.wgt':Buffer.from('test WGT').toString('base64')};
 vm.runInNewContext(src.slice(start,end),{app:{get(_path,fn){handler=fn}},Buffer,require(name){assert.equal(name,'./tv-preview-packages.json');reads++;return fixture}});
 function call(hostname,filename){const out={code:200,headers:{}};const res={status(code){out.code=code;return this},end(){return this},set(k,v){out.headers[k]=v;return this},attachment(name){out.filename=name;return this},type(v){out.type=v;return this},send(v){out.data=v;return this}};handler({hostname,params:{filename}},res);return out}
 for(const host of [undefined,'evil.test'])assert.equal(call(host,'Zorvi-LG-DEVELOPER.ipk').code,404);
 assert.equal(call('zorvi.onrender.com','../server.js').code,404);
 assert.equal(reads,0);
 for(const host of ['zorvi.onrender.com','zorvi.live','www.zorvi.live'])for(const name of Object.keys(fixture)){const out=call(host,name);assert.equal(out.code,200);assert.equal(out.filename,name);assert.equal(out.headers['Cache-Control'],'no-store');assert.deepEqual(out.data,Buffer.from(fixture[name],'base64'))}
});

test('Brand guides retain selected brand and only offer compatible install actions',()=>{
 const src=read('assets/zorvi-preview-app.js'),start=src.indexOf('  const brandDefinitions='),end=src.indexOf('  if(brandGuideEnabled)installBrandGuides();',start);
 assert.ok(start>=0&&end>start);
 for(const deviceGuidePreview of [false,true]){
  const ctx={steps:{'android-tv':{lines:[],url:'https://example.test/app.apk'},'fire-tv':{lines:[],code:true},roku:{lines:[],url:'/developer.zip'},lg:{lines:[],url:'/developer.ipk'},samsung:{lines:[],url:'/developer.wgt'}},deviceGuidePreview,nativeTestDownloadsEnabled:true,DOWNLOAD:'https://example.test/app.apk'};
  ctx.brandGuideEnabled=false;const helperStart=src.indexOf('  const installerLinks='),helperEnd=src.indexOf('  if(brandGuideEnabled){',helperStart);vm.runInNewContext(src.slice(helperStart,helperEnd)+src.slice(start,end)+'installBrandGuides();',ctx);
  for(const key of ['jvc','sony','tcl','hisense','philips','toshiba','sharp','panasonic','insignia','onn','samsung','lg','vizio','roku','shield']){
   const guide=ctx.steps[key];assert.ok(guide);assert.equal(guide.brandKey,key);
   for(const [,target] of guide.choices){const detail=ctx.steps[target];assert.ok(detail);assert.equal(detail.brandKey,key);assert.equal(detail.selectedOS,target);assert.ok(!String(detail.url).includes('/get-app'));if(target.endsWith('--roku'))assert.equal(detail.url,'/developer.zip');if(target==='lg--webos')assert.equal(detail.url,'/developer.ipk');if(target==='samsung--tizen')assert.equal(detail.url,'/developer.wgt');}
  }
  assert.match(ctx.steps['jvc--android'].lines.join(' '),/6361974/);assert.equal(ctx.steps['jvc--roku'].url,'/developer.zip');assert.equal(ctx.steps['jvc--other'].url,null);
 }
 assert.match(src,/ol.before\(choices\)/);assert.match(src,/const selectedBrand=data.brandKey\|\|selected/);
});

test('TV device brand logos cover each named brand, use safe HTTPS sources and retain readable fallback',()=>{
 const src=read('assets/zorvi-preview-app.js'),start=src.indexOf('  const tvBrandLogos='),end=src.indexOf('  function paintDeviceLogo',start);
 const brandsStart=src.indexOf('  const brandDefinitions='),brandsEnd=src.indexOf('  // Brand artwork',brandsStart);
 const ctx={};vm.runInNewContext(src.slice(brandsStart,brandsEnd)+src.slice(start,end)+';globalThis.logos=tvBrandLogos;globalThis.brands=brandDefinitions;',ctx);
 for(const key of Object.keys(ctx.brands))assert.match(ctx.logos[key],/^https:\/\//,key);
 assert.match(src,/img\.addEventListener\('error'/);assert.match(src,/label\.hidden=false/);assert.match(src,/paintDeviceLogo\(\$\('pvGuideIcon'\),selectedBrand/);
 assert.match(read('zorvi-preview-get-app.html'),/object-fit:contain/);
});

test('logo fallback does not depend on hidden lazy loading',()=>{
 const src=read('assets/zorvi-preview-app.js');assert.match(src,/img\.loading='eager'/);assert.match(src,/document\.createElementNS\(ns,'svg'\)/);assert.doesNotMatch(src,/img\.hidden=true/);assert.match(src,/img\.remove\(\);label\.hidden=false/);
 const html=read('zorvi-preview-get-app.html');assert.match(html,/background:#f6f7f9!important/);assert.match(html,/color:#222936!important/);
});

test('installation audit uses latest APK, separates Vega, and restores JVC legacy OS links',()=>{
 const src=read('assets/zorvi-preview-app.js');
 assert.match(src,/releases\/latest\/download\/Zorvi-TV\.apk/);
 assert.doesNotMatch(src,/releases\/download\/v1\.7\.0/);
 assert.ok(src.indexOf("if(brandGuideEnabled&&/Vega")<src.indexOf("if (/(?:\\bAFT"));
 assert.match(src,/com\.esaba\.downloader/);
 assert.match(src,/com\.yablio\.sendfilestotv/);
 assert.match(src,/jvc:\['JVC',\['android','fire','roku','vidaa','tivo','webos','other'\]\]/);
 assert.doesNotMatch(read('zorvi-preview-get-app.html'),/href="\/help">Need help\?/);
});

test('VIDAA hosted test runtime serves only allowlisted app files on staging',()=>{
 const src=read('server.js'),start=src.indexOf("  app.get(['/tv-apps/vidaa/'"),end=src.indexOf("  app.get('/get-app'",start);
 assert.ok(start>=0&&end>start);let handler;
 vm.runInNewContext(src.slice(start,end),{app:{get(_paths,h){handler=h}},page:s=>s});
 for(const hostname of ['zorvi.onrender.com','zorvi.live','www.zorvi.live','evil.test',undefined])for(const file of [undefined,'index.html','tv-native.css','tv-native.js','tv-account.js','../server.js','manifest.json']){
  const out={status:200};const res={status(n){out.status=n;return this},end(){return this},set(){return this},sendFile(p){out.path=p;return this}};
  handler({hostname,params:{file}},res);
  const valid=hostname==='zorvi.onrender.com'&&[undefined,'index.html','tv-native.css','tv-native.js','tv-account.js'].includes(file);
  if(valid)assert.equal(out.path,'sources/vidaa-hosted/'+(file||'index.html'));else assert.equal(out.status,404);
 }
});

test('Roku is a file-first ZIP guide with no separate SDK requirement',()=>{
 const src=read('assets/zorvi-preview-app.js');
 const start=src.indexOf('    Object.assign(steps.roku,{'),end=src.indexOf('    steps.shield.lines[2]',start);
 const ctx={steps:{roku:{}}};vm.runInNewContext(src.slice(start,end),ctx);
 assert.match(ctx.steps.roku.action,/\.zip/);
 assert.match(ctx.steps.roku.summary,/No separate SDK or DevKit/);
 assert.match(ctx.steps.roku.lines.join(' '),/rokudev/);
 assert.match(ctx.steps.roku.notice,/Developer Mode/);
 assert.match(src,/action\.setAttribute\('download',fileName\)/);
 assert.match(src,/action\.removeAttribute\('download'\)/);
});

test('native television source supports three appearances and startup account selection',()=>{
 for(const p of ['lg-webos','samsung-tizen','vidaa-hosted']){
  const h=accountHarness(p);assert.equal(h.node('account-dialog').classList.contains('open'),true);h.api.close();assert.equal(h.saved.get('zorvi_tv_guest'),'1');assert.equal(h.node('account-dialog').classList.contains('open'),false);
  const js=read('sources/'+p+'/tv-native.js');for(const look of ['zorvi','netflix','prime'])assert.ok(js.includes("'"+look+"'"));
 }
 const apple=read('sources/apple-tvos/ZorviTV/CatalogView.swift');assert.match(apple,/let episodes: \[NativeEpisode\]\?/);assert.match(apple,/case zorvi, netflix, prime/);assert.match(apple,/showingAccount=true/);
 const vega=read('sources/vega-os/src/App.tsx');assert.match(vega,/useState\(true\)/);assert.match(vega,/type Look='zorvi'\|'netflix'\|'prime'/);
 const roku=read('sources/roku/components/ZorviScene.brs');assert.match(roku,/openLogin\(\)/);assert.match(roku,/sub applyLook\(\)/);assert.match(roku,/isInFocusChain\(\)/);
});
