/* Zorvi APK install center. No source ZIPs or old local test APKs are offered. */
(function () {
  'use strict';
  var APK = 'https://github.com/zorvilive/Zorvi-TV-Downloads/releases/latest/download/Zorvi-TV.apk';
  var CODE = '6361974';
  var SHORT = 'aftv.news/' + CODE;
  // Silk/Fire TV browsers may refuse APK downloads before Android can install them.
  // Never send a Fire TV browser's primary install button straight to GitHub.
  var fireTVBrowser = /\b(?:AFT[A-Z0-9]*|Fire[ -]?TV|ZorviTV\/)\b/i.test(navigator.userAgent || '') || /\bAFT[A-Z0-9]+\b/i.test(navigator.userAgent || '');
  var HELP = {
    fire: 'https://www.developer.amazon.com/docs/fire-tv/connecting-adb-to-device',
    android: 'https://developer.android.com/distribute/marketing-tools/alternative-distribution',
    chromebook: 'https://support.google.com/chromebook/answer/9770692?hl=en',
    mobile: 'https://support.google.com/pixelphone/answer/7391672?hl=en'
  };
  function step(text) { return text; }
  var platforms = {
    fireos: {
      name: 'Amazon Fire TV & Fire Stick', sub: 'Fire OS · TV / Stick / Cube', icon: '🔥', group: 'apk', status: 'Fire TV tested · APK',
      tag: 'FIRE OS', description: 'The official Fire TV build, installed from an APK. This is the platform on which v1.7.0 was tested with picture and sound.',
      note: 'Requires an Android-based Fire OS device. Newer Amazon Vega OS devices cannot install Android APKs. Your Fire TV must allow installation from Downloader or another trusted installer.',
      code: true, help: HELP.fire,
      steps: [
        step('Open Settings → My Fire TV (or Device & Software) → About. Make sure your device uses Fire OS, not Vega OS.'),
        step('From the Amazon Appstore, install Downloader (if available on your Fire TV). Open the Downloader app.'),
        step('Leave the Silk/Fire TV browser and open the Downloader app on your Fire TV. Do not press Download inside Silk; it may say “Download not supported at this time”.'),
        step('In Downloader, enter 6361974 and select Go. This is a Downloader code, NOT a code for the Fire TV search box or the Silk browser.'),
        step('If asked, allow Downloader to install unknown apps. The setting is often under Settings → My Fire TV → Developer Options → Install Unknown Apps. On some Fire OS versions Developer Options is hidden until you select the device name under About seven times; menus and availability vary by model.'),
        step('When Zorvi-TV.apk finishes downloading, select Install, then Open. You can delete the downloaded installer afterward to recover storage.')
      ],
      after: 'If Downloader cannot install, check its Install Unknown Apps permission and available storage. Some recent Fire OS versions had a separate permission-list bug. If the code itself fails, get the official APK on a phone/computer and transfer it using an appropriate trusted method; do not use random APK mirrors.'
    },
    android: {
      name: 'Android TV & Google TV', sub: 'Google TV · Android TV · NVIDIA SHIELD · Google TV Streamer', icon: '📺', group: 'apk', status: 'APK · not hardware-verified',
      tag: 'ANDROID TV', description: 'Uses the same official Zorvi TV APK. The TV interface is designed for a remote, but this exact release has not been verified on every Android TV model.',
      note: 'Only Google TV / Android TV devices can use APKs. Some Sony, TCL, Philips and Hisense televisions use a different OS. Older Chromecast devices that only cast video cannot install apps.',
      help: HELP.android,
      steps: [
        step('Open Settings → System → About (or Device Preferences → About) and confirm your device runs Android TV or Google TV.'),
        step('Download Zorvi-TV.apk with a supported TV browser or Downloader app, or download it on a phone and transfer it to the TV with a trusted file-transfer app or USB drive.'),
        step('Open the APK in the device’s Downloads app or file manager. If prompted, allow that browser or file manager to install unknown apps in Settings.'),
        step('Select Install, then Open. If you do not see Zorvi on the TV home row, check the device’s Apps or installed-apps list.'),
        step('Use your remote to check navigation and playback. If installation or playback fails, open the Zorvi website in a supported browser instead.')
      ]
    },
    mobile: {
      name: 'Android phones & tablets', sub: 'Samsung Galaxy · Pixel · Android devices', icon: '📱', group: 'apk', status: 'APK · TV UI / experimental',
      tag: 'ANDROID MOBILE', description: 'An APK can be installed on many Android phones and tablets, but this is the Zorvi TV edition—not a phone-optimized Android app.',
      note: 'The TV-sized layout, remote navigation and some playback controls may not fit or behave as expected on a touch screen. Use zorvi.live in your browser if that happens.',
      help: HELP.mobile,
      steps: [
        step('Open this page on your Android phone or tablet and tap Download Zorvi APK.'),
        step('After the .apk finishes downloading, open it from Downloads or your browser’s download notification.'),
        step('If Android blocks installation, open the suggested Settings screen and choose Allow from this source for the app you used to open the file.'),
        step('Return to the installer, tap Install, then Open. Turn off the temporary unknown-app permission afterwards if you do not need it.'),
        step('If the TV layout is awkward on your phone, use the normal mobile Zorvi website at zorvi.live.')
      ]
    },
    firetablet: {
      name: 'Amazon Fire tablets', sub: 'Fire HD tablets · Android-based Fire OS', icon: '📚', group: 'apk', status: 'APK · tablet experimental',
      tag: 'FIRE TABLET', description: 'Fire tablets use Android-based Fire OS, so the APK may install. This is still a TV-oriented app and has not been tested on Fire tablets.',
      note: 'A Fire tablet is not the same as a Vega OS Fire TV. Exact Settings names vary by Fire OS version; app restrictions may apply.',
      help: HELP.mobile,
      steps: [
        step('On the Fire tablet, open the Silk browser and visit zorvi.live/assets/tv.html.'),
        step('Choose Fire tablets and tap Download Zorvi APK to save Zorvi-TV.apk.'),
        step('Open Downloads and tap the APK. If prompted, allow Silk or Files to install from unknown sources in tablet Settings.'),
        step('Install and open Zorvi. The interface is designed for TVs, so it may be easier to use zorvi.live in Silk instead.'),
        step('Afterwards, disable the install-from-unknown-sources permission if no longer needed.')
      ]
    },
    box: {
      name: 'Android boxes & TV sticks', sub: 'Android set-top boxes · Android TV sticks', icon: '🎮', group: 'apk', status: 'APK · depends on device',
      tag: 'ANDROID BOX', description: 'Most certified Android TV boxes and compatible Android set-top boxes can install APKs. Generic boxes differ widely in Android version and remote support.',
      note: 'Not every box advertised as a “smart TV box” runs Android. Check the operating system and whether your device permits user-installed APKs.',
      help: HELP.android,
      steps: [
        step('Find your box or stick’s operating system in Settings → About. Continue only if it runs an Android-based operating system.'),
        step('Use a browser or supported Downloader/file-manager app to download Zorvi-TV.apk, or transfer the APK from another device.'),
        step('Open the APK from Downloads or a file manager. When prompted, allow that installer to install unknown apps.'),
        step('Select Install, launch Zorvi, and test remote navigation and sound.'),
        step('If your box reports an incompatible package, do not force installation. Use zorvi.live in its browser if supported.')
      ]
    },
    chromebook: {
      name: 'Chromebooks', sub: 'ChromeOS models that support Android apps', icon: '💻', group: 'apk', status: 'Advanced APK setup · untested',
      tag: 'CHROMEOS', description: 'Some Chromebooks can run Android apps, but installing an APK outside the Play Store typically requires Android Debug Bridge (ADB). It is not a simple one-click install.',
      note: 'Only supported Chromebooks with Android app support and permitted ADB debugging are candidates. Work or school devices may block it. Turning off ADB debugging later can require a factory reset. The Zorvi TV user interface is untested on ChromeOS.',
      help: HELP.chromebook,
      steps: [
        step('Check whether your Chromebook supports Android apps. If it does not, use zorvi.live in Chrome rather than downloading the APK.'),
        step('For advanced installation, follow Google’s official “Test your apps on your Chromebook” instructions to enable Linux and Android Debug Bridge (ADB) debugging. This requires a restart, and managed devices may block the setting.'),
        step('Download Zorvi-TV.apk and place the APK where your Linux or Android development tools can access it.'),
        step('Use ADB to install the downloaded APK on the Chromebook’s Android environment, following the connection instructions for your ChromeOS version.'),
        step('If ADB is unavailable, or the APK is incompatible, open the Zorvi website in Chrome. Do not enable full ChromeOS Developer Mode just to use Zorvi.')
      ],
      after: 'Important: Google says disabling ADB debugging on ChromeOS requires a Powerwash (factory reset). Read the linked official Chromebook guide before enabling it.'
    },
    samsung: { name: 'Samsung Smart TV', sub: 'Tizen OS', icon: '🟣', group: 'other', tag: 'TIZEN', status: 'Android APK not supported', description: 'Samsung Tizen televisions cannot run Android APK files. The Fire TV build is not a Samsung app.', note: 'A Samsung TV native app requires a signed Tizen package and compatible developer/store distribution. The older ZIP and unsigned WGT files in the source archive are not ready-to-install customer apps.', help: null, steps: [step('On the Samsung TV, open the Internet browser, if available.'),step('Go to https://zorvi.live/tv.'),step('Use the TV-friendly website. Add it to browser Favorites/Bookmarks if your model supports that option.'),step('For a fully installed Smart Hub app, Zorvi needs a separate published Samsung TV release. Do not download the Android APK on a Tizen TV.')] },
    lg: { name: 'LG Smart TV', sub: 'webOS', icon: '🟢', group: 'other', tag: 'WEBOS', status: 'Android APK not supported', description: 'LG webOS TVs do not support Android APK installation.', note: 'LG webOS uses a different app package and distribution process. An old developer IPK is not a standard download-and-install app for viewers.', help: null, steps: [step('Open the LG TV web browser, if available.'),step('Visit https://zorvi.live/tv.'),step('Save the page in browser bookmarks/favorites if your model offers that feature.'),step('For a native LG app, a separate compatible store release is needed. Do not install the Android APK.')] },
    roku: { name: 'Roku TV & Roku devices', sub: 'Roku OS', icon: '🟥', group: 'other', tag: 'ROKU', status: 'Android APK not supported', description: 'Roku devices do not run Android APKs.', note: 'A consumer Roku app needs its own Roku Channel Store publication. Old developer channel ZIPs are not public Roku app downloads.', help: null, steps: [step('Do not download an Android APK to Roku: Roku OS cannot install it.'),step('Use a separate compatible device such as an Android TV or Fire OS streaming stick for the installed Zorvi app.'),step('Roku requires its own published Zorvi channel for an ordinary native installation.')] },
    apple: { name: 'Apple TV', sub: 'tvOS', icon: '🍎', group: 'other', tag: 'TVOS', status: 'Android APK not supported', description: 'Apple TV uses tvOS and cannot install APKs.', note: 'A signed tvOS app in the App Store or TestFlight would be needed for installation; neither is being advertised as available here.', help: null, steps: [step('Do not download the Android APK to Apple TV.'),step('Search the Apple TV App Store for Zorvi only when a tvOS version is released.'),step('Until then, use another supported device or access the Zorvi website on a computer or phone.')] },
    vega: { name: 'Fire TV with Vega OS', sub: 'Amazon Vega OS', icon: '🟠', group: 'other', tag: 'VEGA OS', status: 'Android APK not supported', description: 'Some newer Fire TV models use Amazon Vega OS rather than Android-based Fire OS.', note: 'Vega OS has no Android APK runtime, even if the hardware is branded Fire TV. This Zorvi APK cannot run on Vega devices.', help: 'https://developer.amazon.com/apps-and-games/blogs/2026/10/port-your-tv-app-to-react-native-with-adbt', steps: [step('Open Settings → About on the Fire TV and check whether it says Fire OS or Vega OS.'),step('If it says Vega OS, do not download the Fire TV APK.'),step('A separate Vega OS app would need to be developed and published for this device.'),step('If a supported browser is available, you can try zorvi.live/tv as a website, but browser support varies.')] },
    other: { name: 'Other TV systems', sub: 'VIDAA · VIZIO · Xumo · other', icon: '🌐', group: 'other', tag: 'OTHER TV', status: 'Check your operating system', description: 'Many smart-TV operating systems cannot install APKs, regardless of TV brand.', note: 'Hisense VIDAA, VIZIO OS, Xumo OS and other systems need their own apps and distribution process. No customer-ready package is being offered for these systems.', help: null, steps: [step('Find your TV operating system under Settings → About.'),step('If it is Android TV or Google TV, select Android TV & Google TV above and follow those steps.'),step('For VIDAA, VIZIO, Xumo or other non-Android systems, do not install the APK.'),step('If your TV has a browser, try https://zorvi.live/tv; otherwise use a compatible Android / Fire OS streaming device.')] }
  };

  function byId(id) { return document.getElementById(id); }
  var apkList = byId('ziDevices'), otherList = byId('ziOtherDevices'), cta = byId('ziCTA');
  var copyCode = byId('ziCopyCode'), codePanel = byId('ziCodePanel'), note = byId('ziNote');
  var highlight = byId('ziHighlightCTA'), alternate = byId('ziAlternateDownload'), browserWarning = byId('ziFireBrowserWarning');
  var current = 'fireos';
  function element(tag, className, text, parent) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (typeof text === 'string') e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function clearChildren(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function renderButton(key, platform) {
    var list = platform.group === 'apk' ? apkList : otherList;
    var b = element('button', 'zi-device', undefined, list);
    b.type = 'button'; b.dataset.platform = key; b.setAttribute('aria-pressed', 'false');
    element('span', 'zi-device-icon', platform.icon, b).setAttribute('aria-hidden', 'true');
    var label = element('span', 'zi-device-copy', undefined, b);
    element('strong', '', platform.name, label);
    element('small', '', platform.sub, label);
    b.addEventListener('click', function () { select(key, true); });
  }
  function select(key, fromClick) {
    var platform = platforms[key]; if (!platform) return;
    current = key;
    document.querySelectorAll('[data-platform]').forEach(function (b) {
      var active = b.dataset.platform === key;
      b.setAttribute('aria-pressed', String(active));
    });
    byId('ziIcon').textContent = platform.icon;
    byId('ziStatus').textContent = platform.status;
    byId('ziName').textContent = platform.name;
    byId('ziSub').textContent = platform.sub;
    byId('ziDescription').textContent = platform.description;
    byId('ziGuideTag').textContent = platform.tag;
    byId('ziStepsHeading').textContent = platform.group === 'apk' ? 'How to install' : 'What you can do instead';
    note.textContent = platform.note;
    clearChildren(byId('ziSteps'));
    platform.steps.forEach(function (s) { element('li', '', s, byId('ziSteps')); });
    codePanel.hidden = !platform.code;
    copyCode.hidden = !platform.code || fireTVBrowser;
    var after = byId('ziAfter'); after.hidden = !platform.after; after.textContent = platform.after || '';
    var help = byId('ziOfficialHelp'); help.hidden = !platform.help;
    if (platform.help) help.href = platform.help;
    if (platform.group === 'apk') {
      if (key === 'fireos') {
        cta.href = '#ziCodePanel'; cta.textContent = 'Install with Downloader ↓';
        cta.setAttribute('aria-label', 'Show Downloader code and Fire TV installation steps');
      } else {
        cta.href = APK; cta.textContent = '↓ Download Zorvi APK';
        cta.setAttribute('aria-label', 'Download official Zorvi TV Android APK');
      }
      cta.classList.remove('zi-not-ready'); cta.removeAttribute('download');
    } else {
      cta.href = 'https://zorvi.live/tv'; cta.textContent = '↗ Open Zorvi TV website'; cta.classList.add('zi-not-ready');
      cta.setAttribute('aria-label', 'Open Zorvi TV in a browser');
    }
    // The Fire TV browser cannot reliably save APKs; do not advertise an
    // impossible direct-download button there. Other browsers retain APK access.
    if (fireTVBrowser && platform.group === 'apk') {
      cta.href = '#ziCodePanel'; cta.textContent = 'Install using Downloader ↓';
      cta.setAttribute('aria-label', 'Show Fire TV Downloader installation instructions');
    }
    browserWarning.hidden = !(fireTVBrowser && key === 'fireos');
    alternate.hidden = fireTVBrowser || platform.group !== 'apk';
    if (fireTVBrowser) document.documentElement.classList.add('zi-firetv-browser');
    if (highlight) {
      if (fireTVBrowser) {
        highlight.href = '#ziCodePanel'; highlight.textContent = 'Use Downloader code ↓';
        highlight.setAttribute('aria-label','Show Fire TV Downloader code');
      } else {
        highlight.href = APK; highlight.textContent = 'Download .APK ↓';
        highlight.setAttribute('aria-label','Download the official Zorvi TV APK');
      }
    }
    try { if (location.hash.slice(1) !== key) history.replaceState(null, '', '#' + key); } catch (_) { /* embedded browsers may disallow */ }
    byId('ziFeedback').textContent = '';
    if (fromClick && window.matchMedia && window.matchMedia('(max-width: 930px)').matches) {
      byId('ziGuideTitle').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
  }
  function copyText(value, success) {
    var feedback = byId('ziFeedback');
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(value).then(function () { feedback.textContent = success; }, function () { feedback.textContent = 'Copy unavailable. Select the text on the page and copy it manually.'; });
    } else { feedback.textContent = 'Copy unavailable. Select the text on the page and copy it manually.'; }
  }
  // Keep remote focus on visible instructions rather than launching an APK
  // download from Silk or from the Fire TV GeckoView app.
  function focusDownloaderInstructions(event) {
    if (event) event.preventDefault();
    if (current !== 'fireos') select('fireos', false);
    codePanel.scrollIntoView({behavior:'auto',block:'center'});
    try { codePanel.focus({preventScroll:true}); } catch (_) { codePanel.focus(); }
  }
  cta.addEventListener('click', function (event) {
    if (cta.getAttribute('href') === '#ziCodePanel') focusDownloaderInstructions(event);
  });
  highlight.addEventListener('click', function (event) {
    if (highlight.getAttribute('href') === '#ziCodePanel') focusDownloaderInstructions(event);
  });
  Object.keys(platforms).forEach(function (key) { renderButton(key, platforms[key]); });
  copyCode.addEventListener('click', function () { copyText(CODE, 'Downloader code ' + CODE + ' copied.'); });
  byId('ziCopyGuide').addEventListener('click', function () {
    var p = platforms[current];
    var lines = ['Zorvi • ' + p.name, p.description, '', p.group === 'apk' ? ('APK: ' + APK) : 'TV site: https://zorvi.live/tv'];
    if (p.code) lines.push('Downloader code: ' + CODE, 'Short link: https://' + SHORT);
    lines.push('', 'Steps:', ...p.steps.map(function (s, i) { return (i + 1) + '. ' + s; }), '', 'Note: ' + p.note);
    copyText(lines.join('\n'), 'Installation guide copied.');
  });
  window.addEventListener('hashchange', function () { var key = location.hash.slice(1); if (platforms[key]) select(key, false); });
  select(platforms[location.hash.slice(1)] ? location.hash.slice(1) : 'fireos', false);
})();
