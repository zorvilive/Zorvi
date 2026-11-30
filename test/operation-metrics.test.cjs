'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createOperationMetrics}=require('../zorvi-operation-metrics');

test('operation metrics aggregate low-cardinality timings without query data',async()=>{
 let now=0,wall=900000,logged=[];
 const metrics=createOperationMetrics({clock:()=>now,wallClock:()=>wall,logger:{warn:value=>logged.push(JSON.parse(value))}});
 await metrics.observe('tv_code_creation',async()=>{now+=125;return true;});
 await assert.rejects(metrics.observe('db_tv_pairing_insert',async()=>{now+=1100;throw Object.assign(Error('private detail'),{code:'ECONNREFUSED'});}));
 const snapshot=metrics.snapshot();
 assert.deepEqual(snapshot,{window_minutes:15,operations:{
  tv_code_creation:{count:1,errors:0,slow:0,max_ms:125,avg_ms:125},
  db_tv_pairing_insert:{count:1,errors:1,slow:1,max_ms:1100,avg_ms:1100}
 }});
 assert.deepEqual(logged,[{level:'warn',event:'operation_timing',operation:'db_tv_pairing_insert',duration_ms:1100,outcome:'error',code:'ECONNREFUSED'}]);
 assert.equal(JSON.stringify(snapshot).includes('private detail'),false);
});

test('operation metrics discard buckets older than fifteen minutes',async()=>{
 let now=0,wall=0;
 const metrics=createOperationMetrics({clock:()=>now,wallClock:()=>wall,logger:null});
 await metrics.observe('auth_session_check',async()=>{now+=20;});
 wall=16*60000;
 assert.deepEqual(metrics.snapshot(),{window_minutes:15,operations:{}});
});
