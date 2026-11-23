/* Phone presentation for Zorvi's Render preview. All app controls retain their original handlers. */
(() => {
  if (!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) return;
  const phone = matchMedia('(max-width:760px), (max-width:1000px) and (max-height:560px) and (pointer:coarse)');
  const root = document.documentElement;
  const undo = [];
  let styles;
  let navScript;

  function setCopy(selector, text) {
    const node = document.querySelector(selector);
    if (!node) return;
    const children = Array.from(node.childNodes);
    node.textContent = text;
    undo.push(() => node.replaceChildren(...children));
  }

  // Decorate the shared links so their existing navigation and dialog handlers still run.
  const moreIcons = {
    '/anime': 'm12 2 2.4 6.8L21 12l-6.6 3.2L12 22l-2.4-6.8L3 12l6.6-3.2z',
    '/trending': 'm3 17 6-6 4 4 8-9m-6 0h6v6',
    '/coming-soon': 'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm0 3h16M8 3v4m8-4v4m-8 7h2m3 0h2',
    '/music': 'M9 17V6l11-3v12M9 9l11-3M9 17c0 2-2 4-4 4s-3-1-3-2 2-3 4-3c1 0 2 0 3 1zm11-2c0 2-2 4-4 4s-3-1-3-2 2-3 4-3c1 0 2 0 3 1z',
    '/#continue-watching': 'M3 10a9 9 0 1 1 1 7M3 4v6h6m2-2 5 4-5 4z',
    '/my-list': 'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z',
    '/lists': 'M5 8h14a1 1 0 0 1 1 1v11H4V9a1 1 0 0 1 1-1zm2-3h10M9 2h6',
    '/friends': 'M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM5 21v-2a7 7 0 0 1 14 0v2M17.5 4.5a3.5 3.5 0 0 1 0 7M21 15a5 5 0 0 1 2 4',
    '/?updates=1': 'M4 5h16v12h-8l-5 4v-4H4zm4 4h8m-8 4h5',
    '/get-app': 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    '/?request=1': 'M4 4h16v13h-8l-5 4v-4H4zm8 3v7m-3.5-3.5h7',
    '/support': 'M12 20 4 12c-5-6 3-12 8-6 5-6 13 0 8 6z',
    '/help': 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM9.5 9a2.6 2.6 0 1 1 4.3 2.1c-1 .8-1.8 1.1-1.8 2.9m0 2.6h.01'
  };

  function decorateMenuLink(link) {
    const href = link.getAttribute('href');
    let art;
    if (href === '/movies' || href === '/series') {
      art = document.createElement('span');
      art.className = href === '/movies' ? 'zmenu-film' : 'zmenu-tv';
      art.append(document.createElement('i'));
    } else if (moreIcons[href]) {
      const svgNS = 'http://www.w3.org/2000/svg';
      art = document.createElementNS(svgNS, 'svg');
      art.setAttribute('viewBox', '0 0 24 24');
      art.setAttribute('focusable', 'false');
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', moreIcons[href]);
      art.append(path);
    }
    if (!art) return;
    art.setAttribute('aria-hidden', 'true');
    link.prepend(art);
    undo.push(() => art.remove());
  }

  function groupMoreLinks() {
    const links = document.querySelector('.zorvi-mobile-more-links');
    if (!links || links.querySelector('.zmenu-browse')) return;
    const original = Array.from(links.childNodes);
    const groups = [
      ['Browse', 'zmenu-browse', ['/movies', '/series', '/anime', '/trending', '/coming-soon', '/music']],
      ['Your library', 'zmenu-library', ['/#continue-watching', '/my-list', '/lists', '/friends']],
      ['More from Zorvi', 'zmenu-tools', []]
    ];
    const sections = groups.map(([label, className]) => {
      const section = document.createElement('section');
      section.className = className;
      const heading = document.createElement('h3');
      heading.textContent = label;
      section.append(heading);
      return section;
    });
    setCopy('.zorvi-mobile-more-links [href="/#continue-watching"]', 'Continue watching');
    setCopy('.zorvi-mobile-more-links [href="/my-list"]', 'My list');
    setCopy('.zorvi-mobile-more-links [href="/lists"]', 'Shared lists');
    setCopy('.zorvi-mobile-more-links [href="/friends"]', 'Friends & watch parties');
    setCopy('.zorvi-mobile-more-links [href="/get-app"]', 'Get the app');
    setCopy('.zorvi-mobile-more-links [data-zorvi-updates-open]', 'Recent updates');
    setCopy('.zorvi-mobile-more-links [data-zrequest-open]', 'Request a title');
    setCopy('.zorvi-mobile-more-links [href="/support"]', 'Donate');
    setCopy('.zorvi-mobile-more-links [href="/help"]', 'Help center');
    setCopy('.zorvi-mobile-more-links [href="/coming-soon"]', 'Coming soon');
    for (const link of Array.from(links.children)) {
      const index = groups.findIndex(([, , urls]) => urls.includes(link.getAttribute('href')));
      decorateMenuLink(link);
      sections[index < 0 ? 2 : index].append(link);
    }
    links.append(...sections);
    const dialog = links.closest('dialog');
    const resetScroll = () => { links.scrollTop = 0; };
    dialog?.addEventListener('close', resetScroll);
    undo.push(() => dialog?.removeEventListener('close', resetScroll));
    undo.push(() => links.replaceChildren(...original));

    const toggle = document.querySelector('.zchristmas-toggle');
    if (toggle) {
      const marker = document.createComment('seasonal switch');
      toggle.before(marker);
      sections[2].append(toggle);
      undo.push(() => marker.replaceWith(toggle));
    }
    root.classList.add('zphone-has-more');
  }

  function sync() {
    if (!phone.matches) {
      while (undo.length) undo.pop()();
      root.classList.remove('zphone', 'zphone-has-more');
      return;
    }
    if (root.classList.contains('zphone')) return;
    if (!styles) {
      styles = document.createElement('link');
      styles.rel = 'stylesheet';
      styles.media = phone.media;
      styles.href = '/assets/zorvi-phone-preview.css?v=mobile-ui-release-20261122-1';
      document.head.append(styles);
    }
    root.classList.add('zphone');
    // Some public views shipped without the shared dock. Use the original navigation module.
    const publicView = document.querySelector('.zwlt-body,.zresp-lists,.zresp-social,.zresp-party,.pv-app-page,#reportForm,.amounts,.zresp-security');
    if (publicView && !document.querySelector('.zorvi-mobile-dock') && !navScript) {
      const base = document.createElement('link');
      base.rel = 'stylesheet';
      base.href = '/assets/zorvi-mobile.css?v=donate-all-devices-20261122';
      document.head.insertBefore(base, styles);
      navScript = document.createElement('script');
      navScript.src = '/assets/zorvi-mobile.js?v=web-live-rollout-20261122-1';
      navScript.onload = () => { if (phone.matches) groupMoreLinks(); };
      document.head.append(navScript);
    } else {
      groupMoreLinks();
    }
    const meta = document.querySelector('#heroMeta');
    if (meta) {
      const checkType = () => {
        const cells = meta.children;
        meta.classList.toggle('zphone-repeat-type', cells.length === 7 &&
          cells[4].textContent.trim() === cells[6].textContent.trim());
      };
      checkType();
      const updates = new MutationObserver(checkType);
      updates.observe(meta, {childList:true});
      undo.push(() => { updates.disconnect(); meta.classList.remove('zphone-repeat-type'); });
    }
    const hero = document.querySelector('#heroSection');
    if (hero) {
      const stage = hero.parentElement;
      const placePromo = () => {
        const promo = stage.querySelector(':scope > .zf-promo');
        if (!promo || hero.nextElementSibling === promo) return;
        const origin = document.createComment('Founder offer');
        promo.before(origin);
        hero.after(promo);
        undo.push(() => { if (promo.isConnected) origin.replaceWith(promo); else origin.remove(); });
      };
      placePromo();
      const additions = new MutationObserver(placePromo);
      additions.observe(stage, {childList:true});
      undo.push(() => additions.disconnect());
    }
    setCopy('.section-intro h2', 'Browse by genre');
    setCopy('.z-get-app-short', 'Get app');
    setCopy('#seasonFeature h3', 'Holiday films');
    setCopy('#zorviWelcomeTitle', 'Welcome to Zorvi');
    setCopy('.zorvi-welcome-desc', 'Sign in to save titles and unlock premium servers, or keep browsing as a guest.');
    setCopy('.zl-hero-copy h1', 'Shared watchlists');
    setCopy('.zl-hero-copy > p', 'Collect films and shows in a list you can share with friends.');
    setCopy('#zlInspirationTitle', 'Browse playlists');
    setCopy('.pv-install-hero h1', 'Get the Zorvi app');
    setCopy('.pv-install-hero > p', 'Choose your device for installation steps.');
    setCopy('.social-hero h1', 'Friends & watch parties');
    setCopy('#zwltAuthTitle', 'Sign in to Live TV');
    setCopy('.zwlt-hero h1', 'Live TV');
    setCopy('.zwlt-gate-register', 'Create a free account');
    setCopy('.zwlt-gate-login', 'Sign in');
    setCopy('main:has(#reportForm) .hero h1', 'Report a problem');
  }

  // Page-level deferred scripts build the navigation and seasonal controls first.
  function start() {
    sync();
    phone.addEventListener('change', sync);
  }
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();
