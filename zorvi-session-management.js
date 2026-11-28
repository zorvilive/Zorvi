'use strict';
// Manage the existing browser and paired-TV sessions without revealing token
// hashes, device fingerprints or other members' information.
module.exports=function installSessionManagement({app,query,requireUser,asyncHandler,getToken,digest,limit,isolated=()=>process.env.ZORVI_ISOLATED_STAGING==='true'}){
 const hostname=req=>String(req.get('host')||'').toLowerCase().split(':')[0];
 const stage=(req,res,next)=>['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(hostname(req))?next():res.status(404).json({error:'Not found'});
 const canRevoke=req=>isolated()||['zorvi.live','www.zorvi.live'].includes(hostname(req));
 app.get('/api/auth/sessions',stage,requireUser,asyncHandler(async(req,res)=>{
   res.set('Cache-Control','private, no-store');
   const token=getToken(req);if(!token)return res.status(401).json({error:'Please sign in'});
   const result=await query('SELECT COUNT(*)::integer AS other_sessions FROM sessions WHERE user_id=$1 AND expires_at>$2 AND token_hash<>$3',[req.user.id,Date.now(),digest(token)]);
   res.json({other_sessions:Number(result.rows[0]?.other_sessions||0),current_session:true,revocation_enabled:canRevoke(req)});
 }));
 app.post('/api/auth/sessions/revoke-others',stage,limit,requireUser,asyncHandler(async(req,res)=>{
   res.set('Cache-Control','private, no-store');
   if(!canRevoke(req))return res.status(409).json({error:'Session revocation requires an isolated staging database.'});
   const token=getToken(req);if(!token)return res.status(401).json({error:'Please sign in'});
   const result=await query('DELETE FROM sessions WHERE user_id=$1 AND token_hash<>$2',[req.user.id,digest(token)]);
   res.json({revoked:result.rowCount});
 }));
};
