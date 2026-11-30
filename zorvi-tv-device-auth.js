'use strict';
/** TV device authorization for Zorvi, registered from server.js. */
const crypto = require('node:crypto');
const path = require('node:path');
const TTL = 10 * 60 * 1000;
const SESSION_AGE = 7 * 24 * 60 * 60 * 1000;
const h = value => crypto.createHash('sha256').update(value).digest('hex');
function makeCode() {
  // Short numeric code; a separate 256-bit device secret protects the TV session.
  return String(crypto.randomInt(0,10000)).padStart(4,'0');
}
function installTVAuth(app, {pool, query, userFromRequest, limit, setBrowserSession, observeTiming}) {
  if (!app || !pool || !query || !userFromRequest) throw Error('Missing Zorvi auth dependencies');
  const observe=typeof observeTiming==='function'?observeTiming:(_name,work)=>work();
  const safeLimit=(name,n,period)=>limit?limit(name,n,period):(_req,_res,next)=>next();
  // Five-minute pairing is enabled only for verified Zorvi site hostnames.
  const enhancedHost = req => {
    const host=String(req.get('host')||'').split(':')[0].toLowerCase();
    if(['zorvi.onrender.com','zorvi.live'].includes(host))return true;
    try{return process.env.ZORVI_ISOLATED_STAGING==='true'&&host===new URL(process.env.PUBLIC_ORIGIN).hostname;}
    catch{return false;}
  };
  const startLimit=safeLimit('tv-pair-start',12,15*60*1000), pollLimit=safeLimit('tv-pair-poll',120,60*1000), approveLimit=safeLimit('tv-pair-approve',10,15*60*1000);
  let init;
  async function ensure() {
    if (!init) init = query(`CREATE TABLE IF NOT EXISTS zorvi_tv_pairing (
      code TEXT PRIMARY KEY,
      secret_hash TEXT UNIQUE NOT NULL,
      device_name TEXT NOT NULL,
      user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,
      expires_at BIGINT NOT NULL,
      approved_at BIGINT,
      consumed_at BIGINT
    )`, [], 'db_tv_pairing_schema').catch(e=>{init=null;throw e});
    await init;
  }
  async function userFromBearer(req) {
    const match = /^Bearer ([a-f0-9]{64})$/i.exec(String(req.get('authorization')||''));
    if (!match) return {user:null, token:null};
    const result = await query(`SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.expires_at>$2`, [h(match[1].toLowerCase()),Date.now()],'db_tv_session_lookup');
    return {user:result.rows[0]||null, token:match[1].toLowerCase()};
  }
  app.get('/tv/activate', (_req,res)=>res.sendFile(path.join(__dirname,'zorvi-tv-activate.html')));
  app.post('/api/tv/device/start',startLimit,(req,res,next)=>{
    observe('tv_code_creation',async()=>{
      await ensure();
      const name = String(req.body?.deviceName||'Zorvi TV').replace(/[^a-zA-Z0-9 ._-]/g,'').slice(0,40) || 'Zorvi TV';
      const secret = crypto.randomBytes(32).toString('hex');
      const now = Date.now();
      const trial = enhancedHost(req);
      const ttl = trial ? 5 * 60 * 1000 : TTL;
      const previousSecret = String(req.body?.previousSecret||'');
      // Reuse no codes. Retry collisions; prune expired/consumed rows.
      await query('DELETE FROM zorvi_tv_pairing WHERE expires_at < $1 OR consumed_at IS NOT NULL',[now],'db_tv_pairing_cleanup');
      if (trial && /^[a-f0-9]{64}$/.test(previousSecret)) {
        await query('DELETE FROM zorvi_tv_pairing WHERE secret_hash=$1 AND user_id IS NULL AND consumed_at IS NULL',[h(previousSecret)],'db_tv_pairing_replace');
      }
      let code;
      for (let i=0;i<5;i++) {
        code=makeCode();
        const r=await query(`INSERT INTO zorvi_tv_pairing(code,secret_hash,device_name,expires_at)
          VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING code`,[code,h(secret),name,now+ttl],'db_tv_pairing_insert');
        if (r.rowCount) break;
        if (i===4) throw Error('Could not allocate pairing code');
      }
      res.status(201).json({code,deviceSecret:secret,verificationUrl:trial?'https://'+String(req.get('host')||'').split(':')[0].toLowerCase()+'/tv/activate':'https://zorvi.live/tv/activate',expiresIn:trial?300:600,pollAfter:4});
    }).catch(next);
  });
  app.post('/api/tv/device/approve',approveLimit,async (req,res,next)=>{
    try {
      const user = await userFromRequest(req); // Uses same-origin login cookie.
      if (!user) return res.status(401).json({error:'Sign in to Zorvi first.'});
      const code = String(req.body?.code||'').trim().toUpperCase().replace(/\s/g,'');
      if (!/^\d{4}$/.test(code)) return res.status(400).json({error:'Enter the code displayed on your TV.'});
      await ensure();
      const r=await query(`UPDATE zorvi_tv_pairing SET user_id=$2,approved_at=$3
        WHERE code=$1 AND expires_at>$3 AND user_id IS NULL AND consumed_at IS NULL RETURNING device_name`,
        [code,user.id,Date.now()],'db_tv_pairing_approve');
      if (!r.rowCount) return res.status(404).json({error:'Code invalid, used or expired.'});
      res.json({ok:true,deviceName:r.rows[0].device_name});
    } catch(e){next(e)}
  });
  app.post('/api/tv/device/poll',pollLimit,async (req,res,next)=>{
    const secret = String(req.body?.deviceSecret||'');
    if (!/^[a-f0-9]{64}$/.test(secret)) return res.status(400).json({error:'Invalid device authorization request.'});
    try { await ensure() } catch(e) { return next(e) }
    let client;
    try { client = await observe('db_pool_acquire',()=>pool.connect()) } catch(e) { return next(e) }
    try {
      await observe('db_tv_pairing_tx_begin',()=>client.query('BEGIN'));
      const r=await observe('db_tv_pairing_poll_lookup',()=>client.query(`SELECT * FROM zorvi_tv_pairing WHERE secret_hash=$1 FOR UPDATE`,[h(secret)]));
      const row=r.rows[0];
      if (!row || Number(row.expires_at)<=Date.now() || row.consumed_at) {
        await observe('db_tv_pairing_tx_rollback',()=>client.query('ROLLBACK'));
        return res.status(410).json({error:'Pairing expired. Start again.'});
      }
      if (!row.user_id) {await observe('db_tv_pairing_tx_rollback',()=>client.query('ROLLBACK'));return res.status(202).json({status:'pending'})}
      const token = crypto.randomBytes(32).toString('hex');
      await observe('db_tv_session_insert',()=>client.query(`INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)`,[h(token),row.user_id,Date.now()+SESSION_AGE]));
      await observe('db_tv_pairing_consume',()=>client.query(`UPDATE zorvi_tv_pairing SET consumed_at=$2 WHERE secret_hash=$1`,[h(secret),Date.now()]));
      await observe('db_tv_pairing_tx_commit',()=>client.query('COMMIT'));
      if (enhancedHost(req)) {
        // A successful poll proves possession of the TV's 256-bit, one-time
        // device secret. Native Fire TV WebViews may omit Origin or send
        // Sec-Fetch-Site: none, so requiring browser-only headers here caused
        // approval to succeed while the TV never received its login cookie.
        // The cookie is still HttpOnly, Secure, host-only and SameSite=Strict.
        res.cookie('zorvi_sid',token,{httpOnly:true,secure:true,sameSite:'strict',path:'/',maxAge:SESSION_AGE});
      } else if (setBrowserSession) setBrowserSession(req, res, token);
      res.json({status:'approved',accessToken:token,tokenType:'Bearer',expiresIn:SESSION_AGE/1000});
    } catch(e){await observe('db_tv_pairing_tx_rollback',()=>client.query('ROLLBACK')).catch(()=>{});next(e)}
    finally {client.release()}
  });
  app.get('/api/tv/device/me',async(req,res,next)=>{
    try{const {user}=await userFromBearer(req);if(!user)return res.status(401).json({error:'Not signed in'});res.json({user})}catch(e){next(e)}
  });
  // Roku: existing account-owned profiles; never accept a client-selected owner.
  app.get('/api/tv/device/profiles',async(req,res,next)=>{
    if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.hostname||'').toLowerCase()))return res.status(404).end();
    res.set('Cache-Control','no-store');
    try{
      const {user}=await userFromBearer(req);
      if(!user)return res.status(401).json({error:'Not signed in'});
      const [settings,profiles]=await Promise.all([
        query('SELECT display_name,viewing_avatar FROM zorvi_profile_settings WHERE user_id=$1',[user.id]),
        query('SELECT id,name,avatar,avatar_choice FROM zorvi_viewing_profiles WHERE owner_id=$1 ORDER BY id LIMIT 4',[user.id])
      ]);
      const avatars=require('./assets/zorvi-avatar-catalog');
      const serialize=(id,name,avatar)=>({id:String(id),name:String(name).slice(0,24),avatarUrl:avatars.parse(avatar||'nova')?.image||null});
      const main=settings.rows[0]||{};
      res.json({profiles:[serialize('main',main.display_name?.trim()||String(user.email).split('@')[0],main.viewing_avatar),...profiles.rows.map(p=>serialize(p.id,p.name,p.avatar_choice||p.avatar))]});
    }catch(e){next(e)}
  });
  function publishedRokuBuild(){
    try { const v=require('./roku-published-build.json').build; return Number.isSafeInteger(v)&&v>=4&&v<=999999?v:4 } catch (_) { return 4 }
  }
  // Data-only update manifest. Never download or execute code or replace installed packages.
  app.get('/api/tv/roku/config',(req,res)=>{
    if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(String(req.hostname||'').toLowerCase()))return res.status(404).end();
    res.set('Cache-Control','no-store');
    // The native shell only consumes bounded data, never scripts, URLs or executable layouts.
    // All three TV appearances share this contract; new widget types require a package upgrade.
    res.json({schema:1,revision:2,latestBuild:publishedRokuBuild(),message:'Zorvi Roku',
      browse:{labels:['Trending','Movies','Series'],headings:['Trending now','Movies','Series']},
      player:{controlsSeconds:5},themes:[
      {name:'Original Zorvi',background:'0x100A20FF',panel:'0x1A1129FF',detail:'0x281938FF',accent:'0xDCA9FFFF',columns:4,posterWidth:160,posterHeight:212},
      {name:'Netflix style',background:'0x121212FF',panel:'0x1B1B1BFF',detail:'0x252525FF',accent:'0xE50914FF',columns:5,posterWidth:130,posterHeight:188},
      {name:'Prime style',background:'0x0B1422FF',panel:'0x152437FF',detail:'0x20364CFF',accent:'0x8FD5FFFF',columns:3,posterWidth:225,posterHeight:130}
    ]});
  });
  app.post('/api/tv/device/logout',async(req,res,next)=>{
    try{const {token}=await userFromBearer(req);if(token)await query('DELETE FROM sessions WHERE token_hash=$1',[h(token)]);res.json({ok:true})}catch(e){next(e)}
  });
  return { initialize: ensure };
}
module.exports = installTVAuth;
