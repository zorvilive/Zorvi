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
 assert.match(xml,/Netflix-inspired/);assert.match(xml,/Prime-inspired/);
 assert.match(read('sources/roku/manifest'),/build_version=6/);
});

test('live layout configuration defers changes and keeps existing native controls',()=>{
 const brs=read('sources/roku/components/ZorviScene.brs');
 assert.match(brs,/if m.active or m.loginPanel.visible or m.appearancePanel.visible or m.profilesPanel.visible or m.episodeList.visible then return/);
 assert.match(brs,/theme.columns \* theme.posterWidth \+ \(theme.columns-1\)\*15 > 720/);
 assert.match(brs,/m.hideTimer.duration = data.player.controlsSeconds/);
 assert.match(brs,/m.grid.jumpToRowItem=\[oldRow,oldItem\]/);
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

test('welcome controls stay available independently of the network and match Fire TV structure',()=>{
 const xml=read('sources/roku/components/ZorviScene.xml'),brs=read('sources/roku/components/ZorviScene.brs'),task=read('sources/roku/components/TVPairTask.brs');
 for(const id of ['welcomeQR','loginFocus0','loginFocus1','loginFocus2','loginFocus3','welcomeFocusTimer','pairRefreshTimer','lookFocus0','lookFocus1','lookFocus2','lookFocus3'])assert.ok(xml.includes('id="'+id+'"'));
 for(const label of ['Sign in on TV','Create account on TV','Continue as guest','Refresh code','STEP 1','STEP 2'])assert.ok(xml.includes(label));
 assert.match(brs,/m\.top\.setFocus\(true\)/);
 assert.match(brs,/m\.loginIndex=\(m\.loginIndex\+1\) mod m\.loginCount/);
 assert.match(brs,/if LCase\(key\)="ok" then\s+loginAction\(\)/);
 assert.match(brs,/else if m\.loginIndex=2 then\s+enterGuest\(\)/);
 assert.match(brs,/sub enterGuest\(\)\s+closeLogin\(\)/);
 assert.match(brs,/m\.pairTask\.control = "STOP"/);
 assert.match(brs,/dialog\.keyboard\.textEditBox\.secureMode=secret/);
 assert.match(task,/wait\(15000,port\)/);
 assert.match(task,/m\.top\.loginPassword=""/);
 assert.match(task,/request\("\/api\/auth\/"\+operation/);
 assert.match(task,/validToken\(candidate\)/);
 assert.match(task,/response\.httpStatus=410/);
 assert.match(task,/m\.top\.savedGuest=reg\.Read\("guest"\)="1"/);
 assert.doesNotMatch(brs,/m\.loginButtons|m\.appearanceButtons/);
});

test('Fire TV style home shelves use real native rows and shared editorial metadata',()=>{
 const xml=read('sources/roku/components/ZorviScene.xml'),brs=read('sources/roku/components/ZorviScene.brs'),task=read('sources/roku/components/CatalogTask.brs');
 assert.match(xml,/<RowList id="titles"/);assert.match(xml,/itemComponentName="ZorviPosterCard"/);
 for(const label of ['Trending now','Popular TV shows','Top movies','Recently added','New releases','Top picks','Series Worth Starting'])assert.ok(brs.includes('"'+label+'"'));
 assert.match(brs,/m.grid.rowItemFocused/);assert.match(brs,/m.grid.rowItemSelected/);
 assert.match(task,/\/api\/collections/);assert.match(task,/\/api\/just-released/);
 assert.match(read('sources/roku/components/ZorviPosterCard.xml'),/id="itemContent"/);
});

test('profile and appearance chooser use Fire TV picture cards and descriptive interface choices',()=>{
 const xml=read('sources/roku/components/ZorviScene.xml'),brs=read('sources/roku/components/ZorviScene.brs');
 for(let i=0;i<5;i++){assert.ok(xml.includes('id="profileCard'+i+'"'));assert.ok(xml.includes('id="profilePic'+i+'"'))}
 for(const label of ['Choose your interface','The original galaxy-inspired experience','Black cinema layout and red accents','Deep navy and cinematic artwork','One account. A universe for everyone.'])assert.ok(xml.includes(label));
 assert.match(brs,/m.profileIndex=\(m.profileIndex\+1\) mod count/);
 assert.doesNotMatch(xml,/<LabelList id="profileList"/);
});

test('native focus, asynchronous shelf updates and cancelled search preserve navigation',()=>{
 const xml=read('sources/roku/components/ZorviPosterCard.xml'),card=read('sources/roku/components/ZorviPosterCard.brs'),brs=read('sources/roku/components/ZorviScene.brs');
 for(const field of ['rowListHasFocus','rowHasFocus','itemHasFocus','focusPercent'])assert.ok(xml.includes('id="'+field+'"'));
 assert.doesNotMatch(xml,/id="listHasFocus"/);
 assert.match(card,/m.top.rowListHasFocus and m.top.rowHasFocus/);
 assert.match(card,/if m.art.uri<>data.hdPosterUrl/);
 assert.match(brs,/dialog.observeField\("wasClosed","searchClosed"\)/);
 assert.match(brs,/sub searchClosed\(\)[\s\S]*m.searchDialog=invalid[\s\S]*m.navButtons\[6\].setFocus\(true\)/);
 assert.match(brs,/if photo.uri<>row.avatarUrl then photo.uri=row.avatarUrl/);
 assert.match(brs,/if art.uri<>heroUri then art.uri=heroUri/);
 assert.match(brs,/sub applyExtrasWhenSafe\(\)[\s\S]*m.grid.isInFocusChain\(\)/);
 assert.match(brs,/if m.grid.isInFocusChain\(\) or m.actions.isInFocusChain\(\) then\s+m.updatePending=data/);
});
