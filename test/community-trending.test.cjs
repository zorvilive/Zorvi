'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const install=require('../zorvi-trending-community');
test('community ranking uses verified aggregate activity, strips private data and coalesces requests',async()=>{
 let handler,calls=0,sql;
 install({app:{get:(p,h)=>handler=h},query:async(q)=>{calls++;sql=q;return {rows:[{media_type:'movie',media_id:42,user_id:5},{media_type:'tv',media_id:6}]}},tmdb:async(p)=>p.endsWith('/42')?{title:'Example',poster_path:'/poster.jpg',user_id:9,genres:[]}:{name:'Adult',adult:true,poster_path:'/poster.jpg'},asyncHandler:f=>f});
 const invoke=async(host='zorvi.onrender.com')=>{const res={code:200,set(){return this},status(c){this.code=c;return this},json(v){this.body=v;return this}};await handler({get:()=>host},res);return res};
 const responses=await Promise.all([invoke(),invoke()]);
 assert.equal(calls,1);assert.match(sql,/verified_progress_live/);assert.match(sql,/HAVING COUNT\(DISTINCT/);
 assert.equal(responses[0].body.results.length,1);assert.equal(responses[0].body.results[0].id,42);assert.equal(responses[0].body.results[0].user_id,undefined);
 assert.equal((await invoke('zorvi.live')).code,200);
 assert.equal((await invoke('unrelated.example')).code,404);
});
