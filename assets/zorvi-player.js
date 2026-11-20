'use strict';
/*
  ZORVI PLAYER V7 (SMART DEFAULT SOURCE) — documented third-party embed adapters, drop-in replacement for assets/zorvi-player.js
  Works with the existing Zorvi app.js, index.html, server.js and SQLite database.
  Uses published iframe URL formats, not scraping, downloading or stream extraction.
  Site operators must verify distribution rights before public deployment.
  A documented embed URL does NOT guarantee the video is present, playable or licensed.
*/
(() => {
  // Public documentation provides these URL formats. They are NOT verified
  // title availability or distribution licenses. The iframe is created only
  // when the viewer selects a provider.
  const PROVIDERS = [
    { id: 'vidlink', name: 'VidLink', group: 'Premium', host: 'vidlink.pro',
      path: (kind,id,s,e) => kind === 'movie' ? `/movie/${id}` : `/tv/${id}/${s}/${e}` },
    { id: 'embedwave', name: 'EmbedWave', group: 'Premium', host: 'embedwave.cc',
      path: (kind,id,s,e) => kind === 'movie' ? `/embed/movie/${id}` : `/embed/tv/${id}/${s}/${e}` },
    { id: 'vidcore', name: 'VidCore', group: 'Premium', host: 'vidcore.org',
      path: (kind,id,s,e) => kind === 'movie' ? `/embed/movie/${id}` : `/embed/tv/${id}/${s}/${e}` },
    { id: 'stellar', name: 'Stellar', group: 'Premium', host: 'stellar.rip',
      path: (kind,id,s,e) => kind === 'movie' ? `/en/watch/embed/movie/${id}?theme=9B8CFF&autoPlay=false` : `/en/watch/embed/tv/${id}-${s}-${e}?theme=9B8CFF&autoPlay=false` },
    { id: 'vidsrc', name: 'VidSrc.to', group: 'More Servers', host: 'vidsrc.to',
      path: (kind,id,s,e) => kind === 'movie' ? `/embed/movie/${id}` : `/embed/tv/${id}/${s}/${e}` },
    { id: 'vidfast', name: 'VidFast', group: 'More Servers', host: 'vidfast.vc',
      path: (kind,id,s,e) => kind === 'movie' ? `/movie/${id}?autoPlay=false` : `/tv/${id}/${s}/${e}?autoPlay=false` },
    { id: 'vixsrc', name: 'VixSrc', group: 'More Servers', host: 'vixsrc.to',
      path: (kind,id,s,e) => kind === 'movie' ? `/movie/${id}?autoplay=false` : `/tv/${id}/${s}/${e}?autoplay=false` },
    { id: 'nontongo', name: 'NontonGo', group: 'More Servers', host: 'www.nontongo.win',
      path: (kind,id,s,e) => kind === 'movie' ? `/embed/movie/${id}` : `/embed/tv/${id}/${s}/${e}` },
    { id: 'vidnest', name: 'VidNest', group: 'More Servers', host: 'vidnest.fun',
      path: (kind,id,s,e) => kind === 'movie' ? `/movie/${id}` : `/tv/${id}/${s}/${e}` },
    // Low-ad provider trial; availability is episode-specific and not guaranteed.
    // VidRift documents a single public-player ad and both movie/TV embed URLs.
    { id: 'vidrift', name: 'VidRift', group: 'More Servers', host: 'embed.vidrift.net',
      path: (kind,id,s,e) => (kind === 'movie' ? `/embed/movie/${id}` : `/embed/tv/${id}/${s}/${e}`) + '?brand=Zorvi&brandColor=AB80E8' },
    // Already used by Watch Together; also offers a documented control API in the main player.
    { id: 'vidspark', name: 'VidSpark', group: 'More Servers', host: 'vidspark.to',
      path: (kind,id,s,e) => kind === 'movie' ? `/movie/${id}?theme=AB80E8` : `/tv/${id}/${s}/${e}?theme=AB80E8` },
    { id: 'cinesrcst', name: 'CineSrc', group: 'More Servers', host: 'cinesrc.st',
      path: (kind,id,s,e) => kind === 'movie' ? `/embed/movie/${id}?autoplay=false` : `/embed/tv/${id}?s=${s}&e=${e}&autoplay=false&autonext=false` },
    // Only for La Baronesa: DramaFun blocks third-party iframe embedding.
    // Offer its episode page as an external link, not as a purported Zorvi video player.
    { id: 'baronesa-dramafun', name: 'DramaFun · Open episode', group: 'More Servers',
      host: 'dah.dramafuntv.com', episodeOnly: true },
    { id: 'my-server', name: 'My Media Server', group: 'Premium', local: true }
  ];
  const GROUPS = ['Premium', 'More Servers', 'Beta / Testing'];
  const tvPlayback = document.documentElement.classList.contains('zorvi-tv') ? window.zorviTvPlayback : null;
  // This gate applies to the website and mobile web only. TV behavior is unchanged.
  // Auth is checked against the existing first-party session endpoint, not localStorage.
  let premiumSignedIn = false;
  let premiumAuthReady = false;
  let authRequest = null;
  const premiumProviders = new Set(PROVIDERS.filter(p => p.group === 'Premium').map(p => p.id));
  const premiumLocked = source => !tvPlayback && premiumProviders.has(source?.provider) && !premiumSignedIn;
  function checkPremiumSession() {
    if (tvPlayback) return Promise.resolve(true);
    if (authRequest) return authRequest;
    authRequest = fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } })
      .then(response => { if (!response.ok) throw new Error('Session check unavailable'); return response.json(); })
      .then(data => { premiumSignedIn = Boolean(data?.user?.email); premiumAuthReady = true; return premiumSignedIn; })
      .catch(() => { premiumSignedIn = false; premiumAuthReady = false; return false; })
      .finally(() => { authRequest = null; if (overlay) renderServers(); });
    return authRequest;
  }
  function openPremiumUnlock() {
    if (!overlay || tvPlayback) return;
    overlay.querySelector('.zpv-premium-unlock')?.remove();
    const panel = make('div', 'zpv-premium-unlock');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', 'zpv-premium-head');
    const content = make('div', 'zpv-premium-unlock-card');
    const title = make('h2', '', 'Unlock Premium Servers — Free'); title.id = 'zpv-premium-head';
    content.append(make('div', 'zpv-premium-icon', '✦'), title,
      make('p', '', 'Create a free Zorvi account or sign in to access Premium sources. No payment is required to create an account.'),
      make('p', 'zpv-premium-caption', 'You can continue watching with available guest sources without signing up.'));
    const actions = make('div', 'zpv-premium-actions');
    const continueWithAccount = mode => {
      panel.remove();
      // Close the player so its focus trap does not interfere with account form.
      close();
      const account = document.getElementById('openAccount');
      const tab = document.getElementById(mode === 'register' ? 'tabRegister' : 'tabLogin');
      if (account && tab) { account.click(); tab.click(); document.getElementById('emailInput')?.focus(); }
      else location.assign(mode === 'register' ? '/register' : '/login');
    };
    const signup = button('Create free account', () => continueWithAccount('register')); signup.classList.add('zpv-primary');
    actions.append(signup, button('Sign in', () => continueWithAccount('login')),
      button('Continue as guest', () => { panel.remove(); overlay?.querySelector('#zpv-change')?.focus(); }));
    content.append(actions); panel.append(content); overlay.append(panel); signup.focus();
  }


  // Optional precise markers, in seconds from the beginning of an episode/movie.
  // Example: 'tv-1399-s1-e1': 91, 'movie-155': 75.
  // Without a marker, Skip Intro uses a clearly labelled approximate 85-second jump.
  const INTRO_END_MARKERS = Object.freeze({});
  const DEFAULT_INTRO_SKIP_SECONDS = 85;
  const EPISODES_UNTIL_CHECK = 3;
  const NEXT_EPISODE_DELAY_SECONDS = 6;
  const AUTOPLAY_PREFERENCE_KEY = 'zorvi:autoplay-next';

  // Your own authorized MP4, WebM or licensed player streams can be added here.
  // Movie: 'movie-<TMDB_ID>'. Episode: 'tv-<TMDB_ID>-s<SEASON>-e<EPISODE>'.
  const SOURCES_BY_TITLE = {
    // 'movie-12345': [{ provider: 'my-server',kind:'mp4',url:'/assets/videos/film.mp4' }]
  };

  // The publicly listed DramaFun *page* IDs for episodes 1-35 of La Baronesa.
  // They are NOT HGCloud video IDs and do not certify that each video plays.
  // These are DramaFun PAGE ids, not direct HGCloud player ids.
  // DramaFun refuses framing, so the only supported flow is an external link.
  const LA_BARONESA_TMDB_ID = 331474;
  const LA_BARONESA_DRAMAFUN_PAGES = Object.freeze({
    1: 'fb0c55bee',
    2: '9b1059442',
    3: '1c26539a7',
    4: 'ab5efb077',
    5: 'edb05736c',
    6: 'e342b448d',
    7: '38d48924c',
    8: 'f5045243c',
    9: 'de577de2b',
    10: '8899cac13',
    11: '9db86c3c0',
    12: '149d09b97',
    13: 'a11b39b52',
    14: 'Cdf008bd2',
    15: 'e002e009d',
    16: '8b2f8214b',
    17: '0e230efbc',
    18: '1635961Ad',
    19: 'c353c0200',
    20: 'c3593d3b5',
    21: '92b0837b8',
    22: '4aa48988f',
    23: 'e770e08f5',
    24: '3b16fd7ef',
    25: '850279d5c',
    26: '2b5ea1941',
    27: 'dde445b53',
    28: '08e3e683c',
    29: '1039ba61d',
    30: 'c5e4bc4b3',
    31: 'b75235579',
    32: '7c33716fb',
    33: '8830Cd0cf',
    34: '8aa77a863',
    35: 'e8870f30c'
  });
  function laBaronesaProviderSource(kind, id) {
    if (kind !== 'tv' || id !== LA_BARONESA_TMDB_ID || season !== 1) return null;
    const videoId = LA_BARONESA_DRAMAFUN_PAGES[episode];
    if (!videoId) return null;
    return { provider: 'baronesa-dramafun', name: 'DramaFun · Open episode',
      kind: 'external', url: `https://dah.dramafuntv.com/play.php?vid=${videoId}`,
      documented: false, episodeOnly: true };
  }

  // Only exact, documented public embed domains are allowed inside iframes.
  const TRUSTED_IFRAME_HOSTS = new Set(
    PROVIDERS.filter(p => p.host).map(p => p.host)
  );

  const DEMO = {
    provider: 'demo', name: 'Test player', group: 'Beta / Testing',
    kind: 'mp4',
    url: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    demo: true
  };
  const $ = id => document.getElementById(id);
  const make = (tag, cls, content) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (content !== undefined) el.textContent = content;
    return el;
  };

  let overlay = null;
  let syncEpisodePicker = null;
  let mediaId = null;
  let mediaTitle = '';
  let lastCardId = null;
  let currentSource = null;
  let previousFocus = null;
  let hiddenDetail = false;
  let season = 1;
  let episode = 1;
  let lastProgressTime = 0;
  let completedEpisodes = 0;
  let completedEpisodeKeys = new Set();
  let autoplayNext = true;
  let autoplayPreferenceRevision = 0;
  let nextEpisodeTimer = null;
  let nextEpisodeCountdown = null;
  let currentActiveVideo = null;
  let skipButton = null;
  let autoSourceTimer = null;
  // Cross-origin iframe contents cannot be inspected. Never infer a failure
  // from iframe load or a fixed timeout; only provider error messages count.
  let sourceFinderActive = false;
  let sourceFinderDismissed = false;  // Remember the viewer dismissal until this player is reopened.
  let sourceFinderTried = new Set();
  // Learned source preferences are scoped to one title or TV episode, on this device.
  // A successful iframe load never counts as playback. Only HTML5 'playing',
  // an origin-checked supported provider message, or explicit user confirmation counts.
  const SOURCE_MEMORY_KEY = 'zorvi:verified-sources:v1';
  const SOURCE_FAILURE_COOLDOWN_MS = 6 * 60 * 60 * 1000;
  const SOURCE_SUCCESS_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
  let automaticRecoveryTried = new Set();
  function readSourceMemory() {
    try {
      const parsed = JSON.parse(localStorage.getItem(SOURCE_MEMORY_KEY) || '{}');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) { return {}; }
  }
  function rememberSource(source, success) {
    if (!source || source.demo || !mediaId) return;
    const memory = readSourceMemory();
    const titleKey = key();
    const row = memory[titleKey] && typeof memory[titleKey] === 'object' ? memory[titleKey] : {};
    row[source.provider] = { ...(row[source.provider] || {}), [success ? 'successAt' : 'failureAt']: Date.now() };
    memory[titleKey] = row;
    // Bound storage size so the cache remains small on mobile browsers.
    const entries = Object.entries(memory).slice(-160);
    try { localStorage.setItem(SOURCE_MEMORY_KEY, JSON.stringify(Object.fromEntries(entries))); } catch (_) {}
  }
  function smartSourceOrder(sources, preferredProvider) {
    const states = readSourceMemory()[key()] || {};
    const now = Date.now();
    const scored = sources.map((source, index) => {
      const state = states[source.provider] || {};
      const success = Number(state.successAt) || 0;
      const failure = Number(state.failureAt) || 0;
      const cooling = failure > success && now - failure < SOURCE_FAILURE_COOLDOWN_MS;
      const verified = success > failure && now - success < SOURCE_SUCCESS_MAX_AGE_MS;
      // Explicit episode carryover is only a tie-breaker, below proven per-title success.
      const score = (cooling ? -1000 : 0) + (verified ? 100 : 0) +
        (!cooling && source.provider === preferredProvider ? 10 : 0) - index / 100;
      return { source, score };
    });
    return scored.sort((a, b) => b.score - a.score).map(item => item.source);
  }
  // Switch on a confirmed error, never on a timer or an iframe's load event.
  function autoRecoverFailedSource(reason) {
    if (!overlay || !currentSource) return;
    const failed = currentSource;
    rememberSource(failed, false);
    automaticRecoveryTried.add(failed.provider);
    const options = smartSourceOrder(configuredForCurrent().filter(item =>
      !item.demo && item.kind !== 'external' && !premiumLocked(item) && !automaticRecoveryTried.has(item.provider)));
    if (!options.length) {
      showSourceUnavailable();
      return;
    }
    const next = options[0];
    automaticRecoveryTried.add(next.provider);
    status(`${reason || 'Source failed.'} Switching to ${next.name || next.provider}…`);
    play(next, false);
  }
  function cancelIframeHelpTimer() {} // Retained for compatibility with older calls.
  function hideUnconfirmedHelp() { overlay?.querySelector('.zpv-auto-help')?.remove(); overlay?.querySelector('.zpv-finder-strip')?.remove(); }
  function sourceFinderNext(reason) {
    if (!overlay) return;
    const options = configuredForCurrent().filter(item => !item.demo && item.kind !== 'external' && !premiumLocked(item) && !sourceFinderTried.has(item.provider));
    const next = options[0];
    if (!next) {
      sourceFinderActive = false;
      showSourceFinderExhausted();
      return;
    }
    sourceFinderActive = true;
    sourceFinderTried.add(next.provider);
    play(next, false);
    status(`${reason || 'Checking another configured source.'} ${next.name || next.provider} selected.`);
  }
  function startSourceFinder() {
    if (!overlay) return;
    sourceFinderDismissed = false; // Explicit request from the toolbar reopens the helper.
    sourceFinderActive = true;
    sourceFinderTried = new Set(currentSource ? [currentSource.provider] : []);
    sourceFinderNext('Trying');
  }
  function showSourceFinderExhausted() {
    const screen = overlay?.querySelector('.zpv-screen');
    if (!screen) return;
    stopMedia();
    screen.replaceChildren();
    const panel = make('section', 'zpv-unavailable');
    panel.setAttribute('role', 'status');
    panel.append(make('div','zpv-unavailable-symbol','✧'),
      make('h2','','We couldn’t find a confirmed working source'),
      make('p','','This movie may not be available on Zorvi yet. Embedded providers don’t all report playback status, so we cannot verify that every source is unavailable.'),
      make('p','','You can choose a source manually or try again later.'));
    const actions = make('div','zpv-unavailable-actions');
    const choose = button('⇄ Choose source manually', () => toggleSourceMenu(true));
    choose.classList.add('zpv-primary');
    actions.append(choose,button('↻ Try finding again',startSourceFinder));
    panel.append(actions); screen.append(panel);
    status('No confirmed working source found. Availability is unverified.');
  }
  function showFinderControls(source, frame) {
    if (!overlay || !frame.isConnected || currentSource !== source || sourceFinderDismissed) return;
    const screen = overlay.querySelector('.zpv-screen');
    overlay.querySelector('.zpv-finder-strip')?.remove();
    if (!screen) return;
    const strip = make('div', 'zpv-finder-strip');
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', 'Playback source recovery');
    const label = make('span', 'zpv-finder-text',
      sourceFinderActive ? `Trying ${source.name || source.provider}. Is the film playing?` : 'Movie not playing or showing “content not found”?');
    const actions = make('div', 'zpv-finder-actions');
    const find = button(sourceFinderActive ? 'Try next source' : 'Find working source for me', () => {
      if (sourceFinderActive) sourceFinderNext('Trying'); else startSourceFinder();
    });
    find.classList.add('primary');
    actions.append(find);
    if (sourceFinderActive) actions.append(button('This one works', () => {
      sourceFinderActive = false;
      rememberSource(source, true);
      hideUnconfirmedHelp();
      status(`${source.name || source.provider} saved as working for this title.`);
    }));
    const dismiss = button('×', () => {
      sourceFinderDismissed = true;
      strip.remove(); // Only hides this message; playback is untouched.
      overlay?.querySelector('#zpv-change')?.focus({ preventScroll: true });
    });
    dismiss.classList.add('zpv-finder-close');
    dismiss.setAttribute('aria-label', 'Close content not found bar');
    dismiss.title = 'Dismiss this message';
    strip.append(label, actions, dismiss);
    // A dismissible, floating overlay inside the media; the player is unchanged.
    screen.append(strip);
  }
  function scheduleIframeHelp(source, frame) {
    // Visible immediately, no 20-second wait; does not interrupt the iframe.
    showFinderControls(source, frame);
  }
  let autoSourceActive = false;
  let triedSources = new Set();
  const AUTO_SOURCE_TIMEOUT_MS = 22000;
  function cancelSourceTimer() {
    if (autoSourceTimer) clearTimeout(autoSourceTimer);
    autoSourceTimer = null;
  }
  function markSourceStarted(source) {
    hideUnconfirmedHelp();
    cancelSourceTimer();
    rememberSource(source, true);
    autoSourceActive = false;
    if (tvPlayback && source && !source.demo) tvPlayback.recordSource?.(source.provider, true);
  }
  function nextSource(reason) {
    cancelSourceTimer();
    if (!tvPlayback || !overlay || !currentSource) return;
    tvPlayback.recordSource?.(currentSource.provider, false);
    const available = configuredForCurrent().filter(item => !premiumLocked(item) && !triedSources.has(item.provider));
    const next = available[0];
    if (!next) {
      autoSourceActive = false;
      status('Unable to verify playback with available sources. Open Change Source to select manually or try the test clip.');
      return;
    }
    status(`${reason} Trying ${next.name || next.provider}…`);
    play(next, true);
  }
  function scheduleSourceCheck(source, media) {
    if (!tvPlayback || !autoSourceActive || source.demo) return;
    cancelSourceTimer();
    // Cross-origin iframe providers are not required to send playback events.
    // A timeout cannot prove that a movie failed. Avoid tearing down a working
    // or loading iframe and silently swapping sources on Fire TV.
    if (media.tagName === 'IFRAME') {
      autoSourceActive = false;
      status('Player loaded. Use its own Play control; switch source if it stays black.');
      return;
    }
    autoSourceTimer = setTimeout(() => {
      if (currentSource !== source || !overlay || !media.isConnected) return;
      if (!media.paused && media.currentTime > 1) {
        markSourceStarted(source);
        return;
      }
      nextSource('Playback could not be confirmed.');
    }, AUTO_SOURCE_TIMEOUT_MS);
  }
  function selectPreferredAudio(video) {
    const wanted = window.zorviTvPreferences?.()?.audio;
    if (!wanted) return;
    const tracks = video.audioTracks;
    if (!tracks || !tracks.length) return;
    for (let i = 0; i < tracks.length; i++) {
      const match = String(tracks[i].language || '').split('-')[0].toLowerCase() === wanted;
      if (match) {
        for (let j = 0; j < tracks.length; j++) tracks[j].enabled = j === i;
        return;
      }
    }
  }


  const css = `
  .zpv-overlay{position:fixed;inset:0;z-index:2147483000;overflow:auto;color:#f6f2ff;font-family:Outfit,'DM Sans',system-ui,sans-serif;background:#070612;isolation:isolate}
  .zpv-ambient{position:fixed;inset:0;z-index:0;pointer-events:none;background-color:#0a0715;background-position:center 22%;background-size:cover;transform:scale(1.035);filter:blur(3px);opacity:.76;transition:opacity .35s ease,filter .35s ease}
  .zpv-overlay:before{content:'';position:fixed;inset:0;z-index:1;pointer-events:none;background:linear-gradient(180deg,rgba(5,4,15,.35) 0%,rgba(5,4,15,.89) 62%,#060611 100%),linear-gradient(90deg,rgba(16,8,35,.64),transparent 55%,rgba(13,7,31,.55))}
  .zpv-overlay:after{content:'';position:fixed;inset:0;z-index:1;pointer-events:none;opacity:.35;background:radial-gradient(ellipse at 20% 3%,rgba(179,99,255,.28),transparent 43%),radial-gradient(ellipse at 85% 75%,rgba(58,160,211,.16),transparent 45%)}
  .zpv-overlay.zpv-no-ambient .zpv-ambient{opacity:0}
  .zpv-shell{position:relative;z-index:2;width:min(100% - 40px,1330px);margin:0 auto;padding:26px 0 76px}
  .zpv-header{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:30px}
  .zpv-brand{font-weight:800;letter-spacing:.26em;font-size:19px;color:#f5e9ff;text-shadow:0 0 24px rgba(202,140,255,.55);text-decoration:none}
  .zpv-brand:hover{text-decoration:underline;text-underline-offset:5px}
  .zpv-brand span{color:#df91ff}
  .zpv-utilities{display:flex;align-items:center;gap:10px}
  .zpv-btn,.zpv-source,.zpv-episode button,.zpv-episode input{font:inherit}
  .zpv-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:9px 15px;border:1px solid rgba(220,184,255,.28);border-radius:14px;background:rgba(27,19,45,.56);color:#f6f0ff;backdrop-filter:blur(14px);font-size:13px;font-weight:650;cursor:pointer;transition:background .2s,border-color .2s,transform .2s}
  .zpv-btn:hover{border-color:#d9a6ff;background:rgba(109,61,160,.35)}.zpv-btn:active{transform:scale(.98)}
  .zpv-btn:focus-visible,.zpv-source:focus-visible,.zpv-episode input:focus-visible{outline:2px solid #f2baff;outline-offset:3px}
  .zpv-btn.primary{border-color:rgba(228,175,255,.7);background:linear-gradient(120deg,rgba(129,89,228,.88),rgba(218,99,195,.8));box-shadow:0 5px 26px rgba(171,102,235,.23)}
  .zpv-heading{display:grid;gap:9px;margin-bottom:18px}
  .zpv-kicker{font-size:11px;letter-spacing:.29em;color:#d8b0fe;font-weight:750;text-transform:uppercase}
  .zpv-title{margin:0;font-size:clamp(28px,3.3vw,48px);font-weight:750;letter-spacing:-.035em;line-height:1.06;overflow-wrap:anywhere}
  .zpv-episode-caption{font-size:13px;color:#cfc3e0}
  .zpv-theater{margin:0 auto;width:min(100%,1180px);position:relative}
  .zpv-frame{overflow:hidden;border-radius:19px;border:1px solid rgba(220,180,255,.32);background:#080711;box-shadow:0 30px 100px rgba(0,0,0,.6),0 0 65px rgba(123,57,180,.11)}
  .zpv-screen{width:100%;aspect-ratio:16 / 9;display:grid;place-items:center;background:radial-gradient(ellipse at center,rgba(70,39,105,.3),rgba(5,4,12,.98) 67%);position:relative}
  .zpv-screen video,.zpv-screen iframe{width:100%;height:100%;border:0;background:#000;display:block}
  .zpv-empty{display:grid;justify-items:center;gap:15px;text-align:center;max-width:480px;padding:30px 18px;color:#c4b6d5}
  .zpv-empty-mark{width:74px;height:74px;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle at 34% 27%,rgba(255,193,255,.5),rgba(153,92,214,.18) 70%);border:1px solid rgba(215,160,255,.57);box-shadow:0 0 45px rgba(191,93,242,.21);color:#fff;font-size:28px}
  .zpv-empty strong{font-size:clamp(18px,2vw,25px);color:#f9f2ff}.zpv-empty p{margin:0;line-height:1.6;font-size:13px}
  .zpv-screen .zpv-cta{padding:12px 24px;border-radius:100px;background:linear-gradient(115deg,#8967ee,#db72bf);box-shadow:0 8px 32px rgba(189,103,222,.22);color:#fff;border:1px solid #d9b2ff;font:inherit;cursor:pointer}
  .zpv-controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:13px 17px;border-top:1px solid rgba(220,180,255,.18);background:rgba(16,12,30,.86)}
  .zpv-player-lower{display:grid;grid-template-columns:minmax(0,1fr) minmax(340px,490px);align-items:start;gap:16px;margin-top:16px}
  .zpv-player-lower:not(.zpv-with-episodes){grid-template-columns:minmax(0,1fr)}
  .zpv-player-lower:not(.zpv-with-episodes) .zpv-remote-panel{justify-self:end;width:min(100%,560px)}
  .zpv-remote-panel{box-sizing:border-box;min-width:0;padding:17px;border:1px solid rgba(203,153,251,.35);border-radius:17px;background:linear-gradient(135deg,rgba(49,28,78,.95),rgba(20,14,39,.96));box-shadow:0 14px 45px rgba(0,0,0,.22)}
  .zpv-remote-title{font-weight:800;font-size:15px;letter-spacing:-.01em;margin:0 0 4px;color:#f7edff}
  .zpv-remote-caption{font-size:11px;line-height:1.45;color:#c7b2db;margin:0 0 12px}
  .zpv-playback-actions{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;width:100%}
  .zpv-playback-actions .zpv-btn{min-height:42px;padding:9px 8px;font-size:12px;border-radius:11px;white-space:normal}
  .zpv-playback-actions .zpv-btn[data-control=play]{background:linear-gradient(110deg,#9661e5,#b65bcb);border-color:#d6a7ff;color:white}
  .zpv-playback-actions .zpv-btn:disabled{opacity:.4;cursor:not-allowed;filter:grayscale(.45)}
  .zpv-volume-label{grid-column:1 / -1;display:flex;align-items:center;gap:12px;color:#d7c3e7;font-size:12px;margin:4px 0 0}
  .zpv-volume-label input{width:100%;accent-color:#b783f8}
  .zpv-volume-label input:disabled{opacity:.4}
  .zpv-playback-hint{display:block;margin-top:9px;font-size:11px;line-height:1.45;color:#c6afdc;min-height:14px}
  .zpv-screen.zpv-external-screen{aspect-ratio:auto;min-height:430px;padding:20px 0;box-sizing:border-box}
  .zpv-external-panel{box-sizing:border-box;width:min(100% - 28px,570px);padding:clamp(20px,5vw,32px);background:linear-gradient(135deg,#221733,#0f0d1d);border:1px solid rgba(219,174,255,.46);border-radius:22px;text-align:center;box-shadow:0 20px 85px #0008}
  .zpv-external-icon{width:50px;height:50px;display:grid;place-items:center;margin:0 auto 15px;border-radius:15px;background:#7b4ab7;color:white;font-size:27px}
  .zpv-external-panel h2{font-size:clamp(19px,2.6vw,26px);line-height:1.15;margin:0 0 10px;color:#fff}
  .zpv-external-panel p{font-size:13px;line-height:1.55;margin:0;color:#d7c9e5}
  .zpv-external-actions{display:flex;justify-content:center;flex-wrap:wrap;gap:10px;margin-top:18px}
  .zpv-external-panel .zpv-external-note{font-size:11px;color:#b6a5c7;margin-top:16px}
  @media(max-width:910px){.zpv-player-lower{grid-template-columns:minmax(0,1fr)}.zpv-remote-panel{width:100%}}
  @media(max-width:660px){.zpv-remote-panel{padding:13px}.zpv-playback-actions{grid-template-columns:repeat(2,minmax(0,1fr))}.zpv-playback-actions .zpv-btn{font-size:12px;padding:9px 8px}.zpv-volume-label{margin-left:0}}

  .zpv-left,.zpv-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
  .zpv-state{font-size:12px;color:#c7b8d8;max-width:330px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .zpv-dot{width:7px;height:7px;display:inline-block;border-radius:50%;margin-right:8px;background:#a789cf;box-shadow:0 0 9px rgba(170,132,240,.5)}
  .zpv-menu-anchor{position:relative}
  .zpv-source-menu{position:absolute;bottom:calc(100% + 12px);left:0;width:min(330px,calc(100vw - 48px));max-height:min(390px,62vh);overflow:auto;z-index:4;border:1px solid rgba(226,186,255,.37);border-radius:17px;padding:13px;background:rgba(16,11,32,.98);box-shadow:0 25px 70px rgba(0,0,0,.65);backdrop-filter:blur(28px)}
  .zpv-source-menu[hidden]{display:none}
  .zpv-source-heading{font-size:10px;text-transform:uppercase;letter-spacing:.2em;font-weight:800;color:#d5b3f4;margin:11px 6px 9px}
  .zpv-source{width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 14px;margin:6px 0;border-radius:12px;border:1px solid rgba(179,137,213,.29);background:linear-gradient(120deg,rgba(70,42,103,.55),rgba(40,27,61,.78));color:#f5eaff;cursor:pointer;font-size:13px;font-weight:750;text-align:left}
  .zpv-source:hover{border-color:rgba(230,181,255,.8);background:#493064}.zpv-source[aria-pressed=true]{border-color:#dfb3ff;background:linear-gradient(115deg,#7953d4,#b36cc7);color:#fff;box-shadow:0 0 0 1px #ffffff24 inset}
  .zpv-source small{font-size:10px;color:#af9abe}.zpv-source:disabled{opacity:.5;cursor:not-allowed}
  .zpv-source-locked{opacity:.48!important;filter:grayscale(.75);border:1px dashed rgba(180,165,204,.32)!important;cursor:pointer!important}
  .zpv-source-locked:hover,.zpv-source-locked:focus-visible{opacity:.8!important;filter:grayscale(.3)}
  .zpv-premium-unlock{position:fixed;inset:0;z-index:100;display:grid;place-items:center;padding:16px;background:rgba(7,5,16,.78);backdrop-filter:blur(9px)}
  .zpv-premium-unlock-card{width:min(430px,100%);background:linear-gradient(145deg,#281944,#141022);border:1px solid rgba(214,168,255,.4);border-radius:22px;padding:clamp(20px,5vw,34px);text-align:center;box-shadow:0 28px 90px #0009;color:#f7f0ff}
  .zpv-premium-icon{font-size:34px;color:#e3bdff}.zpv-premium-unlock-card h2{font-size:clamp(21px,5vw,28px);margin:8px 0 14px}.zpv-premium-unlock-card p{line-height:1.55;font-size:14px;color:#ded0ec}
  .zpv-premium-unlock-card .zpv-premium-caption{font-size:12px;color:#b8a6c8}
  .zpv-premium-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:20px}.zpv-premium-actions .zpv-btn{min-height:44px}
  @media(max-width:520px){.zpv-premium-actions{flex-direction:column}.zpv-premium-actions .zpv-btn{width:100%;font-size:14px}}

  .zpv-source-note{margin:9px 5px 2px;color:#ac99b8;line-height:1.45;font-size:10px}
  .zpv-episode{display:flex;align-items:center;gap:9px;flex-wrap:wrap;border-top:1px solid rgba(205,160,255,.16);padding:15px 0 0;margin-top:14px}
  .zpv-picker{flex:1 0 100%;max-width:640px;padding:12px;border:1px solid #9875bf60;border-radius:12px;background:#161024}
  .zpv-picker[hidden]{display:none}
  .zpv-picker h2{margin:0 0 8px;font-size:16px}
  .zpv-picker-list{display:grid;gap:5px;max-height:min(46vh,390px);overflow:auto;overscroll-behavior:contain;padding:2px}
  .zpv-picker-item{width:100%;text-align:left;display:flex;align-items:center;gap:10px}
  .zpv-picker-item img{width:72px;aspect-ratio:16/9;object-fit:cover;border-radius:5px}
  .zpv-picker-item[aria-current=true]{border-color:#d299f5;background:#41275d}
  .zpv-picker p{margin:5px 0;color:#d2bfdf}
  .zpv-episode label{display:flex;align-items:center;gap:7px;color:#d4c2e8;font-size:12px}
  .zpv-episode input{width:64px;min-height:38px;border:1px solid rgba(228,181,255,.25);border-radius:10px;background:rgba(30,20,50,.75);color:#fff;padding:7px 9px}
  .zpv-autoplay{display:inline-flex;align-items:center;gap:8px}
  .zpv-autoplay-state{border-radius:999px;padding:2px 7px;background:rgba(225,199,255,.12);color:#d4c2e8;font-size:11px}
  .zpv-autoplay[aria-pressed=true]{border-color:rgba(200,145,255,.64);background:rgba(105,56,165,.3)}
  .zpv-autoplay[aria-pressed=true] .zpv-autoplay-state{background:rgba(173,111,251,.27);color:#f8f0ff}
  .zpv-bottom{display:flex;justify-content:space-between;align-items:start;gap:16px;flex-wrap:wrap;margin-top:22px;color:#bdb0d4}
  .zpv-bottom small{font-size:11px;line-height:1.6;max-width:760px}
  .zpv-bottom .zpv-tag{padding:8px 11px;border-radius:20px;background:rgba(85,52,120,.25);border:1px solid rgba(205,154,248,.16);font-size:11px}
  @media(max-width:660px){.zpv-shell{width:min(100% - 22px,1330px);padding:16px 0 38px}.zpv-header{margin-bottom:23px}.zpv-brand{font-size:14px}.zpv-heading{margin-bottom:12px}.zpv-controls{padding:11px}.zpv-btn{font-size:12px;min-height:38px;padding:8px 11px}.zpv-frame{border-radius:11px}.zpv-title{font-size:29px}.zpv-state{max-width:160px}.zpv-episode{gap:7px}.zpv-episode label{font-size:11px}}
  @media(prefers-reduced-motion:reduce){.zpv-overlay *{transition:none!important;animation:none!important}}
  
    .zpv-skip{background:rgba(84,41,139,.94);border-color:#b280fa;font-weight:750}
    .zpv-binge{position:absolute;inset:0;z-index:4;background:rgba(8,5,22,.95);display:flex;align-items:center;justify-content:center;padding:24px;text-align:center}
    .zpv-binge-inner{max-width:470px;color:#f8f4ff}.zpv-binge-inner h3{font-size:clamp(23px,4vw,35px);margin:0 0 14px}.zpv-binge-inner p{color:#bdaccd;line-height:1.5}
    .zpv-binge-actions{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:22px}
    .zpv-binge-primary{background:#762be6;border-color:#a17bf7}
    .zpv-btn[hidden]{display:none!important}
  /* Dismissible floating source recovery help. */
  .zpv-finder-strip{position:absolute;z-index:6;left:clamp(8px,2%,20px);right:clamp(8px,2%,20px);bottom:clamp(8px,2%,20px);box-sizing:border-box;max-width:calc(100% - 16px);min-width:0;margin:0 auto;padding:10px 13px;display:grid;grid-template-columns:minmax(0,1fr) auto 36px;align-items:center;column-gap:12px;row-gap:8px;background:rgba(16,10,31,.89);border:1px solid rgba(215,170,255,.56);border-radius:15px;color:#f6edff;box-shadow:0 12px 38px rgba(0,0,0,.52),inset 0 1px rgba(255,255,255,.035);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px)}
  .zpv-finder-text{min-width:0;overflow-wrap:break-word;font-size:12px;line-height:1.4;color:#f6edff;text-align:center}
  .zpv-finder-actions{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:7px;min-width:0}
  .zpv-finder-strip .zpv-btn{min-height:38px;padding:8px 11px;font-size:12px;line-height:1.2;white-space:normal}
  .zpv-finder-strip .zpv-finder-close{width:36px;min-width:36px;height:36px;min-height:36px;padding:0;display:grid;place-items:center;line-height:1;font-size:23px;font-weight:400;border-radius:10px;flex:none;background:rgba(222,185,255,.12);border-color:rgba(219,185,255,.25);color:#fff;cursor:pointer}
  .zpv-finder-strip .zpv-finder-close:hover,.zpv-finder-strip .zpv-finder-close:focus-visible{background:rgba(185,114,250,.34);border-color:rgba(222,184,255,.7)}
  @media(max-width:820px){
    .zpv-finder-strip{grid-template-columns:minmax(0,1fr) 36px;gap:7px;padding:8px 10px;left:8px;right:8px;bottom:8px;border-radius:12px}
    .zpv-finder-text{grid-column:1;grid-row:1;text-align:left;font-size:11px}
    .zpv-finder-actions{grid-column:1 / -1;grid-row:2;justify-content:center}
    .zpv-finder-close{grid-column:2;grid-row:1}
    .zpv-finder-strip .zpv-btn{min-height:34px;padding:7px 9px;font-size:11px}
  }
  @media(max-width:430px){
    .zpv-finder-strip{left:5px;right:5px;bottom:5px;gap:5px;padding:6px 8px;border-radius:10px}
    .zpv-finder-text{font-size:10px;line-height:1.3}
    .zpv-finder-strip .zpv-finder-close{width:30px;min-width:30px;height:30px;min-height:30px;font-size:21px}
    .zpv-finder-strip .zpv-btn{min-height:30px;padding:6px 7px;font-size:10px}
  }
  .zpv-frame{overflow:visible}
  .zpv-screen{overflow:hidden;border-top-left-radius:inherit;border-top-right-radius:inherit}
  .zpv-controls{border-bottom-left-radius:inherit;border-bottom-right-radius:inherit}
  .zpv-source-menu{z-index:8}
  .zpv-unavailable{display:grid;justify-items:center;gap:16px;text-align:center;max-width:560px;padding:32px 22px;color:#e4d6ef}
  .zpv-unavailable-symbol{font-size:36px;color:#e7b5ff}
  .zpv-unavailable h2{margin:0;color:#fff;font-size:clamp(20px,3vw,30px)}
  .zpv-unavailable p{margin:0;line-height:1.65;font-size:14px}
  .zpv-unavailable-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px}
  .zpv-unavailable .zpv-primary{background:linear-gradient(120deg,#8967ee,#c16ee8);border-color:#e2b1ff}
  .zpv-auto-help{position:absolute;z-index:5;bottom:14px;left:14px;right:14px;max-width:640px;margin:0 auto;display:grid;gap:10px;padding:14px 16px;background:rgba(19,12,36,.96);color:#fff;border:1px solid rgba(216,171,255,.65);border-radius:14px;box-shadow:0 12px 45px rgba(0,0,0,.6)}
  .zpv-auto-help-copy{display:grid;gap:5px;line-height:1.35}
  .zpv-auto-help-copy strong{font-size:15px}
  .zpv-auto-help-copy span{font-size:12px;color:#ded0ef}
  .zpv-auto-help-actions{display:flex;flex-wrap:wrap;gap:8px}
  .zpv-auto-help-actions .zpv-btn{min-height:44px}
  @media(max-width:660px){.zpv-auto-help{bottom:5px;left:5px;right:5px;padding:9px;gap:7px;max-height:calc(100% - 10px);overflow-y:auto}.zpv-auto-help-copy strong{font-size:12px}.zpv-auto-help-copy span{font-size:11px}.zpv-auto-help-actions{gap:5px}.zpv-auto-help-actions .zpv-btn{padding:7px 8px;font-size:11px;min-height:38px}.zpv-unavailable{padding:12px 10px;gap:8px;max-height:100%;overflow:auto}.zpv-unavailable h2{font-size:17px}.zpv-unavailable p{font-size:12px;line-height:1.4}.zpv-unavailable-actions .zpv-btn{min-height:44px}}
  .zpv-screen:fullscreen{width:100vw;height:100vh;aspect-ratio:auto;background:#000}
  `;
  const style = make('style');
  style.textContent = css;
  document.head.append(style);

  function key() {
    if (!mediaId) return '';
    return mediaId.startsWith('tv-') ? `${mediaId}-s${season}-e${episode}` : mediaId;
  }
  function getCurrentId() {
    // app.js defines currentDetail at top level, and this script loads after it.
    try {
      if (typeof currentDetail !== 'undefined' && /^(movie|tv)-\d+$/.test(currentDetail)) {
        return currentDetail;
      }
    } catch (_) { /* fallback */ }
    return lastCardId;
  }
  function urlFor(source) {
    if (!source || !['mp4','webm','iframe','external'].includes(source.kind)) return null;
    if (typeof source.url !== 'string') return null;
    let url;
    try { url = new URL(source.url, location.origin); } catch (_) { return null; }
    if (url.username || url.password) return null;
    if (source.kind === 'iframe') {
      return url.protocol === 'https:' && TRUSTED_IFRAME_HOSTS.has(url.hostname) ? url : null;
    }
    // External episode links are intentionally never embedded. Restrict to the
    // one exact source and known page format to avoid an open-redirect primitive.
    if (source.kind === 'external') {
      return source.provider === 'baronesa-dramafun' && url.protocol === 'https:' &&
        url.hostname === 'dah.dramafuntv.com' && url.pathname === '/play.php' &&
        /^([A-Za-z0-9]{9})$/.test(url.searchParams.get('vid') || '') &&
        [...url.searchParams.keys()].every(key => key === 'vid') ? url : null;
    }
    if (url.origin === location.origin) {
      return url.pathname.startsWith('/assets/') ? url : null;
    }
    return url.protocol === 'https:' ? url : null;
  }
  function configuredForCurrent() {
    const media = /^(movie|tv)-([1-9]\d*)$/.exec(mediaId || '');
    if (!media) return [];
    const kind = media[1], id = Number(media[2]);
    if (!Number.isSafeInteger(id)) return [];
    const result = [];
    // Only insert this source when the exact La Baronesa episode is mapped.
    const laBaronesaSource = laBaronesaProviderSource(kind, id);
    if (laBaronesaSource && urlFor(laBaronesaSource) &&
        (!tvPlayback || tvPlayback.supports(laBaronesaSource))) result.push(laBaronesaSource);
    const manual = SOURCES_BY_TITLE[key()] || [];
    for (const source of manual) {
      const provider = PROVIDERS.find(p => p.id === source.provider);
      if (provider && urlFor(source) && (!tvPlayback || tvPlayback.supports(source))) result.push(source);
    }
    for (const provider of PROVIDERS) {
      // Title-specific players have no generic TMDB URL format.
      if (!provider.host || !provider.path) continue;
      const url = `https://${provider.host}${provider.path(kind,id,season,episode)}`;
      const source = { provider: provider.id, name: provider.name, kind: 'iframe', url, documented: true };
      if (urlFor(source) && (!tvPlayback || tvPlayback.supports(source))) result.push(source);
    }
    return tvPlayback?.rank ? result.sort((a, b) => tvPlayback.rank(a) - tvPlayback.rank(b)) : result;
  }
  function status(message) {
    if (overlay) overlay.querySelector('.zpv-status').textContent = message;
  }
  // Iframes cannot be inspected for a provider's on-screen errors because of
  // cross-origin browser isolation. Only call this after an explicit provider
  // error or when the viewer confirms the movie is not playing.
  function showSourceUnavailable() {
    if (!overlay || !currentSource) return;
    if (sourceFinderActive) { sourceFinderNext('Provider reported playback failure.'); return; }
    const failedSource = currentSource;
    const name = failedSource.name || failedSource.provider;
    const screen = overlay.querySelector('.zpv-screen');
    stopMedia();
    screen.replaceChildren();
    const panel = make('div', 'zpv-unavailable');
    panel.setAttribute('role', 'alert');
    panel.append(make('div', 'zpv-unavailable-symbol', '✧'));
    panel.append(make('h2', '', 'This source can’t provide this movie'));
    panel.append(make('p', '', `${name} could not play this title. Try a different source. This does not mean the movie is unavailable on every server.`));
    panel.append(make('p', '', 'Select Find working source for me to try another configured provider, or use Change Source to choose manually.'));
    const actions = make('div', 'zpv-unavailable-actions');
    const change = button('Find working source for me', startSourceFinder);
    change.classList.add('zpv-primary');
    const retry = button('↻ Retry this source', () => play(failedSource));
    actions.append(change, retry);
    panel.append(actions);
    screen.append(panel);
    status(`${name} could not play this title. Choose another source.`);
  }
  function prompt(headline, message) {
    if (!overlay) return;
    const screen = overlay.querySelector('.zpv-screen');
    screen.replaceChildren();
    const promptBox = make('div', 'zpv-prompt');
    promptBox.append(make('strong', '', headline), make('span', '', message));
    screen.append(promptBox);
  }
  function clearNextEpisodeTimers() {
    if (nextEpisodeTimer) { clearTimeout(nextEpisodeTimer); nextEpisodeTimer = null; }
    if (nextEpisodeCountdown) { clearInterval(nextEpisodeCountdown); nextEpisodeCountdown = null; }
  }
  function stopMedia() {
    hideUnconfirmedHelp();
    cancelSourceTimer();
    clearNextEpisodeTimers();
    currentActiveVideo = null;
    skipButton?.remove(); skipButton = null;
    if (!overlay) return;
    const video = overlay.querySelector('video');
    if (video) { video.pause(); video.removeAttribute('src'); video.load(); }
    const iframe = overlay.querySelector('iframe');
    if (iframe) iframe.src = 'about:blank';
  }
  function progressKey(source) { return `zorvi-progress-v2:${key()}:${source.provider}`; }
  function persistProgress(video, source) {
    if (source.demo || !Number.isFinite(video.currentTime)) return;
    try { localStorage.setItem(progressKey(source), String(Math.floor(video.currentTime))); } catch (_) {}
  }
  function introEndForCurrent() {
    const marker = Number(INTRO_END_MARKERS[key()]);
    return Number.isFinite(marker) && marker > 0 ? marker : null;
  }
  function installSkipIntro(video) {
    const row = overlay?.querySelector('.zpv-actions');
    if (!row || !video) return;
    const precise = introEndForCurrent();
    const button = make('button', 'zpv-btn zpv-skip', precise !== null ? 'Skip Intro' : 'Skip Intro · ~85s');
    button.type = 'button';
    button.title = precise !== null ? 'Jump to the configured end of the intro' : 'No exact intro markers are available. Skip approximately 85 seconds.';
    button.addEventListener('click', () => {
      if (!Number.isFinite(video.duration) || !video.duration) {
        status('Video timeline not ready yet. Try Skip Intro after playback starts.');return;
      }
      const target = precise !== null ? Math.max(video.currentTime,precise) : video.currentTime + DEFAULT_INTRO_SKIP_SECONDS;
      video.currentTime = Math.min(Math.max(0,video.duration - 5),target);
      if (precise !== null) button.hidden = true;
      status(precise !== null ? 'Skipped the configured intro.' : 'Skipped approximately 85 seconds. This episode has no verified intro timestamps.');
    });
    row.append(button); skipButton = button;
    if (precise !== null) video.addEventListener('timeupdate', () => { button.hidden = video.currentTime >= precise - 2; });
    video.addEventListener('loadedmetadata', () => {button.disabled = false;});
  }
  function bingeOverlay(heading, description, buttons) {
    if (!overlay) return;
    const screen = overlay.querySelector('.zpv-screen');
    screen.querySelector('.zpv-binge')?.remove();
    const sheet = make('div', 'zpv-binge');
    const inner = make('div', 'zpv-binge-inner');
    inner.append(make('h3', '', heading), make('p', '', description));
    const actions = make('div', 'zpv-binge-actions');
    for (const item of buttons) {
      const button = make('button', 'zpv-btn'+(item.primary?' zpv-binge-primary':''), item.label);
      button.type='button';
      button.addEventListener('click', () => {sheet.remove();item.action();});
      actions.append(button);
    }
    inner.append(actions);sheet.append(inner);screen.append(sheet);
  }
  async function getNextEpisode() {
    // Check the season episode count so a completed finale can roll over to next season.
    const id = /^tv-(\d+)$/.exec(mediaId || '')?.[1];
    if (id) {
      try {
        const response = await fetch('/api/media/tv/'+id+'/season/'+season, {credentials:'same-origin'});
        if (response.ok) {
          const data = await response.json();
          const episodes = Array.isArray(data.episodes) ? data.episodes : Array.isArray(data.season?.episodes) ? data.season.episodes : null;
          const max = episodes?.reduce((n,ep) => Math.max(n,Number(ep.episode_number||ep.episodeNumber||0)),0);
          if (max && episode >= max) return {season: season+1,episode:1};
        }
      } catch (_) { /* metadata isn't required to use Next Episode */ }
    }
    return {season,episode:episode+1};
  }
  async function continueToNext(previousProvider) {
    if (!autoplayNext || !overlay || !mediaId?.startsWith('tv-')) return;
    const opening = overlay;
    const episodeKey = key();
    const selectedSource = currentSource;
    const preferenceRevision = autoplayPreferenceRevision;
    const next = await getNextEpisode();
    if (preferenceRevision !== autoplayPreferenceRevision ||
        overlay !== opening || key() !== episodeKey || currentSource !== selectedSource) return;
    switchEpisode(next.season, next.episode, previousProvider);
  }
  function onEpisodeCompleted(source) {
    if (!autoplayNext || !overlay || !mediaId?.startsWith('tv-') || !source || source.demo) return;
    const finishedKey = key();
    if (completedEpisodeKeys.has(finishedKey)) return;
    completedEpisodeKeys.add(finishedKey);
    completedEpisodes++;
    const provider = source.provider;
    if (completedEpisodes >= EPISODES_UNTIL_CHECK) {
      completedEpisodes = 0;
      bingeOverlay('Are you still watching?', 'You have finished three episodes. Continue the series or stop autoplay.', [
        {label:'Stop watching',action:()=>status('Autoplay paused. Choose Next Episode whenever you are ready.')},
        {label:'Continue watching',primary:true,action:()=>continueToNext(provider)}
      ]);
      return;
    }
    let seconds = NEXT_EPISODE_DELAY_SECONDS;
    bingeOverlay('Up next', `The next episode starts automatically in ${seconds} seconds.`, [
      {label:'Cancel autoplay',action:()=>{clearNextEpisodeTimers();status('Autoplay cancelled.');}},
      {label:'Play next now',primary:true,action:()=>{clearNextEpisodeTimers();continueToNext(provider);}}
    ]);
    const message = overlay.querySelector('.zpv-binge p');
    nextEpisodeCountdown = setInterval(()=>{
      seconds--;
      if (message?.isConnected) message.textContent = `The next episode starts automatically in ${seconds} seconds.`;
      else {clearInterval(nextEpisodeCountdown);nextEpisodeCountdown=null;}
    },1000);
    nextEpisodeTimer = setTimeout(()=>{
      clearInterval(nextEpisodeCountdown);nextEpisodeCountdown=null;nextEpisodeTimer=null;
      overlay?.querySelector('.zpv-binge')?.remove();
      continueToNext(provider);
    },NEXT_EPISODE_DELAY_SECONDS*1000);
  }
  function play(source, automatic = false) {
    if (!overlay) return;
    if (premiumLocked(source)) { openPremiumUnlock(); return; }
    const url = urlFor(source);
    if (!url) { status('Source rejected: invalid URL or unapproved embedded player.'); return; }
    stopMedia();
    remoteFrameReady=false;remoteTime=NaN;remoteDuration=NaN;remoteMuted=false;
    if (!automatic) {
      triedSources = new Set();
      autoSourceActive = false;
    } else autoSourceActive = true;
    triedSources.add(source.provider);
    currentSource = source;
    toggleSourceMenu(false);
    updateQuickMediaControls();
    renderServers();
    const screen = overlay.querySelector('.zpv-screen');
    screen.replaceChildren();
    screen.classList.toggle('zpv-external-screen', source.kind === 'external');
    if (source.kind === 'external') {
      // This is intentionally NOT an iframe: DramaFun sends browser headers
      // prohibiting embedding and its source picker cannot be remote-controlled.
      const panel = make('section', 'zpv-external-panel');
      panel.setAttribute('role', 'region');
      panel.setAttribute('aria-label', 'Episode available outside Zorvi');
      const emblem = make('div', 'zpv-external-icon', '↗');
      const heading = make('h2', '', 'This episode opens on its provider');
      const description = make('p', '', 'DramaFun blocks playback inside Zorvi. You can open this episode on its website and choose HGCloud there if available.');
      const nav = make('div', 'zpv-external-actions');
      const openLink = make('a', 'zpv-btn primary', 'Open episode');
      openLink.href = url.href;
      openLink.target = '_blank';
      openLink.rel = 'noopener noreferrer';
      openLink.setAttribute('aria-label', 'Open the selected episode on DramaFun in a new tab');
      const other = button('Try Zorvi servers', startSourceFinder);
      nav.append(openLink, other);
      const note = make('p', 'zpv-external-note', 'Playback controls and ads on the provider site are managed by that provider.');
      panel.append(emblem, heading, description, nav, note);
      screen.append(panel);
      status('This provider cannot be embedded. Open its episode page or choose another server.');
      updateQuickMediaControls();
      return;
    }
    if (source.kind === 'iframe') {
      const frame = make('iframe');
      frame.title = `External provider player — ${source.name || source.provider}`;
      const frameUrl = tvPlayback?.embedUrl(url) || url.href;
      frame.src = frameUrl;
      // NOTE: iframe sandbox is intentionally omitted for compatibility with
      // external players that reject sandboxed embeds. An unsandboxed iframe
      // can open popups and navigate visitors; keep this for local testing
      // only until each provider's security and distribution rights are vetted.
      frame.allow = 'autoplay; fullscreen; picture-in-picture';
      // Restore the browser's normal cross-origin referrer policy. Some embedded
      // players reject anonymous embed requests, especially in TV WebViews.
      // This does not bypass any provider authorization or DRM.
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allowFullscreen = true;
      screen.append(frame);
      updateQuickMediaControls();
      overlay.dispatchEvent(new Event('zorvi:embed-opened', { bubbles: true }));
      const name = source.name || PROVIDERS.find(provider => provider.id === source.provider)?.name || source.provider;
      frame.addEventListener('error', () => { if (currentSource === source) autoRecoverFailedSource('Player reported an error.'); }, { once: true });
      frame.addEventListener('load', () => {
        if (currentSource === source && frame.isConnected && frame.src === frameUrl) {
          // Iframe load is NOT proof its video is ready. Query documented APIs
          // and enable Zorvi buttons only after an origin-validated response.
          remoteFrameReady = false;
          updateQuickMediaControls();
          if (['vidspark','cinesrcst'].includes(currentSource.provider)) {
            const origin = new URL(currentSource.url).origin;
            const message = currentSource.provider === 'vidspark'
              ? { action: 'getStatus' }
              : { type: 'cinesrc:command', command: 'getCurrentTime', args: [] };
            frame.contentWindow?.postMessage(message, origin);
          }
          status(tvPlayback ? `Connecting to ${name}.` : `${name} selected. Use the player controls to start.`);
        }
      }, { once: true });
      status(`Opening ${name}…`);
      scheduleSourceCheck(source, frame);
      scheduleIframeHelp(source, frame);
      return;
    }
    const video = make('video');
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url.href;
    if (Array.isArray(source.subtitles)) {
      for (const trackSpec of source.subtitles) {
        if (!trackSpec || typeof trackSpec.url !== 'string') continue;
        let trackURL;
        try { trackURL = new URL(trackSpec.url, location.origin); } catch (_) { continue; }
        if (trackURL.origin !== location.origin || !trackURL.pathname.startsWith('/assets/')) continue;
        const track = make('track');
        track.kind = 'subtitles'; track.label = String(trackSpec.label || 'Subtitles');
        track.srclang = String(trackSpec.lang || 'en'); track.src = trackURL.href;
        video.append(track);
      }
    }
    video.addEventListener('loadedmetadata', () => {
      selectPreferredAudio(video);
      if (source.demo) return;
      try {
        const previous = Number(localStorage.getItem(progressKey(source)));
        if (Number.isFinite(previous) && previous > 5 && previous < video.duration - 10) video.currentTime = previous;
      } catch (_) {}
    }, { once: true });
    video.addEventListener('timeupdate', () => {
      if (Date.now() - lastProgressTime < 10000) return;
      lastProgressTime = Date.now();
      persistProgress(video, source);
    });
    video.addEventListener('pause', () => persistProgress(video, source));
    video.addEventListener('ended', () => {
      if (!source.demo) try { localStorage.removeItem(progressKey(source)); } catch (_) {}
      if (mediaId?.startsWith('tv-')) onEpisodeCompleted(source);
      else status('Playback ended.');
    });
    video.addEventListener('waiting', () => status('Buffering… You can retry or switch to another configured source.'));
    video.addEventListener('playing', () => { markSourceStarted(source); status(source.demo ? 'Public-domain demo clip, NOT the selected movie or episode.' : 'Now playing configured media. Progress is stored on this browser only.'); });
    video.addEventListener('error', () => {
      if (autoSourceActive) nextSource('Video failed.');
      else autoRecoverFailedSource('Video failed.');
    });
    screen.append(video);
    updateQuickMediaControls();
    currentActiveVideo = video;
    if (!source.demo) installSkipIntro(video);
    video.play().catch(() => { /* user can press play manually */ });
    status(source.demo ? 'This is a CC0 demo video, NOT the selected title.' : 'Loading configured media source…');
    video.focus();
    scheduleSourceCheck(source, video);
  }
  function toggleSourceMenu(force) {
    const menu = overlay?.querySelector('#zpv-source-menu');
    const button = overlay?.querySelector('#zpv-change');
    if (!menu || !button) return;
    const open = typeof force === 'boolean' ? force : menu.hidden;
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) (menu.querySelector('[aria-pressed=true]') || menu.querySelector('button'))?.focus();
  }

  function renderServers() {
    const host = overlay?.querySelector('#zpv-source-menu');
    if (!host) return;
    host.replaceChildren();
    const sources = configuredForCurrent();
    for (const group of GROUPS) {
      const choices = sources.filter(source => PROVIDERS.find(provider => provider.id === source.provider)?.group === group);
      if (group === 'Beta / Testing') choices.push(DEMO);
      if (!choices.length) continue;
      host.append(make('div', 'zpv-source-heading', group === 'Premium' && !tvPlayback && !premiumSignedIn ? 'Sign in to unlock' : group));
      for (const source of choices) {
        const name = source.demo ? 'Demo video' : source.name || PROVIDERS.find(provider => provider.id === source.provider)?.name || source.provider;
        const option = make('button', 'zpv-source', name);
        option.type = 'button';
        option.dataset.provider = source.provider;
        option.setAttribute('aria-pressed', String(currentSource?.provider === source.provider && currentSource?.url === source.url));
        if (premiumLocked(source)) {
          option.classList.add('zpv-source-locked');
          option.setAttribute('aria-disabled', 'true');
          option.setAttribute('aria-label', `${name} — Premium, free sign-in required`);
          option.append(make('small', '', '🔒 FREE ACCOUNT'));
          option.addEventListener('click', openPremiumUnlock);
        } else option.addEventListener('click', () => play(source));
        host.append(option);
      }
    }
  }

  function loadPreferredServer(preferredProvider) {
    const sources = configuredForCurrent();
    const accessible = sources.filter(item => !premiumLocked(item));
    // Default to the episode-specific player only for La Baronesa.
    // Every other title retains the existing provider-selection behavior.
    const source = accessible.find(row => row.provider === 'baronesa-dramafun') ||
      smartSourceOrder(accessible, preferredProvider)[0];
    if (source) {
      if (tvPlayback) { triedSources = new Set(); autoSourceActive = true; }
      play(source, Boolean(tvPlayback));
      return;
    }
    renderServers();
    prompt('Choose a streaming server', 'No stream is configured for this title.');
    status('Waiting for source');
  }

  function episodeNumber(value) {
    return Math.max(1, Math.min(999, Math.trunc(Number(value)) || 1));
  }

  function addEpisodePicker(controls) {
    const id = mediaId.split('-')[1];
    const seasonLists = new Map();
    let allSeasons;
    let mode = '';
    let ticket = 0;
    let browsingSeason = season;
    const toggle = button('Seasons ▾', () => {
      if (mode === 'seasons') {
        mode = '';
        ticket++;
        panel.hidden = true;
        toggle.setAttribute('aria-expanded', 'false');
      } else {
        void render('seasons');
      }
    });
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'zpv-season-picker');
    const panel = make('section', 'zpv-picker');
    panel.id = 'zpv-season-picker';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Season and episode picker');

    async function metadata(path) {
      const response = await fetch(path, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Episode information unavailable');
      return response.json();
    }

    async function render(nextMode) {
      mode = nextMode;
      const request = ++ticket;
      const selectedSeason = browsingSeason;
      panel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      const heading = make('h2', '', mode === 'seasons' ? 'All seasons' : `Season ${selectedSeason} episodes`);
      const list = make('div', 'zpv-picker-list');
      const loading = make('p', '', 'Loading…');
      loading.setAttribute('role', 'status');
      list.append(loading);
      panel.replaceChildren(heading, list);
      try {
        if (nextMode === 'seasons' && !allSeasons) {
          const detail = typeof currentDetails !== 'undefined' && currentDetail === mediaId && Array.isArray(currentDetails?.seasons)
            ? currentDetails : await metadata(`/api/media/tv/${id}`);
          allSeasons = (detail.seasons || []).filter(row => Number.isInteger(row.season_number) && row.season_number > 0)
            .sort((a, b) => a.season_number - b.season_number);
        }
        if (nextMode === 'episodes' && !seasonLists.has(selectedSeason)) {
          const detail = await metadata(`/api/media/tv/${id}/season/${selectedSeason}`);
          seasonLists.set(selectedSeason, (detail.episodes || []).filter(row => Number.isInteger(row.episode_number) && row.episode_number > 0)
            .sort((a, b) => a.episode_number - b.episode_number));
        }
        if (request !== ticket || !panel.isConnected) return;
        const rows = nextMode === 'seasons' ? allSeasons : seasonLists.get(selectedSeason);
        if (!rows.length) {
          list.replaceChildren(make('p', '', 'No results available.'));
          return;
        }
        list.replaceChildren(...rows.map(row => {
          const isSeason = nextMode === 'seasons';
          const number = isSeason ? row.season_number : row.episode_number;
          const item = button('', () => {
            if (isSeason) {
              browsingSeason = number;
              void render('episodes');
            } else {
              switchEpisode(selectedSeason, number);
              toggle.focus();
            }
          });
          item.classList.add('zpv-picker-item');
          if (!isSeason && /^\/[A-Za-z0-9_.-]+$/.test(row.still_path || '')) {
            const thumbnail = make('img');
            thumbnail.src = 'https://image.tmdb.org/t/p/w300' + row.still_path;
            thumbnail.alt = '';
            thumbnail.loading = 'lazy';
            thumbnail.onerror = () => thumbnail.remove();
            item.append(thumbnail);
          }
          const label = isSeason ? `Season ${number}${row.episode_count ? ' · ' + row.episode_count + ' episodes' : ''}`
            : `E${number} · ${row.name || 'Episode ' + number}`;
          item.append(make('span', '', label));
          if (isSeason ? number === season : selectedSeason === season && number === episode) item.setAttribute('aria-current', 'true');
          return item;
        }));
        if (nextMode === 'episodes' && selectedSeason === season) {
          const current = list.querySelector('[aria-current=true]');
          if (current) list.scrollTop = current.offsetTop - list.offsetTop;
        }
      } catch {
        if (request !== ticket || !panel.isConnected) return;
        list.replaceChildren(make('p', '', 'Could not load this list.'), button('Retry', () => void render(nextMode)));
      }
    }

    controls.append(toggle);
    syncEpisodePicker = () => {
      if (mode !== 'episodes') return;
      browsingSeason = season;
      void render('episodes');
    };
    return panel;
  }

  function switchEpisode(nextSeason, nextEpisode, preferredProvider = currentSource?.provider) {
    const newSeason = episodeNumber(nextSeason);
    const newEpisode = episodeNumber(nextEpisode);
    const sameEpisode = newSeason === season && newEpisode === episode;
    if (sameEpisode && currentSource) return;
    stopMedia();
    triedSources = new Set();
    automaticRecoveryTried = new Set();
    sourceFinderActive = false; sourceFinderTried = new Set();
    currentSource = null;
    season = newSeason;
    episode = newEpisode;
    overlay.querySelector('[data-episode=season]').value = String(season);
    overlay.querySelector('[data-episode=episode]').value = String(episode);
    overlay.querySelector('.zpv-episode-caption').textContent = `Season ${season} · Episode ${episode}`;
    loadPreferredServer(preferredProvider);
    syncEpisodePicker?.();
  }

  function close() {
    if (!overlay) return;
    stopMedia();
    overlay.remove();
    overlay = null;
    syncEpisodePicker = null;
    currentSource = null;
    const detail = $('detailOverlay');
    if (hiddenDetail && detail) detail.hidden = false;
    else document.body.classList.remove('modal-open');
    // Restore the browsing interface immediately. Waiting only for the TV page's
    // MutationObserver can leave the entire shell inert after a player closes.
    document.querySelector('.tv-shell')?.removeAttribute('inert');
    document.dispatchEvent(new CustomEvent('zorvi:player-closed'));
    if (previousFocus?.isConnected && !previousFocus.closest('[hidden]')) {
      previousFocus.focus({ preventScroll: true });
    } else {
      document.querySelector('[data-tv-view="home"]')?.focus({ preventScroll: true });
    }
  }

  function button(label, action) {
    const control = make('button', 'zpv-btn', label);
    control.type = 'button';
    control.addEventListener('click', action);
    return control;
  }

  function autoplayButton() {
    try { autoplayNext = localStorage.getItem(AUTOPLAY_PREFERENCE_KEY) !== 'off'; } catch (_) {}
    const state = make('span', 'zpv-autoplay-state');
    const control = button('Autoplay next', () => {
      autoplayNext = !autoplayNext;
      autoplayPreferenceRevision++;
      try { localStorage.setItem(AUTOPLAY_PREFERENCE_KEY, autoplayNext ? 'on' : 'off'); } catch (_) {}
      if (!autoplayNext) {
        clearNextEpisodeTimers();
        overlay.querySelector('.zpv-binge')?.remove();
        completedEpisodes = 0;
      }
      render();
    });
    function render() {
      control.setAttribute('aria-pressed', String(autoplayNext));
      state.textContent = autoplayNext ? 'On' : 'Off';
    }
    control.classList.add('zpv-autoplay');
    control.setAttribute('aria-label', 'Autoplay next');
    control.title = 'Advance when the selected server reports that an episode has ended';
    state.setAttribute('aria-hidden', 'true');
    control.append(' ', state);
    render();
    return control;
  }

  function openProfile() {
    overlay?.querySelector('video')?.pause();
    fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' })
      .then(response => response.ok ? response.json() : {user:null})
      .then(data => location.assign(data.user ? '/profile' : '/login'))
      .catch(() => location.assign('/login'));
  }

  // Local playback controls: HTML5 media is fully controllable.
  // Cross-origin iframe players without a documented command API are not.
  let remoteTime=NaN, remoteDuration=NaN, remoteFrameReady=false, remoteMuted=false;
  function remoteSupported(){return !!overlay?.querySelector('.zpv-screen iframe') && remoteFrameReady && ['vidspark','cinesrcst'].includes(currentSource?.provider);}
  function sendRemoteCommand(command,value){
    if(!remoteSupported())return false;
    const frame=overlay.querySelector('.zpv-screen iframe');
    let origin;
    try{origin=new URL(currentSource.url).origin;}catch(_){return false;}
    if(currentSource.provider==='vidspark'){
      const data={action:command};
      if(command==='seek')data.time=value;
      if(command==='setVolume')data.volume=value;
      frame.contentWindow?.postMessage(data,origin);return true;
    }
    if(currentSource.provider==='cinesrcst'){
      const commands={play:'play',pause:'pause',seek:'seek',mute:'setMuted',unmute:'setMuted',getStatus:'getCurrentTime'};
      if(!commands[command])return false;
      const args=command==='seek'?[value]:command==='mute'?[true]:command==='unmute'?[false]:[];
      frame.contentWindow?.postMessage({type:'cinesrc:command',command:commands[command],args},origin);return true;
    }
    return false;
  }
  function updateQuickMediaControls(){
    if(!overlay)return;
    const native=overlay.querySelector('.zpv-screen video');
    const remote=remoteSupported();
    const controls=overlay.querySelector('.zpv-playback-actions');
    if(!controls)return;
    controls.querySelectorAll('button').forEach(btn=>{
      const command=btn.dataset.control;
      const supported=!!native||(remote&&(!['back','forward'].includes(command)||Number.isFinite(remoteTime)));
      btn.disabled=!supported;
      btn.title=supported?'':'Use playback controls inside this server';
    });
    const volume=controls.querySelector('input');
    if(volume){
      const volumeSupported=!!native||(remote&&currentSource.provider==='vidspark');
      volume.disabled=!volumeSupported;volume.title=volumeSupported?'':'Volume is controlled inside this server';
      if(native)volume.value=String(Math.round(native.volume*100));
    }
    const hint=overlay.querySelector('.zpv-playback-hint');
    if(hint)hint.textContent = currentSource?.kind === 'external'
      ? 'This provider opens in another tab; playback and ads are controlled there.'
      : (native || remote ? 'Controls available for this player. Provider ads may still appear.'
        : 'These controls need a supported player. Use the selected server’s own video controls.');
  }
  function makeQuickMediaControls(){
    const row=make('div','zpv-playback-actions');
    row.setAttribute('role','group');row.setAttribute('aria-label','Video playback controls');
    const video=()=>overlay?.querySelector('.zpv-screen video');
    const attempt=(command)=>{
      const element=video();
      if(element){
        if(command==='play')element.play().catch(()=>status('Tap Play in the video to begin.'));
        if(command==='pause')element.pause();
        if(command==='back'||command==='forward'){
          const shift=command==='back'?-10:10;
          element.currentTime=Math.max(0,Math.min(Number.isFinite(element.duration)?element.duration:86400,element.currentTime+shift));
        }
        if(command==='mute')element.muted=!element.muted;
      }else if(remoteSupported()){
        if(command==='back'||command==='forward'){
          if(!Number.isFinite(remoteTime))return;
          const target=Math.max(0,Math.min(Number.isFinite(remoteDuration)?remoteDuration:86400,remoteTime+(command==='back'?-10:10)));
          sendRemoteCommand('seek',target);remoteTime=target;
        }else if(command==='mute'){sendRemoteCommand(remoteMuted?'unmute':'mute');remoteMuted=!remoteMuted;}
        else sendRemoteCommand(command);
      }
      updateQuickMediaControls();
    };
    for(const [label,command] of [['↶ 10s','back'],['▶ Play','play'],['❚❚ Pause','pause'],['10s ↷','forward'],['🔊 Mute','mute']]){
      const btn=button(label,()=>attempt(command));
      btn.dataset.control=command;
      btn.setAttribute('aria-label',command==='back'?'Back 10 seconds':command==='forward'?'Forward 10 seconds':label);
      row.append(btn);
    }
    const volLabel=make('label','zpv-volume-label','Volume');
    const volume=make('input');volume.type='range';volume.min='0';volume.max='100';volume.step='5';volume.value='100';volume.setAttribute('aria-label','Player volume');
    volume.addEventListener('input',()=>{const element=video(),amount=Number(volume.value)/100;
      if(element){element.volume=amount;element.muted=amount===0;}
      else if(remoteSupported()&&currentSource.provider==='vidspark')sendRemoteCommand('setVolume',amount);
    });
    volLabel.append(volume);row.append(volLabel);
    return row;
  }
  function open() {
    if (overlay) return;
    mediaId = getCurrentId();
    if (!mediaId) return;
    mediaTitle = $('detailTitle')?.textContent?.trim() || 'Selected title';
    const series = mediaId.startsWith('tv-');
    season = series && typeof currentSeason !== 'undefined' ? episodeNumber(currentSeason) : 1;
    episode = series && typeof currentEpisode !== 'undefined' ? episodeNumber(currentEpisode) : 1;
    currentSource = null;
    triedSources = new Set();
    automaticRecoveryTried = new Set();
    sourceFinderDismissed = false;
    lastProgressTime = 0;
    completedEpisodeKeys.clear();
    completedEpisodes = 0;
    previousFocus = document.activeElement;
    const detail = $('detailOverlay');
    hiddenDetail = Boolean(detail && !detail.hidden);
    if (detail) detail.hidden = true;
    document.body.classList.add('modal-open');

    overlay = make('div', 'zpv-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `Watch ${mediaTitle}`);
    const backdrop = make('div', 'zpv-ambient');
    const image = $('heroBackdrop');
    if (image?.currentSrc || image?.src) {
      try {
        const url = new URL(image.currentSrc || image.src, location.origin);
        if (url.origin === location.origin || url.hostname === 'image.tmdb.org') {
          backdrop.style.backgroundImage = `url(${JSON.stringify(url.href)})`;
        }
      } catch (_) { /* Use the Cinema Mode background when no artwork loads. */ }
    }
    overlay.append(backdrop);

    const shell = make('div', 'zpv-shell');
    const header = make('header', 'zpv-header');
    const brand = make('a', 'zpv-brand', 'ZORVI');
    brand.href = '/';
    brand.setAttribute('aria-label', 'Zorvi home');
    brand.append(make('span', '', '✦'));
    const utilities = make('div', 'zpv-utilities');
    const back = button('← Back', close);
    utilities.append(back);
    if (!tvPlayback) utilities.append(button('◯ Profile', openProfile));
    header.append(brand, utilities);

    const heading = make('div', 'zpv-heading');
    heading.append(make('div', 'zpv-kicker', 'ZORVI · CINEMA MODE'), make('h1', 'zpv-title', mediaTitle));
    if (series) heading.append(make('div', 'zpv-episode-caption', `Season ${season} · Episode ${episode}`));

    const theater = make('main', 'zpv-theater');
    const frame = make('section', 'zpv-frame');
    const screen = make('div', 'zpv-screen');
    const toolbar = make('div', 'zpv-controls');
    const state = make('div', 'zpv-state');
    state.append(make('i', 'zpv-dot'), make('span', 'zpv-status', 'Selecting a server…'));
    const actions = make('div', 'zpv-right zpv-actions');
    const sourceAnchor = make('div', 'zpv-menu-anchor');
    const sourceButton = button('⇄ Change Source', () => toggleSourceMenu());
    sourceButton.id = 'zpv-change';
    sourceButton.setAttribute('aria-expanded', 'false');
    sourceButton.setAttribute('aria-controls', 'zpv-source-menu');
    const menu = make('div', 'zpv-source-menu');
    menu.id = 'zpv-source-menu';
    menu.hidden = true;
    sourceAnchor.append(sourceButton, menu);
    actions.append(sourceAnchor,
      button('Find working source for me', startSourceFinder),
      button('↻ Retry', () => currentSource ? play(currentSource) : loadPreferredServer()),
      button('▣ Fullscreen', () => screen.requestFullscreen?.().catch(() => status('Use the fullscreen control inside the player.'))),
      button('✧ Ambient', () => overlay?.classList.toggle('zpv-no-ambient')));
    const playbackControls = makeQuickMediaControls();
    const controlHint = make('span', 'zpv-playback-hint');
    const remotePanel = make('aside', 'zpv-remote-panel');
    remotePanel.setAttribute('aria-label', 'Zorvi playback controls');
    remotePanel.append(make('h2', 'zpv-remote-title', 'Playback controls'),
      make('p', 'zpv-remote-caption', 'Use these controls when the selected server supports them.'),
      playbackControls, controlHint);
    toolbar.append(state, actions);
    frame.append(screen, toolbar);
    theater.append(frame);
    const lower = make('div', 'zpv-player-lower');
    if (series) lower.classList.add('zpv-with-episodes');

    if (series) {
      const controls = make('div', 'zpv-episode');
      for (const [property, value] of [['season', season], ['episode', episode]]) {
        const field = make('input');
        field.type = 'hidden';
        field.value = String(value);
        field.dataset.episode = property;
        field.addEventListener('change', () => switchEpisode(
          controls.querySelector('[data-episode=season]').value,
          controls.querySelector('[data-episode=episode]').value
        ));
        controls.append(field);
      }
      const picker = addEpisodePicker(controls);
      controls.append(button('← Previous', () => switchEpisode(season, episode - 1)),
                      button('Next Episode →', () => switchEpisode(season, episode + 1)),
                      autoplayButton());
      controls.append(picker);
      lower.append(controls);
    }
    lower.append(remotePanel);
    theater.append(lower);
    shell.append(header, heading, theater);
    overlay.append(shell);
    document.body.append(overlay);
    updateQuickMediaControls();
    back.focus();
    const opening = overlay;
    // Give direct episode links time to set their season and episode fields.
    void checkPremiumSession().then(() => {
      if (overlay === opening && !currentSource) loadPreferredServer();
    });
  }

  // Optional status updates, only if the currently loaded iframe sends them.
  window.addEventListener('message', event => {
    const iframe = overlay?.querySelector('.zpv-screen iframe');
    if (!iframe || event.source !== iframe.contentWindow || !currentSource?.documented) return;
    const expectedOrigin = new URL(currentSource.url).origin;
    if (event.origin !== expectedOrigin || !event.data || typeof event.data !== 'object') return;
    if(currentSource.provider==='vidspark'&&event.data.source==='vidspark-player'){
      remoteFrameReady = true;
      const time=Number(event.data.currentTime),duration=Number(event.data.duration);
      if(Number.isFinite(time)&&time>=0)remoteTime=time;
      if(Number.isFinite(duration)&&duration>0)remoteDuration=duration;
      updateQuickMediaControls();
    }
    if(currentSource.provider==='cinesrcst'&&typeof event.data.type==='string'&&event.data.type.startsWith('cinesrc:')){
      if (event.data.type !== 'cinesrc:error') remoteFrameReady = true;
      const time=Number(event.data.type==='cinesrc:response'&&event.data.command==='getCurrentTime'?event.data.result:event.data.currentTime);
      if(Number.isFinite(time)&&time>=0)remoteTime=time;
      updateQuickMediaControls();
    }
    const playbackEvent = ['cinesrc', 'cinesrcst', 'vidcore', 'vidrift'].includes(currentSource.provider) ? event.data.type
      : currentSource.provider === 'vixsrc' && event.data.type === 'PLAYER_EVENT' ? event.data.data?.event : '';
    if (['cinesrc:play', 'vidcore:play', 'vidrift:unpaused', 'vidrift:progress', 'play', 'playing'].includes(playbackEvent)) {
      iframe.dataset.zorviPlayback = 'active';
      markSourceStarted(currentSource);
    }
    if (['cinesrc:pause', 'cinesrc:ended', 'cinesrc:error', 'vidcore:pause', 'vidcore:ended', 'vidrift:paused', 'vidrift:ended', 'pause', 'ended', 'error'].includes(playbackEvent)) {
      iframe.dataset.zorviPlayback = 'idle';
    }
    if (['cinesrc','cinesrcst'].includes(currentSource.provider)) {
      if (event.data.type === 'cinesrc:play') status('CineSrc reports playback started.');
      if (event.data.type === 'cinesrc:error') {
        autoRecoverFailedSource('CineSrc reported an error.');
      }
      if (event.data.type === 'cinesrc:ended') onEpisodeCompleted(currentSource);
    }
    if (currentSource.provider === 'vidcore') {
      if (event.data.type === 'vidcore:play') status('VidCore reports playback started.');
      if (event.data.type === 'vidcore:ended') onEpisodeCompleted(currentSource);
    }
    if (currentSource.provider === 'vidrift') {
      if (event.data.type === 'vidrift:unpaused' || event.data.type === 'vidrift:progress') {
        status('VidRift is playing.');
      }
      if (event.data.type === 'vidrift:ended') onEpisodeCompleted(currentSource);
    }
    if (currentSource.provider === 'vixsrc' && event.data.type === 'PLAYER_EVENT') {
      if (event.data.data?.event === 'play') status('VixSrc reports playback started.');
      if (event.data.data?.event === 'error') {
        autoRecoverFailedSource('Provider reported an error.');
      }
      if (event.data.data?.event === 'ended') onEpisodeCompleted(currentSource);
    }
  });

  document.addEventListener('zorvi:account', () => { void checkPremiumSession(); });
  // Capture the Watch click before the existing app.js placeholder toast.
  document.addEventListener('click', event => {
    const card = event.target.closest?.('.poster-card');
    if (card?.dataset?.id) lastCardId = card.dataset.id;
    if (!event.target.closest?.('#detailWatch')) return;
    event.preventDefault(); event.stopImmediatePropagation(); open();
  }, true);
  document.addEventListener('keydown', event => {
    if (!overlay) return;
    if (event.key === 'Escape' || event.key === 'BrowserBack' || event.key === 'GoBack') {
      event.preventDefault(); event.stopImmediatePropagation();
      if (!overlay.querySelector('#zpv-source-menu')?.hidden) {
        toggleSourceMenu(false);
        overlay.querySelector('#zpv-change')?.focus();
      } else close();
      return;
    }
    if (event.key === 'Tab') {
      const focusables = [...overlay.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),video[controls]')].filter(control => control.getClientRects().length);
      if (!focusables.length) return;
      if (event.shiftKey && document.activeElement === focusables[0]) {
        event.preventDefault(); focusables.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === focusables.at(-1)) {
        event.preventDefault(); focusables[0].focus();
      }
    }
  }, true);
})();
