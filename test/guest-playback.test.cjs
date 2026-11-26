'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const install=require('../zorvi-playback-routes');
function setup() {
  const routes=[],queries=[],cookies=[];
  const app={get:(path,...actions)=>routes.push({method:'get',path,actions}),
    post:(path,...actions)=>routes.push({method:'post',path,actions})};
  async function query(sql,args=[]) {
    queries.push({sql,args});
    if(sql.includes('SELECT COUNT(*)::integer AS n'))return {rows:[{n:0}],rowCount:1};
    if(sql.includes('SELECT 1 FROM zorvi_playback_events'))return {rows:[],rowCount:0};
    return {rows:[],rowCount:0};
  }
  const guestId='guest-123456';
  const installed=install({app,query,requireUser:(req,res,next)=>req.user?next():res.status(401).json({error:'Please sign in'}),
    userFromRequest:async req=>req.user||null,ensureGuest:async()=>guestId,
    guestEventLimiter:(req,res,next)=>next(),asyncHandler:f=>f,
    isAdmin:async u=>u?.id===42});
  async function run(method,path,{user=null,body={}}={}) {
    const route=routes.find(x=>x.method===method&&x.path===path);
    assert(route,'Missing '+method+' '+path);
    const req={body,user,get(name){return name.toLowerCase()==='host'?'zorvi.onrender.com':undefined;}},res={statusCode:200,ended:false,
      set(){return this},status(n){this.statusCode=n;return this},
      json(data){this.body=data;this.ended=true;return this},
      end(){this.ended=true;return this}};
    for(const action of route.actions) {
      let next=false;
      await Promise.resolve(action(req,res,()=>{next=true}));
      if(res.ended||!next)break;
    }
    return res;
  }
  return {queries,cookies,run,installed};
}
const goodEvent={provider:'cinesrc',event:'reported_failure',device:'web',
  media_type:'tv',media_id:12345,season:2,episode:4,
  attempt_id:'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa'};
test('guest viewer failure is kept with exact episode and provider, not an auth redirect',async()=>{
  const s=setup();
  const result=await s.run('post','/api/playback/events',{body:goodEvent});
  assert.equal(result.statusCode,204);
  const insert=s.queries.find(q=>q.sql.includes('INSERT INTO zorvi_playback_events('));
  assert(insert,'Guest playback signal should be inserted');
  assert.equal(insert.args[0],null);
  assert.equal(insert.args[1],'guest-123456');
  assert.equal(insert.args[3],'cinesrc');
  assert.equal(insert.args[6],'tv');
  assert.equal(insert.args[7],12345);
  assert.equal(insert.args[8],2);
  assert.equal(insert.args[9],4);
});
test('member signals preserve account attribution and skip guest IDs',async()=>{
  const s=setup();
  const res=await s.run('post','/api/playback/events',{body:goodEvent,user:{id:18,email:'member@example.test'}});
  assert.equal(res.statusCode,204);
  const insert=s.queries.find(q=>q.sql.includes('INSERT INTO zorvi_playback_events('));
  assert.equal(insert.args[0],18);
  assert.equal(insert.args[1],null);
});
test('anonymous signals reject unknown providers and malformed title identity',async()=>{
  const s=setup();
  const bad=await s.run('post','/api/playback/events',{body:{...goodEvent,provider:'https://bad.invalid/embed'}});
  assert.equal(bad.statusCode,400);
  const missing=await s.run('post','/api/playback/events',{body:{...goodEvent,media_id:0}});
  assert.equal(missing.statusCode,400);
  assert(!s.queries.some(q=>q.sql.includes('INSERT INTO zorvi_playback_events(')));
});
test('database migration retains member events and adds nullable guest attribution',async()=>{
  const s=setup();
  await s.installed.initialize();
  const sql=s.queries.map(q=>q.sql).join('\n');
  assert(sql.includes('ALTER TABLE zorvi_playback_events ADD COLUMN IF NOT EXISTS guest_id'));
  assert(sql.includes('ALTER TABLE zorvi_playback_events ALTER COLUMN user_id DROP NOT NULL'));
  assert(sql.includes('zorvi_playback_events_guest'));
});
test('admin playback analytics stay protected from anonymous viewers',async()=>{
  const s=setup();
  const res=await s.run('get','/api/admin/playback');
  assert.equal(res.statusCode,401);
});
