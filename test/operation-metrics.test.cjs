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

test('TV diagnostics are read-only and timing instrumentation avoids request data',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const server=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
 const tv=fs.readFileSync(path.join(__dirname,'..','zorvi-tv-device-auth.js'),'utf8');
 const pairing=fs.readFileSync(path.join(__dirname,'..','assets','zorvi-tv-pairing-live.js'),'utf8');
 const compose=fs.readFileSync(path.join(__dirname,'..','docker-compose.staging.yml'),'utf8');
 assert.match(server,/observeTiming\('auth_session_check'/);
 assert.match(server,/operation_timings:operationMetrics\.snapshot\(\)/);
 assert.match(server,/\/api\/admin\/tv-pairing-diagnostics/);
 assert.match(server,/EXPLAIN \(FORMAT JSON\)/);
 assert.match(server,/pg_stat_user_tables/);
 assert.doesNotMatch(server,/EXPLAIN ANALYZE/i);
 for(const operation of ['tv_code_creation','db_tv_pairing_cleanup','db_tv_pairing_insert','db_tv_pairing_poll_lookup','db_tv_pairing_approve'])
  assert(tv.includes(operation)||server.includes(operation),'Missing timing label '+operation);
 assert.match(server,/event:'api_client_abort',group,duration_ms:Math\.round\(ms\)/);\n assert.match(server,/key='abort:'\+group/);\n assert.match(server,/postgres_idle_client_error/);
 assert.match(server,/transientDatabaseCodes\.has\(code\)/);
 assert.match(server,/Retry-After','2'/);
 assert.doesNotMatch(server,/console\.(?:log|warn|error)\([^\n]*(?:req\.body|password|token_hash|deviceSecret)/i);
 assert.ok(pairing.includes(String.raw`const stagingHost=/^zorvi-audit-[a-z0-9-]+\.onrender\.com$/`));
 assert.ok(pairing.includes("['localhost','127.0.0.1'].includes(location.hostname)"));
 assert.match(compose,/POSTGRES_DB: zorvi_staging/);
 assert.match(compose,/PUBLIC_ORIGIN: http:\/\/localhost:4173/);
 assert.match(compose,/ZORVI_ISOLATED_STAGING: "true"/);
 assert.doesNotMatch(compose,/zorvi\.live|zorvi\.onrender\.com|DATABASE_URL.*production/i);

});
