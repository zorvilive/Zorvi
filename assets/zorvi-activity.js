'use strict';
/* Visible-tab presence for accounts and cookie-based guests. No IP or device fingerprint storage. */
(() => {
  if (window.__zorviPresenceTrackerActive) return;
  window.__zorviPresenceTrackerActive = true;
  const PERIOD = 10000;
  const MIN_GAP = 45000;
  const PAGE_CHANGE_GAP = 12000;
  let signedIn = false;
  let checking = false;
  let sending = false;
  let lastAuthCheck = 0;
  let lastSuccessfulPing = 0;
  let lastSuccessfulPage = null;
  let lastSignature = null;
  let watchIdentity = null;
  let playbackState = 'unconfirmed';

  function showGuestTag(tag) {
    const valid = typeof tag === 'string' && /^Guest-[A-F0-9]{8}$/.test(tag);
    const chip = document.getElementById('zorviGuestTag');
    if (chip) { chip.hidden = !valid; if (valid) chip.textContent = 'Browsing as ' + tag; }
    const account = document.getElementById('openAccount');
    if (account && valid) {
      account.title = 'Browsing as ' + tag + ' · Create an account to keep your activity';
      account.setAttribute('aria-label', 'Account · ' + tag);
    }
  }

  function visible() { return document.visibilityState !== 'hidden'; }
  // Report a broad page category only. No search terms, movie titles, IDs,
  // email addresses, URL parameters, or browser/device identifiers.
  function pageCategory() {
    const path = location.pathname.toLowerCase().replace(/\/+$/, '') || '/';
    if (watchIdentity && document.querySelector('.zpv-overlay'))
      return watchIdentity.media_type === 'tv' ? 'watch_series' : 'watch_movie';
    if (document.querySelector('.zpv-overlay')) {
      // Covers player-open cases where the click handler prevented URL routing.
      return /^\/series\//.test(path) ? 'watch_series' : 'watch_movie';
    }
    if (/^\/watch\/movie\/[1-9]\d{0,9}$/.test(path)) return 'watch_movie';
    if (/^\/watch\/tv\/[1-9]\d{0,9}$/.test(path)) return 'watch_series';
    if (/^\/movie\/[1-9]\d{0,9}$/.test(path)) return 'movie_detail';
    if (/^\/series\/[1-9]\d{0,9}$/.test(path)) return 'series_detail';
    if (['/', '/index.html'].includes(path)) return 'home';
    if (['/tv', '/firetv', '/cinema', '/zorvi-tv.html'].includes(path)) return 'tv';
    if (path === '/friends') return 'friends';
    if (path.startsWith('/party')) return 'watch_party';
    if (path.startsWith('/profile')) return 'profile';
    if (path === '/admin' || path === '/live/admin') return 'admin';
    if (['/live', '/livetv', '/live-tv', '/sports', '/sports-ppv'].includes(path)) return 'live';
    if (['/lists', '/my-list'].includes(path)) return 'lists';
    if (path === '/music') return 'music';
    if (path === '/help') return 'help';
    if (path === '/security') return 'security';
    if (['/login', '/register', '/forgot-password', '/reset-password'].includes(path)) return 'account';
    if (['/movies', '/series', '/anime', '/discover', '/trending', '/coming-soon'].includes(path)) return 'browse';
    return 'other';
  }
  function currentMedia(page) {
    if (!['movie_detail','series_detail','watch_movie','watch_series'].includes(page)) return {};
    const watching = page === 'watch_movie' || page === 'watch_series';
    const fallback = /^\/(?:movie|series|watch\/(?:movie|tv))\/([1-9]\d{0,9})\/?$/.exec(location.pathname);
    const title = (watching ? watchIdentity?.title : null) ||
      document.querySelector('#detailTitle')?.textContent?.trim() || '';
    const data = {
      title: String(title).slice(0,160),
      media_type: page === 'watch_movie' || page === 'movie_detail' ? 'movie' : 'tv',
      playback_state: watching ? playbackState : 'details'
    };
    if (watchIdentity && watching) {
      data.media_id=watchIdentity.media_id;
      data.season_number=watchIdentity.season_number;
      data.episode_number=watchIdentity.episode_number;
    } else if (fallback) data.media_id=Number(fallback[1]);
    return data;
  }

  document.addEventListener('zorvi:watch-page-opened', event => {
    watchIdentity=event.detail || null; playbackState='unconfirmed'; void ping(true);
  });
  document.addEventListener('zorvi:watch-page-changed', event => {
    watchIdentity=event.detail || null; playbackState='unconfirmed'; void ping(true);
  });
  document.addEventListener('zorvi:watch-page-closed', () => {
    watchIdentity=null; playbackState='unconfirmed'; void ping(true);
  });
  document.addEventListener('zorvi:watch-playback-state', event => {
    if (!watchIdentity) return;
    const next=event.detail?.state;
    if (!['unconfirmed','playing','paused','ended'].includes(next)) return;
    if (playbackState === next) return;
    playbackState=next; void ping(true);
  });

  async function boundedFetch(url,options={}){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
    try{return await fetch(url,{...options,signal:controller.signal});}finally{clearTimeout(timer);}
  }
  async function checkSignIn() {
    if (checking || Date.now() - lastAuthCheck < 12000) return;
    checking = true;
    lastAuthCheck = Date.now();
    try {
      const res = await boundedFetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) return;
      signedIn = Boolean((await res.json()).user);
      if (signedIn) showGuestTag(null);
    } catch (_) { /* Transient mobile/Wi-Fi failures are retried on the next tick. */ }
    finally { checking = false; }
  }
  function currentUi(){
    const root=document.documentElement;
    // Only report an actual rendered appearance, not the default on unrelated pages.
    const value=root.dataset.tvExperience||root.dataset.zsiteStyle||root.dataset.zstyle;
    return ['zorvi','netflix','prime'].includes(value)?value:null;
  }
  async function ping(force = false) {
    if (!visible() || sending) return;
    if (!signedIn) await checkSignIn();
    if (!visible() || sending) return;
    const page = pageCategory();
    const media = currentMedia(page);
    const ui=currentUi();
    const signature = JSON.stringify([page,media.title,media.media_id,media.season_number,media.episode_number,media.playback_state,ui]);
    const changed = signature !== lastSignature;
    const interval = changed ? (force ? 0 : PAGE_CHANGE_GAP) : MIN_GAP;
    if (Date.now() - lastSuccessfulPing < interval) return;
    sending = true;
    try {
      const sendRequest = () => boundedFetch(signedIn ? '/api/activity/ping' : '/api/guest/ping', {
        method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({page,...media,...(ui?{ui}:{})})
      });
      // Serialize simultaneous first-time guest visits in two tabs. The next
      // tab reuses the cookie set by the first, rather than creating a duplicate.
      const res = !signedIn && navigator.locks?.request
        ? await navigator.locks.request('zorvi-guest-presence', {mode:'exclusive',ifAvailable:true}, lock=>lock?sendRequest():null)
        : await sendRequest();
      if (!res)return;
      if (res.ok) {
        if (!signedIn && res.status === 200) {
          const identity = await res.json().catch(() => null);
          if (identity?.type === 'guest') showGuestTag(identity.tag);
        } else if (!signedIn && res.status === 204) {
          // A signed-in session may have appeared in another tab.
          showGuestTag(null);
          lastAuthCheck = 0;
        }
        lastSuccessfulPing = Date.now();
        lastSuccessfulPage = page;
        lastSignature = signature;
      } // Never silence retries after a failed request.
      else if (res.status === 401) { signedIn = false; lastAuthCheck = 0; }
    } catch (_) { /* Network failure: keep trying, never interrupt playback. */ }
    finally { sending = false; }
  }
  function onReturn() { if (visible()) void ping(); }
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('pageshow', onReturn);
  window.addEventListener('online', onReturn);
  window.addEventListener('focus', onReturn);
  for(const type of ['zorvi:site-style-changed','zorvi:browse-style-changed','storage'])window.addEventListener(type,()=>void ping(true));
  // Fire TV updates its root data attribute when the user changes appearance.
  new MutationObserver(()=>void ping(true)).observe(document.documentElement,{attributes:true,attributeFilter:['data-tv-experience','data-zsite-style','data-zstyle']});
  setInterval(() => { void ping(); }, PERIOD);
  void ping();
})();
