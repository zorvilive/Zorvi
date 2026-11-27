/* Zorvi Samsung TV remote adapter: loaded before existing Fire TV navigation. */
(function () {
  'use strict';
  var agent = navigator.userAgent || '';
  var params = new URLSearchParams(location.search || '');
  var isSamsungTV = /Tizen/i.test(agent) || params.get('zorviSamsungApp') === '1';
  if (!isSamsungTV) return;
  document.documentElement.classList.add('zorvi-samsung-tv');
  var startedAt = Date.now();
  var map = { 37:'ArrowLeft', 38:'ArrowUp', 39:'ArrowRight', 40:'ArrowDown', 13:'Enter',
              10252:'MediaPlayPause', 415:'MediaPlay', 19:'MediaPause',
              417:'MediaFastForward', 412:'MediaRewind', 413:'MediaStop' };
  // Samsung Back is keyCode 10009, not a regular Escape / browser-history key.
  document.addEventListener('keydown', function (event) {
    // The pairing dialog handles raw remote key codes itself; do not synthesize a second click.
    if(location.hostname==='zorvi.onrender.com'&&window.ZorviTVPairing&&window.ZorviTVPairing.isLocked())return;
    if (event.keyCode === 10009) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (typeof window.zorviTvBack === 'function') {
        window.zorviTvBack();
      } else {
        // During initial load the full UI may not have registered its handler yet.
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      }
      return;
    }
    var desired = map[event.keyCode];
    if (!desired || event.key === desired) return;
    // Some Samsung firmware sends key = 'Unidentified', while keyCode remains correct.
    // Existing Zorvi spatial focus handler expects event.key, so normalize the event.
    if (event.key && event.key !== 'Unidentified' && event.key !== 'Process' && event.key !== '') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    var target = event.target && event.target.dispatchEvent ? event.target : document;
    target.dispatchEvent(new KeyboardEvent('keydown', { key: desired, bubbles: true, cancelable: true }));
    if (desired === 'Enter') {
      var focus = document.activeElement;
      if (focus && /^(A|BUTTON)$/.test(focus.tagName) && !focus.disabled) focus.click();
    }
  }, true);
  function readyFocus() {
    var focused = document.activeElement;
    if (focused && focused !== document.body && focused !== document.documentElement) return;
    if (typeof window.zorviTvRestoreFocus === 'function') {
      window.zorviTvRestoreFocus();
    } else {
      var first = document.querySelector('.tv-header [data-tv-view="home"]');
      if (first && first.focus) first.focus();
    }
  }
  document.addEventListener('DOMContentLoaded', function () {
    var style = document.createElement('style');
    style.textContent = '.zorvi-samsung-tv button:focus,.zorvi-samsung-tv a:focus,.zorvi-samsung-tv input:focus{outline:3px solid #c78cff;outline-offset:3px}'+
      '.zorvi-samsung-tv .tv-shortcut-button{display:none!important}';
    document.head.appendChild(style);
    readyFocus();
  });
  // Remotely served HTML/assets refresh on the next launch. If the TV resumes
  // a long-open idle tab, refresh on resume only when not in active playback.
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - startedAt > 60 * 60 * 1000 &&
        !document.documentElement.classList.contains('tv-playing') &&
        !document.querySelector('.zpv-overlay')) {
      location.reload();
    }
  });
})();
