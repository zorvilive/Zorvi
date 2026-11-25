'use strict';
// Only confirmed playback and explicit failures are evidence. Unknown embeds
// are neither successes nor failures. No active third-party probing.
const DEVICES=new Set(['web','mobile','fire_tv']);
const TTL=60000,MAX_AGE=5*TTL;
function scoreRows(rows){
 const result={};
 for(const row of rows||[]){
  const device=String(row.device),provider=String(row.provider);
  if(!DEVICES.has(device)||!/^[a-z0-9-]{1,24}$/.test(provider))continue;
  const starts=Math.max(0,Number(row.starts)||0),failures=Math.max(0,Number(row.failures)||0),total=starts+failures;
  // Conservative sample threshold and Bayesian shrinkage avoid reacting to a
  // handful of reports. Unconfirmed iframe loads are deliberately excluded.
  if(total<8)continue;
  const reliability=(starts+4)/(total+8);
  const score=Math.round((reliability-.5)*40);
  (result[device]||={})[provider]={score,confirmed:starts,failed:failures};
 }
 return result;
}
function createHealthPreview(query,clock=Date.now){
 let snapshot=null,pending=null,lastStarted=-Infinity;
 function refresh(){
  if(pending||clock()-lastStarted<TTL)return;
  lastStarted=clock();
  pending=Promise.resolve().then(()=>query(`WITH recent AS (
    SELECT provider,device,attempt_id,event
    FROM zorvi_playback_events
    WHERE at_ms >= $1 AND event IN ('confirmed_start','provider_error')
    ORDER BY at_ms DESC LIMIT 12000
  ), attempts AS (
    SELECT provider,device,attempt_id,
      BOOL_OR(event='confirmed_start') AS started,
      BOOL_OR(event='provider_error') AS failed
    FROM recent GROUP BY provider,device,attempt_id
  )
  SELECT provider,device,COUNT(*) FILTER (WHERE started AND NOT failed)::integer AS starts,
    COUNT(*) FILTER (WHERE failed)::integer AS failures
  FROM attempts GROUP BY provider,device`,[clock()-7*86400000]))
  .then(r=>{snapshot={at:clock(),scores:scoreRows(r.rows)}})
  .catch(()=>{}).finally(()=>{pending=null});
 }
 return {read(device){
   refresh();
   if(!DEVICES.has(device)||!snapshot||clock()-snapshot.at>MAX_AGE)return {};
   return Object.fromEntries(Object.entries(snapshot.scores[device]||{}).map(([provider,value])=>[provider,value.score]));
 },snapshot(){refresh();return snapshot&&clock()-snapshot.at<=MAX_AGE?snapshot:null},whenReady:()=>pending||Promise.resolve()};
}
module.exports={createHealthPreview,scoreRows};
