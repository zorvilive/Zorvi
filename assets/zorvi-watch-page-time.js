'use strict';
/* Signed-in watch-page dwell analytics. Counts visible overlay time only.
 * This is NOT video playback time and does not change Continue Watching. */
(() => {
  const API = '/api/watch-page/ping';
  const PERIOD = 15000;
  let active = null;
  const valid = d => d && ['movie','tv'].includes(d.media_type) &&
    Number.isSafeInteger(d.media_id) && d.media_id > 0 &&
    Number.isInteger(d.season_number) && Number.isInteger(d.episode_number) &&
    (d.media_type !== 'tv' || (d.season_number > 0 && d.episode_number > 0));

  async function send(item, action, final = false) {
    if (!item.authorized) return;
    const body = JSON.stringify({ ...item.identity, session_id: item.id, action });
    // Serialize start, heartbeats, and stop for each session to avoid races.
    const request = () => fetch(API, {
      method: 'POST', credentials: 'same-origin', keepalive: final, cache: 'no-store',
      headers: { 'Content-Type': 'application/json' }, body
    }).then(response => {
      if (response.status === 401) item.authorized = false;
      if (!response.ok) throw new Error('Watch-page tracking unavailable');
    });
    item.queue = item.queue.catch(() => {}).then(request);
    try { await item.queue; } catch (_) { /* Best effort, no impact on video. */ }
  }
  function end(final = false) {
    if (!active) return;
    const previous = active;
    active = null;
    if (previous.authorized) void send(previous, 'stop', final);
  }
  async function begin(identity) {
    if (!valid(identity) || document.visibilityState !== 'visible') return;
    end();
    const item = {
      id: crypto.randomUUID(),
      identity: { media_type: identity.media_type, media_id: identity.media_id,
        season_number: identity.season_number, episode_number: identity.episode_number,
        title: String(identity.title || '').slice(0, 250) },
      authorized: false, queue: Promise.resolve()
    };
    active = item;
    try {
      const response = await fetch('/api/auth/me', { credentials:'same-origin', cache:'no-store' });
      if (!response.ok) return;
      const data = await response.json();
      if (active !== item || document.visibilityState !== 'visible' || !data.user) return;
      item.authorized = true;
      void send(item, 'start');
    } catch (_) { /* Signed-out and offline visitors are not tracked. */ }
  }
  let currentIdentity = null;
  document.addEventListener('zorvi:watch-page-opened', event => {
    if (!valid(event.detail)) return;
    currentIdentity = event.detail;
    void begin(currentIdentity);
  });
  document.addEventListener('zorvi:watch-page-changed', event => {
    if (!valid(event.detail)) return;
    currentIdentity = event.detail;
    void begin(currentIdentity);
  });
  document.addEventListener('zorvi:watch-page-closed', () => {
    currentIdentity = null;
    end();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') end(true);
    else if (currentIdentity) void begin(currentIdentity);
  });
  window.addEventListener('pagehide', () => end(true));
  setInterval(() => {
    if (active?.authorized && document.visibilityState === 'visible') {
      void send(active, 'heartbeat');
    }
  }, PERIOD);
})();
