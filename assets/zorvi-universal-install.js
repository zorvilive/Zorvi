/* Public Zorvi "Get App" device guide. Works alongside existing mobile PWA install prompt. */
(function () {
  'use strict';
  // Installed televisions and TV browsers do not need an installation shortcut.
  if (['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()) && (document.documentElement.classList.contains('zorvi-tv-device') || /^\/tv(?:\/|$)/.test(location.pathname) || /SMART[- ]?TV|Tizen|webOS|web0S|NetCast|HbbTV|BRAVIA|Viera|Roku|GoogleTV|Android TV|Fire TV|AFT[A-Z0-9]{3,}|ZorviTV\/|Vega OS|VIDAA|Vizio|Titan OS|TiVo OS|CrKey/i.test(navigator.userAgent || ''))) return;
  // The approved unified install page replaces competing header dialogs on Zorvi websites.
  // Other hosts keep their previous install flow.
  if (['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) {
    var previewHeader = document.querySelector('.topbar .header-actions');
    if (!previewHeader) return;
    var previewButton = document.createElement('button');
    previewButton.type = 'button';
    previewButton.className = 'z-universal-install-trigger';
    previewButton.innerHTML = '<span aria-hidden="true">✦</span> <span class="z-get-app-full">Get App</span><span class="z-get-app-short">App</span>';
    previewButton.setAttribute('aria-label','Get the Zorvi app for your device');
    previewButton.addEventListener('click', function () { location.href = '/get-app'; });
    previewHeader.insertBefore(previewButton, previewHeader.firstChild);
    return;
  }
  var ua = navigator.userAgent || '';
  var appleMobile = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var android = /Android/i.test(ua) && !/TV/i.test(ua);
  var samsung = /Tizen|SMART[- ]?TV/i.test(ua);
  var lg = /webOS|web0S|NetCast/i.test(ua);
  var tv = samsung || lg || /HbbTV|BRAVIA|Viera|Roku|GoogleTV|Android TV|Fire TV/i.test(ua);
  var appleDesktop = /Macintosh/i.test(ua) && !appleMobile;
  var device = samsung ? 'samsung' : lg ? 'lg' : tv ? 'tv' : appleMobile ? 'ios' : android ? 'android' : 'desktop';
  var guides = {
    ios: { label:'iPhone / iPad', note:'An Add to Home Screen shortcut can open Zorvi in an app-style window on supported iOS versions.', link:'/', steps:['Open Zorvi in Safari on your iPhone or iPad.','Tap Share, then Add to Home Screen (you may need to scroll).','Turn on Open as Web App if offered, then tap Add. Launch Zorvi from the Home Screen.'] },
    android: { label:'Android phone / tablet', note:'Chrome and some Android browsers can install Zorvi as a web app. Other browsers may create a home-screen shortcut.', link:'/', steps:['Open Zorvi in Chrome or another compatible Android browser.','Open the browser menu (⋮) and choose Install app or Add to Home screen.','Confirm. Use the Zorvi icon on the Home Screen to return.'] },
    desktop: { label:'Windows / Mac / computer', note:'A separate app-style window depends on your desktop browser. Bookmarks always remain an alternative.', link:'/', steps:['Open Zorvi in Chrome, Edge, or a supported desktop browser.','Choose Install Zorvi from the address bar install icon or browser menu if available. On Safari for macOS, try File > Add to Dock.','Launch it from your desktop or app list. If installation is not offered, bookmark the website.'] },
    samsung: { label:'Samsung Smart TV', note:'A Samsung TV bookmark is NOT a native Tizen app and may not appear as its own Smart Hub tile.', link:'/tv', steps:['Open the Internet browser from Samsung TV Home / Apps, then visit Zorvi.','Use the browser bookmark/star or Favorites option to save the Zorvi TV page, if available.','Next time open Internet > Bookmarks / Favorites > Zorvi to return to the TV interface.'] },
    lg: { label:'LG Smart TV', note:'LG webOS browser bookmarks do not create native LG apps or necessarily add a TV Home tile.', link:'/tv', steps:['Open the TV Web Browser from LG Home and visit Zorvi.','Use Bookmarks or Favorites in the browser menu to save the current TV page, if offered.','Return to Zorvi using the browser bookmark; the /tv page keeps the large-screen interface.'] },
    tv: { label:'Other Smart TV / Fire TV', note:'Not all TV web browsers support bookmarks, fullscreen web apps or a separate website shortcut tile.', link:'/tv', steps:['Launch your TV internet browser (for Fire TV, Amazon Silk) and open Zorvi.','If the browser supports bookmarks or favorites, save the Zorvi TV page.','Next time open the browser and select Zorvi from its saved links.'] }
  };
  var header = document.querySelector('.topbar .header-actions');
  if (!header || !document.body) return;
  var trigger = document.createElement('button');
  trigger.type = 'button'; trigger.className = 'z-universal-install-trigger';
  trigger.setAttribute('aria-haspopup', 'dialog'); trigger.setAttribute('aria-controls', 'zUniversalInstallDialog');
  trigger.innerHTML = '<span aria-hidden="true">✦</span> <span class="z-get-app-full">Get App</span><span class="z-get-app-short">App</span>';
  header.insertBefore(trigger, header.firstChild);
  var overlay = document.createElement('div');
  overlay.id = 'zUniversalInstallDialog'; overlay.className = 'z-universal-install-modal';
  overlay.setAttribute('role','dialog'); overlay.setAttribute('aria-modal','true');
  overlay.setAttribute('aria-labelledby','zUniversalInstallTitle'); overlay.hidden = true;
  overlay.innerHTML = '<div class="z-universal-install-card">'
    + '<div class="z-universal-install-heading"><div class="z-universal-brand"><img src="/assets/zorvi-icon-192.png" alt="" width="58" height="58"><div><span class="z-universal-eyebrow">ZORVI · GET THE APP</span><h2 id="zUniversalInstallTitle">Take Zorvi with you</h2></div></div><button type="button" class="z-universal-close" aria-label="Close install guide">×</button></div>'
    + '<p class="z-universal-subtitle">Choose a device for easy access to Zorvi.</p>'
    + '<div class="z-universal-devices" role="group" aria-label="Choose device"></div>'
    + '<h3 class="z-universal-device-title"></h3><ol class="z-universal-steps"></ol>'
    + '<p class="z-universal-note"></p><div class="z-universal-link-line"><span>Save this address</span><code class="z-universal-link"></code></div>'
    + '<div class="z-universal-actions"><button type="button" class="z-universal-copy">Copy link</button><button type="button" class="z-universal-done">Done</button></div><p class="z-universal-feedback" role="status" aria-live="polite"></p>'
    + '</div>';
  document.body.appendChild(overlay);
  var controls = overlay.querySelector('.z-universal-devices');
  var close = overlay.querySelector('.z-universal-close');
  var done = overlay.querySelector('.z-universal-done');
  var copy = overlay.querySelector('.z-universal-copy');
  var feedback = overlay.querySelector('.z-universal-feedback');
  var link = overlay.querySelector('.z-universal-link');
  var lastFocus = trigger;
  function fullLink() { return location.origin + guides[device].link; }
  function draw() {
    Array.prototype.forEach.call(controls.querySelectorAll('button'), function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-platform') === device));
    });
    var guide = guides[device];
    overlay.querySelector('.z-universal-device-title').textContent = guide.label;
    overlay.querySelector('.z-universal-note').textContent = guide.note;
    link.textContent = fullLink();
    var ol = overlay.querySelector('.z-universal-steps');
    while (ol.firstChild) ol.removeChild(ol.firstChild);
    guide.steps.forEach(function (line) { var li = document.createElement('li'); li.textContent = line; ol.appendChild(li); });
    feedback.textContent = '';
  }
  Object.keys(guides).forEach(function (key) {
    var button = document.createElement('button'); button.type = 'button'; button.textContent = guides[key].label;
    button.setAttribute('data-platform',key); button.setAttribute('aria-pressed', String(device === key));
    button.addEventListener('click', function () { device = key; draw(); }); controls.appendChild(button);
  });
  draw();
  function focus(el) { try { el.focus({preventScroll:true}); } catch (_) { el.focus(); } }
  function show() { lastFocus = document.activeElement; draw(); overlay.hidden = false; document.body.classList.add('z-universal-modal-open'); focus(close); }
  function hide() { overlay.hidden = true; document.body.classList.remove('z-universal-modal-open'); focus(lastFocus && lastFocus.isConnected ? lastFocus : trigger); }
  trigger.addEventListener('click', show);
  close.addEventListener('click', hide); done.addEventListener('click', hide);
  overlay.addEventListener('click', function (event) { if (event.target === overlay) hide(); });
  copy.addEventListener('click', function () {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(fullLink()).then(function () { feedback.textContent = 'Zorvi link copied.'; }, function () { feedback.textContent = 'Copy unavailable. Save the displayed link instead.'; });
    } else feedback.textContent = 'Copy unavailable. Save the displayed link instead.';
  });
  document.addEventListener('keydown', function (event) {
    if (overlay.hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); hide(); return; }
    if (event.key !== 'Tab') return;
    var focusable = Array.prototype.slice.call(overlay.querySelectorAll('button:not([disabled])'));
    if (!focusable.length) return;
    var first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); focus(last); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); focus(first); }
  }, true);
  if (/(?:^|[?&])install=1(?:&|$)/.test(location.search)) setTimeout(show, 250);
})();
