'use strict';

(() => {
  const $ = (id) => document.getElementById(id);
  const path = location.pathname.replace(/\/$/, '');
  const mode = {
    '/register': 'register',
    '/forgot-password': 'forgot',
    '/reset-password': 'reset'
  }[path] || 'login';
  const form = $('authForm');
  const email = $('email');
  const password = $('password');
  const confirmation = $('confirmPassword');
  const submit = $('authButton');
  const status = $('authStatus');
  const recovery = mode === 'forgot' || mode === 'reset';
  const newPassword = mode === 'register' || mode === 'reset';
  const endpoint = {
    login: 'login', register: 'register', forgot: 'forgot-password', reset: 'reset-password'
  }[mode];
  const token = mode === 'reset' ? new URLSearchParams(location.hash.slice(1)).get('token') : null;
  if (mode === 'reset') {
    window.addEventListener('hashchange', () => {
      if (new URLSearchParams(location.hash.slice(1)).has('token')) location.reload();
    });
  }
  if (mode === 'reset' && location.hash) {
    history.replaceState(history.state, '', location.pathname + location.search);
  }

  const copy = {
    login: ['Welcome back', 'Sign in to pick up where you left off.', 'Sign in'],
    register: ['Create your account', 'Save your list and keep watching across devices.', 'Create account'],
    forgot: ['Forgot your password?', 'Enter the email you use for Zorvi and we’ll send you a reset link.', 'Send reset link'],
    reset: ['Choose a new password', 'Use at least 12 characters for your new password.', 'Reset password']
  }[mode];

  function showStatus(message, error = false) {
    status.textContent = message;
    status.classList.toggle('is-error', error);
  }

  function showResult(title, caption, linkLabel, href) {
    $('authTitle').textContent = title;
    $('authCaption').textContent = caption;
    form.hidden = true;
    $('authSwitch').hidden = true;
    $('authNext').textContent = linkLabel;
    $('authNext').href = href;
    $('authResult').hidden = false;
    showStatus('');
    $('authTitle').focus();
  }

  [$('authTitle').textContent, $('authCaption').textContent, submit.textContent] = copy;
  document.title = `${copy[0]} | Zorvi`;
  $('authEyebrow').textContent = recovery ? 'ACCOUNT RECOVERY' : 'YOUR ZORVI ACCOUNT';
  $('authEmailField').hidden = mode === 'reset';
  email.disabled = mode === 'reset';
  $('authPasswordField').hidden = mode === 'forgot';
  password.disabled = mode === 'forgot';
  password.autocomplete = newPassword ? 'new-password' : 'current-password';
  $('authPasswordLabel').textContent = mode === 'reset' ? 'New password' : 'Password';
  $('forgotPassword').hidden = mode !== 'login';
  $('authConfirmField').hidden = mode !== 'reset';
  confirmation.disabled = mode !== 'reset';
  $('authSwitchText').textContent = mode === 'login' ? 'New to Zorvi? ' : mode === 'register' ? 'Already have an account? ' : '';
  $('authSwitchLink').textContent = mode === 'login' ? 'Create an account' : recovery ? 'Back to sign in' : 'Sign in';
  $('authSwitchLink').href = mode === 'login' ? '/register' : '/login';

  const toggle = $('showPassword');
  toggle.addEventListener('click', () => {
    const visible = password.type === 'password';
    password.type = confirmation.type = visible ? 'text' : 'password';
    toggle.textContent = visible ? 'Hide' : 'Show';
    toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  });
  confirmation.addEventListener('input', () => confirmation.setCustomValidity(''));
  password.addEventListener('input', () => confirmation.setCustomValidity(''));

  if (mode === 'reset' && !/^[a-f0-9]{64}$/.test(token || '')) {
    showResult('Reset link unavailable', 'Open the link from your reset email or request a new one.', 'Request a new link', '/forgot-password');
    return;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (mode === 'reset' && confirmation.value !== password.value) {
      confirmation.setCustomValidity('The passwords must match.');
      confirmation.reportValidity();
      return;
    }
    submit.disabled = true;
    showStatus(mode === 'forgot' ? 'Requesting a reset link…' : mode === 'reset' ? 'Saving your password…' : 'Connecting…');
    try {
      const body = mode === 'reset' ? { token, password: password.value } : { email: email.value.trim() };
      if (!recovery) body.password = password.value;
      const response = await fetch(`/api/auth/${endpoint}`, {
        method: 'POST', mode: 'same-origin', credentials: 'same-origin', referrerPolicy: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await response.json().catch(() => ({}));
      if (mode === 'reset' && response.status === 400 && /reset link/.test(data.error || '')) {
        showResult('This link has expired or been used', 'Request a fresh reset link to choose a new password.', 'Request a new link', '/forgot-password');
        return;
      }
      if (!response.ok || !(data.user || data.accepted || data.success)) {
        throw new Error(data.error || 'Something went wrong. Please try again.');
      }
      if (mode === 'forgot') {
        showResult('Check your inbox', 'If a Zorvi account uses that address, a reset link will arrive shortly. Check spam or junk if you don’t see it.', 'Back to sign in', '/login');
      } else if (mode === 'reset') {
        form.reset();
        showResult('Password updated', 'Sign in with your new password to get back to Zorvi.', 'Sign in', '/login');
      } else {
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
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      submit.disabled = false;
    }
  });
})();
