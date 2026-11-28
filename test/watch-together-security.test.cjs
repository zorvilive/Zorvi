'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const install=require('../zorvi-social-routes');
function fixture(){
 const room={id:'a'.repeat(32),host_id:1,provider_id:'my-server',media_type:'movie',control_version:8,control_action:'pause',is_playing:false,expires_at:Date.now()+3600000};
 const routes=new Map(),writes=[];
 let conflict=false;
 const app=Object.fromEntries(['get','post','put','patch','delete'].map(verb=>[verb,(path,...handlers)=>routes.set(verb+' '+path,handlers)]));
 const requireUser=(req,res,next)=>req.user?next():res.status(401).json({error:'Sign in'});
 install({app,requireUser,userFromRequest:async req=>req.user,asyncHandler:fn=>fn,transaction:async fn=>fn({query}),tmdb:async()=>({}),query});
 async function query(sql,args){
  if(sql.includes('SELECT p.*,su.username'))return {rows:[room],rowCount:1};
  if(sql.startsWith('SELECT status FROM zorvi_party_invites'))return {rows:[{status:'joined'}],rowCount:1};
  if(sql.includes('UPDATE zorvi_watch_parties SET is_playing=CASE')){writes.push({sql,args});return {rowCount:conflict?0:1,rows:[]}}
  return {rows:[],rowCount:0};
 }
 async function call(action,user,body){
  const req={params:{id:room.id},headers:{},user,body},res={code:200,value:null,status(code){this.code=code;return this},json(v){this.value=v;return this}};
  for(const handler of routes.get('post /api/party/:id/'+action)){let next=false;await handler(req,res,()=>{next=true});if(!next)break;}
  return res;
 }
 return {call,writes,setConflict:()=>{conflict=true}};
}
test('only authenticated host can send room playback commands',async()=>{
 const f=fixture();
 assert.equal((await f.call('state',null,{action:'play',position_seconds:0})).code,401);
 assert.equal((await f.call('state',{id:2},{action:'play',position_seconds:0})).code,403);
 assert.equal(f.writes.length,0);
 assert.equal((await f.call('state',{id:1},{action:'play',position_seconds:0,provider_id:'my-server'})).code,200);
 assert.equal(f.writes.length,1);
});
test('invalid positions and stale source controls are rejected before mutation',async()=>{
 const f=fixture(),host={id:1};
 for(const position of [-1,86401,'12',null])assert.equal((await f.call('state',host,{action:'seek',position_seconds:position})).code,400);
 assert.equal((await f.call('state',host,{action:'play',position_seconds:0,provider_id:'old-source'})).code,409);
 assert.equal(f.writes.length,0);
});
test('routine sync preserves current playing state and cannot overwrite a newer discrete control',async()=>{
 const f=fixture();f.setConflict();
 const r=await f.call('state',{id:1},{action:'sync',position_seconds:42,provider_id:'my-server'});
 assert.equal(r.code,200);assert.equal(r.value.ignored,true);
 assert.match(f.writes[0].sql,/control_version=\$8/);
 assert.match(f.writes[0].sql,/CASE WHEN \$6 IN \('sync','seek'\) THEN is_playing/);
 assert.equal(f.writes[0].args[7],8);
});
