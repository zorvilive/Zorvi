'use strict';
// Community ranking uses only aggregated, verified playback activity.
// Do not return viewer identifiers, viewing history, or exact audience counts.
module.exports=function installCommunityTrending({app,query,tmdb,asyncHandler,locale=()=> 'en-US'}){
 const cache=new Map(),pending=new Map();
 app.get('/api/community-trending',asyncHandler(async(req,res)=>{
   if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').toLowerCase().split(':')[0]))return res.status(404).json({error:'Not found'});
   const key=locale(),now=Date.now();
   res.set('Cache-Control','private, no-store');
   let data=cache.get(key);
   if(data&&data.until>now)return res.json(data.value);
   if(!pending.has(key)){
     const job=(async()=>{
       const {rows}=await query(`SELECT media_type,media_id FROM zorvi_playback_events
       WHERE at_ms>$1 AND event='verified_progress_live' AND (user_id IS NOT NULL OR guest_id IS NOT NULL)
       GROUP BY media_type,media_id
       HAVING COUNT(DISTINCT CASE WHEN user_id IS NOT NULL THEN 'm:'||user_id::text ELSE 'g:'||guest_id END)>=3
       ORDER BY COUNT(DISTINCT CASE WHEN user_id IS NOT NULL THEN 'm:'||user_id::text ELSE 'g:'||guest_id END) DESC,
       MAX(at_ms) DESC LIMIT 12`,[now-7*86400000]);
       const results=[];
       for(let i=0;i<rows.length;i+=3){
         const batch=await Promise.allSettled(rows.slice(i,i+3).map(async row=>{
           const id=Number(row.media_id);
           if(!['movie','tv'].includes(row.media_type)||!Number.isSafeInteger(id)||id<1)return null;
           const title=await tmdb('/'+row.media_type+'/'+id);
           if(!title||title.adult||!title.poster_path||!(title.title||title.name))return null;
           return {id,media_type:row.media_type,title:title.title,name:title.name,poster_path:title.poster_path,
             backdrop_path:title.backdrop_path,release_date:title.release_date,first_air_date:title.first_air_date,
             vote_average:title.vote_average,vote_count:title.vote_count,genre_ids:(Array.isArray(title.genres)?title.genres:[]).map(g=>g.id),
             original_language:title.original_language,overview:title.overview};
         }));
         results.push(...batch.filter(r=>r.status==='fulfilled'&&r.value).map(r=>r.value));
       }
       const value={results,source:'Aggregated verified Zorvi viewing activity',updated_at:new Date().toISOString()};
       if(cache.size>=20)cache.delete(cache.keys().next().value);
       cache.set(key,{value,until:Date.now()+5*60000});return value;
     })().finally(()=>pending.delete(key));
     pending.set(key,job);
   }
   res.json(await pending.get(key));
 }));
};
