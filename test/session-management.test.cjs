'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const install=require('../zorvi-session-management');
function fixture(isolated=true){
 const routes={},calls=[];
 const app={get:(p,...handlers)=>routes[p]=handlers,post:(p,...handlers)=>routes[p]=handlers};
 install({app,isolated:()=>isolated,query:async(sql,args)=>{calls.push({sql,args});return {rows:[{other_sessions:2}],rowCount:2}},requireUser:(req,res,next)=>req.user?next():res.status(401).json({error:'Sign in'}),asyncHandler:fn=>fn,getToken:req=>req.token,digest:t=>'hashed-'+t,limit:(req,res,next)=>next()});
 async function call(path,{host='zorvi.onrender.com',user={id:17},token='current'}={}){
  const req={get:()=>host,user,token},res={code:200,body:null,set(){return this},status(c){this.code=c;return this},json(b){this.body=b;return this}};
  for(const fn of routes[path]){let next=false;await fn(req,res,()=>{next=true});if(!next)break}return res;
 }
 return {call,calls};
}
test('session list is scoped to account and never exposes hashes',async()=>{const f=fixture(),r=await f.call('/api/auth/sessions');assert.deepEqual(r.body,{other_sessions:2,current_session:true,revocation_enabled:true});assert.equal(f.calls[0].args[0],17);assert.equal(f.calls[0].args[2],'hashed-current')});
test('revoke others preserves current session and cannot target another account',async()=>{const f=fixture(),r=await f.call('/api/auth/sessions/revoke-others');assert.equal(r.body.revoked,2);assert.match(f.calls[0].sql,/user_id=\$1 AND token_hash<>\$2/);assert.deepEqual(f.calls[0].args,[17,'hashed-current'])});
test('session endpoints fail closed for unrelated hosts and unsigned-in requests',async()=>{const f=fixture();for(const path of ['/api/auth/sessions','/api/auth/sessions/revoke-others']){assert.equal((await f.call(path,{host:'unrelated.example'})).code,404);assert.equal((await f.call(path,{user:null})).code,401);assert.equal((await f.call(path,{token:null})).code,401)}assert.equal(f.calls.length,0)});

test('shared staging database prevents session revocation',async()=>{const f=fixture(false);assert.equal((await f.call('/api/auth/sessions/revoke-others')).code,409);assert.equal(f.calls.length,0)});

test('production member can revoke only their own other sessions',async()=>{const f=fixture(false);const r=await f.call('/api/auth/sessions/revoke-others',{host:'zorvi.live'});assert.equal(r.code,200);assert.deepEqual(f.calls[0].args,[17,'hashed-current'])});
