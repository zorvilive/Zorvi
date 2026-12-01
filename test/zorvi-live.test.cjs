'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const register=require('../zorvi-live-routes');
const handlers=[];
const app={get:(path,...f)=>handlers.push({method:'get',path,actions:f}),post:(path,...f)=>handlers.push({method:'post',path,actions:f}),put:(path,...f)=>handlers.push({method:'put',path,actions:f}),delete:(path,...f)=>handlers.push({method:'delete',path,actions:f})};
const provider=register({app,query:async()=>({rows:[]}),requireUser:(req,res,next)=>next(),asyncHandler:fn=>fn,isAdmin:u=>u?.id===42});
const {normalize,cleanUrl}=provider._test;
const sample={kind:'event',status:'scheduled',title:'Example licensed event',sport:'Boxing',league:'PPV',startsAt:'2026-11-19T02:00:00Z',rightsCleared:true,ppv:true,sources:[{type:'external',url:'https://example.org/event/1',label:'Official source'}]};
test('validates event fields and keeps PPV flags',()=>{const n=normalize(sample);assert.equal(n.ppv,true);assert.equal(n.sources[0].type,'external');});
test('rejects unapproved rights',()=>assert.throws(()=>normalize({...sample,rightsCleared:false}),/authorized/));
test('rejects javascript and private/local URLs',()=>{for(const u of ['javascript:alert(1)','http://example.com','https://localhost/media','https://192.168.1.10/test','https://user:pass@example.org/'])assert.equal(cleanUrl(u,'external'),null);});
test('requires allowlist for embedding and forbids unallowlisted embeds',()=>{delete process.env.SPORTS_ALLOWED_EMBED_HOSTS;assert.equal(cleanUrl('https://tim-streams.com/embed','iframe'),null);process.env.SPORTS_ALLOWED_EMBED_HOSTS='my-approved-provider.example';assert.ok(cleanUrl('https://my-approved-provider.example/player','iframe'));assert.equal(cleanUrl('https://other-provider.example/player','iframe'),null);delete process.env.SPORTS_ALLOWED_EMBED_HOSTS;});
test('rejects malformed source array and dates',()=>{assert.throws(()=>normalize({...sample,sources:new Array(7).fill(sample.sources[0])}),/six/);assert.throws(()=>normalize({...sample,startsAt:'invalid'}),/date/);});
test('all mutating admin routes are protected by requireUser and requireAdmin middleware',()=>{for(const route of handlers.filter(x=>x.path.startsWith('/api/admin/live')&&x.method!=='get'))assert.equal(route.actions.length,4);});


test('server mounts the curated Live TV API and initializes its schema before listening',()=>{
 const server=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
 const adminMount=server.indexOf("const admin = require('./zorvi-admin-routes')");
 const liveMount=server.indexOf("require('./zorvi-live-routes')");
 const notFound=server.indexOf("app.use((req, res) => res.status(404).json");
 const adminMfaInit=server.indexOf('await adminMfa.initialize();');
 const liveInit=server.indexOf('await liveHub.initialize();');
 const listen=server.indexOf('app.listen(port, host');
 assert.ok(adminMount>=0&&liveMount>adminMount&&liveMount<notFound,'Live Hub must be mounted after existing admin security and before the catch-all 404');
 assert.ok(adminMfaInit>=0&&liveInit>adminMfaInit&&liveInit<listen,'Live Hub schema must initialize before the server accepts requests');
 assert.match(server,/isAdmin:\s*admin\.isAdmin/);
});

test('Live Hub schema is idempotent and public catalog query runs on PostgreSQL 18',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 const {Client}=require('pg');
 const client=new Client({connectionString:process.env.TEST_DATABASE_URL});
 const schema='zorvi_live_test_'+process.pid+'_'+Date.now().toString(36);
 await client.connect();
 try{
  await client.query('CREATE SCHEMA "'+schema+'"');
  await client.query('SET search_path TO "'+schema+'"');
  const routes=[];
  const pgApp={
   get:(route,...actions)=>routes.push({method:'get',path:route,actions}),
   post:(route,...actions)=>routes.push({method:'post',path:route,actions}),
   put:(route,...actions)=>routes.push({method:'put',path:route,actions}),
   delete:(route,...actions)=>routes.push({method:'delete',path:route,actions})
  };
  const live=register({app:pgApp,query:(sql,values)=>client.query(sql,values),
   requireUser:(req,res,next)=>next(),asyncHandler:fn=>fn,isAdmin:async user=>user?.id===42});
  await live.initialize();
  await live.initialize();
  const columns=await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name='zorvi_live_items'",[schema]);
  const names=new Set(columns.rows.map(row=>row.column_name));
  for(const name of ['id','kind','title','rights_cleared','sources','ppv','updated_at'])assert.ok(names.has(name),'missing PostgreSQL column '+name);
  const indexes=await client.query("SELECT indexname FROM pg_indexes WHERE schemaname=$1 AND tablename='zorvi_live_items'",[schema]);
  assert.ok(indexes.rows.some(row=>row.indexname==='zorvi_live_items_public'),'public catalog index must exist');
  const route=routes.find(row=>row.method==='get'&&row.path==='/api/live/catalog');
  assert.ok(route,'public catalog route must be registered');
  let body=null;
  const response={set(){return this},json(value){body=value;return this}};
  await route.actions[route.actions.length-1]({},response);
  assert.deepEqual(body.entries,[]);
  assert.ok(Number.isFinite(Date.parse(body.updatedAt)));
 }finally{
  await client.query('DROP SCHEMA IF EXISTS "'+schema+'" CASCADE').catch(()=>{});
  await client.end();
 }
});
