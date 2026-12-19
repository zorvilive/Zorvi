'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createScheduleRecovery}=require('../zorvi-cinevid-events');
test('independent schedule recovery strips playback and stale scores; coalesces concurrent requests',async()=>{
 let now=Date.parse('2026-11-28T01:00:00Z'),calls=0;
 const primary=async()=>({events:[],unavailable:true,retryAfter:60});
 const backup=async()=>{calls++;return {updatedAt:new Date(now).toISOString(),events:[
 {id:'a',title:'A vs B',sport:'Football',status:'scheduled',start:new Date(now+600000).toISOString(),video:true,home:{name:'A',score:'5'},embed:'https://example.test/'},
 {id:'b',title:'Live',sport:'Football',status:'live',start:new Date(now-60000).toISOString()},
 {id:'c',title:'Expired',sport:'Football',status:'scheduled',start:new Date(now-60000).toISOString()}]}};
 const get=createScheduleRecovery(primary,backup,()=>now);
 const results=await Promise.all(Array.from({length:10},()=>get()));
 assert.equal(calls,1);assert.ok(results.every(r=>r.fallback&&!r.unavailable&&r.events.length===1));
 assert.equal(results[0].events[0].video,false);assert.equal(results[0].events[0].embed,undefined);assert.equal(results[0].events[0].home.score,undefined);
 await get();assert.equal(calls,1);
});
test('fallback outage is throttled and never reports a healthy empty schedule',async()=>{
 let now=100000,calls=0;
 const get=createScheduleRecovery(async()=>({unavailable:true,events:[]}),async()=>{calls++;throw Error('offline')},()=>now);
 for(let i=0;i<5;i++)assert.equal((await get()).unavailable,true);
 assert.equal(calls,1);now+=60001;await get();assert.equal(calls,2);
});
test('primary recovery takes precedence',async()=>{
 const get=createScheduleRecovery(async()=>({unavailable:false,events:[{id:'primary'}]}),async()=>{throw Error('must not run')});
 assert.equal((await get()).events[0].id,'primary');
});

test('secondary sports feed expires stale data and strips scores, live status and stream mappings',()=>{
 const {staleSchedule}=require('../zorvi-sports-routes');
 const now=Date.parse('2026-11-28T12:00:00Z');
 const data={updatedAt:new Date(now-60000).toISOString(),events:[{id:'future',status:'scheduled',start:new Date(now+60000).toISOString(),video:true,home:{name:'A',score:'2'}},{id:'live',status:'live',start:new Date(now-1000).toISOString()},{id:'past',status:'scheduled',start:new Date(now-1000).toISOString()}],streamsById:new Map([['future',{url:'https://example.test/video'}]])};
 const stale=staleSchedule(data,now);assert.equal(stale.stale,true);assert.equal(stale.partial,true);
 assert.deepEqual(stale.events.map(e=>e.id),['future']);assert.equal(stale.events[0].video,false);assert.equal(stale.events[0].home.score,undefined);assert.equal(stale.streamsById.size,0);
 assert.equal(staleSchedule(data,now+16*60000),null);
 assert.equal(staleSchedule(null,now),null);
});

test('scoreboards use league defaults, share one fetch per league and keep the UFC horizon',async t=>{
 const routes=new Map(),calls=[];
 const app={get(paths,...handlers){for(const p of [paths].flat())routes.set(p,handlers.at(-1));}};
 t.mock.method(global,'fetch',async url=>{
  calls.push(url);
  assert.match(url,/^https:\/\/site\.api\.espn\.com\//);
  return {ok:true,json:async()=>({events:[{id:'101',date:new Date().toISOString(),name:'Match',status:{type:{state:'in'}}}]})};
 });
 const schedule=require('../zorvi-sports-routes')(app);
 const [a,b]=await Promise.all([schedule.readSchedule(),schedule.readSchedule()]);
 assert.ok(a.events.length>5);assert.equal(a.events.length,b.events.length);
 assert.equal(new Set(calls).size,calls.length);
 for(const url of calls)assert.equal(url.includes('?dates='),url.includes('/mma/ufc/'));
 assert.equal(routes.get('/api/sports/events'),routes.get('/api/sports/cinevid/events'));
 assert.equal(schedule.healthSnapshot().state,'fresh');
});
