'use strict';

(() => {
  const compact = matchMedia('(max-width: 760px), (max-width: 1000px) and (max-height: 560px) and (pointer: coarse)');
  const browsePage = document.body.classList.contains('zorvi-browse-page');
  const icon = (path) => `<svg aria-hidden="true" viewBox="0 0 24 24">${path}</svg>`;
  const dock = document.createElement('nav');
  dock.className = 'zorvi-mobile-dock';
  dock.setAttribute('aria-label', 'Mobile navigation');
  dock.innerHTML = `
    <a href="/" ${browsePage ? 'data-page="home"' : ''}>
      ${icon('<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>')}<span>Home</span>
    </a>
    <a href="/livetv">
      ${icon('<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M9 3l3 3 3-3M8 22h8"/>')}<span>Live TV</span>
    </a>
    <a href="/?search=1" id="openMobileSearch" ${browsePage ? 'aria-haspopup="dialog" aria-controls="searchOverlay"' : ''}>
      ${icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>')}<span>Search</span>
    </a>
    <a href="/profile">
      ${icon('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3-8 8-8s8 3 8 8"/>')}<span>Profile</span>
    </a>
    <button type="button" aria-haspopup="dialog" aria-controls="zorvi-mobile-more" aria-expanded="false">
      ${icon('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>')}<span>More</span>
    </button>`;

  const moreToggle = dock.querySelector('button');
  const path = location.pathname.replace(/\/$/, '') || '/';
  if (path === '/livetv') dock.querySelector('[href="/livetv"]').setAttribute('aria-current','page');
  if (['/login', '/register', '/forgot-password', '/reset-password'].includes(path) ||
      path === '/profile' || path.startsWith('/profile/')) {
    dock.querySelector('[href="/profile"]').setAttribute('aria-current', 'page');
  }

  const more = document.createElement('dialog');
  more.id = 'zorvi-mobile-more';
  more.className = 'zorvi-mobile-more';
  more.setAttribute('aria-labelledby', 'zorvi-mobile-more-title');
  more.innerHTML = `
    <form method="dialog" class="zorvi-mobile-more-heading">
      <h2 id="zorvi-mobile-more-title">Explore Zorvi</h2>
      <button type="submit" aria-label="Close menu" autofocus>
        ${icon('<path d="m6 6 12 12M18 6 6 18"/>')}
      </button>
    </form>
    <div class="zorvi-mobile-more-links">
      <a href="/movies">Movies</a>
      <a href="/series">Series</a>
      <a href="/anime">Anime</a>
      <a href="/?browse=genres">Genres</a>
      <a href="/?browse=subscriptions">Subscriptions</a>
      <a href="/trending">Trending</a>
      <a href="/coming-soon">Coming Soon</a>
      <a href="/#continue-watching">Continue Watching</a>
      <a href="/my-list">My List</a>
      <a href="/music">Music</a>
      <a href="/lists">Shared Lists</a>
      <a href="/friends">✦ Friends &amp; Watch Together</a>
      <a href="/?request=1" data-zrequest-open class="zrequest-more-link" aria-haspopup="dialog" aria-controls="zrequest-dialog">✦ Request a Title</a>
      <a href="/support" class="zorvi-more-donate" aria-label="Donate to support Zorvi">♡ Donate</a>
      <a href="/help">Help Center</a>
    </div>`;

  // Show unified Get App and Recent Updates shortcuts on Zorvi websites.
  if (['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) {
    const links = more.querySelector('.zorvi-mobile-more-links');
    const anchor = links?.firstElementChild;
    if (anchor) {
      const appLink = document.createElement('a');
      appLink.href = '/get-app'; appLink.textContent = '✦ Get Zorvi App';
      const updatesLink = document.createElement('a');
      updatesLink.href = '/?updates=1'; updatesLink.dataset.zorviUpdatesOpen = ''; updatesLink.textContent = '✦ Recent Updates';
      const tvDevice=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()) && (document.documentElement.classList.contains('zorvi-tv-device') || /^\/tv(?:\/|$)/.test(location.pathname) || /SMART[- ]?TV|Tizen|webOS|web0S|NetCast|HbbTV|BRAVIA|Viera|Roku|GoogleTV|Android TV|Fire TV|AFT[A-Z0-9]{3,}|ZorviTV\/|Vega OS|VIDAA|Vizio|Titan OS|TiVo OS|CrKey/i.test(navigator.userAgent || ''));
      if(!tvDevice)links.insertBefore(appLink, anchor);
      links.insertBefore(updatesLink, tvDevice?anchor:appLink);
    }
  }

  if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){const link=document.createElement('a');link.href='/?interface=choose';link.textContent='Change interface';more.querySelector('.zorvi-mobile-more-links')?.append(link);}
  document.body.append(dock, more);
  document.body.classList.add('zorvi-mobile-ready');
  // Staging: language belongs in the mobile More menu, not over the content.
  if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){
    const link=document.createElement('a');
    link.href='/profile/settings#language';
    link.textContent='Language';
    link.setAttribute('aria-label','Change language');
    more.querySelector('.zorvi-mobile-more-links')?.append(link);
    link.addEventListener('click',event=>{
      const trigger=document.getElementById('zSiteLangButton');
      if(!trigger)return;
      event.preventDefault();closeMore({restoreFocus:false});
      requestAnimationFrame(()=>{if(trigger.getAttribute('aria-expanded')!=='true')trigger.click();});
    });
    const style=document.createElement('style');
    style.textContent=`@media(max-width:760px){
      html body.zorvi-mobile-ready .zlang-control:not(.zlang-tv){position:fixed!important;inset:auto 0 0 0!important;width:100%!important;height:0!important;margin:0!important;pointer-events:none!important;z-index:2147483600!important}
      html body.zorvi-mobile-ready .zlang-control:not(.zlang-tv)>.zlang-trigger{display:none!important}
      html body.zorvi-mobile-ready .zlang-control:not(.zlang-tv)>.zlang-panel:not([hidden]){position:fixed!important;inset:auto 0 0!important;box-sizing:border-box!important;width:100%!important;max-width:480px!important;max-height:calc(100dvh - 20px)!important;overflow:auto!important;margin:0 auto!important;padding:22px 20px calc(24px + env(safe-area-inset-bottom,0px))!important;border:1px solid #ffffff24!important;border-bottom:0!important;border-radius:22px 22px 0 0!important;background:#17171c!important;box-shadow:0 -12px 55px #000a!important;pointer-events:auto!important}
      html body.zorvi-mobile-ready .zlang-panel label{font:650 20px/1.25 system-ui,sans-serif!important;margin-bottom:16px!important;color:#fff!important}
      html body.zorvi-mobile-ready .zlang-panel select{background:#25252d!important;border:1px solid #ffffff40!important;color:#fff!important}
      html body.zorvi-mobile-ready .zlang-panel p{color:#bdbdc5!important}
      html body.zorvi-mobile-ready .zlang-confirm{background:#fff!important;color:#15151a!important;border:0!important;min-height:46px!important}
      }`;
    document.head.append(style);
  }
  function openMore() {
    if (!compact.matches || more.open) return;
    try {
      if (typeof more.showModal === 'function') more.showModal();
      else more.setAttribute('open', '');
    } catch {
      // Older embedded browsers may reject showModal().
      more.setAttribute('open', '');
    }
    document.body.classList.add('zorvi-more-open');
    moreToggle.setAttribute('aria-expanded', 'true');
    more.querySelector('.zorvi-mobile-more-heading button')?.focus({preventScroll:true});
  }
  function closeMore({restoreFocus=true}={}) {
    if (!more.open) return;
    try { if (typeof more.close === 'function') more.close(); else more.removeAttribute('open'); }
    catch { more.removeAttribute('open'); }
    document.body.classList.remove('zorvi-more-open');
    moreToggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus && compact.matches) moreToggle.focus({preventScroll:true});
  }
  moreToggle.addEventListener('click', openMore);
  more.addEventListener('close', () => {
    document.body.classList.remove('zorvi-more-open');
    moreToggle.setAttribute('aria-expanded', 'false');
  });
  more.addEventListener('cancel', event => {
    event.preventDefault();
    closeMore();
  });
  more.addEventListener('click', (event) => {
    if (event.target.closest('a')) {
      // Let ordinary links navigate; the title-request script can intercept its own link.
      closeMore({restoreFocus:false});
      return;
    }
    if (event.target !== more) return;
    const { left, right, top, bottom } = more.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) closeMore();
  });
  const handleCompactChange = () => {
    if (!compact.matches && more.open) closeMore({restoreFocus:false});
  };
  if (['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) {
    if (compact.addEventListener) compact.addEventListener('change', handleCompactChange);
    else compact.addListener?.(handleCompactChange);
    more.querySelector('.zorvi-mobile-more-heading')?.addEventListener('submit', event => {
      event.preventDefault(); closeMore();
    });
  } else compact.addEventListener('change', handleCompactChange);
  // The browser back gesture should close an open More drawer instead of trapping touches.
  window.addEventListener('pageshow', () => {
    if (more.open && (['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())||!compact.matches)) closeMore({restoreFocus:false});
  });
})();


/* Compact profile navigation: collapsible account sections on small screens.
   Moves existing elements only; login, routes and logout handlers stay intact. */
(() => {
  const nav = document.getElementById('profileNavigation');
  const sidebar = nav?.closest('.sidebar');
  if (!sidebar || !nav) return;
  const logout = sidebar.querySelector('#logout');
  const panel = document.createElement('div');
  panel.id = 'zorvi-profile-menu-panel';
  panel.className = 'zorvi-profile-menu-body';
  sidebar.insertBefore(panel, nav);
  panel.append(nav);
  if (logout) panel.append(logout);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'zorvi-profile-menu-toggle';
  toggle.className = 'zorvi-profile-menu-toggle';
  toggle.setAttribute('aria-controls', panel.id);
  toggle.setAttribute('aria-expanded', 'false');
  const current = nav.querySelector('[aria-current="page"], .active');
  const label = document.createElement('span');
  label.textContent = current?.textContent?.trim() || 'Profile sections';
  const caret = document.createElement('span');
  caret.className = 'zorvi-profile-menu-caret';
  caret.setAttribute('aria-hidden','true');
  caret.textContent = '⌄';
  toggle.append(label, caret);
  sidebar.insertBefore(toggle, panel);
  const small = window.matchMedia('(max-width: 760px)');
  function setOpen(open) {
    const show = small.matches && !!open;
    panel.classList.toggle('is-open', show);
    if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&small.matches&&!show&&panel.contains(document.activeElement))toggle.focus({preventScroll:true});
    toggle.setAttribute('aria-expanded', String(show));
    if (small.matches && !show) panel.setAttribute('inert', '');
    else panel.removeAttribute('inert');
  }
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && small.matches && panel.classList.contains('is-open')) {
      setOpen(false); toggle.focus();
    }
  });
  if (small.addEventListener) small.addEventListener('change', () => setOpen(false));
  else small.addListener(() => setOpen(false));
  setOpen(false);
})();
