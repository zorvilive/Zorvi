'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const path = location.pathname.replace(/\/$/, '');
  let mode = {
    '/register': 'register',
    '/forgot-password': 'forgot',
    '/reset-password': 'verify'
  }[path] || 'login';

  const form = $('authForm');
  const email = $('email');
  const resetCode = $('resetCode');
  const password = $('password');
  const confirmation = $('confirmPassword');
  const stayLoggedIn = $('stayLoggedIn');
  const submit = $('authButton');
  const resend = $('authResend');
  const status = $('authStatus');
  const title = $('authTitle');
  const passwordUpdated = mode === 'login' && new URLSearchParams(location.search).get('reset') === 'done';
  let token = null;
  let verifiedEmail = '';
  let resendUntil = 0;
  let resendTimer;
  let busy = false;

  // Previously emailed links remain usable until their original expiration.
  if (path === '/reset-password') {
    const legacyToken = new URLSearchParams(location.hash.slice(1)).get('token');
    if (/^[a-f0-9]{64}$/.test(legacyToken || '')) {
      token = legacyToken;
      mode = 'reset';
    }
    window.addEventListener('hashchange', () => {
      if (new URLSearchParams(location.hash.slice(1)).has('token')) location.reload();
    });
    if (location.hash) history.replaceState(history.state, '', location.pathname + location.search);
  }

  const pageCopy = {
    login: ['Welcome back', 'Sign in to pick up where you left off.', 'Sign in'],
    register: ['Create your account', 'Save your list and keep watching across devices.', 'Create account'],
    forgot: ['Forgot your password?', 'Enter the email you use for Zorvi and we’ll send you a six-digit code.', 'Email me a code'],
    verify: ['Enter your reset code', 'Enter the six-digit code from your email. The code expires after 10 minutes.', 'Verify code'],
    reset: ['Choose a new password', 'Use at least 12 characters for your new password.', 'Reset password']
  };

  function showStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle('is-error', error);
  }

  function showResult(heading, caption, linkLabel, href) {
    title.textContent = heading;
    $('authCaption').textContent = caption;
    form.hidden = true;
    resend.hidden = true;
    $('authSwitch').hidden = true;
    $('authNext').textContent = linkLabel;
    $('authNext').href = href;
    $('authResult').hidden = false;
    showStatus('');
    title.focus();
  }

  function render() {
    const fromLiveTv = new URLSearchParams(location.search).get('return') === '/livetv';
    const [heading, caption, label] = fromLiveTv && mode === 'register'
      ? ['Sign up for Zorvi Live TV', 'Create a free account for Live TV with 0 ads added by Zorvi. Broadcasters may still show commercials.', 'Sign up free']
      : fromLiveTv && mode === 'login'
        ? ['Welcome back to Live TV', 'Sign in to watch Live TV with 0 Zorvi-added ads.', 'Sign in']
        : pageCopy[mode];
    title.textContent = heading;
    $('authCaption').textContent = caption;
    submit.textContent = label;
    document.title = heading + ' | Zorvi';
    const login = mode === 'login';
    const register = mode === 'register';
    const reset = mode === 'reset';

    $('authEyebrow').textContent = login || register ? 'YOUR ZORVI ACCOUNT' : 'ACCOUNT RECOVERY';
    $('authEmailField').hidden = email.disabled = reset && !verifiedEmail;
    email.readOnly = reset || busy;
    if (reset && verifiedEmail) email.value = verifiedEmail;
    email.autocomplete = login || register || reset ? 'username' : 'email';
    $('authCodeField').hidden = resetCode.disabled = mode !== 'verify';
    $('authPasswordField').hidden = password.disabled = mode === 'forgot' || mode === 'verify';
    password.autocomplete = login ? 'current-password' : 'new-password';
    $('authPasswordLabel').textContent = reset ? 'New password' : 'Password';
    $('authLoginOptions').hidden = stayLoggedIn.disabled = !login;
    $('authConfirmField').hidden = confirmation.disabled = !reset;
    resend.hidden = mode !== 'verify';
    $('authSwitchText').textContent = login ? 'New to Zorvi? ' : register ? 'Already have an account? ' : '';
    $('authSwitchLink').textContent = login ? 'Create an account' : register ? 'Sign in' : 'Back to sign in';
    // Preserve a safe internal destination when moving between login/signup.
    const returnTo=new URLSearchParams(location.search).get('return');
    const path=login ? '/register' : '/login';
    $('authSwitchLink').href = returnTo && /^\/(?!\/)/.test(returnTo)
      ? path+'?return='+encodeURIComponent(returnTo) : path;
  }

  function refreshResend() {
    const seconds = Math.max(0, Math.ceil((resendUntil - Date.now()) / 1000));
    resend.disabled = busy || seconds > 0;
    resend.textContent = seconds ? 'Send a new code in ' + seconds + 's' : 'Send a new code';
    if (!seconds || resend.hidden) clearInterval(resendTimer);
  }

  async function post(endpoint, body) {
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),20000);
    try {
    const response = await fetch('/api/auth/' + endpoint, {
      signal:controller.signal,
      method: 'POST', mode: 'same-origin', credentials: 'same-origin', referrerPolicy: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => null);
    if (!data || typeof data!=='object') throw new Error('The account service did not respond correctly. Please try again.');
    if (!response.ok) {
      const error = new Error(data.error || 'Something went wrong. Please try again.');
      error.code = data.code;
      throw error;
    }
    return data;
    } catch(error) {
      if(controller.signal.aborted)throw new Error('The request timed out. Check your connection and account status before retrying.');
      throw error;
    } finally {clearTimeout(timer);}
  }

  async function run(action, label) {
    if (busy) return;
    busy = true;
    email.readOnly = true;
    submit.disabled = true;
    refreshResend();
    showStatus(label);
    try {
      await action();
    } catch (error) {
      if (error.code === 'invalid_reset') {
        token = null;
        form.reset();
        showResult('Start a new reset', error.message, 'Request a new code', '/forgot-password');
      } else {
        showStatus(error.message, true);
      }
    } finally {
      busy = false;
      email.readOnly = mode === 'reset';
      submit.disabled = false;
      refreshResend();
    }
  }

  async function sendCode() {
    const data = await post('forgot-password', { email: email.value.trim() });
    if (data.accepted !== true) throw new Error('Unable to request a code. Please try again.');
    mode = 'verify';
    if (location.pathname !== '/reset-password') history.replaceState(history.state, '', '/reset-password');
    resetCode.value = '';
    render();
    resendUntil = Date.now() + 120_000;
    clearInterval(resendTimer);
    resendTimer = setInterval(refreshResend, 1000);
    showStatus('If a Zorvi account uses that address, check your inbox or spam folder for the code.');
    resetCode.focus();
  }

  async function verifyCode() {
    const accountEmail = email.value.trim();
    const data = await post('verify-reset-code', { email: accountEmail, code: resetCode.value });
    if (typeof data.token !== 'string' || !/^[a-f0-9]{64}$/.test(data.token)) {
      throw new Error('Unable to verify the code. Please try again.');
    }
    token = data.token;
    verifiedEmail = accountEmail;
    resetCode.value = '';
    mode = 'reset';
    render();
    showStatus('');
    title.focus();
  }

  async function resetPassword() {
    const data = await post('reset-password', { token, password: password.value });
    if (data.success !== true) throw new Error('Unable to save your password. Please try again.');
    token = null;
    form.reset();
    showResult('Password updated', 'Your new password is ready to use. If your browser fills in a saved password on the next screen, replace it with the one you just chose.', 'Sign in', '/login?reset=done');
  }

  async function authenticate() {
    const body = { email: email.value.trim(), password: password.value };
    if (mode === 'login') body.stayLoggedIn = stayLoggedIn.checked;
    const data = await post(mode, body);
    if (!data.user) throw new Error('Unable to sign in. Please try again.');
    const wanted = new URLSearchParams(location.search).get('return');
    let target = '/profile';
    if (wanted?.startsWith('/')) {
      try {
        const requested = new URL(wanted, location.origin);
        if (requested.origin === location.origin && !requested.username && !requested.password) target = requested.href;
      } catch { /* Use the profile page if the return URL is malformed. */ }
    }
    location.assign(target);
  }

  render();
  if (passwordUpdated) {
    showStatus('Sign in with the password you just created. Replace any password your browser fills in automatically.');
  }
  const toggle = $('showPassword');
  toggle.addEventListener('click', () => {
    const visible = password.type === 'password';
    password.type = confirmation.type = visible ? 'text' : 'password';
    toggle.textContent = visible ? 'Hide' : 'Show';
    toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  });
  confirmation.addEventListener('input', () => confirmation.setCustomValidity(''));
  password.addEventListener('input', () => confirmation.setCustomValidity(''));
  resetCode.addEventListener('input', () => {
    resetCode.value = resetCode.value.replace(/[^0-9]/g, '');
  });

  resend.addEventListener('click', () => {
    if (email.reportValidity()) void run(sendCode, 'Requesting a new code.');
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (mode === 'reset' && confirmation.value !== password.value) {
      confirmation.setCustomValidity('The passwords must match.');
      confirmation.reportValidity();
      return;
    }
    const [action, label] = {
      forgot: [sendCode, 'Requesting a reset code.'],
      verify: [verifyCode, 'Verifying your code.'],
      reset: [resetPassword, 'Saving your password.']
    }[mode] || [authenticate, 'Connecting.'];
    void run(action, label);
  });
})();
