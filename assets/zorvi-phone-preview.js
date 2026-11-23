/* Phone presentation for Zorvi's Render preview. All app controls retain their original handlers. */
(() => {
  if (location.hostname !== 'zorvi.onrender.com') return;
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

  function groupMoreLinks() {
    const links = document.querySelector('.zorvi-mobile-more-links');
    if (!links) return;
    const original = Array.from(links.childNodes);
    const groups = [
      ['Browse', ['/movies', '/series', '/anime', '/trending', '/coming-soon', '/music']],
      ['Your library', ['/#continue-watching', '/my-list', '/lists', '/friends']],
      ['Zorvi', []]
    ];
    const sections = groups.map(([label]) => {
      const section = document.createElement('section');
      const heading = document.createElement('h3');
      heading.textContent = label;
      section.append(heading);
      return section;
    });
    for (const link of Array.from(links.children)) {
      const index = groups.findIndex(([, urls]) => urls.includes(link.getAttribute('href')));
      sections[index < 0 ? 2 : index].append(link);
    }
    links.append(...sections);
    setCopy('.zorvi-mobile-more-links [href="/friends"]', 'Friends & watch parties');
    setCopy('.zorvi-mobile-more-links [href="/get-app"]', 'Get the app');
    setCopy('.zorvi-mobile-more-links [data-zorvi-updates-open]', 'Recent updates');
    setCopy('.zorvi-mobile-more-links [data-zrequest-open]', 'Request a title');
    setCopy('.zorvi-mobile-more-links [href="/support"]', 'Donate');
    undo.push(() => links.replaceChildren(...original));

    // Keep the original seasonal switch and its state. Its desktop holder returns on resize.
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
      styles.href = '/assets/zorvi-phone-preview.css?v=2';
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
