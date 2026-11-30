'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');

const hosts=['zorvi.onrender.com','zorvi.live','www.zorvi.live'];
for(const host of hosts){
 test(`public hostname ${host} serves readiness and database-backed health checks`,async()=>{
  const options={headers:{Accept:'application/json'},signal:AbortSignal.timeout(15000),redirect:'follow'};
  const ready=await fetch(`https://${host}/healthz`,options);
  assert.equal(ready.status,200,`${host}/healthz returned HTTP ${ready.status}`);
  const readyBody=await ready.json();assert.equal(readyBody.status,'ready');
  const health=await fetch(`https://${host}/api/health`,{...options,signal:AbortSignal.timeout(15000)});
  assert.equal(health.status,200,`${host}/api/health returned HTTP ${health.status}`);
  const body=await health.json();
  assert.equal(body.status,'online');assert.equal(body.application,'Zorvi');assert.equal(body.database,'connected');
  // Expose provider state in CI logs without printing URLs, secrets or user data.
  if(body.sports_schedule)console.log(`[host-smoke] ${host} sports schedule: ${JSON.stringify(body.sports_schedule)}`);
  if(Array.isArray(body.live_tv))console.log(`[host-smoke] ${host} live TV: ${JSON.stringify(body.live_tv.map(x=>({country:x.country,state:x.state,listed:x.listed,without_source:x.without_source,stale:x.stale}))) }`);
 });
}
