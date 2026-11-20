'use strict';
/* Signed-in, visible-tab activity. Does not record IPs or visitors who aren't logged in. */
(() => {
  if (window.__zorviPresenceTrackerActive) return;
  window.__zorviPresenceTrackerActive = true;
  const PERIOD = 30000;
  const MIN_GAP = 45000;
  let signedIn = false;
  let checking = false;
  let sending = false;
  let lastAuthCheck = 0;
  let lastSuccessfulPing = 0;

  function visible() { return document.visibilityState !== 'hidden'; }
  // Report a broad page category only. No search terms, movie titles, IDs,
  // email addresses, URL parameters, or browser/device identifiers.
  function pageCategory() {
    const path = location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
    if (['/', '/index.html'].includes(path)) return 'home';
    if (['/tv', '/firetv', '/cinema', '/zorvi-tv.html'].includes(path)) return 'tv';
    if (path === '/friends') return 'friends';
    if (path.startsWith('/party')) return 'watch_party';
    if (path.startsWith('/profile')) return 'profile';
    if (path === '/admin' || path === '/live/admin') return 'admin';
    if (['/live', '/sports'].includes(path)) return 'live';
    if (['/lists', '/my-list'].includes(path)) return 'lists';
    if (path === '/music') return 'music';
    if (path === '/help') return 'help';
    if (path === '/security') return 'security';
    if (['/login', '/register', '/forgot-password', '/reset-password'].includes(path)) return 'account';
    if (['/movies', '/series', '/anime', '/discover', '/trending', '/coming-soon'].includes(path)) return 'browse';
    return 'other';
  }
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
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({page: pageCategory()})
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
