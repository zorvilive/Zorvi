'use strict';
// Build-time adaptation of the existing staging hostname to a dedicated
// onrender.com preview. Production source and production resources are untouched.
const fs=require('node:fs'),path=require('node:path');
const OLD='zorvi.onrender.com';
function adapt(text,host){
 if(!/^zorvi-audit-[a-z0-9-]+\.onrender\.com$/.test(host))throw Error('A dedicated Zorvi audit staging hostname is required');
 const escaped=host.replaceAll('.','\\.');
 return text.replaceAll('zorvi\\.onrender\\.com',escaped).replaceAll(OLD,host);
}
function prepare(root,host){
 if(process.env.ZORVI_ISOLATED_STAGING!=='true')throw Error('Staging preparation is disabled on shared and production services');
 if(!/^zorvi-audit-[a-z0-9-]+\.onrender\.com$/.test(host))throw Error('Unsafe staging hostname');
 let changed=0;
 // Only website runtime files; no native packages, Roku assets, tests,
 // historical snapshots, dependencies, downloads or other binary data.
 for(const dir of [root,path.join(root,'assets')]){
   for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
     if(!entry.isFile()||/roku/i.test(entry.name)||! /\.(?:js|html|css|json)$/.test(entry.name)||/^(?:package(?:-lock)?\.json|TV_RELEASE_STATUS\.json)$/.test(entry.name))continue;
     const file=path.join(dir,entry.name),original=fs.readFileSync(file,'utf8'),updated=adapt(original,host);
     if(updated!==original){fs.writeFileSync(file,updated,'utf8');changed++;}
   }
 }
 return changed;
}
if(require.main===module){
 const host=process.env.RENDER_EXTERNAL_HOSTNAME||process.env.ZORVI_STAGING_HOST||'';
 console.log('Isolated staging runtime files adapted:',prepare(path.resolve(__dirname,'..'),host));
}
module.exports={adapt};
