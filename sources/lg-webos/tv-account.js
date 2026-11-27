(function(){'use strict';
var BASE='https://zorvi.live/api/tv/device',KEY='zorvi_tv_access_token';
var token=null,secret=null,expires=0,timer=null,generation=0,active=false,busy=false;
var GUEST='zorvi_tv_guest',finishAfterPair=false;
var $=function(id){return document.getElementById(id)};
function say(t){$('account-message').textContent=t}
function showUser(email){$('account-open').textContent=email?'Account':'Sign in';$('account-pair').hidden=!!token;$('account-signout').hidden=!token;$('account-close').textContent=token?'Back':'Continue as guest'}
function store(value){try{if(value)localStorage.setItem(KEY,value);else localStorage.removeItem(KEY)}catch(_){}}
function cancel(){generation++;clearTimeout(timer);timer=null;secret=null;expires=0;busy=false;$('account-pair').disabled=false}
function request(route,body,auth,done){
 var xhr=new XMLHttpRequest(),finished=false;
 function finish(status,data){if(finished)return;finished=true;done(status,data||{})}
 xhr.open(body?'POST':'GET',BASE+route,true);xhr.timeout=12000;
 xhr.setRequestHeader('Accept','application/json');
 if(body)xhr.setRequestHeader('Content-Type','application/json');
 if(auth)xhr.setRequestHeader('Authorization','Bearer '+auth);
 xhr.onload=function(){var data;try{data=JSON.parse(xhr.responseText)}catch(_){}finish(xhr.status,data)};
 xhr.onerror=xhr.ontimeout=xhr.onabort=function(){finish(0,{})};
 try{xhr.send(body?JSON.stringify(body):null)}catch(_){finish(0,{})}
}
function checkAccount(current){
 var saved=token;if(!saved)return;
 request('/me',null,saved,function(status,data){
  if(current!==generation||token!==saved)return;
  if(status===200&&data.user&&data.user.email){showUser(data.user.email);say('Connected as '+data.user.email);try{localStorage.removeItem(GUEST)}catch(_){}if(active&&finishAfterPair){finishAfterPair=false;close(false)}}
  else if(status===401||status===403){finishAfterPair=false;token=null;store(null);showUser(null);open();say('Your session expired. Connect your TV again.')}
  else{showUser(null);$('account-open').textContent='Account';say('Connection temporarily unavailable. Your account is still saved. Close and reopen to retry.')}
 });
}
function open(){active=true;$('account-dialog').classList.add('open');if(token){$('account-signout').focus();say('Checking linked account…');checkAccount(generation)}else{if(!busy)say('Sign in or create an account on your phone, or continue as guest.');$('account-pair').focus()}}
function close(rememberGuest){finishAfterPair=false;if(!token&&rememberGuest!==false){try{localStorage.setItem(GUEST,'1')}catch(_){}}active=false;cancel();$('pair-code').textContent='—';$('account-dialog').classList.remove('open');$('account-open').focus()}
function expired(){cancel();$('pair-code').textContent='—';say('Code expired. Select Show TV code to get a new one.')}
function schedule(current,delay){clearTimeout(timer);if(current===generation&&active&&secret)timer=setTimeout(function(){poll(current)},delay)}
function poll(current){
 if(current!==generation||!active||!secret)return;
 if(Date.now()>=expires){expired();return}
 request('/poll',{deviceSecret:secret},null,function(status,data){
  if(current!==generation||!active)return;
  if(status===200&&data.status==='approved'&&/^[a-f0-9]{64}$/i.test(data.accessToken||'')){
   token=data.accessToken;store(token);cancel();finishAfterPair=true;showUser(null);$('account-open').textContent='Account';$('pair-code').textContent='Connected';say('Checking linked account…');checkAccount(generation);return;
  }
  if(status===410||status===400||Date.now()>=expires){expired();return}
  if(status===202){schedule(current,4000);return}
  say('Connection interrupted. Your code remains active until it expires. Retrying…');
  schedule(current,status===429?10000:4000);
 });
}
function start(){
 if(!active||busy||token)return;
 var previous=secret;cancel();var current=generation;busy=true;$('account-pair').disabled=true;$('account-close').focus();
 say('Creating a secure TV code…');$('pair-code').textContent='…';
 var body={deviceName:window.tizen?'Samsung TV':'LG webOS TV'};if(previous)body.previousSecret=previous;
 request('/start',body,null,function(status,data){
  if(current!==generation||!active)return;
  busy=false;$('account-pair').disabled=false;if(active&&document.activeElement===$('account-close'))$('account-pair').focus();
  if(status!==201||!/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/.test(data.code||'')||!/^[a-f0-9]{64}$/i.test(data.deviceSecret||'')){
   $('pair-code').textContent='—';say(status===429?'Too many attempts. Try again later.':'Could not connect. Select Show TV code to retry.');return;
  }
  secret=data.deviceSecret;var seconds=Number(data.expiresIn);if(!isFinite(seconds)||seconds<=0)seconds=300;
  expires=Date.now()+Math.min(600,seconds)*1000;$('pair-code').textContent=data.code;
  say('On your phone, sign in at zorvi.live/tv/activate and enter this code. It expires in '+Math.ceil(Math.min(600,seconds)/60)+' minutes.');
  schedule(current,Math.max(4000,Math.min(10000,(Number(data.pollAfter)||4)*1000)));
 });
}
function signout(){
 if(!token)return;
 var old=token;cancel();token=null;store(null);showUser(null);$('pair-code').textContent='—';say('Signed out on this TV.');try{localStorage.removeItem(GUEST)}catch(_){}$('account-pair').focus();
 var current=generation;
 request('/logout',{},old,function(status){if(current===generation&&status!==200)say('Signed out locally. Server sign-out could not be confirmed.');});
}
function setup(){
 if(!$('account-open'))return;
 $('account-open').addEventListener('click',open);$('account-close').addEventListener('click',close);
 $('account-pair').addEventListener('click',start);$('account-signout').addEventListener('click',signout);
 try{var saved=localStorage.getItem(KEY);if(/^[a-f0-9]{64}$/i.test(saved||''))token=saved}catch(_){}
 showUser(null);var guest=false;try{guest=localStorage.getItem(GUEST)==='1'}catch(_){}
 if(token){$('account-open').textContent='Account';checkAccount(generation)}else if(!guest)open();
}
window.ZorviTVAccount={open:open,close:close,start:start,signout:signout};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',setup);else setup();
})();
