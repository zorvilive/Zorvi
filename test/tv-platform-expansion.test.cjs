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
 function node(id){return nodes[id]|| (nodes[id]={textContent:'',hidden:false,disabled:false,classList:{add(){},remove(){}},focus(){},addEventListener(){}})}
 function XHR(){this.open=(method,url)=>{this.route=url.split('/').pop()};this.setRequestHeader=()=>{};this.send=body=>calls.push({xhr:this,route:this.route,body:body?JSON.parse(body):null})}
 const ctx={window:{},document:{readyState:'complete',getElementById:node},localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},XMLHttpRequest:XHR,Date:{now:()=>now},setTimeout:(fn,ms)=>{const id=++sequence;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id)};
 vm.runInNewContext(read('sources/'+platform+'/tv-account.js'),ctx);
 function reply(status,data){const c=calls.shift();assert.ok(c);c.xhr.status=status;c.xhr.responseText=JSON.stringify(data);c.xhr.onload();return c}
 function tick(){const next=timers.entries().next().value;assert.ok(next);timers.delete(next[0]);now+=next[1].ms;next[1].fn()}
 return {api:ctx.window.ZorviTVAccount,calls,timers,saved,node,reply,tick,advance:ms=>now+=ms};
}
for(const platform of ['lg-webos','samsung-tizen']){
 test(platform+' pairing honors five-minute expiry, retries and cancellation',()=>{
  const h=accountHarness(platform),secret='a'.repeat(64),token='b'.repeat(64);
  h.api.open();h.api.start();h.api.start();assert.equal(h.calls.length,1);
  h.reply(201,{code:'ABCDE-FGHJK',deviceSecret:secret,expiresIn:300,pollAfter:4});
  assert.match(h.node('account-message').textContent,/5 minutes/);h.tick();
  assert.equal(h.calls[0].route,'poll');h.reply(503,{});assert.equal(h.timers.size,1);
  h.tick();h.reply(202,{status:'pending'});h.tick();
  h.reply(200,{status:'approved',accessToken:token});assert.equal(h.saved.get('zorvi_tv_access_token'),token);
  h.reply(200,{user:{email:'viewer@example.test'}});assert.equal(h.node('account-open').textContent,'Account · viewer@example.test');
  h.api.signout();h.reply(200,{ok:true});assert.equal(h.saved.size,0);
  h.api.start();h.reply(201,{code:'ABCDE-FGHJK',deviceSecret:secret,expiresIn:300});
  h.advance(301000);h.tick();assert.equal(h.calls.length,0);assert.match(h.node('account-message').textContent,/expired/i);
  h.api.start();h.api.close();h.reply(201,{code:'ABCDE-FGHJK',deviceSecret:secret,expiresIn:300});
  assert.equal(h.timers.size,0);
 });
 test(platform+' preserves saved session through transient outages, clears invalid sessions',()=>{
  const token='b'.repeat(64),h=accountHarness(platform,token);
  h.reply(503,{});assert.equal(h.saved.get('zorvi_tv_access_token'),token);
  h.api.open();h.reply(401,{});assert.equal(h.saved.size,0);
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
test('installation center keeps preview options hostname-gated and does not expose unapproved app binaries',()=>{
 const src=read('assets/zorvi-preview-app.js');
 assert.match(src,/const deviceGuidePreview = location.hostname.toLowerCase\(\) === 'zorvi.onrender.com'/);
 const start=src.indexOf('    // Computer-free paths;'),end=src.indexOf('    const grid =',start);
 assert.ok(start>=0&&end>start);
 const ctx={steps:{roku:{lines:['','','','','','']},shield:{lines:['','','']},'android-tv':{lines:['','']}},TV_WEBSITE:'https://zorvi.live/tv'};
 vm.runInNewContext(src.slice(start,end),ctx);
 for(const key of ['lg','samsung','vidaa','vizio','titan','tivo'])assert.equal(ctx.steps[key].url,'https://zorvi.live/tv');
 assert.match(ctx.steps.roku.lines[3],/phone/);assert.match(ctx.steps.roku.notice,/DEVELOPER TEST ONLY/);
 assert.match(ctx.steps.vega.notice,/not compatible/);assert.match(ctx.steps.apple.notice,/No public/);
});
