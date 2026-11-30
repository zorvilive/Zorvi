'use strict';

// Bounded, low-cardinality operation timings. Never records SQL text, values,
// request paths, IPs, account IDs, tokens, or provider response content.
function createOperationMetrics({clock=()=>performance.now(),wallClock=()=>Date.now(),logger=console}={}) {
  const buckets=new Map();
  const validName=/^[a-z][a-z0-9_]{0,47}$/;
  function record(name,durationMs,error) {
    const operation=validName.test(String(name))?String(name):'other';
    const minute=Math.floor(wallClock()/60000);
    for(const key of buckets.keys())if(key<minute-14)buckets.delete(key);
    let bucket=buckets.get(minute);
    if(!bucket){bucket=new Map();buckets.set(minute,bucket);}
    let row=bucket.get(operation);
    if(!row){row={count:0,errors:0,slow:0,totalMs:0,maxMs:0};bucket.set(operation,row);}
    const ms=Math.max(0,Number(durationMs)||0);
    row.count++;row.totalMs+=ms;row.maxMs=Math.max(row.maxMs,ms);
    if(error)row.errors++;
    if(ms>=500)row.slow++;
    if(logger&&(error||ms>=1000)){
      const code=typeof error?.code==='string'&&/^[A-Z0-9_]{1,32}$/.test(error.code)?error.code:undefined;
      logger.warn(JSON.stringify({level:'warn',event:'operation_timing',operation,duration_ms:Math.round(ms),outcome:error?'error':'ok',...(code?{code}:{})}));
    }
  }
  async function observe(name,work) {
    const started=clock();let error;
    try{return await work();}
    catch(err){error=err;throw err;}
    finally{record(name,clock()-started,error);}
  }
  function snapshot() {
    const since=Math.floor(wallClock()/60000)-14,summary={};
    for(const [minute,bucket] of buckets)if(minute>=since)for(const [name,row] of bucket){
      const total=summary[name]||=( {count:0,errors:0,slow:0,total_ms:0,max_ms:0} );
      total.count+=row.count;total.errors+=row.errors;total.slow+=row.slow;
      total.total_ms+=row.totalMs;total.max_ms=Math.max(total.max_ms,row.maxMs);
    }
    for(const row of Object.values(summary)){row.avg_ms=row.count?Math.round(row.total_ms/row.count):0;row.total_ms=Math.round(row.total_ms);delete row.total_ms;}
    return {window_minutes:15,operations:summary};
  }
  return Object.freeze({observe,snapshot});
}
module.exports={createOperationMetrics};
