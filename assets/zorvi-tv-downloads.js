/* ZORVI — TV download selector. UI only: does NOT build/sign apps or install them.
   Designed for TV browsers, remote control, phones, and desktops. ES5 syntax for older Tizen/webOS engines. */
(function () {
  'use strict';
  var ua = navigator.userAgent || '';
  var wrapper = /\bZorviTV\//i.test(ua);
  function detect() {
    if (/webOS|web0S|NetCast/i.test(ua)) return 'lg';
    if (/Fire TV|\bAFT[A-Z0-9]{3,}\b|\bSilk\//i.test(ua)) return 'fire';
    if (/GoogleTV|Google TV|Android TV|Android.*\bTV\b|\bSHIELD Android TV\b/i.test(ua)) return 'android';
    if (/Tizen|SMART[- ]?TV|SamsungBrowser.*TV/i.test(ua)) return 'samsung';
    return '';
  }
  var inferred = detect();
  var samsungTvBrowser = inferred === 'samsung' && !wrapper; // Native wrapper is not the browser.

  var tvBrowser = !!inferred || /HbbTV|BRAVIA|Viera|Roku|SmartTV|Smart TV/i.test(ua);
  var data = {
    samsung: { name: 'Samsung Smart TV', ext: '.wgt', file: 'zorvi-samsung.wgt',
      description: 'Tizen TV application package',
      note: 'BETA: This WGT is UNSIGNED and has not been TV-tested. A compatible installer must sign and authorize it for your TV. Samsung Internet often refuses WGT downloads even when the file exists.' },
    lg: { name: 'LG Smart TV', ext: '.ipk', file: 'zorvi-lg.ipk',
      description: 'webOS TV application package',
      note: 'BETA: This hosted webOS IPK has not been verified on a physical LG TV. Installing it requires a compatible authorized developer or store distribution route; a browser download alone is not sufficient.' },
    android: { name: 'Android / Google TV', ext: '.apk', file: 'zorvi-android-tv.apk',
      description: 'Android TV installation package',
      note: 'BETA: Signed test-stage Android TV APK. Can be tried with a compatible sideload installer, subject to security settings. It has not been tested on a physical TV and uses a generic app icon.' },
    fire: { name: 'Amazon Fire TV', ext: '.apk', file: 'zorvi-fire-tv.apk',
      description: 'Fire TV installation package',
      note: 'BETA: Android-based Fire TV devices may be able to sideload this APK, but it has not been device-tested and is not designed for non-Android Vega OS devices. It may conflict with another app using the same package ID.' }
  };
  var keys = ['samsung','lg','android','fire'];
  var selected = inferred || '';
  var availability = {};
  var modal = document.createElement('div');
  modal.id = 'zorviTvDownloadDialog'; modal.className = 'ztd-overlay';
  modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-labelledby','ztd-title'); modal.hidden = true;
  modal.innerHTML = '<section class="ztd-panel">'
    + '<div class="ztd-top"><span class="ztd-eyebrow">ZORVI · TV APP DOWNLOADS</span><button type="button" class="ztd-close" aria-label="Close downloads">✕</button></div>'
    + '<div class="ztd-heading"><span class="ztd-icon" aria-hidden="true">Z<span>✦</span></span><div><h2 id="ztd-title">Get Zorvi for your TV</h2><p class="ztd-sub">Choose your TV system. We recommend the compatible file type.</p></div></div>'
    + '<p class="ztd-detected" role="status"></p>'
    + '<div class="ztd-choices" role="group" aria-label="Choose TV operating system"></div>'
    + '<div class="ztd-result"><div class="ztd-formatline"><span class="ztd-filetype">Select a device</span><span class="ztd-availability">Checking packages</span></div><h3 class="ztd-result-name">Choose your TV above</h3><p class="ztd-desc">We will recommend a download format for your television.</p><p class="ztd-package" aria-live="polite"></p><a class="ztd-download" aria-disabled="true" tabindex="-1">Select a TV first</a><p class="ztd-note"></p></div>'
    + '<p class="ztd-foot">BETA PACKAGES — Installation is not guaranteed. Samsung WGT requires device-specific signing. Zorvi only provides downloads; install using a compatible authorized method. Sign in using your usual Zorvi account.</p>'
    + '<div class="ztd-bottom"><button type="button" class="ztd-finish">Return to Zorvi</button></div>'
    + '</section>';
  document.body.appendChild(modal);
  // Samsung Internet on a TV rejects unsupported binary downloads. Provide a
  // package address / QR handoff rather than a download button that errors.
  // This does NOT sidestep Tizen signing or magically install a WGT.
  var samsungHandoff = document.createElement('div');
  samsungHandoff.className = 'ztd-samsung-handoff';
  samsungHandoff.hidden = true;
  samsungHandoff.innerHTML = '<div class="ztd-handoff-heading">Samsung TV browser cannot download WGT files</div>'
    + '<p>The file exists, but Samsung Internet blocks this download. Use an authorized Tizen installer instead. Your TV still needs the app signed for that device.</p>'
    + '<div class="ztd-handoff-grid">'
    + '<div class="ztd-handoff-qr"><img src="/assets/zorvi-samsung-wgt-qr.png" width="168" height="168" alt="QR code to Zorvi Samsung WGT download on a phone or computer"><span>Scan with your phone</span></div>'
    + '<div class="ztd-handoff-info"><strong>Direct Zorvi WGT file address</strong>'
    + '<p class="ztd-handoff-url" aria-label="Samsung WGT file address"></p>'
    + '<p>Does your TV installer accept a web URL? Enter the address above there. If it only accepts a local file, scan the QR code with a phone or use a computer on the same network as the TV.</p>'
    + '<p>Apps2Samsung can sign and install custom WGT packages. TV-Store can install from a configured repository after its one-time setup.</p></div></div>';
  var resultPanel = modal.querySelector('.ztd-result');
  resultPanel.insertBefore(samsungHandoff, modal.querySelector('.ztd-note'));

  var trigger = document.getElementById('tvShortcutOpen');
  var desktopTrigger = null;
  if (!trigger) {
    var header = document.querySelector('.topbar .header-actions');
    if (header) {
      desktopTrigger = document.createElement('button');
      desktopTrigger.type='button'; desktopTrigger.className='ztd-launch';
      desktopTrigger.textContent='TV Downloads';
      desktopTrigger.setAttribute('aria-haspopup','dialog');
      desktopTrigger.setAttribute('aria-controls','zorviTvDownloadDialog');
      header.insertBefore(desktopTrigger, header.firstChild);
      trigger = desktopTrigger;
    }
  }
  if (trigger) {
    trigger.setAttribute('aria-haspopup','dialog');
    trigger.setAttribute('aria-controls','zorviTvDownloadDialog');
    trigger.setAttribute('aria-label','Download Zorvi TV app');
  }
  var choices = modal.querySelector('.ztd-choices');
  var closeBtn = modal.querySelector('.ztd-close');
  var finish = modal.querySelector('.ztd-finish');
  var download = modal.querySelector('.ztd-download');
  var statusEl = modal.querySelector('.ztd-availability');
  var detectedEl = modal.querySelector('.ztd-detected');
  var packageEl = modal.querySelector('.ztd-package');
  var lastFocus = null;
  var configs = window.ZORVI_TV_PACKAGES || {};
  function isSafeUrl(path, extension) {
    return typeof path === 'string' &&
      /^\/assets\/downloads\/[a-z0-9._-]+$/i.test(path) &&
      path.toLowerCase().slice(-extension.length) === extension;
  }
  function getUrl(platform) {
    var path = configs[platform];
    return isSafeUrl(path, data[platform].ext) ? path : null;
  }
  function available(key, callback) {
    if (availability[key] === true || availability[key] === false) { callback(availability[key]); return; }
    var url = getUrl(key);
    if (!url || typeof XMLHttpRequest === 'undefined') { availability[key] = false; callback(false); return; }
    // HEAD avoids downloading an entire binary just to check if it exists.
    var xhr = new XMLHttpRequest();
    try { xhr.open('HEAD', url + '?availability=1', true); }
    catch (_) { availability[key] = false; callback(false); return; }
    xhr.timeout = 7000;
    function result(ok) { availability[key] = ok; callback(ok); }
    xhr.onload = function () {
      var ct = (xhr.getResponseHeader('Content-Type') || '').toLowerCase();
      var size = parseInt(xhr.getResponseHeader('Content-Length') || '0',10);
      result(xhr.status >= 200 && xhr.status < 300 && ct.indexOf('text/html') < 0 && (isNaN(size) || size === 0 || size > 512));
    };
    xhr.onerror = function () { result(false); };
    xhr.ontimeout = function () { result(false); };
    try { xhr.send(null); } catch (_) { result(false); }
  }
  function focus(el) { if (!el) return; try { el.focus({preventScroll:true}); } catch (_) { el.focus(); } }
  function setHandoff(visible, path) {
    samsungHandoff.hidden = !visible;
    if (visible && path) {
      var absoluteUrl = location.protocol + '//' + location.host + path;
      samsungHandoff.querySelector('.ztd-handoff-url').textContent = absoluteUrl;
    }
  }
  function update() {
    var buttons = choices.querySelectorAll('button');
    for (var i=0;i<buttons.length;i++) {
      var b = buttons[i];
      b.setAttribute('aria-pressed', String(b.getAttribute('data-ztd-platform') === selected));
    }
    detectedEl.textContent = inferred ? 'Detected device: ' + data[inferred].name + ' · ' + data[inferred].ext + ' recommended' :
      (tvBrowser ? 'Your TV system could not be identified. Choose it below.' : 'Choose the television you want to install Zorvi on.');
    if (!selected) {
      setHandoff(false);
      modal.querySelector('.ztd-filetype').textContent = 'Choose a platform';
      modal.querySelector('.ztd-result-name').textContent = 'No TV selected';
      modal.querySelector('.ztd-desc').textContent = 'Select a TV system above to see its package.';
      modal.querySelector('.ztd-note').textContent = '';
      packageEl.textContent = '';
      statusEl.textContent = 'Select a TV';
      download.removeAttribute('href'); download.setAttribute('aria-disabled','true');
      download.setAttribute('tabindex','-1'); download.textContent='Choose a TV first';
      return;
    }
    var key = selected, d=data[key];
    setHandoff(false);
    modal.querySelector('.ztd-filetype').textContent = d.ext.toUpperCase();
    modal.querySelector('.ztd-result-name').textContent = d.name;
    modal.querySelector('.ztd-desc').textContent = d.description;
    modal.querySelector('.ztd-note').textContent = d.note;
    packageEl.textContent = 'Package: ' + d.file;
    statusEl.textContent = 'Checking file…';
    download.removeAttribute('href'); download.setAttribute('aria-disabled','true');
    download.setAttribute('tabindex','-1'); download.textContent='Checking availability…';
    available(key,function(ok) {
      if (selected !== key) return;
      statusEl.textContent = ok ? 'Beta package available' : 'File not uploaded yet';
      if (ok) {
        if (samsungTvBrowser && key === 'samsung') {
          // Unsupported by Samsung Internet, regardless of file availability.
          setHandoff(true, getUrl(key));
          statusEl.textContent = 'WGT available · TV browser blocks downloads';
          download.removeAttribute('href'); download.removeAttribute('download');
          download.setAttribute('aria-disabled','true'); download.setAttribute('tabindex','-1');
          download.textContent = 'Use the file address or QR below';
        } else {
          setHandoff(false);
          download.setAttribute('href', getUrl(key));
          download.setAttribute('download', d.file);
          download.removeAttribute('aria-disabled'); download.removeAttribute('tabindex');
          download.textContent = 'Download ' + d.ext.toUpperCase() + ' for ' + d.name;
        }
      } else {
        download.removeAttribute('href'); download.setAttribute('aria-disabled','true');
        download.setAttribute('tabindex','-1');
        download.textContent='Download not available yet';
      }
    });
  }
  for (var k=0;k<keys.length;k++) (function(key) {
    var b=document.createElement('button'); b.type='button';
    b.setAttribute('data-ztd-platform', key);
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML='<strong>'+data[key].name+'</strong><span>'+data[key].ext.toUpperCase()+'</span>';
    b.addEventListener('click',function(){selected=key;update();});
    choices.appendChild(b);
  })(keys[k]);
  update();
  function isVisible() { return !modal.hidden; }
  function mark() { try { localStorage.setItem('zorvi-tv-download-firstseen-v1','1'); } catch (_) {} }
  function seen() { try { return localStorage.getItem('zorvi-tv-download-firstseen-v1')==='1'; } catch (_) { return false; } }
  function show() {
    if (isVisible()) return;
    lastFocus=document.activeElement;
    modal.hidden=false; document.body.classList.add('ztd-open');
    mark(); update();
    var chosen=choices.querySelector('[data-ztd-platform="'+selected+'"]');
    focus(chosen || choices.querySelector('button') || closeBtn);
  }
  function hide() {
    if (!isVisible()) return;
    modal.hidden=true; document.body.classList.remove('ztd-open');
    focus(lastFocus && lastFocus.isConnected ? lastFocus : trigger);
  }
  if (trigger) trigger.addEventListener('click',show);
  closeBtn.addEventListener('click',hide);
  finish.addEventListener('click',hide);
  modal.addEventListener('click',function(e){ if (e.target===modal) hide(); });
  download.addEventListener('click', function(e){ if (!download.getAttribute('href')) e.preventDefault(); });
  // Use the remote's D-pad if the TV browser passes key events to webpages. No wrapping/jumping.
  window.addEventListener('keydown', function(e) {
    if (!isVisible()) return;
    var key = ({37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',10009:'GoBack',461:'GoBack',4:'GoBack',27:'Escape'})[e.keyCode] || e.key;
    if (key==='GoBack' || key==='BrowserBack' || key==='Escape') {
      e.preventDefault(); e.stopImmediatePropagation(); hide(); return;
    }
    if (!/^Arrow(Up|Down|Left|Right)$/.test(key)) return;
    var nodes=modal.querySelectorAll('button, a[href]'), list=[];
    for(var i=0;i<nodes.length;i++) if(!nodes[i].disabled && nodes[i].getAttribute('aria-disabled')!=='true') list.push(nodes[i]);
    var current=document.activeElement;
    if (list.indexOf(current)===-1) { e.preventDefault(); e.stopImmediatePropagation(); focus(list[0]); return; }
    var r=current.getBoundingClientRect(), x=r.left+r.width/2,y=r.top+r.height/2, best=null,bestScore=Infinity;
    for (var j=0;j<list.length;j++) {
      var el=list[j]; if(el===current) continue;
      var b=el.getBoundingClientRect(),dx=b.left+b.width/2-x,dy=b.top+b.height/2-y;
      var forward=key==='ArrowLeft'?-dx:key==='ArrowRight'?dx:key==='ArrowUp'?-dy:dy;
      if(forward<=4) continue;
      var across=(key==='ArrowLeft'||key==='ArrowRight')?Math.abs(dy):Math.abs(dx);
      var score=forward+2.5*across;
      if(score<bestScore){bestScore=score;best=el;}
    }
    e.preventDefault();e.stopImmediatePropagation();
    if(best) focus(best);
  },true);
  var force=/(?:^|[?&])(?:tv-download|downloads)=1(?:&|$)/.test(location.search);
  if (force || (tvBrowser && !wrapper && !seen())) {
    // Avoid covering existing first-time language setup on the TV.
    var tries=0, timer=setInterval(function(){
      tries++;
      var locale=document.getElementById('tvLanguageDialog');
      if (locale && !locale.hidden && tries<50) return;
      clearInterval(timer);
      if(force || !seen()) show();
    },500);
  }
})();
