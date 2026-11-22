'use strict';
// Regression tests for the actual admin authorization middleware used by Zorvi.
// These tests intentionally avoid a database connection or production credentials.
const test = require('node:test');
const assert = require('node:assert/strict');
const installLive = require('../zorvi-live-routes');
const installAdmin = require('../zorvi-admin-routes');

function makeApp() {
  const routes=[];
  const app={};
  for(const method of ['get','post','put','patch','delete'])
    app[method] = (path,...actions) => routes.push({method,path,actions});
  return {app,routes,find(method,path){
    const route=routes.find(r=>r.method===method&&r.path===path);
    assert.ok(route,`Missing route: ${method} ${path}`);
    return route;
  }};
}
function makeResponse() {
  return {statusCode:200,ended:false,headers:{},
    set(name,value){this.headers[name]=value;return this;},
    status(code){this.statusCode=code;return this;},
    json(body){this.body=body;this.ended=true;return this;},
    end(){this.ended=true;return this;},
    type(){return this;},
    send(body){this.body=body;this.ended=true;return this;}
  };
}
async function checkMiddlewares(route, user) {
  const req={user, params:{id:'01234567-89ab-4def-8123-456789abcdef'},body:{}};
  const res=makeResponse();
  let reachedHandler=true, forwardedError;
  // Verify the real registered middleware, not a reimplemented permission check.
  for(const middleware of route.actions.slice(0,-1)) {
    let nextCalled=false, nextError;
    await middleware(req,res,error=>{nextCalled=true;nextError=error;});
    if(nextError){forwardedError=nextError;reachedHandler=false;break;}
    if(res.ended || !nextCalled){reachedHandler=false;break;}
  }
  return {res,reachedHandler,forwardedError};
}
const noQuery=async()=>({rows:[],rowCount:0});
const allowUser=(req,res,next)=>req.user?next():res.status(401).json({error:'Please sign in'});
const asyncHandler=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const protectedLivePaths=[
  ['get','/api/admin/live/items'],
  ['post','/api/admin/live/items'],
  ['put','/api/admin/live/items/:id'],
  ['delete','/api/admin/live/items/:id']
];

test('Live Hub fails closed when async admin check resolves false',async()=>{
  const host=makeApp();
  installLive({app:host.app,query:noQuery,requireUser:allowUser,asyncHandler,isAdmin:async()=>false});
  for(const [method,path] of protectedLivePaths){
    const {res,reachedHandler,forwardedError}=await checkMiddlewares(host.find(method,path),{id:7,email:'member@example.test'});
    assert.equal(res.statusCode,403,`${method} ${path} must deny a signed-in non-admin`);
    assert.equal(res.ended,true);
    assert.equal(reachedHandler,false);
    assert.equal(forwardedError,undefined);
  }
});
test('Live Hub rejects unauthenticated callers before admin evaluation',async()=>{
  const host=makeApp();let adminCalls=0;
  installLive({app:host.app,query:noQuery,requireUser:allowUser,asyncHandler,isAdmin:async()=>{adminCalls++;return true;}});
  const result=await checkMiddlewares(host.find('post','/api/admin/live/items'),null);
  assert.equal(result.res.statusCode,401);
  assert.equal(adminCalls,0);
});
test('Live Hub permits only explicitly approved admins',async()=>{
  const host=makeApp();
  installLive({app:host.app,query:noQuery,requireUser:allowUser,asyncHandler,isAdmin:async u=>u.id===42});
  const result=await checkMiddlewares(host.find('post','/api/admin/live/items'),{id:42,email:'owner@example.test'});
  assert.equal(result.res.statusCode,200);
  assert.equal(result.res.ended,false);
  assert.equal(result.reachedHandler,true);
});
test('Live Hub passes database authorization errors to Express (no allow)',async()=>{
  const host=makeApp();
  installLive({app:host.app,query:noQuery,requireUser:allowUser,asyncHandler,isAdmin:async()=>{throw Error('db down');}});
  const result=await checkMiddlewares(host.find('delete','/api/admin/live/items/:id'),{id:18});
  assert.equal(result.reachedHandler,false);
  assert.match(result.forwardedError?.message||'',/db down/);
});

test('Granted admins can read protected directories but cannot change roles or delete accounts',async()=>{
  const oldEmail=process.env.ZORVI_ADMIN_EMAIL,oldId=process.env.ZORVI_ADMIN_USER_ID;
  process.env.ZORVI_ADMIN_EMAIL='owner@example.test';
  process.env.ZORVI_ADMIN_USER_ID='42';
  try {
    const host=makeApp();
    const query=async(sql,params)=>({rows:[],rowCount:sql.includes('SELECT 1 FROM zorvi_admin_grants')&&params?.[0]===9?1:0});
    installAdmin({app:host.app,query,requireUser:allowUser,userFromRequest:async()=>null,asyncHandler});
    const admin={id:9,email:'moderator@example.test'};
    const read=await checkMiddlewares(host.find('get','/api/admin/guests'),admin);
    assert.equal(read.reachedHandler,true);
    for(const [method,path] of [['put','/api/admin/users/:id/role'],['delete','/api/admin/users/:id'],['get','/api/admin/audit']]){
      const blocked=await checkMiddlewares(host.find(method,path),admin);
      assert.equal(blocked.res.statusCode,403);
      assert.equal(blocked.reachedHandler,false);
    }
  }finally{
    if(oldEmail===undefined)delete process.env.ZORVI_ADMIN_EMAIL;else process.env.ZORVI_ADMIN_EMAIL=oldEmail;
    if(oldId===undefined)delete process.env.ZORVI_ADMIN_USER_ID;else process.env.ZORVI_ADMIN_USER_ID=oldId;
  }
});

test('Admin Studio denies account directories to ordinary users and delegates destructive actions only to owner',async()=>{
  const oldEmail=process.env.ZORVI_ADMIN_EMAIL,oldId=process.env.ZORVI_ADMIN_USER_ID;
  process.env.ZORVI_ADMIN_EMAIL='owner@example.test';
  process.env.ZORVI_ADMIN_USER_ID='42';
  try {
    const host=makeApp();
    const query=async sql=>({rows:[],rowCount:sql.includes('SELECT 1 FROM zorvi_admin_grants')?0:0});
    installAdmin({app:host.app,query,requireUser:allowUser,userFromRequest:async()=>null,asyncHandler});
    for(const path of ['/api/admin/overview','/api/admin/users','/api/admin/guests']){
      const result=await checkMiddlewares(host.find('get',path),{id:7,email:'member@example.test'});
      assert.equal(result.res.statusCode,403,`${path} must deny regular member`);
      assert.equal(result.reachedHandler,false);
    }
    for(const [method,path] of [
      ['put','/api/admin/users/:id/role'],
      ['post','/api/admin/users/:id/signout'],
      ['delete','/api/admin/users/:id'],
      ['get','/api/admin/audit']
    ]){
      const nonOwner=await checkMiddlewares(host.find(method,path),{id:7,email:'member@example.test'});
      assert.equal(nonOwner.res.statusCode,403);
      const owner=await checkMiddlewares(host.find(method,path),{id:42,email:'owner@example.test'});
      assert.equal(owner.res.statusCode,200);
      assert.equal(owner.reachedHandler,true);
    }
    const spoofedEmail=await checkMiddlewares(host.find('get','/api/admin/guests'),{id:7,email:'owner@example.test'});
    assert.equal(spoofedEmail.res.statusCode,403,'matching owner email alone must not grant access');
    const spoofedId=await checkMiddlewares(host.find('get','/api/admin/guests'),{id:42,email:'member@example.test'});
    assert.equal(spoofedId.res.statusCode,403,'matching owner ID alone must not grant access');
  } finally {
    if(oldEmail===undefined)delete process.env.ZORVI_ADMIN_EMAIL; else process.env.ZORVI_ADMIN_EMAIL=oldEmail;
    if(oldId===undefined)delete process.env.ZORVI_ADMIN_USER_ID; else process.env.ZORVI_ADMIN_USER_ID=oldId;
  }
});

test('Regular admins cannot publish or remove announcements; only owner can',async()=>{
  const oldEmail=process.env.ZORVI_ADMIN_EMAIL,oldId=process.env.ZORVI_ADMIN_USER_ID;
  process.env.ZORVI_ADMIN_EMAIL='owner@example.test';
  process.env.ZORVI_ADMIN_USER_ID='42';
  try {
    const host=makeApp();
    const query=async(sql,params)=>({rows:[],rowCount:sql.includes('SELECT 1 FROM zorvi_admin_grants')&&params?.[0]===9?1:0});
    installAdmin({app:host.app,query,requireUser:allowUser,userFromRequest:async()=>null,asyncHandler});
    for(const verb of ['put','delete']){
      const route=host.find(verb,'/api/admin/announcement');
      const nonOwner=await checkMiddlewares(route,{id:9,email:'moderator@example.test'});
      assert.equal(nonOwner.res.statusCode,403,'A regular admin must not be able to '+verb+' announcements');
      assert.equal(nonOwner.reachedHandler,false);
      const owner=await checkMiddlewares(route,{id:42,email:'owner@example.test'});
      assert.equal(owner.res.statusCode,200);
      assert.equal(owner.reachedHandler,true);
    }
  } finally {
    if(oldEmail===undefined)delete process.env.ZORVI_ADMIN_EMAIL;else process.env.ZORVI_ADMIN_EMAIL=oldEmail;
    if(oldId===undefined)delete process.env.ZORVI_ADMIN_USER_ID;else process.env.ZORVI_ADMIN_USER_ID=oldId;
  }
});
