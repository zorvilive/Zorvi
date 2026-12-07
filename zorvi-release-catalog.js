'use strict';
const DAY=86400000, REFRESH=5*60000, MAX_PAGES=3, MAX_TITLES=48;
function releaseWindow(now,mode){
 const day=new Date(now).toISOString().slice(0,10);
 const offset=n=>new Date(Date.parse(day+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
 return mode==='upcoming'?{start:offset(1),end:offset(90),day}:{start:offset(-30),end:day,day};
}
function normalizeRelease(raw,kind,mode,window){
 const date=raw?.[kind==='movie'?'release_date':'first_air_date'];
 if(!raw||!Number.isSafeInteger(raw.id)||raw.id<1||raw.adult===true||!(raw.title||raw.name)||
    typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<window.start||date>window.end)return null;
 // Upcoming artwork can still be pending. Released entries must have artwork.
 if(mode==='released'&&!raw.poster_path)return null;
 return {...raw,media_type:kind,[mode==='upcoming'?'upcoming_date':'released_date']:date};
}
function createReleaseCatalog({tmdb,locale=()=> 'en-US',clock=Date.now}){
 const cache=new Map(),pending=new Map();
 async function load(kind,mode,networkId=null){
   const network=networkId==null?'':String(networkId);
   if(network&&(!/^[1-9]\d{0,4}$/.test(network)||kind!=='tv'||mode!=='upcoming'))throw Error('Invalid release network filter');
   const window=releaseWindow(clock(),mode),language=locale(),key=[language,kind,mode,network,window.day].join(':');
   const old=cache.get(key);
   if(old&&old.until>clock())return old.data;
   if(pending.has(key))return pending.get(key);
   const job=(async()=>{
     const filter=kind==='movie'?'primary_release_date':'first_air_date';
     const dateKey=mode==='upcoming'?'upcoming_date':'released_date';
     const seen=new Map();
     const pageLimit=network?1:MAX_PAGES;
     for(let page=1;page<=pageLimit;page++){
       const data=await tmdb('/discover/'+kind,{sort_by:'popularity.desc',include_adult:'false',[filter+'.gte']:window.start,[filter+'.lte']:window.end,...(network?{with_networks:network}:{}),page});
       if(!Array.isArray(data?.results))throw Error('Invalid release catalogue response');
       for(const raw of data.results){
         const row=normalizeRelease(raw,kind,mode,window);
         if(row&&!seen.has(row.id))seen.set(row.id,row);
       }
       if(page>=Math.max(1,Math.min(pageLimit,Number(data.total_pages)||1)))break;
     }
     const data=[...seen.values()].sort((a,b)=>(mode==='upcoming'?a[dateKey].localeCompare(b[dateKey]):b[dateKey].localeCompare(a[dateKey]))||(Number(b.popularity)||0)-(Number(a.popularity)||0)).slice(0,MAX_TITLES);
     cache.set(key,{data,until:clock()+REFRESH});
     while(cache.size>64)cache.delete(cache.keys().next().value);
     return data;
   })().catch(error=>{
     // Keep the previous same-day list only for a brief outage; recheck dates.
     if(old&&clock()-old.until<30*60000)return old.data.filter(row=>normalizeRelease(row,kind,mode,releaseWindow(clock(),mode)));
     throw error;
   }).finally(()=>pending.delete(key));
   pending.set(key,job);return job;
 }
 return {load};
}
module.exports={createReleaseCatalog,releaseWindow,normalizeRelease};
