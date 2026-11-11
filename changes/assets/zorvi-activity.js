'use strict';
/* Sign-in-only activity ping. No tracking of guests, IPs or hidden tabs. */
(() => {
  let loggedIn = false;
  let lastSent = 0;
  async function ping() {
    if (!loggedIn || document.visibilityState !== 'visible' || Date.now() - lastSent < 55000) return;
    lastSent = Date.now();
    try {
      const response = await fetch('/api/activity/ping', {method:'POST',credentials:'same-origin',cache:'no-store'});
      if (response.status === 401) loggedIn = false;
    } catch (_) { /* Offline: best effort. */ }
  }
  async function boot() {
    try {
      const response = await fetch('/api/auth/me', {credentials:'same-origin',cache:'no-store'});
      if (!response.ok) return;
      loggedIn = Boolean((await response.json()).user);
      await ping();
    } catch (_) { /* Guests or offline visitors don't count. */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void ping(); });
  setInterval(() => { void ping(); }, 60000);
  void boot();
})();
