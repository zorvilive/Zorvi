'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const install=require('../zorvi-staff-routes');
process.env.ZORVI_ADMIN_EMAIL='owner@example.test';
process.env.ZORVI_ADMIN_USER_ID='42';
function setup({caseType='support',mediaCaseType='playback',staffRole=null,alreadyClosed=false}={}){
  const routes=[];
  const app={};
  for(const verb of ['get','post','patch','put','delete'])
    app[verb]=(path,...actions)=>routes.push({verb,path,actions});
  const queries=[];
  async function query(sql,args=[]){
    queries.push({sql,args});
    if(sql.includes('SELECT id,email FROM users WHERE id=$1 FOR UPDATE'))
      return {rows:[{id:args[0],email:'found@example.test'}],rowCount:1};
    if(sql.includes('SELECT DISTINCT provider FROM zorvi_staff_source_blocks'))
      return {rows:[{provider:'cinesrc'},{provider:'unapproved-provider'}],rowCount:2};
    if(sql.includes('SELECT provider,season,episode FROM zorvi_staff_source_defaults'))
      return {rows:[{provider:'vidlink',season:0,episode:0}],rowCount:1};
    if(sql.includes("SELECT type,source_type FROM zorvi_staff_cases WHERE id=$1"))
      return {rows:[{type:mediaCaseType,source_type:'member_report'}],rowCount:1};
    if(sql.includes("SELECT id,title,description,status,created_at,media_type,media_id,"))
      return {rows:[{id:'55',title:'Film is buffering',description:'Tested on phone',
        status:'new',created_at:1795380000000,media_type:'movie',media_id:12345,
        season:0,episode:0,media_title:'Example Film',reported_provider:'cinesrc'}],rowCount:1};
    if(sql.includes("FROM zorvi_playback_events")&&sql.includes("GROUP BY media_type,media_id"))
      return {rows:[{media_type:'tv',media_id:555,season:1,episode:3,provider:'vidlink',
        device:'web',viewer_reports:2,provider_errors:1,last_seen:1795380000000}],rowCount:1};
    if(sql.includes('SELECT role FROM zorvi_staff_roles'))return staffRole?{rows:[{role:staffRole}],rowCount:1}:{rows:[],rowCount:0};
    if(sql.includes('SELECT 1 FROM zorvi_admin_grants'))return {rows:args[0]==='9'?[{exists:1}]:[],rowCount:args[0]==='9'?1:0};
    if(sql.includes('SELECT type FROM zorvi_staff_cases WHERE id'))return {rows:[{type:caseType}],rowCount:1};
    if(sql.includes("UPDATE zorvi_staff_cases SET status='resolved',resolution=$2,updated_at=$3"))return alreadyClosed?{rows:[],rowCount:0}:{rows:[{id:'52'}],rowCount:1};
    if(sql.includes('UPDATE zorvi_staff_cases SET owner_escalated_at='))return alreadyClosed?{rows:[],rowCount:0}:{rows:[{id:'52'}],rowCount:1};
    if(sql.includes('SET media_type=$2,media_id=$3,season_number=$4,episode_number=$5'))return alreadyClosed?{rows:[],rowCount:0}:{rows:[{id:'55'}],rowCount:1};
    if(sql.includes('SELECT COUNT(*)::integer AS n FROM zorvi_staff_cases c')&&sql.includes('c.owner_escalated_at IS NOT NULL'))return {rows:[{n:1}],rowCount:1};
    if(sql.includes('INSERT INTO zorvi_staff_cases'))return {rows:[{id:'52'}],rowCount:1};
    if(sql.trimStart().startsWith('SELECT COUNT(*) FROM zorvi_staff_cases'))return {rows:[{count:0}],rowCount:1};
    return {rows:[],rowCount:0};
  }
  const requireUser=(req,res,next)=>req.user?next():res.status(401).json({error:'Please sign in'});
  const admin={isAdmin:async u=>u && [42,9].includes(Number(u.id))};
  const transaction=async work=>work({query});
  const installed=install({app,query,transaction,requireUser,userFromRequest:async req=>req.user,
    ensureGuest:async()=> 'guest-test-123',guestReportLimiter:(req,res,next)=>next(),
    asyncHandler:f=>f,admin,tmdb:async endpoint=>endpoint.startsWith('/movie')?{title:'Example Film'}:{name:'Example Anime',original_language:'ja',genres:[{id:16}]}});
  const find=(method,path)=>{
    const route=routes.find(x=>x.verb===method&&x.path===path);
    assert.ok(route,'Missing route '+method+' '+path);return route;
  };
  const makeRes=()=>({
    statusCode:200,ended:false,headers:{},
    set(k,v){this.headers[k]=v;return this},
    status(n){this.statusCode=n;return this},
    json(o){this.body=o;this.ended=true;return this},
    send(o){this.body=o;this.ended=true;return this},
    type(){return this},
    redirect(n,url){this.statusCode=n;this.redirectUrl=url;this.ended=true;return this},
    sendFile(path){this.file=path;this.ended=true;return this},
    end(){this.ended=true;return this}
  });
  async function run(method,path,{user=null,host='zorvi.onrender.com',body={},params={},query:qs={}}={}){
    const req={user,body,params,query:qs,headers:{},get:k=>k==='host'?host:null};
    const res=makeRes(),route=find(method,path);
    for(const handler of route.actions){
      let nextWasCalled=false,err=null;
      await Promise.resolve(handler(req,res,e=>{nextWasCalled=true;err=e||null}));
      if(err)throw err;
      if(!nextWasCalled||res.ended)break;
    }
    return {req,res};
  }
  return {installed,routes,queries,run};
}
const owner={id:42,email:'owner@example.test'};
const staff={id:9,email:'staff@example.test'};
const member={id:18,email:'member@example.test'};
test('Staff Center registers stage-only tasks, reports and member inbox',()=>{
  const s=setup();
  for(const [method,path] of [
    ['get','/staff'],['get','/report-issue'],
    ['get','/api/staff/me'],['get','/api/staff/dashboard'],
    ['get','/api/staff/cases'],['post','/api/staff/cases'],
    ['get','/api/staff/cases/:id'],['patch','/api/staff/cases/:id'],
    ['post','/api/staff/cases/:id/notes'],['post','/api/staff/cases/:id/reply'],
    ['get','/api/staff/requests'],['post','/api/staff/requests/:id/track'],
    ['get','/api/staff/team'],['put','/api/staff/team/:id/role'],
    ['get','/api/staff/playback'],['get','/api/staff/audit'],['post','/api/staff/report'],
    ['get','/api/staff/my-reports'],['get','/api/staff/my-reports/:id'],
    ['post','/api/staff/my-reports/:id/reply']])s.routes.find(x=>x.verb===method&&x.path===path)||assert.fail('Missing '+method+' '+path);
});
test('Staff Center is available to authenticated staff on both Zorvi domains',async()=>{
  const s=setup();
  for(const host of ['zorvi.onrender.com','zorvi.live','www.zorvi.live']){
    const me=await s.run('get','/api/staff/me',{host,user:owner});
    assert.equal(me.res.statusCode,200,host);
    assert.equal(me.res.body.role,'owner');
    const guest=await s.run('get','/api/staff/me',{host});
    assert.equal(guest.res.statusCode,401,host);
  }
  const external=await s.run('get','/api/staff/me',{host:'untrusted.invalid',user:owner});
  assert.equal(external.res.statusCode,404);
});
test('Guests cannot access staff actions but can report playback failures',async()=>{
  const s=setup();
  for(const path of ['/api/staff/me','/api/staff/dashboard']){
    const {res}=await s.run('get',path);
    assert.equal(res.statusCode,401,path);
  }
  const bad=await s.run('post','/api/staff/report',{body:{
    type:'support',title:'Account problem',description:'Cannot open the account'}});
  assert.equal(bad.res.statusCode,401);
  const reported=await s.run('post','/api/staff/report',{body:{
    type:'playback',title:'Series playback issue',description:'This episode never starts',
    media_type:'tv',media_id:'12345',season:2,episode:4,reported_provider:'cinesrc'}});
  assert.equal(reported.res.statusCode,201);
  assert.equal(reported.res.body.guest,true);
  assert.equal(reported.res.body.reference,'52');
  assert(s.queries.some(q=>q.sql.includes('INSERT INTO zorvi_staff_cases')&&
    q.args[4]==='guest-test-123'&&q.args[7]==='tv'&&q.args[10]===4&&q.args[12]==='cinesrc'));
  const inbox=await s.run('get','/api/staff/my-reports');
  assert.equal(inbox.res.statusCode,401,'Guests must not access member inboxes');
});
test('Authenticated ordinary members are denied staff access',async()=>{
  const s=setup();
  for(const path of ['/api/staff/me','/api/staff/team','/api/staff/cases']){
    const {res}=await s.run('get',path,{user:member});
    assert.equal(res.statusCode,403,path);
  }
});
test('Granted admins have support role by default, not owner privileges',async()=>{
  const s=setup();
  const {res}=await s.run('get','/api/staff/me',{user:staff});
  assert.equal(res.statusCode,200);
  assert.equal(res.body.role,'support');
  assert.equal(res.body.owner,false);
  assert.deepEqual(res.body.permissions,['support','playback','repair']);
  const ownerCheck=await s.run('get','/api/staff/me',{user:owner});
  assert.equal(ownerCheck.res.body.role,'owner');
  assert.equal(ownerCheck.res.body.owner,true);
});
test('Support staff cannot create homepage change or access owner activity log',async()=>{
  const s=setup();
  const a=await s.run('post','/api/staff/cases',{user:staff,body:{
    type:'homepage',title:'Featured card change',description:'Please update homepage'}});
  assert.equal(a.res.statusCode,403);
  const b=await s.run('get','/api/staff/audit',{user:staff});
  assert.equal(b.res.statusCode,403);
  const c=await s.run('put','/api/staff/team/:id/role',{user:staff,params:{id:'18'},body:{role:'senior_admin'}});
  assert.equal(c.res.statusCode,403);
  assert.ok(!s.queries.some(q=>q.sql.includes('INSERT INTO zorvi_staff_roles')),
    'Unauthorized role escalation must not write to database');
});
test('Owner cannot change the protected owner role',async()=>{
  const s=setup();
  const {res}=await s.run('put','/api/staff/team/:id/role',
    {user:owner,params:{id:'42'},body:{role:'support'}});
  assert.equal(res.statusCode,400);
});
test('Member report submission requires session and is stored as private staging report',async()=>{
  const s=setup();
  const {res}=await s.run('post','/api/staff/report',{user:member,body:{
    type:'repair',title:'Episode seven fails',description:'Episode 7 on the Fire TV keeps showing an error'}});
  assert.equal(res.statusCode,201);
  assert.equal(res.body.reference,'52');
  assert.ok(s.queries.some(q=>q.sql.includes("source_type,reporter_id,reporter_guest_id,created_at,updated_at") && q.args.includes(18)));
});
test('Owner can open Staff Center and member is forbidden',async()=>{
  const s=setup();
  const a=await s.run('get','/staff',{user:owner});
  assert.ok(a.res.file?.endsWith('zorvi-staff.html'));
  const b=await s.run('get','/staff',{user:member});
  assert.equal(b.res.statusCode,403);
});
test('New database objects are additive and do not rewrite production content',async()=>{
  const s=setup();await s.installed.initialize();
  const statements=s.queries.map(q=>q.sql).join('\n');
  for(const name of ['zorvi_staff_roles','zorvi_staff_cases','zorvi_staff_notes','zorvi_staff_messages',
    'zorvi_staff_audit']){
    assert.ok(statements.includes('CREATE TABLE IF NOT EXISTS '+name),name);
  }
  assert.ok(!statements.includes('DROP TABLE'));
  assert.ok(!statements.includes('UPDATE zorvi_announcement'));
  assert.ok(!statements.includes('DELETE FROM users'));
});

test('Announcement editing is not part of any Staff Center role or route', async()=>{
  const s=setup();
  for(const [verb,path] of [
    ['get','/api/staff/announcements'],
    ['post','/api/staff/announcements'],
    ['patch','/api/staff/announcements/:id']
  ]){
    assert.equal(s.routes.some(r=>r.verb===verb && r.path===path),false,path+' must not exist');
  }
  for(const user of [owner,staff]){
    const result=await s.run('get','/api/staff/me',{user});
    assert.equal(result.res.statusCode,200);
    assert.ok(!result.res.body.permissions.includes('announcements'));
  }
});
test('Work queue supports member reports, team tasks and tracked requests',async()=>{
  const s=setup();
  const r=await s.run('get','/api/staff/cases',{user:owner,query:{
    type:'all',status:'all',assigned:'all',origin:'member_report',page:'1'
  }});
  assert.equal(r.res.statusCode,200);
  assert.ok(s.queries.some(q=>q.sql.includes('c.source_type=$6')&&q.args.includes('member_report')));
  const bad=await s.run('get','/api/staff/cases',{user:owner,query:{origin:'bogus'}});
  assert.equal(bad.res.statusCode,400);
});

test('Source selection policies are stage-isolated, validated, and only contain approved providers',async()=>{
  const s=setup();
  const preview=await s.run('get','/api/player/source-policy',{user:null,host:'zorvi.onrender.com',
    query:{media_type:'movie',media_id:'12345'}});
  assert.equal(preview.res.statusCode,200);
  assert.deepEqual(preview.res.body.blocked,['cinesrc']);
  assert(s.queries.some(q=>q.sql.includes('FROM zorvi_staff_source_blocks_preview')));
  const live=await s.run('get','/api/player/source-policy',{user:null,host:'zorvi.live',
    query:{media_type:'tv',media_id:'12345',season:'2',episode:'4'}});
  assert.equal(live.res.statusCode,200);
  assert(s.queries.some(q=>q.sql.includes('FROM zorvi_staff_source_blocks\n')));
  const invalid=await s.run('get','/api/player/source-policy',{query:{media_type:'tv',media_id:'12abc'}});
  assert.equal(invalid.res.statusCode,400);
});
test('Regular admins cannot promote accounts; owner can grant and revoke without exposing credentials',async()=>{
  const s=setup();
  const forbidden=await s.run('put','/api/staff/team/:id/access',{user:staff,params:{id:'18'},
    body:{access:'admin',role:'senior_admin'}});
  assert.equal(forbidden.res.statusCode,403);
  const promote=await s.run('put','/api/staff/team/:id/access',{user:owner,params:{id:'18'},
    body:{access:'admin',role:'support'}});
  assert.equal(promote.res.statusCode,200);
  assert(s.queries.some(q=>q.sql.includes('INSERT INTO zorvi_admin_grants')));
  const demote=await s.run('put','/api/staff/team/:id/access',{user:owner,params:{id:'18'},
    body:{access:'member'}});
  assert.equal(demote.res.statusCode,200);
  assert(s.queries.some(q=>q.sql.includes('DELETE FROM zorvi_admin_grants')));
  assert(s.queries.some(q=>q.sql.includes('DELETE FROM sessions')));
  const cannotDemoteOwner=await s.run('put','/api/staff/team/:id/access',{user:owner,params:{id:'42'},
    body:{access:'member'}});
  assert.equal(cannotDemoteOwner.res.statusCode,400);
});
test('Content repairs never accept arbitrary provider URLs, and support staff can pause a listed player',async()=>{
  const s=setup();
  const bad=await s.run('put','/api/staff/source-policy',{user:staff,body:{
    media_type:'movie',media_id:'123',provider:'custom-evil',disabled:true,reason:'Broken for viewers'}});
  assert.equal(bad.res.statusCode,400);
  const good=await s.run('put','/api/staff/source-policy',{user:staff,body:{
    media_type:'tv',media_id:'123',season:2,episode:4,
    provider:'cinesrc',disabled:true,reason:'Verified player error on Fire TV'}});
  assert.equal(good.res.statusCode,200);
  assert(s.queries.some(q=>q.sql.includes('INSERT INTO zorvi_staff_source_blocks_preview')));
  const restore=await s.run('put','/api/staff/source-policy',{user:staff,body:{
    media_type:'tv',media_id:'123',season:2,episode:4,provider:'cinesrc',disabled:false}});
  assert.equal(restore.res.statusCode,200);
  assert(s.queries.some(q=>q.sql.includes('DELETE FROM zorvi_staff_source_blocks_preview')));
});

test('Staff default choices apply per title and are isolated from preview and live',async()=>{
  const s=setup();
  const policy=await s.run('get','/api/player/source-policy',{
    query:{media_type:'movie',media_id:'12345'},host:'zorvi.onrender.com'});
  assert.equal(policy.res.body.default_provider,'vidlink');
  assert.deepEqual(policy.res.body.blocked,['cinesrc']);
  const data={media_type:'tv',media_id:'12345',season:2,episode:4,
    provider:'vidlink',reason:'Verified working after member report',enabled:true};
  const stage=await s.run('put','/api/staff/source-default',{user:staff,host:'zorvi.onrender.com',body:data});
  assert.equal(stage.res.statusCode,200);
  assert.ok(s.queries.some(x=>x.sql.includes('INSERT INTO zorvi_staff_source_defaults_preview')));
  const live=await s.run('put','/api/staff/source-default',{user:staff,host:'zorvi.live',body:data});
  assert.equal(live.res.statusCode,200);
  assert.ok(s.queries.some(x=>x.sql.includes('INSERT INTO zorvi_staff_source_defaults\n')));
  const reset=await s.run('put','/api/staff/source-default',{user:staff,host:'zorvi.onrender.com',
    body:{...data,enabled:false}});
  assert.equal(reset.res.statusCode,200);
  assert.ok(s.queries.some(x=>x.sql.includes('DELETE FROM zorvi_staff_source_defaults_preview')));
  const denied=await s.run('put','/api/staff/source-default',{user:member,body:data});
  assert.equal(denied.res.statusCode,403);
  const arbitrary=await s.run('put','/api/staff/source-default',{user:staff,body:{...data,provider:'https://bad.example'}});
  assert.equal(arbitrary.res.statusCode,400);
  const partial=await s.run('put','/api/staff/source-default',{user:staff,body:{...data,season:0}});
  assert.equal(partial.res.statusCode,400);
  const shortReason=await s.run('put','/api/staff/source-default',{user:staff,body:{...data,reason:'bad'}});
  assert.equal(shortReason.res.statusCode,400);
});
test('A playback issue report can carry the exact title and episode reference',async()=>{
  const s=setup();
  const data={type:'playback',title:'Series 123 refuses to play',description:'Failed three times on desktop',
    media_type:'tv',media_id:'12345',season:2,episode:4};
  const report=await s.run('post','/api/staff/report',{user:member,body:data});
  assert.equal(report.res.statusCode,201);
  assert.ok(s.queries.some(q=>q.sql.includes('season_number,episode_number')&&
    q.args.includes('tv')&&q.args.includes('12345')&&q.args.includes(4)));
  const invalid=await s.run('post','/api/staff/report',{user:member,body:{...data,media_id:'not-an-id'}});
  assert.equal(invalid.res.statusCode,400);
  const legacy=await s.run('post','/api/staff/report',{user:member,
    body:{type:'repair',title:'Playback fails',description:'Series name here but no TMDB ID'}});
  assert.equal(legacy.res.statusCode,201);
});

test('Playback issues identify exact film, episode and reported provider rather than aggregating by server',async()=>{
  const setupResult=setup();
  const result=await setupResult.run('get','/api/staff/playback',{user:owner,query:{days:'7'}});
  assert.equal(result.res.statusCode,200);
  assert.equal(result.res.body.reports[0].media_title,'Example Film');
  assert.equal(result.res.body.reports[0].reported_provider,'cinesrc');
  assert.equal(result.res.body.issues[0].media_title,'Example Anime');
  assert.equal(result.res.body.issues[0].media_kind,'Anime');
  assert.equal(result.res.body.issues[0].season,1);
  assert.equal(result.res.body.issues[0].episode,3);
  assert.equal(result.res.body.issues[0].provider,'vidlink');
  assert(!setupResult.queries.some(x=>x.sql.includes('GROUP BY provider,device')),
    'The playback page must not hide film identifiers behind server-level grouping');
  const denied=await setupResult.run('get','/api/staff/playback',{user:member});
  assert.equal(denied.res.statusCode,403);
});
test('Staff can attach a title to an unlinked member report, with an audit entry',async()=>{
  const ctx=setup();
  const good=await ctx.run('patch','/api/staff/cases/:id/media',{user:staff,params:{id:'55'},body:{
    media_type:'tv',media_id:'555',season:1,episode:3,media_title:'Example Anime'}});
  assert.equal(good.res.statusCode,200);
  assert(ctx.queries.some(q=>q.sql.includes('UPDATE zorvi_staff_cases')&&q.sql.includes('media_type=$2')));
  assert(ctx.queries.some(q=>q.sql.includes('INSERT INTO zorvi_staff_audit')&&q.args.includes('report_title_linked')));
  const bad=await ctx.run('patch','/api/staff/cases/:id/media',{user:staff,params:{id:'55'},body:{
    media_type:'tv',media_id:'555',season:0,episode:3}});
  assert.equal(bad.res.statusCode,400);
  const notAllowed=await ctx.run('patch','/api/staff/cases/:id/media',{user:member,params:{id:'55'},body:{
    media_type:'tv',media_id:'555',season:1,episode:3}});
  assert.equal(notAllowed.res.statusCode,403);
});

test('Quick resolve preserves assignment, priority and due date, enforces staff role and stays staging-only',async()=>{
  const body={quick_resolve:true,status:'resolved',resolution:'Verified fix with the member.'},params={id:'52'};
  const s=setup();
  const ok=await s.run('patch','/api/staff/cases/:id',{user:staff,body,params});
  assert.equal(ok.res.statusCode,200);
  const write=s.queries.find(q=>q.sql.includes("UPDATE zorvi_staff_cases SET status='resolved'"));
  assert.ok(write);assert.doesNotMatch(write.sql,/assigned_to|due_at|priority/);
  assert.match(write.sql,/status NOT IN \('resolved','closed'\)/);
  assert.equal(write.args[1],body.resolution);
  assert.ok(s.queries.some(q=>q.sql.includes('INSERT INTO zorvi_staff_audit')&&q.args.includes('resolved/quick')));
  for(const [opts,code] of [
    [{user:member},403],[{user:null},401],[{user:owner,host:'zorvi.live'},400],
    [{user:owner,body:{...body,resolution:'short'}},400],[{user:owner,body:{...body,status:'new'}},400]
  ]){
    const t=setup();const out=await t.run('patch','/api/staff/cases/:id',{params,body,...opts});
    assert.equal(out.res.statusCode,code);assert.ok(!t.queries.some(q=>q.sql.includes("UPDATE zorvi_staff_cases SET status='resolved'")));
  }
  const denied=await setup({caseType:'homepage'}).run('patch','/api/staff/cases/:id',{user:staff,body,params});
  assert.equal(denied.res.statusCode,403);
  const closed=await setup({alreadyClosed:true}).run('patch','/api/staff/cases/:id',{user:owner,body,params});
  assert.equal(closed.res.statusCode,409);
});

test('Owner escalation is audited, restricted by role and isolated from regular work',async()=>{
 const s=setup(),params={id:'52'},body={pass_to_owner:true,reason:'Unable to resolve the login issue'};
 const result=await s.run('patch','/api/staff/cases/:id',{user:staff,params,body});
 assert.equal(result.res.statusCode,200);
 const update=s.queries.find(q=>q.sql.includes('UPDATE zorvi_staff_cases SET owner_escalated_at='));
 assert.ok(update);assert.match(update.sql,/owner_escalated_at IS NULL/);assert.equal(update.args[2],body.reason);
 assert.ok(s.queries.some(q=>q.sql.includes('INSERT INTO zorvi_staff_audit')&&q.args.includes('case_passed_to_owner')));
 const denied=await s.run('get','/api/staff/cases',{user:staff,query:{owner_queue:'1',summary:'1'}});
 assert.equal(denied.res.statusCode,403);
 const badge=await s.run('get','/api/staff/cases',{user:owner,query:{owner_queue:'1',summary:'1'}});
 assert.deepEqual(badge.res.body,{total:1});
 const regular=await s.run('get','/api/staff/cases',{user:staff,query:{status:'open'}});
 assert.equal(regular.res.statusCode,200);
 assert.ok(s.queries.some(q=>q.sql.includes('c.owner_escalated_at IS NULL OR c.status IN')));
 for(const [opts,expected] of [[{user:member},403],[{user:owner},400],[{user:staff,host:'zorvi.live'},400]]){
   const t=setup(),res=await t.run('patch','/api/staff/cases/:id',{params,body,...opts});
   assert.equal(res.res.statusCode,expected);assert.ok(!t.queries.some(q=>q.sql.includes('SET owner_escalated_at=')));
 }
 const duplicate=await setup({alreadyClosed:true}).run('patch','/api/staff/cases/:id',{user:staff,params,body});
 assert.equal(duplicate.res.statusCode,409);
 const forbidden=await setup({caseType:'homepage'}).run('patch','/api/staff/cases/:id',{user:staff,params,body});
 assert.equal(forbidden.res.statusCode,403);
});

test('Linking media in staged report tickets cannot modify a closed or owner-handed-off ticket',async()=>{
 const s=setup(),body={media_type:'tv',media_id:'12345',season:2,episode:3,media_title:'Example series'};
 const result=await s.run('patch','/api/staff/cases/:id/media',{user:staff,params:{id:'55'},body});
 assert.equal(result.res.statusCode,200);
 const write=s.queries.find(q=>q.sql.includes('SET media_type=$2,media_id=$3'));
 assert.match(write.sql,/status NOT IN \('resolved','closed'\) AND owner_escalated_at IS NULL/);
 const closed=await setup({alreadyClosed:true}).run('patch','/api/staff/cases/:id/media',{user:staff,params:{id:'55'},body});
 assert.equal(closed.res.statusCode,409);
});

test('Support tickets allow explicit title linking only on staging and only with both permissions',async()=>{
 const params={id:'55'},body={media_type:'movie',media_id:'12345',season:0,episode:0,media_title:'Example Film',link_support_playback:true};
 for(const [opts,setupOpts,code] of [
  [{user:owner},{},200],[{user:staff},{},200],[{user:member},{},403],[{user:staff},{staffRole:'moderator'},403],
  [{user:staff,host:'zorvi.live'},{},403],[{user:staff,body:{...body,link_support_playback:false}},{},403],[{user:staff},{alreadyClosed:true},409]
 ]){
  const ctx=setup({mediaCaseType:'support',...setupOpts});
  const result=await ctx.run('patch','/api/staff/cases/:id/media',{params,body,...opts});
  assert.equal(result.res.statusCode,code);
  if(code===200){const write=ctx.queries.find(x=>x.sql.includes('SET media_type=$2'));assert.ok(write);assert.doesNotMatch(write.sql,/SET type=/);}
 }
});
test('Owner can explicitly move an unresolved ticket to own inbox',async()=>{
 const params={id:'52'},body={pass_to_owner:true,owner_review:true,reason:'Needs further investigation'};
 const ctx=setup();
 assert.equal((await ctx.run('patch','/api/staff/cases/:id',{user:owner,params,body})).res.statusCode,200);
 assert.ok(ctx.queries.some(x=>x.sql.includes('INSERT INTO zorvi_staff_audit')&&x.args.includes('Owner flagged for follow-up')));
 assert.equal((await setup().run('patch','/api/staff/cases/:id',{user:staff,params,body})).res.statusCode,403);
 assert.equal((await setup({alreadyClosed:true}).run('patch','/api/staff/cases/:id',{user:owner,params,body})).res.statusCode,409);
});

test('Separate playback test is staging-only, staff-authorized, exact-title and non-frameable',async()=>{
  const s=setup(),q={type:'tv',id:'12345',season:'2',episode:'3',provider:'vidlink'};
  for(const provider of ['stellar','cinesrc','vidlink','embedwave','vidcore','vidsrc','vidfast','vixsrc','nontongo','vidnest']){
    const {res}=await s.run('get','/staff/playback-test',{user:owner,query:{...q,provider}});
    assert.equal(res.statusCode,200);assert.match(res.file,/zorvi-native-player-preview\.html$/);assert.equal(res.headers['X-Frame-Options'],'DENY');
  }
  for(const [args,status] of [[{user:null},401],[{user:member},403],[{user:owner,host:'zorvi.live'},404],[{user:owner,query:{...q,provider:'unknown'}},400],[{user:owner,query:{...q,episode:'0'}},400],[{user:owner,query:{...q,demo:'1'}},400]]){
    const {res}=await s.run('get','/staff/playback-test',{query:q,...args});assert.equal(res.statusCode,status);
  }
  const limited=setup({staffRole:'moderator'});assert.equal((await limited.run('get','/staff/playback-test',{user:staff,query:q})).res.statusCode,403);
});
