'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const mountRetention=require('../zorvi-retention-routes');

test('Coming Soon endpoint keeps movie/series response and adds cached brand feeds only for the two home styles',async()=>{
  const handlers=new Map(),calls=[];
  const app=Object.fromEntries(['get','post','put','delete'].map(method=>[method,(path,...stack)=>handlers.set(method+':'+path,stack.at(-1))]));
  mountRetention({app,query:async()=>({rows:[],rowCount:0}),requireUser(){},asyncHandler:fn=>fn,
    tmdb:async(endpoint,params)=>{
      calls.push({endpoint,params});
      if(params.with_networks)return {total_pages:9,results:[{id:Number(params.with_networks),name:'Network show',first_air_date:'2026-12-20',poster_path:'/network.jpg',genre_ids:[18]}]};
      if(endpoint.endsWith('/movie'))return {total_pages:1,results:[{id:1,title:'Upcoming film',release_date:'2026-12-20',poster_path:'/movie.jpg'}]};
      return {total_pages:1,results:[{id:2,name:'Upcoming show',first_air_date:'2026-12-21',poster_path:'/series.jpg',genre_ids:[18]}]};
    }});
  const handler=handlers.get('get:/api/coming-soon');
  const invoke=async query=>{
    let body;
    const res={set(){return this;},json(value){body=value;return this;},status(code){throw Error('Unexpected status '+code);}};
    await handler({query},res);return body;
  };
  const netflix=await invoke({experience:'netflix'});
  assert.deepEqual(Object.keys(netflix.networks),['netflix','hbo','prime','disney','apple','hulu']);
  assert.equal(netflix.networks.netflix[0].id,213);
  assert.deepEqual(netflix.movies.map(item=>item.id),[1]);
  assert.deepEqual(netflix.series.map(item=>item.id),[2]);
  assert.equal(calls.filter(call=>call.params.with_networks).length,6);
  const callsAfterHome=calls.length;
  const basic=await invoke({});
  assert.equal(basic.networks,undefined);
  assert.deepEqual(basic.series.map(item=>item.id),[2]);
  assert.equal(calls.length,callsAfterHome);
});
