/* Fire TV announcements: show once per TV app session for ten seconds of visible time. */
(() => {
  'use strict';
  const key = 'zorvi:tv:announcement-shown-v1';
  const root = document.documentElement;
  if (!/^(\/tv\/?|\/firetv\/?|\/cinema\/?|\/zorvi-tv\.html)$/.test(location.pathname)) return;
  let dismissed = false;
  try { dismissed = sessionStorage.getItem(key) === '1'; } catch (_) {}
  if (dismissed) root.classList.add('ztv-announcement-dismissed');
  const banner = document.getElementById('zorvi-announcement');
  if (!banner || dismissed) return;
  const DISPLAY_MS = 10000;
  let displayed = 0;
  let visibleSince = 0;
  let timeout = 0;
  let finished = false;
  const isVisible = () => !banner.hidden && !document.hidden && banner.isConnected;
  function markDismissed() {
    if (finished) return;
    finished = true;
    clearTimeout(timeout);
    try { sessionStorage.setItem(key, '1'); } catch (_) {}
    root.classList.add('ztv-announcement-fading');
    banner.setAttribute('aria-live', 'off');
    window.setTimeout(() => {root.classList.add('ztv-announcement-dismissed');banner.setAttribute('aria-hidden', 'true');}, 650);
  }
  function update() {
    if (finished) return;
    clearTimeout(timeout);
    const now = performance.now();
    if (visibleSince) { displayed += now - visibleSince; visibleSince = 0; }
    if (!isVisible()) return;
    if (displayed >= DISPLAY_MS) { markDismissed();return; }
    visibleSince = now;
    timeout = window.setTimeout(() => {
      const current = performance.now();
      displayed += current - visibleSince;
      visibleSince = 0;
      if (displayed >= DISPLAY_MS - 20) markDismissed();
      else update();
    }, DISPLAY_MS - displayed);
  }
  new MutationObserver(update).observe(banner, {attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange', update);
  window.addEventListener('pagehide', () => {clearTimeout(timeout);});
  update();
})();
