'use strict';
// The Zorvi frame is sandboxed; this inner Stellar iframe deliberately is not.
// Browser sandbox limits are inherited from the parent frame by its children.
// Avoid forwarding any messages from third-party nested players or other tabs.
(() => {
  const STELLAR_ORIGIN = 'https://stellar.rip';
  const parentOrigin = location.origin;
  const inner = document.getElementById('stellar');
  if (!inner) return;

  let url;
  try { url = new URL(new URLSearchParams(location.search).get('embed') || ''); }
  catch (_) { return; }
  if (url.origin !== STELLAR_ORIGIN ||
      !/^\/(?:[a-z]{2}(?:-[A-Za-z]{2})?)\/watch\/embed\/(?:movie\/\d+|tv\/\d+-\d+-\d+)$/.test(url.pathname)) return;
  inner.src = url.href;

  window.addEventListener('message', event => {
    if (event.source === inner.contentWindow && event.origin === STELLAR_ORIGIN) {
      const payload = event.data;
      if (!payload || typeof payload !== 'object' ||
          !['STELLAR_EMBED_READY', 'PLAYER_EVENT'].includes(payload.type)) return;
      try { window.parent.postMessage({ type: 'ZORVI_STELLAR_EVENT', payload }, parentOrigin); }
      catch (_) { /* Parent may have closed the player. */ }
      return;
    }
    if (event.source === window.parent && event.origin === parentOrigin &&
        event.data?.type === 'ZORVI_STELLAR_INIT') {
      try { inner.contentWindow?.postMessage({ type: 'STELLAR_EMBED_INIT' }, STELLAR_ORIGIN); }
      catch (_) { /* No provider control if the embed is unavailable. */ }
    }
  });
})();
