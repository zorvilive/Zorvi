'use strict';
/** TV device authorization: five-minute codes and same-origin browser sessions. */
const crypto = require('node:crypto');
const path = require('node:path');
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TTL = 5 * 60 * 1000;
const SESSION_AGE = 7 * 24 * 60 * 60 * 1000;
const h = value => crypto.createHash('sha256').update(value).digest('hex');
function makeCode() {
  let code = '';
  for (let i = 0; i < 10; i++) code += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return code.slice(0,5) + '-' + code.slice(5);
}
function installTVAuth(app, { pool, query, userFromRequest, limit, setBrowserSession }) {
  if (!app || !pool || !query || !userFromRequest) throw Error('Missing Zorvi auth dependencies');
  const safeLimit = (name,n,period) => limit ? limit(name,n,period) : (_req,_res,next)=>next();
  const startLimit = safeLimit('tv-pair-start',12,15*60*1000);
  const pollLimit = safeLimit('tv-pair-poll',120,60*1000);
  const approveLimit = safeLimit('tv-pair-approve',10,15*60*1000);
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
    )`).catch(e => {init = null;throw e;});
    await init;
  }
  async function userFromBearer(req) {
    const match = /^Bearer ([a-f0-9]{64})$/i.exec(String(req.get('authorization')||''));
    if (!match) return {user:null,token:null};
    const result = await query(`SELECT u.id,u.email FROM sessions s JOIN users u ON u.id=s.user_id
      WHERE s.token_hash=$1 AND s.expires_at>$2`,[h(match[1].toLowerCase()),Date.now()]);
    return {user:result.rows[0]||null, token:match[1].toLowerCase()};
  }
  function setSessionCookie(req, res, token) {
    // A browser session must never be issued through a third-party origin.
    // Non-browser/native clients still receive their existing Bearer response.
    const origin = String(req.get('origin')||'');
    const selfOrigin = `${req.protocol}://${req.get('host')}`;
    // GeckoView may omit Origin on same-site requests; still reject explicit cross-site origins.
    const fetchSite = String(req.get('sec-fetch-site')||'');
    if ((origin && origin !== selfOrigin) || (fetchSite && !['same-origin','none'].includes(fetchSite))) return;
    if (setBrowserSession) {
      setBrowserSession(req,res,token);
    } else {
      res.cookie('zorvi_sid',token,{
        httpOnly:true,secure:req.secure,sameSite:'strict',path:'/',maxAge:SESSION_AGE
      });
    }
    res.set('Cache-Control','no-store');
  }
  app.get('/tv/activate',(_req,res)=>res.sendFile(path.join(__dirname,'zorvi-tv-activate.html')));
  app.post('/api/tv/device/start',startLimit,async(req,res,next)=>{
    try {
      await ensure();
      const name = String(req.body?.deviceName||'Zorvi TV')
        .replace(/[^a-zA-Z0-9 ._-]/g,'').slice(0,40)||'Zorvi TV';
      const previousSecret = String(req.body?.previousSecret||'');
      const secret = crypto.randomBytes(32).toString('hex');
      const now = Date.now();
      await query('DELETE FROM zorvi_tv_pairing WHERE expires_at < $1 OR consumed_at IS NOT NULL',[now]);
      // Revokes the previous unapproved code when this device rotates.
      if (/^[a-f0-9]{64}$/.test(previousSecret)) {
        await query(`DELETE FROM zorvi_tv_pairing WHERE secret_hash=$1 AND user_id IS NULL AND consumed_at IS NULL`,
          [h(previousSecret)]);
      }
      let code;
      for (let i=0;i<5;i++) {
        code=makeCode();
        const r=await query(`INSERT INTO zorvi_tv_pairing(code,secret_hash,device_name,expires_at)
          VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING code`,
          [code,h(secret),name,now+TTL]);
        if (r.rowCount) break;
        if (i===4) throw Error('Could not allocate pairing code');
      }
      res.set('Cache-Control','no-store').status(201).json({
        code,deviceSecret:secret,verificationUrl:`${req.protocol}://${req.get('host')}/tv/activate`,expiresIn:300,pollAfter:4
      });
    } catch(error) { next(error); }
  });
  app.post('/api/tv/device/approve',approveLimit,async(req,res,next)=>{
    try {
      const user=await userFromRequest(req);
      if (!user) return res.status(401).json({error:'Sign in to Zorvi first.'});
      const code=String(req.body?.code||'').trim().toUpperCase().replace(/\s/g,'');
      if (!/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/.test(code))
        return res.status(400).json({error:'Enter the code displayed on your TV.'});
      await ensure();
      const r=await query(`UPDATE zorvi_tv_pairing SET user_id=$2,approved_at=$3
        WHERE code=$1 AND expires_at>$3 AND user_id IS NULL AND consumed_at IS NULL RETURNING device_name`,
        [code,user.id,Date.now()]);
      if (!r.rowCount) return res.status(404).json({error:'Code invalid, used or expired.'});
      res.json({ok:true,deviceName:r.rows[0].device_name});
    } catch(error) { next(error); }
  });
  app.post('/api/tv/device/poll',pollLimit,async(req,res,next)=>{
    const secret=String(req.body?.deviceSecret||'');
    if (!/^[a-f0-9]{64}$/.test(secret))
      return res.status(400).json({error:'Invalid device authorization request.'});
    try { await ensure(); } catch(error) { return next(error); }
    let client;
    try { client=await pool.connect(); } catch(error) { return next(error); }
    try {
      await client.query('BEGIN');
      const r=await client.query('SELECT * FROM zorvi_tv_pairing WHERE secret_hash=$1 FOR UPDATE',[h(secret)]);
      const row=r.rows[0];
      if (!row || Number(row.expires_at)<=Date.now() || row.consumed_at) {
        await client.query('ROLLBACK');
        return res.status(410).json({error:'Pairing expired. Start again.'});
      }
      if (!row.user_id) {
        await client.query('ROLLBACK');
        return res.status(202).json({status:'pending'});
      }
      const token=crypto.randomBytes(32).toString('hex');
      await client.query('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)',
        [h(token),row.user_id,Date.now()+SESSION_AGE]);
      await client.query('UPDATE zorvi_tv_pairing SET consumed_at=$2 WHERE secret_hash=$1',
        [h(secret),Date.now()]);
      await client.query('COMMIT');
      setSessionCookie(req,res,token);
      res.json({status:'approved',accessToken:token,tokenType:'Bearer',expiresIn:SESSION_AGE/1000});
    } catch(error) {
      await client.query('ROLLBACK').catch(()=>{});
      next(error);
    } finally { client.release(); }
  });
  app.get('/api/tv/device/me',async(req,res,next)=>{
    try {
      const {user}=await userFromBearer(req);
      if (!user) return res.status(401).json({error:'Not signed in'});
      res.json({user});
    } catch(error) { next(error); }
  });
  app.post('/api/tv/device/logout',async(req,res,next)=>{
    try {
      const {token}=await userFromBearer(req);
      if (token) await query('DELETE FROM sessions WHERE token_hash=$1',[h(token)]);
      res.json({ok:true});
    } catch(error) { next(error); }
  });
}
module.exports=installTVAuth;
