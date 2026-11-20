(function(){'use strict';
var BASE='https://zorvi.live/api/tv/device';
var tokenKey='zorvi_tv_access_token';
var token=null,pollTimer=null,expiresAt=0,secret=null,alive=true;
var $=function(id){return document.getElementById(id)};
function message(t){$('account-message').textContent=t}
function showEmail(email){$('account-open').textContent=email?'Account · '+email:'Sign in';$('account-pair').hidden=!!email;$('account-signout').hidden=!email}
async function req(route,body,authorization){var r=await fetch(BASE+route,{method:body?'POST':'GET',mode:'cors',headers:Object.assign({'Accept':'application/json'},body?{'Content-Type':'application/json'}:{},authorization?{'Authorization':'Bearer '+authorization}:{}),body:body?JSON.stringify(body):undefined});var j=await r.json();if(!r.ok&&r.status!==202)throw Error(j.error||'Connection failed');return {status:r.status,data:j}}
function clearPoll(){if(pollTimer){clearTimeout(pollTimer);pollTimer=null}}
function open(){$('account-dialog').classList.add('open');$('account-close').focus();if(token)message('Checking linked account…');else message('Connect Zorvi using your phone or computer.');}
function close(){$('account-dialog').classList.remove('open');$('account-open').focus()}
async function resume(){var t=null;try{t=localStorage.getItem(tokenKey)}catch(_){ }if(!t)return;try{var r=await req('/me',null,t);token=t;showEmail(r.data.user.email);message('Connected as '+r.data.user.email)}catch(_){try{localStorage.removeItem(tokenKey)}catch(_){};token=null;showEmail(null)}}
async function start(){if(!alive)return;clearPoll();secret=null;message('Creating a one-time TV code…');$('pair-code').textContent='…';try{var r=await req('/start',{deviceName:'Zorvi TV'});secret=r.data.deviceSecret;expiresAt=Date.now()+600000;$('pair-code').textContent=r.data.code;message('On your phone, sign in at zorvi.live/tv/activate and enter this code. It expires in ten minutes.');pollTimer=setTimeout(poll,4000)}catch(e){message(e.message);$('pair-code').textContent='—'}}
async function poll(){if(!secret||Date.now()>expiresAt){message('The TV code expired. Choose Show TV code to try again.');return}try{var r=await req('/poll',{deviceSecret:secret});if(r.data.status==='approved'){token=r.data.accessToken;secret=null;try{localStorage.setItem(tokenKey,token)}catch(_){};var a=await req('/me',null,token);showEmail(a.data.user.email);message('Signed in successfully.');$('pair-code').textContent='Connected';return} }catch(e){message(e.message);secret=null;return}pollTimer=setTimeout(poll,4000)}
async function signout(){clearPoll();secret=null;var old=token;token=null;try{localStorage.removeItem(tokenKey)}catch(_){};showEmail(null);$('pair-code').textContent='—';message('Signed out of this TV.');if(old)try{await req('/logout',{},old)}catch(_){} }
function setup(){if(!$('account-open'))return;$('account-open').addEventListener('click',open);$('account-close').addEventListener('click',close);$('account-pair').addEventListener('click',start);$('account-signout').addEventListener('click',signout);resume();}
window.ZorviTVAccount={open:open,close:close,start:start,signout:signout};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();})();
