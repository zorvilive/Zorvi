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
  const listToggle = $('tvMyListToggle');
  const myListKey = 'zorvi:tv:my-list-v1';
  const genreNames = { 28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
    99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror',
    10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi', 10770: 'TV Movie', 53: 'Thriller',
    10752: 'War', 37: 'Western', 10759: 'Action & Adventure', 10762: 'Kids', 10763: 'News',
    10764: 'Reality', 10765: 'Sci-Fi & Fantasy', 10766: 'Soap', 10767: 'Talk', 10768: 'War & Politics' };
  let myList = [];
  let pendingResume = null;
  let activeShelf = null;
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
      poster: raw.poster_path, backdrop: raw.backdrop_path, year: (raw.release_date || raw.first_air_date || '').slice(0, 4),
      rating: typeof raw.vote_average === 'number' && raw.vote_average > 0 ? Math.min(10, raw.vote_average) : 0,
      genres: Array.isArray(raw.genre_ids) ? raw.genre_ids.filter(Number.isInteger).slice(0, 3) : []
    };
  }

  function titleKey(item) { return item.type + '-' + item.id; }
  function positive(number) { return Number.isInteger(number) && number > 0; }
  function subtitle(item) {
    return [item.type === 'movie' ? 'Movie' : 'Series', item.year].filter(Boolean).join(' · ');
  }
  function icon(id) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + id);
    svg.append(use);
    return svg;
  }
  function validEntry(item) {
    return item && ['tv', 'movie'].includes(item.type) && Number.isSafeInteger(item.id) && typeof item.name === 'string';
  }
  function recentEntry(item) {
    return item ? recent.find(other => titleKey(other) === titleKey(item)) : undefined;
  }
  function saveRecent() {
    try { localStorage.setItem(recentKey, JSON.stringify(recent)); } catch {}
  }
  function timeLeft(entry) {
    const minutes = Math.max(1, Math.round((entry.duration - entry.time) / 60));
    return minutes < 60 ? minutes + ' min left' : Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm left';
  }
  function runtimeLabel(minutes) {
    return minutes < 60 ? minutes + 'm' : Math.floor(minutes / 60) + 'h ' + (minutes % 60) + 'm';
  }

  // Certification, seasons and runtime come from the details route; fetched once per title.
  const details = new Map();
  function titleDetails(item) {
    const key = titleKey(item);
    if (!details.has(key)) {
      details.set(key, api(`/api/media/${item.type}/${item.id}`).then(data => {
        const region = preferences?.region || 'US';
        let certification = '';
        if (item.type === 'tv') {
          const list = Array.isArray(data.content_ratings?.results) ? data.content_ratings.results : [];
          certification = (list.find(row => row.iso_3166_1 === region && row.rating) ||
            list.find(row => row.iso_3166_1 === 'US' && row.rating) || list.find(row => row.rating))?.rating || '';
        } else {
          const list = Array.isArray(data.release_dates?.results) ? data.release_dates.results : [];
          const pick = code => list.find(row => row.iso_3166_1 === code)?.release_dates?.find(date => date.certification)?.certification;
          certification = pick(region) || pick('US') || pick('GB') || '';
        }
        return {
          certification: typeof certification === 'string' ? certification.slice(0, 10) : '',
          seasons: Number.isInteger(data.number_of_seasons) ? data.number_of_seasons : 0,
          runtime: Number.isInteger(data.runtime) && data.runtime > 0 ? data.runtime : 0,
          rating: typeof data.vote_average === 'number' && data.vote_average > 0 ? Math.min(10, data.vote_average) : 0,
          genres: Array.isArray(data.genres) ? data.genres.map(genre => genreNames[genre?.id] || genre?.name)
            .filter(name => typeof name === 'string').slice(0, 3) : []
        };
      }).catch(() => { details.delete(key); return null; }));
    }
    return details.get(key);
  }

  function renderFacts(item, extra) {
    const known = byTitle.get(titleKey(item)) || {};
    const parts = [];
    const rating = extra?.rating || item.rating || known.rating || 0;
    if (rating > 0) {
      const chip = element('span', 'tv-rating');
      chip.append(icon('i-star'), document.createTextNode(rating.toFixed(1)));
      parts.push(chip);
    }
    const year = item.year || known.year;
    if (year) parts.push(element('span', '', year));
    if (extra?.certification) parts.push(element('span', '', extra.certification));
    if (item.type === 'tv' && extra?.seasons) parts.push(element('span', '', extra.seasons + (extra.seasons === 1 ? ' Season' : ' Seasons')));
    if (item.type === 'movie' && extra?.runtime) parts.push(element('span', '', runtimeLabel(extra.runtime)));
    const facts = $('tvMeta');
    facts.replaceChildren();
    parts.forEach((part, index) => {
      if (index) facts.append(element('i', 'tv-sep'));
      facts.append(part);
    });
    facts.hidden = !parts.length;
    const ids = item.genres?.length ? item.genres : known.genres || [];
    const names = extra?.genres?.length ? extra.genres : ids.map(id => genreNames[id]).filter(Boolean);
    $('tvGenres').replaceChildren(...names.slice(0, 3).map(name => element('span', 'tv-genre', name)));
    $('tvGenres').hidden = !names.length;
  }

  function syncHeroActions() {
    watch.hidden = listToggle.hidden = !selected;
    if (!selected) return;
    const entry = recentEntry(selected);
    watch.querySelector('span').textContent = selected.resume || entry ? 'Resume Watching' : 'Play';
    const listed = inMyList(selected);
    listToggle.querySelector('use').setAttribute('href', listed ? '#i-check' : '#i-plus');
    listToggle.setAttribute('aria-pressed', String(listed));
  }

  let detailTimer;
  function showTitle(item) {
    if (selected === item) { syncHeroActions(); return; }
    selected = item;
    const name = item?.name || 'Zorvi TV';
    const title = $('detailTitle');
    const words = name.trim().split(/\s+/);
    title.replaceChildren();
    if (words.length > 1) {
      // Last word in the Zorvi gradient; short titles put it on its own line.
      title.append(document.createTextNode(words.slice(0, -1).join(' ') + ' '));
      const accent = element('span', 'tv-title-accent', words[words.length - 1]);
      if (name.length > 14 && words.slice(0, -1).join(' ').length <= 16) accent.classList.add('tv-own-line');
      title.append(accent);
    } else title.append(document.createTextNode(name));
    // Any title that wraps to two lines uses the smaller size, so the kicker never rides up under the header.
    title.classList.toggle('tv-title-long', name.length > 14 || (name.length > 13 && words.length === 1));
    title.classList.toggle('tv-title-xlong', name.length > 36);
    $('tvKicker').textContent = !item ? 'Zorvi TV' : item.type === 'tv' ? 'Series on Zorvi' : 'Film on Zorvi';
    const known = item && byTitle.get(titleKey(item));
    const synopsis = item?.synopsis || known?.synopsis || '';
    $('tvDescription').textContent = synopsis;
    $('tvDescription').hidden = !synopsis;
    clearTimeout(detailTimer);
    if (item) {
      renderFacts(item, null);
      detailTimer = setTimeout(() => titleDetails(item).then(extra => {
        if (extra && selected === item) renderFacts(item, extra);
      }), 300);
      const backdrop = image(item.backdrop || known?.backdrop, 'w1280');
      background.classList.remove('tv-loaded');
      background.hidden = !backdrop;
      if (backdrop) background.src = backdrop;
      else background.removeAttribute('src');
      const poster = image(item.poster, 'w500');
      if (poster) $('heroPoster').src = poster;
      else $('heroPoster').removeAttribute('src');
    } else {
      $('tvMeta').hidden = $('tvGenres').hidden = true;
      background.hidden = true;
      background.removeAttribute('src');
    }
    syncHeroActions();
  }
  background.addEventListener('load', () => background.classList.add('tv-loaded'));
  background.addEventListener('error', () => { background.hidden = true; });

  function openTitle(item) {
    showTitle(item);
    watch.click();
  }
  // Capture runs before the existing player's capture listener: choose the episode and
  // resume point from this device's Continue Watching entry.
  document.addEventListener('click', event => {
    if (!selected || !event.target.closest?.('#detailWatch')) return;
    const source = recentEntry(selected) || selected;
    currentDetail = titleKey(selected);
    currentSeason = source.season || 1;
    currentEpisode = source.episode || 1;
    pendingResume = source.time > 30 && source.duration > 0 && source.time < source.duration - 60
      ? { key: currentDetail, season: source.season || 0, episode: source.episode || 0, time: source.time } : null;
    rememberTitle(selected);
  }, true);

  function makeCard(item) {
    const button = element('button', 'tv-card');
    button.type = 'button';
    button.dataset.titleKey = titleKey(item);
    const episode = item.type === 'tv' && item.resume && item.season ? `S${item.season} · E${item.episode}` : '';
    button.setAttribute('aria-label', `${item.resume ? 'Resume' : 'Play'} ${item.name}${episode ? ', season ' + item.season + ' episode ' + item.episode : ''}`);
    const artwork = element('span', 'tv-card-art');
    const source = image(item.backdrop || byTitle.get(titleKey(item))?.backdrop, 'w780') || image(item.poster, 'w342');
    if (source) {
      const thumbnail = element('img');
      thumbnail.src = source;
      thumbnail.alt = '';
      thumbnail.loading = 'lazy';
      thumbnail.addEventListener('error', () => thumbnail.remove(), { once: true });
      artwork.append(thumbnail);
    }
    const info = element('span', 'tv-card-info');
    const sub = element('span', 'tv-card-sub');
    if (episode) {
      sub.append(element('b', '', episode));
      if (item.episodeName) sub.append(document.createTextNode(item.episodeName));
    } else sub.textContent = subtitle(item);
    info.append(element('strong', '', item.name), sub);
    if (item.resume && item.progress > 0 && item.duration > 0) {
      const progress = element('span', 'tv-card-progress');
      const track = element('span', 'tv-card-bar');
      const bar = element('i');
      bar.style.width = Math.max(2, Math.min(100, item.progress * 100)) + '%';
      track.append(bar);
      progress.append(track, element('em', '', timeLeft(item)));
      info.append(progress);
    }
    button.append(artwork, info);
    button.addEventListener('focus', () => showTitle(item));
    button.addEventListener('click', () => openTitle(item));
    return button;
  }

  function updateArrows(row) {
    const wrap = row.parentElement;
    wrap?.classList.toggle('tv-can-left', row.scrollLeft > 4);
    wrap?.classList.toggle('tv-can-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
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
      row.addEventListener('scroll', () => updateArrows(row), { passive: true });
      const arrows = [['tv-prev', 'i-left', -1], ['tv-next', 'i-right', 1]].map(([name, glyph, step]) => {
        const arrow = element('span', 'tv-row-arrow ' + name);
        arrow.setAttribute('aria-hidden', 'true');
        arrow.append(icon(glyph));
        arrow.addEventListener('click', () => row.scrollBy({ left: step * row.clientWidth * 0.8 }));
        return arrow;
      });
      section.append(arrows[0], row, arrows[1]);
      requestAnimationFrame(() => updateArrows(row));
    }
    return section;
  }

  // One shelf is shown at a time below the hero; the focused shelf slides into place.
  function syncTrack() {
    if (view === 'search' || !activeShelf?.isConnected || activeShelf.parentElement !== shelves) {
      activeShelf = null;
      shelves.style.transform = '';
      return;
    }
    shelves.style.transform = activeShelf.offsetTop ? `translateY(${-activeShelf.offsetTop}px)` : '';
  }
  function reveal(node) {
    if (!(node instanceof Element) || !shelves.contains(node)) return;
    if (view === 'search') {
      node.scrollIntoView({ block: 'nearest' });
      return;
    }
    activeShelf = node.closest('.tv-shelf');
    syncTrack();
    const row = node.closest('.tv-row');
    if (row && node.parentElement === row) {
      // The focused card leads the row, as in the reference design.
      row.scrollTo({ left: Math.max(0, node.offsetLeft - row.firstElementChild.offsetLeft) });
    }
  }
  function entryCard(section) {
    const row = section?.querySelector('.tv-row');
    if (!row) return null;
    const start = row.firstElementChild.offsetLeft + row.scrollLeft - 2;
    return [...row.children].find(card => card.offsetLeft >= start) || row.firstElementChild;
  }

  function rememberTitle(item) {
    if (!item) return;
    const existing = recentEntry(item);
    const entry = { ...(existing || {}), ...item, resume: true };
    for (const field of ['season', 'episode', 'episodeName', 'time', 'duration', 'progress']) {
      if (existing && existing[field] !== undefined) entry[field] = existing[field];
    }
    recent = [entry, ...recent.filter(other => titleKey(other) !== titleKey(item))].slice(0, 15);
    saveRecent();
    if (view === 'home') updateResume();
  }
  function updateResume() {
    if (view !== 'home') return;
    const previous = $('tvResume');
    const focused = previous?.contains(document.activeElement) ? document.activeElement.dataset.titleKey : null;
    if (!recent.length) {
      previous?.remove();
      syncTrack();
      return;
    }
    const section = shelf('Continue Watching', recent, '');
    section.id = 'tvResume';
    if (previous) previous.replaceWith(section);
    else shelves.prepend(section);
    if (activeShelf === previous) activeShelf = section;
    syncTrack();
    if (focused) {
      const replacement = [...section.querySelectorAll('.tv-card')].find(button => button.dataset.titleKey === focused);
      (replacement || document.querySelector('[data-tv-view=home]'))?.focus({ preventScroll: true });
    }
  }

  function restoreMyList() {
    try {
      const stored = JSON.parse(localStorage.getItem(myListKey) || '[]');
      myList = Array.isArray(stored) ? stored.filter(validEntry).slice(0, 60) : [];
    } catch { myList = []; }
  }
  function inMyList(item) {
    return Boolean(item) && myList.some(other => titleKey(other) === titleKey(item));
  }
  listToggle.addEventListener('click', () => {
    if (!selected) return;
    const key = titleKey(selected);
    if (inMyList(selected)) myList = myList.filter(other => titleKey(other) !== key);
    else {
      const { resume, time, duration, progress, season, episode, episodeName, ...clean } = selected;
      myList = [clean, ...myList].slice(0, 60);
    }
    try { localStorage.setItem(myListKey, JSON.stringify(myList)); } catch {}
    syncHeroActions();
    if (view === 'mylist') renderView();
  });

  // Extra rows that match the web site's categories (/api/collections and /api/browse).
  // They load in the background; rows that arrive while a row is focused are added
  // at the bottom, so focus and the shelf track never jump.
  const genreRows = {
    movies: [[28,'Action'],[12,'Adventure'],[16,'Animation'],[35,'Comedy'],[80,'Crime'],[18,'Drama'],[10751,'Family'],
      [14,'Fantasy'],[27,'Horror'],[9648,'Mystery'],[10749,'Romance'],[878,'Sci-Fi'],[53,'Thriller']],
    series: [[10759,'Action & Adventure'],[16,'Animation'],[35,'Comedy'],[80,'Crime'],[99,'Documentary'],[18,'Drama'],
      [10751,'Family'],[9648,'Mystery'],[10765,'Sci-Fi & Fantasy'],[10768,'War & Politics']]
  };
  const extraRows = { christmas: [], homeCollections: [], seriesCollections: [], movies: [], series: [] };
  const extraLoads = {};
  let collectionsLoad = null;
  let collectionsReady = false;
  const christmasSeason = (() => {
    const today = new Date();
    return today.getMonth() >= 10 || (today.getMonth() === 0 && today.getDate() <= 6);
  })();
  const smallWords = new Set(['a','an','and','the','of','to','in','on','for','or']);
  const headingCase = text => String(text || '').toLowerCase().split(' ')
    .map((word, index, words) => index && index < words.length - 1 && smallWords.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  function indexTitles(items) {
    for (const item of items) if (!byTitle.has(titleKey(item))) byTitle.set(titleKey(item), item);
  }
  function extraSections(name) {
    return extraRows[name].map(row => shelf(row.title, row.items, ''));
  }
  function lateRows(kind) {
    if (view === 'search' || view === 'mylist' || (kind && view !== kind)) return;
    if (!shelves.contains(document.activeElement)) { renderView(); return; }
    shelves.append(...(kind ? extraSections(kind)
      : view === 'home' ? [...extraSections('christmas'), ...extraSections('homeCollections')]
      : view === 'movies' ? extraSections('christmas') : extraSections('seriesCollections')));
  }
  function loadCollections() {
    collectionsLoad ||= api('/api/collections').then(data => {
      for (const group of Array.isArray(data?.collections) ? data.collections : []) {
        const items = (Array.isArray(group?.results) ? group.results : [])
          // Keep the festive row family-friendly: no horror titles (genre 27).
          .filter(row => group.id !== 'christmas' || !(Array.isArray(row?.genre_ids) && row.genre_ids.includes(27)))
          .map(row => catalogTitle(row, group.type === 'tv' ? 'tv' : 'movie')).filter(Boolean);
        if (!items.length) continue;
        indexTitles(items);
        const row = { title: headingCase(group.title), items };
        if (group.id === 'christmas') { if (christmasSeason) extraRows.christmas.push(row); }
        else (group.type === 'tv' ? extraRows.seriesCollections : extraRows.homeCollections).push(row);
      }
      collectionsReady = true;
    }).catch(() => { collectionsLoad = null; });
    return collectionsLoad;
  }
  function loadGenreRows(kind) {
    if (extraLoads[kind]) return;
    const hint = kind === 'movies' ? 'movie' : 'tv';
    extraLoads[kind] = Promise.all(genreRows[kind].map(async ([genre, title]) => {
      try {
        const data = await api(`/api/browse/${kind}?` + new URLSearchParams({ genre, sort: 'popular' }));
        return { title, items: (Array.isArray(data?.results) ? data.results : []).map(row => catalogTitle(row, hint)).filter(Boolean) };
      } catch { return { title, items: [] }; }
    })).then(rows => {
      extraRows[kind] = rows.filter(row => row.items.length);
      if (!extraRows[kind].length) { extraLoads[kind] = null; return; }
      for (const row of extraRows[kind]) indexTitles(row.items);
      lateRows(kind);
    });
  }

  function renderView() {
    const status = catalogLoading ? 'Loading titles…' : 'No titles are available right now.';
    for (const button of document.querySelectorAll('[data-tv-view]')) {
      if (button.dataset.tvView === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    activeShelf = null;
    shelves.style.transform = '';
    if (view === 'search') {
      shelves.replaceChildren(shelf('Search results', searchResults, searchStatus));
      return;
    }
    if (view === 'mylist') {
      shelves.replaceChildren(shelf('My List', myList, 'Add titles with the My List button.'));
      return;
    }
    if (view !== 'home') {
      const movies = view === 'movies';
      shelves.replaceChildren(
        shelf(movies ? 'Popular Movies' : 'Popular Series', catalog[view], status),
        ...extraSections(movies ? 'christmas' : 'seriesCollections'),
        ...extraSections(view)
      );
      loadGenreRows(view);
      return;
    }
    shelves.replaceChildren(
      ...extraSections('christmas'),
      shelf('Popular for your region', catalog.regional, status),
      shelf('In your chosen language', catalog.languageTitles, status),
      shelf('Trending', catalog.trending, status),
      shelf('Movies', catalog.movies, status),
      shelf('Series', catalog.series, status),
      ...extraSections('homeCollections')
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
    } else if (next === 'mylist') showTitle(myList[0] || selected);
    else if (next !== 'home') showTitle(catalog[next]?.[0] || selected);
    else showTitle(recent[0] || catalog.regional[0] || catalog.trending[0] || catalog.movies[0] || catalog.series[0]);
    renderView();
    window.scrollTo(0, 0);
    if (searching) keyboard.firstElementChild.focus();
  }

  function restoreRecent() {
    try {
      const stored = JSON.parse(localStorage.getItem(recentKey) || '[]');
      recent = Array.isArray(stored) ? stored.filter(validEntry).slice(0, 15) : [];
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
    const collections = loadCollections();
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
    // Give the Christmas and collection rows a moment so they usually arrive with the first render.
    if (!collectionsReady) await Promise.race([collections, new Promise(done => setTimeout(done, 2500))]);
    if (revision !== catalogRevision) return;
    if (!collectionsReady) collections.then(() => { if (collectionsReady && revision === catalogRevision) lateRows(); });
    catalogLoading = false;
    if (!tvShell.contains(document.activeElement) || !shelves.contains(document.activeElement)) {
      showTitle(view === 'home' ? recent[0] || catalog.regional[0] || catalog.trending[0] || catalog.movies[0] || catalog.series[0]
        : view === 'mylist' ? myList[0] || selected : catalog[view]?.[0] || selected);
    }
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

  // Continue Watching on this device: remember the episode, position and duration so the
  // row can show progress and "Resume Watching" can return to the same point.
  const seasonNames = new Map();
  function lookupEpisodeName(entry, season, episode) {
    const key = entry.id + ':' + season;
    if (!seasonNames.has(key)) {
      seasonNames.set(key, api(`/api/media/tv/${entry.id}/season/${season}`).then(data => {
        const names = new Map();
        for (const item of Array.isArray(data.episodes) ? data.episodes : []) {
          if (positive(item?.episode_number) && typeof item.name === 'string') names.set(item.episode_number, item.name.slice(0, 80));
        }
        return names;
      }).catch(() => { seasonNames.delete(key); return new Map(); }));
    }
    seasonNames.get(key).then(names => {
      if (entry.season === season && entry.episode === episode && names.get(episode)) {
        entry.episodeName = names.get(episode);
        saveRecent();
      }
    });
  }
  let lastTracked = 0;
  function playbackPosition() {
    if (!overlay || !activeMedia?.isConnected || (embed && !embed.commandable)) return null;
    const time = embed ? embed.time : activeMedia.currentTime;
    const duration = embed ? embed.duration : activeMedia.duration;
    if (!Number.isFinite(time) || !Number.isFinite(duration) || duration < 60) return null;
    const season = Number(overlay.querySelector('[data-episode=season]')?.value) || 0;
    const episode = Number(overlay.querySelector('[data-episode=episode]')?.value) || 0;
    return { time, duration, season, episode };
  }
  function trackProgress() {
    if (pendingResume || Date.now() - lastTracked < 4000) return;
    const position = playbackPosition();
    const entry = currentDetail && recent.find(item => titleKey(item) === currentDetail);
    if (!position || !entry || position.time < 1) return;
    lastTracked = Date.now();
    if (entry.type === 'tv' && positive(position.season) && positive(position.episode)) {
      if (entry.season !== position.season || entry.episode !== position.episode) {
        entry.season = position.season;
        entry.episode = position.episode;
        entry.episodeName = '';
      }
      if (!entry.episodeName) lookupEpisodeName(entry, position.season, position.episode);
    }
    entry.time = Math.round(position.time);
    entry.duration = Math.round(position.duration);
    entry.progress = Math.min(1, position.time / position.duration);
    saveRecent();
  }
  function applyResume() {
    if (!pendingResume) return;
    if (pendingResume.key !== currentDetail) { pendingResume = null; return; }
    if (embed && (!embed.commandable || !embed.ready)) return;
    const position = playbackPosition();
    if (!position) return;
    const resume = pendingResume;
    pendingResume = null;
    if (resume.season && (resume.season !== position.season || resume.episode !== position.episode)) return;
    if (resume.time < position.duration - 60) seekTo(resume.time);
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
    applyResume();
    trackProgress();
  });

  // Always release the browse shell when the player closes, even if the
  // MutationObserver or history callback is delayed by Amazon WebView.
  function restoreBrowsingFocus() {
    tvShell.removeAttribute('inert');
    // Un-hide the browse shell before focusing it (hidden elements cannot take focus).
    document.documentElement.classList.remove('tv-playing');
    clearTimeout(hideControlsTimer);
    let target = browseFocus?.isConnected && !browseFocus.closest('[hidden]') ? browseFocus : null;
    const key = browseFocus?.dataset?.titleKey;
    if (!target && key) {
      // The row was re-rendered (e.g. Continue Watching progress): focus the same title again.
      const shelfId = browseFocus.closest('.tv-shelf')?.id;
      const scope = (shelfId && $(shelfId)) || shelves;
      target = [...scope.querySelectorAll('.tv-card')].find(card => card.dataset.titleKey === key) || null;
    }
    target ||= document.querySelector('[data-tv-view="home"]');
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
      pendingResume = null;
      restoreBrowsingFocus();
      // Refresh Continue Watching progress after zorvi-player.js has re-focused the card it was
      // opened from; updateResume() then moves focus to the refreshed card for the same title.
      setTimeout(() => { if (!overlay) updateResume(); }, 0);
      // Clear the modal marker without triggering another navigation event.
      // history.back() can cause a second Back press or stale overlay state
      // in Amazon WebView, leaving the interface unresponsive.
      if (history.state?.zorviTvPlayer) {
        const state = { ...history.state };
        delete state.zorviTvPlayer;
        history.replaceState(state, '', location.href);
      }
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
        media.addEventListener(event, () => {
          if (activeMedia !== media) return;
          renderTimeline();
          applyResume();
          trackProgress();
        });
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
  tvShell.addEventListener('focusin', event => {
    browseFocus = event.target;
    reveal(event.target);
  });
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

  // Browse layout: top bar → hero buttons → one row at a time. Returns undefined to fall back
  // to geometric navigation (search keyboard, hero buttons side by side).
  function browseDirection(focused, key, options) {
    const header = focused.closest('.tv-header');
    const currentTab = () => document.querySelector('.tv-header [aria-current=page]') || options.find(node => node.closest('.tv-header'));
    const heroButton = () => options.find(node => node.id === 'detailWatch') || options.find(node => node.closest('.tv-hero'));
    const firstShelf = () => activeShelf?.isConnected && activeShelf.querySelector('.tv-card') ? activeShelf
      : [...shelves.children].find(section => section.querySelector?.('.tv-card'));
    if (header) {
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const items = options.filter(node => node.closest('.tv-header'));
        return items[items.indexOf(focused) + (key === 'ArrowLeft' ? -1 : 1)] || null;
      }
      if (key === 'ArrowUp') return null;
      if (view === 'search') return document.querySelector('#tvQuery') || keyboard.firstElementChild;
      return heroButton() || entryCard(firstShelf()) || null;
    }
    if (view === 'search') return undefined;
    if (focused.closest('.tv-hero')) {
      if (key === 'ArrowUp') return currentTab();
      if (key === 'ArrowDown') return entryCard(firstShelf()) || null;
      if (key === 'ArrowLeft' && focused === heroButton()) return null;
      return undefined;
    }
    const section = focused.closest('.tv-shelf');
    if (!section || !focused.closest('.tv-row')) return undefined;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const sibling = key === 'ArrowLeft' ? focused.previousElementSibling : focused.nextElementSibling;
      if (sibling && options.includes(sibling)) return sibling;
      // The first card of any row hands Left to the top menu's current tab.
      return key === 'ArrowLeft' ? currentTab() : null;
    }
    let target = key === 'ArrowUp' ? section.previousElementSibling : section.nextElementSibling;
    while (target && !target.querySelector?.('.tv-card')) {
      target = key === 'ArrowUp' ? target.previousElementSibling : target.nextElementSibling;
    }
    if (target) return entryCard(target);
    return key === 'ArrowUp' ? heroButton() || currentTab() : null;
  }

  function directionTarget(key) {
    const focused = document.activeElement;
    const menu = overlay?.querySelector('#zpv-source-menu');
    const scope = menu && !menu.hidden ? menu : overlay || document.querySelector('.tv-shell');
    const options = [...scope.querySelectorAll('button:not(:disabled),a[href],input:not([type=hidden]):not(:disabled)')]
      .filter(node => node.getClientRects().length && getComputedStyle(node).visibility === 'visible' &&
        (!document.fullscreenElement || document.fullscreenElement.contains(node)));
    if (!options.includes(focused)) return options[0];
    if (!overlay) {
      const target = browseDirection(focused, key, options);
      if (target !== undefined) return target;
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
      // Browse rows are positioned by reveal() (focusin); player menus still scroll natively.
      if (overlay) next.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, true);

  restoreMyList();
  restoreRecent();
  renderView();
  document.querySelector('[data-tv-view=home]').focus({ preventScroll: true });
  if (preferences) void loadCatalog();
  else openLanguageSettings(true);
})();
