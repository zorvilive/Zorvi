'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createReleaseCatalog,releaseWindow}=require('../zorvi-release-catalog');
const movie=(id,date,extra={})=>({id,title:'Film '+id,release_date:date,poster_path:'/poster.jpg',...extra});
test('release date rollover moves a title from upcoming to released without deployment',async()=>{
 let now=Date.parse('2026-11-27T23:59:00Z'),calls=0;
 const c=createReleaseCatalog({clock:()=>now,tmdb:async()=>{calls++;return {results:[movie(1,'2026-11-28'),movie(2,'2026-11-27'),movie(3,'2026-11-29')],total_pages:1}}});
 assert.deepEqual((await c.load('movie','upcoming')).map(x=>x.id),[1,3]);
 assert.deepEqual((await c.load('movie','released')).map(x=>x.id),[2]);
 now+=120000;
 assert.deepEqual((await c.load('movie','upcoming')).map(x=>x.id),[3]);
 assert.deepEqual((await c.load('movie','released')).map(x=>x.id),[1,2]);
 assert.equal(calls,4);
});
test('multiple pages deduplicate titles and filter adult and future releases',async()=>{
 let calls=0;
 const c=createReleaseCatalog({clock:()=>Date.parse('2026-11-28T12:00:00Z'),tmdb:async(p,q)=>{
 calls++;return {total_pages:5,results:[movie(1,'2026-11-28'),movie(10+q.page,'2026-11-27'),movie(8,'2026-11-29'),movie(9,'2026-11-28',{adult:true})]};
 }});
 const r=await Promise.all([c.load('movie','released'),c.load('movie','released')]);
 assert.equal(calls,3);assert.deepEqual(r[0].map(x=>x.id),[1,11,12,13]);assert.deepEqual(r[0],r[1]);
});
test('refreshes after five minutes and isolates language caches',async()=>{
 let now=Date.parse('2026-11-28T12:00:00Z'),language='en-US',calls=0;
 const c=createReleaseCatalog({clock:()=>now,locale:()=>language,tmdb:async()=>({results:[movie(++calls,'2026-11-28')],total_pages:1})});
 assert.equal((await c.load('movie','released'))[0].id,1);
 assert.equal((await c.load('movie','released'))[0].id,1);
 language='fr-FR';assert.equal((await c.load('movie','released'))[0].id,2);
 language='en-US';now+=300001;assert.equal((await c.load('movie','released'))[0].id,3);
});
test('brief provider outages preserve same-day results but do not reuse yesterday as fresh data',async()=>{
 let now=Date.parse('2026-11-28T23:50:00Z'),offline=false;
 const c=createReleaseCatalog({clock:()=>now,tmdb:async()=>{if(offline)throw Error('offline');return {results:[movie(1,'2026-11-29')],total_pages:1}}});
 assert.equal((await c.load('movie','upcoming')).length,1);offline=true;now+=6*60000;
 assert.equal((await c.load('movie','upcoming')).length,1);
 now+=5*60000;await assert.rejects(c.load('movie','upcoming'),/offline/);
});
test('TV premiere dates use first air date; date windows do not overlap',async()=>{
 const now=Date.parse('2026-12-31T23:00:00Z');
 assert.equal(releaseWindow(now,'upcoming').start,'2027-01-01');
 assert.equal(releaseWindow(now,'released').end,'2026-12-31');
 const c=createReleaseCatalog({clock:()=>now,tmdb:async()=>({results:[{id:1,name:'Series',first_air_date:'2026-12-31',poster_path:'/p.jpg'},{id:2,name:'Next',first_air_date:'2027-01-01'}]})});
 assert.deepEqual((await c.load('tv','released')).map(x=>[x.id,x.media_type]),[[1,'tv']]);
 assert.deepEqual((await c.load('tv','upcoming')).map(x=>x.id),[2]);
});

test('upcoming network shelves use bounded, isolated TMDB filters and caches',async()=>{
 const calls=[];
 const now=Date.parse('2026-12-07T12:00:00Z');
 const c=createReleaseCatalog({clock:()=>now,tmdb:async(endpoint,params)=>{
  calls.push({endpoint,params});
  return {total_pages:8,results:[{id:Number(params.with_networks),name:'Network premiere',first_air_date:'2026-12-20',poster_path:'/poster.jpg',genre_ids:[18]}]};
 }});
 const [netflixA,netflixB,prime]=await Promise.all([
  c.load('tv','upcoming','213'),c.load('tv','upcoming','213'),c.load('tv','upcoming','1024')
 ]);
 assert.equal(calls.length,2);
 assert.deepEqual(netflixA.map(x=>x.id),[213]);
 assert.deepEqual(netflixB.map(x=>x.id),[213]);
 assert.deepEqual(prime.map(x=>x.id),[1024]);
 assert.deepEqual(new Set(calls.map(x=>x.params.with_networks)),new Set(['213','1024']));
 assert.ok(calls.every(x=>x.endpoint==='/discover/tv'&&x.params.page===1&&x.params['first_air_date.gte']==='2026-12-08'));
 await assert.rejects(c.load('movie','upcoming','213'),/Invalid release network filter/);
});
