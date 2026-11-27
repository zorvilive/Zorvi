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

  // Roku and NVIDIA SHIELD are separately supported installation choices in staging.
  // Live keeps its approved device guide until the new Roku channel is tested.
  const deviceGuidePreview = location.hostname.toLowerCase() === 'zorvi.onrender.com';
  if (deviceGuidePreview) {
    steps.roku = {
      name: 'Roku TV / Roku Stick', icon: '🟥', badge: 'ROKU OS · DEVELOPER TEST',
      summary: 'Download the Zorvi Roku channel ZIP and sideload it for testing with a computer.',
      notice: 'ROKU DEVELOPER TEST ONLY. This ZIP cannot be installed by clicking a download on the Roku itself. Regular viewers need a future Roku Streaming Store release. CineSrc and other website iframe players do not run in a Roku channel; full movies require Roku-compatible, authorized HLS/MP4 streams.',
      lines: [
        'On a computer or phone, download the Zorvi Roku Developer Preview ZIP from the button below. Keep it as a ZIP; do not unzip it.',
        'On your Roku remote, press Home 3 times, Up 2 times, then Right, Left, Right, Left, Right to open Developer Settings.',
        'Record the Roku device URL/IP shown on screen. Enable the Development Application Installer, accept the developer terms, set a password and allow Roku to reboot.',
        'Connect a computer to the same home network as the Roku. In its web browser open the Roku IP/URL displayed in Developer Settings.',
        'Sign in with username rokudev and the password you set. In Development Application Installer, choose Upload, select the ZIP, and click Install/Replace.',
        'Launch Zorvi from the Roku home screen. Test the remote, movie listings and included sample clip. Most catalog titles will not play until Zorvi has authorized direct video streams for Roku.'
      ],
      action: 'Download Roku channel ZIP · Developer preview',
      url: '/assets/downloads/Zorvi-Roku-Developer-Preview-2026-11.zip',
      help: 'Developer Mode is intended for testing. Only one developer-sideloaded app can be installed at a time, and installing another replaces it. If the ZIP installer reports an error, check the Roku IP, login, ZIP integrity and that the computer and Roku share a network. Consumer installation requires Roku Streaming Store publication.',
      external: false
    };
    steps.shield = {
      name: 'NVIDIA SHIELD TV / SHIELD Pro', icon: '🎮', badge: 'ANDROID TV · APK TEST',
      summary: 'NVIDIA SHIELD runs Android TV, so it can install the same Zorvi TV APK.',
      notice: 'Shield compatibility is not yet hardware-verified. This is the existing Fire TV/Android TV APK—not a separate Roku ZIP. Recent TV startup reports are under investigation, so test the remote before recommending it widely.',
      lines: [
        'On NVIDIA SHIELD TV, open Settings → Device Preferences → About (menu names may vary). Confirm it is running Android TV and has enough free storage.',
        'From Google Play, install a trusted file manager or transfer app (for example, Send Files to TV). Alternatively use Downloader if available on your model.',
        'Download the official Zorvi-TV.apk on a computer or phone using the button below, then transfer it to SHIELD with the file-transfer app, a compatible USB drive, or a trusted on-device downloader.',
        'Open the transferred APK using SHIELD’s file manager. If Android blocks installation, go to Settings → Apps → Special app access → Install unknown apps (or Device Preferences → Security & restrictions) and allow only that installer app.',
        'Return to the APK and select Install, then Open. Use SHIELD’s remote to navigate and sign in to your usual Zorvi account.',
        'Test Home, Movies, Series, Back, OK/Select, and actual playback. If the app is frozen or crashes, use Zorvi’s TV website in a SHIELD browser and report the device model, OS version and exact screen shown.'
      ],
      action: 'Download current Zorvi TV APK · Shield test',
      url: DOWNLOAD,
      help: 'NVIDIA SHIELD and SHIELD Pro use Android TV APKs; no Roku ZIP, PC, or Android Developer Mode is normally required. If the APK reports a conflicting signature or incompatible version, do not force it. The installed Fire TV version is not yet certified for SHIELD, and some third-party embed players may not respond consistently to remote buttons.',
      external: true
    };
    // Computer-free paths; never advertise an unapproved native package as a public app.
    const tvBrowser=(name,icon,badge,extra,help)=>({
      name,icon,badge,summary:'Use the TV browser now, where supported. A dedicated app is in development.',
      notice:extra,
      lines:['Open the Internet or Web Browser app on your TV.','Enter zorvi.live/tv using the remote or your TV’s phone keyboard if supported.','Bookmark the page if your browser offers Favorites. Sign in to your existing Zorvi account.'],
      action:'Open Zorvi TV website',url:TV_WEBSITE,external:true,help
    });
    steps.lg=tvBrowser('LG Smart TV','▣','WEBOS · BROWSER ACCESS',
      'LG webOS cannot install Android APKs. A public LG app requires LG Content Store approval; it is not available yet.',
      'For developers only, LG Developer Mode supports IPK testing. An unofficial Android phone manager (Aphanes) may support local IPK installation; this method is not verified by Zorvi. Developer sessions expire. Do not change security settings or install untrusted files.');
    steps.samsung=tvBrowser('Samsung Smart TV','▣','TIZEN · BROWSER ACCESS',
      'Samsung Tizen cannot install Android APKs. Approved Samsung beta codes can install a beta on eligible 2021+ TVs, but Zorvi has no issued beta code yet.',
      'Use the TV browser if compatible. Samsung Apps publication or an approved beta is needed for a native app. Do not download an unsigned WGT as a consumer installer.');
    steps.roku.summary='A phone-based developer test may be possible using the Roku local installer.';
    steps.roku.lines[0]='On your phone, download the Zorvi Roku Developer Preview ZIP below. Keep it as a ZIP; do not unzip it.';
    steps.roku.lines[3]='Connect your phone to the same Wi-Fi as the Roku. In its web browser, enter the exact local Roku IP/URL displayed in Developer Settings. Phone browser compatibility is not yet verified.';
    steps.roku.help='Developer Mode is for testing and supports one sideloaded app at a time. If your phone browser cannot upload the ZIP, wait for an official beta or store release. Never forward the Roku developer port to the internet.';
    steps.roku.notice='DEVELOPER TEST ONLY. Roku does not install APKs or website downloads directly. An official beta/store release is not available yet. Only authorized native-compatible streams can play; most catalog titles are not yet playable.';
    steps.shield.lines[2]='Download the APK on your phone and transfer it using the trusted file-transfer app, or download it directly on the SHIELD if supported. No computer is required.';
    steps['android-tv'].lines[1]='Download the APK below on your TV if its browser supports downloads, or transfer it from your phone using a trusted local file-transfer app.';
    steps.apple={name:'Apple TV',icon:'▣',badge:'TVOS · NOT RELEASED',summary:'A native tvOS app requires an approved release.',notice:'No public Zorvi Apple TV app or TestFlight invitation is available. APKs cannot run on Apple TV.',lines:['Once an approved release is available, open the App Store on your Apple TV.','For an official beta, install TestFlight on Apple TV and follow the invitation instructions.','For now, use Zorvi on a supported phone or other compatible TV device.'],action:'View Apple TestFlight information',url:'https://testflight.apple.com/',external:true,help:'AirPlay compatibility depends on the media and player. Zorvi has not verified an Apple TV installation or AirPlay playback.'};
    steps.vega={name:'Fire TV · Vega OS',icon:'▣',badge:'VEGA OS · NOT RELEASED',summary:'Newer Fire TV models may use Vega rather than Android.',notice:'The existing Zorvi Fire OS APK is not compatible with Vega OS. No approved Vega package is available.',lines:['Check Settings → My Fire TV → About to identify the operating system.','If the device uses Fire OS, select the Fire TV guide instead.','If it uses Vega OS, a future Amazon Appstore release is required.'],action:'View Fire TV guide',url:'/get-app#fire-tv',external:false,help:'Do not enable Android installation settings or download an APK for Vega OS.'};
    steps.vidaa=tvBrowser('Hisense / VIDAA TV','▣','VIDAA · BROWSER ACCESS',
      'Some Hisense TVs use Google TV, Roku or Fire OS instead. Choose the installed operating system. No public Zorvi VIDAA app is available.',
      'If your television does not have a compatible browser, a supported external streaming device is the current alternative.');
    steps.vizio=tvBrowser('Vizio Smart TV','▣','VIZIO · NOT RELEASED',
      'No native Zorvi Vizio app is available. Vizio models may not provide a general-purpose browser; the website is not a guaranteed installation option.',
      'If your Vizio has no compatible browser, use a supported external streaming device. Manufacturer approval is required for native distribution.');
    steps.titan=tvBrowser('Philips / Titan OS','▣','TITAN OS · NOT RELEASED',
      'Philips models may run Google TV or another platform. No public Zorvi Titan OS app is available.',
      'Check your TV operating system. Use a compatible TV browser if offered or a supported external streaming device.');
    steps.tivo=tvBrowser('TiVo OS Smart TV','▣','TIVO OS · NOT RELEASED',
      'No public Zorvi TiVo OS app is available. Browser availability varies by model.',
      'A native app requires platform approval. Use a supported external streaming device if your television cannot open Zorvi.');
    const grid = document.getElementById('pvDevices');
    function deviceButton(key, icon, name, description) {
      const b = document.createElement('button');
      b.className = 'pv-device';
      b.dataset.device = key;
      b.type = 'button';
      b.setAttribute('aria-pressed','false');
      const badge = document.createElement('span');
      badge.className='pv-device-icon';badge.setAttribute('aria-hidden','true');badge.textContent=icon;
      const body=document.createElement('span');body.className='pv-device-copy';
      const strong=document.createElement('strong');strong.textContent=name;
      const sub=document.createElement('small');sub.textContent=description;
      body.append(strong,sub);
      const check=document.createElement('span');check.className='pv-device-check';
      check.setAttribute('aria-hidden','true');check.textContent='✓';
      b.append(badge,body,check);
      return b;
    }
    if (grid) {
      const android = grid.querySelector('[data-device="android-tv"]');
      android?.insertAdjacentElement('afterend',
        deviceButton('shield','🎮','NVIDIA SHIELD TV / Pro','Android TV APK · test'));
      const other = grid.querySelector('[data-device="smart-tv"]');
      for(const key of ['lg','samsung','roku','apple','vega','vidaa','vizio','titan','tivo']){
        const info=steps[key];other?.insertAdjacentElement('beforebegin',deviceButton(key,info.icon,info.name,info.badge));
      }
      if(other)other.querySelector('small').textContent='Find your TV operating system';
    }
  }
  const buttons = [...document.querySelectorAll('[data-device]')];
  const $ = id => document.getElementById(id);
  const item = tag => document.createElement(tag);
  const options = Object.keys(steps);
  const oldGuideAliases = {
    fireos:'fire-tv',fire:'fire-tv',android:'android-tv',mobile:'android-phone',
    firetablet:'android-phone',box:'android-tv',chromebook:'computer',
    samsung:'smart-tv',lg:'smart-tv',roku:deviceGuidePreview?'roku':'smart-tv',shield:deviceGuidePreview?'shield':'android-tv',apple:'smart-tv',
    vega:'smart-tv',other:'smart-tv'
  };
  const hasStep=key=>Object.prototype.hasOwnProperty.call(steps,key);
  const normalizeKey = key => hasStep(key) ? key : (Object.prototype.hasOwnProperty.call(oldGuideAliases,key) ? oldGuideAliases[key] : null);
  function recommended() {
    const ua = navigator.userAgent || '';
    if (deviceGuidePreview && /Vega OS/i.test(ua)) return 'vega';
    if (/(?:\bAFT[A-Z0-9]+\b|Fire TV|Silk\/|ZorviTV\/)/i.test(ua)) return 'fire-tv';
    if (deviceGuidePreview && /Roku/i.test(ua)) return 'roku';
    if (deviceGuidePreview && /SHIELD Android TV|NVIDIA SHIELD/i.test(ua)) return 'shield';
    if (deviceGuidePreview) {
      if (/Tizen/i.test(ua)) return 'samsung';
      if (/webOS|web0S|NetCast/i.test(ua)) return 'lg';
      if (/VIDAA/i.test(ua)) return 'vidaa';
      if (/Vega OS/i.test(ua)) return 'vega';
      if (/Vizio/i.test(ua)) return 'vizio';
      if (/Titan OS/i.test(ua)) return 'titan';
      if (/TiVo OS/i.test(ua)) return 'tivo';
    }
    if (/Tizen|webOS|NetCast|Roku|VIDAA/i.test(ua)) return 'smart-tv';
    if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iphone';
    if (/Android TV|GoogleTV|SHIELD Android TV/i.test(ua)) return 'android-tv';
    if (/Android/i.test(ua)) return 'android-phone';
    return 'computer';
  }
  function draw(key, userAction = false) {
    const selected = hasStep(key) ? key : recommended();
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
  function readHash(){try{return decodeURIComponent(location.hash.replace(/^#/,''));}catch(_){return '';}}
  draw(normalizeKey(readHash()) || recommended());
  window.addEventListener('hashchange',() => {
    const h=readHash();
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