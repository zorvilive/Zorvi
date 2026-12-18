'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const express=require('express');
const fs=require('node:fs');
const path=require('node:path');
const decorateSitePage=require('../zorvi-site-experience').decorate;
const mountViewingProfiles=require('../zorvi-viewing-profiles');

test('the viewing profile editor publishes upload-aware asset URLs',()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','zorvi-viewing-profiles.html'),'utf8');
  const decorated=decorateSitePage(html,'viewing-profiles');
  assert.match(decorated,/zorvi-viewing-profiles\.css\?v=profile-image-upload-web-20261209/);
  assert.match(decorated,/zorvi-viewing-profiles\.js\?v=profile-image-upload-web-20261209/);
  assert.match(decorated,/id="vpUploadButton"/);
});

function fixture(){
  const app=express(),profiles=[],images=new Map(),settings=new Map();
  let nextId=100;
  const key=(owner,id)=>owner+':'+id;
  async function query(sql,values=[]){
    if(sql.includes('SELECT display_name,viewing_avatar')){
      const owner=String(values[0]),profile=settings.get(owner);
      return {rows:profile?[{...profile,has_custom_avatar:images.has(key(owner,'main'))}]:[],rowCount:profile?1:0};
    }
    if(sql.includes('SELECT p.id,p.name,p.avatar,p.avatar_choice')){
      const owner=String(values[0]),rows=profiles.filter(profile=>profile.owner_id===owner).map(profile=>({...profile,has_custom_avatar:images.has(key(owner,String(profile.id)))}));
      return {rows,rowCount:rows.length};
    }
    if(sql.includes('SELECT a.image_data')){
      const [owner,id]=values.map(String),hasProfile=id==='main'||profiles.some(profile=>profile.owner_id===owner&&String(profile.id)===id);
      const image=hasProfile?images.get(key(owner,id)):null;
      return {rows:image?[{image_data:image}]:[],rowCount:image?1:0};
    }
    if(sql.includes('SELECT 1 FROM zorvi_profile_avatars')){
      const owner=String(values[0]),id=sql.includes("profile_id='main'")?'main':String(values[1]),found=images.has(key(owner,id));
      return {rows:found?[{'?column?':1}]:[],rowCount:found?1:0};
    }
    if(sql.includes('INSERT INTO zorvi_profile_avatars')){
      images.set(key(String(values[0]),String(values[1])),Buffer.from(values[2]));return {rows:[],rowCount:1};
    }
    if(sql.includes('DELETE FROM zorvi_profile_avatars')){
      const id=sql.includes("profile_id='main'")?'main':String(values[1]);images.delete(key(String(values[0]),id));return {rows:[],rowCount:1};
    }
    if(sql.includes('SELECT COUNT(*)::int AS total FROM zorvi_viewing_profiles')){
      return {rows:[{total:profiles.filter(profile=>profile.owner_id===String(values[0])).length}],rowCount:1};
    }
    if(sql.includes('INSERT INTO zorvi_viewing_profiles')){
      const profile={id:nextId++,owner_id:String(values[0]),name:values[1],avatar:'nova',avatar_choice:values[2]};profiles.push(profile);return {rows:[profile],rowCount:1};
    }
    if(sql.includes('UPDATE zorvi_viewing_profiles SET name=$1,avatar_choice=$2')){
      const profile=profiles.find(item=>item.owner_id===String(values[3])&&String(item.id)===String(values[2]));
      if(profile){profile.name=values[0];profile.avatar_choice=values[1]}
      return {rows:profile?[profile]:[],rowCount:profile?1:0};
    }
    if(sql.includes('UPDATE zorvi_viewing_profiles SET name=$1 WHERE')){
      const profile=profiles.find(item=>item.owner_id===String(values[2])&&String(item.id)===String(values[1]));
      if(profile)profile.name=values[0];
      return {rows:profile?[{id:profile.id,name:profile.name}]:[],rowCount:profile?1:0};
    }
    if(sql.includes('INSERT INTO zorvi_profile_settings')){
      const owner=String(values[0]),previous=settings.get(owner)||{};settings.set(owner,{...previous,display_name:values[1],viewing_avatar:values[2]});return {rows:[],rowCount:1};
    }
    if(sql.includes('UPDATE zorvi_profile_settings SET display_name')){
      const profile=settings.get(String(values[1]));if(profile)profile.display_name=values[0];return {rows:[],rowCount:profile?1:0};
    }
    if(sql.includes('DELETE FROM zorvi_viewing_profiles')){
      const index=profiles.findIndex(item=>item.owner_id===String(values[1])&&String(item.id)===String(values[0]));
      if(index>=0)profiles.splice(index,1);return {rows:[],rowCount:index>=0?1:0};
    }
    return {rows:[],rowCount:0};
  }
  app.use(express.json({limit:'12kb'}));
  app.use((req,res,next)=>{req.headers.host='zorvi.onrender.com';next()});
  mountViewingProfiles({app,query,transaction:fn=>fn({query}),requireUser(req,res,next){req.user={id:Number(req.get('x-test-user')||1),email:'viewer@example.com'};next()},asyncHandler:fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next)});
  app.use((error,req,res,next)=>res.status(error.status||500).json({error:error.message}));
  return {app,profiles,images};
}

test('uploaded viewing profile images persist, stay private, and clear when a built-in avatar is saved',async t=>{
  const {app,profiles,images}=fixture(),server=app.listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port,headers={'host':'zorvi.onrender.com'};
  const jpeg=Buffer.alloc(128,0x5a);jpeg[0]=0xff;jpeg[1]=0xd8;jpeg[jpeg.length-2]=0xff;jpeg[jpeg.length-1]=0xd9;
  const created=await fetch(base+'/api/viewing-profiles/avatar?name=Weekend&avatar=nova',{method:'POST',headers:{...headers,'content-type':'image/jpeg'},body:jpeg});
  assert.equal(created.status,201);
  const profile=(await created.json()).profile;
  assert.equal(profile.avatar,'upload:100');
  assert.equal(images.size,1);

  const listed=await fetch(base+'/api/viewing-profiles',{headers});
  const profilesBody=await listed.json();
  assert.equal(profilesBody.profiles.find(item=>item.id==='100').avatar,'upload:100');

  const image=await fetch(base+'/api/viewing-profiles/100/avatar',{headers});
  assert.equal(image.status,200);
  assert.match(image.headers.get('content-type'),/image\/jpeg/);
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),jpeg);
  const privateImage=await fetch(base+'/api/viewing-profiles/100/avatar',{headers:{...headers,'x-test-user':'2'}});
  assert.equal(privateImage.status,404);

  const renamed=await fetch(base+'/api/viewing-profiles/100',{method:'PUT',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({name:'Movie Night',avatar:'upload:100'})});
  assert.equal(renamed.status,200);
  assert.equal((await renamed.json()).profile.avatar,'upload:100');
  assert.equal(images.size,1);

  const reset=await fetch(base+'/api/viewing-profiles/100',{method:'PUT',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({name:'Movie Night',avatar:'orbit:blue'})});
  assert.equal(reset.status,200);
  assert.equal((await reset.json()).profile.avatar,'orbit:blue');
  assert.equal(images.size,0);
  assert.equal(profiles[0].name,'Movie Night');
  const removedImage=await fetch(base+'/api/viewing-profiles/100/avatar',{headers});
  assert.equal(removedImage.status,404);
});

test('avatar upload rejects invalid image bodies and oversized files',async t=>{
  const {app,images}=fixture(),server=app.listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port,headers={'host':'zorvi.onrender.com'},query='?name=Weekend&avatar=nova';
  const invalid=await fetch(base+'/api/viewing-profiles/avatar'+query,{method:'POST',headers:{...headers,'content-type':'image/jpeg'},body:Buffer.from('nope')});
  assert.equal(invalid.status,400);
  const oversized=Buffer.alloc(384*1024+1);oversized[0]=0xff;oversized[1]=0xd8;oversized[oversized.length-2]=0xff;oversized[oversized.length-1]=0xd9;
  const tooLarge=await fetch(base+'/api/viewing-profiles/avatar'+query,{method:'POST',headers:{...headers,'content-type':'image/jpeg'},body:oversized});
  assert.equal(tooLarge.status,413);
  assert.equal(images.size,0);
});

test('the main account profile can use an uploaded image and return to its default avatar',async t=>{
  const {app,images}=fixture(),server=app.listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port,headers={'host':'zorvi.onrender.com'},jpeg=Buffer.alloc(128,0x5a);
  jpeg[0]=0xff;jpeg[1]=0xd8;jpeg[jpeg.length-2]=0xff;jpeg[jpeg.length-1]=0xd9;
  const uploaded=await fetch(base+'/api/viewing-profiles/main/avatar?name=Viewer&avatar=nova',{method:'PUT',headers:{...headers,'content-type':'image/jpeg'},body:jpeg});
  assert.equal(uploaded.status,200);
  assert.equal((await uploaded.json()).profile.avatar,'upload:main');
  const listed=await fetch(base+'/api/viewing-profiles',{headers});
  assert.equal((await listed.json()).profiles[0].avatar,'upload:main');
  const savedImage=await fetch(base+'/api/viewing-profiles/main/avatar',{headers});
  assert.equal(savedImage.status,200);

  const renamed=await fetch(base+'/api/viewing-profiles/main',{method:'PUT',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({name:'Viewer',avatar:'upload:main'})});
  assert.equal(renamed.status,200);
  assert.equal((await renamed.json()).profile.avatar,'upload:main');
  const reset=await fetch(base+'/api/viewing-profiles/main',{method:'PUT',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({name:'Viewer',avatar:'luna:rose'})});
  assert.equal(reset.status,200);
  assert.equal((await reset.json()).profile.avatar,'luna:rose');
  assert.equal(images.size,0);
});
