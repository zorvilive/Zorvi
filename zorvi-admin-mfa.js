'use strict';
const crypto=require('node:crypto');
const ALPHABET='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_MS=30000;
function base32(buf){let bits=0,value=0,out='';for(const byte of buf){value=(value<<8)|byte;bits+=8;while(bits>=5){out+=ALPHABET[(value>>>(bits-5))&31];bits-=5}}if(bits)out+=ALPHABET[(value<<(5-bits))&31];return out;}
function totp(secret,step){const data=Buffer.alloc(8);data.writeBigUInt64BE(BigInt(step));const mac=crypto.createHmac('sha1',secret).update(data).digest(),offset=mac[mac.length-1]&15;return String((mac.readUInt32BE(offset)&0x7fffffff)%1000000).padStart(6,'0');}
function matchedStep(secret,code,now=Date.now(),last=-1){if(typeof code!=='string'||!/^\d{6}$/.test(code))return null;const step=Math.floor(now/STEP_MS);for(const candidate of [step,step-1,step+1])if(candidate>=0&&candidate>last&&crypto.timingSafeEqual(Buffer.from(totp(secret,candidate)),Buffer.from(code)))return candidate;return null;}
function seal(secret,key,userId){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from('zorvi-admin-mfa:'+userId));const body=Buffer.concat([cipher.update(secret),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64');}
function open(blob,key,userId){const raw=Buffer.from(blob,'base64');if(raw.length!==48)throw Error('Invalid MFA data');const decipher=crypto.createDecipheriv('aes-256-gcm',key,raw.subarray(0,12));decipher.setAAD(Buffer.from('zorvi-admin-mfa:'+userId));decipher.setAuthTag(raw.subarray(12,28));return Buffer.concat([decipher.update(raw.subarray(28)),decipher.final()]);}
const hashRecovery=code=>crypto.createHash('sha256').update(code).digest('hex');
function createAdminMfa({query,transaction,getToken,digest,requestContext,clock=Date.now,isolated=process.env.ZORVI_ISOLATED_STAGING==='true',productionEnabled=process.env.ZORVI_ADMIN_MFA_ENABLED==='true',keyHex=process.env.ZORVI_ADMIN_MFA_KEY||''}){
 const rawKey=/^[a-f0-9]{64}$/i.test(keyHex)?Buffer.from(keyHex,'hex'):/^[A-Za-z0-9+/]{43}=$/.test(keyHex)?Buffer.from(keyHex,'base64'):null;
 const active=isolated||productionEnabled;
 const configured=active&&rawKey?.length===32;
 if((productionEnabled||isolated&&keyHex)&&!configured)throw Error('Invalid administrator MFA encryption key');
 const key=configured?rawKey:null;
 async function initialize(){
   if(!active)return;
   await query(`CREATE TABLE IF NOT EXISTS zorvi_admin_mfa(user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,secret TEXT NOT NULL,enabled BOOLEAN NOT NULL DEFAULT FALSE,pending_until BIGINT NOT NULL,last_step BIGINT NOT NULL DEFAULT -1,recovery_hashes JSONB NOT NULL DEFAULT '[]'::jsonb)`);
   await query(`CREATE TABLE IF NOT EXISTS zorvi_admin_mfa_grants(token_hash TEXT PRIMARY KEY REFERENCES sessions(token_hash) ON DELETE CASCADE,user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires_at BIGINT NOT NULL)`);
   if(!configured&&(await query('SELECT 1 FROM zorvi_admin_mfa WHERE enabled=TRUE LIMIT 1')).rowCount)throw Error('Administrator MFA key is required for enrolled accounts');
 }
 async function allowed(user){
   if(!active)return true;
   const enrollment=(await query('SELECT enabled FROM zorvi_admin_mfa WHERE user_id=$1',[user.id])).rows[0];
   if(!enrollment?.enabled)return true;
   if(!configured)return false;
   const req=requestContext.getStore(),token=req&&getToken(req);
   if(!token)return false;
   return (await query('SELECT 1 FROM zorvi_admin_mfa_grants WHERE token_hash=$1 AND user_id=$2 AND expires_at>$3',[digest(token),user.id,clock()])).rowCount>0;
 }
 function install({app,requireUser,asyncHandler,isRoleAdmin,verifyPassword,limit}){
   const gate=(req,res,next)=>configured?next():res.status(404).json({error:'Administrator verification is not configured for this environment'});
   // Express asyncHandler in server.js does not pass next into its wrapped function.
   const roleCheck=async(req,res,next)=>{try{if(!await isRoleAdmin(req.user))return res.status(403).json({error:'Access denied'});next()}catch(e){next(e)}};
   const common=[gate,requireUser,roleCheck],protect=[...common,limit];
   async function grant(client,req){const token=getToken(req);if(!token)throw Error('Missing session');await client.query('INSERT INTO zorvi_admin_mfa_grants(token_hash,user_id,expires_at) VALUES($1,$2,$3) ON CONFLICT(token_hash) DO UPDATE SET expires_at=EXCLUDED.expires_at',[digest(token),req.user.id,clock()+12*3600000]);}
   app.get('/api/auth/admin-mfa',...common,asyncHandler(async(req,res)=>{
     const row=(await query('SELECT enabled FROM zorvi_admin_mfa WHERE user_id=$1',[req.user.id])).rows[0];
     res.json({enabled:row?.enabled===true,verified:row?.enabled===true&&await allowed(req.user)});
   }));
   app.post('/api/auth/admin-mfa/setup',...protect,asyncHandler(async(req,res)=>{
     if(!await verifyPassword(req.user.id,req.body?.password))return res.status(401).json({error:'Current password is incorrect'});
     const secret=crypto.randomBytes(20);
     const result=await query(`INSERT INTO zorvi_admin_mfa(user_id,secret,pending_until) VALUES($1,$2,$3)
       ON CONFLICT(user_id) DO UPDATE SET secret=EXCLUDED.secret,pending_until=EXCLUDED.pending_until,last_step=-1
       WHERE zorvi_admin_mfa.enabled=FALSE`,[req.user.id,seal(secret,key,req.user.id),clock()+10*60000]);
     if(!result.rowCount)return res.status(409).json({error:'Administrator verification is already enabled'});
     res.json({secret:base32(secret)});
   }));
   app.post('/api/auth/admin-mfa/confirm',...protect,asyncHandler(async(req,res)=>{
     const codes=Array.from({length:10},()=>crypto.randomBytes(12).toString('hex'));
     const success=await transaction(async client=>{
       const row=(await client.query('SELECT * FROM zorvi_admin_mfa WHERE user_id=$1 FOR UPDATE',[req.user.id])).rows[0];
       if(!row||row.enabled||Number(row.pending_until)<clock())return false;
       const step=matchedStep(open(row.secret,key,req.user.id),req.body?.code,clock());
       if(step===null)return false;
       await client.query('UPDATE zorvi_admin_mfa SET enabled=TRUE,last_step=$2,recovery_hashes=$3::jsonb WHERE user_id=$1',[req.user.id,step,JSON.stringify(codes.map(hashRecovery))]);
       await grant(client,req);return true;
     });
     if(!success)return res.status(400).json({error:'Invalid or expired setup code'});
     res.json({enabled:true,recovery_codes:codes});
   }));
   app.post('/api/auth/admin-mfa/verify',...protect,asyncHandler(async(req,res)=>{
     const code=String(req.body?.code||'').trim().toLowerCase();
     const success=await transaction(async client=>{
       const row=(await client.query('SELECT * FROM zorvi_admin_mfa WHERE user_id=$1 FOR UPDATE',[req.user.id])).rows[0];
       if(!row?.enabled)return false;
       const step=matchedStep(open(row.secret,key,req.user.id),code,clock(),Number(row.last_step));
       if(step!==null)await client.query('UPDATE zorvi_admin_mfa SET last_step=$2 WHERE user_id=$1',[req.user.id,step]);
       else{
         const hashes=Array.isArray(row.recovery_hashes)?row.recovery_hashes:[];
         if(!/^[a-f0-9]{24}$/.test(code)||!hashes.includes(hashRecovery(code)))return false;
         await client.query('UPDATE zorvi_admin_mfa SET recovery_hashes=$2::jsonb WHERE user_id=$1',[req.user.id,JSON.stringify(hashes.filter(x=>x!==hashRecovery(code)))]);
       }
       await grant(client,req);return true;
     });
     if(!success)return res.status(401).json({error:'Invalid or previously used verification code'});
     res.json({verified:true});
   }));
 }
 return {initialize,allowed,install,configured};
}
module.exports={createAdminMfa,base32,totp,matchedStep,seal,open};
