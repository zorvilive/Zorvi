/* Universal TV-browser shortcut onboarding: existing Zorvi TV UI remains unchanged. */
(function () {
  'use strict';
  var ua = navigator.userAgent || '';
  var nativeWrapper = /\bZorviTV\//i.test(ua);
  var samsung = /Tizen|SMART[- ]?TV/i.test(ua);
  var lg = /webOS|web0S|NetCast/i.test(ua);
  var fire = /Fire TV|\bAFT[A-Z0-9]{3,}\b/i.test(ua);
  var tvBrowser = samsung || lg || fire || /HbbTV|BRAVIA|Viera|Roku|GoogleTV|Android TV/i.test(ua);
  var open = document.getElementById('tvShortcutOpen');
  var dialog = document.getElementById('tvShortcutDialog');
  if (!open || !dialog) return;
  var closeButton = document.getElementById('tvShortcutClose');
  var done = document.getElementById('tvShortcutDone');
  var copy = document.getElementById('tvShortcutCopy');
  var fullscreen = document.getElementById('tvShortcutFullscreen');
  var feedback = document.getElementById('tvShortcutFeedback');
  var steps = document.getElementById('tvShortcutSteps');
  var desc = document.getElementById('tvShortcutDescription');
  var caveat = dialog.querySelector('.tv-shortcut-caveat');
  var platformButtons = Array.prototype.slice.call(dialog.querySelectorAll('[data-tv-shortcut-device]'));
  var allControls = [closeButton].concat(platformButtons, [copy, fullscreen, done]);
  var lastFocus = null;
  var link = location.origin + '/tv';
  var onboardingKey = 'zorvi-universal-tv-guide-seen-v2';
  var platform = samsung ? 'samsung' : lg ? 'lg' : fire ? 'fire' : 'other';
  document.getElementById('tvShortcutUrl').textContent = link;

  var guides = {
    samsung: {
      title: 'Samsung TV — Internet browser',
      steps: [
        ['Open Zorvi', 'From Samsung Home, open Internet and enter your Zorvi website address.'],
        ['Save a bookmark', 'In the browser toolbar or menu, choose the star or Bookmarks / Favorites option (wording varies by model).'],
        ['Open it again', 'Next time, open Internet > Bookmarks / Favorites and choose Zorvi. The saved /tv link opens the TV interface.']
      ],
      note: 'Samsung Internet on TVs generally does not install website PWAs as separate Smart Hub apps. Bookmarks are the supported quick-access fallback.'
    },
    lg: {
      title: 'LG TV — web browser',
      steps: [
        ['Open Zorvi', 'From the LG Home screen, open the Web Browser and enter the Zorvi website address.'],
        ['Save the page', 'Look for the browser Bookmarks / Favorites option and save the current Zorvi TV page, if offered.'],
        ['Use the shortcut', 'Reopen the Web Browser and select Zorvi from its saved bookmarks / favorites.']
      ],
      note: 'LG webOS browser features vary by TV. Saving a webpage does not install a native LG app or guarantee an icon on the TV home screen.'
    },
    fire: {
      title: 'Amazon Fire TV — Silk browser',
      steps: [
        ['Open Silk', 'On Fire TV, launch the Amazon Silk internet browser and visit Zorvi.'],
        ['Save quick access', 'Use the browser bookmark / favorites control, if available, to save the Zorvi TV page.'],
        ['Return to Zorvi', 'Open Silk and choose your saved Zorvi bookmark. If you already use the Zorvi Firestick app, you can keep using that instead.']
      ],
      note: 'A Silk bookmark is not a separately installed Fire TV app. Use the existing Firestick application for a native app icon.'
    },
    other: {
      title: 'Smart TV — web browser',
      steps: [
        ['Open your browser', 'Open the built-in TV web browser and enter your Zorvi website address.'],
        ['Save the link', 'If the TV browser has Bookmarks or Favorites, save this Zorvi TV page.'],
        ['Launch next time', 'Open the browser and select the saved Zorvi TV link; some TV browsers have no bookmark or home-screen shortcut feature.']
      ],
      note: 'TV features differ by manufacturer, model and browser. A browser shortcut cannot create a native installed app icon.'
    }
  };
  function seen() { try { return localStorage.getItem(onboardingKey) === '1'; } catch (_) { return false; } }
  function markSeen() { try { localStorage.setItem(onboardingKey, '1'); } catch (_) {} }
  function visible() { return !dialog.hidden; }
  function focus(el) { if (!el) return; try { el.focus({preventScroll:true}); } catch (_) { el.focus(); } }
  function selected(newPlatform) {
    if (!guides[newPlatform]) return;
    platform = newPlatform;
    var guide = guides[newPlatform];
    desc.textContent = guide.title + ': get back to Zorvi quickly, without installing a native app.';
    caveat.textContent = guide.note;
    platformButtons.forEach(function (btn) {
      var active = btn.getAttribute('data-tv-shortcut-device') === newPlatform;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('is-active', active);
    });
    while (steps.firstChild) steps.removeChild(steps.firstChild);
    guide.steps.forEach(function (step, i) {
      var li = document.createElement('li');
      var number = document.createElement('span'); number.className = 'tv-shortcut-number'; number.textContent = i + 1;
      var detail = document.createElement('div');
      var title = document.createElement('strong'); title.textContent = step[0];
      var p = document.createElement('p'); p.textContent = step[1];
      detail.appendChild(title); detail.appendChild(p);
      li.appendChild(number); li.appendChild(detail); steps.appendChild(li);
    });
  }
  selected(platform);
  function closeGuide() {
    if (!visible()) return;
    dialog.hidden = true; markSeen(); document.body.classList.remove('tv-shortcut-open');
    focus(lastFocus && lastFocus.isConnected ? lastFocus : open);
  }
  function showGuide() {
    if (nativeWrapper) return;
    lastFocus = document.activeElement;
    feedback.textContent = '';
    dialog.hidden = false;
    document.body.classList.add('tv-shortcut-open');
    focus(platformButtons.filter(function(b){ return b.getAttribute('aria-pressed') === 'true'; })[0] || done);
  }
  if (nativeWrapper) { open.hidden = true; return; }
  open.addEventListener('click', showGuide);
  closeButton.addEventListener('click', closeGuide);
  done.addEventListener('click', closeGuide);
  dialog.addEventListener('click', function(event){ if (event.target === dialog) closeGuide(); });
  platformButtons.forEach(function(btn) { btn.addEventListener('click', function(){ selected(btn.getAttribute('data-tv-shortcut-device')); }); });
  copy.addEventListener('click', function () {
    if (!navigator.clipboard || !navigator.clipboard.writeText) { feedback.textContent = 'Use the Zorvi TV link displayed above when bookmarking this page.'; return; }
    navigator.clipboard.writeText(link).then(function(){ feedback.textContent = 'Zorvi TV link copied.'; }, function(){ feedback.textContent = 'Copy is unavailable in this browser. Save the page as a bookmark instead.'; });
  });
  fullscreen.addEventListener('click', function () {
    if (!document.documentElement.requestFullscreen) { feedback.textContent = 'This browser does not support webpage fullscreen mode.'; return; }
    var result;
    try { result = document.documentElement.requestFullscreen(); }
    catch (_) { feedback.textContent = 'Fullscreen is blocked by this TV browser.'; return; }
    if (result && result.then) result.then(function(){ feedback.textContent = 'Fullscreen is on. Press Back to exit.'; }, function(){ feedback.textContent = 'Fullscreen is blocked by this TV browser.'; });
  });
  // Capture TV remote keys only while this guide is open. Deterministic, no wrap/jumps.
  window.addEventListener('keydown', function(event) {
    if (!visible()) return;
    var key = ({37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',13:'Enter',23:'Enter',27:'Escape',4:'GoBack',461:'GoBack',10009:'GoBack'})[event.keyCode] || event.key;
    if (['GoBack', 'BrowserBack', 'Escape', 'Backspace'].indexOf(key) !== -1) {
      event.preventDefault(); event.stopImmediatePropagation(); closeGuide(); return;
    }
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(key) !== -1) {
      event.preventDefault(); event.stopImmediatePropagation();
      var i = allControls.indexOf(document.activeElement);
      var n = i < 0 ? 0 : Math.max(0, Math.min(allControls.length - 1, i + ((key === 'ArrowLeft' || key === 'ArrowUp') ? -1 : 1)));
      focus(allControls[n]); return;
    }
    if (key === 'Enter') {
      event.preventDefault(); event.stopImmediatePropagation();
      var active = document.activeElement;
      if (allControls.indexOf(active) !== -1) active.click();
    }
    if (key === 'Tab') {
      var pos = allControls.indexOf(document.activeElement);
      if (pos === -1) { event.preventDefault(); focus(allControls[0]); return; }
      if ((event.shiftKey && pos === 0) || (!event.shiftKey && pos === allControls.length - 1)) {
        event.preventDefault(); focus(allControls[event.shiftKey ? allControls.length - 1 : 0]);
      }
    }
  }, true);
  var setup = /(?:^|[?&])setup=1(?:&|$)/.test(location.search);
  if (setup) setTimeout(showGuide, 300);
  else if (tvBrowser && !seen()) {
    var count = 0;
    var interval = setInterval(function () {
      count++;
      var locale = document.getElementById('tvLanguageDialog');
      var player = document.querySelector('.zpv-overlay');
      if ((locale && !locale.hidden) || player) {
        if (count > 120) clearInterval(interval);
        return;
      }
      clearInterval(interval);
      if (!seen()) showGuide();
    }, 500);
  }
})();
