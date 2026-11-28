'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {adapt}=require('../scripts/prepare-audit-staging.cjs');
test('isolated staging host adaptation preserves production domains and handles escaped regex',()=>{
 const host='zorvi-audit-stage.onrender.com';
 assert.equal(adapt("['zorvi.onrender.com','zorvi.live']",host),"['zorvi-audit-stage.onrender.com','zorvi.live']");
 assert.equal(adapt('zorvi\\.onrender\\.com',host),'zorvi-audit-stage\\.onrender\\.com');
 assert.throws(()=>adapt('x','zorvi.live'));assert.throws(()=>adapt('x','zorvi.onrender.com'));
});
test('staging blueprint uses a distinct database and disables automatic deployment',()=>{
 const yaml=fs.readFileSync(path.join(__dirname,'..','render.staging.yaml'),'utf8');
 assert.match(yaml,/name: zorvi-audit-stage-db/);assert.match(yaml,/databaseName: zorvi_audit_stage/);
 assert.match(yaml,/autoDeployTrigger: "off"/);assert.match(yaml,/healthCheckPath: \/healthz/);
 assert.doesNotMatch(yaml,/name: zorvi-db(?:\s|$)/);
});
