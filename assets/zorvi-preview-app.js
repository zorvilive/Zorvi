/* Zorvi's single, beginner-friendly install page. OnRender preview only. */
(() => {
  'use strict';
  const DOWNLOAD = 'https://github.com/zorvilive/Zorvi-TV-Downloads/releases/latest/download/Zorvi-TV.apk';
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
      url: 'https://github.com/zorvilive/Zorvi-TV-Downloads/releases/latest',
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

  // Native test packages are available on both approved Zorvi domains.
  const deviceGuidePreview = location.hostname.toLowerCase() === 'zorvi.onrender.com';
  const jvcGuideEnabled=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  const nativeTestDownloadsEnabled=jvcGuideEnabled;
  if (nativeTestDownloadsEnabled) {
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
    // Native app availability, not browser shortcuts. Only verified public releases are consumer downloads.
    const native=(name,badge,summary,notice,lines,action,url,help)=>({name,icon:'▣',badge,summary,notice,lines,action,url,external:true,help});
    steps.lg=native('LG Smart TV','WEBOS · PHONE INSTALL TEST','Install the standalone Zorvi IPK using Aphanes (webOS Dev Mode Manager) on Android.',
      'Developer preview only. Requires a compatible LG TV in Developer Mode. Physical installation and full catalog playback are not verified.',
      ['On the TV, install LG Developer Mode from LG Content Store, sign in to your LG developer account, enable Developer Mode and follow the restart prompts.',
       'On your Android phone, download the Zorvi IPK below and install Aphanes from its official project page.',
       'Connect both devices to the same trusted home network. Enable Key Server in the TV Developer Mode app. Pair using the displayed TV IP and passphrase in Aphanes.',
       'In Aphanes, install a local IPK and select the downloaded Zorvi file. Open Zorvi from your TV app list and test the remote, account pairing and included video test.'],
      'Download Zorvi IPK','/tv-preview/download/Zorvi-LG-DEVELOPER.ipk','Aphanes is independent of LG and Zorvi. Do not root the TV or expose Developer Mode to the internet. Developer Mode is temporary and may require renewal.');
    steps.lg.external=false;steps.lg.installer=['Get Aphanes (Android)','https://symonxdd.github.io/aphanes/'];
    steps.samsung=native('Samsung Smart TV','TIZEN · PHONE INSTALL TEST','Use Apps2Samsung on a phone to sign and install the standalone Zorvi WGT.',
      'Developer preview only. Zorvi currently targets Tizen 6.0 and newer. The WGT must be signed by the installer for your TV; physical installation and playback are not verified.',
      ['Download the Zorvi WGT below to your Android phone. Install Apps2Samsung from its official project page.',
       'Connect phone and TV to the same trusted home network. Open Samsung Apps, enter 12345 to access Developer Mode on supported models, enable it and enter your phone IP as the host. Restart the TV if prompted.',
       'Open Apps2Samsung and discover or add your TV. Complete the Samsung certificate sign-in flow using your own account.',
       'Choose the Custom WGT/TPK option and select the downloaded Zorvi WGT. Let the installer sign and install it. Open Zorvi from your TV app list and test the remote and included video test.'],
      'Download Zorvi WGT','/tv-preview/download/Zorvi-Samsung-DEVELOPER-UNSIGNED.wgt','Apps2Samsung is an independent installer, not an official Samsung app. Its standard developer mechanism requires a valid device certificate. Do not use root options or bypass certificate verification. Older Tizen models may reject the package.');
    steps.samsung.external=false;steps.samsung.installer=['Get Apps2Samsung (Android)','https://apps2samsung.com/'];
    Object.assign(steps.roku,{
      badge:'ROKU · ZIP INSTALL',
      summary:'Download the Zorvi ZIP to your phone or computer. No separate SDK or DevKit download is needed.',
      notice:'Optional Roku test channel, not a store release. Roku’s built-in Developer Mode is required to install a ZIP. Device compatibility and full catalog playback have not been verified.',
      action:'Download Zorvi for Roku (.zip)',
      fileName:'Zorvi-Roku-Developer-Preview-2026-11.zip',
      lines:[
        'Download the Zorvi ZIP using the button above on your phone or computer. Do not unzip it.',
        'On your Roku remote, press Home three times, Up twice, then Right, Left, Right, Left, Right to open Developer Settings.',
        'Write down the local address displayed on your TV. Enable the Development Application Installer, accept the terms, create a password and let the Roku restart.',
        'Connect your phone or computer to the same trusted home network. Open the local address shown by your Roku in a browser. Sign in as rokudev with the password you just set.',
        'Choose Upload, select the downloaded Zorvi ZIP, then select Install (or Install/Replace). If your phone cannot upload a ZIP, use a computer instead.',
        'Open Zorvi on your Roku and test the remote, account pairing and sample playback.'
      ],
      help:'Roku permits one sideloaded developer channel at a time; replacing it may remove your previous test channel. Never expose the local installer to the internet. A future Roku Store release is needed for installation without Developer Mode. Full catalog playback requires authorized native-compatible streams.'
    });
    steps.shield.lines[2]='Download the APK on your phone and transfer it using a trusted file-transfer app, or download it directly on SHIELD if supported. No computer is required.';
    steps['android-tv'].lines[1]='Download the APK below on your TV if supported, or transfer it from your phone using a trusted local file-transfer app.';
    steps.apple=native('Apple TV','TVOS · SOURCE PROJECT','A dedicated tvOS project exists; compilation, signing and TestFlight approval are pending.',
      'No installable tvOS release or TestFlight invitation is available.',
      ['The publisher must compile and sign Zorvi through Apple’s development tools.','Once approved, testers install TestFlight on Apple TV and redeem the invitation.','Public viewers will install Zorvi from the Apple TV App Store.'],
      'View Apple TestFlight information','https://testflight.apple.com/','An APK or unsigned IPA is not a valid Apple TV installation.');
    steps.vega=native('Fire TV · Vega OS','VEGA OS · SOURCE PROJECT','A separate Vega app project exists and requires a Vega SDK build.',
      'Fire OS APKs do not run on Vega OS. No approved Vega package is available.',
      ['Confirm the operating system in Settings → My Fire TV → About.','If the TV uses Fire OS, select the Fire TV guide.','Vega users will install the approved app from Amazon Appstore when it is released.'],
      null,null,'Do not enable Android installation settings on Vega OS.');steps.vega.external=false;
    const partner=(name,badge,summary,notice)=>native(name,badge,summary,notice,
      ['Confirm the operating system in your TV settings.','Zorvi must complete the manufacturer’s app integration and certification.','After publication, install Zorvi directly from the TV’s app catalogue.'],
      null,null,'A native app is not available for installation yet. No browser shortcut or incompatible APK is presented as a native app.');
    steps.vidaa=partner('Hisense / VIDAA TV','VIDAA · APP SOURCE','A hosted TV application source exists for VIDAA.','Manufacturer approval and hardware testing are required. Hisense models running Google TV, Fire OS or Roku use those respective apps.');
    steps.vizio=partner('Vizio Smart TV','VIZIO · PARTNER APPROVAL','Vizio requires its own approved TV app integration.','No installable Vizio application has been built or approved.');
    steps.titan=partner('Philips / Titan OS','TITAN OS · PARTNER APPROVAL','A dedicated Titan OS integration is required.','No installable Titan OS application has been built or approved. Philips models running Google TV use the Android app.');
    steps.tivo=partner('TiVo OS Smart TV','TIVO OS · PARTNER APPROVAL','A dedicated TiVo OS integration is required.','No installable TiVo OS application has been built or approved.');
    steps['smart-tv']=partner('Other Smart TVs','IDENTIFY YOUR TV OS','Choose the installed operating system to find the correct native app.','Different models from the same manufacturer can use different operating systems.');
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
  // Existing native test builds are offered on both approved Zorvi domains.
  const brandGuideEnabled=jvcGuideEnabled;
  const installerLinks={
    downloader:['Downloader by AFTVnews (Google Play)','https://play.google.com/store/apps/details?id=com.esaba.downloader'],
    transfer:['Send files to TV by Yablio (Google Play)','https://play.google.com/store/apps/details?id=com.yablio.sendfilestotv'],
    fireHelp:['Amazon Fire TV device / OS compatibility','https://developer.amazon.com/docs/fire-tv/fire-os-overview'],
    roku:['Roku official developer setup','https://developer.roku.com/dev/docs/developer-setup'],
    samsung:['Apps2Samsung · independent installer','https://apps2samsung.com/'],
    lg:['webOS Dev Mode Manager / Aphanes · independent installer','https://symonxdd.github.io/aphanes/'],
    lgHelp:['LG official Developer Mode guide','https://webostv.developer.lge.com/develop/getting-started/developer-mode-app']
  };
  function improveAndroidGuide(data,brand='your'){
    return {...data,code:true,url:DOWNLOAD,action:'Download latest official TV APK',external:true,
      notice:'Confirm Android TV or Google TV first. The APK is not certified for every model. Use only the official Zorvi release and trusted installers.',
      lines:[
        'On '+brand+' TV, open Settings → System → About (or Device Preferences → About). Confirm Android TV or Google TV and check free storage.',
        'Method A — Downloader: open the TV Apps tab or Google Play, search Downloader by AFTVnews and install it if available. Open Downloader, enter code 6361974, and select Go. Verify the download is Zorvi-TV.apk from the official Zorvi release repository.',
        'If prompted, open Settings → Apps → Special app access → Install unknown apps (or Security & restrictions → Unknown sources). Allow Downloader only. Return to the download and choose Install, then Open. Menu names vary by model.',
        'Method B — Phone transfer: install Send files to TV by Yablio on an Android phone and on the TV. Put both on the same trusted Wi-Fi. Download the official Zorvi APK below on the phone. Open Send files to TV, choose Receive on the TV and Send on the phone, select the APK and the TV.',
        'On the TV, open the received file in Downloads or a trusted file manager. Allow installation from that specific app if prompted. Choose Install, then Open.',
        'Sign in and check playback and remote controls. Turn off temporary install permissions when finished. If the package is incompatible or sideloading is blocked, use a supported browser or external device; do not force it.'
      ],help:'Downloader and Send files to TV are independent third-party tools, not Zorvi apps. Send files to TV transfers the APK; Android performs the installation. Check storage, package architecture, existing signing certificate and model/OS if installation fails.',resources:[installerLinks.downloader,installerLinks.transfer]};
  }
  function improveFireGuide(data,brand='your'){
    return {...data,code:true,url:DOWNLOAD,action:'Download latest APK on phone / computer',external:true,notice:'Fire OS only. Vega OS cannot install Android APKs. Some Fire OS versions or managed devices restrict sideloading. Do not force an installation if unavailable.',
      lines:[
        'On '+brand+' Fire TV, open Settings → My Fire TV (or Device & Software) → About. Confirm Fire OS, not Vega OS.',
        'From Find / Search, install Downloader by AFTVnews from the Amazon Appstore, if available, and open it once.',
        'If Developer Options is hidden, highlight the device name under About and press Select seven times. Go back, open Developer Options → Install Unknown Apps and allow Downloader only, if your model provides the setting. ADB debugging is not needed.',
        'Open Downloader, not Silk. Enter 6361974 and press Go. Verify the file is Zorvi-TV.apk from the official Zorvi release, then choose Install and Open.',
        'If Downloader cannot install or is missing, update the device, check storage and permissions. You may transfer the official APK using a trusted compatible file-transfer app and open it with an allowed file manager, only if your Fire OS device supports this. Do not disable security protections.',
        'Sign in, test playback, and turn off temporary installer permission when no longer needed.'
      ],help:'Do not use the Android APK on Vega OS. If installation is restricted, use a supported device instead. The phone/computer download is an alternative, not an installation button for Silk.',resources:[installerLinks.fireHelp]};
  }
  if(brandGuideEnabled){
    steps['android-tv']=improveAndroidGuide(steps['android-tv']);
    steps['fire-tv']=improveFireGuide(steps['fire-tv']);
    const noPackage=(name,badge,notice,resources=[])=>({name,icon:'📺',badge,summary:'No public Zorvi native app is available for this platform.',notice,lines:['Confirm the operating system and exact model in Settings → About or the device manual.','A platform-specific build, signing or publication is still required. No compatible installer is ready for this platform.'],help:'Do not use APKs or developer packages intended for a different OS. A third-party installer cannot convert one package format into another.',url:null,external:false,resources});
    for(const [key,name,badge,notice,resources] of [
      ['apple','Apple TV','TVOS · NOT RELEASED','Requires a signed tvOS release or an approved TestFlight invitation. No public package is available.',[]],
      ['vega','Fire TV · Vega OS','VEGA OS · NO APK','Vega OS requires a separate VPKG release; Android APKs cannot install.',[installerLinks.fireHelp]],
      ['vidaa','VIDAA TV','VIDAA · NOT RELEASED','A manufacturer-approved app is required; no installable public Zorvi package is available.',[]],
      ['titan','Titan OS TV','TITAN OS · NOT RELEASED','A platform-specific approved app is required.',[]],
      ['tivo','TiVo OS TV','TIVO OS · NOT RELEASED','TiVo OS televisions are not the same as Android-based TiVo Stream devices.',[]],
      ['xumo','Xumo TV','XUMO · NOT RELEASED','A platform-specific app is required; Android APKs cannot be installed.',[]]
    ])if(!steps[key])steps[key]=noPackage(name,badge,notice,resources);
  }
  const brandDefinitions={
    jvc:['JVC',['android','fire','roku','vidaa','tivo','webos','other']],
    sony:['Sony / BRAVIA',['android','other']],
    tcl:['TCL',['android','fire','roku','other']],
    hisense:['Hisense',['android','fire','roku','vidaa','other']],
    philips:['Philips',['android','roku','titan','other']],
    toshiba:['Toshiba',['fire','android','vidaa','tivo','other']],
    sharp:['Sharp',['android','roku','tivo','other']],
    panasonic:['Panasonic',['fire','android','tivo','other']],
    insignia:['Insignia',['fire','roku','other']],
    onn:['onn.',['android','roku','other']],
    xiaomi:['Xiaomi / Mi',['android','other']],
    element:['Element',['roku','fire','xumo','other']],
    westinghouse:['Westinghouse',['roku','fire','xumo','other']],
    rca:['RCA',['roku','android','other']],
    hitachi:['Hitachi',['android','roku','vidaa','other']],
    pioneer:['Pioneer',['fire','xumo','other']],
    bush:['Bush',['android','vidaa','tivo','other']],
    samsung:['Samsung',['tizen','other']],
    lg:['LG',['webos','other']],
    vizio:['Vizio',['vizio','other']],
    roku:['Roku',['roku']],
    shield:['NVIDIA SHIELD',['android']]
  };
  // Brand artwork is used for device identification only. Wikimedia Commons files
  // and the respective retailer/manual brand images are unmodified.
  const tvBrandLogos={
  "jvc": "https://upload.wikimedia.org/wikipedia/commons/0/06/JVC_Logo.svg",
  "sony": "https://upload.wikimedia.org/wikipedia/commons/c/ca/Sony_logo.svg",
  "tcl": "https://upload.wikimedia.org/wikipedia/commons/2/2a/Logo_of_the_TCL_Corporation.svg",
  "hisense": "https://upload.wikimedia.org/wikipedia/commons/d/da/Hisense_logo.svg",
  "philips": "https://upload.wikimedia.org/wikipedia/commons/8/8c/Philips_logo.svg",
  "toshiba": "https://upload.wikimedia.org/wikipedia/commons/0/01/Toshiba_logo.svg",
  "sharp": "https://upload.wikimedia.org/wikipedia/commons/3/31/Sharp_logo.svg",
  "panasonic": "https://upload.wikimedia.org/wikipedia/commons/9/95/Panasonic_logo.svg",
  "onn": "https://upload.wikimedia.org/wikipedia/commons/7/79/Onn_2025.svg",
  "xiaomi": "https://upload.wikimedia.org/wikipedia/commons/a/ae/Xiaomi_logo_%282021-%29.svg",
  "element": "https://upload.wikimedia.org/wikipedia/commons/9/98/Element_electronics_logo.png",
  "westinghouse": "https://upload.wikimedia.org/wikipedia/commons/6/65/WestinghouseLogo.svg",
  "rca": "https://upload.wikimedia.org/wikipedia/commons/3/34/RCA_Electronics_logo.svg",
  "hitachi": "https://upload.wikimedia.org/wikipedia/commons/e/e3/Hitachi.svg",
  "pioneer": "https://upload.wikimedia.org/wikipedia/commons/b/b1/Pioneer_logo.svg",
  "samsung": "https://upload.wikimedia.org/wikipedia/commons/a/a7/Samsung_logo.svg",
  "lg": "https://upload.wikimedia.org/wikipedia/commons/a/a2/LG_logo_%282023%29.svg",
  "vizio": "https://upload.wikimedia.org/wikipedia/commons/8/86/Vizio_logo.svg",
  "roku": "https://upload.wikimedia.org/wikipedia/commons/8/8c/Roku_logo.svg",
  "shield": "https://upload.wikimedia.org/wikipedia/commons/9/9c/Nvidia_Shield_logo.png",
  "fire-tv": "https://upload.wikimedia.org/wikipedia/commons/9/98/Amazon_Fire_TV_2024.svg",
  "android-tv": "https://upload.wikimedia.org/wikipedia/commons/4/41/Google_TV_logo.svg",
  "android-phone": "https://upload.wikimedia.org/wikipedia/commons/3/3e/Android_logo_2023.svg",
  "iphone": "https://upload.wikimedia.org/wikipedia/commons/8/8a/Apple_Logo.svg",
  "apple": "https://upload.wikimedia.org/wikipedia/commons/f/f7/Apple_TV_logo.svg",
  "vidaa": "https://upload.wikimedia.org/wikipedia/commons/c/c6/NEW-VIDAA-LOGO.png",
  "tivo": "https://upload.wikimedia.org/wikipedia/commons/f/f7/TiVo_logo.png",
  "bush": "https://static-data2.manualslib.com/brand/03c/642/bush-logo.png",
  "insignia": "https://pisces.bbystatic.com/image2/BestBuy_US/dam/SOL-112075-insignia-pol-der-539dfa2f-5577-4868-9e73-d28838f995f2.jpg"
};
  // Locally embedded SVG paths from Simple Icons (CC0 project; trademarks remain with their owners).
  const localBrandPaths={"sony":"M8.5505 9.8881c.921 0 1.6574.2303 2.2209.7423.3848.3485.5999.8454.5939 1.3665a1.9081 1.9081 0 0 1-.5939 1.3726c-.5272.4848-1.3483.7423-2.221.7423-.8725 0-1.6785-.2575-2.2148-.7423-.3908-.3485-.609-.8484-.603-1.3726 0-.518.2182-1.015.603-1.3665.5-.4545 1.3847-.7423 2.2149-.7423zm.003 3.6692c.4606 0 .8878-.1606 1.1878-.4575.2999-.2999.4332-.6605.4332-1.1029 0-.4242-.1484-.821-.4333-1.1029-.2938-.2908-.7332-.4545-1.1877-.4545s-.8938.1637-1.1907.4545c-.2848.2818-.4333.6787-.4333 1.103-.006.409.1485.806.4333 1.1029.2969.2939.7332.4575 1.1907.4575zm-4.8418-1.9665c.1605.0424.315.094.4666.1636a1.352 1.352 0 0 1 .3787.2576c.197.206.309.4817.306.7665a.9643.9643 0 0 1-.3787.7788 2.0662 2.0662 0 0 1-.709.3485 3.7231 3.7231 0 0 1-1.1938.1697c-.352 0-.5467-.0406-.8138-.0962l-.077-.016c-.294-.0666-.5817-.1575-.8575-.2787a.0695.0695 0 0 0-.0424-.0121c-.0454 0-.0818.0394-.0818.0848v.203H.1212v-1.4786h.5242a.7559.7559 0 0 0 .1363.418c.2121.2607.4394.3607.6575.4395.3666.1212.7514.1848 1.1362.1969.5526 0 .8756-.134.9455-.163l.009-.0037.0062-.0023c.0616-.0226.3119-.1143.3119-.3916 0-.2743-.2338-.334-.387-.373l-.022-.0058c-.1708-.046-.562-.0872-.9897-.1323l-.1526-.016c-.4848-.0515-.9696-.1273-1.1968-.1758-.4977-.1097-.6942-.2917-.816-.4045l-.0082-.0076A1.0192 1.0192 0 0 1 0 11.1608c0-.497.3394-.797.7575-.9817.4454-.2.9756-.288 1.4392-.288.8211.0031 1.4877.2697 1.727.394.097.0515.1455-.0121.1455-.0606v-.1484h.5272v1.2876h-.4727a.9056.9056 0 0 0-.2939-.4909 1.289 1.289 0 0 0-.297-.1787c-.3968-.1667-.821-.2515-1.2513-.2455-.4423 0-.8665.085-1.0786.2153-.1333.0818-.2.1848-.2.306 0 .1727.1454.2424.2182.2636.1967.0597.6328.103.972.1369.0736.0073.1426.0142.2036.0206.3272.0334 1.012.1243 1.315.2zm18.1673-.9966v-.4787H24v.4696h-.4757c-.1727 0-.2424.0334-.3727.1788l-1.4271 1.63a.098.098 0 0 0-.0182.0698v.7423a1.106 1.106 0 0 0 .0121.103.1496.1496 0 0 0 .1.0909.9368.9368 0 0 0 .1303.009h.4848v.4698h-2.5724v-.4697h.4606a.9343.9343 0 0 0 .1302-.0091.1627.1627 0 0 0 .1031-.091.5626.5626 0 0 0 .009-.1v-.7422c0-.0242 0-.0242-.0333-.0636a606.7592 606.7592 0 0 0-1.4119-1.6028c-.0758-.0788-.2061-.2061-.406-.2061h-.4576v-.4696h2.5876v.4696h-.3121c-.0697 0-.1182.0697-.0576.1455 0 0 .8696 1.0392.8787 1.0513.0091.0122.0152.0122.0273.003.0121-.009.8938-1.0453.8999-1.0543a.0912.0912 0 0 0-.0182-.1273.1095.1095 0 0 0-.0606-.0182zm-6.284-.0031h.4848c.2212 0 .2606.0848.2636.2909l.0273 1.5664-2.5815-2.324H11.944v.4697h.412c.297 0 .3182.1636.3182.309v2.2138c.0004.1285.0009.295-.1818.295h-.506v.4667h2.1634v-.4697h-.5273c-.212 0-.2211-.097-.2242-.303v-1.8816l2.9724 2.6511h.7575l-.0394-2.9966c.003-.218.0182-.2908.2424-.2908h.4726v-.4697H15.595Z","lg":"M14.522 14.078h3.27v1.33h-4.847v-6.83h1.577v5.5zm6.74-1.274h1.284v1.195c-.236.09-.698.18-1.137.18-1.42 0-1.893-.721-1.893-2.186 0-1.398.45-2.221 1.869-2.221.791 0 1.24.248 1.612.722l.982-.903c-.6-.855-1.646-1.114-2.629-1.114-2.208 0-3.368 1.205-3.368 3.504 0 2.288 1.047 3.528 3.358 3.528 1.06 0 2.096-.27 2.66-.665V11.53h-2.739v1.274zM5.291 6.709a5.29 5.29 0 1 1 0 10.582 5.291 5.291 0 1 1 0-10.582m3.16 8.457a4.445 4.445 0 0 0 1.31-3.161v-.242l-.22.001H6.596v.494h2.662l-.001.015a3.985 3.985 0 0 1-3.965 3.708 3.95 3.95 0 0 1-2.811-1.165 3.952 3.952 0 0 1-1.164-2.811c0-1.061.414-2.059 1.164-2.81a3.951 3.951 0 0 1 2.81-1.164l.252.003v-.495l-.251-.003a4.475 4.475 0 0 0-4.47 4.469c0 1.194.465 2.316 1.309 3.161a4.444 4.444 0 0 0 3.16 1.31 4.444 4.444 0 0 0 3.162-1.31m-2.91-1.297V9.644H5.04v4.72h1.556v-.495H5.543zm-1.265-3.552a.676.676 0 1 0-.675.674.676.676 0 0 0 .675-.674","samsung":"M19.8166 10.2808l.0459 2.6934h-.023l-.7793-2.6934h-1.2837v3.3925h.8481l-.0458-2.785h.023l.8366 2.785h1.2264v-3.3925zm-16.149 0l-.6418 3.427h.9284l.4699-3.1175h.0229l.4585 3.1174h.9169l-.6304-3.4269zm5.1805 0l-.424 2.6132h-.023l-.424-2.6132H6.5788l-.0688 3.427h.8596l.023-3.0832h.0114l.573 3.0831h.8711l.5731-3.083h.023l.0228 3.083h.8596l-.0802-3.4269zm-7.2664 2.4527c.0343.0802.0229.1949.0114.2522-.0229.1146-.1031.2292-.3324.2292-.2177 0-.3438-.126-.3438-.3095v-.3323H0v.2636c0 .7679.6074.9971 1.2493.9971.6189 0 1.1346-.2178 1.2149-.7794.0458-.298.0114-.4928 0-.5616-.1605-.722-1.467-.9283-1.5588-1.3295-.0114-.0688-.0114-.1375 0-.1834.023-.1146.1032-.2292.3095-.2292.2063 0 .321.126.321.3095v.2063h.8595v-.2407c0-.745-.6762-.8596-1.1576-.8596-.6074 0-1.1117.2063-1.2034.7564-.023.149-.0344.2866.0114.4585.1376.7106 1.364.9169 1.5358 1.3524m11.152 0c.0343.0803.0228.1834.0114.2522-.023.1146-.1032.2292-.3324.2292-.2178 0-.3438-.126-.3438-.3095v-.3323h-.917v.2636c0 .7564.596.9857 1.2379.9857.6189 0 1.1232-.2063 1.2034-.7794.0459-.298.0115-.4814 0-.5616-.1375-.7106-1.4327-.9284-1.5243-1.318-.0115-.0688-.0115-.1376 0-.1835.0229-.1146.1031-.2292.3094-.2292.1948 0 .321.126.321.3095v.2063h.848v-.2407c0-.745-.6647-.8596-1.146-.8596-.6075 0-1.1004.1948-1.192.7564-.023.149-.023.2866.0114.4585.1376.7106 1.341.9054 1.513 1.3524m2.8882.4585c.2407 0 .3094-.1605.3323-.2522.0115-.0343.0115-.0917.0115-.126v-2.533h.871v2.4642c0 .0688 0 .1948-.0114.2292-.0573.6419-.5616.8482-1.192.8482-.6303 0-1.1346-.2063-1.192-.8482 0-.0344-.0114-.1604-.0114-.2292v-2.4642h.871v2.533c0 .0458 0 .0916.0115.126 0 .0917.0688.2522.3095.2522m7.1518-.0344c.2522 0 .3324-.1605.3553-.2522.0115-.0343.0115-.0917.0115-.126v-.4929h-.3553v-.5043H24v.917c0 .0687 0 .1145-.0115.2292-.0573.6303-.596.8481-1.2034.8481-.6075 0-1.1461-.2178-1.2034-.8481-.0115-.1147-.0115-.1605-.0115-.2293v-1.444c0-.0574.0115-.172.0115-.2293.0802-.6419.596-.8482 1.2034-.8482s1.1347.2063 1.2034.8482c.0115.1031.0115.2292.0115.2292v.1146h-.8596v-.1948s0-.0803-.0115-.1261c-.0114-.0802-.0802-.2521-.3438-.2521-.2521 0-.321.1604-.3438.2521-.0115.0458-.0115.1032-.0115.1605v1.5702c0 .0458 0 .0916.0115.126 0 .0917.0917.2522.3323.2522","roku":"M16.34 9.853l-2.254 2.254v-2.26H12.13v5.744h1.957v-2.33l2.353 2.33h2.46l-2.988-2.99 2.477-2.476v3.411c0 1.133.679 2.177 2.393 2.177.815 0 1.56-.462 1.922-.88l.88.759H24v-5.74h-1.951v3.718c-.22.384-.528.627-1.002.627-.482 0-.703-.286-.703-1.198V9.853zm-4.591 2.869A3.004 3.004 0 1 1 8.738 9.73a2.997 2.997 0 0 1 3.011 2.99m-3.011-1.57c-.518 0-.956.704-.956 1.572 0 .867.438 1.57.956 1.57.528 0 .968-.702.968-1.57 0-.869-.438-1.572-.968-1.572zm-2.206 4.447H4.313L2.55 13.153h-.594v2.44H0V8.26h2.8c1.616 0 2.935 1.1 2.935 2.45 0 .826-.505 1.562-1.273 2.013l2.07 2.875m-2.75-4.888A1.226 1.226 0 0 0 2.56 9.478h-.604v2.453h.605a1.225 1.225 0 0 0 1.22-1.221Z","toshiba":"M5.174 10.172c-1.065 0-1.578.187-1.65 1.148a8.92 8.92 0 00-.022.68c0 .218.004.451.021.68.073.96.586 1.148 1.65 1.148 1.065 0 1.58-.188 1.653-1.148.018-.229.022-.462.022-.68 0-.217-.005-.451-.022-.68-.073-.96-.588-1.148-1.652-1.148zm3.79 0c-.41 0-.82.04-.985.121-.322.156-.545.38-.545 1.02 0 .375.1.654.293.796.281.21.553.23 1.31.27.305.016.47.078.47.34 0 .332-.294.332-.564.332-.28 0-.366-.025-.46-.096-.084-.063-.105-.176-.106-.348h-.95c0 .487.01.884.47 1.084.41.18 1.67.18 2.048.014.328-.145.563-.337.563-.994 0-.455-.091-.735-.44-.941-.248-.147-.945-.17-1.298-.192-.258-.016-.356-.11-.356-.338 0-.297.285-.308.53-.308.202 0 .34.018.439.105.038.039.086.099.088.307h.947c0-.408-.014-.848-.455-1.051-.175-.08-.587-.121-.998-.121zm2.206.062v3.532h.996v-1.362h1.156v1.362h.996v-3.532h-.996v1.29h-1.156v-1.29h-.996zm4.023 0v3.532h1.002v-3.532h-1.002zm1.891 0v3.532h1.887c.869 0 1.162-.376 1.162-.952 0-.401-.092-.755-.643-.894.444-.114.574-.379.574-.762 0-.776-.487-.924-1.181-.924h-1.799zm4.373 0l-1.068 3.532h1.037l.187-.655h1.16l.19.655H24l-1.07-3.532h-1.473zM0 10.236v.881h1.055v2.65H2.11v-2.65h1.055v-.88H0zm5.174.762c.418 0 .633.063.66.607.004.085.01.201.01.395 0 .195-.006.31-.01.395-.027.544-.242.607-.66.607-.418 0-.633-.063-.66-.607A7.674 7.674 0 014.506 12c0-.194.003-.31.008-.395.027-.544.242-.607.66-.607zm12.906.045h.69c.18 0 .293.085.293.291 0 .176-.112.285-.293.285h-.69v-.576zm4.111.064h.006l.354 1.22h-.713l.353-1.22zm-4.11 1.207h.689c.279 0 .337.124.337.323s-.11.32-.337.32h-.69v-.643z","sharp":"M14.2209.0875v5.9613l-3.7433.5012v3.5233l3.7433-.5012v3.5735l3.492-.4672V9.1047L24 8.2634l-.4631-3.4613-5.824.7794V.0875zM6.287 1.145v5.9618L0 7.9483l.4634 3.4613 5.8514-.7834 3.4644-.4637V1.145zm3.5198 9.7185l-3.492.4675v3.578l-6.183.8276.4633 3.4613 5.8239-.7796v5.4942h3.492v-5.962l3.6114-.4834V13.944l-3.7156.4973zm13.73 1.7405l-5.824.779-3.492.4673v9.0179h3.492v-5.9618L24 16.0652Z","panasonic":"M3.157 11.4852c.0399-.6914-.4884-1.2842-1.1798-1.324H0v3.58h1.084v-1.1h.66c.166 0 .333-.02.496-.059.497-.103.87-.52.917-1.025v-.072zm-1.081.005a.35.35 0 0 1-.337.301c-.081.007-.15.007-.23.007h-.425v-.777h.632a.36.36 0 0 1 .36.326.658.658 0 0 1 0 .143zm3.6781 1.45c0-.278-.01-.511-.01-.786a1.654 1.654 0 0 0-.057-.42.666.666 0 0 0-.332-.43 1.046 1.046 0 0 0-.316-.118 2.63 2.63 0 0 0-1.065-.02c-.1.015-.197.043-.29.082a.77.77 0 0 0-.455.5.597.597 0 0 0-.024.261.124.124 0 0 0 .014.048l.86.02a.386.386 0 0 1 .025-.153.262.262 0 0 1 .162-.162.49.49 0 0 1 .342 0 .23.23 0 0 1 .156.157.15.15 0 0 1-.02.13.22.22 0 0 1-.1.078l-.074.024c-.113.03-.228.055-.343.075a6.7928 6.7928 0 0 0-.276.05 3.2483 3.2483 0 0 0-.365.095.787.787 0 0 0-.295.173.621.621 0 0 0-.205.393.792.792 0 0 0 .012.299.71.71 0 0 0 .509.54c.277.084.574.068.841-.043a.83.83 0 0 0 .344-.248c.018.059.038.117.057.176.012.032.03.061.051.087h.948a.414.414 0 0 1-.068-.207c-.0138-.2-.0225-.4004-.026-.601zm-.956-.088a.431.431 0 0 1-.067.193.406.406 0 0 1-.182.145.627.627 0 0 1-.21.054.453.453 0 0 1-.163-.013.244.244 0 0 1-.12-.074.204.204 0 0 1-.057-.106.17.17 0 0 1 .064-.174.314.314 0 0 1 .105-.063c.095-.035.19-.066.288-.093.118-.034.232-.078.342-.131a.907.907 0 0 1 0 .262zm3.262-1.712a1.038 1.038 0 0 0-.755.054 1.662 1.662 0 0 0-.393.262l-.023-.27h-.919v2.559h.982v-1.42a.413.413 0 0 1 .06-.221.383.383 0 0 1 .482-.16c.081.032.142.1.167.183.013.043.02.087.02.131v1.484h1.01v-1.652a1.205 1.205 0 0 0-.06-.394.822.822 0 0 0-.572-.558l.001.002zm5.9501 1.25a1.076 1.076 0 0 0-.42-.231l-.106-.03a4.543 4.543 0 0 0-.58-.122 1.8502 1.8502 0 0 1-.156-.03.3.3 0 0 1-.068-.024.117.117 0 0 1-.059-.152v-.008a.222.222 0 0 1 .131-.105.491.491 0 0 1 .316 0c.107.03.178.133.17.244h.902a.9.9 0 0 0-.055-.31.551.551 0 0 0-.184-.255.848.848 0 0 0-.242-.138 1.196 1.196 0 0 0-.262-.073 2.627 2.627 0 0 0-.642-.037 2.033 2.033 0 0 0-.366.054 1.082 1.082 0 0 0-.444.211.693.693 0 0 0-.28.526.72.72 0 0 0 .052.316.675.675 0 0 0 .393.393c.09.036.183.064.278.082l.554.104c.07.01.138.028.205.051.06.018.103.07.113.131a.19.19 0 0 1-.052.176.304.304 0 0 1-.17.086.492.492 0 0 1-.262-.025.368.368 0 0 1-.105-.061.263.263 0 0 1-.089-.131.41.41 0 0 1-.02-.138h-.932v.055a.773.773 0 0 0 .256.555.99.99 0 0 0 .426.24c.329.098.676.12 1.014.065.16-.023.313-.073.455-.148a.935.935 0 0 0 .176-.118.778.778 0 0 0 .246-.852.632.632 0 0 0-.193-.302v.001zm6.1982-2.226h.957v.676h-.957v-.676zm0 1.024h.957v2.558h-.957v-2.558zm2.872 1.505a1.1666 1.1666 0 0 1-.018.154.393.393 0 0 1-.096.199.299.299 0 0 1-.185.098.364.364 0 0 1-.316-.1.53.53 0 0 1-.152-.26 1.168 1.168 0 0 1 .012-.703.41.41 0 0 1 .178-.232.36.36 0 0 1 .407.017c.092.068.153.17.17.284h.874a.78.78 0 0 0-.09-.417 1.12 1.12 0 0 0-.724-.564 1.711 1.711 0 0 0-.806-.02c-.48.094-.863.456-.984.93a1.383 1.383 0 0 0-.031.621c.023.149.075.291.152.42.095.171.227.32.385.435.189.148.416.239.655.262.18.02.36.012.538-.025a1.24 1.24 0 0 0 .685-.38.928.928 0 0 0 .263-.719h-.917zm-3.704-1.553a1.038 1.038 0 0 0-.755.054 1.656 1.656 0 0 0-.393.262l-.031-.27h-.9181v2.559h.984v-1.428a.425.425 0 0 1 .06-.221.393.393 0 0 1 .484-.16c.08.033.14.1.164.183a.453.453 0 0 1 .021.14v1.483h1.016v-1.652a1.2 1.2 0 0 0-.06-.394.822.822 0 0 0-.572-.558v.002zm-7.8792 1.8c0-.278-.01-.511-.012-.786 0-.142-.018-.283-.054-.42a.675.675 0 0 0-.333-.43 1.056 1.056 0 0 0-.315-.118 2.637 2.637 0 0 0-1.067-.02c-.1.015-.196.043-.289.082a.766.766 0 0 0-.456.5.617.617 0 0 0-.025.261.149.149 0 0 0 .015.048l.86.02a.384.384 0 0 1 .024-.153.262.262 0 0 1 .163-.162.49.49 0 0 1 .342 0 .23.23 0 0 1 .156.157.15.15 0 0 1-.021.13.213.213 0 0 1-.098.078l-.075.024c-.113.03-.228.055-.343.075a6.3141 6.3141 0 0 0-.274.05 3.2042 3.2042 0 0 0-.366.095.762.762 0 0 0-.296.173.617.617 0 0 0-.21.393.753.753 0 0 0 .012.299c.056.26.252.469.508.54.277.084.575.068.842-.043a.808.808 0 0 0 .335-.245c.017.058.036.116.057.173.01.032.029.062.052.087h.948a.418.418 0 0 1-.054-.207 13.4697 13.4697 0 0 1-.026-.601zm-.97-.084a.435.435 0 0 1-.07.189.371.371 0 0 1-.167.145.656.656 0 0 1-.205.054.466.466 0 0 1-.175-.015.248.248 0 0 1-.122-.073.214.214 0 0 1-.055-.105.172.172 0 0 1 .057-.17.344.344 0 0 1 .105-.063 4.83 4.83 0 0 1 .288-.093c.118-.035.233-.079.344-.131.01.087.01.175 0 .262zm5.483-1.72a1.858 1.858 0 0 0-.577 0 1.33 1.33 0 0 0-.747.371 1.21 1.21 0 0 0-.383.798c-.02.185-.003.372.048.551.073.278.239.522.47.693.147.117.32.197.504.235.26.055.527.055.787 0 .184-.038.359-.118.507-.235.23-.17.3961-.415.4681-.693a1.42 1.42 0 0 0 .05-.55 1.208 1.208 0 0 0-.383-.799 1.33 1.33 0 0 0-.743-.37l-.001-.001zm.06 1.814a.388.388 0 0 1-.513.193.371.371 0 0 1-.194-.193.903.903 0 0 1-.072-.246 1.42 1.42 0 0 1 .012-.515.657.657 0 0 1 .1-.247.374.374 0 0 1 .622 0 .627.627 0 0 1 .105.247c.034.17.038.344.01.515a.885.885 0 0 1-.07.246z","xiaomi":"M12 0C8.016 0 4.756.255 2.493 2.516.23 4.776 0 8.033 0 12.012c0 3.98.23 7.235 2.494 9.497C4.757 23.77 8.017 24 12 24c3.983 0 7.243-.23 9.506-2.491C23.77 19.247 24 15.99 24 12.012c0-3.984-.233-7.243-2.502-9.504C19.234.252 15.978 0 12 0zM4.906 7.405h5.624c1.47 0 3.007.068 3.764.827.746.746.827 2.233.83 3.676v4.54a.15.15 0 0 1-.152.147h-1.947a.15.15 0 0 1-.152-.148V11.83c-.002-.806-.048-1.634-.464-2.051-.358-.36-1.026-.441-1.72-.458H7.158a.15.15 0 0 0-.151.147v6.98a.15.15 0 0 1-.152.148H4.906a.15.15 0 0 1-.15-.148V7.554a.15.15 0 0 1 .15-.149zm12.131 0h1.949a.15.15 0 0 1 .15.15v8.892a.15.15 0 0 1-.15.148h-1.949a.15.15 0 0 1-.151-.148V7.554a.15.15 0 0 1 .151-.149zM8.92 10.948h2.046c.083 0 .15.066.15.147v5.352a.15.15 0 0 1-.15.148H8.92a.15.15 0 0 1-.152-.148v-5.352a.15.15 0 0 1 .152-.147Z","shield":"M8.948 8.798v-1.43a6.7 6.7 0 0 1 .424-.018c3.922-.124 6.493 3.374 6.493 3.374s-2.774 3.851-5.75 3.851c-.398 0-.787-.062-1.158-.185v-4.346c1.528.185 1.837.857 2.747 2.385l2.04-1.714s-1.492-1.952-4-1.952a6.016 6.016 0 0 0-.796.035m0-4.735v2.138l.424-.027c5.45-.185 9.01 4.47 9.01 4.47s-4.08 4.964-8.33 4.964c-.37 0-.733-.035-1.095-.097v1.325c.3.035.61.062.91.062 3.957 0 6.82-2.023 9.593-4.408.459.371 2.34 1.263 2.73 1.652-2.633 2.208-8.772 3.984-12.253 3.984-.335 0-.653-.018-.971-.053v1.864H24V4.063zm0 10.326v1.131c-3.657-.654-4.673-4.46-4.673-4.46s1.758-1.944 4.673-2.262v1.237H8.94c-1.528-.186-2.73 1.245-2.73 1.245s.68 2.412 2.739 3.11M2.456 10.9s2.164-3.197 6.5-3.533V6.201C4.153 6.59 0 10.653 0 10.653s2.35 6.802 8.948 7.42v-1.237c-4.84-.6-6.492-5.936-6.492-5.936z","android-tv":"M3.11 3.245A3.117 3.117 0 0 0 0 6.355V13.7a1.87 1.87 0 0 0 1.878 1.878h2.588V5.124c0-.73.313-1.399.814-1.879zm3.944 0a1.87 1.87 0 0 0-1.879 1.879V7.71h16.947v.021c.73 0 1.398.313 1.878.814v-2.19a3.117 3.117 0 0 0-3.11-3.11zm12.48 5.176v10.455c0 .73-.313 1.399-.814 1.879h2.17a3.117 3.117 0 0 0 3.11-3.11V10.3a1.87 1.87 0 0 0-1.878-1.878zM0 15.475v2.17a3.117 3.117 0 0 0 3.11 3.11h13.836a1.87 1.87 0 0 0 1.878-1.879V16.29H1.878c-.73 0-1.398-.314-1.878-.814","android-phone":"M18.4395 5.5586c-.675 1.1664-1.352 2.3318-2.0274 3.498-.0366-.0155-.0742-.0286-.1113-.043-1.8249-.6957-3.484-.8-4.42-.787-1.8551.0185-3.3544.4643-4.2597.8203-.084-.1494-1.7526-3.021-2.0215-3.4864a1.1451 1.1451 0 0 0-.1406-.1914c-.3312-.364-.9054-.4859-1.379-.203-.475.282-.7136.9361-.3886 1.5019 1.9466 3.3696-.0966-.2158 1.9473 3.3593.0172.031-.4946.2642-1.3926 1.0177C2.8987 12.176.452 14.772 0 18.9902h24c-.119-1.1108-.3686-2.099-.7461-3.0683-.7438-1.9118-1.8435-3.2928-2.7402-4.1836a12.1048 12.1048 0 0 0-2.1309-1.6875c.6594-1.122 1.312-2.2559 1.9649-3.3848.2077-.3615.1886-.7956-.0079-1.1191a1.1001 1.1001 0 0 0-.8515-.5332c-.5225-.0536-.9392.3128-1.0488.5449zm-.0391 8.461c.3944.5926.324 1.3306-.1563 1.6503-.4799.3197-1.188.0985-1.582-.4941-.3944-.5927-.324-1.3307.1563-1.6504.4727-.315 1.1812-.1086 1.582.4941zM7.207 13.5273c.4803.3197.5506 1.0577.1563 1.6504-.394.5926-1.1038.8138-1.584.4941-.48-.3197-.5503-1.0577-.1563-1.6504.4008-.6021 1.1087-.8106 1.584-.4941z","iphone":"M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701","apple":"M20.57 17.735h-1.815l-3.34-9.203h1.633l2.02 5.987c.075.231.273.9.586 2.012l.297-.997.33-1.006 2.094-6.004H24zm-5.344-.066a5.76 5.76 0 0 1-1.55.207c-1.23 0-1.84-.693-1.84-2.087V9.646h-1.063V8.532h1.121V7.081l1.476-.602v2.062h1.707v1.113H13.38v5.805c0 .446.074.75.214.932.14.182.396.264.75.264.207 0 .495-.041.883-.115zm-7.29-5.343c.017 1.764 1.55 2.358 1.567 2.366-.017.042-.248.842-.808 1.658-.487.71-.99 1.418-1.79 1.435-.783.016-1.03-.462-1.93-.462-.89 0-1.17.445-1.913.478-.758.025-1.344-.775-1.838-1.484-.998-1.451-1.765-4.098-.734-5.88.51-.89 1.426-1.451 2.416-1.46.75-.016 1.468.512 1.93.512.461 0 1.327-.627 2.234-.536.38.016 1.452.157 2.136 1.154-.058.033-1.278.743-1.27 2.219M6.468 7.988c.404-.495.685-1.18.61-1.864-.585.025-1.294.388-1.723.883-.38.437-.71 1.138-.619 1.806.652.05 1.328-.338 1.732-.825Z","hitachi":"M17.787 11.41h-1.026a.852.852 0 00-.052-.284.714.714 0 00-.459-.427 1.417 1.417 0 00-.913.019.89.89 0 00-.535.542 2.318 2.318 0 00-.04 1.425.88.88 0 00.535.584 1.492 1.492 0 00.977.027.705.705 0 00.428-.384.976.976 0 00.08-.396h1.031a2.198 2.198 0 01-.049.351c-.09.365-.346.672-.684.814a3.254 3.254 0 01-2.251.104c-.477-.15-.89-.493-1.054-.96a2.375 2.375 0 01-.133-.788c0-.388.068-.764.254-1.077.192-.321.486-.569.842-.701a3.062 3.062 0 012.318.063 1.2 1.2 0 01.698.853c.017.076.028.156.033.235zm-3.979 2.436H12.72l-.32-.793h-1.834c-.001.001-.315.794-.319.793h-1.09l1.727-3.693c0 .002 1.199 0 1.199 0l1.725 3.693zm5.483.001h-.977s.005-3.693 0-3.693h.977v1.477h1.976c0 .005-.002-1.478 0-1.477h.979s.003 3.686 0 3.693h-.979v-1.626c0 .005-1.976 0-1.976 0 .002.007 0 1.624 0 1.626zm-18.312 0H0s.005-3.693 0-3.693h.979s-.002 1.487 0 1.477h1.976c0 .005-.004-1.478 0-1.477h.978s.004 3.686 0 3.693h-.978v-1.626c0 .005-1.976 0-1.976 0 0 .007-.002 1.625 0 1.626zm7.531-.001h-.977v-3.065H6.036s.002-.626 0-.627c.002.001 3.971 0 3.971 0v.627H8.51v3.065zm-3.801-3.692h.977v3.692h-.977v-3.692zm18.312 0H24v3.692h-.979v-3.692zm-11.537.627l-.681 1.68h1.361l-.68-1.68z"};
  function paintDeviceLogo(mark,key,fallback,lazy=true){
    if(!mark)return;
    mark.replaceChildren();
    mark.classList.remove('pv-brand-logo');
    const url=tvBrandLogos[key],path=localBrandPaths[key];
    if(!url&&!path){mark.textContent=fallback||'📺';return;}
    mark.classList.add('pv-brand-logo');
    const label=document.createElement('span');label.className='pv-logo-fallback';
    label.textContent=brandDefinitions[key]?.[0]||({'fire-tv':'Fire TV','android-tv':'Google TV','android-phone':'Android',iphone:'Apple',apple:'Apple TV',vidaa:'VIDAA',tivo:'TiVo'})[key]||fallback;
    mark.append(label);
    if(path){
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),shape=document.createElementNS(ns,'path');
      svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
      shape.setAttribute('d',path);shape.setAttribute('fill',({samsung:'#1428a0',lg:'#a50034',roku:'#662d91',toshiba:'#e60012',sharp:'#e60012',panasonic:'#004b9b',xiaomi:'#ff6900',shield:'#527d00','android-phone':'#127d55','android-tv':'#2673e8'})[key]||'#171b22');
      svg.append(shape);mark.replaceChildren(svg);return;
    }
    const img=document.createElement('img');img.alt='';img.decoding='async';img.loading='eager';img.referrerPolicy='no-referrer';img.className='pv-brand-image';
    img.addEventListener('load',()=>{img.classList.add('pv-logo-loaded');label.hidden=true;},{once:true});
    img.addEventListener('error',()=>{
      if(url.startsWith('https://upload.wikimedia.org/')&&!img.dataset.retried){
        img.dataset.retried='1';img.src='https://commons.wikimedia.org/wiki/Special:FilePath/'+url.split('/').pop();return;
      }
      img.remove();label.hidden=false;
    });
    mark.append(img);img.src=url;
  }
  const osNames={android:'Android / Google TV',fire:'Fire OS',roku:'Roku TV',vidaa:'VIDAA',tivo:'TiVo OS',titan:'Titan OS',webos:'webOS',tizen:'Tizen',vizio:'Vizio OS / SmartCast',xumo:'Xumo TV',vega:'Vega OS',other:'Other / not sure'};
  function installBrandGuides(){
    const templates={...steps};
    const unavailable=(brand,os)=>({
      name:brand+' · '+osNames[os],icon:'📺',badge:osNames[os]+' · NO APK',
      summary:'No public Zorvi native installer is available for this operating system.',
      notice:'Do not install an Android APK unless the TV is confirmed to run a compatible Android-based system.',
      lines:os==='other'?['Check Settings → About, System or Support for the TV model and operating system.','Choose the matching operating system above the instructions once identified.','If your TV has a compatible web browser, enter zorvi.live/tv. Otherwise connect a supported Android TV or Fire OS streaming device via HDMI.']:['Your '+brand+' TV uses '+osNames[os]+', not the Android APK runtime.','A platform-specific build or manufacturer approval is still required.','No compatible installer is ready for this model; do not download an incompatible package.'],
      help:'Check the model and operating system in the TV manual. Do not force incompatible packages.',
      url:null,external:false
    });
    const previewOS={roku:'roku',tizen:'samsung',webos:'lg',vidaa:'vidaa',tivo:'tivo',titan:'titan',vizio:'vizio'};
    for(const [key,[brand,systems]] of Object.entries(brandDefinitions)){
      const choices=systems.map(os=>[osNames[os],key+'--'+os]);
      if(systems.includes('fire'))choices.splice(choices.length-1,0,['Vega OS',key+'--vega']);
      const name=brand+(key==='shield'?' TV':' Smart TV');
      steps[key]={name,icon:'📺',badge:'CHOOSE TV SYSTEM',summary:'Get the installation steps for your '+brand+' model without leaving this guide.',notice:'Confirm the operating system before downloading. Models and regions can differ.',lines:['On your '+brand+' remote, press Home and open Settings → About, System, Device Preferences or Support.','Look for the operating system name on the home screen or in the TV manual. Select it below to display the correct steps.'],help:'Use the model number on the back of the TV if you cannot identify the system. No universal installer exists for every TV model.',url:null,external:false,choices,brandKey:key};
      for(const [,target] of choices){
        const os=target.split('--')[1];
        let template=os==='android'?templates['android-tv']:os==='fire'?templates['fire-tv']:null;
        if(!template&&nativeTestDownloadsEnabled&&previewOS[os]){
          // Only use a developer package for the actual manufacturer / platform it was built for.
          if(os==='roku'||(os==='tizen'&&key==='samsung')||(os==='webos'&&key==='lg'))template=templates[previewOS[os]];
        }
        const detail=template?{...template,lines:[...template.lines]}:unavailable(brand,os);
        if(os==='android')Object.assign(detail,improveAndroidGuide(detail,brand));
        if(os==='fire')Object.assign(detail,improveFireGuide(detail,brand));
        if(os==='tizen'){
          detail.resources=[installerLinks.samsung];
          if(!template){detail.notice='Apps2Samsung can install compatible signed Tizen packages, but Zorvi has no approved public Tizen package. Do not use an APK.';detail.lines=['For a future compatible Zorvi WGT release, obtain Apps2Samsung from its official project website.','Follow its instructions to enable Samsung developer access on your TV and connect the phone or computer on the same trusted network.','Use the installer’s Samsung certificate sign-in flow and Custom WGT/TPK option with a supported package. Do not use root or bypass signing.','Zorvi’s unsigned development WGT is not a public installation package. Until a compatible release is available, use the TV website if supported.'];detail.help='The Apps2Samsung link is reference information only; Zorvi’s unsigned WGT remains developer testing only.';}
        }
        if(os==='webos'){
          detail.resources=[installerLinks.lg,installerLinks.lgHelp];
          if(!template){detail.notice='Aphanes can install compatible webOS IPK files in Developer Mode; no public Zorvi IPK is available. Do not use an APK.';detail.lines=['For a future compatible Zorvi IPK, install LG Developer Mode from the TV’s app store and sign in with your LG developer account. Enable Developer Mode and restart when prompted.','Install webOS Dev Mode Manager (Aphanes) from its official project on your Android phone. Connect the phone and TV to the same trusted Wi-Fi.','Enable Key Server in the TV Developer Mode app and use the TV IP and passphrase to pair Aphanes.','Use its local IPK installation option only when a compatible Zorvi release is available. The development IPK is not a public installer. Developer Mode may expire.'];detail.help='The developer tool is reference information, not a public Zorvi download.';}
        }
        if(os==='roku'){detail.resources=[installerLinks.roku];if(!template){detail.notice='Roku’s Developer Application Installer can sideload test ZIP files, but no public Zorvi Roku channel is available.';detail.lines=['Roku cannot install Android APKs. An independent Android installer cannot change that.','Developers can use Roku’s official Developer Mode and local web installer to test compatible channel ZIPs on their own devices.','No public Zorvi channel is ready for regular viewers. Use a compatible Android TV or Fire OS streaming device instead.'];}}
        if(os==='vega')detail.resources=[installerLinks.fireHelp];
        steps[target]={...detail,name:brand+' · '+osNames[os],choices,brandKey:key,selectedOS:target};
      }
      if(choices.length===1)steps[key]={...steps[choices[0][1]],brandKey:key};
    }
    // Preserve saved links from previous guides.
    for(const os of ['android','fire','roku','vidaa','tivo','webos','vega','other'])steps['jvc-'+os]=steps['jvc--'+os]||steps.jvc;
  }
  if(brandGuideEnabled)installBrandGuides();
  // New installation paths are staging-only until reviewed.
  if(deviceGuidePreview){
    const runtime='https://zorvi.onrender.com/tv-apps/vidaa/';
    const vidaaTest={
      badge:'VIDAA · DEVKIT TEST',summary:'Install the dedicated Zorvi TV application through an authorized VIDAA DevKit. The TV loads the app runtime, not the normal Zorvi website.',
      notice:'Developer test only. Requires a compatible VIDAA TV and manufacturer-authorized DevKit access. The app is not certified for public distribution; remote, account pairing and full playback still require hardware testing.',
      lines:['Confirm your television runs VIDAA, not Android TV or Roku.','On a supported test device, obtain VIDAA DevKit access through your VIDAA testing contact. Complete any device authorization requested by the platform; do not bypass it.','Open DevKit → App Manager. Set App Name to Zorvi, App URL to the dedicated application address below, and choose 1080p if supported.','Select Install, then launch the registered Zorvi app from the TV. Check remote navigation, account pairing and the included video test.','If DevKit or the required authorization is unavailable, this test installation cannot proceed. Public installation requires VIDAA certification.'],
      help:'VIDAA hosted apps download their runtime files from the registered URL. A source ZIP, Android APK or browser shortcut is not an installable VIDAA package.',
      url:null,external:false,installAddress:runtime,resources:[['VIDAA DevKit PC App Manager (authorized testers)','https://partner-doc.vidaa.com/vdocs/more/devkitweb.html'],['DevKit installation walkthrough','https://www.blackboxqa.ca/hisense-installation']]
    };
    const future={
      vega:{badge:'VEGA OS · VPKG BUILD REQUIRED',summary:'Vega OS uses a compiled VPKG application, not an Android APK.',notice:'No compiled Zorvi VPKG is available. Amazon developer authorization and a compatible SDK build are required.',lines:['Confirm the TV runs Vega OS.','Once a Zorvi VPKG has been compiled and validated, use Amazon Vega CLI and authorized Developer Mode to install the VPKG from a computer on the same network.','Public distribution requires the appropriate Amazon Appstore release.'],help:'Do not use the Fire OS APK or an SDK project ZIP as a Vega installer.',url:null,external:false,resources:[['Amazon Vega SDK setup','https://developer.amazon.com/docs/vega/latest/setup-overview'],['Amazon Vega app installation','https://developer.amazon.com/docs/vega/latest/run-apps']]},
      apple:{badge:'APPLE TV · SIGNED BUILD REQUIRED',summary:'Apple TV requires a signed tvOS app or a TestFlight beta.',notice:'No signed Zorvi tvOS package or TestFlight invitation exists yet.',lines:['For a public beta, install TestFlight from the Apple TV App Store after Zorvi has issued a valid invitation.','For registered development devices, a signed tvOS package can be installed using Apple Configurator or Xcode-supported distribution.','An unsigned IPA, Android APK or Xcode project ZIP cannot be installed on a normal Apple TV.'],help:'Zorvi must build, sign and provision the app before any installation link is offered.',url:null,external:false,resources:[['Apple registered-device distribution','https://developer.apple.com/documentation/Xcode/distributing-your-app-to-registered-devices'],['Apple TestFlight','https://testflight.apple.com/']]},
      vizio:{badge:'VIZIO · PARTNER RELEASE REQUIRED',summary:'Vizio applications require platform onboarding and release.',notice:'No compatible Vizio app installer has been produced or approved.',lines:['Confirm the TV runs Vizio OS or SmartCast.','The publisher must onboard the app with Vizio and complete platform testing.','After publication, install or open Zorvi using the TV app catalogue.'],help:'No generic consumer APK or ZIP installer is verified for this platform.',url:null,external:false,resources:[['Vizio content partner program','https://www.vizio.com/en/content-partners']]},
      titan:{badge:'TITAN OS · DEVVIEW / PARTNER RELEASE',summary:'Titan OS supports approved app testing through DevView.',notice:'A dedicated Zorvi Titan OS test build and partner authorization are still required.',lines:['Confirm the television runs Titan OS.','Authorized app developers use DevView and the Titan OS partner portal to test the app.','Once a compatible Zorvi release has been certified, install from the TV app catalogue.'],help:'Do not install an APK on Titan OS or register an unverified URL as a finished app.',url:null,external:false,resources:[['Titan OS DevView','https://partners.titanos.tv/appstore/devview_new'],['Titan OS partner portal','https://www.titanos.tv/partner-portal']]},
      tivo:{badge:'TIVO OS · PARTNER RELEASE REQUIRED',summary:'TiVo OS TV applications require platform distribution.',notice:'No installable Zorvi TiVo OS package exists yet.',lines:['Confirm the TV runs TiVo OS, not Android TV.','Complete the TiVo app integration and distribution process before releasing a Zorvi installer.','Install from the platform app catalogue after approval.'],help:'Do not install an Android APK on a TiVo OS television.',url:null,external:false,resources:[['TiVo developer documentation','https://developers.tivo.com/']]},
      xumo:{badge:'XUMO · PARTNER RELEASE REQUIRED',summary:'Xumo TV applications require the supported partner onboarding process.',notice:'No installable Zorvi Xumo package exists yet.',lines:['Confirm the TV runs Xumo OS.','The publisher must complete Xumo application integration and certification.','Use the TV app catalogue after the compatible app is released.'],help:'A source ZIP or Android APK is not a Xumo installer.',url:null,external:false,resources:[['Xumo distribution onboarding','https://docs.developer.comcast.com/docs/onboarding-process']]}
    };
    const overrides={vidaa:vidaaTest,...future};
    for(const [key,guide] of Object.entries(steps)){
      const os=key.includes('--')?key.split('--')[1]:key;
      if(overrides[os])steps[key]={...guide,...overrides[os]};
    }
    for(const [key,guide] of Object.entries(overrides))if(!steps[key])steps[key]={name:key,icon:'📺',...guide};
    // The unknown-brand path must also reach the actual compatible installer.
    const systems=[['Android / Google TV','android-tv'],['Fire OS','fire-tv'],['Samsung Tizen','samsung--tizen'],['LG webOS','lg--webos'],['Roku OS','roku--roku'],['VIDAA','vidaa'],['Vega OS','vega'],['Titan OS','titan'],['TiVo OS','tivo'],['Xumo OS','xumo'],['Vizio OS','vizio--vizio'],['Apple TV','apple']];
    steps['smart-tv']={...steps['smart-tv'],name:'Other TV brand',summary:'Identify your television operating system to get the matching app installer.',notice:'Only use the installer that matches your TV operating system.',lines:['Open Settings → About or Support and identify the operating system.','Select the matching system below to see the actual available package or its supported installation method.'],choices:systems,url:null,external:false};
  }
  // Package-first consumer guides. SDK setup belongs in internal engineering docs.
  if(brandGuideEnabled){
    const alternativeLinks={
      rokuBeta:['Roku beta access-code distribution','https://developer.roku.com/dev/docs/channel-publishing-guide'],
      lgDesktop:['webOS Dev Manager (Windows / macOS / Linux)','https://github.com/webosbrew/dev-manager-desktop/releases/latest'],
      apple:['Sideloadly (Apple TV IPA installer)','https://sideloadly.io/'],
      appleBeta:['TestFlight','https://testflight.apple.com/'],
      amazonCloud:['Amazon Cloud App Program','https://developer.amazon.com/docs/cloud-app-program/amazon-cap'],
      philipsUsb:['Philips official Android TV USB installation instructions','https://tv-sound-monitors.philips.com/s/article/How-to-install-a-third-party-app-APK-on-a-Philips-Android-TV-2015-and-newer-1720105991912?language=en_US']
    };
    for(const [key,data] of Object.entries(steps)){
      const os=key.includes('--')?key.split('--')[1]:key.startsWith('jvc-')?key.slice(4):key;
      if(data.url&&/\.zip$/i.test(data.url)&&/roku/i.test(data.url)){
        steps[key]={...data,resources:[installerLinks.roku,alternativeLinks.rokuBeta],help:data.help+' Roku also supports beta access codes without manual ZIP installation; no Zorvi beta code has been issued yet.'};
      }else if(data.url&&/\.ipk$/i.test(data.url)){
        steps[key]={...data,lines:[...data.lines,'Computer alternative: download webOS Dev Manager from the link below, pair the TV using its Developer Mode address and passphrase, then install the downloaded IPK. No LG SDK is needed.'],resources:[...(data.resources||[]),alternativeLinks.lgDesktop]};
      }else if(data.url&&/\.wgt$/i.test(data.url)){
        steps[key]={...data,lines:[...data.lines,'On a computer, Apps2Samsung also supports custom WGT installation. Its own-source feature can accept a direct WGT link; use the official Zorvi WGT download address only. Signing and TV authorization are still required.']};
      }else if(key==='philips--android'){
        steps[key]={...data,lines:[...data.lines,'USB alternative on supported Philips Android TVs: copy the APK to a USB drive, connect it to the TV, and open it using a compatible file explorer. Allow that installer if prompted.'],resources:[...(data.resources||[]),alternativeLinks.philipsUsb]};
      }else if(os==='vidaa'){
        steps[key]={...data,badge:'VIDAA · STORE RELEASE REQUIRED',summary:'Zorvi’s VIDAA app is awaiting a supported customer installation route.',notice:'VIDAA uses its own app store. There is no verified universal file installer for ordinary VIDAA users.',lines:['Confirm your TV runs VIDAA. Models using Google TV, Android TV or Roku can use their respective Zorvi download.','Zorvi must complete VIDAA publication before customers can install it from the TV app store.'],help:'No Android APK or source ZIP is suitable for VIDAA. The internal hosted test app is not a consumer download.',url:null,installAddress:null,external:false,resources:[]};
      }else if(os==='apple'){
        steps[key]={...data,badge:'APPLE TV · IPA NOT YET AVAILABLE',summary:'A compatible tvOS IPA can be installed using a supported signing installer, or distributed through TestFlight.',notice:'Zorvi has not yet produced a tvOS IPA or TestFlight release.',lines:['For a future compatible IPA, Sideloadly supports Apple TV pairing and signing from a computer. Follow its supported pairing flow using your own Apple account.','Alternatively install through TestFlight when a Zorvi invitation is available.'],help:'No unsigned source archive or Android APK can be installed as a tvOS app. Signing, device compatibility and expiry rules apply.',url:null,external:false,resources:[alternativeLinks.apple,alternativeLinks.appleBeta]};
      }else if(os==='vega'){
        steps[key]={...data,badge:'VEGA OS · APP RELEASE REQUIRED',summary:'Amazon offers an Appstore route for Vega apps and eligible Fire OS cloud apps.',notice:'No compatible Zorvi VPKG or approved cloud-app release is currently available.',lines:['Confirm the TV runs Vega OS rather than Fire OS.','Zorvi must publish a compatible Vega application or qualify for Amazon’s Cloud App Program. Ordinary viewers would then install the app from Amazon Appstore.'],help:'Do not download the Fire OS APK onto Vega OS. No verified Downloader-style VPKG installer is available.',url:null,external:false,resources:[alternativeLinks.amazonCloud]};
      }
    }
  }
  if(brandGuideEnabled){
    const grid=document.getElementById('pvDevices'),other=grid?.querySelector('[data-device="smart-tv"]');
    for(const [key,[brand]] of Object.entries(brandDefinitions)){
      let b=grid?.querySelector('[data-device="'+key+'"]');
      if(!b&&other){b=other.cloneNode(true);b.dataset.device=key;other.before(b);}
      if(b){b.querySelector('strong').textContent=brand+(key==='shield'?' TV':'');b.querySelector('small').textContent=key==='samsung'?'WGT · test install':key==='lg'?'IPK · test install':key==='roku'?'ZIP · test install':key==='shield'?'Android APK':'Installation guide';}
    }
    for(const key of ['apple','vega','vidaa','titan','tivo','xumo']){
      if(!steps[key]||!other||grid.querySelector('[data-device="'+key+'"]'))continue;
      const b=other.cloneNode(true);b.dataset.device=key;b.querySelector('strong').textContent=steps[key].name;b.querySelector('small').textContent='Platform guide';other.before(b);
    }
    if(other){other.querySelector('strong').textContent='Other TV brand';other.querySelector('small').textContent='Find your operating system';}
  }
  // Keep TV brands separate while grouping phones and computers into their own tabs.
  let deviceGroup='tv';
  const deviceGroups={tv:['fire-tv','android-tv',...Object.keys(brandDefinitions),'smart-tv'],mobile:['android-phone','iphone'],other:['computer','apple','vega','vidaa','titan','tivo','xumo']};
  const buttons = [...document.querySelectorAll('[data-device]')];
  if(brandGuideEnabled)buttons.forEach(b=>{const mark=b.querySelector('.pv-device-icon');if(tvBrandLogos[b.dataset.device]){b.classList.add('pv-has-brand-logo');paintDeviceLogo(mark,b.dataset.device,mark?.textContent);}});
  function applyDeviceGroup(group){
    deviceGroup=group;
    if(!brandGuideEnabled)return;
    buttons.forEach(button=>button.hidden=!deviceGroups[group].includes(button.dataset.device));
    document.querySelectorAll('[data-device-group]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.deviceGroup===group)));
  }
  function groupFor(key){return Object.keys(deviceGroups).find(group=>deviceGroups[group].includes(key))||'other';}
  if(brandGuideEnabled){
    const grid=document.getElementById('pvDevices');
    const picker=document.createElement('div');picker.className='pv-device-tabs';picker.setAttribute('role','group');picker.setAttribute('aria-label','Device categories');
    for(const [id,label] of [['tv','TV brands & devices'],['mobile','Phones & tablets'],['other','More devices']]){
      const tab=document.createElement('button');tab.type='button';tab.dataset.deviceGroup=id;tab.textContent=label;
      tab.addEventListener('click',()=>{const current=buttons.find(button=>button.getAttribute('aria-pressed')==='true');if(current&&groupFor(current.dataset.device)===id){applyDeviceGroup(id);return;}const key=deviceGroups[id][0];draw(key);try{history.replaceState(history.state,'','#'+encodeURIComponent(key));}catch(_){}});picker.append(tab);
    }
    grid.before(picker);
    try{
      const style=localStorage.getItem('zorvi:browse-style:v1');
      document.documentElement.dataset.pvLook=['zorvi','netflix','prime'].includes(style)?style:'zorvi';
    }catch(_){document.documentElement.dataset.pvLook='zorvi';}
    const shortcuts={'fire-tv':'Install with Downloader','android-tv':'Download APK'};
    buttons.forEach(button=>{const desc=button.querySelector('.pv-device-copy small');if(desc&&shortcuts[button.dataset.device])desc.textContent=shortcuts[button.dataset.device];});
    applyDeviceGroup('tv');
  }
  const $ = id => document.getElementById(id);
  const item = tag => document.createElement(tag);
  const options = Object.keys(steps);
  const oldGuideAliases = {
    fireos:'fire-tv',fire:'fire-tv',android:'android-tv',mobile:'android-phone',
    firetablet:'android-phone',box:'android-tv',chromebook:'computer',
    samsung:'smart-tv',lg:'smart-tv',roku:deviceGuidePreview?'roku':'smart-tv',shield:deviceGuidePreview?'shield':'android-tv',apple:'smart-tv',
    vega:'smart-tv',jvc:'smart-tv',other:'smart-tv'
  };
  const hasStep=key=>Object.prototype.hasOwnProperty.call(steps,key);
  const normalizeKey = key => hasStep(key) ? key : (Object.prototype.hasOwnProperty.call(oldGuideAliases,key) ? oldGuideAliases[key] : null);
  function recommended() {
    const ua = navigator.userAgent || '';
    if(brandGuideEnabled&&/Vega[\s-]*OS|\bAFTCR001\b/i.test(ua))return 'vega';
    if(brandGuideEnabled){for(const [key,pattern] of [['jvc',/\bJVC\b/i],['sony',/BRAVIA|\bSony\b/i],['hisense',/Hisense/i],['tcl',/\bTCL\b/i],['philips',/Philips/i],['toshiba',/Toshiba/i],['sharp',/Sharp/i],['panasonic',/Panasonic/i],['insignia',/Insignia/i],['vizio',/Vizio/i],['lg',/webOS|web0S|NetCast/i],['samsung',/Tizen/i]])if(pattern.test(ua))return key;}
    if (brandGuideEnabled && /Vega OS/i.test(ua)) return 'vega';
    if (/(?:\bAFT[A-Z0-9]+\b|Fire TV|Silk\/|ZorviTV\/)/i.test(ua)) return 'fire-tv';
    if (brandGuideEnabled && /Roku/i.test(ua)) return 'roku';
    if (brandGuideEnabled && /SHIELD Android TV|NVIDIA SHIELD/i.test(ua)) return 'shield';
    if (deviceGuidePreview) {
      if (/Tizen/i.test(ua)) return 'samsung';
      if (/webOS|web0S|NetCast/i.test(ua)) return 'lg';
      if (/VIDAA/i.test(ua)) return 'vidaa';
      if (/Vega OS/i.test(ua)) return 'vega';
      if (/Vizio/i.test(ua)) return 'vizio';
      if (/Titan OS/i.test(ua)) return 'titan';
      if (/TiVo OS/i.test(ua)) return 'tivo';
    }
    if(brandGuideEnabled){if(/VIDAA/i.test(ua))return 'vidaa';if(/Titan OS/i.test(ua))return 'titan';if(/TiVo OS/i.test(ua))return 'tivo';if(/Xumo/i.test(ua))return 'xumo';if(/AppleTV|Apple TV|tvOS/i.test(ua))return 'apple';}
    if (/Tizen|webOS|NetCast|Roku|VIDAA/i.test(ua)) return 'smart-tv';
    if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iphone';
    if (/Android[\s-]*TV|Google[\s-]*TV|SHIELD Android TV|\bAFT[A-Z0-9]+\b/i.test(ua)) return 'android-tv';
    if (/Android/i.test(ua)) return 'android-phone';
    return 'computer';
  }
  function draw(key, userAction = false) {
    const selected = hasStep(key) ? key : recommended();
    const data = steps[selected];
    const selectedBrand=data.brandKey||selected;
    if(brandGuideEnabled)applyDeviceGroup(groupFor(selectedBrand));
    buttons.forEach(button => button.setAttribute('aria-pressed',String(button.dataset.device === selectedBrand)));
    paintDeviceLogo($('pvGuideIcon'),selectedBrand,data.icon,false);
    $('pvDeviceName').textContent = data.name;
    $('pvGuideBadge').textContent = nativeTestDownloadsEnabled&&data.installer?'TEST APP · PHONE INSTALL':data.badge;
    $('pvGuideSummary').textContent = data.summary;
    $('pvGuideNotice').textContent = data.notice;
    $('pvCodePanel').hidden = !data.code;
    const codeHint=$('pvCodePanel').querySelector('small');if(codeHint)codeHint.textContent='Enter this inside Downloader by AFTVnews, not your TV search or web browser.';
    $('pvTroubleText').textContent = data.help;
    $('pvTroubleshoot').open = false;
    $('pvCopyFeedback').textContent = '';
    const ol = $('pvGuideSteps');
    ol.replaceChildren();
    data.lines.forEach(line => { const li = item('li'); li.textContent=line; ol.append(li); });
    const action = $('pvGuideAction');
    const actionRow=action.parentNode;
    const directFile=!!data.url&&(/\.(apk|wgt|ipk|zip)(?:$|\?)/i.test(data.url));
    const fileName=data.fileName||(directFile?data.url.split('/').pop().split('?')[0]:'');
    actionRow.classList.toggle('pv-file-first',directFile);
    if(directFile){$('pvGuideNotice').after(actionRow);action.setAttribute('download',fileName);}
    else{ol.after(actionRow);action.removeAttribute('download');}
    action.hidden = !data.url;
    if(data.url){action.textContent = data.action + (directFile?'':' ↗');action.href = data.url;}
    else {action.textContent='';action.removeAttribute('href');}
    if (data.external) {
      action.target = '_blank'; action.rel = 'noopener noreferrer';
    } else { action.target = '_self'; action.removeAttribute('rel'); }
    let choices=$('pvGuideChoices');
    if(brandGuideEnabled&&data.choices){
      if(!choices){choices=item('div');choices.id='pvGuideChoices';choices.className='pv-jvc-choices';choices.setAttribute('role','group');choices.setAttribute('aria-label','Choose your TV operating system');ol.before(choices);}
      choices.replaceChildren();
      for(const [label,target] of data.choices){const b=item('button');b.type='button';b.className='pv-secondary';b.textContent=label;b.setAttribute('aria-pressed',String(data.selectedOS===target));b.addEventListener('click',()=>draw(target,true));choices.append(b);}
    }else if(choices)choices.remove();
    let installAddress=$('pvInstallAddress');
    if(data.installAddress){
      if(!installAddress){installAddress=item('div');installAddress.id='pvInstallAddress';installAddress.className='pv-installer-resources';action.parentNode.after(installAddress);}
      installAddress.replaceChildren();
      const label=item('strong');label.textContent='App URL for VIDAA DevKit';installAddress.append(label);
      const value=item('code');value.textContent=data.installAddress;installAddress.append(value);
      const copy=item('button');copy.type='button';copy.className='pv-secondary';copy.textContent='Copy app URL';
      copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(data.installAddress);$('pvCopyFeedback').textContent='App URL copied.';}catch(_){$('pvCopyFeedback').textContent='Copy the app URL above manually.';}});installAddress.append(copy);
    }else if(installAddress)installAddress.remove();
    let resources=$('pvInstallerResources');
    if(data.resources?.length){
      if(!resources){resources=item('div');resources.id='pvInstallerResources';resources.className='pv-installer-resources';action.parentNode.after(resources);}
      resources.replaceChildren();
      const title=item('strong');title.textContent='Installer information and official instructions';resources.append(title);
      for(const [label,url] of data.resources){const link=item('a');link.textContent=label;link.href=url;link.target='_blank';link.rel='noopener noreferrer';resources.append(link);}
      const note=item('small');note.textContent='Use the matching package and trusted installer for your TV. Developer builds are optional tests, not certified store releases.';resources.append(note);
    }else if(resources)resources.remove();
    let installer = $('pvGuideInstaller');
    if (nativeTestDownloadsEnabled && data.installer) {
      if (!installer) {
        installer = item('a');installer.id='pvGuideInstaller';installer.className='pv-secondary';
        installer.target='_blank';installer.rel='noopener noreferrer';action.after(installer);
      }
      installer.hidden=false;installer.textContent=data.installer[0];installer.href=data.installer[1];
    } else if(installer) { installer.remove(); }
    if (userAction) {
      try{history.replaceState(history.state,'','#'+encodeURIComponent(selected));}catch(_){/* embedded TV browsers may reject history updates */}
      if(brandGuideEnabled){$('pvGuide').setAttribute('tabindex','-1');$('pvGuide').focus({preventScroll:true});}
      $('pvGuide').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block:'start'});
    }
  }
  buttons.forEach(b => b.addEventListener('click',()=>draw(b.dataset.device,true)));
  function readHash(){try{return decodeURIComponent(location.hash.replace(/^#/,''));}catch(_){return '';}}
  draw(normalizeKey(readHash()) || (deviceGuidePreview&&['computer','android-phone','iphone'].includes(recommended())?'fire-tv':recommended()));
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