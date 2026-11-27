'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const html=fs.readFileSync('zorvi-staff.html','utf8');
const client=fs.readFileSync('assets/zorvi-staff.js','utf8');
const reportHtml=fs.readFileSync('zorvi-report-issue.html','utf8');
const item={
  id:'52',type:'support',title:'Account login on Fire TV',
  description:'Login form is missing the keyboard.',
  status:'new',priority:'high',source_type:'member_report',source_id:null,
  assigned_to:null,assigned_email:null,reporter_email:'member@example.test',
  created_by_email:null,resolution:'',created_at:1795380000000,updated_at:1795380000000,due_at:null
};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function mockPage(pageHtml,url,script,scenario={}){
  let current=scenario.caseItem||item;
  const dom=new JSDOM(pageHtml,{url,runScripts:'outside-only',pretendToBeVisual:true});
  const calls=[],w=dom.window;
  if(!w.AbortSignal.timeout)w.AbortSignal.timeout=()=>undefined;
  w.confirm=()=>true;
  w.fetch=async(raw,options={})=>{
    const path=String(raw),method=options.method||'GET';
    calls.push({path,method,body:options.body?JSON.parse(options.body):null});
    let body={},status=200;
    if(path==='/api/staff/me'){
      body={role:scenario.role||'owner',owner:!scenario.role||scenario.role==='owner',permissions:scenario.permissions||['repair','support','playback','community','homepage','playlist','request','general','audit','team']};
    } else if(path==='/api/staff/dashboard'){
      body={summary:[{status:'new',priority:'high',type:'support',total:2}],recent:[current],overdue:1,new_reports:1,pending_requests:4};
    } else if(path.startsWith('/api/staff/cases?')){
      body=path.includes('summary=1')?{total:scenario.ownerCount||0}:{cases:[current],page:1,pages:1,total:1};
    } else if(path==='/api/staff/cases'&&method==='POST'){
      body={ok:true,id:'52'};
    } else if(path==='/api/staff/cases/52'&&method==='GET'){
      body={case:current,notes:[{id:'1',author:'staff@example.test',body:'Investigating this issue.',created_at:1795380000000}],
        messages:[{id:'1',sender_kind:'member',sender:'Member',body:'My remote cannot select login.',created_at:1795380000000}]};
    } else if(path.startsWith('/api/staff/team/candidates?')){
      body={members:[{id:'77',email:'candidate@example.test'}]};
    } else if(path==='/api/staff/team'){
      body={owner:true,roles:['support','content_manager','moderator','senior_admin'],
        team:[{id:'42',email:'owner@example.test',role:'owner',open_cases:1},{id:'9',email:'agent@example.test',role:'support',open_cases:0}]};
    } else if(path.startsWith('/api/staff/requests?')){
      body={requests:[{id:'24',media_type:'tv',title:'Example series',status:'pending',note:'Season 2',created_at:1795380000000,requester_email:'member@example.test',case_id:null}],page:1,pages:1,total:1};
    } else if(path.startsWith('/api/search?q=')){
      body={results:[{id:4321,media_type:'tv',name:'Sample Anime',first_air_date:'2025-01-01'},
        {id:12345,media_type:'movie',title:'Example Film',release_date:'2024-01-01'}]};
    } else if(path.startsWith('/api/staff/source-policy?')){
      body={blocks:scenario.blocks||[],allowed_providers:scenario.providers||['cinesrc','stellar']};
    } else if(path.startsWith('/api/staff/playback?')){
      body={reports:[{id:'66',media_type:'movie',media_id:'12345',media_kind:'Movie',media_title:'The Example Film',
        reported_provider:'cinesrc',status:'new',description:'Blank screen on Fire TV',created_at:1795380000000}],
        issues:[{media_type:'tv',media_id:'999',media_kind:'Anime',media_title:'Example Anime',
          season:2,episode:4,provider:'vidlink',device:'fire_tv',viewer_reports:2,provider_errors:1,last_seen:1795380000000}]};
    } else if(path==='/api/staff/team/77/access'&&method==='PUT'){
      body={ok:true,id:'77',access:'admin',role:'support'};
    } else if(path==='/api/staff/audit'){
      body={events:[{id:'1',actor_email:'owner@example.test',action:'case_created',target_id:'52',detail:'support',at_ms:1795380000000}]};
    } else if(path==='/api/staff/my-reports'){
      body={reports:[{id:'52',title:'Account login on Fire TV',status:'new',staff_replies:1,created_at:1795380000000}]};
    } else if(path==='/api/staff/my-reports/52'){
      body={case:item,messages:[{id:'1',sender_kind:'staff',body:'Please restart the app.',created_at:1795380000000}]};
    } else if(path==='/api/staff/report'&&method==='POST'){
      body={ok:true,reference:'52'};
    } else if(path==='/api/staff/cases/52/media'&&method==='PATCH'){
      const selected=JSON.parse(options.body);
      if(scenario.failLink){status=409;body={error:'Ticket unavailable'};}
      else{current={...current,media_type:selected.media_type,media_id:selected.media_id,media_title:selected.media_title,season_number:selected.season,episode_number:selected.episode};body={ok:true};}
    } else if(path==='/api/staff/source-default'&&method==='PUT'&&scenario.failDefault){
      status=409;body={error:'Default save rejected'};
    } else if(path==='/api/staff/cases/52'&&method==='PATCH'&&scenario.failResolve){
      status=409;body={error:'Resolution rejected'};
    } else if(method==='POST'||method==='PATCH'||method==='PUT'){
      body={ok:true,id:'52'};
    } else {
      status=404;body={error:'Missing fixture '+path};
    }
    return {status,ok:status>=200&&status<300,json:async()=>body};
  };
  w.eval(script);
  return {dom,w,calls};
}
test('Staff UI boots, paints action metrics and navigates specialist queues',async()=>{
  const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client);
  try{
    await wait(70);
    assert.equal(w.document.getElementById('metricOpen').textContent,'2');
    assert.equal(w.document.getElementById('metricUrgent').textContent,'2');
    assert.equal(w.document.getElementById('metricOverdue').textContent,'1');
    assert.equal(w.document.getElementById('viewAnnouncements'),null);
    assert.equal(w.document.querySelector('[data-view="announcements"]'),null);
    assert.match(w.document.getElementById('dashboardCases').textContent,/Account login on Fire TV/);
    assert.ok(calls.some(c=>c.path==='/api/staff/me'));
    assert.equal(w.document.querySelector('.zsc-sidebar [data-source="member_report"]'),null);
    assert.equal(w.document.getElementById('workQueueTabs').hidden,true);
    w.document.getElementById('workQueueNav').click();await wait(25);
    assert.equal(w.document.getElementById('workQueueTabs').hidden,false);
    assert.ok(calls.some(c=>c.path.startsWith('/api/staff/cases?')&&c.path.includes('status=open')));
    assert.equal(w.document.querySelector('[data-source="member_report"]'),null);
    assert.equal(w.document.querySelector('[data-view="playback"]'),null);
    const origin=w.document.getElementById('caseOrigin');origin.value='member_report';origin.dispatchEvent(new w.Event('change'));
    await wait(30);
    assert.equal(origin.value,'member_report');
    assert.equal(w.document.getElementById('workQueueTasks').getAttribute('aria-pressed'),'true');
    assert.equal(w.document.getElementById('workQueueNav').getAttribute('aria-current'),'page');
    assert.ok(calls.some(c=>c.path.startsWith('/api/staff/cases?')&&c.path.includes('origin=member_report')&&c.path.includes('status=open')));
    assert.equal(w.document.getElementById('viewCases').hidden,false);
    assert.match(w.document.getElementById('caseList').textContent,/Account login on Fire TV/);
    const requests=w.document.querySelector('[data-view="requests"]');requests.click();
    await wait(30);
    assert.match(w.document.getElementById('requestList').textContent,/Example series/);
    w.document.getElementById('workQueueTasks').click();await wait(25);
    const diagnostics=w.document.getElementById('ticketDiagnostics');assert.equal(diagnostics.open,false);diagnostics.open=true;
    await wait(40);
    assert.equal(w.document.getElementById('playbackReports').children.length,0);
    assert.match(w.document.getElementById('playbackRows').textContent,/Example Anime/);
    assert.match(w.document.getElementById('playbackRows').textContent,/VidLink/);
    const team=w.document.querySelector('[data-view="team"]');team.click();
    assert.equal(w.document.getElementById('workQueueTabs').hidden,true);
    await wait(30);
    assert.match(w.document.getElementById('teamList').textContent,/agent@example.test/);
  }finally{dom.window.close()}
});
test('Staff can open, create and inspect a report without raw HTML injection',async()=>{
  const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client);
  try{
    await wait(60);
    w.document.getElementById('zscNewCase').click();
    const form=w.document.getElementById('createCaseForm');
    form.elements.title.value='Investigate remote navigation';
    form.elements.description.value='Test a Fire TV login issue in staging';
    form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
    await wait(80);
    assert.ok(calls.some(c=>c.path==='/api/staff/cases'&&c.method==='POST'));
    assert.equal(w.document.getElementById('editCasePanel').hidden,false);
    assert.match(w.document.getElementById('caseDetails').textContent,/Login form is missing/);
    assert.match(w.document.getElementById('caseMessages').textContent,/My remote cannot select login/);
    assert.equal(w.document.querySelectorAll('script[src*="onrender"]').length,0);
  }finally{dom.window.close()}
});
test('Live hostname starts the authenticated Staff Center',async()=>{
  const {dom,w,calls}=mockPage(html,'https://zorvi.live/staff',client);
  try{
    await wait(75);
    assert(calls.some(c=>c.path==='/api/staff/me'));
    assert.equal(w.document.getElementById('metricOpen').textContent,'2');
    assert.equal(w.document.getElementById('workQueueTabs'),null);
  }finally{dom.window.close()}
});
test('Member report page reads only the authenticated report inbox',async()=>{
  const code=Array.from(reportHtml.matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]).find(code=>code.includes("$('reportForm').addEventListener('submit'"));
  assert.ok(code);
  const {dom,w,calls}=mockPage(reportHtml,'https://zorvi.onrender.com/report-issue',code);
  try{
    await wait(45);
    assert.match(w.document.getElementById('reportList').textContent,/Account login on Fire TV/);
    assert.deepEqual(calls.map(x=>x.path),['/api/staff/my-reports']);
    w.document.querySelector('#reportList button').click();
    await wait(30);
    assert.match(w.document.getElementById('reportThread').textContent,/Please restart the app/);
  }finally{dom.window.close()}
});

test('Owner can search a member and promote them without source access',async()=>{
  const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client);
  try{
    await wait(75);
    w.document.querySelector('[data-view="team"]').click();
    await wait(40);
    assert.equal(w.document.getElementById('teamOwnerTools').hidden,false);
    w.document.getElementById('memberLookup').value='candidate';
    w.document.getElementById('searchMembers').click();
    await wait(35);
    assert.match(w.document.getElementById('memberCandidates').textContent,/candidate@example.test/);
    w.document.querySelector('#memberCandidates button').click();
    await wait(55);
    assert(calls.some(x=>x.path==='/api/staff/team/77/access'&&x.body?.role==='support'));
  }finally{dom.window.close()}
});
test('Content manager can save an existing provider restriction without source code',async()=>{
  const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client);
  try{
    await wait(75);
    w.document.getElementById('workQueueNav').click();await wait(20);
    w.document.getElementById('ticketDiagnostics').open=true;
    await wait(40);
    assert.equal(w.document.getElementById('sourcePolicyManager').hidden,false);
    w.document.getElementById('policyId').value='12345';
    w.document.getElementById('policyProvider').value='cinesrc';
    w.document.getElementById('sourcePolicyForm').elements.reason.value='Verified the selected stream fails repeatedly';
    w.document.getElementById('sourcePolicyForm').dispatchEvent(
      new w.Event('submit',{bubbles:true,cancelable:true}));
    await wait(50);
    assert(calls.some(x=>x.path==='/api/staff/source-policy'&&x.method==='PUT'&&x.body?.disabled===true));
  }finally{dom.window.close()}
});

test('Content staff can set and reset a title-specific source without pausing the provider',async()=>{
  const {dom,w,calls}=mockPage(html,'https://zorvi.live/staff',client);
  try{
    await wait(75);
    w.document.querySelector('[data-view="playback"]').click();
    await wait(45);
    w.document.getElementById('policyId').value='12345';
    w.document.getElementById('policyProvider').value='vidlink';
    w.document.getElementById('sourcePolicyForm').elements.reason.value='Member report confirmed this works';
    w.document.getElementById('setDefaultProvider').click();
    await wait(50);
    assert(calls.some(x=>x.path==='/api/staff/source-default'&&x.method==='PUT'&&
      x.body?.provider==='vidlink'&&x.body?.enabled===true&&x.body?.media_id==='12345'));
    w.document.getElementById('resetDefaultProvider').click();
    await wait(50);
    assert(calls.some(x=>x.path==='/api/staff/source-default'&&x.body?.enabled===false));
  }finally{dom.window.close()}
});
test('Player-origin report attaches film, series and episode metadata',async()=>{
  const code=Array.from(reportHtml.matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]).find(code=>code.includes("$('reportForm').addEventListener('submit'"));
  assert.ok(code);
  const {dom,w,calls}=mockPage(reportHtml,
    'https://zorvi.live/report-issue?type=playback&media_type=tv&media_id=12345&season=2&episode=4&title=Playback%20issue',code);
  try{
    await wait(35);
    const f=w.document.getElementById('reportForm');
    assert.equal(f.elements.media_type.value,'tv');
    assert.equal(f.elements.media_id.value,'12345');
    assert.equal(f.elements.season.value,'2');
    assert.equal(f.elements.episode.value,'4');
    assert.equal(w.document.getElementById('linkedMedia').hidden,false);
    f.elements.description.value='This episode repeatedly fails to play using the selected server';
    f.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
    await wait(45);
    assert(calls.some(x=>x.path==='/api/staff/report'&&x.body?.media_id==='12345'&&x.body?.episode==='4'));
  }finally{dom.window.close()}
});

test('Admins open a specific movie report and receive a preselected title, but no unverified new server',async()=>{
  const {dom,w}=mockPage(html,'https://zorvi.live/staff',client);
  try{
    await wait(65);
    w.document.querySelector('[data-view="playback"]').click();
    await wait(45);
    const buttons=w.document.querySelectorAll('#playbackReports .zsc-playback-actions button');
    assert.equal(buttons.length,2);
    buttons[0].click();
    assert.equal(w.document.getElementById('policyId').value,'12345');
    assert.equal(w.document.getElementById('policyType').value,'movie');
    assert.equal(w.document.getElementById('policyProvider').value,'');
    assert.match(w.document.getElementById('policySelection').textContent,/The Example Film/);
    assert.match(w.document.getElementById('policySelection').textContent,/CineSrc/);
    w.document.getElementById('setDefaultProvider').click();
    await wait(20);
    assert.match(w.document.getElementById('zscAlert').textContent,/Choose a server/);
  }finally{dom.window.close()}
});
test('A player error identifies the anime, exact episode, and failing server',async()=>{
  const {dom,w}=mockPage(html,'https://zorvi.onrender.com/staff',client);
  try{
    await wait(65);
    w.document.getElementById('workQueueNav').click();await wait(20);
    w.document.getElementById('ticketDiagnostics').open=true;
    await wait(45);
    const card=w.document.querySelector('#playbackRows .zsc-playback-card');
    assert.match(card.textContent,/Example Anime/);
    assert.match(card.textContent,/Season 2/);
    assert.match(card.textContent,/VidLink/);
    card.querySelector('button').click();
    assert.equal(w.document.getElementById('policyId').value,'999');
    assert.equal(w.document.getElementById('policySeason').value,'2');
    assert.equal(w.document.getElementById('policyEpisode').value,'4');
    w.document.getElementById('policyScope').value='series';
    w.document.getElementById('policyScope').dispatchEvent(new w.Event('change'));
    assert.equal(w.document.getElementById('policySeason').value,'0');
    assert.equal(w.document.getElementById('policyEpisode').value,'0');
    await wait(45); // Allow the policy fetch to settle before closing the mock page.
  }finally{dom.window.close()}
});

test('General Help users can search for an anime instead of supplying a TMDB ID',async()=>{
  const code=Array.from(reportHtml.matchAll(/<script>([\s\S]*?)<\/script>/g),m=>m[1]).find(code=>code.includes("$('reportForm').addEventListener('submit'"));
  assert.ok(code);
  const {dom,w,calls}=mockPage(reportHtml,'https://zorvi.live/report-issue',code);
  try{
    await wait(50);
    const input=w.document.getElementById('reportMediaSearch');
    input.value='Sample Anime';input.dispatchEvent(new w.Event('input',{bubbles:true}));
    await wait(370);
    const result=w.document.querySelector('#reportMediaResults button');
    assert.match(result.textContent,/Sample Anime/);
    result.click();
    const form=w.document.getElementById('reportForm');
    assert.equal(form.elements.media_id.value,'4321');
    assert.equal(form.elements.media_type.value,'tv');
    assert.equal(w.document.getElementById('reportEpisodeFields').hidden,false);
    form.elements.season.value='2';form.elements.episode.value='5';
    form.elements.title.value='Episode fails on Fire TV';
    form.elements.description.value='Streaming server crashes repeatedly for this episode';
    form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
    await wait(65);
    assert(calls.some(c=>c.path==='/api/staff/report'&&c.body?.media_id==='4321'&&
      c.body?.season==='2'&&c.body?.episode==='5'));
  }finally{dom.window.close()}
});

test('Compact support ticket keeps playback controls out and resolves without overwriting assignment or due date',async()=>{
  const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client);
  try{
    await wait(70);w.document.querySelector('#dashboardCases button').click();await wait(40);
    const d=w.document;
    assert.equal(d.getElementById('ticketActions').hidden,false);
    assert.equal(d.getElementById('ticketProvider'),null);
    assert.equal(d.getElementById('editCaseForm').hidden,true);
    assert.equal(d.getElementById('noteForm').hidden,true);
    assert.equal(d.getElementById('memberThread').closest('details').hidden,false);
    const note=d.getElementById('ticketResolution');note.value='Confirmed remote login works again.';note.dispatchEvent(new w.Event('input'));
    d.getElementById('ticketResolve').click();await wait(50);
    assert.deepEqual(calls.find(x=>x.path==='/api/staff/cases/52'&&x.method==='PATCH').body,{quick_resolve:true,status:'resolved',resolution:note.value});
    assert.equal(d.getElementById('caseDialog').hidden,true);
  }finally{dom.window.close()}
});
test('Exact episode ticket links to existing player, requires manual verification, saves then resolves; failure keeps ticket open',async()=>{
  const caseItem={...item,type:'playback',media_type:'tv',media_id:'12345',media_title:'Fixture series',season_number:2,episode_number:3,reported_provider:'stellar'};
  for(const scenario of [{},{failDefault:true},{failResolve:true}]){
    const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client,{caseItem,...scenario,blocks:[{provider:'stellar',season:0,episode:0}]});
    try{
      await wait(70);w.document.querySelector('#dashboardCases button').click();await wait(40);
      const d=w.document,link=d.querySelector('.zsc-ticket-test');
      assert.equal(link.getAttribute('href'),'/watch/tv/12345?season=2&episode=3');
      assert.equal(link.target,'_blank');
      const provider=d.getElementById('ticketProvider'),verify=d.getElementById('ticketVerified'),note=d.getElementById('ticketResolution'),save=d.getElementById('ticketSaveDefault');
      assert.equal([...provider.options].some(x=>x.value==='stellar'),false);
      provider.value='cinesrc';provider.dispatchEvent(new w.Event('change'));
      const frame=d.getElementById('ticketTestPlayer');assert.ok(frame);assert.equal(frame.hidden,false);
      const url=new URL(frame.src);assert.equal(url.pathname,'/player/preview');assert.equal(url.searchParams.get('provider'),'cinesrc');assert.equal(url.searchParams.get('id'),'12345');assert.equal(url.searchParams.get('season'),'2');assert.equal(url.searchParams.get('episode'),'3');assert.equal(url.searchParams.get('staff_test'),'1');
      assert.match(d.querySelector('.zsc-ticket-media').textContent,/Fixture series/);
      note.value='Confirmed playback on selected source.';note.dispatchEvent(new w.Event('input'));
      assert.equal(save.disabled,true);verify.checked=true;verify.dispatchEvent(new w.Event('change'));assert.equal(save.disabled,false);
      save.click();await wait(50);
      const write=calls.find(x=>x.path==='/api/staff/source-default'&&x.method==='PUT');
      assert.ok(write);assert.equal(write.body.media_id,'12345');assert.equal(write.body.season,2);assert.equal(write.body.episode,3);
      const resolved=calls.find(x=>x.path==='/api/staff/cases/52'&&x.method==='PATCH');
      if(scenario.failDefault){assert.equal(resolved,undefined);assert.equal(d.getElementById('caseDialog').hidden,false);}
      else if(scenario.failResolve){assert.ok(resolved);assert.equal(d.getElementById('caseDialog').hidden,false);assert.match(d.querySelector('#ticketActions [role="status"]:last-child').textContent,/Default was saved, but the ticket is still open/);}
      else{assert.ok(resolved);assert.ok(calls.indexOf(write)<calls.indexOf(resolved));assert.equal(d.getElementById('caseDialog').hidden,true);assert.equal(d.getElementById('ticketTestPlayer'),null);}
    }finally{dom.window.close()}
  }
});

test('Stellar uses a regular-player fallback without weakening the inline sandbox',async()=>{
  const caseItem={...item,type:'playback',media_type:'tv',media_id:'12345',media_title:'Fixture series',season_number:2,episode_number:3,reported_provider:'stellar'};
  const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client,{caseItem});
  try{
    await wait(70);w.document.querySelector('#dashboardCases button').click();await wait(40);
    const d=w.document,provider=d.getElementById('ticketProvider'),verify=d.getElementById('ticketVerified'),save=d.getElementById('ticketSaveDefault'),frame=d.getElementById('ticketTestPlayer'),fallback=d.getElementById('ticketExternalTest');
    provider.value='stellar';provider.dispatchEvent(new w.Event('change'));
    assert.equal(frame.hidden,true);assert.equal(frame.getAttribute('src'),null);assert.ok(frame.hasAttribute('sandbox'));
    assert.equal(fallback.hidden,false);const target=new URL(fallback.href);assert.equal(target.pathname,'/staff/playback-test');assert.equal(target.searchParams.get('provider'),'stellar');assert.equal(target.searchParams.get('id'),'12345');assert.equal(target.searchParams.get('season'),'2');assert.equal(target.searchParams.get('episode'),'3');assert.equal(verify.disabled,true);
    fallback.addEventListener('click',e=>e.preventDefault());fallback.click();assert.equal(verify.disabled,false);assert.equal(save.disabled,true);
    verify.checked=true;verify.dispatchEvent(new w.Event('change'));const note=d.getElementById('ticketResolution');note.value='Actual playback verified in regular player.';note.dispatchEvent(new w.Event('input'));assert.equal(save.disabled,false);
    provider.value='cinesrc';provider.dispatchEvent(new w.Event('change'));assert.equal(verify.checked,false);assert.equal(save.disabled,true);assert.equal(frame.hidden,false);
  }finally{dom.window.close()}
});

test('All configured servers preserve title selection, sandbox isolation and manual verification',async()=>{
  const providers=['cinesrc','stellar','vidlink','embedwave','vidcore','vidsrc','vidfast','vixsrc','nontongo','vidnest'];
  const caseItem={...item,type:'playback',media_type:'tv',media_id:'12345',media_title:'Fixture series',season_number:2,episode_number:3};
  const {dom,w}=mockPage(html,'https://zorvi.onrender.com/staff',client,{caseItem,providers});
  try{
    await wait(70);w.document.querySelector('#dashboardCases button').click();await wait(40);
    const d=w.document,select=d.getElementById('ticketProvider'),frame=d.getElementById('ticketTestPlayer'),check=d.getElementById('ticketVerified'),fallback=d.getElementById('ticketExternalTest'),failed=d.getElementById('ticketInlineFailed');
    for(const p of providers){
      select.value=p;select.dispatchEvent(new w.Event('change'));assert.equal(check.checked,false);assert.ok(frame.hasAttribute('sandbox'));
      assert.equal(fallback.hidden,false);
      const target=new URL(fallback.href);assert.equal(target.pathname,'/staff/playback-test');assert.equal(target.searchParams.get('provider'),p);assert.equal(target.searchParams.get('id'),'12345');assert.equal(target.searchParams.get('season'),'2');assert.equal(target.searchParams.get('episode'),'3');
      if(!['stellar','vidlink'].includes(p)){
        const url=new URL(frame.src);assert.equal(url.searchParams.get('provider'),p);assert.equal(url.searchParams.get('id'),'12345');assert.equal(url.searchParams.get('season'),'2');assert.equal(url.searchParams.get('episode'),'3');assert.equal(failed.hidden,false);
        failed.click();assert.equal(frame.hidden,true);assert.equal(check.disabled,true);
      }else{assert.equal(frame.hidden,true);assert.equal(check.disabled,true);}
      fallback.addEventListener('click',e=>e.preventDefault(),{once:true});fallback.click();assert.equal(check.disabled,false);assert.equal(check.checked,false);
    }
  }finally{dom.window.close()}
});

test('Staff can pass a ticket to the owner, and only the owner sees the escalation inbox',async()=>{
  const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client,{role:'support'});
  try{
    await wait(70);const d=w.document;
    assert.equal(d.getElementById('ownerQueueTab').hidden,true);
    d.querySelector('#dashboardCases button').click();await wait(40);
    assert.equal(d.getElementById('editCaseForm').hidden,true);
    assert.equal(d.getElementById('noteForm').hidden,true);
    const note=d.getElementById('ticketResolution');note.value='Remote login still fails.';
    d.getElementById('ticketPassOwner').click();await wait(50);
    assert.deepEqual(calls.find(x=>x.path==='/api/staff/cases/52'&&x.method==='PATCH').body,{pass_to_owner:true,reason:note.value});
    assert.equal(d.getElementById('caseDialog').hidden,true);
  }finally{dom.window.close()}
  const escalated={...item,owner_escalated_at:1795380000000,owner_escalation_reason:'Remote login still fails.'};
  const owner=mockPage(html,'https://zorvi.onrender.com/staff?owner_queue=1',client,{caseItem:escalated,ownerCount:1});
  try{
    await wait(85);const d=owner.w.document;
    assert.equal(d.getElementById('ownerQueueTab').hidden,false);
    assert.ok(owner.calls.some(x=>x.path.includes('owner_queue=1')&&!x.path.includes('summary=1')));
    assert.match(d.getElementById('caseList').textContent,/Passed to owner/);
    assert.match(d.getElementById('caseList').textContent,/Remote login still fails/);
    d.querySelector('#caseList button').click();await wait(40);
    assert.equal(d.getElementById('ticketPassOwner'),null);
    assert.ok(d.getElementById('ticketResolve'));
  }finally{owner.dom.window.close()}
});

test('Open on an older playback report identifies the title within the same ticket',async()=>{
 const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client,{role:'support',caseItem:{...item,type:'playback',title:'Playback issue: Example Film',media_type:null,media_id:null,reported_provider:'stellar'}});
 try{
  await wait(70);const d=w.document;d.querySelector('#dashboardCases button').click();await wait(40);
  assert.equal(d.getElementById('ticketTitleSearch').value,'Example Film');
  assert.equal(d.getElementById('ticketPassOwner').disabled,false);
  d.getElementById('ticketSearchButton').click();await wait(30);
  [...d.querySelectorAll('#ticketTitleResults button')].find(x=>x.textContent.includes('Example Film')).click();
  d.getElementById('ticketLinkTitle').click();await wait(70);
  assert.equal(d.querySelector('.zsc-ticket-test').getAttribute('href'),'/watch/movie/12345');
  assert.ok(d.getElementById('ticketProvider'));assert.ok(d.getElementById('ticketSaveDefault'));
  assert.equal(d.getElementById('caseDialog').hidden,false);
  assert.equal(d.getElementById('viewPlayback').hidden,true);
  assert.equal(d.getElementById('editCaseForm').hidden,true);
  assert.deepEqual(calls.find(x=>x.path==='/api/staff/cases/52/media').body,{media_type:'movie',media_id:'12345',media_title:'Example Film',season:0,episode:0});
 }finally{dom.window.close()}
});
test('Series ticket without an episode requires explicit episode selection; failed link does not switch menus',async()=>{
 for(const failLink of [false,true]){
 const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client,{failLink,caseItem:{...item,type:'playback',media_type:'tv',media_id:'4321',media_title:'Sample Anime',season_number:0,episode_number:0}});
 try{
  await wait(70);const d=w.document;d.querySelector('#dashboardCases button').click();await wait(40);
  assert.equal(d.getElementById('ticketProvider'),null);
  d.getElementById('ticketLinkTitle').click();await wait(15);
  assert.equal(calls.some(x=>x.path==='/api/staff/cases/52/media'),false);
  d.getElementById('ticketSeason').value='3';d.getElementById('ticketEpisode').value='8';d.getElementById('ticketLinkTitle').click();await wait(65);
  assert.equal(d.getElementById('viewPlayback').hidden,true);
  assert.equal(d.getElementById('caseDialog').hidden,false);
  if(failLink){assert.match(d.getElementById('ticketTitlePicker').textContent,/Ticket unavailable/);assert.equal(d.getElementById('ticketProvider'),null);}
  else{assert.equal(d.querySelector('.zsc-ticket-test').getAttribute('href'),'/watch/tv/4321?season=3&episode=8');assert.ok(d.getElementById('ticketProvider'));}
 }finally{dom.window.close()}
 }
});

test('One ticket queue opens playback and support reports without switching menus',async()=>{
 const film={...item,type:'playback',media_type:'movie',media_id:'12345',media_title:'Example Film',reported_provider:'stellar'};
 const series={...item,type:'playback',media_type:'tv',media_id:'4321',media_title:'Sample Anime',season_number:2,episode_number:4,reported_provider:'cinesrc'};
 for(const report of [film,series,item]){
  const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client,{role:'support',caseItem:report});
  try{
   await wait(70);const d=w.document;
   d.getElementById('workQueueNav').click();await wait(30);
   assert.equal(d.getElementById('caseOrigin').value,'all');
   assert.equal(d.getElementById('caseType').value,'all');
   assert.equal(d.querySelector('[data-view="playback"]'),null);
   assert.equal(d.querySelector('[data-source="member_report"]'),null);
   assert.equal(d.getElementById('ticketDiagnostics').open,false);
   d.querySelector('#caseList button').click();await wait(45);
   assert.equal(d.getElementById('viewCases').hidden,false);
   assert.equal(d.getElementById('viewPlayback').hidden,true);
   assert.equal(d.getElementById('caseDialog').hidden,false);
   assert.ok(d.getElementById('ticketPassOwner'));
   assert.equal(d.getElementById('editCaseForm').hidden,true);
   if(report.type==='playback'){
    assert.ok(d.getElementById('ticketProvider'));assert.ok(d.getElementById('ticketSaveDefault'));
    assert.match(d.getElementById('ticketActions').textContent,/Reported server:/);
    assert.equal(d.querySelector('.zsc-ticket-test').getAttribute('href'),report.media_type==='movie'?'/watch/movie/12345':'/watch/tv/4321?season=2&episode=4');
   }else assert.equal(d.getElementById('ticketProvider'),null);
   assert.equal(calls.some(x=>x.path.startsWith('/api/staff/playback?')),false);
  }finally{dom.window.close();}
 }
});

test('Owner sees playback tools and move-to-inbox on an ordinary support ticket',async()=>{
 const {dom,w,calls}=mockPage(html,'https://zorvi.onrender.com/staff',client);
 try{
  await wait(70);const d=w.document;d.getElementById('workQueueNav').click();await wait(30);d.querySelector('#caseList button').click();await wait(40);
  const tools=d.getElementById('ticketPlaybackTools');assert.ok(tools);assert.equal(tools.open,false);assert.equal(d.getElementById('ticketProvider'),null);
  assert.equal(d.getElementById('ticketPassOwner').textContent,'Move to owner inbox');
  tools.open=true;d.getElementById('ticketTitleSearch').value='Example Film';d.getElementById('ticketSearchButton').click();await wait(30);
  [...d.querySelectorAll('#ticketTitleResults button')].find(x=>x.textContent.includes('Example Film')).click();
  d.getElementById('ticketLinkTitle').click();await wait(70);
  assert.ok(d.getElementById('ticketProvider'));assert.ok(d.getElementById('ticketSaveDefault'));assert.equal(d.getElementById('viewPlayback').hidden,true);
  assert.ok(calls.some(x=>x.path==='/api/staff/cases/52/media'&&x.body.link_support_playback===true));
  assert.equal(d.getElementById('ticketPassOwner').textContent,'Move to owner inbox');
  d.getElementById('ticketPassOwner').click();await wait(50);
  assert.ok(calls.some(x=>x.path==='/api/staff/cases/52'&&x.method==='PATCH'&&x.body.owner_review===true));
 }finally{dom.window.close()}
});
test('Support ticket does not offer playback tools to moderator without playback permission',async()=>{
 const {dom,w}=mockPage(html,'https://zorvi.onrender.com/staff',client,{role:'moderator',permissions:['support','community']});
 try{await wait(70);const d=w.document;d.querySelector('#dashboardCases button').click();await wait(40);assert.equal(d.getElementById('ticketPlaybackTools'),null);assert.ok(d.getElementById('ticketPassOwner'));}finally{dom.window.close()}
});
