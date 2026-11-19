'use strict';
/* Signed-in time on visible movie/episode pages, including Watch Together.
 * Measures page presence, NOT actual playback, and never changes Continue Watching. */
(() => {
  const API = '/api/watch-page/ping';
  const PERIOD = 15000;
  const RETRY = 15000;
  let active = null;
  let currentIdentity = null;
  let lastReportedFailure = '';
  const visible = () => document.visibilityState !== 'hidden';
  const valid = d => d && ['movie','tv'].includes(d.media_type) &&
    Number.isSafeInteger(d.media_id) && d.media_id > 0 &&
    Number.isInteger(d.season_number) && Number.isInteger(d.episode_number) &&
    (d.media_type !== 'tv' || (d.season_number > 0 && d.episode_number > 0));
  const identityKey = d => `${d.media_type}/${d.media_id}/${d.season_number}/${d.episode_number}`;

  function newId() {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    // Secure UUID v4 fallback for older mobile browsers and television webviews.
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const h = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
  }
  const payload = (item, action) => JSON.stringify({
    ...item.identity, session_id: item.id, action
  });
  async function request(item, action, final = false) {
    const body = payload(item, action);
    const send = async () => {
      const controller = !final && typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 10000) : null;
      try {
        const response = await fetch(API, {
          method: 'POST', credentials: 'same-origin', cache: 'no-store',
          keepalive: final, headers: { 'Content-Type': 'application/json' },
          body, ...(controller ? { signal: controller.signal } : {})
        });
        if (response.status === 401) {
          item.authorized = false; item.started = false;
          item.retryAt = Date.now() + RETRY;
        } else if (response.status === 409 && action === 'heartbeat') {
          // The server cleaned up this browser's previous session (or its
          // initial start was lost). Restore it automatically; other devices
          // on this account are completely independent.
          item.started = false;
          item.retryAt = Date.now() + 1000;
        }
        if (response.ok) lastReportedFailure = '';
        else {
          const failure = `${action}:${response.status}`;
          if (lastReportedFailure !== failure) {
            lastReportedFailure = failure;
            console.warn('Zorvi watch-page tracking request was not accepted:', failure);
          }
        }
        return response.ok;
      } catch (_) {
        if (lastReportedFailure !== 'network') {
          lastReportedFailure = 'network';
          console.warn('Zorvi watch-page tracking network request failed.');
        }
        return false;
      }
      finally { if (timer) clearTimeout(timer); }
    };
    // Serialize this browser's start, heartbeat and stop, even on slow mobile networks.
    item.queue = item.queue.catch(() => {}).then(send);
    return item.queue;
  }
  function end(final = false) {
    if (!active) return;
    const item = active;
    active = null;
    if (!item.authorized) return;
    if (final && navigator.sendBeacon && item.started) {
      // On mobile backgrounding/pagehide, a beacon survives page teardown.
      try {
        const body = new Blob([payload(item, 'stop')], { type: 'application/json' });
        if (navigator.sendBeacon(API, body)) return;
      } catch (_) { /* Fall back to the request queue. */ }
    }
    void request(item, 'stop', final);
  }
  async function start(item) {
    if (item.checking || active !== item || !visible() || Date.now() < item.retryAt) return;
    item.checking = true;
    try {
      const response = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error('Authentication unavailable');
      const data = await response.json();
      if (active !== item || !visible()) return;
      if (!data.user) {
        item.retryAt = Date.now() + 15000;
        if (lastReportedFailure !== 'signed-out') {
          lastReportedFailure = 'signed-out';
          console.warn('Zorvi watch-page time is paused until this browser signs in.');
        }
        return;
      }
      item.authorized = true;
      if (await request(item, 'start')) {
        item.started = true;
        // A page may close during a slow first start; don't leave that session open.
        if (active !== item || !visible()) void request(item, 'stop', true);
      } else {
        item.started = false;
        item.retryAt = Date.now() + RETRY;
      }
    } catch (_) { item.retryAt = Date.now() + RETRY; }
    finally { item.checking = false; }
  }
  function begin(identity) {
    if (!valid(identity) || !visible()) return;
    if (active && identityKey(active.identity) === identityKey(identity)) return;
    end();
    const item = {
      id: newId(), identity: {
        media_type: identity.media_type, media_id: identity.media_id,
        season_number: identity.season_number, episode_number: identity.episode_number,
        title: String(identity.title || '').slice(0, 250)
      },
      authorized: false, started: false, checking: false, retryAt: 0,
      queue: Promise.resolve()
    };
    active = item;
    void start(item);
  }
  function onOpen(event) {
    if (!valid(event.detail)) return;
    currentIdentity = event.detail;
    begin(currentIdentity);
  }
  // Some mobile/deep-link launches can open the viewer before its custom
  // event listener is ready. A visible Zorvi player AND a /watch/ route are
  // required: browsing a movie's details must not count as watching.
  function recoverViewerFromRoute() {
    const overlay = document.querySelector('.zpv-overlay');
    if (!overlay || !overlay.isConnected) return;
    const route = /^\/watch\/(movie|tv)\/([1-9]\d{0,9})\/?$/.exec(location.pathname);
    if (!route) return;
    const type = route[1];
    const season = type === 'tv' ? Number(overlay.querySelector('[data-episode="season"]')?.value || 1) : 0;
    const episode = type === 'tv' ? Number(overlay.querySelector('[data-episode="episode"]')?.value || 1) : 0;
    const identity = {
      media_type: type, media_id: Number(route[2]),
      season_number: season, episode_number: episode,
      title: document.querySelector('#detailTitle')?.textContent?.trim() || 'Untitled'
    };
    if (!valid(identity)) return;
    if (!currentIdentity || identityKey(currentIdentity) !== identityKey(identity)) onOpen({detail: identity});
  }
  document.addEventListener('zorvi:watch-page-opened', onOpen);
  document.addEventListener('zorvi:watch-page-changed', onOpen);
  document.addEventListener('zorvi:watch-page-closed', () => {
    currentIdentity = null;
    end();
  });
  document.addEventListener('visibilitychange', () => {
    if (!visible()) end(true);
    else if (currentIdentity) begin(currentIdentity);
  });
  window.addEventListener('pagehide', () => end(true));
  window.addEventListener('pageshow', () => { if (visible() && currentIdentity) begin(currentIdentity); });
  window.addEventListener('online', () => { if (active && !active.started) void start(active); });
  // Re-check low-frequency only; never poll the third-party player/iframe.
  setInterval(() => {
    if (visible()) recoverViewerFromRoute();
    if (!visible() || !active) return;
    if (!active.started) { void start(active); return; }
    const item = active;
    void request(item, 'heartbeat').then(ok => {
      // A temporary network failure must not permanently disable another user.
      if (!ok && active === item && item.started) item.retryAt = Date.now() + RETRY;
    });
  }, PERIOD);
})();
