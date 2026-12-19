'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createMetadataCache,metadataPolicy,metadataKey}=require('../zorvi-metadata-cache');
const policy={ttl:100,stale:1000};
const statusError=status=>Object.assign(new Error('Upstream failure'),{status});
test('warm metadata and concurrent cold requests share one upstream call; results are isolated',async()=>{
  let calls=0;
  const cache=createMetadataCache();
  const load=async()=>{calls++;return {results:[{id:1}]};};
  const [first,second]=await Promise.all([cache.get('movie',load,policy),cache.get('movie',load,policy)]);
  first.results[0].id=999;
  assert.equal(second.results[0].id,1);
  assert.equal((await cache.get('movie',load,policy)).results[0].id,1);
  assert.equal(calls,1);
  assert.equal(cache.snapshot().coalesced,1);
  assert.equal(cache.snapshot().hits,1);
});
test('expired entries refresh, transient errors retain last good result, cooldown and stale limit apply',async()=>{
  let clock=0,calls=0;
  const cache=createMetadataCache({now:()=>clock});
  await cache.get('k',async()=>({version:1}),policy);
  clock=101;
  assert.equal((await cache.get('k',async()=>({version:2}),policy)).version,2);
  clock=202;
  const fail=async()=>{calls++;throw statusError(503);};
  assert.equal((await cache.get('k',fail,policy)).version,2);
  assert.equal((await cache.get('k',fail,policy)).version,2);
  assert.equal(calls,1);
  clock=1202;
  await assert.rejects(cache.get('k',fail,policy));
  assert.equal(cache.snapshot().pending,0);
});
test('404 is never replaced with stale metadata and failed requests can recover',async()=>{
  let clock=0;
  const cache=createMetadataCache({now:()=>clock});
  await cache.get('k',async()=>({id:1}),policy);
  clock=101;
  await assert.rejects(cache.get('k',async()=>{throw statusError(404)},policy));
  assert.equal(cache.snapshot().entries,0);
  assert.equal((await cache.get('k',async()=>({id:2}),policy)).id,2);
});
test('cache keys isolate locales, search terms, pagination and filters without credentials',()=>{
  const key=(endpoint,pairs)=>metadataKey(endpoint,{entries:()=>pairs});
  const a=[['language','en-US'],['page','1'],['query','Batman'],['api_key','secret']];
  assert.equal(key('/search/multi',a),key('/search/multi',[...a].reverse()));
  assert.notEqual(key('/search/multi',a),key('/search/multi',a.map(([k,v])=>[k,k==='language'?'fr-FR':v])));
  assert.notEqual(key('/search/multi',a),key('/search/multi',a.map(([k,v])=>[k,k==='page'?'2':v])));
  assert.notEqual(key('/search/multi',a),key('/search/multi',a.map(([k,v])=>[k,k==='query'?'Superman':v])));
  assert.ok(!key('/search/multi',a).includes('secret'));
});
test('entry count, byte budget, oversized entry and pending request limits are enforced',async()=>{
  const cache=createMetadataCache({maxEntries:2,maxBytes:1000,maxEntryBytes:500,maxPending:1});
  for(const key of ['a','b','c'])await cache.get(key,async()=>({value:key}),policy);
  assert.equal(cache.snapshot().entries,2);
  await cache.get('large',async()=>({value:'x'.repeat(1000)}),policy);
  assert.equal(cache.snapshot().entries,2);
  assert.ok(cache.snapshot().bytes<=1000);
  let release;
  const pending=cache.get('slow',()=>new Promise(resolve=>{release=resolve}),policy);
  await Promise.resolve();
  await cache.get('overflow',async()=>({value:2}),policy);
  assert.equal(cache.snapshot().pending,1);
  release({value:1});await pending;
  assert.equal(cache.snapshot().pending,0);
  assert.equal(cache.snapshot().bypasses,1);
});
test('only approved public metadata endpoints are eligible',()=>{
  for(const p of ['/movie/123','/tv/123/season/2','/search/multi','/discover/movie','/trending/all/week','/movie/popular'])assert.ok(metadataPolicy(p));
  for(const p of ['/api/auth/me','/api/progress','/api/watchlist','/api/payments','/api/party/1','/movie/123/playback'])assert.equal(metadataPolicy(p),null);
});

test('idle cleanup frees only fully expired metadata, preserving fallback and active entries',async()=>{
 let clock=0;
 const cache=createMetadataCache({now:()=>clock});
 await cache.get('expired',async()=>({id:1}),{ttl:1000,stale:1000});
 await cache.get('fallback',async()=>({id:2}),{ttl:1000,stale:120000});
 await cache.get('fresh',async()=>({id:3}),{ttl:120000,stale:0});
 const before=cache.snapshot().bytes;
 clock=60000;cache.pruneExpired();
 assert.equal(cache.snapshot().entries,2);
 assert.ok(cache.snapshot().bytes<before);
 assert.equal((await cache.get('fallback',async()=>{throw statusError(503)},{ttl:1000,stale:120000})).id,2);
 assert.equal((await cache.get('fresh',async()=>{throw Error('unexpected refresh')},{ttl:120000,stale:0})).id,3);
 assert.equal((await cache.get('expired',async()=>({id:4}),{ttl:1000,stale:1000})).id,4);
});

test('Ranked charts use page one while network discoveries rotate without repeating picks on both hosts',async()=>{
 const calls=[],routes=new Map();
 const row=(id,popularity)=>({id,name:'Netflix fixture '+id,first_air_date:'2024-01-01',poster_path:'/fixture.jpg',backdrop_path:'/wide.jpg',popularity});
 const items=Array.from({length:14},(_,i)=>row(i+500,100-i));
 const discoveryPage=2+Math.floor(Date.now()/86400000)%4;
 const upstream=async(endpoint,params={})=>{
  calls.push([endpoint,params]);
  if(endpoint==='/tv/289892')return {...row(289892,1),name:'Helluva Boss',first_air_date:'2020-01-01'};
  if(endpoint==='/discover/tv'&&['213','1024'].includes(params.with_networks)){
   return {results:params.page===1?[items[0],...items]:[items[0],row(9999,1)]};
  }
  return {results:[]};
 };
 require('../zorvi-media-routes')({get:(path,handler)=>routes.set(path,handler)},upstream,async()=>({rows:[]}));
 for(const host of ['zorvi.live','zorvi.onrender.com']){
  let body;
  const res={set(){return this},json(data){body=data;return this},status(code){throw Error('Unexpected '+code)}};
  await routes.get('/api/collections')({get:()=>host},res);
  const ranked=body.collections.find(x=>x.id==='netflix-top-picks');
  assert.deepEqual(ranked.results.map(x=>x.id),items.slice(0,10).map(x=>x.id));
  assert.equal(ranked.results.every(x=>x.media_type==='tv'),true);
  assert.match(ranked.description,/not an official Netflix chart/);
  for(const brand of ['prime','netflix']){
    assert.deepEqual(body.collections.find(x=>x.id===brand+'-top-picks').results.map(x=>x.id),items.slice(0,10).map(x=>x.id));
    assert.deepEqual(body.collections.find(x=>x.id==='network-'+brand).results.map(x=>x.id),[9999]);
  }
 }
 assert.ok(calls.some(([path,p])=>path==='/discover/tv'&&p.with_networks==='213'&&p.page===discoveryPage&&p.sort_by==='popularity.desc'));
});
