/* TV install navigation. Zorvi website uses Recent Updates in the header slot; TV app itself is unchanged. */
(function () {
  'use strict';
  var preview = ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  var target = preview ? '/?updates=1' : '/assets/tv.html';
  var installTarget = preview ? '/get-app' : '/assets/tv.html';
  function navigate(event, url) {
    if (event && event.preventDefault) event.preventDefault();
    window.location.href = url;
  }
  function attach() {
    var btn = document.getElementById('tvShortcutOpen');
    if (!btn) {
      var header = document.querySelector('.topbar .header-actions');
      if (header) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ztd-launch' + (preview ? ' ztd-updates-launch' : '');
        if (preview) btn.innerHTML = '<span aria-hidden="true">✦</span> <span>Recent Updates</span><span class="ztd-updates-new">NEW</span>';
        else btn.textContent = 'Get TV App';
        header.insertBefore(btn, header.firstChild);
      }
    }
    if (btn) {
      btn.removeAttribute('aria-haspopup');
      btn.removeAttribute('aria-controls');
      btn.setAttribute('aria-label',preview ? 'Recent Zorvi updates' : 'TV downloads and installation guide');
      if (preview) {
        btn.innerHTML = '<span aria-hidden="true">✦</span> <span>Recent Updates</span><span class="ztd-updates-new">NEW</span>';
        btn.classList.add('ztd-updates-launch');
      }
      btn.addEventListener('click',function(event){
        if (preview && window.ZorviUpdates && typeof window.ZorviUpdates.open==='function') {
          event.preventDefault();window.ZorviUpdates.open();return;
        }
        navigate(event,target);
      });
    }
    var extra = document.querySelectorAll('[data-zorvi-tv-install]');
    for(var i=0;i<extra.length;i++)
      extra[i].addEventListener('click',function(event){navigate(event,installTarget);});
    var force=/(?:^|[?&])(?:tv-download|downloads)=1(?:&|$)/.test(location.search);
    if(force) window.location.replace(installTarget);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',attach);
  else attach();
})();