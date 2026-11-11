'use strict';

// Shared inputs used by the existing cinema player and progress script.
let currentDetail = null;
let currentSeason = 1;
let currentEpisode = 1;

(() => {
  const $ = id => document.getElementById(id);
  const shelves = $('tvShelves');
  const watch = $('detailWatch');
  const searchForm = $('tvSearch');
  const searchToggle = $('tvSearchToggle');
  const background = $('heroBackdrop');
  const catalog = { trending: [], movies: [], series: [] };
  const byTitle = new Map();
  let recent = [];
  let resumeStatus = 'Loading…';
  let selected = null;
  let view = 'home';
  let searchResults = [];
  let searchStatus = '';
  let searchRequest;
  let progressRevision = 0;
  let catalogLoading = true;
  let overlay;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function api(path, signal) {
    return fetch(path, { cache: 'no-store', credentials: 'same-origin', signal }).then(response => {
      if (!response.ok) {
        const error = new Error('Zorvi could not load this list.');
        error.status = response.status;
        throw error;
      }
      return response.json();
    });
  }

  function image(path, size) {
    return typeof path === 'string' && /^\/[A-Za-z0-9_.-]+$/.test(path)
      ? 'https://image.tmdb.org/t/p/' + size + path : '';
  }

  function catalogTitle(raw, hint) {
    const type = raw?.media_type || hint;
    const name = type === 'movie' ? raw?.title : raw?.name;
    if (!['movie', 'tv'].includes(type) || !Number.isSafeInteger(raw?.id) || raw.id < 1 || raw.adult === true ||
        typeof name !== 'string' || !name.trim()) return null;
    return {
      type, id: raw.id, name, synopsis: typeof raw.overview === 'string' ? raw.overview : '',
      poster: raw.poster_path, backdrop: raw.backdrop_path, year: (raw.release_date || raw.first_air_date || '').slice(0, 4)
    };
  }

  function titleKey(item) { return item.type + '-' + item.id; }
  function positive(number) { return Number.isInteger(number) && number > 0; }
  function subtitle(item) {
    return [item.type === 'movie' ? 'Movie' : item.season ? `S${item.season} · E${item.episode}` : 'Series', item.year]
      .filter(Boolean).join(' · ');
  }

  function showTitle(item) {
    if (selected === item) return;
    selected = item;
    $('detailTitle').textContent = item?.name || 'Zorvi TV';
    $('tvDescription').textContent = item?.synopsis || '';
    $('tvDescription').hidden = !item?.synopsis;
    $('tvMeta').textContent = item ? subtitle(item) : '';
    $('tvMeta').hidden = !item;
    watch.hidden = !item;
    watch.textContent = item?.resume ? '▶ Resume' : '▶ Play';
    if (item) {
      const known = byTitle.get(titleKey(item));
      const backdrop = image(item.backdrop || known?.backdrop, 'w1280');
      background.hidden = !backdrop;
      if (backdrop) background.src = backdrop;
      else background.removeAttribute('src');
      const poster = image(item.poster, 'w500');
      if (poster) $('heroPoster').src = poster;
      else $('heroPoster').removeAttribute('src');
    } else {
      background.hidden = true;
      background.removeAttribute('src');
    }
  }
  background.addEventListener('error', () => { background.hidden = true; });

  function openTitle(item) {
    showTitle(item);
    currentDetail = titleKey(item);
    currentSeason = item.season || 1;
    currentEpisode = item.episode || 1;
    watch.click();
  }
  // Capture runs before the existing player's capture listener.
  document.addEventListener('click', event => {
    if (!selected || !event.target.closest?.('#detailWatch')) return;
    currentDetail = titleKey(selected);
    currentSeason = selected.season || 1;
    currentEpisode = selected.episode || 1;
  }, true);

  function makeCard(item) {
    const button = element('button', 'tv-card');
    button.type = 'button';
    button.dataset.titleKey = titleKey(item);
    button.setAttribute('aria-label', `${item.resume ? 'Resume' : 'Play'} ${item.name}${item.season ? ', season ' + item.season + ' episode ' + item.episode : ''}`);
    const artwork = element('div', 'tv-card-art');
    const source = image(item.backdrop || byTitle.get(titleKey(item))?.backdrop, 'w500') || image(item.poster, 'w342');
    if (source) {
      const thumbnail = element('img');
      thumbnail.src = source;
      thumbnail.alt = '';
      thumbnail.loading = 'lazy';
      thumbnail.addEventListener('error', () => thumbnail.remove(), { once: true });
      artwork.append(thumbnail);
    }
    button.append(artwork, element('strong', '', item.name), element('span', '', subtitle(item)));
    button.addEventListener('focus', () => showTitle(item));
    button.addEventListener('click', () => openTitle(item));
    return button;
  }

  function shelf(title, items, status) {
    const section = element('section', 'tv-shelf');
    section.append(element('h2', '', title));
    if (!items.length) {
      const message = element('p', 'tv-status', status);
      message.setAttribute('role', 'status');
      section.append(message);
    } else {
      const row = element('div', 'tv-row');
      row.append(...items.slice(0, 20).map(makeCard));
      section.append(row);
    }
    return section;
  }

  function updateResume() {
    if (view !== 'home') return;
    const previous = $('tvResume');
    const focused = previous?.contains(document.activeElement) ? document.activeElement.dataset.titleKey : null;
    const section = shelf('Continue Watching', recent, resumeStatus);
    section.id = 'tvResume';
    if (resumeStatus === 'Sign in to continue watching.' && !recent.length) {
      const link = element('a', '', 'Sign in');
      link.href = '/login?return=%2Ftv';
      section.querySelector('p').replaceChildren(link, ' to continue watching.');
    }
    if (previous) previous.replaceWith(section);
    else shelves.prepend(section);
    if (focused) {
      const replacement = [...section.querySelectorAll('button')].find(button => button.dataset.titleKey === focused);
      (replacement || document.querySelector('[data-tv-view=home]'))?.focus({ preventScroll: true });
    }
  }

  function renderView() {
    const status = catalogLoading ? 'Loading titles…' : 'No titles are available right now.';
    for (const button of document.querySelectorAll('[data-tv-view]')) {
      if (button.dataset.tvView === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    if (view === 'search') {
      shelves.replaceChildren(shelf('Search results', searchResults, searchStatus));
      return;
    }
    if (view !== 'home') {
      const movies = view === 'movies';
      shelves.replaceChildren(shelf(movies ? 'Movies' : 'Series', catalog[view], status));
      return;
    }
    shelves.replaceChildren(
      shelf('Trending', catalog.trending, status),
      shelf('Movies', catalog.movies, status),
      shelf('Series', catalog.series, status)
    );
    updateResume();
  }

  function setView(next) {
    searchRequest?.abort();
    view = next;
    searchForm.hidden = true;
    searchToggle.setAttribute('aria-expanded', 'false');
    if (next !== 'home') showTitle(catalog[next]?.[0] || selected);
    else showTitle(catalog.trending[0] || catalog.movies[0] || catalog.series[0] || recent[0]);
    renderView();
    window.scrollTo(0, 0);
  }

  async function refreshProgress() {
    const version = ++progressRevision;
    try {
      const data = await api('/api/progress');
      if (version !== progressRevision) return;
      const seen = new Set();
      recent = [];
      for (const row of Array.isArray(data.results) ? data.results : []) {
        const type = row?.media_type;
        const id = Number(row?.media_id);
        if (!['movie', 'tv'].includes(type) || !Number.isSafeInteger(id) || id < 1 || row.completed ||
            (type === 'tv' && (!positive(row.season_number) || !positive(row.episode_number))) ||
            (row.duration_seconds > 0 && row.position_seconds < 5)) continue;
        const item = { type, id, name: row.title || 'Untitled', poster: row.poster_path,
          season: row.season_number, episode: row.episode_number, resume: true };
        const key = titleKey(item);
        if (seen.has(key)) continue;
        recent.push(item);
        seen.add(key);
      }
      resumeStatus = 'Movies and episodes you start appear here.';
    } catch (error) {
      if (version !== progressRevision) return;
      if (error.status === 401) {
        recent = [];
        resumeStatus = 'Sign in to continue watching.';
      } else resumeStatus = 'Could not load your watch list.';
    }
    if (!selected && recent.length) showTitle(recent[0]);
    updateResume();
  }

  async function loadCatalog() {
    await Promise.all(Object.keys(catalog).map(async name => {
      try {
        const data = await api('/api/' + name);
        const hint = name === 'movies' ? 'movie' : name === 'series' ? 'tv' : '';
        catalog[name] = (Array.isArray(data.results) ? data.results : []).map(row => catalogTitle(row, hint)).filter(Boolean);
        for (const item of catalog[name]) byTitle.set(titleKey(item), item);
      } catch {}
    }));
    catalogLoading = false;
    if (!selected) showTitle(catalog[view]?.[0] || catalog.trending[0] || catalog.movies[0] || catalog.series[0]);
    if (view !== 'search') renderView();
  }

  searchToggle.addEventListener('click', () => {
    searchForm.hidden = !searchForm.hidden;
    searchToggle.setAttribute('aria-expanded', String(!searchForm.hidden));
    if (!searchForm.hidden) $('tvQuery').focus();
  });
  searchForm.addEventListener('submit', async event => {
    event.preventDefault();
    const query = $('tvQuery').value.trim();
    if (!query) return;
    searchRequest?.abort();
    const request = new AbortController();
    searchRequest = request;
    view = 'search';
    searchResults = [];
    searchStatus = 'Searching…';
    renderView();
    try {
      const data = await api('/api/search?' + new URLSearchParams({ q: query }), request.signal);
      if (request.signal.aborted) return;
      searchResults = (Array.isArray(data.results) ? data.results : []).map(row => catalogTitle(row)).filter(Boolean);
      searchStatus = 'No matching movies or series.';
    } catch {
      if (request.signal.aborted) return;
      searchStatus = 'Search could not load. Try again.';
    }
    renderView();
    const first = shelves.querySelector('button');
    if (first) {
      searchForm.hidden = true;
      searchToggle.setAttribute('aria-expanded', 'false');
      first.focus();
    }
  });
  for (const button of document.querySelectorAll('[data-tv-view]')) {
    button.addEventListener('click', () => setView(button.dataset.tvView));
  }

  function closeView() {
    if (document.fullscreenElement) { void document.exitFullscreen().catch(() => {}); return true; }
    if (overlay) {
      overlay.querySelector('.zpv-utilities button')?.click();
      return true;
    }
    if (!searchForm.hidden) {
      searchForm.hidden = true;
      searchToggle.setAttribute('aria-expanded', 'false');
      searchToggle.focus();
      return true;
    }
    if (view !== 'home') {
      setView('home');
      document.querySelector('[data-tv-view=home]').focus();
      return true;
    }
    return false;
  }
  window.zorviTvBack = closeView;

  function updatePlayer() {
    const next = document.querySelector('.zpv-overlay');
    if (next === overlay && !next) return;
    if (!next && overlay) {
      if (history.state?.zorviTvPlayer) history.back();
      void refreshProgress();
    } else if (next && !overlay && !history.state?.zorviTvPlayer) {
      history.pushState({ zorviTvPlayer: true }, '');
    }
    overlay = next;
    if (!overlay) return;
    const home = overlay.querySelector('.zpv-brand');
    if (home && home.getAttribute('href') !== '/tv') home.href = '/tv';
    const media = overlay.querySelector('.zpv-screen iframe, .zpv-screen video');
    let controls = overlay.querySelector('#tvPlayerControls');
    if (!controls && media) {
      controls = element('button', 'zpv-btn', 'Player controls');
      controls.id = 'tvPlayerControls';
      controls.type = 'button';
      controls.addEventListener('click', () => {
        const current = overlay?.querySelector('.zpv-screen iframe, .zpv-screen video');
        if (current) current.focus();
      });
      overlay.querySelector('.zpv-actions')?.prepend(controls);
    }
    if (controls) controls.hidden = !media;
  }
  new MutationObserver(updatePlayer).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('popstate', () => {
    if (overlay && !history.state?.zorviTvPlayer) closeView();
  });

  function directionTarget(key) {
    const focused = document.activeElement;
    const scope = overlay || document.querySelector('.tv-shell');
    const options = [...scope.querySelectorAll('button:not(:disabled),a[href],input:not([type=hidden]):not(:disabled)')]
      .filter(node => node.getClientRects().length && getComputedStyle(node).visibility === 'visible');
    if (!options.includes(focused)) return options[0];
    const current = focused.getBoundingClientRect();
    const x = current.left + current.width / 2;
    const y = current.top + current.height / 2;
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const direction = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
    const row = focused.closest('.tv-row, .zpv-picker-list');
    if (row?.classList.contains('tv-row') && horizontal) {
      return direction === 1 ? focused.nextElementSibling : focused.previousElementSibling;
    }
    let best;
    let distance = Infinity;
    for (const node of options) {
      if (node === focused) continue;
      const rect = node.getBoundingClientRect();
      const dx = rect.left + rect.width / 2 - x;
      const dy = rect.top + rect.height / 2 - y;
      const primary = (horizontal ? dx : dy) * direction;
      const cross = Math.abs(horizontal ? dy : dx);
      if (primary < 6) continue;
      const score = primary + cross * 2.6;
      if (score < distance) { best = node; distance = score; }
    }
    return best;
  }

  document.addEventListener('keydown', event => {
    const key = event.key;
    const editing = event.target.matches?.('input,textarea,[contenteditable=true]');
    if (['Escape', 'BrowserBack', 'GoBack'].includes(key) || (key === 'Backspace' && !editing)) {
      if (closeView()) { event.preventDefault(); event.stopImmediatePropagation(); }
      return;
    }
    if (event.altKey || event.ctrlKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return;
    if (editing && ['ArrowLeft', 'ArrowRight'].includes(key)) return;
    if (event.target.matches?.('video')) return;
    const next = directionTarget(key);
    event.preventDefault();
    if (next) {
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, true);

  renderView();
  document.querySelector('[data-tv-view=home]').focus({ preventScroll: true });
  void loadCatalog();
  void refreshProgress();
  api('/api/auth/me').then(data => {
    if (data.user) {
      const account = $('tvAccount');
      account.href = '/profile';
      account.textContent = 'Profile';
    }
  }).catch(() => {});
})();
