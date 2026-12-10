'use strict';
const preview=req=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.get('host')||'').split(':')[0].toLowerCase());
const avatars=require('./assets/zorvi-avatar-catalog');
const tableMap={watchlist:'zorvi_viewing_watchlist',zorvi_watch_progress:'zorvi_viewing_progress',zorvi_discovery_feedback:'zorvi_viewing_feedback'};
function profileQuery(query,req,sql,values=[]){
  if(!req.viewingProfileId)return query(sql,values);
  const scoped=sql.replace(/\b(watchlist|zorvi_watch_progress|zorvi_discovery_feedback)\b/g,name=>tableMap[name]);
  if(scoped===sql||values[0]!==req.user.id)throw new Error('Unscoped viewing profile query');
  return query(scoped,[req.viewingProfileId,...values.slice(1)]);
}
module.exports=function mountViewingProfiles({app,query,transaction,requireUser,asyncHandler}){
  const scopedQuery=(req,sql,values)=>profileQuery(query,req,sql,values);
  function requireViewingUser(req,res,next){
    return requireUser(req,res,async err=>{
      if(err)return next(err);
      try{
        if(!preview(req))return next();
        const account=req.get('x-zorvi-viewing-account');
        if(account&&account!==String(req.user.id))return res.status(403).json({error:'Account changed. Choose a profile again.'});
        const selected=req.get('x-zorvi-viewing-profile');
        if(!selected||selected==='main')return next();
        if(!/^[1-9]\d{0,15}$/.test(selected))return res.status(400).json({error:'Invalid viewing profile'});
        const found=await query('SELECT id FROM zorvi_viewing_profiles WHERE id=$1 AND owner_id=$2',[selected,req.user.id]);
        if(!found.rowCount)return res.status(403).json({error:'Viewing profile unavailable. Choose a profile again.'});
        req.viewingProfileId=String(found.rows[0].id);
        next();
      }catch(error){next(error)}
    });
  }
  const gate=(req,res,next)=>preview(req)?next():res.status(404).end();
  const clean=body=>{
    const icon=avatars.parse(body?.avatar);
    if(typeof body?.name!=='string'||!icon)return null;
    const name=body.name.trim();
    return name.length>=1&&name.length<=24&&!/[\x00-\x1f\x7f]/.test(name)?{name,avatar:icon.value}:null;
  };
  const serialize=row=>({id:String(row.id),name:row.name,avatar:row.has_custom_avatar?`upload:${row.id}`:row.avatar_choice||row.avatar});
  app.get('/api/viewing-profiles',gate,requireUser,asyncHandler(async(req,res)=>{
    const [settings,profiles]=await Promise.all([
      query(`SELECT display_name,viewing_avatar,EXISTS(SELECT 1 FROM zorvi_profile_avatars a WHERE a.owner_id=$1 AND a.profile_id='main') AS has_custom_avatar FROM zorvi_profile_settings WHERE user_id=$1`,[req.user.id]),
      query(`SELECT p.id,p.name,p.avatar,p.avatar_choice,EXISTS(SELECT 1 FROM zorvi_profile_avatars a WHERE a.owner_id=p.owner_id AND a.profile_id=p.id::text) AS has_custom_avatar FROM zorvi_viewing_profiles p WHERE p.owner_id=$1 ORDER BY p.id`,[req.user.id])
    ]);
    const main=settings.rows[0];
    res.json({account_id:String(req.user.id),profiles:[{id:'main',name:main?.display_name?.trim()||req.user.email.split('@')[0],avatar:main?.has_custom_avatar?'upload:main':main?.viewing_avatar||'nova',primary:true},...profiles.rows.map(serialize)]});
  }));
  app.post('/api/viewing-profiles',gate,requireUser,asyncHandler(async(req,res)=>{
    const data=clean(req.body);if(!data)return res.status(400).json({error:'Choose a name (1–24 characters) and avatar.'});
    const row=await transaction(async client=>{
      await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[req.user.id]);
      const count=await client.query('SELECT COUNT(*)::int AS total FROM zorvi_viewing_profiles WHERE owner_id=$1',[req.user.id]);
      if(count.rows[0].total>=4)return null;
      const result=await client.query('INSERT INTO zorvi_viewing_profiles(owner_id,name,avatar,avatar_choice) VALUES($1,$2,\'nova\',$3) RETURNING id,name,avatar,avatar_choice',[req.user.id,data.name,data.avatar]);
      return result.rows[0];
    });
    if(!row)return res.status(409).json({error:'You can have up to five profiles.'});
    res.status(201).json({profile:serialize(row)});
  }));
  app.put('/api/viewing-profiles/:id',gate,requireUser,asyncHandler(async(req,res)=>{
    const id=req.params.id;
    if(req.body?.avatar===`upload:${id}`){
      if(id==='main'){
        const name=typeof req.body.name==='string'?req.body.name.trim():'';
        if(!name||name.length>24||/[\x00-\x1f\x7f]/.test(name))return res.status(400).json({error:'Invalid profile name'});
        const kept=await transaction(async client=>{
          const image=await client.query("SELECT 1 FROM zorvi_profile_avatars WHERE owner_id=$1 AND profile_id='main'",[req.user.id]);
          if(!image.rowCount)return false;
          await client.query('UPDATE zorvi_profile_settings SET display_name=$1 WHERE user_id=$2',[name,req.user.id]);
          return true;
        });
        if(!kept)return res.status(404).json({error:'Profile image not found'});
        return res.json({profile:{id:'main',name,avatar:'upload:main',primary:true}});
      }
      if(!/^[1-9]\d{0,15}$/.test(id))return res.status(400).json({error:'Invalid profile'});
      const row=await transaction(async client=>{
        const image=await client.query('SELECT 1 FROM zorvi_profile_avatars WHERE owner_id=$1 AND profile_id=$2',[req.user.id,id]);
        if(!image.rowCount)return null;
        const name=typeof req.body.name==='string'?req.body.name.trim():'';
        if(!name||name.length>24||/[\x00-\x1f\x7f]/.test(name))return false;
        const result=await client.query('UPDATE zorvi_viewing_profiles SET name=$1 WHERE id=$2 AND owner_id=$3 RETURNING id,name',[name,id,req.user.id]);
        return result.rows[0]||null;
      });
      if(row===false)return res.status(400).json({error:'Invalid profile name'});
      if(!row)return res.status(404).json({error:'Profile image not found'});
      return res.json({profile:{...row,avatar:`upload:${row.id}`}});
    }
    const data=clean(req.body);
    if(!data)return res.status(400).json({error:'Invalid profile'});
    if(req.params.id==='main'){
      await transaction(async client=>{
        await client.query(`INSERT INTO zorvi_profile_settings(user_id,display_name,viewing_avatar) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET display_name=EXCLUDED.display_name,viewing_avatar=EXCLUDED.viewing_avatar`,[req.user.id,data.name,data.avatar]);
        await client.query("DELETE FROM zorvi_profile_avatars WHERE owner_id=$1 AND profile_id='main'",[req.user.id]);
      });
      return res.json({profile:{id:'main',...data,primary:true}});
    }
    if(!/^[1-9]\d{0,15}$/.test(req.params.id))return res.status(400).json({error:'Invalid profile'});
    const row=await transaction(async client=>{
      const result=await client.query('UPDATE zorvi_viewing_profiles SET name=$1,avatar_choice=$2 WHERE id=$3 AND owner_id=$4 RETURNING id,name,avatar,avatar_choice',[data.name,data.avatar,req.params.id,req.user.id]);
      if(!result.rowCount)return null;
      await client.query('DELETE FROM zorvi_profile_avatars WHERE owner_id=$1 AND profile_id=$2',[req.user.id,req.params.id]);
      return result.rows[0];
    });
    if(!row)return res.status(404).json({error:'Profile not found'});
    res.json({profile:serialize(row)});
  }));
  app.delete('/api/viewing-profiles/:id',gate,requireUser,asyncHandler(async(req,res)=>{
    if(!/^[1-9]\d{0,15}$/.test(req.params.id))return res.status(400).json({error:'Invalid profile'});
    const deleted=await transaction(async client=>{
      const result=await client.query('DELETE FROM zorvi_viewing_profiles WHERE id=$1 AND owner_id=$2',[req.params.id,req.user.id]);
      if(result.rowCount)await client.query('DELETE FROM zorvi_profile_avatars WHERE owner_id=$1 AND profile_id=$2',[req.user.id,req.params.id]);
      return result.rowCount;
    });
    if(!deleted)return res.status(404).json({error:'Profile not found'});
    res.status(204).end();
  }));
  const imageBody=require('express').raw({type:'image/jpeg',limit:'384kb'});
  const validImage=req=>Buffer.isBuffer(req.body)&&req.body.length>=128&&req.body.length<=384*1024&&req.body[0]===0xff&&req.body[1]===0xd8&&req.body.at(-2)===0xff&&req.body.at(-1)===0xd9?req.body:null;
  const saveImage=(client,ownerId,profileId,bytes)=>client.query(`INSERT INTO zorvi_profile_avatars(owner_id,profile_id,image_data) VALUES($1,$2,$3) ON CONFLICT(owner_id,profile_id) DO UPDATE SET image_data=EXCLUDED.image_data,updated_at=now()`,[ownerId,profileId,bytes]);
  app.get('/api/viewing-profiles/:id/avatar',gate,requireUser,asyncHandler(async(req,res)=>{
    const id=req.params.id;
    if(id!=='main'&&!/^[1-9]\d{0,15}$/.test(id))return res.status(400).json({error:'Invalid profile'});
    const result=await query(`SELECT a.image_data FROM zorvi_profile_avatars a WHERE a.owner_id=$1 AND a.profile_id=$2 AND ($2='main' OR EXISTS(SELECT 1 FROM zorvi_viewing_profiles p WHERE p.id::text=$2 AND p.owner_id=$1))`,[req.user.id,id]);
    if(!result.rowCount)return res.status(404).end();
    res.set('Cache-Control','private, no-store').set('X-Content-Type-Options','nosniff').type('image/jpeg').send(result.rows[0].image_data);
  }));
  app.post('/api/viewing-profiles/avatar',gate,requireUser,imageBody,asyncHandler(async(req,res)=>{
    const data=clean({name:req.query.name,avatar:req.query.avatar}),bytes=validImage(req);
    if(!data||!bytes)return res.status(400).json({error:'Choose a valid profile name and a JPEG image under 384 KB.'});
    const row=await transaction(async client=>{
      await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[req.user.id]);
      const count=await client.query('SELECT COUNT(*)::int AS total FROM zorvi_viewing_profiles WHERE owner_id=$1',[req.user.id]);
      if(count.rows[0].total>=4)return null;
      const result=await client.query('INSERT INTO zorvi_viewing_profiles(owner_id,name,avatar,avatar_choice) VALUES($1,$2,\'nova\',$3) RETURNING id,name,avatar,avatar_choice',[req.user.id,data.name,data.avatar]);
      const profile=result.rows[0];
      await saveImage(client,req.user.id,String(profile.id),bytes);
      return {...profile,has_custom_avatar:true};
    });
    if(!row)return res.status(409).json({error:'You can have up to five profiles.'});
    res.status(201).json({profile:serialize(row)});
  }));
  app.put('/api/viewing-profiles/:id/avatar',gate,requireUser,imageBody,asyncHandler(async(req,res)=>{
    const id=req.params.id,data=clean({name:req.query.name,avatar:req.query.avatar}),bytes=validImage(req);
    if(!data||!bytes)return res.status(400).json({error:'Choose a valid profile name and a JPEG image under 384 KB.'});
    if(id==='main'){
      await transaction(async client=>{
        await client.query(`INSERT INTO zorvi_profile_settings(user_id,display_name,viewing_avatar) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET display_name=EXCLUDED.display_name,viewing_avatar=EXCLUDED.viewing_avatar`,[req.user.id,data.name,data.avatar]);
        await saveImage(client,req.user.id,'main',bytes);
      });
      return res.json({profile:{id:'main',name:data.name,avatar:'upload:main',primary:true}});
    }
    if(!/^[1-9]\d{0,15}$/.test(id))return res.status(400).json({error:'Invalid profile'});
    const row=await transaction(async client=>{
      const result=await client.query('UPDATE zorvi_viewing_profiles SET name=$1,avatar_choice=$2 WHERE id=$3 AND owner_id=$4 RETURNING id,name,avatar,avatar_choice',[data.name,data.avatar,id,req.user.id]);
      if(!result.rowCount)return null;
      await saveImage(client,req.user.id,id,bytes);
      return {...result.rows[0],has_custom_avatar:true};
    });
    if(!row)return res.status(404).json({error:'Profile not found'});
    res.json({profile:serialize(row)});
  }));
  async function initialize(){
    await query(`CREATE TABLE IF NOT EXISTS zorvi_viewing_profiles (
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      owner_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 24),
      avatar TEXT NOT NULL CHECK(avatar IN ('nova','luna','orbit','ember','aurora','cosmic'))
    )`);
    await query('CREATE INDEX IF NOT EXISTS zorvi_viewing_profiles_owner ON zorvi_viewing_profiles(owner_id,id)');
    await query("ALTER TABLE zorvi_viewing_profiles ADD COLUMN IF NOT EXISTS avatar_choice TEXT NOT NULL DEFAULT ''");
    await query("ALTER TABLE zorvi_profile_settings ADD COLUMN IF NOT EXISTS viewing_avatar TEXT NOT NULL DEFAULT ''");
    await query('ALTER TABLE zorvi_viewing_profiles ADD COLUMN IF NOT EXISTS autoplay_next INTEGER NOT NULL DEFAULT 0');
    await query('ALTER TABLE zorvi_viewing_profiles ADD COLUMN IF NOT EXISTS reduced_motion INTEGER NOT NULL DEFAULT 0');
    await query(`CREATE TABLE IF NOT EXISTS zorvi_profile_avatars (
      owner_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      profile_id TEXT NOT NULL CHECK(profile_id='main' OR profile_id ~ '^[1-9][0-9]{0,15}$'),
      image_data BYTEA NOT NULL CHECK(octet_length(image_data)<=393216),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY(owner_id,profile_id)
    )`);
    // Copy the current data shape and constraints, not any existing data.
    await query(`CREATE TABLE IF NOT EXISTS zorvi_viewing_watchlist (
      LIKE watchlist INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES,
      FOREIGN KEY(user_id) REFERENCES zorvi_viewing_profiles(id) ON DELETE CASCADE
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_viewing_progress (
      LIKE zorvi_watch_progress INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES,
      FOREIGN KEY(user_id) REFERENCES zorvi_viewing_profiles(id) ON DELETE CASCADE
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_viewing_feedback (
      LIKE zorvi_discovery_feedback INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES,
      FOREIGN KEY(user_id) REFERENCES zorvi_viewing_profiles(id) ON DELETE CASCADE
    )`);
  }
  return {initialize,requireViewingUser,scopedQuery};
};
module.exports.profileQuery=profileQuery;
