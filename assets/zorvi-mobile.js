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
    <a href="/?search=1" id="openMobileSearch" ${browsePage ? 'aria-haspopup="dialog" aria-controls="searchOverlay"' : ''}>
      ${icon('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>')}<span>Search</span>
    </a>
    <a href="/my-list" ${browsePage ? 'data-page="list"' : ''}>
      ${icon('<path d="M6 4h12v17l-6-4-6 4z"/>')}<span>My List</span>
    </a>
    <a href="/profile">
      ${icon('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3-8 8-8s8 3 8 8"/>')}<span>Profile</span>
    </a>
    <button type="button" aria-haspopup="dialog" aria-controls="zorvi-mobile-more" aria-expanded="false">
      ${icon('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>')}<span>More</span>
    </button>`;

  const moreToggle = dock.querySelector('button');
  const path = location.pathname.replace(/\/$/, '') || '/';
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
      <a href="/trending">Trending</a>
      <a href="/coming-soon">Coming Soon</a>
      <a href="/#continue-watching">Continue Watching</a>
      <a href="/sports">Sports &amp; PPV</a>
      <a href="/music">Music</a>
      <a href="/lists">Shared Lists</a>
      <a href="/help">Help Center</a>
    </div>`;

  // The homepage already exposes this feature in the desktop menu.
  if (browsePage && document.querySelector('.nav-more-friends')) {
    const friends = document.createElement('a');
    friends.href = '/friends';
    friends.textContent = 'Friends';
    more.querySelector('[href="/help"]').before(friends);
  }

  document.body.append(dock, more);
  document.body.classList.add('zorvi-mobile-ready');
  moreToggle.addEventListener('click', () => {
    more.showModal();
    moreToggle.setAttribute('aria-expanded', 'true');
  });
  more.addEventListener('close', () => {
    moreToggle.setAttribute('aria-expanded', 'false');
    if (compact.matches) moreToggle.focus({ preventScroll: true });
  });
  more.addEventListener('click', (event) => {
    if (event.target.closest('a')) {
      more.close();
      return;
    }
    if (event.target !== more) return;
    const { left, right, top, bottom } = more.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      more.close();
    }
  });
  compact.addEventListener('change', () => {
    if (!compact.matches && more.open) more.close();
  });
})();
