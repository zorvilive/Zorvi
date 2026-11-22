'use strict';

(() => {
  const maxLength = 360;
  const mediaSelector = 'video, audio, .zpv-screen iframe, #viewer #player iframe, #playerFrame iframe';
  const embeddedSelector = '.zpv-screen iframe, #viewer #player iframe, #playerFrame iframe';
  const banner = document.createElement('aside');
  banner.id = 'zorvi-announcement';
  banner.setAttribute('aria-live', 'polite');
  banner.setAttribute('aria-atomic', 'true');
  banner.hidden = true;
  const title = document.createElement('strong');
  title.textContent = 'Announcement';
  const text = document.createElement('p');
  const heading = document.createElement('div');
  heading.className = 'zann-heading';
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'zann-close';
  closeButton.setAttribute('aria-label', 'Dismiss announcement until next browser session');
  closeButton.title = 'Close announcement';
  closeButton.textContent = '×';
  heading.append(title, closeButton);
  banner.append(heading, text);
  document.body.append(banner);

  // A session cookie shares the banner state across site pages and tabs.
  // No expiry is assigned: the browser normally clears it when fully closed.
  // sessionStorage is a fallback when first-party cookies are unavailable.
  const SESSION_KEY = 'zorvi_announcement_session_v3';
  const SESSION_COOKIE = 'zorvi_announcement_session_v3';
  let messageVersion = '';
  let fadeTimeout = null;
  const VIEW_LIMIT_MS = 5 * 60 * 1000;
  let elapsedVisibleMs = 0;
  let dismissed = false;
  let visibleSince = null;
  let expiryTimer = null;
  let fading = false;
  const sessionCookie = () => {
    const pair = document.cookie.split(';').map(part => part.trim())
      .find(part => part.startsWith(SESSION_COOKIE + '='));
    if (!pair) return null;
    const match = /^(\d+)\.(\d+)\.(0|1)$/.exec(pair.slice(SESSION_COOKIE.length + 1));
    return match ? {
      version: match[1],
      elapsedVisibleMs: Math.min(VIEW_LIMIT_MS, Number(match[2])),
      dismissed: match[3] === '1'
    } : null;
  };
  function restoreForVersion(version) {
    try {
      const cookie = sessionCookie();
      const state = cookie || JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
      return state && state.version === version ? state : null;
    } catch { return null; }
  }

  function saveSession() {
    if (!messageVersion) return;
    const value = messageVersion + '.' + Math.floor(elapsedVisibleMs) + '.' + (dismissed ? '1' : '0');
    try {
      document.cookie = SESSION_COOKIE + '=' + value + '; Path=/; SameSite=Lax'
        + (location.protocol === 'https:' ? '; Secure' : '');
    } catch { /* Some privacy settings block first-party cookies. */ }
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ version: messageVersion, elapsedVisibleMs, dismissed }));
    } catch { /* Session persistence is best effort when storage is blocked. */ }
  }
  // Keep the current tab in sync with an announcement dismissed in another tab.
  function syncFromCookie() {
    const shared = sessionCookie();
    if (!shared || shared.version !== messageVersion) return;
    if (shared.dismissed && !dismissed) {
      dismissed = true;
      stopCounting();
      banner.hidden = true;
    } else if (!dismissed && shared.elapsedVisibleMs > elapsedVisibleMs && visibleSince === null) {
      elapsedVisibleMs = shared.elapsedVisibleMs;
    }
  }

  function stopCounting() {
    if (expiryTimer !== null) clearTimeout(expiryTimer);
    expiryTimer = null;
    if (visibleSince === null) return;
    elapsedVisibleMs = Math.min(VIEW_LIMIT_MS,
      elapsedVisibleMs + Math.max(0, performance.now() - visibleSince));
    visibleSince = null;
    saveSession();
  }

  function dismissAnnouncement() {
    if (dismissed) return;
    stopCounting();
    dismissed = true;
    saveSession();
    fading = true;
    banner.classList.add('zann-fading');
    banner.setAttribute('aria-hidden', 'true');
    // Retain the element long enough to animate instead of hiding instantly.
    fadeTimeout = window.setTimeout(() => {
      banner.hidden = true;
      fading = false;
      fadeTimeout = null;
      banner.classList.remove('zann-fading');
    }, 300);
  }

  closeButton.addEventListener('click', dismissAnnouncement);

  let message = '';
  let revision = 0;
  let refreshing = false;
  let visibilityFrame = 0;
  let placementFrame = 0;

  // Keep the announcement level with the bottom-right actions on wide screens.
  // If the two would touch on a narrower desktop, raise ONLY the announcement.
  function placeBanner() {
    if (banner.hidden) return;
    const controls = document.querySelector('.zhelp-widget, .zchristmas-controls');
    const mobileDock = document.querySelector('.zorvi-mobile-dock');
    const mobileVisible = mobileDock && mobileDock.getClientRects().length > 0;
    if (!controls || !controls.getClientRects().length || mobileVisible) {
      banner.classList.remove('zann-raised');
      banner.style.removeProperty('--zann-footer-clearance');
      return;
    }
    const actionRect = controls.getBoundingClientRect();
    const noticeRect = banner.getBoundingClientRect();
    const horizontalConflict = noticeRect.left < actionRect.right + 12 &&
      noticeRect.right + 12 > actionRect.left;
    if (horizontalConflict) {
      const requiredBottom = Math.max(16, window.innerHeight - actionRect.top + 12);
      banner.style.setProperty('--zann-footer-clearance', Math.ceil(requiredBottom) + 'px');
      banner.classList.add('zann-raised');
    } else {
      banner.classList.remove('zann-raised');
      banner.style.removeProperty('--zann-footer-clearance');
    }
  }

  function schedulePlacement() {
    if (placementFrame) return;
    placementFrame = requestAnimationFrame(() => {
      placementFrame = 0;
      placeBanner();
    });
  }

  function mediaIsActive() {
    if (document.fullscreenElement || document.pictureInPictureElement) return true;
    const native = [...document.querySelectorAll('video, audio')].some(media =>
      !media.paused && !media.ended && !media.error);
    return native || [...document.querySelectorAll(embeddedSelector)].some(frame =>
      frame.dataset.zorviPlayback !== 'idle' && frame.src && frame.src !== 'about:blank');
  }

  function syncVisibility() {
    syncFromCookie();
    if (dismissed) {
      if (!fading) banner.hidden = true;
      return;
    }

    // Count only time spent viewing the visible announcement. Navigating
    // elsewhere on Zorvi keeps the accumulated time within this tab session.
    const canDisplay = Boolean(message) && !document.hidden && !mediaIsActive();
    if (!canDisplay) {
      stopCounting();
      banner.hidden = true;
      return;
    }
    if (elapsedVisibleMs >= VIEW_LIMIT_MS) {
      dismissAnnouncement();
      return;
    }
    banner.hidden = false;
    banner.removeAttribute('aria-hidden');
    schedulePlacement();
    if (visibleSince === null) {
      visibleSince = performance.now();
      expiryTimer = window.setTimeout(() => {
        stopCounting();
        if (elapsedVisibleMs >= VIEW_LIMIT_MS) dismissAnnouncement();
        else syncVisibility();
      }, Math.ceil(VIEW_LIMIT_MS - elapsedVisibleMs));
    }
  }

  function scheduleVisibility() {
    if (visibilityFrame) return;
    visibilityFrame = requestAnimationFrame(() => {
      visibilityFrame = 0;
      syncVisibility();
    });
  }

  function showMessage(value, version) {
    const nextMessage = typeof value === 'string' ? value : '';
    const nextVersion = nextMessage && /^\d+$/.test(String(version ?? ''))
      ? String(version) : '';
    if (message !== nextMessage || messageVersion !== nextVersion) {
      stopCounting(); // Save the previous announcement's exposure first.
      message = nextMessage;
      messageVersion = nextVersion;
      dismissed = false;
      elapsedVisibleMs = 0;
      if (fadeTimeout !== null) {
        clearTimeout(fadeTimeout);
        fadeTimeout = null;
      }
      fading = false;
      banner.classList.remove('zann-fading');
      banner.removeAttribute('aria-hidden');
      const state = messageVersion ? restoreForVersion(messageVersion) : null;
      if (state) {
        elapsedVisibleMs = Number.isFinite(state.elapsedVisibleMs)
          ? Math.min(VIEW_LIMIT_MS, Math.max(0, state.elapsedVisibleMs)) : 0;
        dismissed = state.dismissed === true;
      }
      saveSession(); // Old dismissal must never hide a newly published notice.
    }
    if (text.textContent !== nextMessage) text.textContent = nextMessage;
    syncVisibility();
  }

  // Only the immutable, server-verified owner can see the publishing editor.
  // A regular admin still sees normal site announcements as a viewer.
  let admin = null;
  if (/^\\/admin\\/?$/i.test(location.pathname)) {
    fetch('/api/admin/me', {credentials:'same-origin',cache:'no-store',
      signal:AbortSignal.timeout(8000)})
      .then(async response => response.ok ? response.json() : null)
      .then(profile => {
        if (profile?.owner !== true) return;
        admin = buildAdminControls();
        admin?.load(message);
      }).catch(() => { /* No owner verification means no publishing controls. */ });
  }
  async function refresh() {
    if (refreshing || document.hidden) return;
    const requestedRevision = revision;
    refreshing = true;
    try {
      const response = await fetch('/api/announcement', {
        cache: 'no-store', signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw new Error('Announcement unavailable');
      const result = await response.json();
      if (requestedRevision !== revision) return;
      showMessage(result.message, result.revision);
      admin?.load(message);
    } catch {
      admin?.offline();
    } finally {
      refreshing = false;
    }
  }

  function buildAdminControls() {
    if (!/^\/admin\/?$/i.test(location.pathname)) return null;
    const overview = document.getElementById('overviewPage');
    if (!overview) return null;
    const panel = document.createElement('section');
    panel.className = 'panel zorvi-announcement-editor';
    const heading = document.createElement('h2');
    heading.textContent = 'Global announcement';
    const form = document.createElement('form');
    const label = document.createElement('label');
    label.htmlFor = 'zorvi-announcement-message';
    label.textContent = 'Message';
    const field = document.createElement('textarea');
    field.id = label.htmlFor;
    field.maxLength = maxLength;
    field.rows = 3;
    field.required = true;
    field.disabled = true;
    const buttons = document.createElement('div');
    buttons.className = 'zorvi-announcement-actions';
    const publish = document.createElement('button');
    publish.type = 'submit';
    publish.textContent = 'Publish';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Take down';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = 'Loading announcement…';
    buttons.append(publish, remove);
    form.append(label, field, buttons, status);
    panel.append(heading, form);
    overview.prepend(panel);

    let loaded = false;
    let live = '';
    let busy = false;
    function controls() {
      field.disabled = busy || !loaded;
      publish.disabled = field.disabled || !field.value.trim() || field.value.trim() === live;
      publish.textContent = live ? 'Update' : 'Publish';
      remove.disabled = busy || !loaded || !live;
    }

    async function save(method) {
      if (busy || !loaded) return;
      busy = true;
      revision++;
      controls();
      try {
        const response = await fetch('/api/admin/announcement', {
          method, credentials: 'same-origin', signal: AbortSignal.timeout(10000),
          ...(method === 'PUT' && {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: field.value })
          })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Announcement could not be saved.');
        revision++;
        live = data.message;
        field.value = live;
        showMessage(live, data.revision);
        status.textContent = live ? 'Announcement is live.' : 'Announcement taken down.';
      } catch (error) {
        status.textContent = error.message || 'Announcement could not be saved.';
      } finally {
        busy = false;
        controls();
      }
    }

    field.addEventListener('input', controls);
    form.addEventListener('submit', event => { event.preventDefault(); void save('PUT'); });
    remove.addEventListener('click', () => void save('DELETE'));
    controls();
    return {
      load(value) {
        if (busy) return;
        if (!loaded || field.value === live) field.value = value;
        if (!loaded || live !== value) status.textContent = value ? 'Announcement is live.' : 'No announcement is live.';
        loaded = true;
        live = value;
        controls();
      },
      offline() {
        if (!loaded) status.textContent = 'Could not load the announcement. Retrying shortly.';
      }
    };
  }

  for (const event of ['play', 'playing', 'pause', 'ended', 'emptied', 'error', 'enterpictureinpicture', 'leavepictureinpicture']) {
    document.addEventListener(event, e => {
      if (e.target instanceof HTMLMediaElement) scheduleVisibility();
    }, true);
  }
  document.addEventListener('fullscreenchange', scheduleVisibility);
  new MutationObserver(records => {
    const relevant = records.some(record => record.type === 'attributes'
      ? record.target.matches(mediaSelector)
      : [...record.addedNodes, ...record.removedNodes].some(node =>
        node instanceof Element && (node.matches(mediaSelector) || node.querySelector(mediaSelector))));
    if (relevant) scheduleVisibility();
    // Help and Christmas action docks can be appended after this script starts.
    if (records.some(record => record.type === 'childList' &&
      [...record.addedNodes, ...record.removedNodes].some(node =>
        node instanceof Element && (
          node.matches('.zhelp-widget, .zchristmas-controls') ||
          node.querySelector('.zhelp-widget, .zchristmas-controls')
        )))) schedulePlacement();
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['src', 'data-zorvi-playback'] });
  window.addEventListener('resize', schedulePlacement);
  window.addEventListener('orientationchange', schedulePlacement);
  document.fonts?.ready?.then(schedulePlacement).catch(() => {});

  document.addEventListener('visibilitychange', () => {
    // Pause the five-minute counter when the tab enters the background.
    syncVisibility();
    if (!document.hidden) void refresh();
  });
  window.addEventListener('pagehide', () => {
    stopCounting();
    banner.hidden = true;
  });
  window.addEventListener('pageshow', () => { syncVisibility(); void refresh(); });
  setInterval(refresh, 10000);
  void refresh();
})();
