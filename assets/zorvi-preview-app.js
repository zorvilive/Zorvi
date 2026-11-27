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
  const jvcGuideEnabled=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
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
    steps.roku.summary='Install the standalone Roku developer channel from a phone, if its browser supports the local installer.';
    steps.roku.lines[0]='On your phone, download the Zorvi Roku Developer Preview ZIP below. Keep it as a ZIP; do not unzip it.';
    steps.roku.lines[3]='Connect your phone to the same Wi-Fi as the Roku. In its web browser, enter the exact local Roku IP/URL displayed in Developer Settings. Phone browser compatibility is not yet verified.';
    steps.roku.help='Developer Mode is for testing and supports one sideloaded app at a time. If your phone browser cannot upload the ZIP, wait for an official beta or store release. Never forward the Roku developer port to the internet.';
    steps.roku.notice='DEVELOPER TEST ONLY. No official beta/store release yet. Only authorized native-compatible streams can play; most catalog titles are not yet playable.';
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
  // Brand guide data is shared, but native developer packages stay staging-only.
  const brandGuideEnabled=jvcGuideEnabled;
  const brandDefinitions={
    jvc:['JVC',['android','fire','roku','vidaa','tivo','other']],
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
    vizio:['Vizio',['vizio','android','other']],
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
  function paintDeviceLogo(mark,key,fallback,lazy=true){
    if(!mark)return;
    mark.replaceChildren();
    mark.classList.remove('pv-brand-logo');
    const url=tvBrandLogos[key];
    if(!url){mark.textContent=fallback||'📺';return;}
    mark.classList.add('pv-brand-logo');
    const label=document.createElement('span');label.className='pv-logo-fallback';
    label.textContent=brandDefinitions[key]?.[0]||({'fire-tv':'Fire TV','android-tv':'Google TV','android-phone':'Android',iphone:'Apple',apple:'Apple TV',vidaa:'VIDAA',tivo:'TiVo'})[key]||fallback;
    const img=document.createElement('img');img.alt='';img.decoding='async';img.loading=lazy?'lazy':'eager';img.referrerPolicy='no-referrer';img.hidden=true;
    img.addEventListener('load',()=>{img.hidden=false;label.hidden=true;},{once:true});
    img.addEventListener('error',()=>{
      // Commons file renames can invalidate the original upload hash. Use the
      // canonical file resolver once, then leave a readable text fallback.
      if(url.startsWith('https://upload.wikimedia.org/')&&!img.dataset.retried){
        img.dataset.retried='1';img.src='https://commons.wikimedia.org/wiki/Special:FilePath/'+url.split('/').pop();return;
      }
      img.hidden=true;label.hidden=false;
    });
    mark.append(label,img);img.src=url;
  }
  const osNames={android:'Android / Google TV',fire:'Fire OS',roku:'Roku TV',vidaa:'VIDAA',tivo:'TiVo OS',titan:'Titan OS',webos:'webOS',tizen:'Tizen',vizio:'Vizio OS / SmartCast',xumo:'Xumo TV',vega:'Vega OS',other:'Other / not sure'};
  function installBrandGuides(){
    const templates={...steps};
    const unavailable=(brand,os)=>({
      name:brand+' · '+osNames[os],icon:'📺',badge:osNames[os]+' · NO APK',
      summary:'No public Zorvi native installer is available for this operating system.',
      notice:'Do not install an Android APK unless the TV is confirmed to run a compatible Android-based system.',
      lines:os==='other'?['Check Settings → About, System or Support for the TV model and operating system.','Choose the matching operating system above the instructions once identified.','If your TV has a compatible web browser, enter zorvi.live/tv. Otherwise connect a supported Android TV or Fire OS streaming device via HDMI.']:['Your '+brand+' TV uses '+osNames[os]+', not the Android APK runtime.','If your TV has a compatible browser, enter zorvi.live/tv. This is website access, not a native app installation.','If the browser is unavailable or playback fails, connect a compatible Android TV or Fire OS device using HDMI.'],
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
        if(!template&&deviceGuidePreview&&previewOS[os]){
          // Only use a developer package for the actual manufacturer / platform it was built for.
          if(os==='roku'||(os==='tizen'&&key==='samsung')||(os==='webos'&&key==='lg'))template=templates[previewOS[os]];
        }
        const detail=template?{...template,lines:[...template.lines]}:unavailable(brand,os);
        if(os==='android'){
          detail.lines=['Confirm your '+brand+' TV uses Android TV or Google TV. Open Settings → About or System → About.','Install Downloader from the TV app store if available, open it and enter code 6361974. Alternatively download the official Zorvi APK below on your phone and transfer it to your TV with a trusted file-transfer app.','If prompted, allow the specific installer to install unknown apps in Settings. Open the APK, choose Install, then Open.','Sign in to Zorvi and test the remote and playback. If installation fails, report the exact model and OS version.'];
          detail.code=true;detail.url=DOWNLOAD;detail.action='Download official TV APK';detail.external=true;
        }
        if(os==='fire'){detail.url=DOWNLOAD;detail.action='Download official TV APK (phone transfer alternative)';detail.external=true;}
        steps[target]={...detail,name:brand+' · '+osNames[os],choices,brandKey:key,selectedOS:target};
      }
      if(choices.length===1)steps[key]={...steps[choices[0][1]],brandKey:key};
    }
    // Preserve saved links from the previous JVC guide.
    for(const os of ['roku','vidaa','tivo','webos','vega'])steps['jvc-'+os]=steps['jvc--'+os]||steps.jvc;
  }
  if(brandGuideEnabled)installBrandGuides();
  if(brandGuideEnabled){
    const grid=document.getElementById('pvDevices'),other=grid?.querySelector('[data-device="smart-tv"]');
    for(const [key,[brand]] of Object.entries(brandDefinitions)){
      let b=grid?.querySelector('[data-device="'+key+'"]');
      if(!b&&other){b=other.cloneNode(true);b.dataset.device=key;other.before(b);}
      if(b){b.querySelector('strong').textContent=brand+(key==='shield'?' TV':'');b.querySelector('small').textContent='Installation guide';}
    }
    if(other){other.querySelector('strong').textContent='Other TV brand';other.querySelector('small').textContent='Find your operating system';}
  }
  // Keep TV brands separate while grouping phones and computers into their own tabs.
  let deviceGroup='tv';
  const deviceGroups={tv:['fire-tv','android-tv',...Object.keys(brandDefinitions),'smart-tv'],mobile:['android-phone','iphone'],other:['computer','apple','vega','vidaa','titan','tivo']};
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
      tab.addEventListener('click',()=>{const current=buttons.find(button=>button.getAttribute('aria-pressed')==='true');if(current&&groupFor(current.dataset.device)===id){applyDeviceGroup(id);return;}const key=deviceGroups[id][0];draw(key);history.replaceState(history.state,'','#'+encodeURIComponent(key));});picker.append(tab);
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
    if(brandGuideEnabled){for(const [key,pattern] of [['jvc',/\bJVC\b/i],['sony',/BRAVIA|\bSony\b/i],['hisense',/Hisense/i],['tcl',/\bTCL\b/i],['philips',/Philips/i],['toshiba',/Toshiba/i],['sharp',/Sharp/i],['panasonic',/Panasonic/i],['insignia',/Insignia/i],['vizio',/Vizio/i],['lg',/webOS|web0S|NetCast/i],['samsung',/Tizen/i]])if(pattern.test(ua))return key;}
    if (deviceGuidePreview && /Vega OS/i.test(ua)) return 'vega';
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
    if (/Tizen|webOS|NetCast|Roku|VIDAA/i.test(ua)) return 'smart-tv';
    if (/iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iphone';
    if (/Android TV|GoogleTV|SHIELD Android TV/i.test(ua)) return 'android-tv';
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
    $('pvGuideBadge').textContent = deviceGuidePreview&&data.installer?'TEST APP · PHONE INSTALL':data.badge;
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
    action.hidden = !data.url;
    if(data.url){action.textContent = data.action + ' ↗';action.href = data.url;}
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
    let installer = $('pvGuideInstaller');
    if (deviceGuidePreview && data.installer) {
      if (!installer) {
        installer = item('a');installer.id='pvGuideInstaller';installer.className='pv-secondary';
        installer.target='_blank';installer.rel='noopener noreferrer';action.after(installer);
      }
      installer.hidden=false;installer.textContent=data.installer[0];installer.href=data.installer[1];
    } else if(installer) { installer.remove(); }
    if (userAction) {
      history.replaceState(history.state,'','#'+encodeURIComponent(selected));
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