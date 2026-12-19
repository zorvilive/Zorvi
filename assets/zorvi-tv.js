'use strict';

// Shared inputs used by the existing cinema player and progress script.
let currentDetail = null;
let currentSeason = 1;
let currentEpisode = 1;

(() => {
  const tvCinemaPolish=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  if(tvCinemaPolish)document.documentElement.classList.add('z-tv-cinema-polish');
  const tvRedesign=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  if(tvRedesign)document.documentElement.classList.add('z-tv-redesign');
  // The TV uses its own remote-first interface, not the desktop DOM.
  const tvStyleKey='zorvi:browse-style:v1';
  const tvStyleValid=value=>['zorvi','netflix','prime'].includes(value)?value:'zorvi';
  function readTvStyle(){try{return tvStyleValid(localStorage.getItem(tvStyleKey));}catch{return 'zorvi';}}
  function paintTvStyle(value){if(tvCinemaPolish)document.documentElement.dataset.tvExperience=tvStyleValid(value);}
  if(tvCinemaPolish)paintTvStyle(readTvStyle());
  const embedOrigin = 'https://cinesrc.st';
  // The Fire TV remote controls (Play/Pause/Seek) currently have a verified
  // command adapter only for CineSrc. Other iframe players may expose events
  // or their own controls, but cannot be driven from the Zorvi remote bar.
  const commandableOrigin = 'https://cinesrc.st';
  const defaultOrder = ['cinesrc'];
  const preferredKey = 'zorvi:tv:preferred-provider-v1';
  function preferredProvider() {
    try {
      const name = localStorage.getItem(preferredKey);
      return defaultOrder.includes(name) ? name : 'cinesrc';
    } catch { return 'cinesrc'; }
  }
  function setPreferredProvider(name) {
    if (!defaultOrder.includes(name)) return;
    try { localStorage.setItem(preferredKey, name); } catch {}
  }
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
      if (!source || typeof source !== 'object') return false;
      // Native HTML5 players expose Zorvi's playback controls directly.
      if (source.kind === 'mp4' || source.kind === 'webm') return true;
      if (source.kind !== 'iframe' || source.provider !== 'cinesrc') return false;
      try { return new URL(source.url).origin === commandableOrigin; }
      catch { return false; }
    },
    rank(source) {
      // The selected CineSrc player must remain first when a TV has stored
      // historical success records for unsupported external providers.
      return source.provider === 'cinesrc' ? 0 : 1;
    },
    recordSource,
    preferredProvider,
    setPreferredProvider,
    embedUrl(url) {
      if (url.origin === embedOrigin) {
        for (const [key, value] of Object.entries({ autoplay: 'true', autonext: 'false',
          continueprompt: 'false' })) url.searchParams.set(key, value);
        if (url.pathname.startsWith('/embed/movie/')) url.searchParams.set('quality', movieQuality);
      }
      return url.href;
    }
  };
  const $ = id => document.getElementById(id);
  // The language pack exists only on the Render TV preview. The fallback
  // preserves the production app's English labels and remote behavior.
  const t = (key, english, params = {}) => window.ZorviTVLocale?.tr(key, params) || english;
  const tEnglish = text => window.ZorviTVLocale?.fromEnglish(text) || text;
  const shelves = $('tvShelves');
  const watch = $('detailWatch');
  const searchForm = $('tvSearch');
  const searchToggle = $('tvSearchToggle');
  const searchInput = $('tvQuery');
  const keyboard = $('tvKeyboard');
  const background = $('heroBackdrop');
  const tvShell = document.querySelector('.tv-shell');
  const listToggle = $('tvMyListToggle');
  const viewingProfile=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())?window.ZorviViewingProfile:null;
  const separateProfile=Boolean(viewingProfile);
  const profileSuffix=separateProfile?':account:'+viewingProfile.account+':profile:'+viewingProfile.id:'';
  const myListKey = 'zorvi:tv:my-list-v1'+profileSuffix;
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
  // The installed Fire TV APK loads /tv?tv=fire, /tv?app=firetv or identifies as ZorviTV.
  // Enable multi-category browsing in the app; leave browser pages unchanged.
  const tvHostname = location.hostname.toLowerCase();
  const appParams = new URLSearchParams(location.search);
  const appView = inZorviApp || appParams.get('tv') === 'fire' || appParams.get('app') === 'firetv' || appParams.get('tvremote') === '1' || /Fire[ -]?TV|\bAFT[A-Z0-9]*\b/i.test(navigator.userAgent||'');
  // Opt-in low-resource rescue mode when a Fire TV cannot complete the full homepage startup.
  // Staging-only: never alter production TV catalog behavior without owner approval.
  const lowResourceTv = ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(tvHostname) &&
    new URLSearchParams(location.search).get('tvSafe') === '1';
  const expandedTvHome = !lowResourceTv && ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(tvHostname);
  // Test selected-language catalog on Render only until the owner approves live.
  // Existing live members keep their previous catalog until they opt into a
  // website language. Preview retains its existing discovery behavior.
  let languageSortPreview = tvHostname === 'zorvi.onrender.com' ||
    (['zorvi.live','www.zorvi.live'].includes(tvHostname) && (() => {
      try { return localStorage.getItem('zorvi:site-language-chosen-v2') === 'yes'; }
      catch { return false; }
    })());
  const catalog ={ trending: [], movies: [], series: [], regional: [], languageTitles: [],
    languageSeries: [], hindiCinema: [], anime: [], justReleased: [], curated: [] };
  let catalogRevision = 0;
  const preferencesKey = 'zorvi:tv:preferences-v1';
  const recentKey = 'zorvi:tv:recent-v1'+profileSuffix;
  const modal = $('tvLanguageDialog');
  const localeForm = $('tvPreferencesForm');
  const languageSelect = $('tvUiLanguage');
  const audioSelect = $('tvAudioLanguage');
  const regionSelect = $('tvRegion');
  const localeOptions = [['en','English'],['es','Español'],['fr','Français'],['de','Deutsch'],['it','Italiano'],['pt','Português'],['hi','हिन्दी'],['ja','日本語'],['ko','한국어'],['ar','العربية'],['tr','Türkçe'],['nl','Nederlands'],['pl','Polski']];
  const regions = [['US','United States'],['GB','United Kingdom'],['ES','España'],['FR','France'],['DE','Deutschland'],['IT','Italia'],['BR','Brasil'],['IN','India'],['JP','日本'],['KR','대한민국'],['SA','السعودية'],['TR','Türkiye'],['NL','Nederland'],['PL','Polska'],['CA','Canada'],['AU','Australia']];
  const primaryRegion = {en:'GB',es:'ES',fr:'FR',de:'DE',it:'IT',pt:'BR',hi:'IN',ja:'JP',ko:'KR',ar:'SA',tr:'TR',nl:'NL',pl:'PL'};
  let preferences = null;
  const preferredContentLanguage = () => preferences?.audio || preferences?.language || 'en';
  const selectedLanguageName = () => localeOptions.find(([code]) => code === preferredContentLanguage())?.[1] || 'English';
  const matchesContentLanguage = item => !languageSortPreview || item.originalLanguage === preferredContentLanguage();
  const preferContentTitles = items => languageSortPreview ? items.filter(matchesContentLanguage) : items;
  const byTitle = new Map();
  let recent = [];
  let syncUser = null;
  let lastAccountSave = 0;
  let recentChanged = 0;
  let syncRequest = 0;
  let pendingAccountSave = Promise.resolve();
  let resumeStatus = 'Loading…';
  let selected = null;
  let view = 'home';
  let searchReturnView='home', settingsOpener=null, appearanceMode=false;
  const appearanceMenuPreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  let searchResults = [];
  let searchStatus = '';
  let searchRequest;
  let liveSearchTimer;
  let completedSearchQuery='',completedSearchAt=0;
  const qualityPreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  const liveSearchEnabled=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  let progressRevision = 0;
  let catalogLoading = true;
  let overlay;
  let activeMedia;
  let embed;
  let transport;
  let hideControlsTimer;
  const controlsIdleMs = 5000;
  let browseFocus;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent =
      (tag === 'button' || tag === 'h2' || tag === 'h3' ||
        (tag === 'p' && /tv-status|tv-transport-status/.test(className)))
        ? tEnglish(text) : text;
    return node;
  }

  // Older Fire OS WebViews may have AbortController without AbortSignal.timeout.
  function deadlineSignal(ms){
    if(typeof AbortSignal!=='undefined'&&typeof AbortSignal.timeout==='function')return AbortSignal.timeout(ms);
    const controller=new AbortController();setTimeout(()=>controller.abort(),ms);return controller.signal;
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
      poster: raw.poster_path, backdrop: raw.backdrop_path, releaseDate: String(raw.released_date||raw.release_date||raw.first_air_date||'').slice(0,10), year: (raw.release_date || raw.first_air_date || '').slice(0, 4),
      rating: typeof raw.vote_average === 'number' && raw.vote_average > 0 ? Math.min(10, raw.vote_average) : 0,
      originalLanguage: typeof raw.original_language === 'string' ? raw.original_language.toLowerCase() : '',
      genres: Array.isArray(raw.genre_ids) ? raw.genre_ids.filter(Number.isInteger).slice(0, 3) : []
    };
  }

  function titleKey(item) { return item.type + '-' + item.id; }
  function positive(number) { return Number.isInteger(number) && number > 0; }
  function subtitle(item) {
    return [item.type === 'movie' ? t('movie', 'Movie') : t('series', 'Series'), item.year].filter(Boolean).join(' · ');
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
    recentChanged++;
    try { localStorage.setItem(syncUser ? recentKey + ':' + syncUser : recentKey, JSON.stringify(recent)); } catch {}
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
      if(details.size>=160)details.delete(details.keys().next().value);
      details.set(key, api(`/api/media/${item.type}/${item.id}`,deadlineSignal(10000)).then(data => {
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
          logo: tvCinemaPolish?(Array.isArray(data.images?.logos)?data.images.logos:[]).find(row=>row?.iso_639_1==='en'&&typeof row.file_path==='string'&&/^\/[A-Za-z0-9._-]+\.(png|svg|webp)$/i.test(row.file_path))?.file_path||'':'',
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
    if (item.type === 'tv' && extra?.seasons) parts.push(element('span', '',
      extra.seasons + ' ' + (extra.seasons === 1 ? t('season', 'Season') : t('seasons', 'Seasons'))));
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
    watch.querySelector('span').textContent = selected.resume || entry
      ? t('resumeWatching', 'Resume Watching') : t('play', 'Play');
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
    if(tvCinemaPolish&&readTvStyle()!=='zorvi')title.textContent=name;
    else if (words.length > 1) {
      // Last word in the Zorvi gradient; short titles put it on its own line.
      title.append(document.createTextNode(words.slice(0, -1).join(' ') + ' '));
      const accent = element('span', 'tv-title-accent', words[words.length - 1]);
      if (name.length > 14 && words.slice(0, -1).join(' ').length <= 16) accent.classList.add('tv-own-line');
      title.append(accent);
    } else title.append(document.createTextNode(name));
    title.classList.toggle('tv-title-long', name.length > 24 || (name.length > 13 && words.length === 1));
    title.classList.toggle('tv-title-xlong', name.length > 36);
    $('tvKicker').textContent = !item ? 'Zorvi TV' : item.type === 'tv'
      ? t('seriesOnZorvi', 'Series on Zorvi') : t('filmOnZorvi', 'Film on Zorvi');
    const known = item && byTitle.get(titleKey(item));
    const synopsis = item?.synopsis || known?.synopsis || '';
    $('tvDescription').textContent = synopsis;
    $('tvDescription').hidden = !synopsis;
    clearTimeout(detailTimer);
    if (item) {
      renderFacts(item, null);
      detailTimer = setTimeout(() => titleDetails(item).then(extra => {
        if (extra && selected === item) {renderFacts(item, extra);if(tvCinemaPolish&&readTvStyle()==='prime'&&extra.logo){const logo=document.createElement('img');logo.className='tv-prime-title-logo';logo.alt=name;logo.onload=()=>{if(selected===item&&readTvStyle()==='prime')title.replaceChildren(logo);};logo.src='https://image.tmdb.org/t/p/w500'+extra.logo;}}
      }), 300);
      const backdrop = image(item.backdrop || known?.backdrop, 'w1280');
      if(tvCinemaPolish){background.dataset.posterFallback=image(item.poster||known?.poster,'w500');background.classList.remove('tv-backdrop-poster');}
      background.classList.remove('tv-loaded');
      background.hidden = !backdrop;
      if (backdrop) background.src = backdrop;
      else if(tvCinemaPolish&&background.dataset.posterFallback){background.hidden=false;background.classList.add('tv-backdrop-poster');background.src=background.dataset.posterFallback;delete background.dataset.posterFallback;}
      else background.removeAttribute('src');
      const poster = image(item.poster, 'w500');
      if (poster) $('heroPoster').src = poster;
      else $('heroPoster').removeAttribute('src');
    } else {
      $('tvMeta').hidden = $('tvGenres').hidden = true;
      background.hidden = true;
      if(tvCinemaPolish)delete background.dataset.posterFallback;
      background.removeAttribute('src');
    }
    syncHeroActions();
  }
  background.addEventListener('load', () => background.classList.add('tv-loaded'));
  background.addEventListener('error', () => {
    const alternate=tvCinemaPolish&&background.dataset.posterFallback;
    if(alternate&&background.src!==alternate){delete background.dataset.posterFallback;background.classList.add('tv-backdrop-poster');background.src=alternate;return;}
    background.hidden=true;
  });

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

  document.addEventListener('zorvi:embed-opened', event => {
    const entry = currentDetail && recent.find(item => titleKey(item) === currentDetail);
    if (entry?.type !== 'tv') return;
    const season = Number(event.target.querySelector('[data-episode=season]')?.value);
    const episode = Number(event.target.querySelector('[data-episode=episode]')?.value);
    if (!positive(season) || !positive(episode) ||
        (entry.season === season && entry.episode === episode)) return;
    pendingResume = null;
    Object.assign(entry, { season, episode, episodeName: '', time: 0, duration: 0, progress: 0 });
    saveRecent();
    lookupEpisodeName(entry, season, episode);
  });

  function makeCard(item) {
    const button = element('button', 'tv-card');
    button.type = 'button';
    button.dataset.titleKey = titleKey(item);
    const episode = item.type === 'tv' && item.resume && item.season ? `S${item.season} · E${item.episode}` : '';
    button.setAttribute('aria-label', `${item.resume ? t('resume', 'Resume') : t('play', 'Play')} ${item.name}${episode ? ', ' + t('season', 'Season') + ' ' + item.season + ' · ' + t('episodes', 'Episodes') + ' ' + item.episode : ''}`);
    const artwork = element('span', 'tv-card-art');
    const known=byTitle.get(titleKey(item));
    const backdrop = image(item.backdrop || known?.backdrop, 'w780');
    const poster = image(item.poster || known?.poster, 'w342');
    const netflixTile=redesignedCinema()&&readTvStyle()==='netflix'&&view!=='search'&&!item.resume&&!!poster;
    const portrait=netflixTile;
    if(netflixTile)button.classList.add('tv-netflix-expand');
    if(portrait)button.classList.add('tv-portrait-card');
    const source = portrait?(poster||backdrop):backdrop || poster;
    if (source && !backdrop) artwork.classList.add('tv-card-art--poster');
    if (source) {
      const thumbnail = element('img');
      thumbnail.src = source;
      thumbnail.alt = '';
      thumbnail.loading = 'lazy';
      thumbnail.decoding = 'async';
      if(tvCinemaPolish){
        let triedPoster=(portrait&&!!poster)||!backdrop;
        thumbnail.addEventListener('error',()=>{
          if(!triedPoster&&poster&&thumbnail.src!==poster){triedPoster=true;artwork.classList.add('tv-card-art--poster');thumbnail.src=poster;return;}
          thumbnail.remove();artwork.append(element('span','tv-art-placeholder',item.name));
        });
      }else thumbnail.addEventListener('error', () => thumbnail.remove(), { once: true });
      artwork.append(thumbnail);
      if(netflixTile&&backdrop){const wide=element('img','tv-netflix-wide');wide.src=backdrop;wide.alt='';wide.loading='lazy';wide.decoding='async';wide.addEventListener('error',()=>wide.remove(),{once:true});artwork.append(wide);}
    }else if(tvCinemaPolish)artwork.append(element('span','tv-art-placeholder',item.name));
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
    button.addEventListener('focus', () => {
      if(redesignedCinema()&&readTvStyle()==='netflix'&&view!=='search'){
        const section=button.closest('.tv-shelf');
        const detail=section?.querySelector('.tv-netflix-row-detail');
        if(detail){detail.replaceChildren(element('strong','',item.name),element('span','',subtitle(item)),element('p','',item.synopsis||known?.synopsis||''));}
      }
      if(!discoveryView()&&!spotlightActive())showTitle(item);
    });
    button.addEventListener('click', () => openTitle(item));
    return button;
  }

  function updateArrows(row) {
    const wrap = row.parentElement;
    wrap?.classList.toggle('tv-can-left', row.scrollLeft > 4);
    wrap?.classList.toggle('tv-can-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
  }
  function shelf(title, items, status, ranked=false) {
    const section = element('section', 'tv-shelf');
    section.dataset.shelfTitle = title;
    section.append(element('h2', '', title));
    if(ranked&&readTvStyle()==='netflix'){section.setAttribute('aria-label',title+' — TMDB popularity, not an official Netflix chart');section.append(element('p','tv-netflix-rank-source','Netflix series · TMDB popularity'));}
    if (!items.length) {
      const message = element('p', 'tv-status', status);
      message.setAttribute('role', 'status');
      section.append(message);
    } else {
      const row = element('div', 'tv-row');
      // Rescue mode limits DOM/poster creation for low-memory Fire TV devices.
      row.append(...items.slice(0, ranked?10:lowResourceTv?10:20).map((item,index)=>{const card=makeCard(item);if(ranked){section.classList.add(readTvStyle()==='netflix'?'tv-netflix-ranked':'tv-prime-ranked');card.dataset.rank=String(index+1);card.setAttribute('aria-label',`Number ${index+1}: ${item.name}`);}return card;}));
      row.addEventListener('scroll', () => updateArrows(row), { passive: true });
      const arrows = [['tv-prev', 'i-left', -1], ['tv-next', 'i-right', 1]].map(([name, glyph, step]) => {
        const arrow = element('span', 'tv-row-arrow ' + name);
        arrow.setAttribute('aria-hidden', 'true');
        arrow.append(icon(glyph));
        arrow.addEventListener('click', () => row.scrollBy({ left: step * row.clientWidth * 0.8 }));
        return arrow;
      });
      section.append(arrows[0], row, arrows[1]);
      if(redesignedCinema()&&readTvStyle()==='netflix'&&view!=='search')section.append(element('div','tv-netflix-row-detail'));
      requestAnimationFrame(() => updateArrows(row));
    }
    return section;
  }

  // Stable Fire TV scrolling: focus never translates the entire catalogue.
  // D-pad always moves exactly one card or row at a time; scroll only to reveal it.
  const shelfViewport = $('tvShelfViewport');
  function syncTrack() {
    shelves.style.transform = '';
    if (activeShelf?.isConnected && view !== 'search') {
      if(netflixFlow()){
        const canvas=homeCanvas(),box=canvas.getBoundingClientRect(),row=activeShelf.getBoundingClientRect();
        if(row.top<box.top+8||row.bottom>box.bottom-8)canvas.scrollTop+=row.top-box.top-8;
      }else if(redesignedCinema()){
        const box=shelfViewport.getBoundingClientRect(),row=activeShelf.getBoundingClientRect();
        if(row.top<box.top||row.bottom>box.bottom)shelfViewport.scrollTop+=row.top-box.top;
      }else shelfViewport.scrollTop = activeShelf.offsetTop;
    }
  }
  function reveal(node) {
    if (!(node instanceof Element) || !shelves.contains(node)) return;
    const section = node.closest('.tv-shelf');
    if (section && view !== 'search') { activeShelf = section; syncTrack(); }
    const row = node.closest('.tv-row');
    if (row && node.classList.contains('tv-card')) {
      if(redesignedCinema()){
        const lane=row.getBoundingClientRect(),card=node.getBoundingClientRect();
        const padding=getComputedStyle(row),left=parseFloat(padding.paddingLeft)||0,right=parseFloat(padding.paddingRight)||0;
        if(card.left<lane.left+left)row.scrollLeft+=card.left-lane.left-left;
        else if(card.right>lane.right-right)row.scrollLeft+=card.right-lane.right+right;
      }else{
        const left = node.offsetLeft - row.firstElementChild.offsetLeft;
        const visibleLeft = row.scrollLeft;
        const visibleRight = visibleLeft + row.clientWidth - 2;
        if (left < visibleLeft) row.scrollLeft = left;
        else if (left + node.offsetWidth > visibleRight) row.scrollLeft = left + node.offsetWidth - row.clientWidth + 24;
      }
    }
    if (view === 'search') {
      const rect = node.getBoundingClientRect();
      const bounds = shelfViewport.getBoundingClientRect();
      if (rect.top < bounds.top || rect.bottom > bounds.bottom) {
        if(redesignedCinema())shelfViewport.scrollTop+=rect.top<bounds.top?rect.top-bounds.top:rect.bottom-bounds.bottom;
        else node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      }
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
      const hadFocus = previous?.contains(document.activeElement);
      previous?.remove();
      activeShelf = null;
      if (hadFocus) document.querySelector('[data-tv-view=home]')?.focus({preventScroll:true});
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
  let profileListBusy=false;
  async function refreshViewingList(){
    if(!separateProfile||profileListBusy)return;
    try{
      const data=await api('/api/watchlist',deadlineSignal(8000));
      if(profileListBusy)return;
      const art=(url,kind)=>typeof url==='string'&&/^https:\/\/image\.tmdb\.org\/t\/p\/[\w]+\/[\w.-]+$/.test(url)?url.slice(url.lastIndexOf('/')):'';
      myList=(data.results||[]).map(row=>{const id=/^(movie|tv)-([1-9]\d{0,9})$/.exec(row.id||'');return id?{type:id[1],id:Number(id[2]),name:row.title,poster:art(row.image),backdrop:art(row.backdrop),year:row.year,synopsis:row.description}:null}).filter(validEntry).slice(0,60);
      try{localStorage.setItem(myListKey,JSON.stringify(myList))}catch{}
      syncHeroActions();if(view==='mylist')renderView();
    }catch{}
  }
  listToggle.addEventListener('click', async () => {
    if (!selected||profileListBusy) return;
    if(separateProfile){
      const item=selected,key=titleKey(item),exists=inMyList(item);profileListBusy=true;listToggle.disabled=true;
      try{
        const response=await fetch('/api/watchlist'+(exists?'/'+encodeURIComponent(key):''),{method:exists?'DELETE':'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},...(exists?{}:{body:JSON.stringify({id:key})}),signal:deadlineSignal(10000)});
        if(!response.ok)throw Error('Could not update watchlist');
        if(exists)myList=myList.filter(other=>titleKey(other)!==key);else myList=[item,...myList].slice(0,60);
        try{localStorage.setItem(myListKey,JSON.stringify(myList))}catch{}
        syncHeroActions();if(view==='mylist')renderView();
      }catch(err){console.warn('Profile watchlist:',err.message)}finally{profileListBusy=false;listToggle.disabled=false;}
      return;
    }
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

  function redesignedCinema(){return tvRedesign&&['netflix','prime'].includes(readTvStyle());}
  function catalogShelves(kind,status){
    const type=kind==='movies'?'movie':'tv', isMovie=type==='movie';
    const matching=items=>preferContentTitles((items||[]).filter(item=>item.type===type));
    const unique=items=>[...new Map(items.map(item=>[titleKey(item),item])).values()];
    const pool=unique([...matching(catalog[kind]),...matching(catalog.trending),...matching(catalog.justReleased),...matching(catalog[isMovie?'languageTitles':'languageSeries']),...catalog.curated.flatMap(row=>matching(row.items)),...matching(isMovie?catalog.regional:catalog.anime)]);
    const rows=[],used=new Set();
    function add(label,items,min=1){
      const list=unique(items).filter(item=>!used.has(titleKey(item))).slice(0,lowResourceTv?8:14);
      if(list.length<min)return;
      list.forEach(item=>used.add(titleKey(item)));rows.push(shelf(label,list,''));
    }
    add(isMovie?'Popular movies':'Popular series',matching(catalog[kind]).slice(0,10));
    add('Trending now',matching(catalog.trending),2);
    add('New releases',matching(catalog.justReleased),2);
    for(const [label,ids] of (isMovie?
      [['Action & adventure',[28,12]],['Comedy',[35]],['Thrillers & mystery',[53,9648,80]],['Science fiction & fantasy',[878,14]],['Drama',[18]],['Family & animation',[10751,16]],['Horror',[27]],['Romance',[10749]]]:
      [['Drama',[18]],['Action & adventure',[10759]],['Comedy',[35]],['Crime & mystery',[80,9648]],['Sci-fi & fantasy',[10765]],['Animation',[16]],['Documentaries',[99]],['Reality',[10764]]])){
      add(label,pool.filter(item=>item.genres.some(id=>ids.includes(id))),3);
      if(rows.length>=9)break;
    }
    for(const row of catalog.curated){if(rows.length>=11)break;add(row.title,matching(row.items),4);}
    const remaining=pool.filter(item=>!used.has(titleKey(item)));
    for(let i=0;i<remaining.length&&rows.length<12;i+=14)add(i?'More to discover · '+(Math.floor(i/14)+1):isMovie?'More movies':'More series',remaining.slice(i,i+14));
    return rows.length?rows:[shelf(isMovie?'Movies':'Series',[],status)];
  }
  // Worldwide popularity is independent of the viewer's language/region shelves.
  let spotlightHour=-1,spotlightPool=[],spotlightItems=[],spotlightIndex=0,spotlightStyle='',spotlightJob=null,spotlightFetchedHour=-1,spotlightRetryAt=0,spotlightElapsed=0,spotlightTick=0;
  const spotlightDuration=5000;
  let lastSpotlightInteraction=0;
  let spotlightArtwork=null,spotlightArtworkKey='';
  function warmSpotlightArtwork(item){const src=image(item?.backdrop,'w1280');if(!src||src===spotlightArtworkKey)return;spotlightArtworkKey=src;spotlightArtwork=new Image();spotlightArtwork.decoding='async';spotlightArtwork.src=src;}
  const hourSlot=()=>Math.floor(Date.now()/3600000);
  const spotlightActive=()=>redesignedCinema()&&view==='home';
  function spotlightPaused(){return document.hidden||!!overlay||!modal.hidden||(document.activeElement?.closest('.tv-hero-actions')&&performance.now()-lastSpotlightInteraction<8000)||(netflixFlow()&&homeCanvas().scrollTop>12);}
  function loadSpotlightPool(){
    const hour=hourSlot();
    if(!spotlightActive()||spotlightJob||spotlightFetchedHour===hour||Date.now()<spotlightRetryAt)return;
    spotlightJob=Promise.allSettled([1,2].map(page=>api('/api/browse/movies?sort=popular&page='+page,deadlineSignal(12000)))).then(results=>{
      const items=[...new Map(results.flatMap(result=>result.status==='fulfilled'?(result.value.results||[]):[]).map(raw=>catalogTitle(raw,'movie')).filter(item=>item&&image(item.backdrop,'w1280')).map(item=>[titleKey(item),item])).values()];
      if(items.length){spotlightPool=items;spotlightFetchedHour=hour;spotlightHour=-1;updatePrimeSpotlight();}
      else spotlightRetryAt=Date.now()+60000;
    }).finally(()=>{spotlightJob=null;});
  }
  // Netflix has one continuous scrolling home canvas. Keep the background
  // in the featured section itself, not behind the independently scrolling rows.
  const netflixFlow=()=>tvRedesign&&readTvStyle()==='netflix'&&view==='home';
  const homeCanvas=()=>tvShell.querySelector('.tv-content');
  function paintNetflixFeature(hero,style){
    const active=netflixFlow(),layer=background.closest('.tv-backdrop-layer');
    document.body.classList.toggle('tv-netflix-flow',active);
    document.body.classList.remove('tv-netflix-feature-ready');
    hero.querySelector('.tv-netflix-feature-strip')?.remove();
    if(!layer)return;
    if(active&&layer.parentElement!==hero)hero.prepend(layer);
    else if(!active&&layer.parentElement!==tvShell)tvShell.prepend(layer);
  }
  function updatePrimeSpotlight(){
    const hero=$('tvHero'),style=readTvStyle();
    let controls=hero.querySelector('.tv-prime-spotlight-nav');
    const now=performance.now(),delta=spotlightTick?Math.min(1000,Math.max(0,now-spotlightTick)):0;
    spotlightTick=now;
    if(!spotlightActive()){if(controls)controls.hidden=true;paintNetflixFeature(hero,style);return;}
    if(!controls){controls=element('div','tv-prime-spotlight-nav tv-auto-spotlight');controls.setAttribute('aria-hidden','true');hero.append(controls);}
    loadSpotlightPool();
    if(spotlightPaused()) {controls.hidden=spotlightItems.length<2;paintNetflixFeature(hero,style);return;}
    const hour=hourSlot(),count=style==='prime'?5:3;
    const pool=spotlightPool.length?spotlightPool:[...new Map([...catalog.trending,...catalog.movies].filter(item=>item.type==='movie'&&image(item.backdrop,'w1280')).map(item=>[titleKey(item),item])).values()];
    if(!pool.length)return;
    const change=spotlightHour!==hour||spotlightStyle!==style||!spotlightItems.length;
    if(change){
      const previous=new Set(spotlightHour!==hour&&spotlightStyle===style?spotlightItems.map(titleKey):[]),offset=(hour*count+(style==='netflix'?0:3))%pool.length;
      const rotated=[...pool.slice(offset),...pool.slice(0,offset)];
      spotlightItems=[...rotated.filter(item=>!previous.has(titleKey(item))),...rotated.filter(item=>previous.has(titleKey(item)))].slice(0,count);
      spotlightHour=hour;spotlightStyle=style;spotlightIndex=0;spotlightElapsed=0;
    }
    if(!spotlightItems.length){paintNetflixFeature(hero,style);return;}
    if(!change){spotlightElapsed+=delta;if(spotlightElapsed>=spotlightDuration){spotlightIndex=(spotlightIndex+1)%spotlightItems.length;spotlightElapsed=0;}}
    controls.hidden=spotlightItems.length<2;
    if(controls.children.length!==spotlightItems.length)controls.replaceChildren(...spotlightItems.map(()=>element('span','tv-prime-spotlight-dot')));
    [...controls.children].forEach((dot,index)=>{const active=index===spotlightIndex;dot.classList.toggle('is-active',active);dot.style.setProperty('--tv-spotlight-progress',active?String(Math.min(1,spotlightElapsed/spotlightDuration)):'0');});
    paintNetflixFeature(hero,style);
    const next=spotlightItems[spotlightIndex];
    if(selected!==next){showTitle(next);hero.classList.remove('tv-spotlight-arrive');void hero.offsetWidth;hero.classList.add('tv-spotlight-arrive');}
    warmSpotlightArtwork(spotlightItems[(spotlightIndex+1)%spotlightItems.length]);
  }
  // The timer never changes the actionable title while a viewer is on Play/My List.
  window.setInterval(()=>{if(!document.hidden&&spotlightActive())updatePrimeSpotlight();else spotlightTick=0;},250);
  const tvDiscoveryPreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  let tvDiscoveryChoice=null,tvDiscoveryPage=1,tvDiscoveryMedia='movies',tvDiscoveryJob=0;
  const genreChoices=[['Action',28,10759],['Adventure',12,10759],['Animation',16,16],['Comedy',35,35],['Crime',80,80],['Documentaries',0,99],['Drama',18,18],['Family',10751,10751],['Fantasy',14,10765],['History',36,0],['Horror',27,0],['Mystery',9648,9648],['Romance',10749,0],['Science fiction',878,10765],['Thriller',53,0],['Kids',0,10762],['Reality',0,10764],['Western',0,37],['War & politics',0,10768]];
  const providerChoices=[['Netflix','8'],['Prime Video','9'],['Disney+','337'],['Hulu','15'],['Apple TV+','350'],['Max','1899'],['Paramount+','531'],['Peacock','387']];
  const discoveryView=()=>tvDiscoveryPreview&&['genres','subscriptions'].includes(view);
  function discoveryNav(){
    if(!tvDiscoveryPreview)return;
    const nav=document.querySelector('.tv-nav');
    for(const [id,label] of [['genres','Genres'],['subscriptions','Subscriptions']]){
      let button=nav.querySelector('[data-tv-view="'+id+'"]');
      if(!button){button=element('button','',label);button.type='button';button.dataset.tvView=id;nav.insertBefore(button,nav.querySelector('[data-tv-view=mylist]'));button.addEventListener('click',()=>setView(id));}
      button.hidden=false;
    }
  }
  function discoveryButton(label,fn,cls='tv-discovery-option'){const button=element('button',cls,label);button.type='button';button.addEventListener('click',fn);return button;}
  const discoveryArtCache=new Map();
  const artTasks=[];let artRunning=0;
  function runArtTasks(){while(artRunning<3&&artTasks.length){const task=artTasks.shift();artRunning++;Promise.resolve().then(task).catch(()=>{}).finally(()=>{artRunning--;runArtTasks();});}}
  let providerLogoJob=null;
  function providerLogo(button,item){
    button.classList.add('tv-provider-tile');button.dataset.providerId=item[1];
    const mark=element('span','tv-provider-logo-wrap');
    const label=element('span','tv-provider-name',item[0]);
    button.replaceChildren(mark,label);
    mark.append(element('span','tv-provider-fallback',item[0]));
    if(!providerLogoJob)providerLogoJob=api('/api/tv/provider-logos',deadlineSignal(12000)).catch(()=>{providerLogoJob=null;return null;});
    providerLogoJob.then(data=>{
      const logoPath=data?.logos?.[item[1]],url=image(logoPath,innerWidth>=1600?'original':'w500');
      if(!url||!button.isConnected)return;
      const img=element('img','tv-provider-logo');img.alt='';img.decoding='async';
      img.addEventListener('load',()=>{if(button.isConnected){mark.replaceChildren(img);button.classList.add('tv-provider-has-logo');}},{once:true});
      img.addEventListener('error',()=>{if(img.src===url)img.src=image(logoPath,'w185');},{once:true});
      img.src=url;
    });
  }
  function discoveryArt(button,item,provider,used){
    if(provider){button.setAttribute('aria-label',item[0]);providerLogo(button,item);return;}
    button.classList.add('tv-genre-tile');button.replaceChildren(element('span','tv-genre-tile-label',item[0]));
    const key='genre:'+item[0];
    const pool=[...catalog.trending,...catalog.movies,...catalog.series,...catalog.curated.flatMap(row=>Array.isArray(row?.items)?row.items:[])].filter(title=>title.genres?.some(id=>id&&[item[1],item[2]].includes(id)));
    function choose(candidates){
      if(!button.isConnected)return false;
      const title=candidates.find(row=>row&&image(row.backdrop,'w780')&&!used.paths.has(row.backdrop)&&!used.titles.has(titleKey(row)));
      if(!title)return false;
      used.paths.add(title.backdrop);used.titles.add(titleKey(title));
      const img=element('img','tv-genre-tile-art');img.alt='';img.decoding='async';
      img.addEventListener('load',()=>{if(button.isConnected){button.prepend(img);button.classList.add('tv-has-art');}},{once:true});
      img.addEventListener('error',()=>{if(button.isConnected)choose(candidates);},{once:true});
      img.src=image(title.backdrop,'w780');
      return true;
    }
    artTasks.push(async()=>{
      if(!button.isConnected)return;
      const cached=discoveryArtCache.get(key)||[];
      if(choose([...cached,...pool]))return;
      const media=item[1]?'movies':'series';
      for(let page=1;page<=3&&button.isConnected;page++){
        const params=new URLSearchParams({page:String(page),sort:'popular',genre:String(item[1]||item[2])});
        try{
          const data=await api('/api/browse/'+media+'?'+params,deadlineSignal(10000));
          const candidates=(data.results||[]).map(raw=>catalogTitle(raw,media==='movies'?'movie':'tv')).filter(Boolean);
          discoveryArtCache.set(key,[...new Map([...(discoveryArtCache.get(key)||[]),...candidates].map(x=>[titleKey(x),x])).values()].slice(0,60));
          if(choose(candidates))return;
          if(page>=Number(data.total_pages||0))break;
        }catch{break;}
      }
    });
    queueMicrotask(runArtTasks);
  }
  const overviewCache=new Map();
  function overviewRequest(path){
    const cached=overviewCache.get(path);
    if(cached&&Date.now()-cached.time<600000)return cached.promise;
    if(overviewCache.size>=80)overviewCache.delete(overviewCache.keys().next().value);
    const promise=api(path,deadlineSignal(15000)).catch(error=>{overviewCache.delete(path);throw error;});
    overviewCache.set(path,{time:Date.now(),promise});return promise;
  }
  function renderDiscoveryOverview(page,job,provider,choice){
    const filters=element('div','tv-discovery-filters');
    const modes=[['overview','Overview'],...([['movies','All movies',1],['series','All series',2]].filter(row=>provider||choice[row[2]]))];
    for(const [kind,label] of modes){const btn=discoveryButton(label,()=>{tvDiscoveryMedia=kind;tvDiscoveryPage=1;renderDiscovery();},'tv-discovery-filter');btn.setAttribute('aria-pressed',String(kind==='overview'));filters.append(btn);}
    page.append(filters);
    const region=preferences?.region||'US';
    const note=element('p','tv-discovery-note',provider?'Subscription catalog in '+region+' · Weekly trends are TMDB rankings, not provider viewing counts.':'Weekly trends and ratings from TMDB.');
    page.append(note);
    const content=element('div','tv-discovery-overview');
    const status=element('p','tv-status','Loading collections…');content.append(status);page.append(content);
    const media=[['movies','movie',1],['series','tv',2]].filter(row=>provider||choice[row[2]]);
    const weekly=new URLSearchParams(provider?{provider:choice[1],region}:{movieGenre:String(choice[1]||0),tvGenre:String(choice[2]||0)});
    const valid=()=>job===tvDiscoveryJob&&discoveryView()&&page.isConnected;
    const rows=[];
    function addRow(title,items){
      if(!valid()||!items.length)return;
      const section=element('section','tv-discovery-collection');
      const heading=element('h3','',title);
      const track=element('div','tv-discovery-collection-grid');
      track.setAttribute('role','group');track.setAttribute('aria-label',title);
      const detail=element('div','tv-discovery-selection-detail');
      detail.setAttribute('aria-hidden','true');
      section.append(heading,track,detail);
      const seen=new Set();
      for(const item of items.filter(item=>item&&!seen.has(titleKey(item))&&seen.add(titleKey(item))).slice(0,12)){
        byTitle.set(titleKey(item),item);
        const card=makeCard(item);
        card.addEventListener('focus',()=>{
          detail.replaceChildren(element('strong','',item.name),element('span','',subtitle(item)));
        });
        track.append(card);
      }
      if(track.children.length){rows.push(section);content.append(section);}
    }
    const normalize=(data,hint)=>(Array.isArray(data?.results)?data.results:[]).map(raw=>catalogTitle(raw,hint)).filter(Boolean);
    const requests=[{title:provider?'Trending this week on '+choice[0]:'Trending this week',path:'/api/tv/discovery-week?'+weekly,hint:undefined}];
    for(const [kind,hint,index] of media){
      for(const [sort,label] of [['popular',kind==='movies'?'Popular movies':'Popular series'],['new',kind==='movies'?'Latest movie releases':'Recently premiered series'],['rating',kind==='movies'?'Highly rated movies':'Highly rated series']]){
        const params=new URLSearchParams({page:'1',sort});
        if(provider){params.set('provider',choice[1]);params.set('region',region);}else params.set('genre',String(choice[index]));
        requests.push({title:label,path:'/api/browse/'+kind+'?'+params,hint});
      }
    }
    // Limit simultaneous catalog calls while maintaining fixed shelf order.
    queueMicrotask(async()=>{
      let failed=0;
      for(let i=0;i<requests.length&&valid();i+=3){
        const batch=requests.slice(i,i+3);
        const results=await Promise.allSettled(batch.map(row=>overviewRequest(row.path)));
        if(!valid())return;
        results.forEach((result,index)=>{if(result.status==='fulfilled')addRow(batch[index].title,normalize(result.value,batch[index].hint));else failed++;});
      }
      if(!valid())return;
      status.hidden=rows.length>0;
      if(!rows.length)status.textContent=failed?'Collections could not load. Select All movies or All series to retry.':'No matching titles are available right now.';
      else if(failed){const warning=element('p','tv-discovery-note','Some collections are temporarily unavailable.');content.append(warning);}
    });
  }
  function renderDiscovery(){
    const job=++tvDiscoveryJob,provider=view==='subscriptions',heading=provider?'Subscriptions':'Genres';
    const page=element('section','tv-discovery-page');page.dataset.discoveryKind=provider?'subscriptions':'genres';
    const bar=element('div','tv-discovery-bar');
    bar.append(element('h2','',tvDiscoveryChoice?tvDiscoveryChoice[0]:heading));
    if(tvDiscoveryChoice)bar.append(discoveryButton('Back to '+heading,()=>{tvDiscoveryChoice=null;tvDiscoveryPage=1;renderDiscovery();},'tv-discovery-back'));
    page.append(bar);
    if(!tvDiscoveryChoice){
      if(provider)page.append(element('p','tv-discovery-note','Browse subscription catalog metadata for '+(preferences?.region||'US')+'. Availability varies; no subscription is included.'));
      const grid=element('div','tv-discovery-grid tv-discovery-choices '+(provider?'tv-provider-choices':'tv-genre-choices'));
      const usedArtwork={paths:new Set(),titles:new Set()};
      for(const item of (provider?providerChoices:genreChoices)){
        const button=discoveryButton(item[0],()=>{tvDiscoveryChoice=item;tvDiscoveryPage=1;tvDiscoveryMedia='overview';renderDiscovery();});
        grid.append(button);discoveryArt(button,item,provider,usedArtwork);
      }
      page.append(grid);shelves.replaceChildren(page);shelfViewport.scrollTop=0;grid.firstElementChild?.focus({preventScroll:true});return;
    }
    const choice=tvDiscoveryChoice;
    if(tvDiscoveryMedia==='overview'){
      renderDiscoveryOverview(page,job,provider,choice);shelves.replaceChildren(page);shelfViewport.scrollTop=0;bar.querySelector('button')?.focus({preventScroll:true});return;
    }
    const filters=element('div','tv-discovery-filters');
    filters.append(discoveryButton('Overview',()=>{tvDiscoveryMedia='overview';tvDiscoveryPage=1;renderDiscovery();},'tv-discovery-filter'));
    for(const [kind,label,index] of [['movies','Movies',1],['series','Series',2]]){
      if(!provider&&!choice[index])continue;
      const button=discoveryButton(label,()=>{tvDiscoveryMedia=kind;tvDiscoveryPage=1;renderDiscovery();},'tv-discovery-filter');button.setAttribute('aria-pressed',String(kind===tvDiscoveryMedia));filters.append(button);
    }
    page.append(filters);
    const grid=element('div','tv-discovery-grid tv-discovery-titles');
    const message=element('p','tv-status','Loading titles…');page.append(message,grid);shelves.replaceChildren(page);shelfViewport.scrollTop=0;bar.querySelector('button')?.focus({preventScroll:true});
    const params=new URLSearchParams({page:String(tvDiscoveryPage),sort:'popular'});
    if(provider){params.set('provider',choice[1]);params.set('region',preferences?.region||'US');}
    else params.set('genre',String(choice[tvDiscoveryMedia==='movies'?1:2]));
    if(tvDiscoveryMedia==='movies'&&preferredContentLanguage()==='hi')params.set('language','hi');
    const kind=tvDiscoveryMedia;
    api('/api/browse/'+kind+'?'+params,deadlineSignal(12000)).then(data=>{
      if(job!==tvDiscoveryJob||!discoveryView()||!page.isConnected)return;
      const items=(Array.isArray(data.results)?data.results:[]).map(item=>catalogTitle(item,kind==='movies'?'movie':'tv')).filter(Boolean);
      for(const item of items){byTitle.set(titleKey(item),item);grid.append(makeCard(item));}
      message.textContent=items.length?'':'No titles found on this page.';
      if(items.length)message.hidden=true;
      const pager=element('div','tv-discovery-pagination');
      if(tvDiscoveryPage>1)pager.append(discoveryButton('Previous page',()=>{tvDiscoveryPage--;renderDiscovery();}));
      pager.append(element('span','','Page '+tvDiscoveryPage));
      if(tvDiscoveryPage<Math.min(500,Number(data.total_pages)||0))pager.append(discoveryButton('Next page',()=>{tvDiscoveryPage++;renderDiscovery();}));
      page.append(pager);
    }).catch(()=>{if(job===tvDiscoveryJob&&page.isConnected){message.textContent='Could not load this catalog.';page.append(discoveryButton('Try again',renderDiscovery));}});
  }
  function renderView(preserveShelfFocus = false) {
    discoveryNav();
    // Curated rows arrive after the first paint. Restore the focused card when
    // the catalogue expands so remote users don't lose their place.
    const activeCard = (preserveShelfFocus||tvCinemaPolish) && shelves.contains(document.activeElement)
      ? { key: document.activeElement.dataset.titleKey,
          shelf: document.activeElement.closest('.tv-shelf')?.dataset.shelfTitle }
      : null;
    const status = catalogLoading ? t('loading', 'Loading titles…') :
      (languageSortPreview ? t('noLanguageTitles', 'No titles found in ' + selectedLanguageName() + '.', {language:selectedLanguageName()})
        : t('noTitles', 'No titles are available right now.'));
    for (const button of document.querySelectorAll('[data-tv-view]')) {
      if (button.dataset.tvView === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    activeShelf = null;
    shelves.style.transform = '';
    if(tvRedesign){document.body.dataset.tvBrowseView=view;shelfViewport.scrollTop=0;if(!preserveShelfFocus||!netflixFlow())homeCanvas().scrollTop=0;paintNetflixFeature($('tvHero'),readTvStyle());updatePrimeSpotlight();}
    if(discoveryView()){renderDiscovery();return;}
    if (view === 'search') {
      shelves.replaceChildren(shelf('Search results', searchResults, searchStatus));
      if(activeCard&&liveSearchEnabled){
        const cards=[...shelves.querySelectorAll('.tv-card')];
        const restored=cards.find(card=>card.dataset.titleKey===activeCard.key)||cards[0]||$('tvSearch').querySelector('button[type="submit"]');
        if(restored){restored.focus({preventScroll:true});reveal(restored);}
      }
      return;
    }
    if (view === 'mylist') {
      shelves.replaceChildren(shelf('My List', myList, 'Add titles with the My List button.'));
      if(tvCinemaPolish&&activeCard){const cards=[...shelves.querySelectorAll('.tv-card')];const restored=cards.find(card=>card.dataset.titleKey===activeCard.key)||cards[0]||document.querySelector('[data-tv-view=mylist]');restored?.focus({preventScroll:true});if(restored)reveal(restored);}
      return;
    }
    if (view !== 'home') {
      const movies = view === 'movies';
      shelves.replaceChildren(...(redesignedCinema()?catalogShelves(view,status):[shelf(movies ? 'Movies' : 'Series', catalog[view], status)]));
      if(tvCinemaPolish&&activeCard){const cards=[...shelves.querySelectorAll('.tv-card')];const restored=cards.find(card=>card.dataset.titleKey===activeCard.key)||cards[0]||document.querySelector('[data-tv-view][aria-current=page]');restored?.focus({preventScroll:true});if(restored)reveal(restored);}
      return;
    }
    if(tvCinemaPolish&&['prime','netflix'].includes(readTvStyle())&&expandedTvHome){
      const curated=catalog.curated.filter(row=>!['netflix-top-picks','prime-top-picks'].includes(row.id)&&row.items.length&&(row.id!=='hindi-cinema'||preferences?.language==='hi'||preferences?.region==='IN'));
      const netflixPicks=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(tvHostname)?(catalog.curated.find(row=>row.id==='netflix-top-picks')?.items||[]).filter(item=>item.type==='tv'&&item.releaseDate&&item.releaseDate<=new Date().toISOString().slice(0,10)).slice(0,10):[];
      const isPrime=readTvStyle()==='prime';
      const prime=catalog.curated.find(row=>row.id==='prime-top-picks')||curated.find(row=>row.id==='network-prime');
      const picks=(isPrime&&prime?.items?.length?prime.items:catalog.movies).slice(0,10);
      const networkOrder=[isPrime?'network-prime':'network-netflix','network-hbo','network-apple','network-disney',isPrime?'network-netflix':'network-prime','network-hulu'];
      const rankedKeys=new Set((isPrime?picks:netflixPicks).map(titleKey));
      const brands=networkOrder.map(id=>curated.find(row=>row.id===id)).filter(Boolean).map(row=>
        row.id===networkOrder[0]?{...row,items:row.items.filter(item=>!rankedKeys.has(titleKey(item)))}:row
      ).filter(row=>row.items.length);
      const optional=[{title:'Trending now',items:catalog.trending},{title:'TV shows',items:catalog.series},{title:'In your chosen language',items:catalog.languageTitles},{title:'Popular for your region',items:catalog.regional},...curated.filter(row=>!row.id.startsWith('network-'))].filter(row=>row.items?.length);
      const extra=optional.length?optional[Math.floor(Date.now()/3600000)%optional.length]:null;
      const rows=isPrime?[
        ...(catalog.justReleased.length?[shelf('New releases',catalog.justReleased,'')]:[]),
        ...(picks.length?[shelf('Top '+picks.length+' picks',picks,'',true)]:[]),
        ...brands.map(row=>shelf(row.title,row.items,'')),
        ...(extra?[shelf(extra.title,extra.items,'')]:[])
      ]:[
        ...(netflixPicks.length?[shelf('Netflix Top '+netflixPicks.length+' picks',netflixPicks,'',true)]:[]),
        shelf('Trending now',catalog.trending,status),
        shelf('Popular TV shows',catalog.series,status),
        shelf('Top movies',catalog.movies,status),
        ...(catalog.justReleased.length?[shelf('Recently added',catalog.justReleased,'')]:[]),
        ...curated.filter(row=>!row.id.startsWith('network-')).slice(0,6).map(row=>shelf(row.title,row.items,'')),
        ...brands.slice(0,3).map(row=>shelf(row.title,row.items,''))
      ];
      const sections=rows.filter(section=>section.querySelector('.tv-card'));
      shelves.replaceChildren(...(sections.length?sections:[shelf('Explore Zorvi',[],status)]));
    }else if (expandedTvHome) {
      if (languageSortPreview) {
        const title = selectedLanguageName();
        const curated = catalog.curated.filter(row => !['netflix-top-picks','prime-top-picks'].includes(row.id)&&row.items.length);
        const sections = [
          shelf(t('moviesIn', 'Movies in ' + title, {language:title}), catalog.languageTitles, status),
          shelf(t('seriesIn', 'Series in ' + title, {language:title}), catalog.languageSeries, status),
          shelf(t('popularIn', 'Popular in ' + title, {language:title}), catalog.trending, status),
          ...(catalog.justReleased.length ? [shelf(t('justReleased', 'Just Released'), catalog.justReleased, '')] : []),
          shelf(t('regionPopular', 'Popular for your region'), catalog.regional, status),
          ...curated.slice(0, 8).map(row => shelf(row.title, row.items, ''))
        ].filter(section => section.querySelector('.tv-card'));
        shelves.replaceChildren(...(sections.length ? sections : [shelf('Movies and series', [], status)]));
        addViewingSuggestionShelf();
        updateResume();
        if (activeCard) {
          const row = [...shelves.querySelectorAll('.tv-shelf')]
            .find(section => section.dataset.shelfTitle === activeCard.shelf);
          const cards = row ? [...row.querySelectorAll('.tv-card')] : [];
          const restored = cards.find(card => card.dataset.titleKey === activeCard.key) ||
            cards[0] || shelves.querySelector('.tv-card');
          if (restored) { restored.focus({ preventScroll: true }); reveal(restored); }
        }
        return;
      }
      const hindiChosen = preferences?.language === 'hi' || preferences?.region === 'IN';
      const curated = catalog.curated.filter(row => !['netflix-top-picks','prime-top-picks'].includes(row.id)&&row.items.length &&
        (row.id !== 'hindi-cinema' || hindiChosen));
      const seasonal = curated.filter(row => row.id === 'christmas');
      const regular = curated.filter(row => row.id !== 'christmas').slice(0, 10);
      const curatedSections = rows => rows.map(row => shelf(row.title, row.items, ''));
      const sections = [
        ...curatedSections(seasonal),
        ...(catalog.justReleased.length ? [shelf('Just Released', catalog.justReleased, '')] : []),
        shelf('Trending Now', catalog.trending, status),
        ...curatedSections(regular.slice(0, 4)),
        shelf('Popular Movies', catalog.movies, status),
        shelf('Series Worth Starting', catalog.series, status),
        ...(catalog.anime.length ? [shelf('Animation & Beyond', catalog.anime, '')] : []),
        ...curatedSections(regular.slice(4)),
        shelf('Popular for your region', catalog.regional, status),
        shelf('In your chosen language', catalog.languageTitles, status),
        ...(hindiChosen ? [shelf('Hindi Cinema', catalog.hindiCinema, '')] : [])
      ].filter(section => section.querySelector('.tv-card'));
      shelves.replaceChildren(...(sections.length ? sections :
        [shelf('Explore Zorvi', [], status)]));
    } else {
      // Preserve the existing browser TV homepage outside the installed app.
      shelves.replaceChildren(
        shelf('Popular for your region', catalog.regional, status),
        shelf('In your chosen language', catalog.languageTitles, status),
        ...((preferences?.language==='hi' || preferences?.region==='IN')
          ? [shelf('Hindi Cinema', catalog.hindiCinema, 'Hindi-language films · source availability varies')]
          : []),
        ...(catalog.justReleased.length?[shelf('Just Released',catalog.justReleased.slice(0,8),'')]:[]),
        shelf('Trending', catalog.trending, status),
        shelf('Movies', catalog.movies, status),
        shelf('Series', catalog.series, status)
      );
    }
    addViewingSuggestionShelf();
    updateResume();
    if (activeCard) {
      const row = [...shelves.querySelectorAll('.tv-shelf')]
        .find(section => section.dataset.shelfTitle === activeCard.shelf);
      const cards = row ? [...row.querySelectorAll('.tv-card')] : [];
      const restored = cards.find(card => card.dataset.titleKey === activeCard.key) ||
        cards[0] || shelves.querySelector('.tv-card');
      if (restored) { restored.focus({ preventScroll: true }); reveal(restored); }
    }
  }

  function setView(next) {
    clearTimeout(liveSearchTimer);
    searchRequest?.abort();
    if(tvCinemaPolish&&next==='search'&&view!=='search')searchReturnView=view;
    if(tvDiscoveryPreview&&['genres','subscriptions'].includes(next)){tvDiscoveryChoice=null;tvDiscoveryPage=1;}else ++tvDiscoveryJob;
    view = next;
    const searching = next === 'search';
    document.body.classList.toggle('tv-searching', searching);
    searchForm.hidden = !searching;
    $('tvHero').hidden = searching||discoveryView();
    document.body.classList.toggle('tv-discovery-view',discoveryView());
    searchToggle.setAttribute('aria-expanded', String(searching));
    if (searching) {
      searchStatus ||= t('searchHint', 'Enter a title to search.');
      if(qualityPreview&&liveSearchEnabled){
        const query=searchInput.value.trim();
        const fresh=query===completedSearchQuery&&Date.now()-completedSearchAt<60000;
        if(!fresh){searchResults=localTitleMatches(query);searchStatus=query.length>=2?t('searching','Searching…'):query?t('noMatches','No matching movies or series.'):t('searchHint','Enter a title to search.');}
        if(query.length>=2&&!fresh)liveSearchTimer=setTimeout(()=>void runLiveSearch(query),450);
      }
    } else if (discoveryView()||spotlightActive()) {} else if (next === 'mylist') showTitle(myList[0] || (tvCinemaPolish?null:selected));
    else if (next !== 'home') showTitle(catalog[next]?.[0] || (tvCinemaPolish?null:selected));
    else showTitle((languageSortPreview ? catalog.languageTitles[0] || catalog.languageSeries[0] : recent[0]) ||
      catalog.regional[0] || catalog.trending[0] || catalog.movies[0] || catalog.series[0]);
    renderView();
    window.scrollTo(0, 0);
    if (searching) (keyboard.firstElementChild||searchInput)?.focus();
  }

  let viewingSuggestions=[],suggestionSignature='',suggestionRequest=0;
  async function refreshProfileSuggestions(rows){
    if(!separateProfile)return;
    const watched=new Map();
    for(const row of (rows||[])){
      if(!['movie','tv'].includes(row.media_type)||!Number.isSafeInteger(Number(row.media_id))||Number(row.media_id)<1||(!row.completed&&Number(row.position_seconds)<5))continue;
      const key=row.media_type+'-'+row.media_id;
      if(!watched.has(key))watched.set(key,row);
    }
    const ordered=[...watched.values()].sort((a,b)=>Number(b.last_watched_at)-Number(a.last_watched_at));
    const signature=ordered.slice(0,6).map(x=>[x.media_type,x.media_id,Boolean(x.completed)].join(':')).join('|')+'#'+watched.size;
    if(signature===suggestionSignature)return;
    const request=++suggestionRequest;
    if(!ordered.length){viewingSuggestions=[];suggestionSignature=signature;if(view==='home')renderView(true);return;}
    const seeds=ordered.slice(0,6);
    const results=await Promise.allSettled(seeds.map(row=>api('/api/media/'+row.media_type+'/'+row.media_id,deadlineSignal(9000))));
    if(request!==suggestionRequest)return;
    const candidates=new Map();
    results.forEach((result,index)=>{
      if(result.status!=='fulfilled')return;
      const row=seeds[index],data=result.value,weight=(6-index)*(row.completed?1.3:1);
      for(const raw of (data.similar?.results||[]).slice(0,20)){
        const item=catalogTitle(raw,row.media_type);
        if(!item||!item.poster||watched.has(titleKey(item))||(languageSortPreview&&!matchesContentLanguage(item)))continue;
        const key=titleKey(item),existing=candidates.get(key);
        candidates.set(key,{item,score:(existing?.score||0)+weight+item.rating*.1});
      }
    });
    if(results.some(x=>x.status==='fulfilled')){
      viewingSuggestions=[...candidates.values()].sort((a,b)=>b.score-a.score).slice(0,20).map(x=>x.item);
      suggestionSignature=signature;
      if(view==='home')renderView(true);
    }
  }
  function addViewingSuggestionShelf(){
    if(view==='home'&&separateProfile&&viewingSuggestions.length){
      const section=shelf('Because You Watched',viewingSuggestions,'');
      section.id='tvViewingSuggestions';shelves.prepend(section);
    }
  }
  async function refreshAccountRecent() {
    const request = ++syncRequest;
    const revision = recentChanged;
    try {
      await pendingAccountSave;
      const session = await api('/api/auth/me', deadlineSignal(8000));
      if (request !== syncRequest || document.querySelector('.zpv-overlay')) return;
      const user = session.user?.id || null;
      const signIn = document.querySelector('.tv-sync-link:not([data-viewing-profile-switch])');
      if (signIn) signIn.hidden = Boolean(user);
      if (user !== syncUser) {
        syncUser = user;
        restoreRecent();
      }
      if (!user) return;
      const progress = await api('/api/progress', deadlineSignal(8000));
      if (request !== syncRequest || syncUser !== user || revision !== recentChanged || document.querySelector('.zpv-overlay')) return;
      void refreshProfileSuggestions(progress.results||[]);
      const seen = new Set();
      recent = [];
      for (const row of progress.results || []) {
        const key = row.media_type + '-' + row.media_id;
        if (seen.has(key) || row.completed || row.continue_hidden ||
            !(row.duration_seconds > 0 && row.position_seconds >= 5 &&
              row.position_seconds / row.duration_seconds < 0.93)) continue;
        seen.add(key);
        recent.push({ type:row.media_type, id:Number(row.media_id), name:row.title, poster:row.poster_path,
          season:row.season_number, episode:row.episode_number, episodeName:row.episode_title,
          time:row.position_seconds, duration:row.duration_seconds, resume:true,
          progress:row.duration_seconds > 0 ? row.position_seconds / row.duration_seconds : 0 });
        if (recent.length >= 15) break;
      }
      saveRecent();
      updateResume();
    } catch (_) { /* Keep the current device history when offline. */ }
  }

  function restoreRecent() {
    try {
      const stored = JSON.parse(localStorage.getItem(syncUser ? recentKey + ':' + syncUser : recentKey) || '[]');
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
    appearanceMode=false;modal.classList.remove('tv-appearance-mode');
    if(tvCinemaPolish){settingsOpener=document.activeElement;const cancel=document.getElementById('tvSettingsCancel');if(cancel)cancel.hidden=initial||!preferences;}
    let chosen = preferences?.language || 'en';
    if (initial && languageSortPreview) {
      try {
        if (localStorage.getItem('zorvi:site-language-chosen-v2') !== 'yes') chosen = 'en';
      } catch { chosen = 'en'; }
    }
    languageSelect.value = chosen;
    audioSelect.value = preferences?.audio || languageSelect.value;
    regionSelect.value = preferences?.region || primaryRegion[languageSelect.value] || 'US';
    const look=document.getElementById('tvExperienceSelect');if(look)look.value=readTvStyle();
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
  if (languageSortPreview) {
    // Avoid promising dubbed tracks where only catalog metadata is known.
    const note = modal.querySelector('.tv-locale-note');
    if (note) note.textContent = 'Movies and series will be selected by their original spoken language. For dubbed audio, the chosen streaming provider must offer that track.';
    const audioLabel = modal.querySelector('label[for="tvAudioLanguage"]');
    if (audioLabel) audioLabel.textContent = 'Show movies and series originally in';
    const uiLabel = modal.querySelector('label[for="tvUiLanguage"]');
    if (uiLabel) uiLabel.textContent = 'Title and description language';
  }
  preferences = restorePreferences();
  if (languageSortPreview) {
    // The selected language now belongs to the whole Zorvi website. Retain
    // the separately selected audio and region settings when switching UI.
    try {
      const selectedLanguage = localStorage.getItem('zorvi:site-language-chosen-v2') === 'yes' ?
        localStorage.getItem('zorvi:site-language-v2') : null;
      if (localeOptions.some(([code]) => code === selectedLanguage)) {
        preferences = { ...(preferences || {
          audio:selectedLanguage, region:primaryRegion[selectedLanguage] || 'US'
        }), language:selectedLanguage };
      }
    } catch {}
  }
  window.zorviTvPreferences = () => preferences;
  if (preferences) document.documentElement.lang = preferences.language;
  window.ZorviTVLocale?.apply(preferences?.language || 'en');
  languageSelect.addEventListener('change', () => {
    audioSelect.value = languageSelect.value;
    regionSelect.value = primaryRegion[languageSelect.value] || 'US';
  });
  // The visible account icon switches viewing profiles, not language.
  window.zorviTvOpenLanguageSetup=()=>{if(!window.ZorviTVPairing?.isLocked()&&!overlay)openLanguageSettings(false)};
  $('tvProfileButton').addEventListener('click',()=>{
    location.assign('/viewing-profiles?return='+encodeURIComponent(location.pathname+location.search+location.hash));
  });
  if(tvCinemaPolish){
    const look=document.getElementById('tvExperienceSelect'),trigger=document.getElementById('tvAppearanceButton');
    if(look&&trigger){
      trigger.hidden=false;look.parentElement.hidden=false;
      const cancel=element('button','tv-list-toggle','Cancel');cancel.type='button';cancel.id='tvSettingsCancel';cancel.hidden=true;cancel.addEventListener('click',()=>closeView());localeForm.querySelector('.tv-locale-actions')?.append(cancel);
      if(appearanceMenuPreview){
        const panel=element('section','tv-appearance-choices');panel.hidden=true;
        const heading=element('h2','','Choose your interface');heading.id='tvAppearanceTitle';
        panel.append(heading,element('p','','Choose a layout using your remote. Your account and viewing history stay the same.'));
        const options=element('div','tv-appearance-options');
        const choices=[];
        for(const [id,label,description] of [['zorvi','Original Zorvi','The original galaxy-inspired experience'],['netflix','Netflix-inspired','Black cinema layout and red accents'],['prime','Prime-inspired','Deep navy and cinematic artwork']]){
          const b=element('button','tv-appearance-choice');b.type='button';b.dataset.look=id;
          b.append(element('strong','',label),element('span','',description));
          b.addEventListener('click',()=>{if(!appearanceMode)return;try{localStorage.setItem(tvStyleKey,id);localStorage.setItem('zorvi:interface-intro:v1','1');}catch{}paintTvStyle(id);closeAppearance();selected=null;setView('home');trigger.focus({preventScroll:true});});
          choices.push(b);options.append(b);
        }
        const dismiss=element('button','tv-appearance-cancel','Cancel');dismiss.type='button';dismiss.addEventListener('click',()=>closeAppearance());panel.append(options,dismiss);localeForm.append(panel);
        function closeAppearance(){appearanceMode=false;panel.hidden=true;modal.hidden=true;modal.classList.remove('tv-appearance-mode');modal.setAttribute('aria-labelledby','tvLocaleTitle');trigger.focus({preventScroll:true});}
        trigger.addEventListener('click',()=>{if(window.ZorviTVPairing?.isLocked()||overlay)return;if(!preferences){openLanguageSettings(true);return;}appearanceMode=true;modal.classList.add('tv-appearance-mode');modal.setAttribute('aria-labelledby','tvAppearanceTitle');panel.hidden=false;modal.hidden=false;for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.look===readTvStyle()));(choices.find(b=>b.dataset.look===readTvStyle())||choices[0]).focus({preventScroll:true});});
        modal.addEventListener('zorvi:close-appearance',closeAppearance);
      }else trigger.addEventListener('click',()=>{if(window.ZorviTVPairing?.isLocked()||overlay)return;openLanguageSettings(false);look.focus({preventScroll:true});});
      window.addEventListener('storage',e=>{if(e.key===tvStyleKey||e.key===null){paintTvStyle(readTvStyle());const old=selected;if(old){selected=null;showTitle(old);}if(view==='home'||discoveryView()||(redesignedCinema()&&['movies','series'].includes(view)))renderView(true);}});
    }
  }
  localeForm.addEventListener('submit', event => {
    event.preventDefault();
    if(tvCinemaPolish){const look=document.getElementById('tvExperienceSelect');if(look){const value=tvStyleValid(look.value),changed=value!==readTvStyle();try{localStorage.setItem(tvStyleKey,value);}catch{}paintTvStyle(value);if(changed)setView('home');const old=selected;if(old){selected=null;showTitle(old);}}}
    preferences = { language: languageSelect.value, audio: audioSelect.value, region: regionSelect.value };
    try { localStorage.setItem(preferencesKey, JSON.stringify(preferences)); } catch {}
    document.documentElement.lang = preferences.language;
    window.ZorviTVLocale?.apply(preferences.language);
    if (window.ZorviSiteLanguage) {
      window.ZorviSiteLanguage.set(preferences.language,{refresh:false});
      languageSortPreview = true;
    }
    searchStatus = '';
    modal.hidden = true;
    if(tvCinemaPolish&&selected){const title=$('detailTitle');if(readTvStyle()!=='zorvi')title.textContent=selected.name;else{const item=selected;selected=null;showTitle(item);}}
    (tvCinemaPolish&&document.getElementById('tvAppearanceButton')?.getClientRects().length?document.getElementById('tvAppearanceButton'):$('tvProfileButton')).focus({preventScroll:true});
    void loadCatalog();
  });
  let tvReleaseAttempt=0,tvReleaseRequest=null,tvReleaseDirty=false;
  const normalized = (rows, hint) => preferContentTitles((Array.isArray(rows) ? rows : [])
      .map(item => catalogTitle(item, item?.media_type || hint)).filter(Boolean));
  let netflixRankAttempt=0,netflixRankRequest=null,netflixRankDirty=false;
  async function refreshNetflixRanking(){
    const style=readTvStyle(),activeId=style==='netflix'?'netflix-top-picks':style==='prime'?'prime-top-picks':'';
    if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(tvHostname)||!expandedTvHome||!activeId||!preferences||catalogLoading||document.hidden||overlay||!modal.hidden||window.ZorviTVPairing?.isLocked()||view!=='home')return;
    if(!netflixRankRequest&&Date.now()-netflixRankAttempt>=300000){
      netflixRankAttempt=Date.now();const revision=catalogRevision;
      netflixRankRequest=api('/api/collections',deadlineSignal(15000)).then(payload=>{
        if(revision!==catalogRevision)return;
        // Commit both rows from the same response, preserving the last good
        // data for any category missing during a partial upstream outage.
        const signature=rows=>JSON.stringify(rows.map(x=>[titleKey(x),x.name,x.poster,x.backdrop]));
        for(const id of [activeId,'network-'+style]){
          const row=payload.collections?.find(x=>x.id===id);
          if(!Array.isArray(row?.results)){netflixRankAttempt=Date.now()-240000;continue;}
          const items=id===activeId?row.results.map(raw=>catalogTitle(raw,'tv')).filter(Boolean).slice(0,10):normalized(row.results,row.type);
          if(!items.length){netflixRankAttempt=Date.now()-240000;continue;}
          const previous=catalog.curated.find(x=>x.id===id);
          if(previous&&previous.title===row.title&&signature(items)===signature(previous.items))continue;
          netflixRankDirty=true;
          catalog.curated=[...catalog.curated.filter(x=>x.id!==id),{id,title:row.title,items}];
          items.forEach(item=>byTitle.set(titleKey(item),item));
        }
      }).catch(()=>{netflixRankAttempt=Date.now()-240000;}).finally(()=>{netflixRankRequest=null;});
      await netflixRankRequest;
    }
    if(netflixRankDirty&&readTvStyle()===style&&!document.hidden&&!overlay&&modal.hidden&&view==='home'&&!shelves.contains(document.activeElement)){netflixRankDirty=false;renderView(true);}
  }
  function applyTvReleases(payload){
    const today=new Date().toISOString().slice(0,10),cutoff=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
    const rows=[];
    for(const [field,kind] of [['movies','movie'],['series','tv']]){
      if(Array.isArray(payload[field]))rows.push(...preferContentTitles(payload[field].map(row=>catalogTitle(row,kind)).filter(Boolean)));
      else rows.push(...catalog.justReleased.filter(item=>item.type===kind));
    }
    const fresh=[...new Map(rows.filter(item=>item.releaseDate>=cutoff&&item.releaseDate<=today).map(item=>[titleKey(item),item])).values()]
      .sort((a,b)=>b.releaseDate.localeCompare(a.releaseDate)).slice(0,32);
    const signature=rows=>JSON.stringify(rows.map(item=>[titleKey(item),item.releaseDate,item.name,item.poster,item.backdrop]));
    if(signature(fresh)!==signature(catalog.justReleased))tvReleaseDirty=true;
    catalog.justReleased=fresh;
    for(const item of fresh)byTitle.set(titleKey(item),item);
  }
  async function refreshTvReleases(){
    if(!preferences||catalogLoading||document.hidden||overlay||!modal.hidden||window.ZorviTVPairing?.isLocked())return;
    if(view!=='home')return;
    if(!tvReleaseRequest&&Date.now()-tvReleaseAttempt>=300000){
      tvReleaseAttempt=Date.now();const revision=catalogRevision;
      tvReleaseRequest=api('/api/just-released',deadlineSignal(15000)).then(payload=>{
        if(revision!==catalogRevision)return;
        if(Array.isArray(payload.movies)||Array.isArray(payload.series))applyTvReleases(payload);
        if(!Array.isArray(payload.movies)||!Array.isArray(payload.series))tvReleaseAttempt=Date.now()-240000;
      }).catch(()=>{tvReleaseAttempt=Date.now()-240000;}).finally(()=>{tvReleaseRequest=null;});
      await tvReleaseRequest;
    }
    if(tvReleaseDirty&&!document.hidden&&!overlay&&modal.hidden&&view==='home'&&!shelves.contains(document.activeElement)){tvReleaseDirty=false;renderView(true);}
  }
  async function loadExpandedHome(revision) {
    if (!expandedTvHome) return;
    // The core TV catalogue is already visible. Optional editorial API calls
    // run independently, so one unavailable collection never hides other rows.
    const [collections, released, anime] = await Promise.allSettled([
      api('/api/collections', deadlineSignal(12000)),
      api('/api/just-released', deadlineSignal(12000)),
      api('/api/anime', deadlineSignal(12000))
    ]);
    if (revision !== catalogRevision) return;
    if (collections.status === 'fulfilled') {
      if(collections.value.collections?.some(row=>row.id===readTvStyle()+'-top-picks'))netflixRankAttempt=Date.now();
      catalog.curated = (Array.isArray(collections.value.collections)
        ? collections.value.collections : [])
        .map(row => ({
          id: String(row.id || '').slice(0, 32),
          title: String(row.title || '').trim().slice(0, 70),
          items: ['netflix-top-picks','prime-top-picks'].includes(row.id)?(Array.isArray(row.results)?row.results:[]).map(raw=>catalogTitle(raw,'tv')).filter(Boolean).slice(0,10):normalized(row.results, row.type)
        }))
        .filter(row => row.title && row.items.length);
    } else catalog.curated = [];

    // Keep useful genre rows even if curated collections are unavailable.
    if (!catalog.curated.length) {
      const pool = [...new Map([...catalog.movies, ...catalog.series, ...catalog.trending]
        .map(item => [titleKey(item), item])).values()];
      const categories = [
        ['action', 'Action & Adventure', [28,10759]],
        ['space', 'Sci-Fi & Fantasy', [878,10765,14]],
        ['comedy', 'Comedy Night', [35]],
        ['thrillers', 'Thrillers & Mysteries', [53,9648]],
        ['family', 'Family Movie Night', [10751]],
        ['animation', 'Animation & Beyond', [16]]
      ];
      catalog.curated = categories.map(([id,title,genres]) => ({
        id, title, items: pool.filter(item => item.genres.some(genre => genres.includes(genre))).slice(0, 14)
      })).filter(row => row.items.length);
    }

    if(released.status==='fulfilled'){applyTvReleases(released.value);tvReleaseAttempt=Date.now();}
    catalog.anime = anime.status === 'fulfilled' ? normalized(anime.value.results, 'tv') : [];
    if (!catalog.anime.length) catalog.anime = [...catalog.series, ...catalog.trending]
      .filter(item => item.type === 'tv' && item.genres.includes(16)).slice(0, 20);
    for (const items of [catalog.justReleased, catalog.anime, ...catalog.curated.map(row => row.items)])
      for (const item of items) byTitle.set(titleKey(item), item);
    if (!catalogLoading&&(view==='home'||(redesignedCinema()&&['movies','series'].includes(view)))) renderView(true);
  }

  async function loadCatalog(retry=0) {
    const revision = ++catalogRevision;
    window.ZorviTVStartup?.stage(retry?'Reconnecting to Zorvi…':'Preparing your home…');
    // Do not show stale categories when the user switches language/region.
    if (expandedTvHome) {
      catalog.curated = [];
      catalog.justReleased = [];
      catalog.anime = [];
    }
    catalogLoading = true;
    try {
      const prefs = preferences || {language:'en',region:'GB',audio:'en'};
      const params = new URLSearchParams({language:prefs.language,region:prefs.region});
      if (languageSortPreview) {
        params.set('languageSort', '1');
        params.set('contentLanguage', prefs.audio || prefs.language);
      }
      const data = await api('/api/tv/catalog?' + params,deadlineSignal(9000));
      if (revision !== catalogRevision) return;
      for (const [name, hint] of [['movies','movie'],['series','tv'],['trending',''],['regional','movie'],['languageTitles','movie'],['languageSeries','tv']]) {
        catalog[name] = preferContentTitles((Array.isArray(data[name]) ? data[name] : [])
          .map(row => catalogTitle(row,hint)).filter(Boolean));
        for (const item of catalog[name]) byTitle.set(titleKey(item),item);
      }
    } catch {
      // Older backend fallback. Regional shelves remain empty until its catalog route is deployed.
      await Promise.all(['trending','movies','series'].map(async name => {
        try {
          const data = await api('/api/' + name,deadlineSignal(6000));
          if (revision !== catalogRevision) return;
          const hint = name === 'movies' ? 'movie' : name === 'series' ? 'tv' : '';
          catalog[name] = preferContentTitles((Array.isArray(data.results) ? data.results : [])
            .map(row => catalogTitle(row,hint)).filter(Boolean));
          for (const item of catalog[name]) byTitle.set(titleKey(item),item);
        } catch {}
      }));
    }
    if (revision !== catalogRevision) return;
    // Only display Hindi cinema when Hindi is chosen or the TV country is India.
    // Pull true Hindi originals (not merely Hindi-translated film descriptions).
    catalog.hindiCinema = [];
    if (preferences?.language==='hi' || preferences?.region==='IN') {
      try {
        const hindi=await api('/api/browse/movies?language=hi&page=1&sort=popular',deadlineSignal(6000));
        if(revision !== catalogRevision) return;
        catalog.hindiCinema=(Array.isArray(hindi.results)?hindi.results:[])
          .filter(row=>row.original_language==='hi')
          .map(row=>catalogTitle(row,'movie')).filter(Boolean);
        for(const item of catalog.hindiCinema) byTitle.set(titleKey(item),item);
      }catch(err){console.warn('Hindi cinema discovery unavailable:',err.message);}
    }
    if (revision !== catalogRevision) return;
    if(!catalog.movies.length&&!catalog.series.length&&!catalog.trending.length&&retry<1){await new Promise(resolve=>setTimeout(resolve,900));if(revision===catalogRevision)return loadCatalog(retry+1);return;}
    catalogLoading = false;
    if (!spotlightActive()&&(!tvShell.contains(document.activeElement) || !shelves.contains(document.activeElement))) {
      showTitle(view === 'home' ? (languageSortPreview ? catalog.languageTitles[0] || catalog.languageSeries[0] : recent[0]) ||
        catalog.regional[0] || catalog.trending[0] || catalog.movies[0] || catalog.series[0]
        : view === 'mylist' ? myList[0] || selected : catalog[view]?.[0] || selected);
    }
    if (view !== 'search'&&!discoveryView()) renderView();
    window.ZorviTVStartup?.finish(catalog.movies.length||catalog.series.length||catalog.trending.length?'ready':'connection');
    if (expandedTvHome) void loadExpandedHome(revision);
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
  function localTitleMatches(query){
    const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if(!words.length)return [];
    return [...byTitle.values()].filter(item=>words.every(word=>item.name.toLowerCase().includes(word))).slice(0,20);
  }
  async function runLiveSearch(query,manual=false){
    clearTimeout(liveSearchTimer);searchRequest?.abort();
    if(view!=='search'||!query)return;
    const request=new AbortController();searchRequest=request;
    let timedOut=false;const deadline=setTimeout(()=>{timedOut=true;request.abort();},15000);
    if(manual&&!searchResults.length){searchStatus=t('searching','Searching…');renderView(true);}
    try{
      const params=new URLSearchParams({q:query});
      if(languageSortPreview){params.set('language',preferences?.language||'en');params.set('region',preferences?.region||'GB');}
      const data=await api('/api/search?'+params,request.signal);
      if(request.signal.aborted||request!==searchRequest||view!=='search'||searchInput.value.trim()!==query)return;
      const matches=(Array.isArray(data.results)?data.results:[]).map(row=>catalogTitle(row)).filter(Boolean);
      const unique=new Map(matches.map(item=>[titleKey(item),item]));
      for(const item of localTitleMatches(query))if(!unique.has(titleKey(item)))unique.set(titleKey(item),item);
      searchResults=[...unique.values()];
      if(languageSortPreview)searchResults.sort((a,b)=>Number(matchesContentLanguage(b))-Number(matchesContentLanguage(a)));
      searchStatus=t('noMatches','No matching movies or series.');
      completedSearchQuery=query;completedSearchAt=Date.now();
    }catch{
      if((request.signal.aborted&&!timedOut)||request!==searchRequest||view!=='search'||searchInput.value.trim()!==query)return;
      completedSearchQuery='';completedSearchAt=0;
      searchResults=localTitleMatches(query);searchStatus=t('searchFailed','Search is unavailable right now. Try again.');
    }finally{clearTimeout(deadline);}
    if(overlay)return;
    renderView(true);
    // Live updates never take focus from the on-screen keyboard. Manual Search retains existing focus behavior.
    if(manual&&searchForm.contains(document.activeElement))shelves.querySelector('.tv-card')?.focus({preventScroll:true});
  }
  if(liveSearchEnabled){
    searchInput.addEventListener('input',()=>{
      clearTimeout(liveSearchTimer);searchRequest?.abort();
      completedSearchQuery='';completedSearchAt=0;
      const query=searchInput.value.trim();
      searchResults=localTitleMatches(query);
      searchStatus=query.length>=2?t('searching','Searching…'):query?t('noMatches','No matching movies or series.'):t('searchHint','Enter a title to search.');
      if(view==='search')renderView(true);
      if(query.length>=2&&view==='search')liveSearchTimer=setTimeout(()=>void runLiveSearch(query),450);
    });
    searchForm.addEventListener('submit',event=>{
      event.preventDefault();const query=searchInput.value.trim();
      if(!query){keyboard.firstElementChild.focus();return;}
      void runLiveSearch(query,true);
    });
  }else{
  searchInput.addEventListener('input', () => {
    searchRequest?.abort();
    searchResults = [];
    searchStatus = t('searchHint', 'Enter a title to search.');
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
    searchStatus = t('searching', 'Searching…');
    renderView();
    try {
      const searchParams = new URLSearchParams({ q: query });
      if (languageSortPreview) {
        searchParams.set('language', preferences?.language || 'en');
        searchParams.set('region', preferences?.region || 'GB');
      }
      const data = await api('/api/search?' + searchParams, request.signal);
      if (request.signal.aborted) return;
      searchResults = (Array.isArray(data.results) ? data.results : []).map(row => catalogTitle(row)).filter(Boolean);
      if (languageSortPreview) searchResults.sort((a, b) =>
        Number(matchesContentLanguage(b)) - Number(matchesContentLanguage(a)));
      searchStatus = t('noMatches', 'No matching movies or series.');
    } catch {
      if (request.signal.aborted) return;
      const words = query.toLowerCase().split(/\s+/);
      searchResults = [...byTitle.values()].filter(item => words.every(word => item.name.toLowerCase().includes(word)));
      searchStatus = t('searchFailed', 'Search is unavailable right now. Try again.');
    }
    renderView();
    const first = shelves.querySelector('button');
    if (first && searchForm.contains(document.activeElement)) first.focus();
  });

  }
  for (const button of document.querySelectorAll('[data-tv-view]')) {
    button.addEventListener('click', () => setView(button.dataset.tvView));
  }

  function closeView() {
    if(window.ZorviTVPairing?.isLocked())return window.ZorviTVPairing.back?.()??true;
    const notice=announcementClose();
    if(notice&&document.activeElement===notice){notice.click();return true;}
    if (window.ZorviTVPairing?.isLocked()) { window.ZorviTVPairing.focus(); return true; }
    if (document.fullscreenElement) { void document.exitFullscreen().catch(() => {}); return true; }
    if (!modal.hidden) {
      if(appearanceMode){modal.dispatchEvent(new Event('zorvi:close-appearance'));return true;}
      // Back cancels Language & Region (unsaved). On first run a choice is required, so keep it open.
      if (preferences) {
        modal.hidden = true;
        const opener=tvCinemaPolish&&settingsOpener?.isConnected&&settingsOpener.getClientRects().length&&!settingsOpener.closest('[hidden],[inert]')?settingsOpener:$('tvProfileButton');opener?.focus({preventScroll:true});settingsOpener=null;
      } else if (!modal.contains(document.activeElement)) {
        languageSelect.focus({ preventScroll: true });
      }
      return true;
    }
    if (overlay) {
      if (overlay.classList.contains('tv-controls-hidden')) {
        showControls();
        restoreHiddenControlsFocus();
        return true;
      }
      // Native Fire TV Back returns from a provider's iframe to Zorvi's own controls.
      if (overlay.classList.contains('tv-provider-active') ||
          (embed && !embed.commandable && document.activeElement === activeMedia)) {
        overlay.classList.remove('tv-provider-active');
        showControls();
        transport?.primary?.focus({ preventScroll: true });
        return true;
      }
      const menu = overlay.querySelector('#zpv-source-menu');
      if (menu && !menu.hidden) {
        menu.hidden = true;
        overlay.querySelector('#zpv-change')?.setAttribute('aria-expanded', 'false');
        const server=overlay.querySelector('#tvServerButton');
        (tvCinemaPolish&&(!server||server.hidden)?transport?.primary:server)?.focus({ preventScroll: true });
        return true;
      }
      if (overlay.classList.contains('tv-episodes-open')) {
        overlay.classList.remove('tv-episodes-open');
        const picker = overlay.querySelector('.zpv-episode button[aria-controls="zpv-season-picker"]');
        if (picker?.getAttribute('aria-expanded') === 'true') picker.click();
        overlay.querySelector('#tvEpisodeButton')?.focus({ preventScroll: true });
        return true;
      }
      if (overlay.classList.contains('tv-options-open')) {
        setOptions(false);
        transport?.primary?.focus({ preventScroll: true });
        return true;
      }
      overlay.querySelector('.zpv-utilities button')?.click();
      return true;
    }
    if (!searchForm.hidden) {
      const previous=tvCinemaPolish?searchReturnView:'home';setView(previous);
      (tvCinemaPolish?document.querySelector('[data-tv-view][aria-current=page]')||searchToggle:searchToggle)?.focus({preventScroll:true});
      return true;
    }
    if(discoveryView()&&tvDiscoveryChoice){tvDiscoveryChoice=null;tvDiscoveryPage=1;renderDiscovery();return true;}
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
    if (window.ZorviTVPairing?.isLocked()) { window.ZorviTVPairing.focus(); return true; }
    if (overlay && !overlay.isConnected) updatePlayer();
    if (overlay?.classList.contains('tv-controls-hidden')) return true;
    if (overlay) showControls();
    const active = document.activeElement;
    const usable = active && active !== document.body && active.isConnected &&
      active.getClientRects().length && !active.closest('[hidden],[inert]');
    if (usable && !(overlay && active === activeMedia)) return true;
    if (!modal.hidden) { languageSelect.focus({ preventScroll: true }); return true; }
    if (overlay) {
      showControls();
      (transport?.primary || overlay.querySelector('.tv-transport-footer button'))?.focus({ preventScroll: true });
      return true;
    }
    restoreBrowsingFocus();
    return true;
  };

  // CineSrc is driven through postMessage, so its iframe must never keep remote focus: arrow
  // keys sent into a cross-origin frame never reach these handlers. (Alternate providers are
  // focused on purpose with the "Player" button; Back brings focus out of them.)
  window.addEventListener('blur', () => setTimeout(() => {
    if (overlay?.isConnected && activeMedia && document.activeElement === activeMedia && !overlay.classList.contains('tv-provider-active')) {
      showControls();
      transport?.primary.focus({ preventScroll: true });
    }
  }, 0));

  // The video stays visible while the chrome fades out after five seconds.
  // Only actual viewer input (not provider play/time events) resets this clock.
  function tvMenuOpen(player){
    if(!player)return false;
    const visible=node=>Boolean(node&&!node.closest('[hidden],[inert]')&&node.getClientRects().length&&getComputedStyle(node).visibility==='visible'&&getComputedStyle(node).display!=='none');
    if([...player.querySelectorAll('#zpv-source-menu,.zpv-picker,.zpv-unavailable,.zpv-binge,.zpv-premium-unlock')].some(visible))return true;
    return (player.classList.contains('tv-episodes-open')&&visible(player.querySelector('.zpv-episode')))||
      (player.classList.contains('tv-options-open')&&visible(player.querySelector('.zpv-controls')));
  }
  let lastControlsInput=0;
  function scheduleControlsFade(player){
    clearTimeout(hideControlsTimer);
    hideControlsTimer=setTimeout(()=>{
      if(overlay!==player||!player.isConnected||document.hidden)return;
      if(!player.querySelector('.zpv-screen iframe,.zpv-screen video')||tvMenuOpen(player)){lastControlsInput=performance.now();scheduleControlsFade(player);return;}
      const remaining=controlsIdleMs-(performance.now()-lastControlsInput);
      if(remaining>15){scheduleControlsFade(player);return;}
      const focused=document.activeElement;
      if(focused&&player.contains(focused)&&focused!==activeMedia){
        // Move focus off the chrome before hiding it; never move the video itself.
        player.tabIndex=-1;player.focus({preventScroll:true});
      }
      player.classList.add('tv-controls-hidden');
    },Math.max(100,controlsIdleMs-(performance.now()-lastControlsInput)));
  }
  function showControls(){
    if(!overlay?.isConnected)return;
    lastControlsInput=performance.now();
    overlay.classList.remove('tv-controls-hidden');
    scheduleControlsFade(overlay);
  }

  function restoreHiddenControlsFocus() {
    if (!overlay) return;
    const menu = overlay.querySelector('#zpv-source-menu');
    const target = (menu && !menu.hidden && menu.querySelector('button:not(:disabled)')) ||
      (overlay.classList.contains('tv-episodes-open') &&
        overlay.querySelector('.zpv-episode button:not(:disabled)')) ||
      transport?.primary;
    if (target?.isConnected) target.focus({ preventScroll:true });
  }

  // Mouse, touch and scrolling also count as TV interaction in Silk / browsers.
  // Native Fire OS D-pad input is covered by keydown via zorviTvRemoteKey.
  let lastPointer=null;
  for (const type of ['pointermove','pointerdown','touchstart','wheel']) {
    document.addEventListener(type,event=>{
      if(!overlay||!event.isTrusted)return;
      if(type==='pointermove'){
        const point=[event.clientX,event.clientY];
        if(lastPointer&&Math.abs(point[0]-lastPointer[0])+Math.abs(point[1]-lastPointer[1])<3)return;
        lastPointer=point;
      }
      showControls();
    },{passive:true,capture:true});
  }
  // Native/WebView focus recovery and provider updates are not viewer input.
  // D-pad, click, touch, and explicit player actions own the inactivity clock.
  document.addEventListener('click',event=>{if(overlay?.contains(event.target)&&event.isTrusted)showControls();},true);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && overlay) showControls();
    else if (document.hidden) clearTimeout(hideControlsTimer);
  });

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
        status.textContent = tEnglish('You’re on the latest episode.');
        return;
      }
      seasonField.value = String(nextSeason);
      episodeField.value = String(nextNumber);
      episodeField.dispatchEvent(new Event('change'));
      // Switching episode rebuilds the player; keep remote focus on a visible player control.
      requestAnimationFrame(() => window.zorviTvRestoreFocus());
      setTimeout(() => window.zorviTvRestoreFocus(), 1500);
    } catch {
      if (button.isConnected) status.textContent = tEnglish('Couldn’t load the next episode. Try again.');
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
    if (!position || !entry || position.time < 1 ||
        overlay?.querySelector('.zpv-source[aria-pressed=true]')?.textContent.match(/demo|sample video/i)) return;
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
    if (syncUser && embed && Date.now() - lastAccountSave >= 20000 &&
        (entry.type === 'movie' || (positive(position.season) && positive(position.episode)))) {
      lastAccountSave = Date.now();
      pendingAccountSave = fetch('/api/progress', {
        method:'PUT', credentials:'same-origin', keepalive:true, signal:deadlineSignal(8000), headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ media_type:entry.type, media_id:entry.id, season_number:position.season,
          episode_number:position.episode, title:entry.name, episode_title:entry.episodeName || '',
          poster_path:entry.poster || '', position_seconds:position.time, duration_seconds:position.duration })
      }).catch(() => {});
    }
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
          if (embed === current && !embed.playing) transport.status.textContent = 'Playback not confirmed. Press Play or choose Servers.';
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
    transport.timeline.disabled = !seekable || Boolean(embed && (!embed.commandable || !embed.ready));
    overlay?.classList.toggle('tv-timeline-available', !transport.timeline.disabled);
    transport.timeline.max = seekable ? duration : 1;
    transport.timeline.value = seekable ? time : 0;
    transport.timeline.style.setProperty('--tv-fill', (seekable ? Math.min(100, 100 * time / duration) : 0) + '%');
    transport.timeline.setAttribute('aria-valuetext', timeLabel(time));
    const label = timeLabel(time) + ' / ' + (seekable ? timeLabel(duration) : '–:––');
    if (transport.clock.textContent !== label) transport.clock.textContent = label;
  }

  function primeTransportIcon(control,kind,label){
  const paths={play:'<path d="M8 5v14l12-7z" fill="currentColor" stroke="none"/>',pause:'<path d="M7 5h4v14H7zm6 0h4v14h-4z" fill="currentColor" stroke="none"/>',rewind:'<path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/><text x="12" y="15.5" text-anchor="middle" font-size="8" stroke="none" fill="currentColor" font-weight="700">10</text>',forward:'<path d="M20 10a8 8 0 1 0-2 8M20 4v6h-6"/><text x="12" y="15.5" text-anchor="middle" font-size="8" stroke="none" fill="currentColor" font-weight="700">10</text>',volume:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',muted:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>',fullscreen:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>'};
  if(!paths[kind])return;
  if(control.dataset.primeIcon!==kind){control.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[kind]+'</svg>';control.dataset.primeIcon=kind;}
  control.setAttribute('aria-label',label);control.title=label;
}
  function syncPlayState() {
    // CineSrc can accept queued Play before reporting ready; keep the TV's Play button.
    const external = embed && !embed.commandable;
    const label = external ? 'Open Source Controls' : isPlaying() ? 'Pause' : 'Play';
    transport.primary.setAttribute('aria-label', external
      ? t('sourceControls', 'Open Source Controls') : isPlaying()
        ? t('pause', 'Pause') : t('play', 'Play'));
    if(tvCinemaPolish&&['netflix','prime'].includes(readTvStyle())&&!external){primeTransportIcon(transport.primary,isPlaying()?'pause':'play',tEnglish(label));}
    else{delete transport.primary.dataset.primeIcon;transport.primary.textContent = isPlaying() ? 'Ⅱ ' + t('pause', 'Pause') : external ? t('sourceControls', 'Source Controls') : '▶ ' + t('play', 'Play');}
  }

  window.addEventListener('message', event => {
    if (!embed || !activeMedia?.isConnected || event.source !== activeMedia.contentWindow ||
        !event.data || typeof event.data !== 'object') return;
    if (event.origin !== embed.origin) return;
    const data = embed.commandable ? event.data
      : event.data.type === 'PLAYER_EVENT' ? event.data.data : null;
    if (!data || typeof data !== 'object') return;
    const { currentTime, duration } = data;
    const type = embed.commandable ? data.type : 'cinesrc:' + data.event;
    if (type === 'cinesrc:ready') {
      embed.ready = true;
      overlay?.classList.remove('tv-external-controls');
      syncPlayState();
      if (embed.pending) {
        sendEmbed(embed.pending);
        embed.pending = null;
      }
    } else if (type === 'cinesrc:play' || type === 'cinesrc:pause' || type === 'cinesrc:ended') {
      embed.ready = true;
      overlay?.classList.remove('tv-external-controls');
      embed.playing = type === 'cinesrc:play';
      clearTimeout(embed.timeout);
      transport.status.textContent = '';
      syncPlayState();
    } else if (type === 'cinesrc:error') {
      embed.playing = false;
      clearTimeout(embed.timeout);
      transport.status.textContent = overlay.classList.contains('zpv-auto-preview')?'Playback interrupted. Press Retry to reopen this title.':'CineSrc reported a playback error. Choose Retry to reopen this episode.';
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
    void refreshAccountRecent();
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
    if (media === activeMedia && transport?.primary?.isConnected) return;
    const changedSource = Boolean(activeMedia);
    activeMedia = media;
    clearTimeout(embed?.timeout);
    embed = null;
    transport = null;
    overlay.querySelector('.tv-player-transport')?.remove();
    overlay.querySelector('.tv-quality-option')?.remove();
    overlay.classList.remove('tv-provider-active', 'tv-iframe-focused', 'tv-episodes-open', 'tv-options-open', 'tv-timeline-available');
    // The original source menu lives inside the otherwise-hidden browser toolbar.
    // Move it into the overlay so it remains visible to Fire TV remote users.
    const sourceMenu = overlay.querySelector('#zpv-source-menu');
    if (sourceMenu && sourceMenu.parentElement !== overlay) overlay.append(sourceMenu);
    if (!media) {
      const waiting = element('div', 'tv-player-transport tv-player-waiting');
      const center = element('div', 'tv-transport-center');
      const play = element('button', 'zpv-btn tv-player-primary', '▶ ' + t('startVideo', 'Start Video'));
      play.id = 'tvPlayerControls';
      play.type = 'button';
      play.addEventListener('click', () => {
        const retry = overlay?.querySelector('#zpv-retry')||overlay?.querySelector('.zpv-actions > button:nth-child(3)');
        if (retry) retry.click();
        else overlay?.querySelector('.zpv-actions > button:nth-child(2)')?.click();
      });
      center.append(play);
      const footer = element('div', 'tv-transport-footer');
      const servers = element('button', 'zpv-btn', 'Servers');
      servers.id = 'tvServerButton';
      servers.type = 'button';
      servers.addEventListener('click', () => overlay?.querySelector('#zpv-change')?.click());
      const back = element('button', 'zpv-btn', 'Back');
      back.type = 'button';
      back.addEventListener('click', closeView);
      if(overlay.classList.contains('zpv-auto-preview'))servers.hidden=overlay.querySelectorAll('#zpv-source-menu .zpv-source:not(.zpv-source-locked)').length<2;
      footer.append(servers, back);
      const status = element('p', 'tv-transport-status', overlay.classList.contains('zpv-auto-preview')?'Preparing playback…':t('videoSource', 'Choosing a video source…'));
      waiting.append(center, footer, status);
      overlay.append(waiting);
      transport = {primary:play, status, timeline:{disabled:true},clock:{textContent:''}};
      play.focus({preventScroll:true});
      showControls();
      return;
    }
    const panel = element('div', 'tv-player-transport');
    const center = element('div', 'tv-transport-center');
    const footer = element('div', 'tv-transport-footer');
    const row = element('div', 'tv-timeline-row');
    const timeline = element('input', 'tv-timeline');
    timeline.type = 'range';
    timeline.min = 0;
    timeline.step = 'any';
    timeline.setAttribute('aria-label', t('playbackPosition', 'Playback position'));
    timeline.addEventListener('input', () => seekTo(Number(timeline.value)));
    const clock = element('span', 'tv-timeline-clock');
    const status = element('p', 'tv-transport-status');
    status.setAttribute('role', 'status');
    row.append(timeline, clock);

    function control(parent, label, action, symbol = label) {
      const button = element('button', 'zpv-btn', tEnglish(symbol));
      button.type = 'button';
      button.setAttribute('aria-label', tEnglish(label));
      button.addEventListener('click', action);
      parent.append(button);
      return button;
    }
    const rewind = control(center, t('rewind', 'Rewind 10 seconds'), () => mediaAction('rewind'), '−10s');
    const primary = control(center, t('play', 'Play'), () => {
      if (embed && !embed.commandable) {
        // Non-cooperative third-party players cannot be driven by parent-page buttons.
        // Explicitly switch to provider interaction while keeping Zorvi's toolbar visible.
        overlay.classList.add('tv-provider-active');
        transport.status.textContent = 'This provider does not expose playback controls to Zorvi. Press Back for Servers.';
        activeMedia?.focus({ preventScroll: true });
      } else mediaAction('toggle');
    }, '▶ Play');
    primary.id = 'tvPlayerControls';
    primary.classList.add('tv-player-primary');
    const forward = control(center, t('forward', 'Forward 10 seconds'), () => mediaAction('forward'), '+10s');
    if(tvCinemaPolish&&['netflix','prime'].includes(readTvStyle())){primeTransportIcon(rewind,'rewind',t('rewind','Rewind 10 seconds'));primeTransportIcon(forward,'forward',t('forward','Forward 10 seconds'));}
    const servers = control(footer, 'Choose server', () => {
      overlay.classList.remove('tv-episodes-open', 'tv-provider-active');
      const menu = overlay.querySelector('#zpv-source-menu');
      const change = overlay.querySelector('#zpv-change');
      if (!menu || !change) return;
      change.click();
      if (menu.hidden) servers.focus({ preventScroll: true });
    }, 'Servers');
    servers.id = 'tvServerButton';
    if(overlay.classList.contains('zpv-auto-preview'))servers.hidden=overlay.querySelectorAll('#zpv-source-menu .zpv-source:not(.zpv-source-locked)').length<2;
    // Retry is available directly on the remote-control bar; do not require
    // navigating to the hidden website toolbar or switching to an unsupported server.
    const retry = control(footer, 'Retry current video', () => {
      const existing = overlay?.querySelector('#zpv-retry')||overlay?.querySelector('.zpv-actions > button:nth-child(3)');
      if (existing) existing.click();
      else transport.status.textContent = 'Retry is unavailable. Select Servers.';
    }, '↻ Retry');
    retry.id = 'tvRetryPlayback';
    if (overlay.querySelector('[data-episode=episode]')) {
      const episodes = control(footer, 'Choose season and episode', () => {
        const open = !overlay.classList.contains('tv-episodes-open');
        overlay.classList.toggle('tv-episodes-open', open);
        const menu = overlay.querySelector('#zpv-source-menu');
        if (menu) menu.hidden = true;
        const picker = overlay.querySelector('.zpv-episode button[aria-controls="zpv-season-picker"]');
        if (picker) {
          if (open && picker.getAttribute('aria-expanded') !== 'true') picker.click();
          if (!open && picker.getAttribute('aria-expanded') === 'true') picker.click();
          if (open) picker.focus({ preventScroll: true });
          else episodes.focus({ preventScroll: true });
        }
      }, 'Episodes');
      episodes.id = 'tvEpisodeButton';
    }
    const tryNext = control(footer, 'Try another server', () => {
      // Use the already-installed source-finder; it never assumes that an iframe
      // loaded successfully merely because its frame load event fired.
      overlay.querySelector('#zpv-find-source')?.click();
      if (overlay.querySelector('#tvPlayerControls'))
        overlay.querySelector('#tvPlayerControls').focus({ preventScroll: true });
    }, 'Try Next');
    tryNext.id = 'tvTryNextServer';
    // The TV source menu omits providers that cannot accept remote commands.
    // Without a second compatible source, Try Next would be a dead button.
    tryNext.hidden = overlay.querySelectorAll('#zpv-source-menu .zpv-source:not(.zpv-source-locked)').length < 2;
    control(footer, 'Back to browsing', closeView, 'Back');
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
      embed = { origin, commandable, time: 0, duration: 0, playing: false, ready: false,
        pending: commandable ? 'play' : null, autoAttempted: false }; // queue auto-start on CineSrc ready
      if (commandable) {
        const current = embed;
        const requestStart = () => {
          if (embed !== current || current.autoAttempted || !activeMedia?.isConnected) return;
          current.autoAttempted = true;
          // PostMessage is a documented provider command, not a synthetic click in a foreign iframe.
          sendEmbed('play');
          status.textContent = overlay.classList.contains('zpv-auto-preview')?'Starting playback…':'Starting CineSrc…';
        };
        media.addEventListener('load', requestStart, { once: true });
      }
      overlay.classList.toggle('tv-external-controls', !commandable);
      rewind.hidden = forward.hidden = !commandable;
      if (!commandable) center.classList.add('tv-external-center');
      status.textContent = t('loadingVideo', 'Loading video…');
      const current = embed;
      embed.timeout = setTimeout(() => {
        if (embed === current && !embed.playing) {
          status.textContent = t('noPlayConfirm', 'Playback not confirmed. Press Play or Retry.');
          if (embed.commandable && !embed.ready) status.textContent = overlay.classList.contains('zpv-auto-preview')?'Playback not ready. Press Retry or Back.':'CineSrc not ready. Press Retry or Back.';
          syncPlayState();
        }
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
    panel.append(center, row, footer, status);
    panel.dataset.build = 'firetv-remote-v3';
    overlay.append(panel);
    if (changedSource) setOptions(false);
    renderTimeline();
    syncPlayState();
    if (!overlay.contains(document.activeElement) ||
        document.activeElement === media || document.activeElement === overlay.querySelector('.zpv-utilities button')) {
      primary.focus({ preventScroll: true });
    }
    showControls();
  }
  tvShell.addEventListener('focusin', event => {
    browseFocus = event.target;
    if(event.target.closest('.tv-hero-actions'))lastSpotlightInteraction=performance.now();
    if(netflixFlow()&&event.target.closest('.tv-hero'))homeCanvas().scrollTop=0;
    if(discoveryView()&&shelves.contains(event.target)){
      const lane=event.target.closest('.tv-discovery-collection-grid');
      if(lane){
        const box=lane.getBoundingClientRect(),card=event.target.getBoundingClientRect();
        if(card.left<box.left+5)lane.scrollLeft+=card.left-box.left-5;
        else if(card.right>box.right-5)lane.scrollLeft+=card.right-box.right+5;
      }
      const section=event.target.closest('.tv-discovery-collection');
      const b=shelfViewport.getBoundingClientRect(),sectionRect=section?.getBoundingClientRect();
      const r=sectionRect&&sectionRect.height<=b.height-12?sectionRect:event.target.getBoundingClientRect();
      if(r.top<b.top+6)shelfViewport.scrollTop+=r.top-b.top-6;
      else if(r.bottom>b.bottom-6)shelfViewport.scrollTop+=r.bottom-b.bottom+6;
    }
    if(redesignedCinema()&&readTvStyle()==='netflix'){
      const current=event.target.closest('.tv-shelf');
      for(const row of shelves.querySelectorAll('.tv-netflix-active-row'))if(row!==current)row.classList.remove('tv-netflix-active-row');
      if(current&&event.target.classList.contains('tv-card'))current.classList.add('tv-netflix-active-row');
    }
    if(tvRedesign){
      const lane=event.target.closest('.tv-nav,.tv-tools,.tv-search');
      if(lane){if(lane.matches('.tv-nav')&&lane.scrollWidth<=lane.clientWidth+2){lane.scrollLeft=0;lane.scrollTop=0;}else{const box=lane.getBoundingClientRect(),item=event.target.getBoundingClientRect();if(item.left<box.left)lane.scrollLeft+=item.left-box.left;else if(item.right>box.right)lane.scrollLeft+=item.right-box.right;if(item.top<box.top)lane.scrollTop+=item.top-box.top;else if(item.bottom>box.bottom)lane.scrollTop+=item.bottom-box.bottom;}}
    }
    reveal(event.target);
  });
  new MutationObserver(updatePlayer).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('popstate', () => {
    if (overlay && !history.state?.zorviTvPlayer) closeView();
  });

  function transportDirection(focused, key, options) {
    const center = focused.closest('.tv-transport-center');
    const footer = focused.closest('.tv-transport-footer');
    const onTimeline = focused === transport?.timeline && transport?.timeline?.nodeType === 1;
    if (!transport||(!center && !footer && !onTimeline)) return undefined;
    const serverControl=overlay?.querySelector('#tvServerButton');
    const more=serverControl&&!serverControl.hidden?serverControl:options.find(node=>node.closest('.tv-transport-footer'));
    const timeline = transport.timeline.disabled ? null : transport.timeline;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const row = options.filter(node => (center || footer)?.contains(node));
      const pos = row.indexOf(focused);
      const target = row[pos + (key === 'ArrowLeft' ? -1 : 1)];
      if (target) return target;
      if (key === 'ArrowRight' && center) return more || options.find(node => footer?.contains(node)) || null;
      if (key === 'ArrowLeft' && footer) return transport.primary;
      return null;
    }
    if (key === 'ArrowUp') return footer ? timeline || transport.primary : onTimeline ? transport.primary : null;
    return center ? timeline || more : onTimeline ? more : null;
  }

  // Predictable browse D-pad: header -> hero -> shelves. No geometric fallback
  // while browsing, no wrapping at horizontal row ends. Vertical navigation
  // preserves the title's column instead of jumping to a random nearby button.
  function browseDirection(focused, key, options) {
    const headerItems = options.filter(node => node.closest('.tv-header'));
    const currentTab = () => document.querySelector('.tv-header [aria-current=page]') || headerItems[0];
    const heroItems = options.filter(node => node.closest('.tv-hero'));
    const sections = [...shelves.children].filter(node => node.querySelector?.('.tv-card'));
    const featureCards=heroItems.filter(node=>node.classList.contains('tv-netflix-feature-card'));
    const featureActive=()=>featureCards.find(node=>node.classList.contains('is-feature-active'))||featureCards[0];
    const actionItems=heroItems.filter(node=>node.closest('.tv-hero-actions'));
    const heroButton = () => featureActive()||heroItems[0]||null;
    const firstCard = () => discoveryView()?shelves.querySelector('button:not([disabled])'):sections[0]?.querySelector('.tv-card') || null;
    if (focused.closest('.tv-header')) {
      if (key === 'ArrowUp') return null;
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const i = headerItems.indexOf(focused);
        return headerItems[i + (key === 'ArrowRight' ? 1 : -1)] || null;
      }
      if(netflixFlow())homeCanvas().scrollTop=0;
      return view === 'search' ? searchInput : (heroButton() || firstCard());
    }
    if(discoveryView()&&shelves.contains(focused)){
      const controls=options.filter(node=>shelves.contains(node));
      const lane=focused.closest('.tv-discovery-collection-grid');
      const lanes=[...shelves.querySelectorAll('.tv-discovery-collection-grid')];
      const grid=focused.closest('.tv-discovery-grid');
      if(grid&&focused.parentElement===grid){
        const cells=[...grid.children].filter(node=>controls.includes(node));
        const index=cells.indexOf(focused),columns=getComputedStyle(grid).gridTemplateColumns.trim().split(/\s+/).length;
        if(index>=0&&columns>0){const col=index%columns;
          if(key==='ArrowLeft')return col>0?cells[index-1]:null;
          if(key==='ArrowRight')return col<columns-1?cells[index+1]||null:null;
          if(key==='ArrowUp')return cells[index-columns]||shelves.querySelector('.tv-discovery-filter[aria-pressed=true]')||shelves.querySelector('.tv-discovery-back')||currentTab();
          if(key==='ArrowDown'){const next=index+columns;if(next<cells.length)return cells[next];if(Math.floor(index/columns)<Math.floor((cells.length-1)/columns))return cells[cells.length-1];return shelves.querySelector('.tv-discovery-pagination button')||null;}
        }
      }
      if(lane){
        const cards=[...lane.querySelectorAll('.tv-card')].filter(node=>controls.includes(node));
        const index=cards.indexOf(focused);
        if(key==='ArrowLeft'||key==='ArrowRight')return cards[index+(key==='ArrowRight'?1:-1)]||null;
        const other=lanes[lanes.indexOf(lane)+(key==='ArrowDown'?1:-1)];
        if(other){const next=[...other.querySelectorAll('.tv-card')].filter(node=>controls.includes(node));return next[Math.min(Math.max(index,0),next.length-1)]||null;}
        if(key==='ArrowUp')return shelves.querySelector('.tv-discovery-filter[aria-pressed=true]')||shelves.querySelector('.tv-discovery-back')||currentTab();
        return null;
      }
      if(lanes.length&&key==='ArrowDown'&&focused.closest('.tv-discovery-filters'))return lanes[0].querySelector('.tv-card');
      return nearest(focused,key,controls)||(key==='ArrowUp'?currentTab():null);
    }
    if (view === 'search') return searchDirection(focused, key, options);
    if (focused.closest('.tv-hero')) {
      if(featureCards.includes(focused)){if(key==='ArrowUp')return currentTab();if(key==='ArrowDown')return actionItems[0]||firstCard();return featureCards[featureCards.indexOf(focused)+(key==='ArrowRight'?1:-1)]||null;}
      if(featureCards.length&&actionItems.includes(focused)){if(key==='ArrowUp')return featureActive();if(key==='ArrowDown')return firstCard();return actionItems[actionItems.indexOf(focused)+(key==='ArrowRight'?1:-1)]||null;}
      if (key === 'ArrowUp') return currentTab();
      if (key === 'ArrowDown') return firstCard();
      const group=heroItems;
      const i = group.indexOf(focused);
      return group[i + (key === 'ArrowRight' ? 1 : -1)] || null;
    }
    const section = focused.closest('.tv-shelf');
    if (section && focused.classList.contains('tv-card')) {
      const row = focused.parentElement;
      const cards = [...row.querySelectorAll(':scope > .tv-card')].filter(node=>!tvCinemaPolish||options.includes(node));
      const index = cards.indexOf(focused);
      if (key === 'ArrowLeft' || key === 'ArrowRight')
        return cards[index + (key === 'ArrowRight' ? 1 : -1)] || null;
      const shelfIndex = sections.indexOf(section);
      const nextShelf = sections[shelfIndex + (key === 'ArrowDown' ? 1 : -1)];
      if (!nextShelf) return key === 'ArrowUp' ? actionItems[0] || heroButton() || currentTab() : null;
      const nextCards = [...nextShelf.querySelectorAll('.tv-row > .tv-card')].filter(node=>!tvCinemaPolish||options.includes(node));
      return nextCards[Math.min(index, nextCards.length - 1)] || null;
    }
    return null;
  }

  // Explicit 6-column on-screen keyboard. Never use geometry for its keys:
  // labels and responsive layout must not change directional intent.
  function searchDirection(focused, key, options) {
    const isAvailable = node => !tvCinemaPolish || options.includes(node);
    const letters = [...keyboard.querySelectorAll('button')].filter(isAvailable);
    const actions = [...searchForm.querySelectorAll('.tv-search-actions button')].filter(isAvailable);
    const results = [...shelves.querySelectorAll('.tv-card')].filter(isAvailable);
    const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
    if (focused === searchInput) {
      if (key === 'ArrowUp') return document.getElementById('tvSearchToggle');
      if (key === 'ArrowDown') return letters[0] || actions[0];
      return null;
    }
    const letterIndex = letters.indexOf(focused);
    if (letterIndex >= 0) {
      if (step) {
        const col = letterIndex % 6;
        return (col + step >= 0 && col + step < 6) ? letters[letterIndex + step] : null;
      }
      if (key === 'ArrowUp') return letters[letterIndex - 6] || searchInput;
      return letters[letterIndex + 6] || actions[Math.min(actions.length - 1, Math.floor((letterIndex % 6) * actions.length / 6))];
    }
    const actionIndex = actions.indexOf(focused);
    if (actionIndex >= 0) {
      if (step) return actions[actionIndex + step] || null;
      if (key === 'ArrowUp') return letters[Math.max(0,Math.floor((letters.length-1)/6)*6)+Math.min(5,Math.floor((actionIndex+.5)*6/actions.length))] || letters[letters.length-1] || searchInput;
      return results[0] || null;
    }
    const resultIndex = results.indexOf(focused);
    if (resultIndex >= 0) {
      if (step) return Math.floor((resultIndex + step) / 2) === Math.floor(resultIndex / 2) ? results[resultIndex + step] || null : (step===-1&&redesignedCinema()?actions[actions.length-1]||searchInput:null);
      if (key === 'ArrowUp') return results[resultIndex - 2] || actions[Math.min(actions.length - 1, resultIndex % 2)];
      return results[resultIndex + 2] || null;
    }
    return null;
  }

  // Announcements are outside the browsing shell. Include an explicit remote
  // path without letting focus escape pairing, language setup or playback.
  let announcementReturn=null;
  function announcementClose(){
    if(overlay||!modal.hidden||window.ZorviTVPairing?.isLocked())return null;
    const button=document.querySelector('#zorvi-announcement:not([hidden]):not(.zann-fading) .zann-close');
    return button&&button.getClientRects().length&&getComputedStyle(button).visibility==='visible'?button:null;
  }
  function announcementReturnTarget(){
    const target=announcementReturn;announcementReturn=null;
    return target?.isConnected&&target.getClientRects().length&&!target.closest('[hidden],[inert]')?target:document.querySelector('[data-tv-view="home"]');
  }
  document.addEventListener('focusin',event=>{
    if(event.target.matches?.('#zorvi-announcement .zann-close'))return;
    if(tvShell.contains(event.target))announcementReturn=event.target;
  });
  // Restore the previous content control if a notice is dismissed or expires.
  const announcementObserver=new MutationObserver(()=>{
    const active=document.activeElement;
    if(announcementReturn&&(!announcementClose())&&(active?.matches?.('#zorvi-announcement .zann-close')||active===document.body)&&!overlay&&modal.hidden&&!window.ZorviTVPairing?.isLocked()){
      announcementReturnTarget()?.focus({preventScroll:true});
    }
  });
  function observeAnnouncement(){
    const banner=document.getElementById('zorvi-announcement');
    if(banner){announcementObserver.observe(banner,{attributes:true,attributeFilter:['hidden','class','aria-hidden']});return;}
    const watcher=new MutationObserver(()=>{const found=document.getElementById('zorvi-announcement');if(found){watcher.disconnect();announcementObserver.observe(found,{attributes:true,attributeFilter:['hidden','class','aria-hidden']})}});
    watcher.observe(document.body,{childList:true});
  }
  observeAnnouncement();
  function directionTarget(key) {
    const focused = document.activeElement;
    const notice=announcementClose();
    if(notice&&focused===notice)return announcementReturnTarget();
    const menu = overlay?.querySelector('#zpv-source-menu');
    const episodes=tvCinemaPolish&&overlay?.classList.contains('tv-episodes-open')?overlay.querySelector('.zpv-episode'):null;
    const scope = menu && !menu.hidden ? menu : episodes||overlay||document.querySelector('.tv-shell');
    const options = [...scope.querySelectorAll('button:not(:disabled),a[href],input:not([type=hidden]):not(:disabled)')]
      .filter(node => node.getClientRects().length && getComputedStyle(node).visibility === 'visible' &&
        (!tvCinemaPolish || !node.closest('[hidden],[inert],[aria-hidden=true]')) &&
        (!document.fullscreenElement || document.fullscreenElement.contains(node)));
    if (!options.includes(focused)) return options[0] || null;
    if (!overlay) {
      const next=browseDirection(focused,key,options);
      if(notice&&((key==='ArrowUp'&&focused.closest('.tv-header'))||(key==='ArrowDown'&&!next))){announcementReturn=focused;return notice;}
      return next;
    }
    if (menu && !menu.hidden) {
      const list = options.filter(node => node.matches('button:not(:disabled)'));
      const i = list.indexOf(focused);
      if (key === 'ArrowDown') return list[i+1] || null;
      if (key === 'ArrowUp') return list[i-1] || null;
      return null;
    }
    if(tvCinemaPolish&&episodes)return nearest(focused,key,options)||null;
    if (overlay.classList.contains('tv-options-open')) {
      const panel = overlay.querySelector('.zpv-controls');
      const episode = overlay.querySelector('.zpv-episode');
      const panelItems = options.filter(node => panel?.contains(node) || episode?.contains(node));
      const i = panelItems.indexOf(focused);
      if (i >= 0) {
        if (key === 'ArrowDown') return panelItems[i+1] || document.getElementById('tvOptions');
        if (key === 'ArrowUp') return panelItems[i-1] || document.getElementById('tvOptions');
        return null;
      }
      if (key === 'ArrowUp' && panelItems.length) return panelItems[0];
      if (key === 'ArrowDown' && panelItems.length) return panelItems[0];
    }
    if (transport && !overlay.classList.contains('tv-options-open')) {
      const target = transportDirection(focused, key, options);
      if (target !== undefined) return target;
    }
    // Player source/options menus use directional geometry; browse never does.
    return nearest(focused, key, options);
  }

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
    if (window.ZorviTVPairing?.isLocked()) return;
    const key = tvCinemaPolish && event.key?.length === 1 && event.target.matches?.('input,textarea,[contenteditable=true]') ? event.key : ({37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',13:'Enter',23:'Enter',66:'Enter',27:'Escape',4:'GoBack',461:'GoBack',10009:'GoBack',415:'MediaPlay',19:'MediaPause',10252:'MediaPlayPause',412:'MediaRewind',417:'MediaFastForward',85:'MediaPlayPause',126:'MediaPlay',127:'MediaPause',89:'MediaRewind',90:'MediaFastForward'}[event.keyCode] || event.key);
    if(document.activeElement?.closest('.tv-hero-actions'))lastSpotlightInteraction=performance.now();
    const wasHidden = Boolean(overlay?.classList.contains('tv-controls-hidden'));
    if (overlay && !event.repeat && !['Escape','BrowserBack','GoBack','Backspace'].includes(key)) showControls();
    if (event.repeat && ['Enter','GoBack','BrowserBack','Escape'].includes(key)) { event.preventDefault(); return; }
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
      if(appearanceMode){
        const fields=[...modal.querySelectorAll('.tv-appearance-choices button:not(:disabled)')];
        const index=fields.indexOf(document.activeElement);
        if(key==='Enter'){event.preventDefault();event.stopImmediatePropagation();if(fields.includes(document.activeElement))document.activeElement.click();return;}
        if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(key)){event.preventDefault();event.stopImmediatePropagation();const delta=['ArrowDown','ArrowRight'].includes(key)?1:-1;fields[index<0?0:Math.max(0,Math.min(fields.length-1,index+delta))]?.focus({preventScroll:true});return;}
        return;
      }
      // Fire remote cannot TAB through native selects: Up/Down moves between
      // fields and Left/Right changes a select option without focus escaping.
      const fields = [...modal.querySelectorAll('select,button')]
        .filter(el => el.getClientRects().length && !el.disabled && !el.closest('[hidden],[inert]'));
      const index = fields.indexOf(document.activeElement);
      if(tvCinemaPolish&&key==='Enter'&&document.activeElement.matches('select')){event.preventDefault();const next=fields[index+1]||fields.find(node=>node.type==='submit');next?.focus({preventScroll:true});next?.scrollIntoView({block:'nearest',inline:'nearest'});return;}
      if (key === 'ArrowUp' || key === 'ArrowDown') {
        event.preventDefault();
        const next = fields[index<0?0:Math.max(0,Math.min(fields.length-1,index+(key==='ArrowDown'?1:-1)))];
        next?.focus({preventScroll:true});if(tvCinemaPolish)next?.scrollIntoView({block:'nearest',inline:'nearest'});
      } else if ((key === 'ArrowLeft' || key === 'ArrowRight') && document.activeElement.matches('select')) {
        event.preventDefault();
        const select = document.activeElement;
        const delta = key === 'ArrowRight' ? 1 : -1;
        const nextIndex = Math.max(0, Math.min(select.options.length - 1, select.selectedIndex + delta));
        if (nextIndex !== select.selectedIndex) {
          select.selectedIndex = nextIndex;
          select.dispatchEvent(new Event('change',{bubbles:true}));
        }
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
      if (wasHidden) {
        // Wake-only press: do not accidentally activate a hidden source button.
        restoreHiddenControlsFocus();
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (!overlay.contains(document.activeElement)) {
        // Focus escaped the player (e.g. a control was re-rendered): bring it back first.
        transport?.primary?.focus({ preventScroll: true });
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

  // Native Fire OS bridge. Android WebView can hand D-pad events to a cross-origin
  // video iframe, where Zorvi's document-level keyboard listener cannot see them.
  // Activity.dispatchKeyEvent forwards to this function so the parent menu stays usable.
  window.zorviTvRemoteKey = function (key) {
    key=({DPAD_LEFT:'ArrowLeft',DPAD_RIGHT:'ArrowRight',DPAD_UP:'ArrowUp',DPAD_DOWN:'ArrowDown',DPAD_CENTER:'Enter',Select:'Enter',Back:'GoBack'}[key]||key);
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','Escape','GoBack','BrowserBack',
      'MediaPlayPause','MediaPlay','MediaPause','MediaRewind','MediaFastForward'].includes(key)) return false;
    try {
      if(window.ZorviTVPairing?.isLocked())return window.ZorviTVPairing.remoteKey?.(key)??true;
      const wasHidden = Boolean(overlay?.classList.contains('tv-controls-hidden'));
      const before=document.activeElement;
      const receiver=tvCinemaPolish&&before?.isConnected?before:document;
      const accepted=receiver.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles:true, cancelable:true }));
      if (key === 'Enter' && !wasHidden && (!tvCinemaPolish||(accepted&&document.activeElement===before))) {
        const control = document.activeElement;
        if(tvCinemaPolish&&((!modal.hidden&&!modal.contains(control))||(window.ZorviTVPairing?.isLocked()&&!document.getElementById('tvPairDialog')?.contains(control))))return true;
        if (control?.isConnected && !control.disabled && control.matches?.('button,a[href]') &&
            (overlay ? overlay.contains(control) : !control.closest('[hidden]')) && (!tvCinemaPolish||(!control.closest('[hidden],[inert]')&&control.getClientRects().length&&getComputedStyle(control).visibility==='visible'))) control.click();
      }
      return true;
    } catch (_) { return false; }
  };

  // An early startup guard exposes the remote bridge until the main TV handler is ready.
  window.ZorviTVMainReady = true;
  restoreMyList();
  restoreRecent();
  if(separateProfile)void refreshViewingList();
  if (!window.ZorviTVPairing?.isLocked()) void refreshAccountRecent();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !window.ZorviTVPairing?.isLocked()) void refreshAccountRecent(); });
  setInterval(()=>{void refreshTvReleases();void refreshNetflixRanking();},15000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshTvReleases();});
  renderView();
  function beginTvExperience() {
    void refreshAccountRecent();
    // The original TV setup still runs on a first launch, but an existing
    // account is never forced into the new website language welcome.
    if (!preferences) {openLanguageSettings(true);window.ZorviTVStartup?.finish('setup');}
    else {
      void loadCatalog();
      document.querySelector('[data-tv-view=home]').focus({ preventScroll: true });
    }
  }
  if (window.ZorviTVPairing?.isLocked()) window.ZorviTVPairing.onUnlock(beginTvExperience);
  else beginTvExperience();
  const tvSignOut = $('tvAppSignOut');
  if (tvSignOut && window.ZorviTVPairing?.isApp) {
    tvSignOut.hidden = false;
    tvSignOut.addEventListener('click', () => { modal.hidden = true; void window.ZorviTVPairing.signOut(); });
  }
})();
