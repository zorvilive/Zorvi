/* Zorvi TV install-center D-pad navigation. Scoped to /assets/tv.html; no player changes. */
(function () {
  'use strict';
  var ua = navigator.userAgent || '';
  var tvMode = /\bZorviTV\/|Fire\s*TV|\bAFT[A-Z0-9]+\b|Android\s*TV|Google\s*TV|Tizen|webOS|NetCast|SMART[- ]?TV|HbbTV|Roku/i.test(ua) ||
    /(?:^|[?&])tvremote=1(?:&|$)/.test(location.search);
  if (tvMode) document.documentElement.classList.add('zi-tv-remote');

  var buttonSelector = 'button:not([disabled]), a[href], select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
  var lastFocus = null;
  var lastRemoteWasEnter = false;
  var base = document.getElementById('main');
  if (!base || !document.getElementById('ziDevices')) return;

  function visible(node) {
    if (!node || !node.isConnected || node.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
    var rects = node.getClientRects();
    if (!rects || !rects.length) return false;
    var style = window.getComputedStyle(node);
    return style.display !== 'none' && style.visibility !== 'hidden' && style.visibility !== 'collapse';
  }
  function controls() {
    return Array.prototype.filter.call(document.querySelectorAll(buttonSelector), function (node) {
      return visible(node) && !node.hasAttribute('disabled') && node.getAttribute('tabindex') !== '-1';
    });
  }
  function focus(node) {
    if (!visible(node)) return false;
    try { node.focus({preventScroll:true}); } catch (_) { node.focus(); }
    if (document.activeElement !== node) return false;
    lastFocus = node;
    try { node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'}); } catch (_) {}
    return true;
  }
  function selectedDevice() {
    return document.querySelector('.zi-device[aria-pressed="true"]') || document.querySelector('.zi-device');
  }
  function returnToTV() {
    location.assign('/tv');
    return true;
  }
  // The Fire TV native wrapper asks the web page to handle Back and may forward remote keys.
  // The guide must provide these hooks too, not just the /tv home view.
  window.zorviTvBack = returnToTV;
  window.zorviTvRestoreFocus = function () {
    if (visible(document.activeElement) && document.activeElement.matches(buttonSelector)) return true;
    return focus(lastFocus) || focus(selectedDevice()) || focus(document.getElementById('ziReturnTop'));
  };
  window.zorviTvRemoteKey = function (key) {
    if (typeof key !== 'string' || !/^(ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Enter|GoBack|BrowserBack|Escape)$/.test(key)) return false;
    var event = new KeyboardEvent('keydown', {key:key,bubbles:true,cancelable:true});
    document.dispatchEvent(event);
    if (key === 'Enter') {
      var active = document.activeElement;
      if (active && visible(active) && /^(BUTTON|A)$/.test(active.tagName) && !active.disabled) active.click();
    }
    return true;
  };

  function normalize(event) {
    var remap = {
      37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',13:'Enter',23:'Enter',66:'Enter',
      4:'GoBack',461:'GoBack',10009:'GoBack',27:'Escape'
    };
    if (remap[event.keyCode]) return remap[event.keyCode];
    return event.key === 'Backspace' && !event.target.matches('input,textarea') ? 'GoBack' : event.key;
  }
  function nearest(current, direction) {
    var origin = current.getBoundingClientRect();
    var x = origin.left + origin.width / 2;
    var y = origin.top + origin.height / 2;
    var horizontal = direction === 'ArrowLeft' || direction === 'ArrowRight';
    var sign = direction === 'ArrowLeft' || direction === 'ArrowUp' ? -1 : 1;
    var best = null, lowest = Infinity;
    controls().forEach(function (candidate) {
      if (candidate === current) return;
      var r = candidate.getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var primary = sign * (horizontal ? cx - x : cy - y);
      var cross = Math.abs(horizontal ? cy - y : cx - x);
      // Only controls in the requested half-plane can receive focus; no wrap/jump.
      if (primary < 5) return;
      var score = primary + cross * 2.7;
      if (score < lowest) { lowest = score; best = candidate; }
    });
    return best;
  }
  function goToGuide() { focus(document.getElementById('ziCTA')); }
  function goToDevices() { focus(selectedDevice()); }
  var jump = document.getElementById('ziGoToGuide');
  if (jump) jump.addEventListener('click', goToGuide);
  var change = document.getElementById('ziChangeDevice');
  if (change) change.addEventListener('click', goToDevices);

  document.addEventListener('focusin', function (event) {
    var node = event.target;
    if (!node || !node.matches || !node.matches(buttonSelector) || !visible(node)) return;
    lastFocus = node;
    // Fire TV renders a tall guide in a short viewport: show whichever control is focused.
    try { node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'}); } catch (_) {}
  });

  document.addEventListener('keydown', function (event) {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    var key = normalize(event);
    var editable = event.target.matches && event.target.matches('input,textarea,[contenteditable="true"]');
    if (['GoBack','BrowserBack','Escape'].indexOf(key) !== -1 && !editable) {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!event.repeat) returnToTV();
      return;
    }
    if (key === 'Enter') {
      // A TV-remote press on a device card selects it, then places focus on the action.
      if (event.repeat) { event.preventDefault(); return; }
      var active = document.activeElement;
      if (active && active.hasAttribute('data-platform')) {
        lastRemoteWasEnter = true;
        setTimeout(function () {
          if (lastRemoteWasEnter && active.getAttribute('aria-pressed') === 'true') goToGuide();
          lastRemoteWasEnter = false;
        }, 0);
      }
      // Browser keydown Enter activates buttons natively. Unidentified-key Fire OS devices
      // need manual activation; native bridge performs its own click and must not double it.
      if (!event.isTrusted) return;
      if (event.key !== 'Enter' && event.key !== 'NumpadEnter' && active &&
          /^(BUTTON|A)$/.test(active.tagName) && visible(active)) {
        event.preventDefault(); active.click();
      }
      return;
    }
    if (!/^Arrow(Left|Right|Up|Down)$/.test(key) || editable) return;
    event.preventDefault(); event.stopImmediatePropagation();
    var current = document.activeElement;
    if (!current || !visible(current) || current === document.body || !current.matches(buttonSelector)) {
      focus(selectedDevice()) || focus(document.getElementById('ziReturnTop'));
      return;
    }
    var target = nearest(current, key);
    if (target) focus(target);
  }, true);

  document.addEventListener('click', function (event) {
    var button = event.target.closest && event.target.closest('[data-platform]');
    if (!button || !lastRemoteWasEnter) return;
    // The selection handler in tv-install-center.js runs first and updates the guide.
    setTimeout(function () { goToGuide(); }, 0);
  });

  // Ensure the first remote press never lands on <body> after entering this route.
  if (tvMode) {
    requestAnimationFrame(function () { window.zorviTvRestoreFocus(); });
  }
})();
