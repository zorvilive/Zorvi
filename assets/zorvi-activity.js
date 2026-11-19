'use strict';
/* Signed-in, visible-tab activity. Does not record IPs or visitors who aren't logged in. */
(() => {
  const PERIOD = 30000;
  const MIN_GAP = 45000;
  let signedIn = false;
  let checking = false;
  let sending = false;
  let lastAuthCheck = 0;
  let lastSuccessfulPing = 0;

  function visible() { return document.visibilityState !== 'hidden'; }
  async function checkSignIn() {
    if (checking || Date.now() - lastAuthCheck < 12000) return;
    checking = true;
    lastAuthCheck = Date.now();
    try {
      const res = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) return;
      signedIn = Boolean((await res.json()).user);
    } catch (_) { /* Transient mobile/Wi-Fi failures are retried on the next tick. */ }
    finally { checking = false; }
  }
  async function ping() {
    if (!visible() || sending) return;
    if (!signedIn) await checkSignIn();
    if (!signedIn || !visible() || Date.now() - lastSuccessfulPing < MIN_GAP) return;
    sending = true;
    try {
      const res = await fetch('/api/activity/ping', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store'
      });
      if (res.ok) lastSuccessfulPing = Date.now(); // Never silence retries after a failed request.
      else if (res.status === 401) { signedIn = false; lastAuthCheck = 0; }
    } catch (_) { /* Network failure: keep trying, never interrupt playback. */ }
    finally { sending = false; }
  }
  function onReturn() { if (visible()) void ping(); }
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('pageshow', onReturn);
  window.addEventListener('online', onReturn);
  window.addEventListener('focus', onReturn);
  setInterval(() => { void ping(); }, PERIOD);
  void ping();
})();
