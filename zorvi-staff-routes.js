'use strict';
// Zorvi Staff Center: secure workflows using existing authorized Zorvi admin sessions.
// No staff write endpoint updates the public homepage, user roles or published announcements.
const path = require('node:path');
const CASE_TYPES = ['repair','support','playback','community','homepage','playlist','request','general'];
const STATUSES = ['new','assigned','investigating','waiting','resolved','closed'];
const PRIORITIES = ['low','normal','high','urgent'];
const ROLES = ['support','content_manager','moderator','senior_admin'];
// Approved first-party player adapters only. Never let staff inject a new embed URL.
const STREAM_PROVIDERS = new Set(['stellar','cinesrc','vidlink','embedwave','vidcore','vidsrc','vidfast','vixsrc','nontongo','vidnest','superembed']);
const REPORT_PROVIDERS = new Set([...STREAM_PROVIDERS,'my-server']);
const ROLE_PERMISSIONS = {
  support: ['support','playback','repair'],
  content_manager: ['repair','playback','homepage','playlist','request'],
  moderator: ['community','support'],
  senior_admin: [...CASE_TYPES,'audit'],
  owner: [...CASE_TYPES,'audit','team']
};
const text = (value,max=1000) => typeof value==='string'
  ? value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max+1) : '';
const numId = value => /^[1-9]\d{0,14}$/.test(String(value||'')) ? String(value) : null;
const stageHost = req => String(req.get('host')||'').split(':')[0].toLowerCase()==='zorvi.onrender.com';
const staffHost = req => ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(
  String(req.get('host')||'').split(':')[0].toLowerCase());
// Separate preview restrictions from live ones, even though both use one database.
const sourceTable=req=>stageHost(req)?'zorvi_staff_source_blocks_preview':'zorvi_staff_source_blocks';
const defaultTable=req=>stageHost(req)?'zorvi_staff_source_defaults_preview':'zorvi_staff_source_defaults';
module.exports = function installZorviStaff({app, query, transaction, requireUser, userFromRequest, ensureGuest, guestReportLimiter, asyncHandler, admin, tmdb}) {
  if (!app || !query || !requireUser || !userFromRequest || !transaction || !asyncHandler || !admin?.isAdmin) throw Error('Staff Center requires Zorvi admin session security');
  const healthPreview=require('./zorvi-playback-health-preview').createHealthPreview(query);
  const ownerIdRaw=String(process.env.ZORVI_ADMIN_USER_ID||'').trim();
  const ownerEmail=String(process.env.ZORVI_ADMIN_EMAIL||'').trim().toLowerCase();
  const ownerId=numId(ownerIdRaw);
  const isOwner = user => Boolean(user && ownerId && ownerEmail &&
    String(user.id)===ownerId && String(user.email||'').trim().toLowerCase()===ownerEmail);
  const permitted = (role,type) => ROLE_PERMISSIONS[role]?.includes(type)===true;
  const stage = (req,res,next) => {
    if(!staffHost(req)) return res.status(404).json({error:'Not found'});
    res.set('Cache-Control','private, no-store');
    next();
  };
  async function identity(req,res,next) {
    try {
      if(!await admin.isAdmin(req.user)) return res.status(403).json({error:'Staff access denied'});
      if(isOwner(req.user)) req.staffRole='owner';
      else {
        const roles=await query('SELECT role FROM zorvi_staff_roles WHERE user_id=$1',[req.user.id]);
        req.staffRole=roles.rows[0]?.role || 'support';
      }
      next();
    } catch(error) { next(error); }
  }
  const staff=[stage,requireUser,identity];
  const allowType=(req,res,type) => {
    if(permitted(req.staffRole,type)) return true;
    res.status(403).json({error:'Your staff role does not allow this action'});
    return false;
  };
  const safeCase=row=>({
    id:String(row.id),type:row.type,title:row.title,description:row.description,
    status:row.status,priority:row.priority,source_type:row.source_type,
    source_id:row.source_id==null?null:String(row.source_id),
    media_type:row.media_type||null,
    media_id:row.media_id==null?null:String(row.media_id),
    season_number:Number(row.season_number||0),episode_number:Number(row.episode_number||0),
    media_title:row.media_title||'',reported_provider:REPORT_PROVIDERS.has(row.reported_provider)?row.reported_provider:null,
    assigned_to:row.assigned_to==null?null:String(row.assigned_to),
    assigned_email:row.assigned_email||null,
    reporter_email:row.reporter_email||null,
    reporter_guest:Boolean(row.reporter_guest_id),
    created_by_email:row.created_by_email||null,
    resolution:row.resolution||'',
    owner_escalated_at:row.owner_escalated_at==null?null:Number(row.owner_escalated_at),
    owner_escalation_reason:row.owner_escalation_reason||'',
    created_at:Number(row.created_at),updated_at:Number(row.updated_at),
    due_at:row.due_at==null?null:Number(row.due_at)
  });
  const CASE_SELECT=`SELECT c.*,a.email AS assigned_email,r.email AS reporter_email,
    maker.email AS created_by_email FROM zorvi_staff_cases c
    LEFT JOIN users a ON a.id=c.assigned_to
    LEFT JOIN users r ON r.id=c.reporter_id
    LEFT JOIN users maker ON maker.id=c.created_by`;
  async function audit(req,action,target,detail='') {
    await query(`INSERT INTO zorvi_staff_audit(actor_id,actor_email,action,target_id,detail,at_ms)
      VALUES($1,$2,$3,$4,$5,$6)`,
      [req.user.id,req.user.email,action,String(target),String(detail).slice(0,250),Date.now()]);
  }
  async function initialize() {
    await query(`CREATE TABLE IF NOT EXISTS zorvi_staff_source_blocks (
      media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
      media_id BIGINT NOT NULL CHECK(media_id BETWEEN 1 AND 2147483647),
      season INTEGER NOT NULL DEFAULT 0 CHECK(season BETWEEN 0 AND 999),
      episode INTEGER NOT NULL DEFAULT 0 CHECK(episode BETWEEN 0 AND 999),
      provider TEXT NOT NULL,
      reason TEXT NOT NULL CHECK(char_length(reason) BETWEEN 8 AND 350),
      updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      updated_at BIGINT NOT NULL,
      PRIMARY KEY(media_type,media_id,season,episode,provider)
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_staff_source_blocks_preview (
      media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
      media_id BIGINT NOT NULL CHECK(media_id BETWEEN 1 AND 2147483647),
      season INTEGER NOT NULL DEFAULT 0 CHECK(season BETWEEN 0 AND 999),
      episode INTEGER NOT NULL DEFAULT 0 CHECK(episode BETWEEN 0 AND 999),
      provider TEXT NOT NULL,
      reason TEXT NOT NULL CHECK(char_length(reason) BETWEEN 8 AND 350),
      updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      updated_at BIGINT NOT NULL,
      PRIMARY KEY(media_type,media_id,season,episode,provider)
    )`);

    // Staged preferences and production preferences are intentionally separate.
    for(const table of ['zorvi_staff_source_defaults','zorvi_staff_source_defaults_preview']){
      await query(`CREATE TABLE IF NOT EXISTS ${table} (
        media_type TEXT NOT NULL CHECK(media_type IN ('movie','tv')),
        media_id BIGINT NOT NULL CHECK(media_id BETWEEN 1 AND 2147483647),
        season INTEGER NOT NULL DEFAULT 0 CHECK(season BETWEEN 0 AND 999),
        episode INTEGER NOT NULL DEFAULT 0 CHECK(episode BETWEEN 0 AND 999),
        provider TEXT NOT NULL,
        reason TEXT NOT NULL CHECK(char_length(reason) BETWEEN 8 AND 350),
        updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
        updated_at BIGINT NOT NULL,
        PRIMARY KEY(media_type,media_id,season,episode)
      )`);
    }
    await query(`CREATE TABLE IF NOT EXISTS zorvi_staff_roles(
      user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('support','content_manager','moderator','senior_admin')),
      updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      updated_at BIGINT NOT NULL
    )`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_staff_cases(
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('repair','support','playback','community','homepage','playlist','request','general')),
      title TEXT NOT NULL CHECK(char_length(title) BETWEEN 3 AND 160),
      description TEXT NOT NULL DEFAULT '' CHECK(char_length(description)<=2500),
      status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','assigned','investigating','waiting','resolved','closed')),
      priority TEXT NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent')),
      source_type TEXT NOT NULL DEFAULT 'manual' CHECK(source_type IN ('manual','title_request','member_report')),
      source_id BIGINT,
      assigned_to BIGINT REFERENCES users(id) ON DELETE SET NULL,
      reporter_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
      created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
      resolution TEXT NOT NULL DEFAULT '' CHECK(char_length(resolution)<=1200),
      due_at BIGINT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )`);
    for(const column of [
      'media_type TEXT','media_id BIGINT','season_number INTEGER NOT NULL DEFAULT 0',
      'episode_number INTEGER NOT NULL DEFAULT 0','media_title TEXT NOT NULL DEFAULT \'\'',
      'reported_provider TEXT','owner_escalated_at BIGINT','owner_escalation_reason TEXT NOT NULL DEFAULT \'\'',
      'reporter_guest_id TEXT REFERENCES zorvi_guests(id) ON DELETE SET NULL']){
      await query('ALTER TABLE zorvi_staff_cases ADD COLUMN IF NOT EXISTS '+column);
    }
    await query(`CREATE INDEX IF NOT EXISTS zorvi_staff_owner_pending ON zorvi_staff_cases(owner_escalated_at DESC) WHERE owner_escalated_at IS NOT NULL AND status NOT IN ('resolved','closed')`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_staff_queue ON zorvi_staff_cases(status,priority,updated_at DESC)`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_staff_assignee ON zorvi_staff_cases(assigned_to,status,updated_at DESC)`);
    await query(`CREATE UNIQUE INDEX IF NOT EXISTS zorvi_staff_title_request_link
      ON zorvi_staff_cases(source_type,source_id)
      WHERE source_type='title_request' AND source_id IS NOT NULL`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_staff_notes(
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      case_id BIGINT NOT NULL REFERENCES zorvi_staff_cases(id) ON DELETE CASCADE,
      author_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
      body TEXT NOT NULL CHECK(char_length(body) BETWEEN 1 AND 1500),
      created_at BIGINT NOT NULL
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_staff_note_recent ON zorvi_staff_notes(case_id,created_at DESC)`);
    await query(`CREATE TABLE IF NOT EXISTS zorvi_staff_messages(
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      case_id BIGINT NOT NULL REFERENCES zorvi_staff_cases(id) ON DELETE CASCADE,
      sender_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
      sender_kind TEXT NOT NULL CHECK(sender_kind IN ('member','staff')),
      body TEXT NOT NULL CHECK(char_length(body) BETWEEN 1 AND 1200),
      created_at BIGINT NOT NULL
    )`);
    await query('CREATE INDEX IF NOT EXISTS zorvi_staff_message_recent ON zorvi_staff_messages(case_id,created_at DESC)');
    await query(`CREATE TABLE IF NOT EXISTS zorvi_staff_audit(
      id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
      actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
      actor_email TEXT NOT NULL,
      action TEXT NOT NULL,
      target_id TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      at_ms BIGINT NOT NULL
    )`);
    await query(`CREATE INDEX IF NOT EXISTS zorvi_staff_audit_recent ON zorvi_staff_audit(at_ms DESC,id DESC)`);
  }
  app.get('/staff',stage,asyncHandler(async(req,res)=>{
    const user=await userFromRequest(req);
    if(!user)return res.redirect(302,'/login?return=%2Fstaff');
    if(!await admin.isAdmin(user)){
      if(admin.isRoleAdmin&&await admin.isRoleAdmin(user))return res.redirect(302,'/profile/security');
      return res.status(403).type('text/plain').send('Staff access denied');
    }
    res.set('Cache-Control','private, no-store');
    return res.sendFile(path.join(__dirname,'zorvi-staff.html'));
  }));
  // Separate staff diagnostics use the existing provider adapter without exposing staff credentials or changing public playback.
  app.get('/staff/playback-test',...staff,asyncHandler(async(req,res)=>{
    if(!stageHost(req))return res.status(404).end();
    if(!permitted(req.staffRole,'repair')&&!permitted(req.staffRole,'playback'))return res.status(403).json({error:'Playback access required'});
    const type=String(req.query.type||''),id=numId(req.query.id),provider=String(req.query.provider||'');
    const season=Number(req.query.season||1),episode=Number(req.query.episode||1);
    if(!['movie','tv'].includes(type)||!id||Number(id)>2147483647||!STREAM_PROVIDERS.has(provider)||req.query.demo!==undefined||
      !Number.isInteger(season)||!Number.isInteger(episode)||season<1||episode<1||season>999||episode>999||
      (type==='movie'&&(season!==1||episode!==1)))return res.status(400).json({error:'Invalid playback test'});
    res.set('X-Frame-Options','DENY');res.set('Content-Security-Policy',"frame-ancestors 'none'");
    return res.sendFile(path.join(__dirname,'zorvi-native-player-preview.html'));
  }));
  // Public read-only policy for the existing player. No admin data or repair reason is exposed.
  app.get('/api/player/source-policy',asyncHandler(async(req,res)=>{
    res.set('Cache-Control','public, max-age=15');
    const type=String(req.query.media_type||''),id=numId(req.query.media_id);
    const season=Number(req.query.season||0),episode=Number(req.query.episode||0);
    if(!['movie','tv'].includes(type)||!id||Number(id)>2147483647||
       !Number.isInteger(season)||season<0||season>999||
       !Number.isInteger(episode)||episode<0||episode>999 ||
       (type==='movie'&&(season!==0||episode!==0)))
      return res.status(400).json({error:'Invalid title or episode'});
    const [blockedRows,defaultRows]=await Promise.all([
      query(`SELECT DISTINCT provider FROM ${sourceTable(req)}
        WHERE media_type=$1 AND media_id=$2 AND
          ((season=0 AND episode=0) OR (season=$3 AND episode=$4))`,
        [type,id,season,episode]),
      query(`SELECT provider,season,episode FROM ${defaultTable(req)}
        WHERE media_type=$1 AND media_id=$2 AND
          ((season=0 AND episode=0) OR (season=$3 AND episode=$4))
        ORDER BY CASE WHEN season=$3 AND episode=$4 AND season>0 THEN 0 ELSE 1 END LIMIT 2`,
        [type,id,season,episode])
    ]);
    const blocked=blockedRows.rows.map(r=>r.provider).filter(p=>STREAM_PROVIDERS.has(p));
    const chosen=defaultRows.rows.find(r=>STREAM_PROVIDERS.has(r.provider)&&!blocked.includes(r.provider));
    const policy={blocked,default_provider:chosen?.provider||null};
    // Nonblocking health snapshot for both websites; staff overrides still take priority.
    if(staffHost(req)){
      policy.reliability=healthPreview.read(String(req.query.device||''));
    }
    if(staffHost(req)&&!chosen){
      // A recent, sustained playback signal is a provisional default, never an admin override.
      // Exclude attempts without matching selection + automatic start evidence, or with later failures.
      try{
        const device=['web','mobile','fire_tv'].includes(String(req.query.device))?String(req.query.device):'web';
        const evidence=await query(`WITH recent AS (
          SELECT provider,event,device,attempt_id,user_id,guest_id,at_ms
          FROM zorvi_playback_events
          WHERE media_type=$1 AND media_id=$2 AND season=$3 AND episode=$4
            AND at_ms >= $5 AND event IN ('selected','confirmed_start',$7,'provider_error','reported_failure')
        ), verified AS (
          SELECT v.provider,v.device,v.at_ms FROM recent v
          WHERE v.event=$7 AND (v.user_id IS NOT NULL OR v.guest_id IS NOT NULL)
            AND EXISTS (SELECT 1 FROM recent s WHERE s.provider=v.provider AND s.attempt_id=v.attempt_id AND s.device=v.device AND s.user_id IS NOT DISTINCT FROM v.user_id AND s.guest_id IS NOT DISTINCT FROM v.guest_id AND s.event='selected' AND s.at_ms<=v.at_ms-8000)
            AND EXISTS (SELECT 1 FROM recent s WHERE s.provider=v.provider AND s.attempt_id=v.attempt_id AND s.device=v.device AND s.user_id IS NOT DISTINCT FROM v.user_id AND s.guest_id IS NOT DISTINCT FROM v.guest_id AND s.event='confirmed_start' AND s.at_ms<=v.at_ms)
        )
        SELECT v.provider,MAX(v.at_ms) AS last_success,BOOL_OR(v.device=$6) AS same_device
        FROM verified v WHERE NOT EXISTS(SELECT 1 FROM recent f WHERE f.provider=v.provider AND f.device=$6 AND f.at_ms>=v.at_ms AND f.event IN ('provider_error','reported_failure'))
        GROUP BY v.provider ORDER BY same_device DESC,last_success DESC LIMIT 20`,[type,id,season,episode,Date.now()-3*86400000,device,stageHost(req)?'verified_progress':'verified_progress_live']);
        policy.verified_provider=evidence.rows.find(r=>STREAM_PROVIDERS.has(r.provider)&&!blocked.includes(r.provider))?.provider||null;
      }catch(_){policy.verified_provider=null;}
    }
    res.json(policy);
  }));
  app.get('/api/staff/playback-health-preview',...staff,asyncHandler(async(req,res)=>{
    if(!staffHost(req))return res.status(404).json({error:'Not found'});
    if(!permitted(req.staffRole,'playback'))return res.status(403).json({error:'Playback access required'});
    const snapshot=healthPreview.snapshot();
    res.json({status:snapshot?'ready':'collecting',as_of:snapshot?.at||null,devices:snapshot?.scores||{},coverage:'Confirmed starts and explicit provider errors only; unconfirmed embeds are excluded.'});
  }));
  app.get('/api/staff/source-policy',...staff,asyncHandler(async(req,res)=>{
    if(!permitted(req.staffRole,'repair')&&!permitted(req.staffRole,'playback'))
      return res.status(403).json({error:'Content repair access required'});
    const type=String(req.query.media_type||''),id=numId(req.query.media_id);
    if(!['movie','tv'].includes(type)||!id||Number(id)>2147483647)
      return res.status(400).json({error:'Enter a valid movie or series ID'});
    const [result,defaults]=await Promise.all([
      query(`SELECT media_type,media_id,season,episode,provider,reason,updated_at
        FROM ${sourceTable(req)} WHERE media_type=$1 AND media_id=$2
        ORDER BY season,episode,provider LIMIT 120`,[type,id]),
      query(`SELECT media_type,media_id,season,episode,provider,reason,updated_at
        FROM ${defaultTable(req)} WHERE media_type=$1 AND media_id=$2
        ORDER BY season,episode LIMIT 120`,[type,id])
    ]);
    const serialise=x=>({...x,media_id:String(x.media_id),updated_at:Number(x.updated_at)});
    res.json({blocks:result.rows.map(serialise),defaults:defaults.rows.map(serialise),
      allowed_providers:[...STREAM_PROVIDERS]});
  }));
  app.put('/api/staff/source-policy',...staff,asyncHandler(async(req,res)=>{
    if(!permitted(req.staffRole,'repair')&&!permitted(req.staffRole,'playback'))
      return res.status(403).json({error:'Content repair access required'});
    const body=req.body||{},type=String(body.media_type||''),id=numId(body.media_id),
      provider=String(body.provider||''),
      season=Number(body.season??0),episode=Number(body.episode??0),
      disabled=body.disabled,reason=text(body.reason,350);
    if(!['movie','tv'].includes(type)||!id||Number(id)>2147483647||
       !STREAM_PROVIDERS.has(provider)||typeof disabled!=='boolean'||
       !Number.isInteger(season)||season<0||season>999||
       !Number.isInteger(episode)||episode<0||episode>999||
       (type==='movie'&&(season!==0||episode!==0))||
       (type==='tv'&&((season===0)!==(episode===0)))||
       (disabled&&(reason.length<8||reason.length>350)))
      return res.status(400).json({error:'Enter a valid title, provider, episode and reason (at least 8 characters)'});
    if(disabled){
      await query(`INSERT INTO ${sourceTable(req)}
        (media_type,media_id,season,episode,provider,reason,updated_by,updated_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (media_type,media_id,season,episode,provider) DO UPDATE SET
        reason=EXCLUDED.reason,updated_by=EXCLUDED.updated_by,updated_at=EXCLUDED.updated_at`,
        [type,id,season,episode,provider,reason,req.user.id,Date.now()]);
    }else{
      await query(`DELETE FROM ${sourceTable(req)} WHERE media_type=$1 AND media_id=$2
        AND season=$3 AND episode=$4 AND provider=$5`,
        [type,id,season,episode,provider]);
    }
    await audit(req,disabled?'provider_paused':'provider_restored',type+'-'+id,
      provider+(season?' S'+season+'E'+episode:' (all)'));
    res.json({ok:true,provider,disabled,applies_to:'new player selections'});
  }));
  // Content staff choose the first source for a particular movie, whole series or episode.
  // This is editorial routing, never a provider URL or arbitrary embed injection.
  app.put('/api/staff/source-default',...staff,asyncHandler(async(req,res)=>{
    if(!permitted(req.staffRole,'repair')&&!permitted(req.staffRole,'playback'))
      return res.status(403).json({error:'Content repair access required'});
    const body=req.body||{},type=String(body.media_type||''),id=numId(body.media_id),
      season=Number(body.season??0),episode=Number(body.episode??0),
      provider=String(body.provider||''),enabled=body.enabled,reason=text(body.reason,350);
    if(!['movie','tv'].includes(type)||!id||Number(id)>2147483647||
      typeof enabled!=='boolean'||!Number.isInteger(season)||season<0||season>999||
      !Number.isInteger(episode)||episode<0||episode>999||
      (type==='movie'&&(season!==0||episode!==0))||
      (type==='tv'&&((season===0)!==(episode===0)))||
      (enabled&&(!STREAM_PROVIDERS.has(provider)||reason.length<8||reason.length>350)))
      return res.status(400).json({error:'Choose a valid title, episode and configured source with a reason (8–350 characters)'});
    if(enabled){
      const blocked=await query(`SELECT 1 FROM ${sourceTable(req)}
        WHERE media_type=$1 AND media_id=$2 AND provider=$5
          AND ((season=0 AND episode=0) OR (season=$3 AND episode=$4)) LIMIT 1`,
        [type,id,season,episode,provider]);
      if(blocked.rowCount)return res.status(409).json({error:'That source is currently paused for this title or episode. Restore it first.'});
      await query(`INSERT INTO ${defaultTable(req)}
        (media_type,media_id,season,episode,provider,reason,updated_by,updated_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8)
        ON CONFLICT (media_type,media_id,season,episode)
        DO UPDATE SET provider=EXCLUDED.provider,reason=EXCLUDED.reason,
          updated_by=EXCLUDED.updated_by,updated_at=EXCLUDED.updated_at`,
        [type,id,season,episode,provider,reason,req.user.id,Date.now()]);
    }else{
      await query(`DELETE FROM ${defaultTable(req)}
        WHERE media_type=$1 AND media_id=$2 AND season=$3 AND episode=$4`,
        [type,id,season,episode]);
    }
    await audit(req,enabled?'title_default_changed':'title_default_reset',type+'-'+id,
      (enabled?provider:'site default')+(season?' S'+season+'E'+episode:' (whole title)'));
    res.json({ok:true,provider:enabled?provider:null,enabled,applies_to:'future title/episode playback'});
  }));
  app.get('/api/staff/me',...staff,(req,res)=>{
    res.json({role:req.staffRole,owner:req.staffRole==='owner',
      permissions:ROLE_PERMISSIONS[req.staffRole]||[],
      host:String(req.get('host')||'').split(':')[0].toLowerCase(),
      note:'Owner-only staff access management; no source code access.'});
  });
  app.get('/api/staff/dashboard',...staff,asyncHandler(async(req,res)=>{
    const types=(ROLE_PERMISSIONS[req.staffRole]||[]).filter(x=>CASE_TYPES.includes(x));
    const now=Date.now();
    const regular=stageHost(req)?' AND owner_escalated_at IS NULL':'';
    const [summary,recent,due,requests,newReports]=await Promise.all([
      query(`SELECT status,priority,type,COUNT(*)::integer AS total FROM zorvi_staff_cases
        WHERE type=ANY($1::text[])${regular} GROUP BY status,priority,type`,[types]),
      query(`${CASE_SELECT} WHERE c.type=ANY($1::text[])${stageHost(req)?" AND c.owner_escalated_at IS NULL AND c.status NOT IN ('resolved','closed') ORDER BY CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, c.due_at ASC NULLS LAST, c.updated_at DESC,c.id DESC":" ORDER BY c.updated_at DESC,c.id DESC"} LIMIT 8`,[types]),
      query(`SELECT COUNT(*)::integer AS count FROM zorvi_staff_cases
        WHERE type=ANY($1::text[])${regular} AND status NOT IN ('resolved','closed') AND
        (due_at<$2 OR (due_at IS NULL AND created_at<$3))`,[types,now,now-48*3600000]),
      permitted(req.staffRole,'request')?query(`SELECT COUNT(*)::integer AS count
        FROM zorvi_title_requests WHERE status='pending'`):Promise.resolve({rows:[{count:null}]}),
      query(`SELECT COUNT(*)::integer AS count FROM zorvi_staff_cases
        WHERE source_type='member_report' AND status='new'
          AND type=ANY($1::text[])${regular}`,[types])
    ]);
    res.json({summary:summary.rows,recent:recent.rows.map(safeCase),
      overdue:Number(due.rows[0]?.count)||0,
      new_reports:Number(newReports.rows[0]?.count)||0,
      pending_requests:requests.rows[0]?.count==null?null:Number(requests.rows[0].count)});
  }));
  app.get('/api/staff/cases',...staff,asyncHandler(async(req,res)=>{
    const ownerQueue=req.query.owner_queue==='1';
    if(ownerQueue&&(!stageHost(req)||req.staffRole!=='owner'))return res.status(stageHost(req)?403:404).json({error:'Owner inbox unavailable'});
    const permittedTypes=(ROLE_PERMISSIONS[req.staffRole]||[]).filter(x=>CASE_TYPES.includes(x));
    const type=String(req.query.type||'all');
    if(type!=='all' && !CASE_TYPES.includes(type))return res.status(400).json({error:'Invalid queue'});
    if(type!=='all' && !permittedTypes.includes(type))return res.status(403).json({error:'Queue access denied'});
    const types=type==='all'?permittedTypes:[type];
    const status=String(req.query.status||'all');
    if(status!=='all'&&!(stageHost(req)&&status==='open')&&!STATUSES.includes(status))return res.status(400).json({error:'Invalid status'});
    const scope=String(req.query.assigned||'all');
    if(!['all','me','unassigned'].includes(scope))return res.status(400).json({error:'Invalid assignment filter'});
    const origin=String(req.query.origin||'all');
    if(!['all','member_report','manual','title_request'].includes(origin))
      return res.status(400).json({error:'Invalid source filter'});
    const search=text(req.query.q,100).slice(0,100);
    const page=Math.min(500,Math.max(1,parseInt(req.query.page,10)||1));
    const filter=`WHERE c.type=ANY($1::text[]) AND ($2::text='all' OR c.status=$2 OR ($2='open' AND c.status NOT IN ('resolved','closed')))
      AND ($3::text='all' OR ($3='me' AND c.assigned_to=$4) OR ($3='unassigned' AND c.assigned_to IS NULL))
      AND ($5::text='' OR c.title ILIKE '%'||$5||'%' OR c.description ILIKE '%'||$5||'%')
      AND ($6::text='all' OR c.source_type=$6)${stageHost(req)?(ownerQueue?" AND c.owner_escalated_at IS NOT NULL AND c.status NOT IN ('resolved','closed')":" AND (c.owner_escalated_at IS NULL OR c.status IN ('resolved','closed'))"):''}`;
    const args=[types,status,scope,req.user.id,search,origin];
    if(ownerQueue&&req.query.summary==='1'){
      const count=await query(`SELECT COUNT(*)::integer AS n FROM zorvi_staff_cases c ${filter}`,args);
      return res.json({total:Number(count.rows[0]?.n)||0});
    }
    const [counts,rows]=await Promise.all([
      query(`SELECT COUNT(*)::integer AS n FROM zorvi_staff_cases c ${filter}`,args),
      query(`${CASE_SELECT} ${filter} ORDER BY
        CASE c.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END,
        c.updated_at DESC,c.id DESC LIMIT 25 OFFSET $7`,[...args,(page-1)*25])
    ]);
    const total=Number(counts.rows[0]?.n)||0;
    res.json({cases:rows.rows.map(safeCase),total,page,pages:Math.max(1,Math.ceil(total/25))});
  }));
  app.post('/api/staff/cases',...staff,asyncHandler(async(req,res)=>{
    const type=String(req.body?.type||'');
    if(!CASE_TYPES.includes(type))return res.status(400).json({error:'Choose a valid queue'});
    if(!allowType(req,res,type))return;
    const title=text(req.body?.title,160),description=text(req.body?.description,2500);
    if(title.length<3||title.length>160||description.length>2500)return res.status(400).json({error:'Title must be 3–160 characters and details 2500 or fewer'});
    const priority=PRIORITIES.includes(req.body?.priority)?req.body.priority:'normal';
    const now=Date.now();
    const result=await query(`INSERT INTO zorvi_staff_cases
      (type,title,description,priority,created_by,created_at,updated_at)
      VALUES($1,$2,$3,$4,$5,$6,$6) RETURNING id`,
      [type,title,description,priority,req.user.id,now]);
    await audit(req,'case_created',result.rows[0].id,type);
    res.status(201).json({ok:true,id:String(result.rows[0].id)});
  }));
  app.get('/api/staff/cases/:id',...staff,asyncHandler(async(req,res)=>{
    const id=numId(req.params.id);
    if(!id)return res.status(400).json({error:'Invalid case'});
    const row=await query(`${CASE_SELECT} WHERE c.id=$1`,[id]);
    if(!row.rowCount)return res.status(404).json({error:'Case not found'});
    if(!allowType(req,res,row.rows[0].type))return;
    const notes=await query(`SELECT n.id,n.body,n.created_at,u.email AS author
      FROM zorvi_staff_notes n LEFT JOIN users u ON u.id=n.author_id
      WHERE n.case_id=$1 ORDER BY n.created_at DESC,n.id DESC LIMIT 60`,[id]);
    const messages=await query(`SELECT m.id,m.body,m.sender_kind,m.created_at,u.email AS sender_email
      FROM zorvi_staff_messages m LEFT JOIN users u ON u.id=m.sender_id
      WHERE m.case_id=$1 ORDER BY m.created_at ASC,m.id ASC LIMIT 100`,[id]);
    res.json({case:safeCase(row.rows[0]),notes:notes.rows.map(n=>({
      id:String(n.id),body:n.body,author:n.author||'Former staff',
      created_at:Number(n.created_at)
    })),messages:messages.rows.map(m=>({id:String(m.id),body:m.body,sender_kind:m.sender_kind,
      sender:m.sender_kind==='staff'?(m.sender_email||'Zorvi Staff'):'Member',created_at:Number(m.created_at)}))});
  }));
  // A staff member can attach an unlinked member report to the correct catalog title.
  // This is validated and audited; members never gain access to this endpoint.
  app.patch('/api/staff/cases/:id/media',...staff,asyncHandler(async(req,res)=>{
    const caseId=numId(req.params.id),body=req.body||{};
    if(!caseId)return res.status(400).json({error:'Invalid report ID'});
    const found=await query('SELECT type,source_type FROM zorvi_staff_cases WHERE id=$1',[caseId]);
    if(!found.rowCount)return res.status(404).json({error:'Report not found'});
    // A miscategorised support report may be linked explicitly, without changing its queue or role.
    const supportLink=stageHost(req)&&body.link_support_playback===true&&found.rows[0].type==='support';
    if((!['repair','playback'].includes(found.rows[0].type)&&!supportLink)||
      found.rows[0].source_type!=='member_report'||!permitted(req.staffRole,found.rows[0].type)||
      (!permitted(req.staffRole,'repair')&&!permitted(req.staffRole,'playback')))
      return res.status(403).json({error:'Only authorized staff may link playback reports'});
    const type=String(body.media_type||''),id=numId(body.media_id),
      season=Number(body.season??0),episode=Number(body.episode??0),
      mediaTitle=text(body.media_title,180);
    if(!['movie','tv'].includes(type)||!id||Number(id)>2147483647||
      !Number.isInteger(season)||season<0||season>999||
      !Number.isInteger(episode)||episode<0||episode>999||
      (type==='movie'&&(season!==0||episode!==0))||
      (type==='tv'&&((season===0)!==(episode===0))))
      return res.status(400).json({error:'Choose a valid film or episode'});
    const guard=stageHost(req)?(req.staffRole==='owner'?" AND status NOT IN ('resolved','closed')":" AND status NOT IN ('resolved','closed') AND owner_escalated_at IS NULL"):'';
    const result=await query(`UPDATE zorvi_staff_cases
      SET media_type=$2,media_id=$3,season_number=$4,episode_number=$5,
        media_title=$6,updated_at=$7 WHERE id=$1${guard} RETURNING id`,
      [caseId,type,id,season,episode,mediaTitle,Date.now()]);
    if(!result.rowCount)return res.status(409).json({error:'Ticket is closed or awaiting the owner. Refresh before changing it.'});
    await audit(req,'report_title_linked',caseId,type+'-'+id+(season?'-s'+season+'e'+episode:''));
    res.json({ok:true,media_type:type,media_id:id,season,episode});
  }));
  app.patch('/api/staff/cases/:id',...staff,asyncHandler(async(req,res)=>{
    const id=numId(req.params.id);
    if(!id)return res.status(400).json({error:'Invalid case'});
    const found=await query('SELECT type FROM zorvi_staff_cases WHERE id=$1',[id]);
    if(!found.rowCount)return res.status(404).json({error:'Case not found'});
    if(!allowType(req,res,found.rows[0].type))return;
    const body=req.body||{},status=body.status,priority=body.priority;
    if(stageHost(req)&&body.pass_to_owner===true){
      if(req.staffRole==='owner'&&body.owner_review!==true)return res.status(400).json({error:'You are already the owner'});
      if(body.owner_review===true&&req.staffRole!=='owner')return res.status(403).json({error:'Owner review requires owner access'});
      const reason=text(body.reason||'',350);
      if(reason.length>350)return res.status(400).json({error:'Keep the escalation reason under 350 characters'});
      const result=await query(`UPDATE zorvi_staff_cases SET owner_escalated_at=$2,owner_escalation_reason=$3,updated_at=$2 WHERE id=$1 AND owner_escalated_at IS NULL AND status NOT IN ('resolved','closed') RETURNING id`,[id,Date.now(),reason]);
      if(!result.rowCount)return res.status(409).json({error:'Ticket has already been passed or resolved'});
      await audit(req,'case_passed_to_owner',id,req.staffRole==='owner'?'Owner flagged for follow-up':'Owner attention requested');
      return res.json({ok:true,id:String(result.rows[0].id)});
    }
    const ownerGuard=stageHost(req)&&req.staffRole!=='owner'?' AND owner_escalated_at IS NULL':'';
    // Quick resolution never overwrites an existing assignee, priority or due date.
    if(stageHost(req)&&body.quick_resolve===true){
      const resolution=text(body.resolution||'',1200);
      if(status!=='resolved'||resolution.length<8||resolution.length>1200)
        return res.status(400).json({error:'Enter a resolution of 8–1200 characters'});
      const result=await query(`UPDATE zorvi_staff_cases SET status='resolved',resolution=$2,updated_at=$3
        WHERE id=$1 AND status NOT IN ('resolved','closed')${ownerGuard} RETURNING id`,[id,resolution,Date.now()]);
      if(!result.rowCount)return res.status(409).json({error:'Ticket already resolved or closed. Refresh the ticket.'});
      await audit(req,'case_updated',id,'resolved/quick');
      return res.json({ok:true,id:String(result.rows[0].id)});
    }
    if(!STATUSES.includes(status)||!PRIORITIES.includes(priority))
      return res.status(400).json({error:'Choose a valid status and priority'});
    let assigned=null;
    if(body.assigned_to!==null&&body.assigned_to!==''&&body.assigned_to!==undefined){
      assigned=numId(body.assigned_to);
      if(!assigned)return res.status(400).json({error:'Invalid assignee'});
      const target=await query(`SELECT u.id,s.role FROM users u
        LEFT JOIN zorvi_admin_grants g ON g.user_id=u.id
        LEFT JOIN zorvi_staff_roles s ON s.user_id=u.id
        WHERE u.id=$1 AND (g.user_id IS NOT NULL OR u.id=$2)`,[assigned,ownerId]);
      if(!target.rowCount)return res.status(400).json({error:'Assignee must be a current admin'});
      const assignedRole=String(assigned)===ownerId?'owner':target.rows[0].role||'support';
      if(!permitted(assignedRole,found.rows[0].type))
        return res.status(400).json({error:'That staff member cannot work in this queue'});
    }
    const resolution=text(body.resolution||'',1200);
    if(resolution.length>1200)return res.status(400).json({error:'Resolution must be at most 1200 characters'});
    let dueAt=null;
    if(body.due_at!==null&&body.due_at!==undefined&&body.due_at!==''){
      dueAt=Number(body.due_at);
      if(!Number.isSafeInteger(dueAt)||dueAt<Date.now()-86400000||dueAt>Date.now()+365*86400000)
        return res.status(400).json({error:'Invalid due date'});
    }
    const result=await query(`UPDATE zorvi_staff_cases SET status=$2,priority=$3,
      assigned_to=$4,resolution=$5,due_at=$6,updated_at=$7 WHERE id=$1${ownerGuard} RETURNING id`,
      [id,status,priority,assigned,resolution,dueAt,Date.now()]);
    if(!result.rowCount)return res.status(409).json({error:'Ticket is awaiting the owner'});
    await audit(req,'case_updated',id,status+'/'+priority);
    res.json({ok:true,id:String(result.rows[0].id)});
  }));
  app.post('/api/staff/cases/:id/notes',...staff,asyncHandler(async(req,res)=>{
    const id=numId(req.params.id),body=text(req.body?.body,1500);
    if(!id||body.length<1||body.length>1500)return res.status(400).json({error:'Enter a note of 1–1500 characters'});
    const row=await query('SELECT type FROM zorvi_staff_cases WHERE id=$1',[id]);
    if(!row.rowCount)return res.status(404).json({error:'Case not found'});
    if(!allowType(req,res,row.rows[0].type))return;
    const now=Date.now();
    await query(`INSERT INTO zorvi_staff_notes(case_id,author_id,body,created_at) VALUES($1,$2,$3,$4)`,
      [id,req.user.id,body,now]);
    await query('UPDATE zorvi_staff_cases SET updated_at=$2 WHERE id=$1',[id,now]);
    await audit(req,'case_note',id,'Staff-only note');
    res.status(201).json({ok:true});
  }));
  app.post('/api/staff/cases/:id/reply',...staff,asyncHandler(async(req,res)=>{
    const id=numId(req.params.id),body=text(req.body?.body,1200);
    if(!id||body.length<1||body.length>1200)
      return res.status(400).json({error:'Enter a reply of 1–1200 characters'});
    const found=await query('SELECT type,source_type,reporter_id FROM zorvi_staff_cases WHERE id=$1',[id]);
    if(!found.rowCount)return res.status(404).json({error:'Case not found'});
    const item=found.rows[0];
    if(!allowType(req,res,item.type))return;
    if(item.source_type!=='member_report'||!item.reporter_id)
      return res.status(409).json({error:'This case has no member conversation'});
    const now=Date.now();
    await query(`INSERT INTO zorvi_staff_messages(case_id,sender_id,sender_kind,body,created_at)
      VALUES($1,$2,'staff',$3,$4)`,[id,req.user.id,body,now]);
    await query('UPDATE zorvi_staff_cases SET updated_at=$2 WHERE id=$1',[id,now]);
    await audit(req,'member_reply',id,'Staff response posted');
    res.status(201).json({ok:true});
  }));
  app.get('/api/staff/requests',...staff,asyncHandler(async(req,res)=>{
    if(!allowType(req,res,'request'))return;
    const status=String(req.query.status||'pending');
    if(!['all','pending','planned','added','declined'].includes(status))return res.status(400).json({error:'Invalid request status'});
    const page=Math.min(200,Math.max(1,parseInt(req.query.page,10)||1));
    const where=status==='all'?'':'WHERE r.status=$1';
    const args=status==='all'?[]:[status];
    const [rows,total]=await Promise.all([
      query(`SELECT r.id,r.media_type,r.title,r.note,r.release_year,r.status,r.created_at,
        u.email AS requester_email,c.id AS case_id
        FROM zorvi_title_requests r LEFT JOIN users u ON u.id=r.user_id
        LEFT JOIN zorvi_staff_cases c ON c.source_type='title_request' AND c.source_id=r.id
        ${where} ORDER BY r.created_at DESC,r.id DESC LIMIT 20 OFFSET $${args.length+1}`,
        [...args,(page-1)*20]),
      query(`SELECT COUNT(*)::integer AS n FROM zorvi_title_requests r ${where}`,args)
    ]);
    const n=Number(total.rows[0]?.n)||0;
    res.json({requests:rows.rows.map(x=>({...x,id:String(x.id),
      case_id:x.case_id==null?null:String(x.case_id),created_at:Number(x.created_at)})),
      page,pages:Math.max(1,Math.ceil(n/20)),total:n,
      note:'Changing a request status updates its real member-facing status. Mark Added only when confirmed.'});
  }));
  app.patch('/api/staff/requests/:id/status',...staff,asyncHandler(async(req,res)=>{
    if(!allowType(req,res,'request'))return;
    const id=numId(req.params.id),status=String(req.body?.status||'');
    if(!id||!['pending','planned','added','declined'].includes(status))
      return res.status(400).json({error:'Choose a valid request and status'});
    // Same atomic member notification semantics as the existing Admin Studio.
    const result=await query(`WITH updated AS (
      UPDATE zorvi_title_requests SET status=$2,updated_at=$3,handled_by=$4 WHERE id=$1
        RETURNING id,status,user_id
      ), notified AS (
        INSERT INTO zorvi_title_request_notices(request_id,user_id,created_at)
        SELECT id,user_id,$3 FROM updated WHERE status='added' AND user_id IS NOT NULL
        ON CONFLICT(request_id) DO NOTHING RETURNING request_id
      ) SELECT updated.id,updated.status,EXISTS(SELECT 1 FROM notified) AS requester_notified
      FROM updated`,[id,status,Date.now(),req.user.id]);
    if(!result.rowCount)return res.status(404).json({error:'Request not found'});
    await audit(req,'request_status',id,status);
    res.json({ok:true,id,status,requester_notified:result.rows[0].requester_notified===true});
  }));
  app.post('/api/staff/requests/:id/track',...staff,asyncHandler(async(req,res)=>{
    if(!allowType(req,res,'request'))return;
    const id=numId(req.params.id);
    if(!id)return res.status(400).json({error:'Invalid request'});
    const request=await query(`SELECT id,title,note,media_type,release_year
      FROM zorvi_title_requests WHERE id=$1`,[id]);
    if(!request.rowCount)return res.status(404).json({error:'Request not found'});
    const item=request.rows[0],now=Date.now();
    const result=await query(`INSERT INTO zorvi_staff_cases
      (type,title,description,status,priority,source_type,source_id,created_by,created_at,updated_at)
      VALUES('request',$1,$2,'new','normal','title_request',$3,$4,$5,$5)
      ON CONFLICT DO NOTHING RETURNING id`,
      [`${item.media_type==='feature'?'Feature':item.media_type==='tv'?'Series':'Movie'} request: ${item.title}`.slice(0,160),
        text(item.note||'',2500),id,req.user.id,now]);
    const existing=result.rows[0]|| (await query(`SELECT id FROM zorvi_staff_cases WHERE
      source_type='title_request' AND source_id=$1`,[id])).rows[0];
    if(result.rowCount)await audit(req,'request_tracked',existing.id,'Original request untouched');
    res.json({ok:true,id:String(existing.id),existing:!result.rowCount});
  }));
  // Owner-only lookup of registered members to promote, without exposing all member emails to staff.
  app.get('/api/staff/team/candidates',...staff,asyncHandler(async(req,res)=>{
    if(req.staffRole!=='owner')return res.status(403).json({error:'Owner access required'});
    const search=text(req.query.q,100).toLowerCase();
    if(search.length<3)return res.json({members:[]});
    const result=await query(`SELECT u.id,u.email FROM users u
      LEFT JOIN zorvi_admin_grants g ON g.user_id=u.id
      WHERE u.id<>$1 AND g.user_id IS NULL AND LOWER(u.email) LIKE '%'||$2||'%'
      ORDER BY u.email LIMIT 12`,[ownerId,search]);
    res.json({members:result.rows.map(u=>({id:String(u.id),email:u.email}))});
  }));
  // Owner-only real admin grants: granting access here is exactly equivalent to Admin Studio.
  app.put('/api/staff/team/:id/access',...staff,asyncHandler(async(req,res)=>{
    if(req.staffRole!=='owner')return res.status(403).json({error:'Only the owner can grant admin access'});
    const id=numId(req.params.id),access=String(req.body?.access||''),
      role=String(req.body?.role||'support');
    if(!id||id===ownerId||String(req.user.id)===id||
       !['admin','member'].includes(access)||(access==='admin'&&!ROLES.includes(role)))
      return res.status(400).json({error:'Choose a valid member, access level and staff role'});
    await transaction(async client=>{
      const target=await client.query('SELECT id,email FROM users WHERE id=$1 FOR UPDATE',[id]);
      if(!target.rowCount)throw Object.assign(Error('Member not found'),{status:404});
      if(access==='admin'){
        await client.query(`INSERT INTO zorvi_admin_grants(user_id,granted_by,granted_at)
          VALUES($1,$2,$3) ON CONFLICT(user_id) DO NOTHING`,[id,req.user.id,Date.now()]);
        await client.query(`INSERT INTO zorvi_staff_roles(user_id,role,updated_by,updated_at)
          VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET
          role=EXCLUDED.role,updated_by=EXCLUDED.updated_by,updated_at=EXCLUDED.updated_at`,
          [id,role,req.user.id,Date.now()]);
      }else{
        await client.query('DELETE FROM zorvi_admin_grants WHERE user_id=$1',[id]);
        await client.query('DELETE FROM zorvi_staff_roles WHERE user_id=$1',[id]);
        await client.query(`UPDATE zorvi_staff_cases SET assigned_to=NULL,
          status=CASE WHEN status='assigned' THEN 'new' ELSE status END,updated_at=$2
          WHERE assigned_to=$1`,[id,Date.now()]);
        await client.query('DELETE FROM sessions WHERE user_id=$1',[id]);
      }
      await client.query(`INSERT INTO zorvi_admin_audit
        (actor_id,actor_email,action,target_id,detail,at_ms)
        VALUES($1,$2,$3,$4,$5,$6)`,
        [req.user.id,req.user.email,access==='admin'?'admin_granted':'admin_revoked',id,'Staff Center',Date.now()]);
    });
    await audit(req,access==='admin'?'staff_promoted':'staff_demoted',id,access==='admin'?role:'member');
    res.json({ok:true,id,access,role:access==='admin'?role:null});
  }));
  app.get('/api/staff/team',...staff,asyncHandler(async(req,res)=>{
    const result=await query(`SELECT u.id,u.email,COALESCE(r.role,'support') AS role,
      (SELECT COUNT(*)::integer FROM zorvi_staff_cases c WHERE c.assigned_to=u.id
       AND c.status NOT IN('closed','resolved')) AS open_cases
      FROM zorvi_admin_grants g JOIN users u ON u.id=g.user_id
      LEFT JOIN zorvi_staff_roles r ON r.user_id=u.id ORDER BY u.email`);
    const team=result.rows.map(r=>({...r,id:String(r.id),open_cases:Number(r.open_cases)||0}));
    if(isOwner(req.user)){
      team.unshift({id:ownerId,email:ownerEmail,role:'owner',open_cases:0});
    } else {
      team.unshift({id:ownerId,email:'Site owner',role:'owner',open_cases:0});
    }
    res.json({team,roles:ROLES,owner:req.staffRole==='owner'});
  }));
  app.put('/api/staff/team/:id/role',...staff,asyncHandler(async(req,res)=>{
    if(req.staffRole!=='owner')return res.status(403).json({error:'Only the owner can assign staff roles'});
    const id=numId(req.params.id),role=String(req.body?.role||'');
    if(!id||id===ownerId||String(req.user.id)===id||!ROLES.includes(role))
      return res.status(400).json({error:'Choose a granted admin and a valid role'});
    const granted=await query('SELECT 1 FROM zorvi_admin_grants WHERE user_id=$1',[id]);
    if(!granted.rowCount)return res.status(404).json({error:'This user is not an admin'});
    await query(`INSERT INTO zorvi_staff_roles(user_id,role,updated_by,updated_at)
      VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET
      role=EXCLUDED.role,updated_by=EXCLUDED.updated_by,updated_at=EXCLUDED.updated_at`,
      [id,role,req.user.id,Date.now()]);
    await audit(req,'staff_role_changed',id,role);
    res.json({ok:true,id,role,scope:'staff_center_permissions'});
  }));
  // Resolve catalog identities for staff cards, not anonymous per-server statistics.
  // A small, expiring cache prevents a burst of requests when multiple admins open the queue.
  const titleCache = new Map();
  async function describeMedia(mediaType, mediaId) {
    const valid=['movie','tv'].includes(mediaType)&&numId(mediaId)&&Number(mediaId)<=2147483647;
    if(!valid)return null;
    const key=mediaType+':'+mediaId,now=Date.now(),hit=titleCache.get(key);
    if(hit&&hit.until>now)return hit.data;
    const fallback={title:(mediaType==='movie'?'Movie':'Series')+' #'+mediaId,kind:mediaType==='movie'?'Movie':'Series',verified:false};
    if(typeof tmdb!=='function')return fallback;
    try{
      const data=await tmdb('/'+mediaType+'/'+mediaId);
      const title=text(data?.title||data?.name,180)||fallback.title;
      const anime=mediaType==='tv'&&data?.original_language==='ja'&&
        Array.isArray(data?.genres)&&data.genres.some(g=>Number(g.id)===16);
      const item={title,kind:anime?'Anime':mediaType==='movie'?'Movie':'Series',verified:true};
      if(titleCache.size>160)titleCache.clear();
      titleCache.set(key,{until:now+1800000,data:item});
      return item;
    }catch(_){
      titleCache.set(key,{until:now+120000,data:fallback});
      return fallback;
    }
  }
  app.get('/api/staff/playback',...staff,asyncHandler(async(req,res)=>{
    if(!allowType(req,res,'playback'))return;
    const days=req.query.days==='30'?30:7,since=Date.now()-days*86400000;
    const [cases,events]=await Promise.all([
      query(`SELECT id,title,description,status,created_at,media_type,media_id,
          season_number AS season,episode_number AS episode,media_title,reported_provider,
          reporter_guest_id IS NOT NULL AS reporter_guest
        FROM zorvi_staff_cases
        WHERE type IN ('playback','repair') AND source_type='member_report'
          AND (created_at >= $1 OR status NOT IN ('resolved','closed'))${stageHost(req)?" AND owner_escalated_at IS NULL AND status NOT IN ('resolved','closed')":""}
        ORDER BY created_at DESC LIMIT 36`,[since]),
      query(`SELECT media_type,media_id,season,episode,provider,device,
          COUNT(*) FILTER(WHERE event='reported_failure')::integer AS viewer_reports,
          COUNT(*) FILTER(WHERE event='provider_error')::integer AS provider_errors,
          MAX(at_ms) AS last_seen
        FROM zorvi_playback_events
        WHERE at_ms >= $1 AND event IN ('reported_failure','provider_error')
        GROUP BY media_type,media_id,season,episode,provider,device
        ORDER BY viewer_reports DESC, provider_errors DESC,last_seen DESC LIMIT 48`,[since])
    ]);
    const reports=cases.rows.map(r=>({
      ...r,id:String(r.id),media_id:r.media_id==null?null:String(r.media_id),
      season:Number(r.season)||0,episode:Number(r.episode)||0,
      media_title:text(r.media_title,180),
      reported_provider:REPORT_PROVIDERS.has(r.reported_provider)?r.reported_provider:null,
      created_at:Number(r.created_at)
    }));
    const issues=events.rows.filter(r=>STREAM_PROVIDERS.has(r.provider)).map(r=>({
      media_type:r.media_type,media_id:String(r.media_id),
      season:Number(r.season)||0,episode:Number(r.episode)||0,
      provider:r.provider,device:r.device,
      viewer_reports:Number(r.viewer_reports)||0,provider_errors:Number(r.provider_errors)||0,
      last_seen:Number(r.last_seen)||0
    }));
    const distinct=new Map();
    for(const item of [...reports,...issues])
      if(['movie','tv'].includes(item.media_type)&&numId(item.media_id))
        distinct.set(item.media_type+':'+item.media_id,[item.media_type,item.media_id]);
    // Bound external metadata work; no report should vanish if the catalog API is slow.
    // The queue remains responsive even with a large number of titles.
    // Prioritize the most recent reports and signals, with a single bounded batch.
    const resolved=new Map(),entries=[...distinct.entries()].slice(0,24);
    const names=await Promise.all(entries.map(([,value])=>describeMedia(...value)));
    entries.forEach(([key],i)=>resolved.set(key,names[i]));
    const decorate=item=>{
      const info=resolved.get(item.media_type+':'+item.media_id);
      return {...item,media_title:info?.verified?info.title:(item.media_title||info?.title||'Title not linked'),
        media_kind:info?.kind||(item.media_type==='movie'?'Movie':item.media_type==='tv'?'Series':'Unlinked')};
    };
    res.json({reports:reports.map(decorate),issues:issues.map(decorate),days,
      coverage:'Includes guest and signed-in viewer reports. Player error signals do not independently verify that a stream is unavailable.'});
  }));
  app.get('/api/staff/audit',...staff,asyncHandler(async(req,res)=>{
    if(!allowType(req,res,'audit'))return;
    const r=await query(`SELECT id,actor_email,action,target_id,detail,at_ms
      FROM zorvi_staff_audit ORDER BY at_ms DESC,id DESC LIMIT 100`);
    res.json({events:r.rows.map(x=>({...x,id:String(x.id),at_ms:Number(x.at_ms)}))});
  }));
  // Any viewer can report a broken film or playback server. Account and
  // community support stay authenticated; staff replies remain member-only.
  app.post('/api/staff/report',stage,
    guestReportLimiter || ((req,res,next)=>next()),asyncHandler(async(req,res)=>{
    req.user=await userFromRequest(req);
    const type=String(req.body?.type||'');
    if(!['repair','support','playback','community'].includes(type))
      return res.status(400).json({error:'Select a report category'});
    if(!req.user&&!['repair','playback'].includes(type))
      return res.status(401).json({error:'Sign in to submit account or community support requests. Anyone can report a playback issue.'});
    const title=text(req.body?.title,160),description=text(req.body?.description,2500);
    if(title.length<3||title.length>160||description.length<8||description.length>2500)
      return res.status(400).json({error:'Add a short title and at least 8 characters of details'});
    // IDs and supported provider names are never trusted just because they
    // came from the player. No arbitrary streaming URLs are accepted.
    const mediaType=String(req.body?.media_type||''),mediaId=
      req.body?.media_id==null||req.body.media_id===''?null:numId(req.body.media_id);
    const season=Number(req.body?.season??0),episode=Number(req.body?.episode??0);
    if((mediaType||mediaId)&&(!['movie','tv'].includes(mediaType)||!mediaId||
       Number(mediaId)>2147483647||!Number.isInteger(season)||season<0||season>999||
       !Number.isInteger(episode)||episode<0||episode>999||
       (mediaType==='movie'&&(season!==0||episode!==0))||
       (mediaType==='tv'&&((season===0)!==(episode===0)))))
      return res.status(400).json({error:'Invalid selected title or episode. Remove the title reference and retry.'});
    const provider=String(req.body?.reported_provider||'');
    const mediaTitle=mediaId?text(req.body?.media_title,180):'';
    if(provider&&!REPORT_PROVIDERS.has(provider))
      return res.status(400).json({error:'Unknown streaming server'});
    const reporterId=req.user?.id||null;
    if(!reporterId&&typeof ensureGuest!=='function')
      return res.status(503).json({error:'Guest reporting is temporarily unavailable'});
    const guestId=reporterId?null:await ensureGuest(req,res);
    const now=Date.now();
    // Cap both account and anonymous browser reports at five per day.
    // The existing server-level IP limit also throttles fresh-cookie abuse.
    const r=await query(`INSERT INTO zorvi_staff_cases(type,title,description,priority,
      source_type,reporter_id,reporter_guest_id,created_at,updated_at,media_type,media_id,
      season_number,episode_number,media_title,reported_provider)
      SELECT $1,$2,$3,'normal','member_report',$4,$5,$6,$6,$8,$9,$10,$11,$12,$13
      WHERE (SELECT COUNT(*) FROM zorvi_staff_cases
        WHERE (reporter_id=$4 OR reporter_guest_id=$5)
          AND source_type='member_report' AND created_at>$7)<5
      RETURNING id`,[type,title,description,reporterId,guestId,now,now-86400000,
        mediaId?mediaType:null,mediaId,mediaId?season:0,mediaId?episode:0,
        mediaTitle,provider||null]);
    if(!r.rowCount)return res.status(429).json({error:'You have reached the daily report limit'});
    res.status(201).json({ok:true,reference:String(r.rows[0].id),guest:!reporterId});
  }));
  app.get('/api/staff/my-reports',stage,requireUser,asyncHandler(async(req,res)=>{
    const rows=await query(`SELECT c.id,c.type,c.title,c.status,c.priority,c.created_at,c.updated_at,
      (SELECT COUNT(*)::integer FROM zorvi_staff_messages m WHERE m.case_id=c.id
       AND m.sender_kind='staff') AS staff_replies
      FROM zorvi_staff_cases c WHERE c.reporter_id=$1 AND c.source_type='member_report'
      ORDER BY c.created_at DESC,c.id DESC LIMIT 50`,[req.user.id]);
    res.json({reports:rows.rows.map(r=>({...r,id:String(r.id),
      created_at:Number(r.created_at),updated_at:Number(r.updated_at)}))});
  }));
  app.get('/api/staff/my-reports/:id',stage,requireUser,asyncHandler(async(req,res)=>{
    const id=numId(req.params.id);
    if(!id)return res.status(400).json({error:'Invalid ticket'});
    const item=await query(`SELECT id,type,title,description,status,created_at,updated_at
      FROM zorvi_staff_cases WHERE id=$1 AND reporter_id=$2 AND source_type='member_report'`,
      [id,req.user.id]);
    if(!item.rowCount)return res.status(404).json({error:'Report not found'});
    const messages=await query(`SELECT id,body,sender_kind,created_at FROM zorvi_staff_messages
      WHERE case_id=$1 ORDER BY created_at ASC,id ASC LIMIT 100`,[id]);
    res.json({case:{...item.rows[0],id:String(item.rows[0].id),
      created_at:Number(item.rows[0].created_at),updated_at:Number(item.rows[0].updated_at)},
      messages:messages.rows.map(x=>({...x,id:String(x.id),created_at:Number(x.created_at)}))});
  }));
  app.post('/api/staff/my-reports/:id/reply',stage,requireUser,asyncHandler(async(req,res)=>{
    const id=numId(req.params.id),body=text(req.body?.body,1200);
    if(!id||!body||body.length>1200)return res.status(400).json({error:'Enter a reply of 1–1200 characters'});
    const owned=await query(`SELECT id FROM zorvi_staff_cases
      WHERE id=$1 AND reporter_id=$2 AND source_type='member_report' AND status NOT IN ('closed')`,
      [id,req.user.id]);
    if(!owned.rowCount)return res.status(404).json({error:'Open report not found'});
    const now=Date.now();
    const recent=await query(`SELECT COUNT(*)::integer AS n FROM zorvi_staff_messages
      WHERE case_id=$1 AND sender_kind='member' AND created_at>$2`,[id,now-86400000]);
    if(Number(recent.rows[0]?.n)>=10)
      return res.status(429).json({error:'Daily reply limit reached'});
    await query(`INSERT INTO zorvi_staff_messages(case_id,sender_id,sender_kind,body,created_at)
      VALUES($1,$2,'member',$3,$4)`,[id,req.user.id,body,now]);
    await query('UPDATE zorvi_staff_cases SET updated_at=$2 WHERE id=$1',[id,now]);
    res.status(201).json({ok:true});
  }));
  app.get('/report-issue',stage,(req,res)=>{
    res.set('Cache-Control','private, no-store').sendFile(path.join(__dirname,'zorvi-report-issue.html'));
  });
  return {initialize,stageHost,staffHost,ROLE_PERMISSIONS};
};
