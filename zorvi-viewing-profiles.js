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
  const serialize=row=>({id:String(row.id),name:row.name,avatar:row.avatar_choice||row.avatar});
  app.get('/api/viewing-profiles',gate,requireUser,asyncHandler(async(req,res)=>{
    const [settings,profiles]=await Promise.all([
      query('SELECT display_name,viewing_avatar FROM zorvi_profile_settings WHERE user_id=$1',[req.user.id]),
      query('SELECT id,name,avatar,avatar_choice FROM zorvi_viewing_profiles WHERE owner_id=$1 ORDER BY id',[req.user.id])
    ]);
    res.json({account_id:String(req.user.id),profiles:[{id:'main',name:settings.rows[0]?.display_name?.trim()||req.user.email.split('@')[0],avatar:settings.rows[0]?.viewing_avatar||'nova',primary:true},...profiles.rows.map(serialize)]});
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
    const data=clean(req.body);
    if(!data)return res.status(400).json({error:'Invalid profile'});
    if(req.params.id==='main'){
      await query(`INSERT INTO zorvi_profile_settings(user_id,display_name,viewing_avatar) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET display_name=EXCLUDED.display_name,viewing_avatar=EXCLUDED.viewing_avatar`,[req.user.id,data.name,data.avatar]);
      return res.json({profile:{id:'main',...data,primary:true}});
    }
    if(!/^[1-9]\d{0,15}$/.test(req.params.id))return res.status(400).json({error:'Invalid profile'});
    const result=await query('UPDATE zorvi_viewing_profiles SET name=$1,avatar_choice=$2 WHERE id=$3 AND owner_id=$4 RETURNING id,name,avatar,avatar_choice',[data.name,data.avatar,req.params.id,req.user.id]);
    if(!result.rowCount)return res.status(404).json({error:'Profile not found'});
    res.json({profile:serialize(result.rows[0])});
  }));
  app.delete('/api/viewing-profiles/:id',gate,requireUser,asyncHandler(async(req,res)=>{
    if(!/^[1-9]\d{0,15}$/.test(req.params.id))return res.status(400).json({error:'Invalid profile'});
    const result=await query('DELETE FROM zorvi_viewing_profiles WHERE id=$1 AND owner_id=$2',[req.params.id,req.user.id]);
    if(!result.rowCount)return res.status(404).json({error:'Profile not found'});
    res.status(204).end();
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
