'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {transformSync}=require('esbuild');

// Compile the fixed list of TV scripts once per release. Older Fire OS
// WebViews reject a whole script if it contains even one unsupported token.
module.exports=function installFireWebview(app){
  const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
  const page=read('zorvi-tv.html');
  const scripts=new Map();
  const html=page.replace(/<script src="\/assets\/([\w-]+\.js)(?:\?[^"]*)?"( defer)?><\/script>/g,(_,file)=>{
    // These are classic scripts, not independent modules. In particular,
    // zorvi-tv.js defines currentDetail/currentSeason/currentEpisode for
    // zorvi-player.js and zorvi-progress.js. Do not wrap them in IIFEs or
    // rename shared identifiers across separately transformed files.
    const {code}=transformSync(read('assets/'+file),{
      target:'chrome64',
      minifyWhitespace:true,
      minifySyntax:true,
      minifyIdentifiers:false,
      legalComments:'inline',
      sourcefile:file
    });
    const digest=createHash('sha256').update(code).digest('hex').slice(0,16);
    const url='/tv-assets/'+digest+'/'+file;
    scripts.set(url,code);
    // Keep document order while allowing the startup UI to paint first.
    return '<script defer src="'+url+'"></script>';
  });
  app.get('/tv-assets/:version/:file',(req,res)=>{
    const code=scripts.get(req.path);
    if(!code)return res.sendStatus(404);
    res.type('application/javascript').set('Cache-Control','public, max-age=86400, immutable').send(code);
  });
  return html.replace('<head>','<head><script>'+read('assets/zorvi-fire-compat.js')+'</script>');
};
