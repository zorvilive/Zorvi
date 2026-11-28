'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {AsyncLocalStorage}=require('node:async_hooks');
const {createAdminMfa,base32,totp,matchedStep,seal,open}=require('../zorvi-admin-mfa');
test('RFC 6238 SHA1 example, six-digit output and replay rejection',()=>{
 const secret=Buffer.from('12345678901234567890');
 assert.equal(base32(secret),'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
 assert.equal(totp(secret,1),'287082');
 assert.equal(matchedStep(secret,'287082',59000),1);
 assert.equal(matchedStep(secret,'287082',59000,1),null);
 assert.equal(matchedStep(secret,'287082',150000),null);
 assert.equal(matchedStep(secret,'bad',59000),null);
});
test('MFA key encryption is randomized and bound to the account',()=>{
 const secret=crypto.randomBytes(20),key=crypto.randomBytes(32);
 const blob=seal(secret,key,12);
 assert.notEqual(blob,seal(secret,key,12));
 assert.deepEqual(open(blob,key,12),secret);
 assert.throws(()=>open(blob,key,13));
 assert.throws(()=>open(blob,crypto.randomBytes(32),12));
});
test('enrolled administrator privileges require a verified session belonging to that account',async()=>{
 const context=new AsyncLocalStorage(),calls=[];
 const mfa=createAdminMfa({isolated:true,keyHex:'ab'.repeat(32),requestContext:context,getToken:req=>req.token,digest:t=>'hash-'+t,query:async(sql,args)=>{
   calls.push({sql,args});if(sql.includes('SELECT enabled'))return {rows:[{enabled:args[0]===7}]};
   return {rowCount:args[0]==='hash-verified'&&args[1]===7?1:0};
 }});
 assert.equal(await mfa.allowed({id:8}),true);
 assert.equal(await mfa.allowed({id:7}),false);
 assert.equal(await context.run({token:'other'},()=>mfa.allowed({id:7})),false);
 assert.equal(await context.run({token:'verified'},()=>mfa.allowed({id:7})),true);
 assert.ok(calls.some(x=>x.sql.includes('expires_at>$3')));
});
test('missing encryption key cannot silently disable existing isolated MFA enrollment',async()=>{
 const mfa=createAdminMfa({isolated:true,keyHex:'',query:async(sql)=>({rowCount:sql.startsWith('SELECT')?1:0}),requestContext:new AsyncLocalStorage()});
 await assert.rejects(mfa.initialize(),/key is required/);
});
test('nonisolated service does not activate staged MFA',async()=>{
 const mfa=createAdminMfa({isolated:false,keyHex:'ab'.repeat(32),query:async()=>{throw Error('must not query')}});
 await mfa.initialize();assert.equal(await mfa.allowed({id:1}),true);assert.equal(mfa.configured,false);
});

test('production MFA requires explicit opt-in and a valid encryption key',async()=>{
 assert.throws(()=>createAdminMfa({isolated:false,productionEnabled:true,keyHex:''}),/encryption key/);
 const context=new AsyncLocalStorage();
 const mfa=createAdminMfa({isolated:false,productionEnabled:true,keyHex:'ab'.repeat(32),requestContext:context,getToken:req=>req.token,digest:t=>t,query:async(sql,args)=>sql.includes('SELECT enabled')?{rows:[{enabled:true}]}:{rowCount:args?.[0]==='verified'?1:0}});
 await mfa.initialize();
 assert.equal(mfa.configured,true);
 assert.equal(await mfa.allowed({id:1}),false);
 assert.equal(await context.run({token:'verified'},()=>mfa.allowed({id:1})),true);
});
