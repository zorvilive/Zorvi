'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

function mockApp(){return {get(){}};}
function futureEvent(id,title,now){
  return {idEvent:String(id),strEvent:title,strSport:'Soccer',strLeague:'Test League',
    strTimestamp:new Date(now+60*60*1000).toISOString(),strStatus:'Not Started',
    strHomeTeam:'Home',strAwayTeam:'Away'};
}

test('partial ESPN failures are supplemented with valid TheSportsDB fixtures',async()=>{
  const original=global.fetch;let tsdbCalls=0;
  const now=Date.now();
  global.fetch=async input=>{
    const url=new URL(String(input));
    if(url.hostname==='site.api.espn.com'){
      if(url.pathname.includes('/basketball/nba/'))return {ok:true,status:200,json:async()=>({events:[{
        id:'101',name:'NBA Home vs Away',date:new Date(now+2*60*60*1000).toISOString(),
        competitions:[{competitors:[{homeAway:'home',team:{displayName:'NBA Home'}},{homeAway:'away',team:{displayName:'NBA Away'}}]}],
        status:{type:{state:'pre',shortDetail:'Scheduled'}}
      }]})};
      return {ok:false,status:503,json:async()=>({})};
    }
    if(url.hostname==='www.thesportsdb.com'){
      tsdbCalls++;
      return {ok:true,status:200,json:async()=>({events:url.searchParams.get('d')===new Date(now).toISOString().slice(0,10)
        ?[futureEvent(202,'Soccer Home vs Away',now)]:[]})};
    }
    throw new Error('Unexpected URL '+url.href);
  };
  try{
    const read=require('../zorvi-sports-routes')(mockApp());
    const feed=await read.readSchedule();
    assert.ok(tsdbCalls>=1,'fallback should be queried when any ESPN league fails');
    assert.ok(feed.events.some(x=>x.id==='espn:nba:101'));
    assert.ok(feed.events.some(x=>x.id==='tsdb:202'));
    assert.equal(feed.partial,true);
    assert.equal(feed.unavailable,false);
    assert.match(feed.source,/ESPN \+ TheSportsDB/);
  }finally{global.fetch=original;}
});

test('a successful but empty fallback is not reported as a healthy fixture feed',async()=>{
  const original=global.fetch;
  global.fetch=async input=>{
    const url=new URL(String(input));
    if(url.hostname==='site.api.espn.com')return {ok:false,status:503,json:async()=>({})};
    if(url.hostname==='www.thesportsdb.com')return {ok:true,status:200,json:async()=>({events:[]})};
    throw new Error('Unexpected URL '+url.href);
  };
  try{
    const read=require('../zorvi-sports-routes')(mockApp());
    const feed=await read.readSchedule();
    assert.equal(feed.events.length,0);
    assert.equal(feed.unavailable,true);
    assert.equal(feed.fallback,true);
  }finally{global.fetch=original;}
});

test('Continue Watching uses bounded requests on browsers without AbortSignal.timeout',()=>{
  const progress=fs.readFileSync(path.join(__dirname,'..','assets/zorvi-progress.js'),'utf8');
  assert.match(progress,/function fetchWithDeadline\(/);
  assert.match(progress,/fetchWithDeadline\('\/api\/progress\/continue'/);
  assert.match(progress,/fetchWithDeadline\('\/api\/auth\/me'/);
  assert.doesNotMatch(progress,/AbortSignal\.timeout/);
});

test('Fire TV only reports a channel as playing after the media playing event',()=>{
  const tv=fs.readFileSync(path.join(__dirname,'..','assets/zorvi-tv-live.js'),'utf8');
  assert.match(tv,/addEventListener\('playing',[\s\S]{0,260}state\.playing=true/);
  assert.match(tv,/No video playback was confirmed/);
  assert.match(tv,/did not produce playable video/);
});

test('404 handler records path and classifies automated traffic without logging query strings or client IPs',()=>{
  const server=fs.readFileSync(path.join(__dirname,'..','server.js'),'utf8');
  const handler=server.slice(server.indexOf("event:'http_404'")-500,server.indexOf("event:'http_404'")+500);
  assert.match(handler,/req\.path/);
  assert.match(handler,/traffic:automated\?'automated':'browser_or_unknown'/);
  assert.doesNotMatch(handler,/req\.ip|originalUrl|query/);
});
