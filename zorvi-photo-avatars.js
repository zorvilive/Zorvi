'use strict';
const {photoId}=require('./assets/zorvi-avatar-catalog');
const {createMetadataCache}=require('./zorvi-metadata-cache');
const collections={
 movies:[
  ['Avengers: Infinity War',299536],['The Dark Knight',155],['Star Wars',11],['Harry Potter and the Deathly Hallows: Part 2',12445],['The Matrix',603],['Pirates of the Caribbean',22]
 ],
 television:[
  ['Stranger Things',2993],['Game of Thrones',82],['Breaking Bad',169],['The Walking Dead',73],['The Office',526]
 ],
 anime:[
  ['Naruto',20],['One Piece',21],['Dragon Ball',223],['Attack on Titan',16498],['Demon Slayer',38000],['Jujutsu Kaisen',40748]
 ]
};
const cache=createMetadataCache({maxEntries:24,maxBytes:1024*1024,maxEntryBytes:128*1024,maxPending:24});
const policy={ttl:6*3600000,stale:24*3600000};
const safeText=(v)=>typeof v==='string'?v.trim().slice(0,100):'';
function item(source,url,name,subtitle){
 const id=photoId(source,url),label=safeText(name);
 return id&&label?{id,name:label,subtitle:safeText(subtitle)}:null;
}
function pick(rows){const seen=new Set();return rows.filter(row=>row&&!seen.has(row.id)&&seen.add(row.id)).slice(0,8)}
async function json(url){
 const res=await fetch(url,{signal:AbortSignal.timeout(8000),redirect:'error',headers:{Accept:'application/json'}});
 if(!res.ok)throw Object.assign(Error('Avatar source unavailable'),{status:res.status});
 return res.json();
}
async function buildGroup(type,name,id,tmdb,read=json){
 if(type==='movies'){
   const data=await tmdb('/movie/'+id,{append_to_response:'credits',language:'en-US'});
   return {name,items:pick((data.credits?.cast||[]).map(c=>item('tmdb',typeof c.profile_path==='string'?'https://image.tmdb.org/t/p/w185'+c.profile_path:'',c.character,c.name)))};
 }
 if(type==='television'){
   const data=await read('https://api.tvmaze.com/shows/'+id+'?embed=cast');
   if(String(data.name).toLowerCase()!==name.toLowerCase())return {name,items:[]};
   return {name,items:pick((data._embedded?.cast||[]).map(c=>item('maze',c.character?.image?.medium||c.character?.image?.original,c.character?.name,c.person?.name)))};
 }
 const data=await read('https://api.jikan.moe/v4/anime/'+id+'/characters');
 return {name,items:pick((data.data||[]).slice().sort((a,b)=>(b.role==='Main')-(a.role==='Main')||(b.favorites||0)-(a.favorites||0)).map(c=>item('mal',c.character?.images?.jpg?.image_url,c.character?.name,name)))};
}
module.exports=function installPhotoAvatars(app,tmdb,limit){
 app.get('/api/viewing-profiles/avatar-gallery',limit('avatar-gallery',40,60000),async(req,res)=>{
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').split(':')[0].toLowerCase()))return res.status(404).end();
  const category=req.query.category;
  if(typeof category!=='string'||!Object.hasOwn(collections,category))return res.status(400).json({error:'Unknown avatar collection'});
  const groups=[];
  // Sequential batches avoid overwhelming upstream services; per-title results are cached.
  const titles=collections[category];
  for(let i=0;i<titles.length;i+=2){
   const batch=await Promise.allSettled(titles.slice(i,i+2).map(([name,id])=>cache.get(category+':'+id,async()=>{
    const group=await buildGroup(category,name,id,tmdb);
    if(!group.items.length)throw Error('No character images available');
    return group;
   },policy)));
   for(const result of batch)if(result.status==='fulfilled')groups.push(result.value);
   if(category==='anime'&&i+2<titles.length)await new Promise(resolve=>setTimeout(resolve,1100));
  }
  res.set('Cache-Control','private, no-store').json({groups});
 });
};
module.exports.buildGroup=buildGroup;
