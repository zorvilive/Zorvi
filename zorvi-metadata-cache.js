'use strict';
// Bounded, process-local cache for public metadata only. Never store account,
// viewing history, payment data, auth tokens, or provider playback URLs here.
const MINUTE=60000;
function metadataPolicy(endpoint){
  if(/^\/(movie|tv)\/\d+\/watch\/providers$/.test(endpoint))return {ttl:15*MINUTE,stale:0};
  if(/^\/search\/(multi|movie|tv|keyword|person)$/.test(endpoint))return {ttl:5*MINUTE,stale:30*MINUTE};
  if(/^\/(movie|tv)\/\d+(?:\/season\/\d+(?:\/episode\/\d+)?)?$/.test(endpoint))return {ttl:30*MINUTE,stale:24*60*MINUTE};
  if(/^\/(movie|tv)\/\d+\/(similar|recommendations)$/.test(endpoint))return {ttl:30*MINUTE,stale:6*60*MINUTE};
  if(/^\/(genre\/(movie|tv)\/list|configuration\/languages|configuration\/countries)$/.test(endpoint))return {ttl:24*60*MINUTE,stale:24*60*MINUTE};
  if(/^\/(discover|trending)\//.test(endpoint)||/^\/(movie|tv)\/(popular|top_rated|upcoming|now_playing|airing_today|on_the_air)$/.test(endpoint))return {ttl:5*MINUTE,stale:60*MINUTE};
  return null;
}
function metadataKey(endpoint,params){
  const pairs=[...params.entries()].filter(([k])=>k!=='api_key').sort(([a],[b])=>a.localeCompare(b));
  return JSON.stringify([endpoint,pairs]);
}
function transient(error){
  const status=Number(error?.status)||0;
  return !status||status===429||status>=500;
}
function createMetadataCache({maxEntries=400,maxBytes=24*1024*1024,maxEntryBytes=1024*1024,maxPending=64,now=Date.now}={}){
  const entries=new Map(),pending=new Map();
  let bytes=0,nextSweep=0;
  const stats={hits:0,misses:0,coalesced:0,staleHits:0,evictions:0,bypasses:0};
  const remove=key=>{const old=entries.get(key);if(old){bytes-=old.bytes;entries.delete(key);}};
  // Drop only entries beyond their full stale fallback lifetime.
  function pruneExpired(time=now()){
    if(time<nextSweep)return;
    nextSweep=time+MINUTE;
    for(const [key,entry] of entries)if(time>=entry.staleUntil&&!pending.has(key))remove(key);
  }
  function touch(key,value){entries.delete(key);entries.set(key,value);}
  function save(key,body,policy){
    const size=2*(key.length+body.length)+256;
    remove(key);
    if(size>maxEntryBytes||size>maxBytes)return;
    const time=now();
    const entry={body,bytes:size,expires:time+policy.ttl,staleUntil:time+policy.ttl+policy.stale,retryAfter:0};
    entries.set(key,entry);bytes+=size;
    while(entries.size>maxEntries||bytes>maxBytes){
      remove(entries.keys().next().value);stats.evictions++;
    }
  }
  async function get(key,load,policy){
    if(!policy||key.length>1800){stats.bypasses++;return load();}
    const time=now();pruneExpired(time);let entry=entries.get(key);
    if(entry&&time>=entry.staleUntil){remove(key);entry=null;}
    if(entry&&time<entry.expires){stats.hits++;touch(key,entry);return JSON.parse(entry.body);}
    if(entry&&time<entry.retryAfter){stats.staleHits++;touch(key,entry);return JSON.parse(entry.body);}
    if(pending.has(key)){stats.coalesced++;return JSON.parse(await pending.get(key));}
    if(pending.size>=maxPending){stats.bypasses++;return load();}
    stats.misses++;
    const request=Promise.resolve().then(load).then(value=>{
      const body=JSON.stringify(value);
      if(typeof body!=='string')throw new Error('Invalid metadata response');
      save(key,body,policy);return body;
    }).catch(error=>{
      // Only transient upstream errors can use a still-valid last-good response.
      if(entry&&transient(error)&&now()<entry.staleUntil){
        entry.retryAfter=Math.min(entry.staleUntil,now()+15000);
        if(entries.get(key)===entry)touch(key,entry);
        stats.staleHits++;return entry.body;
      }
      if(!transient(error))remove(key);
      throw error;
    }).finally(()=>pending.delete(key));
    pending.set(key,request);
    return JSON.parse(await request);
  }
  return {get,pruneExpired,snapshot:()=>({...stats,entries:entries.size,bytes,pending:pending.size})};
}
module.exports={createMetadataCache,metadataPolicy,metadataKey};
