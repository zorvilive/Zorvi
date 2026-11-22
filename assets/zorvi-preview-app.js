/* Zorvi's single, beginner-friendly install page. OnRender preview only. */
(() => {
  'use strict';
  const DOWNLOAD = 'https://github.com/zorvilive/Zorvi-TV-Downloads/releases/download/v1.7.0/Zorvi-TV.apk';
  const WEBSITE = 'https://zorvi.live';
  const TV_WEBSITE = 'https://zorvi.live/tv';
  const steps = {
    'fire-tv': {
      name: 'Fire TV / Fire Stick', icon: '🔥', badge: 'FIRE OS · TV APP',
      summary: 'The tested Fire TV release installs with the Downloader app.',
      notice: 'For Fire OS devices only. If your Fire TV runs Vega OS, this Android APK will not work. Check Settings → My Fire TV → About first.',
      code: true,
      lines: [
        'On your Fire TV, open the Amazon Appstore. Find and install the “Downloader” app.',
        'Go to Settings → My Fire TV → Developer Options → Install Unknown Apps and allow Downloader. If Developer Options is hidden, open About and press OK on your device name seven times. Menu labels vary by Fire OS version.',
        'Open Downloader (not the Silk browser). Enter 6361974 in its address/code field and select Go.',
        'When the Zorvi TV installer opens, choose Install, then Open. Sign in using your normal Zorvi account.'
      ],
      action: 'View the official Fire TV release',
      url: 'https://github.com/zorvilive/Zorvi-TV-Downloads/releases/tag/v1.7.0',
      help: 'If Downloader cannot install, check its install permission, available storage and whether your device uses Fire OS. Some Fire OS versions restrict sideloading. Do not try this APK on Vega OS devices.',
      external: true
    },
    'android-tv': {
      name: 'Android TV / Google TV', icon: '📺', badge: 'ANDROID TV · TESTING',
      summary: 'You can try the same TV APK on an Android-based TV.',
      notice: 'This release was tested on Fire TV, not every Android TV model. Confirm the television runs Android TV or Google TV—not Tizen, webOS, VIDAA or another system.',
      lines: [
        'Open your TV Settings → About and confirm Android TV or Google TV.',
        'Download Zorvi-TV.apk from the button below using a compatible browser or transfer it from another device.',
        'Open the downloaded file in a file manager. If asked, allow that file manager to install apps. Then choose Install and Open.',
        'Use your usual Zorvi account. If the TV APK does not work on your device, try the Zorvi website in a browser.'
      ],
      action: 'Download TV app (APK)', url: DOWNLOAD, external: true,
      help: 'An APK cannot be installed on every smart TV. Some Android-based devices also have installation restrictions. Check OS compatibility first and use only the Zorvi official release.'
    },
    'android-phone': {
      name: 'Android phone / tablet', icon: '📱', badge: 'EASIEST · WEB APP',
      summary: 'Install Zorvi from the browser so it opens like an app.',
      notice: 'Recommended for phones: the Zorvi website is designed for mobile. The downloadable TV APK has a remote-focused interface and is not recommended for phones.',
      lines: [
        'On your Android phone, open Zorvi in Chrome.',
        'Tap the browser menu (⋮). Look for “Install app” or “Add to Home screen”.',
        'Confirm the installation or shortcut. Then open Zorvi from your home screen.'
      ],
      action: 'Open Zorvi on Android', url: WEBSITE, external: true,
      help: 'If Chrome does not offer Install, choose Add to Home screen when available. Browser support varies; you can always visit zorvi.live normally.'
    },
    iphone: {
      name: 'iPhone / iPad', icon: '🍎', badge: 'EASIEST · WEB APP',
      summary: 'Add Zorvi to your Home Screen from Safari.',
      notice: 'There is no official iPhone App Store download to install here. You can use the Zorvi website like an app from your Home Screen.',
      lines: [
        'Open Zorvi in Safari on your iPhone or iPad.',
        'Tap Share, then find “Add to Home Screen” in the sharing options.',
        'Turn on “Open as Web App” if that option appears, then tap Add. Launch Zorvi from your Home Screen.'
      ],
      action: 'Open Zorvi in Safari', url: WEBSITE, external: true,
      help: 'If Add to Home Screen is missing, scroll in the Safari Share menu. Use Safari, not an in-app web browser. Some older iOS versions show different options.'
    },
    computer: {
      name: 'Computer / Chromebook', icon: '💻', badge: 'WEB APP · SIMPLE',
      summary: 'Open Zorvi in its own app-style window where supported.',
      notice: 'No APK is needed for Windows, Mac or most Chromebooks. Zorvi also works as a normal website.',
      lines: [
        'Open Zorvi in Chrome or Edge on your computer (or Chrome on a Chromebook).',
        'Look for an Install icon in the address bar or an Install page / app option in the browser menu. On Safari for macOS, try File → Add to Dock.',
        'Confirm. Open Zorvi from your Apps menu, desktop or Dock. If you cannot find Install, bookmark the site instead.'
      ],
      action: 'Open Zorvi on computer', url: WEBSITE, external: true,
      help: 'A Chromebook may support Android apps, but the Fire TV APK is designed for TVs. The browser/web app is the simpler option. Availability of the Install button depends on your browser.'
    },
    'smart-tv': {
      name: 'Samsung, LG & other Smart TVs', icon: '🌐', badge: 'BROWSER · NO APK',
      summary: 'Open the Zorvi TV website using your television browser.',
      notice: 'Samsung Tizen, LG webOS, Roku and many other TV systems cannot install an Android APK. A browser shortcut is not the same thing as a native TV app.',
      lines: [
        'Open your television’s Internet/Web Browser, if it has one.',
        'Enter zorvi.live/tv in the address bar and open the website.',
        'Use the TV remote to navigate. If your browser offers Bookmarks or Favorites, save the site for next time.'
      ],
      action: 'Open Zorvi TV website', url: TV_WEBSITE, external: true,
      help: 'If your TV browser cannot load the site or use the remote well, use a compatible Fire OS or Android TV streaming device. A website download cannot install a Samsung WGT, LG IPK or Roku channel.'
    }
  };
  const buttons = [...document.querySelectorAll('[data-device]')];
  const $ = id => document.getElementById(id);
  const item = tag => document.createElement(tag);
  const options = Object.keys(steps);
  const oldGuideAliases = {
    fireos:'fire-tv',fire:'fire-tv',android:'android-tv',mobile:'android-phone',
    firetablet:'android-phone',box:'android-tv',chromebook:'computer',
    samsung:'smart-tv',lg:'smart-tv',roku:'smart-tv',apple:'smart-tv',
    vega:'smart-tv',other:'smart-tv'
  };
  const normalizeKey = key => steps[key] ? key : (oldGuideAliases[key] || null);
  function recommended() {
    const ua = navigator.userAgent || '';
    if (/(?:\bAFT[A-Z0-9]+\b|Fire TV|Silk\/|ZorviTV\/)/i.test(ua)) return 'fire-tv';
    if (/Tizen|webOS|NetCast|Roku|VIDAA/i.test(ua)) return 'smart-tv';
    if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iphone';
    if (/Android TV|GoogleTV|SHIELD Android TV/i.test(ua)) return 'android-tv';
    if (/Android/i.test(ua)) return 'android-phone';
    return 'computer';
  }
  function draw(key, userAction = false) {
    const selected = steps[key] ? key : recommended();
    const data = steps[selected];
    buttons.forEach(button => button.setAttribute('aria-pressed',String(button.dataset.device === selected)));
    $('pvGuideIcon').textContent = data.icon;
    $('pvDeviceName').textContent = data.name;
    $('pvGuideBadge').textContent = data.badge;
    $('pvGuideSummary').textContent = data.summary;
    $('pvGuideNotice').textContent = data.notice;
    $('pvCodePanel').hidden = !data.code;
    $('pvTroubleText').textContent = data.help;
    $('pvTroubleshoot').open = false;
    $('pvCopyFeedback').textContent = '';
    const ol = $('pvGuideSteps');
    ol.replaceChildren();
    data.lines.forEach(line => { const li = item('li'); li.textContent=line; ol.append(li); });
    const action = $('pvGuideAction');
    action.textContent = data.action + ' ↗';
    action.href = data.url;
    if (data.external) {
      action.target = '_blank'; action.rel = 'noopener noreferrer';
    } else { action.target = '_self'; action.removeAttribute('rel'); }
    if (userAction) {
      history.replaceState(history.state,'','#'+encodeURIComponent(selected));
      $('pvGuide').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block:'start'});
    }
  }
  buttons.forEach(b => b.addEventListener('click',()=>draw(b.dataset.device,true)));
  const hash=decodeURIComponent(location.hash.replace(/^#/,''));draw(normalizeKey(hash) || recommended());
  window.addEventListener('hashchange',() => {
    const h=decodeURIComponent(location.hash.replace(/^#/, ''));
    const key=normalizeKey(h);
    if(key) draw(key);
  });
  $('pvCopyCode').addEventListener('click',async () => {
    let success = false;
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText('6361974'); success = true; }
      else {
        const value=$('pvDownloaderCode'),range=document.createRange(),selection=window.getSelection();
        range.selectNodeContents(value);selection.removeAllRanges();selection.addRange(range);
        success=document.execCommand('copy');selection.removeAllRanges();
      }
    } catch (_) {}
    $('pvCopyFeedback').textContent=success?'Downloader code copied: 6361974':'Copy unavailable. Enter the code 6361974 manually in Downloader.';
  });
})();