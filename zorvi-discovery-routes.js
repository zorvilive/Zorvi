 'use strict';
/* Account-specific discovery feedback and editorial homepage controls.
   No playback sources, streaming URLs, or viewing permissions are changed. */
const DEFAULT_IDS = ['christmas','space','thrillers','comedy','family','action','acclaimed','fantasy','drama','classics'];
const safeId = value => typeof value === 'string' && /^(movie|tv)-[1-9]\d{0,9}$/.test(value);
const cleanText = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const defaultRows = () => DEFAULT_IDS.map((id, index) => ({id,type:'default',title:'',description:'',enabled:true,position:index,media_ids:[]}));
function validateRows(input) {
  if (!Array.isArray(input) || input.length > 16) return null;
  const rows=[], seen=new Set();let customs=0, items=0;
  for (const raw of input) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
    const id=raw.id.trim();
    if (seen.has(id)) return null;
    seen.add(id);
    const builtIn=DEFAULT_IDS.includes(id);
    if (!builtIn && !/^custom-[a-z0-9-]{4,24}$/.test(id)) return null;
    if (!builtIn && ++customs > 3) return null;
    if (typeof raw.enabled !== 'boolean') return null;
    if (raw.title != null && typeof raw.title !== 'string') return null;
    if (raw.description != null && typeof raw.description !== 'string') return null;
    const title=cleanText(raw.title,70),description=cleanText(raw.description,130);
    if (!builtIn && (!title || !description)) return null;
    if (raw.title?.length>70 || raw.description?.length>130) return null;
    const ids=builtIn?[]:raw.media_ids;
    if (!builtIn && (!Array.isArray(ids) || ids.length>12 || !ids.length || !ids.every(safeId) || new Set(ids).size!==ids.length)) return null;
    items+=ids.length;
    if(items>36)return null;
    rows.push({id,type:builtIn?'default':'custom',title,description,enabled:raw.enabled,position:rows.length,media_ids:ids});
  }
  // Preserve any built-in rows omitted by older admin interfaces.
  for (const row of defaultRows()) if (!seen.has(row.id)) rows.push({...row,position:rows.length});
  return rows;
}
module.exports = ({app,query,requireUser,asyncHandler,isAdmin,requireViewingUser=requireUser,scopedQuery=(_req,sql,values)=>query(sql,values)}) => {
  if (!app || !query || !requireUser || !asyncHandler || !isAdmin) throw new Error('Discovery requires the existing Zorvi account and admin services');
  const noStore=(_req,res,next)=>{res.set('Cache-Control','no-store');next();};
  const requireAdmin=async(req,res,next)=>{try{if(!await isAdmin(req.user))return res.status(403).json({error:'Admin access required'});next();}catch(err){next(err)}};
  async function getLayout(){
    const r=await query('SELECT layout FROM zorvi_homepage_layout WHERE singleton=TRUE');
    return validateRows(r.rows[0]?.layout) || defaultRows();
  }
  async function initialize(){
    await query(`CREATE TABLE IF NOT EXISTS zorvi_discovery_feedback (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      media_id TEXT NOT NULL CHECK(media_id ~ '^(movie|tv)-[1-9][0-9]{0,9}$'),
      created_at BIGINT NOT NULL,
      PRIMARY KEY (user_id,media_id)
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_homepage_layout (
      singleton BOOLEAN PRIMARY KEY CHECK(singleton=TRUE),
      layout JSONB NOT NULL,
      updated_at BIGINT NOT NULL
    )`);
  }
  app.get('/api/discovery/feedback',noStore,requireViewingUser,asyncHandler(async(req,res)=>{
    const result=await scopedQuery(req,'SELECT media_id FROM zorvi_discovery_feedback WHERE user_id=$1 ORDER BY created_at DESC LIMIT 500',[req.user.id]);
    res.json({not_interested:result.rows.map(row=>row.media_id)});
  }));
  app.put('/api/discovery/feedback',noStore,requireViewingUser,asyncHandler(async(req,res)=>{
    const id=req.body?.media_id;
    if(!safeId(id))return res.status(400).json({error:'Invalid title'});
    await scopedQuery(req,`INSERT INTO zorvi_discovery_feedback(user_id,media_id,created_at) VALUES($1,$2,$3)
      ON CONFLICT(user_id,media_id) DO UPDATE SET created_at=EXCLUDED.created_at`,[req.user.id,id,Date.now()]);
    res.json({media_id:id,not_interested:true});
  }));
  app.delete('/api/discovery/feedback/:id',noStore,requireViewingUser,asyncHandler(async(req,res)=>{
    if(!safeId(req.params.id))return res.status(400).json({error:'Invalid title'});
    await scopedQuery(req,'DELETE FROM zorvi_discovery_feedback WHERE user_id=$1 AND media_id=$2',[req.user.id,req.params.id]);
    res.json({media_id:req.params.id,not_interested:false});
  }));
  app.delete('/api/discovery/feedback',noStore,requireViewingUser,asyncHandler(async(req,res)=>{
    await scopedQuery(req,'DELETE FROM zorvi_discovery_feedback WHERE user_id=$1',[req.user.id]);
    res.json({cleared:true});
  }));
  app.get('/api/admin/homepage',noStore,requireUser,requireAdmin,asyncHandler(async(req,res)=>{
    res.json({sections:await getLayout(),custom_max:3,items_per_collection:12});
  }));
  app.put('/api/admin/homepage',noStore,requireUser,requireAdmin,asyncHandler(async(req,res)=>{
    const rows=validateRows(req.body?.sections);
    if(!rows)return res.status(400).json({error:'Invalid collections. Use up to 3 custom collections with 1–12 movie-123 or tv-123 identifiers each.'});
    await query(`INSERT INTO zorvi_homepage_layout(singleton,layout,updated_at) VALUES(TRUE,$1::jsonb,$2)
       ON CONFLICT(singleton) DO UPDATE SET layout=EXCLUDED.layout, updated_at=EXCLUDED.updated_at`,[JSON.stringify(rows),Date.now()]);
    res.json({sections:rows,saved:true});
  }));
  return {initialize,getLayout,defaultRows};
};
