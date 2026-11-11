'use strict';

// Shared inputs used by the existing cinema player and progress script.
let currentDetail = null;
let currentSeason = 1;
let currentEpisode = 1;

(() => {
  const embedOrigin = 'https://cinesrc.st';
  const trustedOrigins = new Set([
    'https://cinesrc.st', 'https://vidlink.pro', 'https://vixsrc.to',
    'https://vidsrc.to', 'https://vidfast.vc', 'https://www.nontongo.win',
    'https://vidnest.fun'
  ]);
  const defaultOrder = ['vidlink', 'cinesrc', 'vixsrc', 'vidfast', 'vidsrc', 'vidnest', 'nontongo'];
  const healthKey = 'zorvi:tv:source-health-v1';
  let movieQuality = '720';
  function providerHealth() {
    try { return JSON.parse(localStorage.getItem(healthKey) || '{}') || {}; }
    catch { return {}; }
  }
  function recordSource(provider, playing) {
    if (!defaultOrder.includes(provider)) return;
    const health = providerHealth();
    const previous = Number(health[provider]) || 0;
    health[provider] = Math.max(-5, Math.min(5, previous + (playing ? 2 : -1)));
    try { localStorage.setItem(healthKey, JSON.stringify(health)); } catch {}
  }
  window.zorviTvPlayback = {
    supports(source) {
      if (source.kind !== 'iframe') return true;
      try { return trustedOrigins.has(new URL(source.url).origin); } catch { return false; }
    },
    rank(source) {
      if (source.kind !== 'iframe') return -100;
      const position = defaultOrder.indexOf(source.provider);
      const score = Number(providerHealth()[source.provider]) || 0;
      return (position < 0 ? 50 : position) - score * 2;
    },
    recordSource,
    embedUrl(url) {
      if (url.origin === embedOrigin) {
        for (const [key, value] of Object.entries({ autonext: 'false',
          continueprompt: 'false' })) url.searchParams.set(key, value);
        if (url.pathname.startsWith('/embed/movie/')) url.searchParams.set('quality', movieQuality);
      }
      return url.href;
    }
  };
  const $ = id => document.getElementById(id);
  const shelves = $('tvShelves');
  const watch = $('detailWatch');
  const searchForm = $('tvSearch');
  const searchToggle = $('tvSearchToggle');
  const searchInput = $('tvQuery');
  const keyboard = $('tvKeyboard');
  const background = $('heroBackdrop');
  const tvShell = document.querySelector('.tv-shell');
  // The Zorvi Fire TV app (1.4+) owns the remote's Back button and calls zorviTvBack(), so the
  // player must not add browser-history entries there. Silk and other browsers keep them.
  const inZorviApp = /\bZorviTV\//.test(navigator.userAgent);
  const catalog ={ trending: [], movies: [], series: [], regional: [], languageTitles: [] };
  let catalogRevision = 0;
  const preferencesKey = 'zorvi:tv:preferences-v1';
  const recentKey = 'zorvi:tv:recent-v1';
  const modal = $('tvLanguageDialog');
  const localeForm = $('tvPreferencesForm');
  const languageSelect = $('tvUiLanguage');
  const audioSelect = $('tvAudioLanguage');
  const regionSelect = $('tvRegion');
  const localeOptions = [['en','English'],['es','Español'],['fr','Français'],['de','Deutsch'],['it','Italiano'],['pt','Português'],['hi','हिन्दी'],['ja','日本語'],['ko','한국어'],['ar','العربية'],['tr','Türkçe'],['nl','Nederlands'],['pl','Polski']];
  const regions = [['US','United States'],['GB','United Kingdom'],['ES','España'],['FR','France'],['DE','Deutschland'],['IT','Italia'],['BR','Brasil'],['IN','India'],['JP','日本'],['KR','대한민국'],['SA','السعودية'],['TR','Türkiye'],['NL','Nederland'],['PL','Polska'],['CA','Canada'],['AU','Australia']];
  const primaryRegion = {en:'GB',es:'ES',fr:'FR',de:'DE',it:'IT',pt:'BR',hi:'IN',ja:'JP',ko:'KR',ar:'SA',tr:'TR',nl:'NL',pl:'PL'};
  let preferences = null;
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
  let activeMedia;
  let embed;
  let transport;
  let hideControlsTimer;
  let browseFocus;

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
    const known = item && byTitle.get(titleKey(item));
    const synopsis = item?.synopsis || known?.synopsis || '';
    $('tvDescription').textContent = synopsis;
    $('tvDescription').hidden = !synopsis;
    $('tvMeta').textContent = item ? subtitle(item) : '';
    $('tvMeta').hidden = !item;
    watch.hidden = !item;
    watch.textContent = item?.resume ? '▶ Resume' : '▶ Play';
    if (item) {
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
    rememberTitle(item);
    currentDetail = titleKey(item);
    currentSeason = item.season || 1;
    currentEpisode = item.episode || 1;
    watch.click();
  }
  // Capture runs before the existing player's capture listener.
  document.addEventListener('click', event => {
    if (!selected || !event.target.closest?.('#detailWatch')) return;
    rememberTitle(selected);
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
    if (item.resume && item.progress > 0) {
      const progress = element('div', 'tv-card-progress');
      const bar = element('i');
      bar.style.width = Math.min(100, item.progress * 100) + '%';
      progress.append(bar);
      artwork.append(progress);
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

  function rememberTitle(item) {
    if (!item) return;
    const entry = { ...item, resume: true };
    recent = [entry, ...recent.filter(other => titleKey(other) !== titleKey(item))].slice(0, 15);
    try { localStorage.setItem(recentKey, JSON.stringify(recent)); } catch {}
    if (view === 'home') updateResume();
  }
  function updateResume() {
    if (view !== 'home') return;
    const previous = $('tvResume');
    const focused = previous?.contains(document.activeElement) ? document.activeElement.dataset.titleKey : null;
    const section = shelf('Continue Watching on this device', recent, 'Watch a title and it will appear here.');
    section.id = 'tvResume';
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
      shelf('Popular for your region', catalog.regional, status),
      shelf('In your chosen language', catalog.languageTitles, status),
      shelf('Trending', catalog.trending, status),
      shelf('Movies', catalog.movies, status),
      shelf('Series', catalog.series, status)
    );
    updateResume();
  }

  function setView(next) {
    searchRequest?.abort();
    view = next;
    const searching = next === 'search';
    document.body.classList.toggle('tv-searching', searching);
    searchForm.hidden = !searching;
    $('tvHero').hidden = searching;
    searchToggle.setAttribute('aria-expanded', String(searching));
    if (searching) {
      searchStatus ||= 'Enter a title to search.';
    } else if (next !== 'home') showTitle(catalog[next]?.[0] || selected);
    else showTitle(catalog.trending[0] || catalog.movies[0] || catalog.series[0] || recent[0]);
    renderView();
    window.scrollTo(0, 0);
    if (searching) keyboard.firstElementChild.focus();
  }

  function restoreRecent() {
    try {
      const stored = JSON.parse(localStorage.getItem(recentKey) || '[]');
      recent = Array.isArray(stored) ? stored.filter(item => item && ['tv','movie'].includes(item.type) &&
        Number.isSafeInteger(item.id) && typeof item.name === 'string').slice(0, 15) : [];
    } catch { recent = []; }
    updateResume();
  }

  function optionsInto(select, options) {
    select.replaceChildren();
    for (const [code, name] of options) {
      const option = new Option(name, code);
      select.append(option);
    }
  }
  function openLanguageSettings(initial = false) {
    languageSelect.value = preferences?.language || 'en';
    audioSelect.value = preferences?.audio || languageSelect.value;
    regionSelect.value = preferences?.region || primaryRegion[languageSelect.value] || 'US';
    modal.hidden = false;
    modal.dataset.firstRun = String(initial);
    languageSelect.focus({preventScroll:true});
  }
  function restorePreferences() {
    try {
      const value = JSON.parse(localStorage.getItem(preferencesKey) || 'null');
      if (value && localeOptions.some(([code]) => code === value.language) &&
          localeOptions.some(([code]) => code === value.audio) &&
          regions.some(([code]) => code === value.region)) return value;
    } catch {}
    return null;
  }
  optionsInto(languageSelect, localeOptions);
  optionsInto(audioSelect, localeOptions);
  optionsInto(regionSelect, regions);
  preferences = restorePreferences();
  window.zorviTvPreferences = () => preferences;
  if (preferences) document.documentElement.lang = preferences.language;
  languageSelect.addEventListener('change', () => {
    audioSelect.value = languageSelect.value;
    regionSelect.value = primaryRegion[languageSelect.value] || 'US';
  });
  $('tvLanguageSettings').addEventListener('click', () => openLanguageSettings(false));
  localeForm.addEventListener('submit', event => {
    event.preventDefault();
    preferences = { language: languageSelect.value, audio: audioSelect.value, region: regionSelect.value };
    try { localStorage.setItem(preferencesKey, JSON.stringify(preferences)); } catch {}
    document.documentElement.lang = preferences.language;
    modal.hidden = true;
    $('tvLanguageSettings').focus({preventScroll:true});
    void loadCatalog();
  });
  async function loadCatalog() {
    const revision = ++catalogRevision;
    catalogLoading = true;
    try {
      const prefs = preferences || {language:'en',region:'GB',audio:'en'};
      const params = new URLSearchParams({language:prefs.language,region:prefs.region});
      const data = await api('/api/tv/catalog?' + params);
      if (revision !== catalogRevision) return;
      for (const [name, hint] of [['movies','movie'],['series','tv'],['trending',''],['regional','movie'],['languageTitles','movie']]) {
        catalog[name] = (Array.isArray(data[name]) ? data[name] : []).map(row => catalogTitle(row,hint)).filter(Boolean);
        for (const item of catalog[name]) byTitle.set(titleKey(item),item);
      }
    } catch {
      // Older backend fallback. Regional shelves remain empty until its catalog route is deployed.
      await Promise.all(['trending','movies','series'].map(async name => {
        try {
          const data = await api('/api/' + name);
          if (revision !== catalogRevision) return;
          const hint = name === 'movies' ? 'movie' : name === 'series' ? 'tv' : '';
          catalog[name] = (Array.isArray(data.results) ? data.results : []).map(row => catalogTitle(row,hint)).filter(Boolean);
          for (const item of catalog[name]) byTitle.set(titleKey(item),item);
        } catch {}
      }));
    }
    if (revision !== catalogRevision) return;
    catalogLoading = false;
    showTitle(catalog[view]?.[0] || catalog.regional[0] || catalog.trending[0] || catalog.movies[0] || catalog.series[0] || recent[0]);
    if (view !== 'search') renderView();
  }

  function editSearch(value) {
    searchInput.value = value.slice(0, searchInput.maxLength);
    searchInput.dispatchEvent(new Event('input'));
  }
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') {
    const key = element('button', '', letter);
    key.type = 'button';
    key.addEventListener('click', () => editSearch(searchInput.value + letter));
    keyboard.append(key);
  }
  $('tvSpace').addEventListener('click', () => editSearch(searchInput.value + ' '));
  $('tvDelete').addEventListener('click', () => editSearch(searchInput.value.slice(0, -1)));
  $('tvClear').addEventListener('click', () => editSearch(''));
  searchInput.addEventListener('input', () => {
    searchRequest?.abort();
    searchResults = [];
    searchStatus = 'Enter a title to search.';
    if (view === 'search') renderView();
  });
  searchForm.addEventListener('submit', async event => {
    event.preventDefault();
    const query = searchInput.value.trim();
    if (!query) {
      keyboard.firstElementChild.focus();
      return;
    }
    searchRequest?.abort();
    const request = new AbortController();
    searchRequest = request;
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
      const words = query.toLowerCase().split(/\s+/);
      searchResults = [...byTitle.values()].filter(item => words.every(word => item.name.toLowerCase().includes(word)));
      searchStatus = 'Search is unavailable right now. Try again.';
    }
    renderView();
    const first = shelves.querySelector('button');
    if (first && searchForm.contains(document.activeElement)) first.focus();
  });
  for (const button of document.querySelectorAll('[data-tv-view]')) {
    button.addEventListener('click', () => setView(button.dataset.tvView));
  }

  function closeView() {
    if (document.fullscreenElement) { void document.exitFullscreen().catch(() => {}); return true; }
    if (!modal.hidden) {
      // Back cancels Language & Region (unsaved). On first run a choice is required, so keep it open.
      if (preferences) {
        modal.hidden = true;
        $('tvLanguageSettings').focus({ preventScroll: true });
      } else if (!modal.contains(document.activeElement)) {
        languageSelect.focus({ preventScroll: true });
      }
      return true;
    }
    if (overlay) {
      if (embed && !embed.commandable && document.activeElement === activeMedia) {
        showControls();
        transport.primary.focus({ preventScroll: true });
        return true;
      }
      const menu = overlay.querySelector('#zpv-source-menu');
      if (menu && !menu.hidden) {
        const change = overlay.querySelector('#zpv-change');
        change.click();
        change.focus();
        return true;
      }
      if (overlay.classList.contains('tv-options-open')) {
        setOptions(false);
        $('tvOptions')?.focus({ preventScroll: true });
        return true;
      }
      overlay.querySelector('.zpv-utilities button')?.click();
      return true;
    }
    if (!searchForm.hidden) {
      setView('home');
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

  // Called by the Fire TV app after Back, fullscreen exit, resume or relaunch: make sure a
  // visible control owns focus so the remote never lands on <body> or a removed element.
  window.zorviTvRestoreFocus = () => {
    if (overlay && !overlay.isConnected) updatePlayer();
    const active = document.activeElement;
    const usable = active && active !== document.body && active.isConnected &&
      active.getClientRects().length && !active.closest('[hidden],[inert]');
    if (usable && !(overlay && active === activeMedia && embed?.commandable)) return true;
    if (!modal.hidden) { languageSelect.focus({ preventScroll: true }); return true; }
    if (overlay) {
      showControls();
      (transport?.primary || overlay.querySelector('button'))?.focus({ preventScroll: true });
      return true;
    }
    restoreBrowsingFocus();
    return true;
  };

  // CineSrc is driven through postMessage, so its iframe must never keep remote focus: arrow
  // keys sent into a cross-origin frame never reach these handlers. (Alternate providers are
  // focused on purpose with the "Player" button; Back brings focus out of them.)
  window.addEventListener('blur', () => setTimeout(() => {
    if (overlay?.isConnected && embed?.commandable && activeMedia && document.activeElement === activeMedia) {
      showControls();
      transport?.primary.focus({ preventScroll: true });
    }
  }, 0));

  function showControls() {
    if (!overlay) return;
    clearTimeout(hideControlsTimer);
    overlay.classList.remove('tv-controls-hidden');
    if (isPlaying()) {
      hideControlsTimer = setTimeout(() => {
        if (overlay && !overlay.classList.contains('tv-options-open') && !overlay.querySelector('.zpv-binge')) {
          overlay.classList.add('tv-controls-hidden');
        }
      }, 5200);
    }
  }

  function setOptions(open) {
    overlay.classList.toggle('tv-options-open', open);
    $('tvOptions')?.setAttribute('aria-expanded', String(open));
    showControls();
    if (open) overlay.querySelector('#zpv-change')?.focus();
  }

  async function nextEpisode(button) {
    const player = overlay;
    const id = currentDetail?.match(/^tv-(\d+)$/)?.[1];
    const seasonField = player.querySelector('[data-episode=season]');
    const episodeField = player.querySelector('[data-episode=episode]');
    const season = Number(seasonField.value);
    const episode = Number(episodeField.value);
    const status = player.querySelector('.tv-transport-status');
    button.setAttribute('aria-busy', 'true');
    try {
      const path = '/api/media/tv/' + id;
      const episodeNumbers = data => (data.episodes || data.season?.episodes || [])
        .map(item => Number(item.episode_number ?? item.episodeNumber)).filter(positive).sort((a, b) => a - b);
      const seasonData = await api(path + '/season/' + season);
      let nextSeason = season;
      let nextNumber = episodeNumbers(seasonData).find(number => number > episode);
      if (!nextNumber) {
        const details = await api(path);
        nextSeason = (details.seasons || []).filter(item => item.season_number > season && item.episode_count > 0)
          .map(item => item.season_number).sort((a, b) => a - b)[0];
        if (nextSeason) nextNumber = episodeNumbers(await api(path + '/season/' + nextSeason))[0];
      }
      if (overlay !== player || !button.isConnected || Number(seasonField.value) !== season || Number(episodeField.value) !== episode) return;
      if (!nextNumber) {
        status.textContent = 'You’re on the latest episode.';
        return;
      }
      seasonField.value = String(nextSeason);
      episodeField.value = String(nextNumber);
      episodeField.dispatchEvent(new Event('change'));
      // Switching episode rebuilds the player; keep remote focus on a visible player control.
      requestAnimationFrame(() => window.zorviTvRestoreFocus());
      setTimeout(() => window.zorviTvRestoreFocus(), 1500);
    } catch {
      if (button.isConnected) status.textContent = 'Couldn’t load the next episode. Try again.';
    } finally {
      button.removeAttribute('aria-busy');
    }
  }

  function isPlaying() {
    return embed ? embed.playing : activeMedia?.tagName === 'VIDEO' && !activeMedia.paused && !activeMedia.ended;
  }

  function sendEmbed(command, args = []) {
    activeMedia.contentWindow?.postMessage({ type: 'cinesrc:command', command, args }, embedOrigin);
  }

  function seekTo(time) {
    if (!Number.isFinite(time) || !activeMedia?.isConnected) return;
    if (embed) {
      if (!embed.commandable || !embed.ready || !embed.duration) return;
      embed.time = Math.max(0, Math.min(embed.duration, time));
      sendEmbed('seek', [embed.time]);
    } else if (activeMedia.seekable.length) {
      const ranges = activeMedia.seekable;
      activeMedia.currentTime = Math.max(ranges.start(0), Math.min(ranges.end(ranges.length - 1), time));
    }
    renderTimeline();
  }

  function mediaAction(action) {
    if (!activeMedia?.isConnected || !['play', 'pause', 'toggle', 'rewind', 'forward'].includes(action)) return false;
    showControls();
    if (embed && !embed.commandable) return false;
    if (action === 'rewind' || action === 'forward') {
      seekTo((embed?.time ?? activeMedia.currentTime) + (action === 'rewind' ? -10 : 10));
      return true;
    }
    if (action === 'toggle') action = isPlaying() ? 'pause' : 'play';
    if (embed) {
      embed.pending = embed.ready ? null : action;
      if (embed.ready) sendEmbed(action);
      if (action === 'play') {
        transport.status.textContent = 'Starting playback…';
        clearTimeout(embed.timeout);
        const current = embed;
        embed.timeout = setTimeout(() => {
          if (embed === current && !embed.playing) transport.status.textContent = 'Video is taking too long. Open More to retry.';
        }, 15000);
      }
    } else if (action === 'play') {
      activeMedia.play().catch(() => {});
    } else {
      activeMedia.pause();
    }
    return true;
  }
  window.zorviTvMedia = mediaAction;
  window.zorviTvSession = () => {
    if (!activeMedia?.isConnected || (embed && !embed.commandable)) return '';
    return isPlaying() ? 'playing' : 'paused';
  };

  function timeLabel(value) {
    const seconds = Math.floor(Math.max(0, value));
    const minutes = Math.floor(seconds / 60);
    return (minutes >= 60 ? Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') : minutes) +
      ':' + String(seconds % 60).padStart(2, '0');
  }

  function renderTimeline() {
    if (!transport) return;
    const time = (embed?.time ?? activeMedia.currentTime) || 0;
    const duration = (embed?.duration ?? activeMedia.duration) || 0;
    const seekable = Number.isFinite(duration) && duration > 0 && (!embed || embed.ready);
    transport.timeline.disabled = !seekable || Boolean(embed && !embed.commandable);
    transport.timeline.max = seekable ? duration : 1;
    transport.timeline.value = seekable ? time : 0;
    transport.timeline.style.setProperty('--tv-fill', (seekable ? Math.min(100, 100 * time / duration) : 0) + '%');
    transport.timeline.setAttribute('aria-valuetext', timeLabel(time));
    const label = timeLabel(time) + ' / ' + (seekable ? timeLabel(duration) : '–:––');
    if (transport.clock.textContent !== label) transport.clock.textContent = label;
  }

  function syncPlayState() {
    const external = embed && !embed.commandable;
    const label = external ? 'Open embedded player' : isPlaying() ? 'Pause' : 'Play';
    transport.primary.setAttribute('aria-label', label);
    transport.primary.textContent = label === 'Pause' ? 'Ⅱ' : '▶';
    showControls();
  }

  window.addEventListener('message', event => {
    if (!embed || !activeMedia?.isConnected || event.origin !== embed.origin ||
        event.source !== activeMedia.contentWindow || !event.data || typeof event.data !== 'object') return;
    const data = embed.commandable ? event.data : event.data.type === 'PLAYER_EVENT' ? event.data.data : null;
    if (!data || typeof data !== 'object') return;
    const { currentTime, duration } = data;
    const type = embed.commandable ? data.type : 'cinesrc:' + data.event;
    if (type === 'cinesrc:ready') {
      embed.ready = true;
      if (embed.pending) {
        sendEmbed(embed.pending);
        embed.pending = null;
      }
    } else if (type === 'cinesrc:play' || type === 'cinesrc:pause' || type === 'cinesrc:ended') {
      embed.ready = true;
      embed.playing = type === 'cinesrc:play';
      clearTimeout(embed.timeout);
      transport.status.textContent = '';
      syncPlayState();
    } else if (type === 'cinesrc:error') {
      embed.playing = false;
      clearTimeout(embed.timeout);
      transport.status.textContent = 'Video couldn’t start. Open More to retry.';
      syncPlayState();
    } else if (!['cinesrc:timeupdate', 'cinesrc:loadedmetadata', 'cinesrc:seeked'].includes(type)) return;
    if (Number.isFinite(currentTime) && currentTime >= 0) embed.time = currentTime;
    if (Number.isFinite(duration) && duration > 0) {
      embed.duration = duration;
      if (embed.ready && transport.status.textContent === 'Loading video…') transport.status.textContent = '';
    }
    renderTimeline();
  });

  // Always release the browse shell when the player closes, even if the
  // MutationObserver or history callback is delayed by Amazon WebView.
  function restoreBrowsingFocus() {
    tvShell.removeAttribute('inert');
    // Un-hide the browse shell before focusing it (hidden elements cannot take focus).
    document.documentElement.classList.remove('tv-playing');
    clearTimeout(hideControlsTimer);
    const target = browseFocus?.isConnected && !browseFocus.closest('[hidden]')
      ? browseFocus : document.querySelector('[data-tv-view="home"]');
    if (target && !document.querySelector('.zpv-overlay')) {
      target.focus({ preventScroll: true });
    }
  }
  document.addEventListener('zorvi:player-closed', () => {
    restoreBrowsingFocus();
    // Let the observer reconcile the removed overlay without relying on
    // browser-history events to restore focus.
    updatePlayer();
  });

  function updatePlayer() {
    const next = document.querySelector('.zpv-overlay');
    if (next === overlay && !next) return;
    const closing = !next && overlay;
    const opening = next && !overlay;
    // Update the player state FIRST. Previously a ReferenceError in the close branch
    // (refreshProgress no longer exists) left `overlay` pointing at the removed player, and the
    // key handler then swallowed every Enter/arrow press: the catalogue looked frozen.
    overlay = next;
    if (closing) {
      restoreBrowsingFocus();
      // Clear the modal marker without triggering another navigation event.
      // history.back() can cause a second Back press or stale overlay state
      // in Amazon WebView, leaving the interface unresponsive.
      if (history.state?.zorviTvPlayer) {
        const state = { ...history.state };
        delete state.zorviTvPlayer;
        history.replaceState(state, '', location.href);
      }
      // Continue Watching was already updated when playback started (rememberTitle). Do not
      // re-render it here: that would replace the card the player is about to re-focus.
    } else if (opening) {
      tvShell.setAttribute('inert', '');
      // Fire TV video is drawn underneath the page; see .tv-playing in zorvi-tv.css.
      document.documentElement.classList.add('tv-playing');
      if (!inZorviApp && !history.state?.zorviTvPlayer) history.pushState({ zorviTvPlayer: true }, '');
    }
    if (!overlay) {
      activeMedia = null;
      clearTimeout(embed?.timeout);
      embed = null;
      transport = null;
      movieQuality = '720';
      clearTimeout(hideControlsTimer);
      return;
    }
    const home = overlay.querySelector('.zpv-brand');
    if (home && home.getAttribute('href') !== '/tv') home.href = '/tv';
    const media = overlay.querySelector('.zpv-screen iframe, .zpv-screen video');
    if (media === activeMedia) return;
    const changedSource = Boolean(activeMedia);
    activeMedia = media;
    clearTimeout(embed?.timeout);
    embed = null;
    transport = null;
    overlay.querySelector('.tv-player-transport')?.remove();
    overlay.querySelector('.tv-quality-option')?.remove();
    if (!media) return;
    const panel = element('div', 'tv-player-transport');
    const center = element('div', 'tv-transport-center');
    const footer = element('div', 'tv-transport-footer');
    const row = element('div', 'tv-timeline-row');
    const timeline = element('input', 'tv-timeline');
    timeline.type = 'range';
    timeline.min = 0;
    timeline.step = 'any';
    timeline.setAttribute('aria-label', 'Playback position');
    timeline.addEventListener('input', () => seekTo(Number(timeline.value)));
    const clock = element('span', 'tv-timeline-clock');
    const status = element('p', 'tv-transport-status');
    status.setAttribute('role', 'status');
    row.append(timeline, clock);

    function control(parent, label, action, symbol = label) {
      const button = element('button', 'zpv-btn', symbol);
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.addEventListener('click', action);
      parent.append(button);
      return button;
    }
    const rewind = control(center, 'Rewind 10 seconds', () => mediaAction('rewind'), '↶ 10');
    const primary = control(center, 'Play', () => {
      if (embed && !embed.commandable) {
        // External providers own their playback controls. Do not pretend a cross-origin
        // iframe accepts the same commands as our own video element.
        activeMedia.focus({ preventScroll: true });
      } else mediaAction('toggle');
    }, '▶');
    primary.id = 'tvPlayerControls';
    primary.classList.add('tv-player-primary');
    const forward = control(center, 'Forward 10 seconds', () => mediaAction('forward'), '10 ↷');
    control(footer, 'Back', closeView);
    transport = { primary, status, timeline, clock };
    if (media.tagName === 'VIDEO') {
      overlay.classList.remove('tv-external-controls');
      media.controls = false;
      const skip = overlay.querySelector('.zpv-skip');
      if (skip) footer.append(skip);
      for (const event of ['play', 'pause', 'ended']) {
        media.addEventListener(event, () => { if (activeMedia === media) syncPlayState(); });
      }
      for (const event of ['loadedmetadata', 'durationchange', 'timeupdate']) {
        media.addEventListener(event, () => { if (activeMedia === media) renderTimeline(); });
      }
    } else {
      media.tabIndex = -1;
      const origin = new URL(media.src).origin;
      const commandable = origin === embedOrigin;
      embed = { origin, commandable, time: 0, duration: 0, playing: false, ready: false, pending: null };
      overlay.classList.toggle('tv-external-controls', !commandable);
      rewind.hidden = forward.hidden = !commandable;
      if (!commandable) center.classList.add('tv-external-center');
      status.textContent = 'Loading video…';
      const current = embed;
      embed.timeout = setTimeout(() => {
        if (embed === current && !embed.playing) status.textContent = 'Video hasn’t started. Open More to change source.';
      }, 15000);
      if (commandable && overlay.querySelector('[data-episode=episode]')) {
        control(footer, 'Skip Intro (approximately 85 seconds)', () => seekTo(embed.time + 85), 'Skip Intro (~85s)');
      } else if (commandable && currentDetail?.startsWith('movie-')) {
        const actions = overlay.querySelector('.zpv-actions');
        const retry = actions.querySelector(':scope > button');
        const quality = movieQuality === '720' ? '480' : '720';
        const button = control(actions, 'Try ' + quality + 'p', () => {
          movieQuality = quality;
          retry.click();
        });
        button.classList.add('tv-quality-option');
      }
    }
    if (overlay.querySelector('[data-episode=episode]')) {
      const next = control(footer, 'Next Episode', () => {
        if (!next.hasAttribute('aria-busy')) void nextEpisode(next);
      });
      next.id = 'tvNextEpisode';
    }
    if (embed && !embed.commandable) {
      const openExternal = control(footer, 'Focus embedded player', () => {
        showControls();
        activeMedia?.focus({ preventScroll: true });
      }, 'Player');
      openExternal.classList.add('tv-external-open');
      // The bottom action does not cover a provider's Play button.
    }
    const options = control(footer, 'More', () => {
      const open = !overlay.classList.contains('tv-options-open');
      setOptions(open);
      if (!open) options.focus({ preventScroll: true });
    });
    options.id = 'tvOptions';
    options.setAttribute('aria-expanded', String(overlay.classList.contains('tv-options-open')));
    panel.append(center, row, footer, status);
    overlay.append(panel);
    if (changedSource) setOptions(false);
    renderTimeline();
    syncPlayState();
    if (!overlay.contains(document.activeElement) ||
        document.activeElement === media || document.activeElement === overlay.querySelector('.zpv-utilities button')) {
      primary.focus({ preventScroll: true });
    }
  }
  tvShell.addEventListener('focusin', event => { browseFocus = event.target; });
  new MutationObserver(updatePlayer).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('popstate', () => {
    if (overlay && !history.state?.zorviTvPlayer) closeView();
  });

  function transportDirection(focused, key, options) {
    const center = focused.closest('.tv-transport-center');
    const footer = focused.closest('.tv-transport-footer');
    const onTimeline = focused === transport.timeline;
    if (!center && !footer && !onTimeline) return undefined;
    const more = $('tvOptions');
    const timeline = transport.timeline.disabled ? null : transport.timeline;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const row = options.filter(node => (center || footer)?.contains(node));
      return row[row.indexOf(focused) + (key === 'ArrowLeft' ? -1 : 1)] || null;
    }
    if (key === 'ArrowUp') return footer ? timeline || transport.primary : onTimeline ? transport.primary : null;
    return center ? timeline || more : onTimeline ? more : null;
  }

  function directionTarget(key) {
    const focused = document.activeElement;
    const menu = overlay?.querySelector('#zpv-source-menu');
    const scope = menu && !menu.hidden ? menu : overlay || document.querySelector('.tv-shell');
    const options = [...scope.querySelectorAll('button:not(:disabled),a[href],input:not([type=hidden]):not(:disabled)')]
      .filter(node => node.getClientRects().length && getComputedStyle(node).visibility === 'visible' &&
        (!document.fullscreenElement || document.fullscreenElement.contains(node)));
    if (!options.includes(focused)) return options[0];
    // From the navigation rail, Right should enter content rather than jump
    // between unrelated controls in the rail. Left returns to the active tab.
    if (!overlay && focused.closest('.tv-header') && key === 'ArrowRight') {
      return document.querySelector('#detailWatch:not([hidden])') ||
        document.querySelector('.tv-shelves .tv-card') ||
        document.querySelector('.tv-search:not([hidden]) input');
    }
    if (!overlay && !focused.closest('.tv-header') && key === 'ArrowLeft') {
      // Left moves through the content first. Only the first card of a row (or a control
      // with nothing to its left) hands focus to the side menu, landing on the active tab.
      const row = focused.closest('.tv-row');
      if (row && view !== 'search') {
        const previous = focused.previousElementSibling;
        if (previous && options.includes(previous)) return previous;
      } else {
        const inside = nearest(focused, key, options.filter(node => !node.closest('.tv-header')));
        if (inside) return inside;
      }
      const rail = options.filter(node => node.closest('.tv-header'));
      const r = focused.getBoundingClientRect();
      return rail.find(node => node.getAttribute('aria-current') === 'page') ||
        rail.sort((a, b) => Math.abs(a.getBoundingClientRect().top - r.top) -
          Math.abs(b.getBoundingClientRect().top - r.top))[0] || null;
    }
    if (transport && !overlay.classList.contains('tv-options-open')) {
      const target = transportDirection(focused, key, options);
      if (target !== undefined) return target;
    }
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const direction = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
    const row = focused.closest('.tv-row, .zpv-picker-list');
    if (view !== 'search' && row?.classList.contains('tv-row') && horizontal) {
      const sibling = direction === 1 ? focused.nextElementSibling : focused.previousElementSibling;
      if (sibling && options.includes(sibling)) return sibling;
    }
    return nearest(focused, key, options);
  }

  // Closest control in the pressed direction, preferring ones in line with the focused control.
  function nearest(focused, key, options) {
    const current = focused.getBoundingClientRect();
    const x = current.left + current.width / 2;
    const y = current.top + current.height / 2;
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
    const direction = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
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
    // Self-heal if the player element disappeared without a close notification.
    if ((overlay && !overlay.isConnected) ||
        (!document.querySelector('.zpv-overlay') && (tvShell.hasAttribute('inert') ||
          document.documentElement.classList.contains('tv-playing')))) {
      updatePlayer();
      restoreBrowsingFocus();
    }
    const editing = event.target.matches?.('input,textarea,[contenteditable=true]');
    if (['Escape', 'BrowserBack', 'GoBack'].includes(key) || (key === 'Backspace' && !editing)) {
      if (closeView()) { event.preventDefault(); event.stopImmediatePropagation(); }
      return;
    }
    if (!modal.hidden) {
      if (['ArrowUp','ArrowDown'].includes(key) && !event.target.matches?.('select')) {
        const fields = [...modal.querySelectorAll('select,button')].filter(el => el.getClientRects().length);
        const index = fields.indexOf(document.activeElement);
        const next = fields[Math.max(0,Math.min(fields.length - 1,index + (key === 'ArrowDown' ? 1 : -1)))];
        if (next) { event.preventDefault(); next.focus({preventScroll:true}); }
      }
      return;
    }
    const action = { MediaPlayPause: 'toggle', MediaPlay: 'play', MediaPause: 'pause',
      MediaRewind: 'rewind', MediaFastForward: 'forward' }[key];
    if (action && mediaAction(action)) {
      event.preventDefault();
      return;
    }
    if (overlay && (key === 'Enter' || key.startsWith('Arrow'))) {
      const hidden = overlay.classList.contains('tv-controls-hidden');
      showControls();
      if (hidden) {
        if (key === 'Enter' && !mediaAction('toggle')) transport?.primary.focus({ preventScroll: true });
        else $('tvPlayerControls')?.focus({ preventScroll: true });
        event.preventDefault();
        return;
      }
      if (!overlay.contains(document.activeElement)) {
        // Focus escaped the player (e.g. a control was re-rendered): bring it back first.
        transport?.primary.focus({ preventScroll: true });
        event.preventDefault();
        return;
      }
    }
    if (event.altKey || event.ctrlKey || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return;
    if (editing && ['ArrowLeft', 'ArrowRight'].includes(key)) return;
    if (event.target === transport?.timeline && ['ArrowLeft', 'ArrowRight'].includes(key)) {
      event.preventDefault();
      mediaAction(key === 'ArrowLeft' ? 'rewind' : 'forward');
      return;
    }
    if (event.target.matches?.('video')) return;
    const next = directionTarget(key);
    event.preventDefault();
    if (next) {
      next.focus({ preventScroll: true });
      if (!next.closest('.tv-header')) next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, true);

  restoreRecent();
  renderView();
  document.querySelector('[data-tv-view=home]').focus({ preventScroll: true });
  if (preferences) void loadCatalog();
  else openLanguageSettings(true);
})();
