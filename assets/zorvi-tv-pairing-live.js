/* Zorvi Fire TV: restore member sessions or enter safely as an anonymous guest. */
(() => {
  'use strict';
  // Both approved hosts use the same tested pairing logic.
  const stagingHost=/^zorvi-audit-[a-z0-9-]+\.onrender\.com$/.test(location.hostname)||['localhost','127.0.0.1'].includes(location.hostname);
  if (!['zorvi.live','www.zorvi.live','zorvi.onrender.com'].includes(location.hostname)&&!stagingHost) return;
  const staging=location.hostname==='zorvi.onrender.com'||stagingHost;
  const params=new URLSearchParams(location.search);
  const fireTvLaunch=/\bZorviTV\//i.test(navigator.userAgent)||/Fire[ -]?TV|\bAFT[A-Z0-9]*\b/i.test(navigator.userAgent||'')||params.get('tv')==='fire'||params.get('app')==='firetv'||params.get('tvremote')==='1';
  const isApp = fireTvLaunch||(staging&&(/SMART[- ]?TV|Tizen|webOS|web0S|NetCast|HbbTV|BRAVIA|Viera|Roku|GoogleTV|Android[ -]?TV|SHIELD|Vega OS|VIDAA|Vizio|Titan OS|TiVo OS/i.test(navigator.userAgent||'')||params.get('zorviSamsungApp')==='1'));
  const $ = id => document.getElementById(id);
  const noop = () => {};
  if (!isApp || !$('tvPairDialog')) {
    window.ZorviTVPairing = { isApp:false, isLocked:()=>false, onUnlock:noop, focus:noop, signOut:noop };
    return;
  }

  const dialog = $('tvPairDialog');
  const panel = dialog.querySelector('.tv-pair-panel');
  const shell = document.querySelector('.tv-shell');
  const code = $('tvPairCode'), status = $('tvPairMessage'), qr = $('tvPairQR');
  const signup = $('tvPairSignUp'), signin = $('tvPairSignIn'), oldRetry = $('tvPairRetry');
  const phoneText = $('tvPairPhoneInstructions'), qrCaption = $('tvPairQRCaption');
  const codeTtlMs = 5 * 60 * 1000;
  const pollMs = 4000;
  let locked = true, version = 0, secret = '', expires = 0;
  let timer = null, rotateTimer = null, countdownTimer = null, sessionRetryTimer = null;
  let unlockHandlers = [], mode = 'login', checking=false, starting=false, startupCheck=true, connectionFailures=0;
  let sessionUnavailable=false;

  const css = document.createElement('style');
  css.textContent = `
    .tv-pair-actions{display:flex!important;flex-wrap:wrap!important;gap:12px!important}
    .tv-pair-actions button[hidden]{display:none!important}
    .tv-pair-actions button{min-width:155px;white-space:nowrap}
    .tv-pair-dialog.tv-pair-login-startup{visibility:visible!important;color:#fff!important}
    .tv-pair-login-startup .tv-pair-panel{display:grid!important;grid-template-columns:minmax(0,1fr)!important;width:min(86vw,620px);max-width:620px!important;background:#171123!important;color:#fff!important}
    .tv-pair-login-startup .tv-pair-left{display:none!important}
    .tv-pair-login-startup .tv-pair-right{display:flex!important;flex-direction:column;align-items:stretch!important;justify-content:center;text-align:left!important;gap:12px;padding:34px 40px!important}
    .tv-pair-login-startup .tv-pair-right>:not(.tv-pair-form):not(#tvPairMessage){display:none!important}
    .tv-pair-login-startup #tvPairMessage{display:block!important;order:2;min-height:1.5em;margin:0;color:#d8cae8!important;font:500 15px/1.5 system-ui,sans-serif!important}
    .tv-pair-login-startup .tv-pair-form{order:1;max-width:none;width:100%;margin:0;gap:13px}
    .tv-pair-form-heading{display:grid;gap:5px;margin-bottom:5px}
    .tv-pair-form-brand{margin:0;color:#c4a5fd;font:800 12px/1.2 system-ui,sans-serif;letter-spacing:.18em}
    .tv-pair-form-heading h2{margin:0;color:#fff;font:750 clamp(25px,3vw,34px)/1.15 system-ui,sans-serif}
    .tv-pair-form-heading p:last-child{margin:0;color:#c8bfd4;font:400 15px/1.45 system-ui,sans-serif}
    .tv-pair-login-startup .tv-pair-form label{font-size:16px}
    .tv-pair-login-startup .tv-pair-form input{min-height:58px;padding:13px 16px;font-size:19px}
    .tv-pair-login-startup .tv-pair-form button{min-height:54px}
    .tv-pair-login-startup #tvPairSubmit{background:#7650c8;border-color:#b99af1}
    .tv-pair-login-startup .tv-pair-form button:focus-visible,.tv-pair-login-startup .tv-pair-form input:focus-visible{outline:4px solid #fff;outline-offset:3px;box-shadow:0 0 0 7px #a78bfa55}
    .tv-pair-login-startup .tv-pair-form .tv-pair-alternative{background:#29213a;border-color:#74628e}
    @media(max-width:700px){.tv-pair-login-startup .tv-pair-panel{width:92vw}.tv-pair-login-startup .tv-pair-right{padding:22px!important}.tv-pair-login-startup .tv-pair-form input{min-height:50px;font-size:17px}.tv-pair-login-startup .tv-pair-form button{min-height:48px}}
    @media(max-height:640px){.tv-pair-login-startup .tv-pair-right{padding:16px 22px!important;gap:7px}.tv-pair-login-startup .tv-pair-form{gap:7px}.tv-pair-login-startup .tv-pair-form input{min-height:42px;padding:7px 11px}.tv-pair-login-startup .tv-pair-form button{min-height:40px;padding:7px 12px}}
    .tv-pair-guest-startup .tv-pair-panel{grid-template-columns:minmax(0,1fr);max-width:560px;background:#171123!important;color:#fff!important}
    .tv-pair-guest-startup .tv-pair-left{display:none!important}
    .tv-pair-guest-startup .tv-pair-right{align-items:center;text-align:center;padding:28px}
    .tv-pair-guest-startup .tv-pair-actions,.tv-pair-guest-startup .tv-pair-step,
    .tv-pair-guest-startup .tv-pair-guide,.tv-pair-guest-startup .tv-pair-code,
    .tv-pair-guest-startup .tv-pair-expiry,.tv-pair-guest-startup .tv-pair-help,
    .tv-pair-guest-startup #tvPairPhoneInstructions{display:none!important}
    .tv-pair-guest-startup #tvPairMessage{font:600 22px/1.5 system-ui,sans-serif;color:#fff!important;min-height:2em}
    .tv-pair-dialog.tv-pair-session-recovery{visibility:visible!important;color:#fff!important}
    .tv-pair-session-recovery .tv-pair-panel{grid-template-columns:minmax(0,1fr);max-width:640px;background:#171123!important;color:#fff!important}
    .tv-pair-session-recovery .tv-pair-left{display:none!important}
    .tv-pair-session-recovery .tv-pair-right{align-items:center;text-align:center;padding:24px}
    .tv-pair-session-recovery :is(.tv-pair-step,.tv-pair-guide,.tv-pair-code,.tv-pair-expiry,.tv-pair-help){display:none!important}
    .tv-pair-session-recovery .tv-pair-status{font:600 20px/1.5 system-ui,sans-serif;color:#fff!important;min-height:3em}
    .tv-pair-session-recovery .tv-pair-actions button{background:#6742ad!important;color:#fff!important}
    .tv-pair-form{display:grid;gap:10px;max-width:530px;width:100%;margin-top:16px}
    .tv-pair-form[hidden]{display:none!important}
    .tv-pair-form label{display:block;color:#e5d5ff;font-size:16px;font-weight:700}
    .tv-pair-form input{display:block;box-sizing:border-box;width:100%;margin-top:6px;padding:12px 14px;min-height:52px;border:2px solid #a47bc8;border-radius:10px;background:#1c1427;color:#fff;font:18px system-ui;letter-spacing:normal}
    .tv-pair-form input:focus{outline:4px solid #eac7ff;outline-offset:2px;border-color:#fff}
    .tv-pair-form button{padding:12px 18px;min-height:49px;border:2px solid #bc94ed;border-radius:10px;background:#7751c9;color:#fff;font:750 17px system-ui;cursor:pointer}
    .tv-pair-form button:focus{outline:4px solid #fff;outline-offset:2px}
    .tv-pair-form .tv-pair-alternative{background:#291e3c}
    .tv-pair-form p{font-size:13px;color:#c9bad9;line-height:1.4;margin:0}
    /* Always keep the pairing QR visible, including while the TV form is open. */
    .tv-pair-direct #tvPairPhoneInstructions,.tv-pair-direct #tvPairCode,
    .tv-pair-direct .tv-pair-expiry,.tv-pair-direct .tv-pair-step{display:none!important}
    .tv-pair-direct .tv-pair-panel{max-width:990px}
    .tv-pair-direct .tv-pair-right{justify-content:center}
    .tv-pair-code{display:block!important;visibility:visible!important;opacity:1!important;color:#fff!important;font:800 clamp(42px,7vw,72px)/1.1 system-ui,sans-serif!important;letter-spacing:.22em!important;text-align:center!important;font-variant-numeric:tabular-nums;min-height:1.2em;text-shadow:0 2px 18px #a66cff88}
    .tv-pair-help{font-size:13px;color:#cbb7e1;margin:4px 0 12px}
    #tvPairCountdown{font-variant-numeric:tabular-nums}
    @media(max-height:640px){.tv-pair-form{gap:6px;margin-top:8px}.tv-pair-form input{min-height:44px;padding:8px}.tv-pair-form button{min-height:42px;padding:7px 12px}}
  `;
  document.head.appendChild(css);

  // The Fire TV account form is the first screen. Guest access remains explicit.
  signup.hidden = true;
  signin.hidden = true;
  oldRetry.hidden = true;
  const form = document.createElement('form');
  form.className = 'tv-pair-form';
  form.id = 'tvPairDirectForm';
  form.hidden = false;
  form.setAttribute('autocomplete', 'on');
  form.innerHTML = `
    <div class="tv-pair-form-heading">
      <p class="tv-pair-form-brand">ZORVI  /  FIRE TV</p>
      <h2 id="tvPairFormTitle">Welcome back</h2>
      <p id="tvPairFormCaption">Sign in to continue watching.</p>
    </div>
    <label for="tvPairEmail">Email address
      <input id="tvPairEmail" type="email" inputmode="email" autocapitalize="none" autocomplete="username" spellcheck="false" maxlength="254" required>
    </label>
    <label for="tvPairPassword">Password
      <input id="tvPairPassword" type="password" autocomplete="current-password" maxlength="128" required>
    </label>
    <button type="submit" id="tvPairSubmit">Sign in</button>
    <button type="button" id="tvPairCreateAccount" class="tv-pair-alternative">Create account</button>
    <button type="button" id="tvPairByPhone" class="tv-pair-alternative">Continue as guest</button>
    <button type="button" id="tvPairRetryConnection" class="tv-pair-alternative" hidden>Retry connection</button>
    <p>Use the Fire TV remote to select a field. Press OK to open the on-screen keyboard.</p>
  `;
  panel.querySelector('.tv-pair-right').appendChild(form);
  const email = $('tvPairEmail'), password = $('tvPairPassword'), submit = $('tvPairSubmit');
  const byPhone = $('tvPairByPhone'), createAccount = $('tvPairCreateAccount');
  const retryConnection = $('tvPairRetryConnection');
  const formTitle = $('tvPairFormTitle'), formCaption = $('tvPairFormCaption');
  // Legacy phone-pairing markup stays inert on the direct-login screen.
  const help = document.createElement('p');
  help.className = 'tv-pair-help';
  help.textContent = 'Remote: ↑ ↓ ← → move · OK select · Back to phone pairing';
  panel.querySelector('.tv-pair-right').appendChild(help);

  const countdown = document.createElement('span');
  countdown.id = 'tvPairCountdown';
  const expiryText = dialog.querySelector('.tv-pair-expiry');
  if (expiryText) {
    expiryText.textContent = 'Code refreshes automatically every five minutes. ';
    expiryText.appendChild(countdown);
  }

  function message(value) { status.textContent = value; }
  function clearTimers(includeSessionRetry=true) {
    const handles=[timer,rotateTimer,countdownTimer];
    if(includeSessionRetry)handles.push(sessionRetryTimer);
    for(const handle of handles)if(handle!==null)clearTimeout(handle);
    timer=rotateTimer=countdownTimer=null;
    if(includeSessionRetry)sessionRetryTimer=null;
  }
  function focusControl(target) {
    if(!target||target.hidden||target.disabled||document.querySelector('#tvBootRetry:not([hidden])'))return;
    try{target.focus({preventScroll:true});}catch(_){target.focus();}
    try{target.scrollIntoView({block:'nearest',inline:'nearest'});}catch(_){}
  }
  function focus() {
    if (!locked || dialog.hidden) return;
    if (dialog.contains(document.activeElement) && !document.activeElement.disabled &&
        !document.activeElement.hidden && focusables().includes(document.activeElement)) return;
    focusControl(email);
  }
  function lock() {
    locked = true;
    mode = 'login';
    sessionUnavailable = false;
    dialog.classList.remove('tv-pair-session-recovery','tv-pair-guest-startup');
    dialog.classList.add('tv-pair-login-startup','tv-pair-direct');
    dialog.hidden = false;
    signup.hidden = true;
    signin.hidden = true;
    oldRetry.hidden = true;
    retryConnection.hidden = true;
    form.hidden = false;
    password.value = '';
    message('Sign in with your Zorvi account, or continue as a guest.');
    document.body.classList.add('tv-auth-locked');
    if (shell) shell.inert = true;
    window.ZorviTVStartup?.finish('setup');
    focusControl(email);
  }
  function unlock() {
    if (!locked) return;
    locked = false;
    sessionUnavailable=false;
    version++;
    clearTimers();
    secret = '';
    password.value = '';
    dialog.hidden = true;
    window.ZorviTVStartup?.finish('ready');
    document.body.classList.remove('tv-auth-locked');
    if (shell) shell.inert = false;
    for (const callback of unlockHandlers.splice(0)) {
      try { callback(); } catch (error) { console.error('TV onboarding:', error); }
    }
  }
  async function json(path, body) {
    if(path==='/api/auth/me'&&window.ZorviSessionCheck)return window.ZorviSessionCheck(sessionUnavailable);
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
      ...(typeof AbortController==='undefined'?{}:{signal: typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function'?AbortSignal.timeout(8000):(()=>{const c=new AbortController();setTimeout(()=>c.abort(),8000);return c.signal;})()}),
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(()=>({}));
    if (!response.ok && response.status !== 202) { const retryAfter=Number(response.headers?.get?.('Retry-After')); throw Object.assign(Error(data.error || 'Connection failed. Try again.'),{status:response.status,retryAfterMs:Number.isFinite(retryAfter)&&retryAfter>0?Math.min(15*60*1000,retryAfter*1000):0}); }
    if(path==='/api/auth/me'&&(!data||!Object.prototype.hasOwnProperty.call(data,'user')))throw Error('Session response incomplete');
    if(path==='/api/guest/ping'&&response.status!==204&&data?.type!=='guest')throw Error('Guest session response incomplete');
    return data;
  }

  async function confirmSession(){
    const attempts=3;
    for(let i=0;i<attempts;i++){
      try{const me=window.ZorviSessionCheck?await window.ZorviSessionCheck(true):await json('/api/auth/me');if(me.user?.id)return me;}
      catch(error){if(i===attempts-1)throw error;}
      if(i+1<attempts)await new Promise(resolve=>setTimeout(resolve,500*(i+1)));
    }
    return {user:null};
  }
  function switchMode(next) {
    mode = next === 'register' ? 'register' : 'login';
    dialog.classList.add('tv-pair-login-startup','tv-pair-direct');
    form.hidden = false;
    formTitle.textContent = mode === 'register' ? 'Create your account' : 'Welcome back';
    formCaption.textContent = mode === 'register'
      ? 'Create your free Zorvi account on this TV.'
      : 'Sign in to continue watching.';
    submit.textContent = mode === 'register' ? 'Create account' : 'Sign in';
    password.autocomplete = mode === 'register' ? 'new-password' : 'current-password';
    createAccount.textContent = mode === 'register' ? 'Back to sign in' : 'Create account';
    password.value = '';
    retryConnection.hidden = true;
    message(mode === 'register'
      ? 'Use an email address and a password of at least 12 characters.'
      : 'Sign in with your Zorvi account, or continue as a guest.');
    focusControl(email);
  }

  function updateCountdown(current) {
    if (current !== version || !locked || !secret) return;
    const remaining = Math.max(0, Math.ceil((expires - Date.now())/1000));
    countdown.textContent = `Next code in ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
    countdownTimer = setTimeout(() => updateCountdown(current), 1000);
  }
  function schedulePoll(current) {
    if (current === version && locked && secret) timer = setTimeout(() => poll(current), pollMs);
  }
  async function start() {
    // Only one code-creation request may be in flight. This lets the pairing
    // code start immediately while account-session restoration runs in parallel.
    if (!locked || starting) return;
    starting = true;
    const previous = secret;
    const current = ++version;
    // Refresh only the device-code timers; keep account-session retries alive.
    clearTimers(false);
    secret = '';
    code.textContent = '----';
    countdown.textContent = 'Connecting…';
    if (mode === 'phone') message('Creating your secure TV code…');
    try {
      const data = await json('/api/tv/device/start', { deviceName: staging?'Zorvi TV':'Zorvi Fire TV', previousSecret: previous || undefined });
      if (current !== version || !locked) return;
      if (!/^\d{4}$/.test(data.code || '') ||
          !/^[a-f0-9]{64}$/.test(data.deviceSecret || '')) throw Error('No valid code was returned.');
      connectionFailures=0;
      secret = data.deviceSecret;
      expires = Date.now() + Math.min(300, Number(data.expiresIn) || 300) * 1000;
      code.setAttribute('aria-label','TV pairing code '+data.code);
      code.textContent = data.code;
      if (mode === 'phone') message('Waiting for your phone to connect…');
      updateCountdown(current);
      rotateTimer = setTimeout(() => {
        if (current === version && locked) void start();
      }, Math.min(codeTtlMs, Math.max(1000, expires - Date.now())));
      schedulePoll(current);
    } catch (error) {
      if (current !== version || !locked) return;
      connectionFailures++;
      const retryDelay = error.status===429
        ? Math.max(1000,Math.min(15*60*1000,error.retryAfterMs||30000))
        : Math.min(15000,2000*Math.min(connectionFailures,8));
      if (mode === 'phone') message(error.status===429
        ? `Too many TV code requests. Retrying in ${Math.ceil(retryDelay/1000)} seconds…`
        : connectionFailures<3?'Connecting securely. Retrying automatically…':'Zorvi is taking longer to connect. Check your connection; we will keep trying.');
      code.textContent = '----';
      rotateTimer = setTimeout(() => { if (current === version && locked) void start(); }, retryDelay);
    } finally {
      starting = false;
    }
  }
  async function poll(current) {
    if (current !== version || !locked || !secret) return;
    if (Date.now() >= expires) { void start(); return; }
    try {
      const data = await json('/api/tv/device/poll', { deviceSecret: secret });
      if (current !== version || !locked) return;
      if (data.status === 'approved') {
        {
          // The pairing secret is consumed by the successful poll. Never poll it again.
          clearTimers();secret='';message('Code accepted. Opening Zorvi…');
          for(let attempt=0;attempt<3&&locked&&version===current;attempt++){
            try{const me=await confirmSession();if(current!==version||!locked)return;if(me.user?.id){unlock();return;}}catch(_){}
            if(attempt<2)await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
          }
          if(current!==version||!locked)return;
          message('Code accepted, but the session could not be verified. Please reconnect.');
          void start();return;
        }
      }
      if (data.status !== 'pending') {
        message('Unexpected code response. Refreshing automatically…');
        void start(); return;
      }
    } catch (error) {
      if (current !== version || !locked) return;
      // A temporary error must not permanently stop polling or consume the code.
      if (/expired|invalid|used/i.test(error.message || '')) { void start(); return; }
      if (mode === 'phone') message('Reconnecting. Your code remains active…');
    }
    schedulePoll(current);
  }

  async function submitAccount(event) {
    event.preventDefault();
    if (!locked || submit.disabled || !(typeof form.reportValidity==='function'?form.reportValidity():form.checkValidity())) return;
    const action = mode;
    if (action !== 'login' && action !== 'register') return;
    const emailValue = email.value.trim();
    const pass = password.value;
    if (action === 'register' && pass.length < 12) { message('New passwords must have at least 12 characters.'); return; }
    submit.disabled = true;
    message(action === 'register' ? 'Creating your account securely…' : 'Signing in…');
    try {
      await json(action === 'register' ? '/api/auth/register' : '/api/auth/login',
        { email: emailValue, password: pass, stayLoggedIn: true });
      const me = await confirmSession();
      if (!me.user?.id) throw Error('Sign-in session was not saved. Try again.');
      password.value = '';
      window.ZorviTVGuest=null;
      unlock();
    } catch(error) {
      password.value = '';
      message(error.message || 'Account request failed. Try again.');
      password.focus({preventScroll:true});
    } finally {
      submit.disabled = false;
    }
  }

  function showSessionRecovery(){
    sessionUnavailable=true;
    startupCheck=false;
    dialog.hidden=false;
    dialog.classList.remove('tv-pair-guest-startup','tv-pair-session-recovery');
    dialog.classList.add('tv-pair-login-startup','tv-pair-direct');
    form.hidden=false;
    retryConnection.hidden=false;
    message('Could not check your saved sign-in. You can still sign in; check your connection or retry.');
    window.ZorviTVStartup?.finish('connection');
  }
  async function continueAsGuest(){
    if(!locked||byPhone.disabled)return;
    byPhone.disabled=true;
    message('Opening Zorvi as a guest…');
    try{
      const identity=await json('/api/guest/ping',{page:'tv'});
      if(identity?.type==='guest')window.ZorviTVGuest={tag:typeof identity.tag==='string'?identity.tag:null};
      else window.ZorviTVGuest=null;
      unlock();
    }catch(error){
      message(error.message||'Could not start a guest session. Please retry.');
      focusControl(byPhone);
    }finally{byPhone.disabled=false;}
  }
  async function check() {
    if(checking||!locked)return;
    checking=true;
    const current=version;
    try{
      window.ZorviTVStartup?.stage('Checking your saved sign-in…');
      message('Checking your saved sign-in…');
      const identity=await json('/api/guest/ping',{page:'tv'});
      if(!locked||version!==current)return;
      startupCheck=false;
      sessionUnavailable=false;
      retryConnection.hidden=true;
      if(identity?.type==='guest'){
        window.ZorviTVGuest={tag:typeof identity.tag==='string'?identity.tag:null};
        message('Sign in to your Zorvi account, or continue as a guest.');
        focus();
        return;
      }
      window.ZorviTVGuest=null;
      window.ZorviTVStartup?.stage('Preparing your home…');
      unlock();
    }catch(error){
      if(!locked||version!==current)return;
      window.ZorviClientHealth?.connectionRetry();
      showSessionRecovery();
      if(sessionRetryTimer!==null)clearTimeout(sessionRetryTimer);
      sessionRetryTimer=setTimeout(()=>{sessionRetryTimer=null;if(locked&&version===current)void check();},3000);
      console.warn('TV session check will retry while the sign-in form remains available.');
    }finally{checking=false;}
  }
  async function signOut() {
    version++;
    clearTimers();
    lock();
    message('Signing out…');
    try {
      await json('/api/auth/logout', {});
      await continueAsGuest();
    } catch (error) {
      message('Unable to sign out: ' + (error.message || 'Try again.'));
    }
  }

  function focusables() {
    return [email, password, submit, createAccount, byPhone, retryConnection]
      .filter(el => el && !el.hidden && !el.disabled && !form.hidden);
  }
  function handleRemote(event) {
    if (!locked) return;
    if(dialog.hidden)return;
    const keyCode=event.keyCode||event.which||0;
    const raw = ({37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',
      21:'ArrowLeft',19:'ArrowUp',22:'ArrowRight',20:'ArrowDown',
      13:'Enter',23:'Enter',66:'Enter',27:'Escape',4:'GoBack',461:'GoBack',10009:'GoBack'}[keyCode] || event.key);
    if (event.isComposing||keyCode===229) return;
    if (event.repeat && raw === 'Enter') { event.preventDefault();event.stopImmediatePropagation();return; }
    if (['Escape','GoBack','BrowserBack'].includes(raw)) {
      event.preventDefault();event.stopImmediatePropagation();
      if (mode === 'register') switchMode('login');
      else focus();
      return;
    }
    if (raw === 'Enter') {
      const active = document.activeElement;
      if(!focusables().includes(active)){event.preventDefault();event.stopImmediatePropagation();focus();return;}
      if (active && active.tagName === 'BUTTON' && dialog.contains(active)) {
        event.preventDefault();event.stopImmediatePropagation();
        active.click();
      }
      // Fire OS sometimes needs a direct click to bring up its input method.
      if (active && active.tagName === 'INPUT' && dialog.contains(active)) {
        // Let Fire OS receive Select on a focused input so its native on-screen
        // keyboard opens. Programmatic click + preventDefault suppresses it.
        return;
      }
      return;
    }
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(raw)) return;
    // Do not steal D-pad keys while the system input method is editing text.
    if (document.activeElement && document.activeElement.tagName === 'INPUT' &&
        (raw === 'ArrowLeft' || raw === 'ArrowRight')) return;
    const opts = focusables();
    if (!opts.length) return;
    event.preventDefault();event.stopImmediatePropagation();
    const at = opts.indexOf(document.activeElement);
    const delta = raw === 'ArrowLeft' || raw === 'ArrowUp' ? -1 : 1;
    const next = opts[at < 0 ? 0 : (at + delta + opts.length) % opts.length];
    if (next) focusControl(next);
  }

  signup.addEventListener('click', () => switchMode('register'));
  signin.addEventListener('click', () => switchMode('login'));
  createAccount.addEventListener('click', () => switchMode(mode === 'register' ? 'login' : 'register'));
  byPhone.addEventListener('click', () => void continueAsGuest());
  retryConnection.addEventListener('click', () => { retryConnection.disabled=true;void check().finally(()=>{retryConnection.disabled=false;}); });
  form.addEventListener('submit', submitAccount);
  document.addEventListener('keydown', handleRemote, true);
  dialog.addEventListener('focusout', () => {
    if (locked && !dialog.contains(document.activeElement)) requestAnimationFrame(focus);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && locked && !secret && !checking && !startupCheck) void check();
  });
  window.ZorviTVPairing = { isApp:true, isLocked:()=>locked, back:()=>{if(!locked)return false;if(mode==='register')switchMode('login');else focus();return true;}, remoteKey:key=>{
    const normalized=({DPAD_LEFT:'ArrowLeft',DPAD_RIGHT:'ArrowRight',DPAD_UP:'ArrowUp',DPAD_DOWN:'ArrowDown',DPAD_CENTER:'Enter',Select:'Enter',Back:'GoBack'}[key]||key);
    if(!locked||dialog.hidden||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','Escape','GoBack','BrowserBack'].includes(normalized))return false;
    // Returning false lets Activity.dispatchKeyEvent pass Select through to
    // WebView when an input owns focus, which opens Fire OS's native keyboard.
    if(normalized==='Enter'&&dialog.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return false;
    handleRemote({key:normalized,keyCode:0,preventDefault:noop,stopImmediatePropagation:noop,repeat:false,isComposing:false});return true;
  }, onUnlock:fn=>{
    if (!locked) fn(); else unlockHandlers.push(fn);
  }, focus, signOut };
  // The native Fire TV Activity calls these globals. Define them here, before
  // the much larger catalogue script loads, so login remains controllable even
  // if that script is slow or fails to initialize.
  window.zorviTvRemoteKey = key => window.ZorviTVPairing.remoteKey(key);
  window.zorviTvBack = () => window.ZorviTVPairing.back();
  lock();
  // Show the login form immediately. Restore members automatically; guests
  // can sign in or explicitly choose Continue as guest.
  void check();
})();
