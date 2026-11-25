'use strict';
// Date-only metadata cannot establish an exact release hour. Wait until the
// next UTC calendar day, then look for a regional legal streaming listing.
// Catalog listings are not evidence of a Zorvi distribution licence.
function releaseDay(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}/.test(value))return null;
  const day=value.slice(0,10),ms=Date.parse(day+'T00:00:00Z');
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===day?day:null;
}
function releaseGate(date,now=Date.now()){
  const day=releaseDay(date);
  if(!day)return {status:'unconfirmed',release_date:null};
  const today=new Date(now).toISOString().slice(0,10);
  if(day>today)return {status:'coming_soon',release_date:day};
  if(day===today)return {status:'release_day',release_date:day};
  return {status:'eligible',release_date:day};
}
function regionalRelease(detail,region){
  const dates=(detail.release_dates?.results||[]).find(r=>r.iso_3166_1===region)?.release_dates||[];
  // Prefer regional theatrical release (not a festival premiere).
  const theatrical=dates.filter(x=>[2,3].includes(x.type)).map(x=>releaseDay(x.release_date)).filter(Boolean).sort();
  const digital=dates.filter(x=>[4,5,6].includes(x.type)).map(x=>releaseDay(x.release_date)).filter(Boolean).sort();
  return {date:theatrical[0]||digital[0]||releaseDay(detail.release_date),theatrical:theatrical[0]||null,digital:digital[0]||null};
}
function listingResult(data,region,type,id,gate,episode=false){
  const listing=data?.results?.[region];
  const names=key=>[...new Set((Array.isArray(listing?.[key])?listing[key]:[]).map(x=>x?.provider_name).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.slice(0,100)))].slice(0,20);
  const groups={subscription:names('flatrate'),free:[...new Set([...names('free'),...names('ads')])],rent:names('rent'),buy:names('buy')};
  const any=Object.values(groups).some(x=>x.length);
  let link=null;
  try{const u=new URL(listing?.link);if(u.protocol==='https:'&&u.hostname==='www.themoviedb.org'&&u.pathname.startsWith('/'+type+'/'+id)&&u.pathname.endsWith('/watch'))link=u.href}catch(_){}
  return {...gate,status:any?'streaming_listed':'unconfirmed',region,groups,link,episode_scope:episode?'series_only':'title',zorvi_playable:false};
}
module.exports={releaseDay,releaseGate,regionalRelease,listingResult};
