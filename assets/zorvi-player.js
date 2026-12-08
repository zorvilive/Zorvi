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
    { id: 'stellar', name: 'Stellar', group: 'Premium', host: 'stellar.rip',
      // Stellar's published API expects TMDB IDs and localized embed paths.
      // Zorvi owns the next-episode prompt, so avoid a second one inside the embed.
      path: (kind,id,s,e) => kind === 'movie'
        ? `/en/watch/embed/movie/${id}?theme=9B8CFF&title=true&poster=true&autoPlay=false`
        : `/en/watch/embed/tv/${id}-${s}-${e}?theme=9B8CFF&title=true&poster=true&autoPlay=false&nextButton=false&autoNext=false` },
    { id: 'cinesrc', name: 'CineSrc', group: 'Premium', host: 'cinesrc.st',
      path: (kind,id,s,e) => kind === 'movie'
        ? `/embed/movie/${id}?autoplay=true&continueprompt=false&autonext=false`
        : `/embed/tv/${id}?s=${s}&e=${e}&autoplay=true&continueprompt=false&autonext=false` },
    { id: 'vidlink', name: 'VidLink', group: 'Premium', host: 'vidlink.pro',
      path: (kind,id,s,e) => kind === 'movie' ? `/movie/${id}` : `/tv/${id}/${s}/${e}` },
    { id: 'embedwave', name: 'EmbedWave', group: 'Premium', host: 'embedwave.cc',
      path: (kind,id,s,e) => kind === 'movie' ? `/embed/movie/${id}` : `/embed/tv/${id}/${s}/${e}` },
    { id: 'vidcore', name: 'VidCore', group: 'Premium', host: 'vidcore.org',
      path: (kind,id,s,e) => kind === 'movie' ? `/embed/movie/${id}` : `/embed/tv/${id}/${s}/${e}` },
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
    { id: 'superembed', name: 'SuperEmbed', group: 'More Servers', host: 'multiembed.mov',
      // SuperEmbed's documented simple install accepts TMDB IDs with tmdb=1.
      path: (kind,id,s,e) => kind === 'movie'
        ? `/?video_id=${id}&tmdb=1`
        : `/?video_id=${id}&tmdb=1&s=${s}&e=${e}` },
    { id: 'my-server', name: 'My Media Server', group: 'Premium', local: true }
  ];
  const GROUPS = ['Premium', 'More Servers', 'Beta / Testing'];
  const tvPlayback = document.documentElement.classList.contains('zorvi-tv') ? window.zorviTvPlayback : null;
  const AUTO_PLAYBACK_PREVIEW=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  // Presentation-only preview; preserve the independent Fire TV layout.
  const CINEMA_LAYOUT_PREVIEW=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&!tvPlayback&&!document.documentElement.classList.contains('zorvi-tv');
  const NATIVE_ROUTING_PREVIEW=CINEMA_LAYOUT_PREVIEW&&location.hostname.toLowerCase()==='zorvi.onrender.com';
  const WEBSITE_RELIABILITY=!tvPlayback&&['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  let healthScores={};
  let sharedVerifiedProvider=null;
  // This gate applies to the website and mobile web only. TV behavior is unchanged.
  // Auth is checked against the existing first-party session endpoint, not localStorage.
  let premiumSignedIn = false;
  let premiumAuthReady = false;
  let authRequest = null;
  const premiumProviders = new Set(PROVIDERS.filter(p => p.group === 'Premium').map(p => p.id));
  const premiumLocked = source => !tvPlayback && premiumProviders.has(source?.provider) && !premiumSignedIn;
  // Older mobile browsers may not provide AbortSignal.timeout. Bound both
  // network and response-body waits, even where AbortController is unavailable.
  function playerRequestDeadline(work,ms){
    const controller=typeof AbortController==='function'?new AbortController():null;
    let timer;
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{reject(new Error('Request timed out'));controller?.abort();},ms);});
    return Promise.race([timeout,Promise.resolve().then(()=>work(controller?{signal:controller.signal}:{}))]).finally(()=>clearTimeout(timer));
  }
  function checkPremiumSession() {
    if (tvPlayback) return Promise.resolve(true);
    if (authRequest) return authRequest;
    authRequest = playerRequestDeadline(async options=>{
      const response=await fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json'},...options});
      if(!response.ok)throw new Error('Session check unavailable');
      return response.json();
    },5000)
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

  // Only exact, documented public embed domains are allowed inside iframes.
  const TRUSTED_IFRAME_HOSTS = new Set(
    PROVIDERS.filter(p => p.host).map(p => p.host)
  );

  // Embed each documented third-party source directly, with its supported
  // playback permissions. External players control their own navigation and ads.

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
  let mobileFullscreen=null;
  let cinemaIdle=null;
  const mobileFullscreenPreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&!tvPlayback&&!document.documentElement.classList.contains('zorvi-tv');
  let syncEpisodePicker = null;
  let mediaId = null;
  let blockedProviders = new Set();
  let staffDefaultProvider = null;
  let sourcePolicyTicket = 0;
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
  const nativeProgressContext = new WeakMap();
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
  const SOURCE_GLOBAL_KEY = 'zorvi:provider-reliability:v1';
  let activeAttempt = null;
  let attemptsCounter = 0;
  const SOURCE_FAILURE_COOLDOWN_MS = 6 * 60 * 60 * 1000;
  const SOURCE_SUCCESS_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
  let automaticRecoveryTried = new Set();
  // Only first-party validated member/guest evidence is stored by the server.
  // A loaded external iframe is not a playback start. Player-origin messages
  // and native <video> playing events are reported separately from viewer input.
  function telemetry(event, source, startupMs = null) {
    if (!source || source.demo || !activeAttempt || activeAttempt.provider !== source.provider) return;
    const match = /^(movie|tv)-([1-9]\d*)$/.exec(mediaId || '');
    if (!match) return;
    const payload = { provider: source.provider, event, attempt_id: activeAttempt.id,
      media_type: match[1], media_id: Number(match[2]), season: match[1] === 'tv' ? season : 0,
      episode: match[1] === 'tv' ? episode : 0,
      device: tvPlayback ? 'fire_tv' : /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'web' };
    if (startupMs !== null) payload.startup_ms = Math.round(Math.max(0, Math.min(300000, startupMs)));
    fetch('/api/playback/events', {method:'POST', credentials:'same-origin', keepalive:true,
      headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)})
      .catch(() => {}); // Telemetry must never interfere with actual playback.
  }
  function newAttempt(source) {
    const randomId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID()
      : (Date.now().toString(16).padStart(12,'0') + (++attemptsCounter).toString(16).padStart(4,'0'));
    activeAttempt = {id:randomId,provider:source.provider, since:performance.now(),
      confirmed:false, failed:false, buffering:false, lastPosition:null, lastProgressAt:null, progressEvidence:0, sharedEvidenceSent:false, pendingFailure:null, stopped:false, autoplayBlocked:false};
    telemetry('selected',source);
  }
  function verifiedStart(source, manuallyConfirmed=false) {
    if (!activeAttempt || activeAttempt.provider !== source?.provider || activeAttempt.confirmed) return;
    activeAttempt.confirmed = true;
    telemetry(manuallyConfirmed ? 'user_confirmed' : 'confirmed_start',source,performance.now()-activeAttempt.since);
  }
  function recordPlaybackFailure(source, type) {
    if (!activeAttempt || activeAttempt.provider !== source?.provider || activeAttempt.failed) return;
    activeAttempt.failed = true;
    telemetry(type, source);
  }
  function rememberGlobalOutcome(source, success) {
    if (!source || source.demo) return;
    let all = {};
    try { all = JSON.parse(localStorage.getItem(SOURCE_GLOBAL_KEY) || '{}') || {}; } catch (_) {}
    const entry = all[source.provider] || {success:0,failure:0};
    entry[success ? 'success' : 'failure'] = Math.min(100,Math.max(0,Number(entry[success ? 'success' : 'failure']) || 0)+1);
    all[source.provider] = entry;
    try { localStorage.setItem(SOURCE_GLOBAL_KEY,JSON.stringify(all)); } catch (_) {}
  }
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
  // Viewers can still explicitly choose any source. Stellar is the website
  // default for signed-in users; anonymous viewers keep the guest sources.
  // Zorvi's main website domains use CineSrc as the primary default for films/shows.
  // Explicit viewer preferences and confirmed playback failures still override this.
  const CINESRC_PRIMARY = ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  const DEFAULT_WEBSITE_PROVIDER = CINESRC_PRIMARY ? 'cinesrc' : 'stellar';
  const WEBSITE_PREFERENCE_KEY = 'zorvi:preferred-server:v1';
  function mobileCineSrcDefault(){return CINESRC_PRIMARY&&mobileLandscapeRequested();}
  const STELLAR_ORIGIN = 'https://stellar.rip';
  function userPreferredProvider() {
    try {
      const provider = localStorage.getItem(WEBSITE_PREFERENCE_KEY);
      return PROVIDERS.some(item => item.id === provider) ? provider : null;
    } catch (_) { return null; }
  }
  function storeUserPreferredProvider(provider) {
    if (!PROVIDERS.some(item => item.id === provider)) return;
    try { localStorage.setItem(WEBSITE_PREFERENCE_KEY, provider); } catch (_) {}
  }
  function recentlyFailed(source) {
    const state = readSourceMemory()[key()]?.[source.provider] || {};
    const failure = Number(state.failureAt) || 0;
    const success = Number(state.successAt) || 0;
    return failure > success && Date.now() - failure < SOURCE_FAILURE_COOLDOWN_MS;
  }
  function smartSourceOrder(sources, preferredProvider) {
    const states = readSourceMemory()[key()] || {};
    const now = Date.now();
    let global = {};
    try { global = JSON.parse(localStorage.getItem(SOURCE_GLOBAL_KEY) || '{}') || {}; } catch (_) {}
    const scored = sources.map((source, index) => {
      const state = states[source.provider] || {};
      const success = Number(state.successAt) || 0;
      const failure = Number(state.failureAt) || 0;
      const cooling = failure > success && now - failure < SOURCE_FAILURE_COOLDOWN_MS;
      const verified = success > failure && now - success < SOURCE_SUCCESS_MAX_AGE_MS;
      // Explicit episode carryover is only a tie-breaker, below proven per-title success.
      const g = global[source.provider] || {};
      const globalEvidence = Math.min(5, Number(g.success) || 0) - Math.min(5, Number(g.failure) || 0);
      const score = (cooling ? -1000 : 0) + (verified ? 100 : 0) +
        (!cooling && source.provider === preferredProvider ? 10 : 0) + globalEvidence +
        ((AUTO_PLAYBACK_PREVIEW||WEBSITE_RELIABILITY) ? Math.max(-20,Math.min(20,Number(healthScores[source.provider])||0)) : 0) - index / 100;
      return { source, score };
    });
    return scored.sort((a, b) => b.score - a.score).map(item => item.source);
  }
  // Staging: distinguish explicit failure, observed playback and unknown iframe state.
  // Never infer that a cross-origin player failed solely from its silence.
  const RECOVERY_START_GRACE_MS=8000,RECOVERY_PLAYING_GRACE_MS=20000,RECOVERY_STARTUP_MS=45000;
  let recoveryErrorTimer=null;
  function clearRecoveryError(){if(recoveryErrorTimer!==null)clearTimeout(recoveryErrorTimer);recoveryErrorTimer=null;if(activeAttempt)activeAttempt.pendingFailure=null;}
  function currentAttemptMatches(attempt,source,media){return Boolean(overlay&&attempt&&activeAttempt===attempt&&!attempt.stopped&&!attempt.failed&&currentSource===source&&media?.isConnected&&overlay.querySelector('.zpv-screen video,.zpv-screen iframe')===media);}
  function recoveryNetworkReady(){return document.visibilityState!=='hidden'&&navigator.onLine!==false;}
  function queueRecoveryFailure(source,media,reason){
    if(!AUTO_PLAYBACK_PREVIEW){autoRecoverFailedSource(reason);return;}
    const attempt=activeAttempt;
    if(!currentAttemptMatches(attempt,source,media)||source.demo||attempt.pendingFailure)return;
    attempt.pendingFailure=reason;
    const wait=attempt.confirmed?RECOVERY_PLAYING_GRACE_MS:RECOVERY_START_GRACE_MS;
    function check(){
      recoveryErrorTimer=null;
      if(!currentAttemptMatches(attempt,source,media)||!attempt.pendingFailure)return;
      if(!recoveryNetworkReady()){recoveryErrorTimer=setTimeout(check,5000);return;}
      const failure=attempt.pendingFailure;
      attempt.pendingFailure=null;
      if(failure==='Video startup stalled.'&&(media.paused||media.readyState>=2||media.networkState!==2||attempt.autoplayBlocked)){if(!attempt.confirmed)showSlowStartupHelp(source,media,attempt);return;}
      autoRecoverFailedSource(failure,false,true);
    }
    recoveryErrorTimer=setTimeout(check,wait);
  }
  function observeRecoveryProgress(source,media,position){
    if(!AUTO_PLAYBACK_PREVIEW||!currentAttemptMatches(activeAttempt,source,media)||!Number.isFinite(position)||position<0)return;
    const previous=activeAttempt.lastPosition,now=performance.now(),elapsed=activeAttempt.lastProgressAt===null?0:Math.max(0,(now-activeAttempt.lastProgressAt)/1000);activeAttempt.lastPosition=position;activeAttempt.lastProgressAt=now;
    if(previous!==null&&position>previous+.15&&position-previous<15&&(!activeAttempt.confirmed||activeAttempt.pendingFailure)){clearRecoveryError();markSourceStarted(source);}
    if(!source.demo&&activeAttempt.confirmed&&!activeAttempt.sharedEvidenceSent&&previous!==null&&position>previous&&position-previous<=Math.max(1.25,Math.min(4,elapsed*1.5))&&elapsed>0){activeAttempt.progressEvidence+=Math.min(position-previous,elapsed);if(activeAttempt.progressEvidence>=10&&performance.now()-activeAttempt.since>=10000){activeAttempt.sharedEvidenceSent=true;telemetry('verified_progress',source);}}
  }
  function autoRecoverFailedSource(reason, viewerReported=false, verifiedFailure=false) {
    if (!overlay || !currentSource) return;
    const failed = currentSource;
    if(AUTO_PLAYBACK_PREVIEW && (activeAttempt?.failed||activeAttempt?.stopped||(!viewerReported&&!verifiedFailure)))return;
    rememberSource(failed, false);
    automaticRecoveryTried.add(failed.provider);
    recordPlaybackFailure(failed, viewerReported?'reported_failure':'provider_error');
    rememberGlobalOutcome(failed, false);
    const options = smartSourceOrder(configuredForCurrent().filter(item =>
      !item.demo && !premiumLocked(item) && !automaticRecoveryTried.has(item.provider)),AUTO_PLAYBACK_PREVIEW?DEFAULT_WEBSITE_PROVIDER:undefined);
    if (!options.length || (AUTO_PLAYBACK_PREVIEW && activeAttempt?.confirmed&&!verifiedFailure&&!viewerReported)) {
      showSourceUnavailable();
      return;
    }
    const next = options[0];
    automaticRecoveryTried.add(next.provider);
    telemetry('switch', failed);
    status(AUTO_PLAYBACK_PREVIEW?'Preparing playback…':`${reason || 'Source failed.'} Switching to ${next.name || next.provider}…`);
    play(next, false);
  }
  function cancelIframeHelpTimer() {} // Retained for compatibility with older calls.
  function hideUnconfirmedHelp() { overlay?.querySelector('.zpv-auto-help')?.remove(); overlay?.querySelector('.zpv-finder-strip')?.remove(); }
  function sourceFinderNext(reason) {
    if (!overlay) return;
    const options = smartSourceOrder(configuredForCurrent().filter(item => !item.demo && !premiumLocked(item) && !sourceFinderTried.has(item.provider)));
    const next = options[0];
    if (!next) {
      sourceFinderActive = false;
      showSourceFinderExhausted();
      return;
    }
    sourceFinderActive = true;
    sourceFinderTried.add(next.provider);
    if (currentSource) telemetry('switch', currentSource);
    play(next, false);
    status(`${reason || 'Checking another configured source.'} ${next.name || next.provider} selected.`);
  }
  function startSourceFinder() {
    if (!overlay) return;
    if(AUTO_PLAYBACK_PREVIEW&&currentSource){clearRecoveryError();autoRecoverFailedSource('Viewer requested another source.',true);return;}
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
  // A report started from the player carries the exact TMDB identity and episode,
  // allowing staff to repair the affected title without guessing which item it is.
  function reportPlaybackIssue() {
    const match=/^(movie|tv)-([1-9]\d{0,9})$/.exec(mediaId||'');
    const params=new URLSearchParams({type:'playback'});
    if(match){
      params.set('media_type',match[1]);params.set('media_id',match[2]);
      params.set('season',String(match[1]==='tv'?season:0));
      params.set('episode',String(match[1]==='tv'?episode:0));
    }
    params.set('title',('Playback issue: '+mediaTitle).slice(0,160));
    params.set('media_title',mediaTitle.slice(0,180));
    if(currentSource?.provider && PROVIDERS.some(p=>p.id===currentSource.provider))
      params.set('provider',currentSource.provider);
    window.open('/report-issue?'+params.toString(),'_blank','noopener,noreferrer');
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
    actions.append(button('↻ Retry', () => retryCurrentSource()));
    actions.append(find);
    if (!sourceFinderActive) actions.append(button('Not playing', () => {
      if (currentSource !== source) return;
      recordPlaybackFailure(source, 'reported_failure');
      rememberSource(source, false);
      rememberGlobalOutcome(source, false);
      status('Thanks for reporting. Trying the next available source.');
      startSourceFinder();
    }));
    if (!tvPlayback) actions.append(button('Report this title',reportPlaybackIssue));
    if (sourceFinderActive) actions.append(button('This one works', () => {
      sourceFinderActive = false;
      markSourceStarted(source, true);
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
    if(AUTO_PLAYBACK_PREVIEW||CINEMA_LAYOUT_PREVIEW)return;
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
  function markSourceStarted(source, manuallyConfirmed = false) {
    const alternate=overlay?.querySelector('.zpv-recovery-next');
    if(alternate)alternate.remove();
    if(AUTO_PLAYBACK_PREVIEW&&currentSource===source&&activeAttempt&&!activeAttempt.stopped){clearRecoveryError();}
    verifiedStart(source, manuallyConfirmed);
    if (activeAttempt && activeAttempt.provider === source?.provider && !activeAttempt.savedSuccess) {
      activeAttempt.savedSuccess = true;
      rememberGlobalOutcome(source, true);
    }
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
      status(tvPlayback ? 'No other remote-controllable source is available for this title.' : 'Unable to verify playback with available sources. Open Change Source to select manually or try the test clip.');
      return;
    }
    status(`${reason} Trying ${next.name || next.provider}…`);
    play(next, true);
  }
  function showSlowStartupHelp(source,media,attempt){
    if(!currentAttemptMatches(attempt,source,media)||attempt.confirmed||overlay.querySelector('.zpv-slow-start'))return;
    const panel=make('div','zpv-auto-help zpv-slow-start');panel.setAttribute('role','group');panel.setAttribute('aria-label','Playback assistance');
    const label=make('span','','Still waiting for playback? You can keep waiting or try another source.');
    const keep=button('Keep waiting',()=>{panel.remove();});
    const next=button('Try another source',()=>{if(currentAttemptMatches(attempt,source,media)&&!attempt.confirmed){clearRecoveryError();autoRecoverFailedSource('Viewer requested another source.',true);}});
    next.hidden=!configuredForCurrent().some(item=>!item.demo&&!premiumLocked(item)&&item.provider!==source.provider&&!automaticRecoveryTried.has(item.provider));
    panel.append(label,keep,next);overlay.querySelector('.zpv-screen').append(panel);
    if(tvPlayback){status('Still loading. Press Play or choose playback assistance.');panel.querySelector('button')?.focus({preventScroll:true});}
  }
  function scheduleSourceCheck(source, media) {
    if(AUTO_PLAYBACK_PREVIEW&&!source.demo){
      cancelSourceTimer();const attempt=activeAttempt;
      const check=()=>{
        autoSourceTimer=null;
        if(!currentAttemptMatches(attempt,source,media)||attempt.confirmed)return;
        if(!recoveryNetworkReady()){autoSourceTimer=setTimeout(check,5000);return;}
        // Native loading can be inspected. A paused or autoplay-blocked video is not a failure.
        if(media.tagName==='VIDEO'&&!media.paused&&!attempt.autoplayBlocked&&media.readyState<2&&media.networkState===2){
          queueRecoveryFailure(source,media,'Video startup stalled.');return;
        }
        // An iframe may be playing without emitting events, or waiting for a user gesture.
        // Offer help without interrupting an unobservable player.
        showSlowStartupHelp(source,media,attempt);
      };
      autoSourceTimer=setTimeout(check,RECOVERY_STARTUP_MS);return;
    }
    if (!tvPlayback || !autoSourceActive || source.demo) return;
    cancelSourceTimer();
    // Cross-origin iframe providers are not required to send playback events.
    // A timeout cannot prove that a movie failed. Avoid tearing down a working
    // or loading iframe and silently swapping sources on Fire TV.
    if (media.tagName === 'IFRAME') {
      autoSourceActive = false;
      status('CineSrc opened. Use Zorvi Play/Pause; playback is not yet confirmed.');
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

  .zpv-fullscreen-exit[hidden]{display:none!important}
  /* Fill the screen, not a flex layout with a separate controls row.
     Keep the original media element attached to preserve playback. */
  .zpv-frame.zpv-mobile-expanded {
    box-sizing:border-box!important; width:100%!important; height:100%!important;
    min-width:0!important; min-height:0!important; max-width:none!important; max-height:none!important;
    margin:0!important; padding:0!important; background:#000!important; border:0!important;
    border-radius:0!important; box-shadow:none!important; overflow:hidden!important;
    display:block!important; position:relative!important; transform:none!important;
  }
  .zpv-frame.zpv-mobile-expanded > .zpv-screen {
    position:absolute!important; inset:0!important; display:grid!important; place-items:center;
    width:100%!important; height:100%!important; min-width:0!important; min-height:0!important;
    max-width:none!important; max-height:none!important; aspect-ratio:auto!important;
    background:#000!important; border:0!important; border-radius:0!important;
    overflow:hidden!important; margin:0!important; padding:0!important;
    box-sizing:border-box!important;
  }
  .zpv-frame.zpv-mobile-expanded > .zpv-screen > :is(video,iframe) {
    position:absolute!important; inset:0!important; display:block!important;
    width:100%!important; height:100%!important; min-width:0!important; min-height:0!important;
    max-width:none!important; max-height:none!important; margin:0!important;
    padding:0!important; object-fit:contain!important; border:0!important;
  }
  .zpv-frame.zpv-mobile-expanded > .zpv-controls {display:none!important}
  .zpv-frame.zpv-mobile-expanded > .zpv-fullscreen-exit:not([hidden]) {
    position:absolute!important; z-index:30; top:max(8px,env(safe-area-inset-top));
    right:max(8px,env(safe-area-inset-right)); bottom:auto; left:auto;
    display:grid!important; place-items:center; width:44px; height:44px;
    min-height:44px; min-width:44px; padding:0!important; margin:0!important;
    border-radius:12px; font-size:23px; line-height:1; background:rgba(8,8,12,.66);
    border:1px solid rgba(255,255,255,.32); color:#fff; box-sizing:border-box;
    backdrop-filter:none; -webkit-backdrop-filter:none;
  }
  /* The shared responsive dialog rule must not constrain the cinema overlay.
     Keep the outer player viewport fitted during normal mode AND fullscreen. */
  body .zpv-overlay.zpv-mobile-fitted[role="dialog"] {
    position:fixed!important; inset:auto!important;
    top:var(--zpv-vp-top,0px)!important; left:var(--zpv-vp-left,0px)!important;
    width:var(--zpv-vp-width,100vw)!important; height:100vh!important;
    height:var(--zpv-vp-height,100dvh)!important;
    max-width:none!important; max-height:none!important;
    min-width:0!important; min-height:0!important; margin:0!important; padding:0!important;
    box-sizing:border-box!important; overflow-x:hidden!important; overflow-y:auto!important;
    overscroll-behavior:contain; background-color:#070612!important;
  }
  body .zpv-overlay.zpv-mobile-fitted[role="dialog"] > .zpv-shell {
    box-sizing:border-box; min-width:0; max-width:100%;
  }
  body .zpv-overlay.zpv-mobile-fitted[role="dialog"].zpv-mobile-viewport {
    overflow:hidden!important; background:#000!important;
  }
  .zpv-overlay.zpv-mobile-viewport {
    position:fixed!important; inset:auto!important;
    top:var(--zpv-vp-top,0px)!important; left:var(--zpv-vp-left,0px)!important;
    width:var(--zpv-vp-width,100vw)!important; height:100vh!important;
    height:var(--zpv-vp-height,100dvh)!important;
    max-width:none!important; max-height:none!important; margin:0!important; padding:0!important;
    overflow:hidden!important; background:#000!important; box-sizing:border-box!important;
  }
  .zpv-overlay.zpv-mobile-viewport > .zpv-shell,
  .zpv-overlay.zpv-mobile-viewport .zpv-theater {
    position:absolute!important; inset:0!important;
    width:100%!important; height:100%!important; max-width:none!important; max-height:none!important;
    min-width:0!important; min-height:0!important; margin:0!important; padding:0!important;
    border:0!important; box-sizing:border-box!important; transform:none!important;
  }
  .zpv-overlay.zpv-mobile-viewport :is(.zpv-ambient,.zpv-header,.zpv-heading,.zpv-episode) {display:none!important}
  .zpv-overlay.zpv-mobile-viewport::before,.zpv-overlay.zpv-mobile-viewport::after {display:none!important}

  .zpv-overlay.zpv-native-route-open{overflow:hidden;background:#08070b}
  .zpv-overlay.zpv-native-route-open .zpv-shell,.zpv-overlay.zpv-native-route-open .zpv-cinema-wake{display:none!important}
  .zpv-native-route{position:absolute;inset:0;display:flex;flex-direction:column;background:#08070b}
  .zpv-native-route-bar{display:flex;align-items:center;gap:10px;flex:0 0 auto;padding:12px clamp(12px,3vw,28px);border-bottom:1px solid #ffffff16}
  .zpv-native-route-title{min-width:0;flex:1;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .zpv-native-route-frame{display:block;flex:1;min-height:0;width:100%;border:0;background:#08070b}
  @media(max-width:660px){.zpv-native-route-bar{padding:8px;gap:6px}.zpv-native-route-title{font-size:12px}.zpv-native-route-bar .zpv-btn{font-size:11px;padding:8px}}
  /* Cinema preview: the player owns its video rectangle and native controls. */
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) {background:#090811;overflow-x:hidden;overscroll-behavior:contain}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport):before {background:linear-gradient(180deg,#100d1b,#080710 75%);opacity:.88}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport):after {display:none}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-ambient {opacity:.16;filter:blur(15px)}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport).zpv-no-ambient .zpv-ambient {opacity:0}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) > .zpv-shell {width:100%;max-width:none;min-height:100%;box-sizing:border-box;display:flex;flex-direction:column;gap:0;padding:0;margin:0;animation:zpv-cinema-arrive .22s ease-out both}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-header {display:flex;align-items:center;justify-content:flex-start;gap:16px;margin:0;padding:12px clamp(16px,3vw,40px);box-sizing:border-box;flex:none;background:#0b0913e8;border-bottom:1px solid #ffffff14;min-width:0}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-heading {min-width:0;flex:1;margin:0;gap:4px}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-kicker {display:none}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-title {font-size:clamp(17px,2vw,27px);font-weight:700;line-height:1.15;letter-spacing:-.02em;overflow-wrap:anywhere}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-episode-caption {font-size:12px;color:#bfb4d1}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-brand {font-size:12px;letter-spacing:.16em;text-shadow:none;white-space:nowrap}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-utilities {margin-left:auto;flex:none}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-theater {flex:1;display:flex;flex-direction:column;min-width:0;width:100%;max-width:none;margin:0}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-frame:not(.zpv-mobile-expanded) {flex:1;display:flex;flex-direction:column;width:100%;box-sizing:border-box;border:0;border-radius:0;box-shadow:none;background:#000;min-width:0}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-frame:not(.zpv-mobile-expanded) > .zpv-screen {width:100%;aspect-ratio:16/9;border-radius:0;background:#000;box-sizing:border-box}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-screen > :is(video,iframe) {position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-controls {position:relative;flex:none;box-sizing:border-box;background:#0d0b16;border-top:1px solid #ffffff16;gap:8px 18px;padding:9px clamp(16px,3vw,40px);border-radius:0;min-width:0}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-actions {gap:6px;min-width:0;justify-content:flex-end}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-state {flex:1 1 160px;max-width:none;color:#bdb4cb;white-space:normal;overflow-wrap:anywhere;line-height:1.4}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-btn {min-height:40px;padding:8px 12px;background:#ffffff08;border:1px solid #ffffff1c;border-radius:8px;font-weight:600;backdrop-filter:none;white-space:normal}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-btn:hover {background:#aa79e32b;border-color:#d3a1ff75}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-btn:focus-visible {outline:2px solid #e0baff;outline-offset:2px}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-source-menu {left:auto;right:0;max-width:calc(100vw - 32px)}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-episode {position:relative;flex:none;justify-content:center;gap:8px;margin:0;padding:8px 16px;box-sizing:border-box;background:#0d0b16;border-top:1px solid #ffffff12}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-picker:not([hidden]) {position:absolute;z-index:15;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);box-sizing:border-box;width:min(560px,calc(100% - 24px));max-height:min(60vh,460px);overflow-y:auto;background:#151021;border:1px solid #a486ca65;box-shadow:0 12px 45px #000a}
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-picker-list {max-height:min(42vh,330px)}
  @media(min-width:761px) and (min-height:480px){
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) > .zpv-shell {height:100%;min-height:480px}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-theater,.zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-frame:not(.zpv-mobile-expanded) {min-height:0}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-frame:not(.zpv-mobile-expanded) > .zpv-screen {flex:1 1 0;min-height:0;aspect-ratio:auto;height:auto}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-header {min-height:64px}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-controls,.zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-episode {min-height:56px}
  }
  @keyframes zpv-cinema-arrive {from{opacity:.65}to{opacity:1}}
  @media(prefers-reduced-motion:reduce){.zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-shell{animation:none!important}}
  @media(max-width:760px){
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-header {gap:10px;padding:10px 12px;flex-wrap:wrap}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-brand {display:none}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-heading {flex:1 1 130px}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-title {font-size:17px}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-episode-caption {font-size:11px}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-utilities {margin-left:0}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-header .zpv-btn {min-height:44px;padding:7px 10px;font-size:12px}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-frame:not(.zpv-mobile-expanded) > .zpv-screen {flex:none;width:100%;height:auto;aspect-ratio:16/9}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-controls {padding:12px;gap:10px}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-state {flex:1 0 100%;font-size:12px}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-actions {width:100%;justify-content:flex-start;gap:7px}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-btn {min-height:44px;font-size:12px}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-menu-anchor {position:static}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-source-menu {left:12px;right:12px;bottom:calc(100% + 6px);width:auto;max-width:none;max-height:50vh}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-episode {padding:9px 12px;justify-content:flex-start}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-picker:not([hidden]) {position:relative;bottom:auto;left:auto;transform:none;width:100%;max-width:none;max-height:55vh}
    .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-picker-list {max-height:38vh}
  }
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) .zpv-screen:fullscreen {width:100vw!important;height:100vh!important;aspect-ratio:auto!important}

  /* Reserve the chrome space so fading never resizes the active video. */
  .zpv-overlay.zpv-cinema-layout:not(.zpv-mobile-viewport) :is(.zpv-header,.zpv-controls,.zpv-episode) {transition:opacity .24s ease}
  .zpv-overlay.zpv-cinema-layout.zpv-cinema-idle:not(.zpv-mobile-viewport) :is(.zpv-header,.zpv-controls,.zpv-episode) {opacity:0;pointer-events:none}
  body.zpv-cinema-preview-open > .zlang-control {display:none!important}
  .zpv-overlay.zpv-cinema-layout .zpv-cinema-wake {display:none}
  .zpv-overlay.zpv-cinema-layout.zpv-cinema-idle:not(.zpv-mobile-viewport) > .zpv-cinema-wake {display:inline-flex;position:fixed;z-index:12;top:max(8px,env(safe-area-inset-top));right:max(12px,env(safe-area-inset-right));min-height:44px;padding:8px 12px;align-items:center;background:#100e19;color:#d4c9e2;border:1px solid #ffffff26;border-radius:8px;font-size:12px;box-shadow:none}
  @media(prefers-reduced-motion:reduce){.zpv-overlay.zpv-cinema-layout :is(.zpv-header,.zpv-controls,.zpv-episode){transition:none!important}}

  /* Only show a loader while the host screen is empty; never cover provider controls. */
  .zpv-overlay.zpv-cinema-layout .zpv-screen:empty::after{content:'';display:block;width:30px;height:30px;box-sizing:border-box;border:2px solid #ffffff24;border-top-color:#d5b6ff;border-radius:50%;animation:zpv-quiet-spin .85s linear infinite;pointer-events:none}
  @keyframes zpv-quiet-spin{to{transform:rotate(360deg)}}
  .zpv-overlay.zpv-cinema-layout .zpv-state:has(.zpv-status:empty){visibility:hidden}
  .zpv-overlay.zpv-cinema-layout .zpv-state .zpv-dot{display:none}
  @media(prefers-reduced-motion:reduce){.zpv-overlay.zpv-cinema-layout .zpv-screen:empty::after{animation:none}}

  /* Staging mobile: theme the unused space beneath the controls, never the video or fullscreen frame. */
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-frame:not(.zpv-mobile-expanded) {
    background:var(--zui-deep,#21152f);
  }
  body .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport)[role="dialog"] {
    background-color:var(--zui-deep,#21152f)!important;
  }
  /* Staging touch controls: keep the fullscreen exit and the video surface intact. */
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-header{padding:10px max(12px,env(safe-area-inset-right)) 10px max(12px,env(safe-area-inset-left));gap:8px;flex-wrap:nowrap}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-header .zpv-title{font-size:16px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-header .zpv-btn{min-height:44px;min-width:44px;flex-shrink:0}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-controls{padding:10px max(12px,env(safe-area-inset-right)) 12px max(12px,env(safe-area-inset-left));gap:8px}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-state:has(.zpv-status:empty){display:none}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%;gap:8px}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-actions > .zpv-btn,.zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-menu-anchor > .zpv-btn{width:100%;min-height:46px;min-width:0;padding:9px 8px;white-space:normal;line-height:1.2}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-menu-anchor{min-width:0;position:static}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-source-menu{position:absolute;left:10px;right:10px;bottom:calc(100% + 4px);width:auto;max-width:none;max-height:min(50vh,340px);overflow-y:auto;overscroll-behavior:contain}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-source-menu .zpv-btn,.zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-source-menu .zpv-source{min-height:44px}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-episode{display:flex;flex-wrap:wrap;gap:8px;padding:10px 12px max(12px,env(safe-area-inset-bottom))}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-episode > .zpv-btn{flex:1 1 calc(50% - 8px);min-width:0;min-height:44px}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-picker:not([hidden]){position:relative;bottom:auto;left:auto;transform:none;width:100%;max-height:45vh}
  .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-picker-item{min-height:44px}
  @media(max-height:560px) and (orientation:landscape){
    .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-actions{grid-template-columns:repeat(3,minmax(0,1fr))}
    .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-frame:not(.zpv-mobile-expanded) > .zpv-screen{height:auto;min-height:0;aspect-ratio:16/9;max-height:calc(100dvh - 58px)}
    .zpv-overlay.zpv-touch-polish:not(.zpv-mobile-viewport) .zpv-source-menu{max-height:55vh}
  }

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
    if (!source || !['mp4','webm','iframe'].includes(source.kind)) return null;
    if (typeof source.url !== 'string') return null;
    let url;
    try { url = new URL(source.url, location.origin); } catch (_) { return null; }
    if (url.username || url.password) return null;
    if (source.kind === 'iframe') {
      return url.protocol === 'https:' && TRUSTED_IFRAME_HOSTS.has(url.hostname) ? url : null;
    }
    if (url.origin === location.origin) {
      return url.pathname.startsWith('/assets/') ? url : null;
    }
    return url.protocol === 'https:' ? url : null;
  }
  // Apply editorial repair decisions stored by Zorvi staff. Provider issues are
  // scoped to the selected title/episode; no outside embeds are added.
  async function refreshSourceBlocks() {
    const ticket=++sourcePolicyTicket;
    const selected=mediaId,selectedSeason=season,selectedEpisode=episode;
    blockedProviders=new Set();
    staffDefaultProvider=null;
    healthScores={};sharedVerifiedProvider=null;
    const match=/^(movie|tv)-([1-9]\d{0,9})$/.exec(selected||'');
    if(!match)return;
    const params=new URLSearchParams({
      media_type:match[1],media_id:match[2],
      season:String(match[1]==='tv'?selectedSeason:0),
      episode:String(match[1]==='tv'?selectedEpisode:0)
    });
    if(AUTO_PLAYBACK_PREVIEW||WEBSITE_RELIABILITY)params.set('device',tvPlayback?'fire_tv':/Mobi|Android|iPhone/i.test(navigator.userAgent)?'mobile':'web');
    try{
      const data=await playerRequestDeadline(async options=>{
        const response=await fetch('/api/player/source-policy?'+params,{credentials:'same-origin',cache:'no-store',...options});
        if(!response.ok)throw Error('Source policy unavailable');
        return response.json();
      },5000);
      if(ticket!==sourcePolicyTicket||mediaId!==selected||
         season!==selectedSeason||episode!==selectedEpisode)return;
      blockedProviders=new Set(Array.isArray(data.blocked)?data.blocked.filter(p=>typeof p==='string'):[]);
      if((AUTO_PLAYBACK_PREVIEW||WEBSITE_RELIABILITY)&&data.reliability&&typeof data.reliability==='object')healthScores=data.reliability;
      if(AUTO_PLAYBACK_PREVIEW&&typeof data.verified_provider==='string'&&!blockedProviders.has(data.verified_provider))sharedVerifiedProvider=data.verified_provider;
      staffDefaultProvider=typeof data.default_provider==='string' &&
        !blockedProviders.has(data.default_provider) ? data.default_provider : null;
    }catch(_){/* A diagnostics endpoint outage must never blank a player's source menu. */}
  }
  function configuredForCurrent() {
    const media = /^(movie|tv)-([1-9]\d*)$/.exec(mediaId || '');
    if (!media) return [];
    const kind = media[1], id = Number(media[2]);
    if (!Number.isSafeInteger(id)) return [];
    const result = [];
    const manual = SOURCES_BY_TITLE[key()] || [];
    for (const source of manual) {
      if(blockedProviders.has(source.provider))continue;
      const provider = PROVIDERS.find(p => p.id === source.provider);
      if (provider && urlFor(source) && (!tvPlayback || tvPlayback.supports(source))) result.push(source);
    }
    for (const provider of PROVIDERS) {
      if (!provider.host || blockedProviders.has(provider.id)) continue;
      const url = `https://${provider.host}${provider.path(kind,id,season,episode)}`;
      const source = { provider: provider.id, name: provider.name, kind: 'iframe', url, documented: true };
      if (urlFor(source) && (!tvPlayback || tvPlayback.supports(source))) result.push(source);
    }
    return tvPlayback?.rank ? result.sort((a, b) => tvPlayback.rank(a) - tvPlayback.rank(b)) : result;
  }
  // Presentation only: suppress routine provider-selection narration in cinema preview.
  function quietCinemaStatus(message) {
    const text=String(message||'').trim();
    if(/^(Preparing playback…|Selecting a server…|Playing|Ready when playback begins|Press Play to begin\.)$/i.test(text))return '';
    return text;
  }
  function status(message) {
    if(!overlay)return;
    if(AUTO_PLAYBACK_PREVIEW||CINEMA_LAYOUT_PREVIEW){
      if(/reports playback started|Now playing configured media/i.test(message))message='Playing';
      else if(/Opening |Switching to|Trying |Retrying |Connecting to|Selecting a server|Loading configured media/i.test(message))message='Preparing playback…';
      else if(/CineSrc opened/i.test(message))message='Press Play to begin.';
      else if(CINEMA_LAYOUT_PREVIEW&&/selected\. Use the player controls to start\.$/i.test(message))message='Ready when playback begins';
      else if(/Buffering…/i.test(message))message='Buffering…';
    }
    overlay.querySelector('.zpv-status').textContent=CINEMA_LAYOUT_PREVIEW?quietCinemaStatus(message):message;
    // Recovery dialogs are handled by the idle observer; status polling must not reset inactivity.
  }
  // Iframes cannot be inspected for a provider's on-screen errors because of
  // cross-origin browser isolation. Only call this after an explicit provider
  // error or when the viewer confirms the movie is not playing.
  function showSourceUnavailable() {
    if (!overlay || !currentSource) return;
    if(AUTO_PLAYBACK_PREVIEW){
      stopMedia();const screen=overlay.querySelector('.zpv-screen');screen.replaceChildren();
      const panel=make('section','zpv-unavailable');panel.setAttribute('role','alert');
      panel.append(make('h2','','Playback interrupted'),make('p','','Please retry or report the problem.'));
      const actions=make('div','zpv-unavailable-actions');
      actions.append(button('Try again',()=>{automaticRecoveryTried=new Set();retryCurrentSource()}));
      if(!tvPlayback)actions.append(button('Report problem',reportPlaybackIssue));
      panel.append(actions);screen.append(panel);status('Playback unavailable');return;
    }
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
    const retry = button('↻ Retry this source', () => { if (currentSource === failedSource) retryCurrentSource(); else play(failedSource); });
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
    if(AUTO_PLAYBACK_PREVIEW&&activeAttempt){activeAttempt.stopped=true;clearRecoveryError();}
    themedTransportCleanup?.();themedTransportCleanup=null;
    hideUnconfirmedHelp();
    cancelSourceTimer();
    clearNextEpisodeTimers();
    currentActiveVideo = null;
    skipButton?.remove(); skipButton = null;
    if (!overlay) return;
    const video = overlay.querySelector('video');
    if (video) { const ctx=nativeProgressContext.get(video);if(ctx&&!video.ended)persistProgress(video,ctx.source,ctx.key);video.pause();video.removeAttribute('src');video.load(); }
    const iframe = overlay.querySelector('iframe');
    if (iframe) iframe.src = 'about:blank';
  }
  function progressKey(source) {
    const profile=window.ZorviViewingProfile;
    const scope=profile?.account&&profile?.id?`${profile.account}:${profile.id}`:'guest';
    return `zorvi-progress-v3:${scope}:${key()}:${source.provider}`;
  }
  function persistProgress(video, source, storageKey) {
    if (source.demo || !Number.isFinite(video.currentTime) || video.currentTime<1 || !storageKey) return;
    try { localStorage.setItem(storageKey, String(Math.floor(video.currentTime))); } catch (_) {}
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
  function retryCurrentSource() {
    const target = currentSource;
    if(AUTO_PLAYBACK_PREVIEW)automaticRecoveryTried=new Set();
    if (!target) return loadPreferredServer();
    telemetry('retry', target);
    status(`Retrying ${target.name || target.provider}…`);
    play(target, false);
  }
  function play(source, automatic = false) {
    if (!overlay) return;
    if (premiumLocked(source)) { openPremiumUnlock(); return; }
    const url = urlFor(source);
    if (!url) { status('Source rejected: invalid URL or unapproved embedded player.'); return; }
    stopMedia();
    if (!automatic) {
      triedSources = new Set();
      autoSourceActive = false;
    } else autoSourceActive = true;
    triedSources.add(source.provider);
    currentSource = source;
    newAttempt(source);
    reportPlaybackState('unconfirmed');
    toggleSourceMenu(false);
    renderServers();
    const screen = overlay.querySelector('.zpv-screen');
    screen.replaceChildren();
    if (source.kind === 'iframe') {
      const frame = make('iframe');
      frame.title = `External provider player — ${source.name || source.provider}`;
      const themedCine=overlay.dataset.playerStyle&&source.provider==='cinesrc'&&source.documented&&url.origin==='https://cinesrc.st';
      if(themedCine)url.searchParams.set('color',overlay.dataset.playerStyle==='netflix'?'#e50914':'#22bde8');
      const frameUrl = tvPlayback?.embedUrl(url) || url.href;
      // External players require their own origin and an unsandboxed iframe.
      // Stellar requires an origin referrer and encrypted-media permission.
      frame.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allowFullscreen = true;
      frame.src = frameUrl;
      if (source.provider === 'stellar') {
        frame.addEventListener('load', () => initializeStellar(frame, source));
      }
      screen.append(frame);
      if(themedCine)installThemedTransport(frame);
      if (source.provider === 'stellar') initializeStellar(frame, source);
      overlay.dispatchEvent(new Event('zorvi:embed-opened', { bubbles: true }));
      const name = source.name || PROVIDERS.find(provider => provider.id === source.provider)?.name || source.provider;
      frame.addEventListener('error', () => { if (currentSource === source&&frame.isConnected&&overlay?.querySelector('.zpv-screen iframe')===frame) queueRecoveryFailure(source,frame,'Player reported an error.'); }, { once: true });
      frame.addEventListener('load', () => {
        if (currentSource === source && frame.isConnected &&
            frame.src === frameUrl) {
          telemetry('embed_loaded', source); // Load is NOT successful playback.
          status(AUTO_PLAYBACK_PREVIEW?(activeAttempt?.confirmed?'Playing':'Ready when playback begins'):tvPlayback ? `Connecting to ${name}.` : `${name} selected. Use the player controls to start.`);
        }
      }, { once: true });
      status(AUTO_PLAYBACK_PREVIEW?'Preparing playback…':`Opening ${name}…`);
      scheduleSourceCheck(source, frame);
      scheduleIframeHelp(source, frame);
      return;
    }
    const video = make('video');
    const nativeProgressKey=progressKey(source);
    nativeProgressContext.set(video,{source,key:nativeProgressKey});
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
        const previous = Number(localStorage.getItem(nativeProgressKey));
        if (Number.isFinite(previous) && previous > 5 && previous < video.duration - 10) video.currentTime = previous;
      } catch (_) {}
    }, { once: true });
    video.addEventListener('timeupdate', () => {
      if(AUTO_PLAYBACK_PREVIEW){if(!currentAttemptMatches(activeAttempt,source,video))return;observeRecoveryProgress(source,video,video.currentTime);}
      if (Date.now() - lastProgressTime < 10000) return;
      lastProgressTime = Date.now();
      persistProgress(video, source, nativeProgressKey);
    });
    video.addEventListener('pause', () => {if(AUTO_PLAYBACK_PREVIEW&&currentAttemptMatches(activeAttempt,source,video)&&!video.error){clearRecoveryError();activeAttempt.lastPosition=null;activeAttempt.lastProgressAt=null;}persistProgress(video, source, nativeProgressKey);});
    video.addEventListener('ended', () => {
      if (!source.demo) try { localStorage.removeItem(nativeProgressKey); } catch (_) {}
      if(AUTO_PLAYBACK_PREVIEW){if(!currentAttemptMatches(activeAttempt,source,video))return;clearRecoveryError();cancelSourceTimer();}
      if (mediaId?.startsWith('tv-')) onEpisodeCompleted(source);
      else status('Playback ended.');
    });
    video.addEventListener('waiting', () => {
      if (activeAttempt && activeAttempt.provider === source.provider && !activeAttempt.buffering) {
        activeAttempt.buffering = true;
        telemetry('buffering', source);
      }
      status('Buffering… You can retry or switch to another configured source.');
    });
    video.addEventListener('playing', () => { if(AUTO_PLAYBACK_PREVIEW&&!currentAttemptMatches(activeAttempt,source,video))return;markSourceStarted(source); status(source.demo ? 'Public-domain demo clip, NOT the selected movie or episode.' : 'Now playing configured media. Progress is stored on this browser only.'); });
    video.addEventListener('error', () => {
      if(AUTO_PLAYBACK_PREVIEW){if(video.error?.code!==1)queueRecoveryFailure(source,video,'Video failed.');return;}
      if (autoSourceActive) nextSource('Video failed.');
      else autoRecoverFailedSource('Video failed.');
    });
    screen.append(video);
    currentActiveVideo = video;
    installThemedTransport(video);
    if (!source.demo) installSkipIntro(video);
    const startingAttempt=activeAttempt;video.play().catch(error => {if(AUTO_PLAYBACK_PREVIEW&&activeAttempt===startingAttempt&&error?.name==='NotAllowedError')startingAttempt.autoplayBlocked=true;});
    status(source.demo ? 'This is a CC0 demo video, NOT the selected title.' : 'Loading configured media source…');
    video.focus();
    scheduleSourceCheck(source, video);
  }
  // Avoid the toolbar's transformed/clipped ancestors and keep the
  // source list wholly inside the visible viewport at every zoom and window size.
  const fittedSourceMenu=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&!tvPlayback;
  let sourceMenuCleanup=null;
  function sourceMenuBounds(anchor,viewport,preferredWidth=330,preferredHeight=390){
    const gutter=12,gap=8;
    const left=viewport.left+gutter,top=viewport.top+gutter;
    const right=Math.max(left,viewport.left+viewport.width-gutter);
    const bottom=Math.max(top,viewport.top+viewport.height-gutter);
    const width=Math.min(preferredWidth,right-left);
    const x=Math.min(Math.max(anchor.left,left),right-width);
    const above=Math.max(0,Math.min(bottom,anchor.top-gap)-top);
    const below=Math.max(0,bottom-Math.max(top,anchor.bottom+gap));
    const useAbove=above>=Math.min(preferredHeight,160)||above>=below;
    const room=useAbove?above:below;
    const height=Math.min(preferredHeight,room>=120?room:bottom-top);
    const y=room>=120?(useAbove?Math.min(bottom,anchor.top-gap)-height:Math.max(top,anchor.bottom+gap)):bottom-height;
    return {left:x,top:Math.max(top,Math.min(y,bottom-height)),width,height};
  }
  function stopSourceMenuFit(){
    if(sourceMenuCleanup){sourceMenuCleanup();sourceMenuCleanup=null;}
  }
  function fitSourceMenu(menu,trigger){
    stopSourceMenuFit();
    const root=overlay,home=menu.parentNode,vv=window.visualViewport;
    if(!root||!home)return;
    const apply=()=>{
      if(overlay!==root||menu.hidden)return;
      const fullscreen=document.fullscreenElement||document.webkitFullscreenElement;
      const host=fullscreen&&root.contains(fullscreen)&&fullscreen.contains(trigger)?fullscreen:root;
      if(menu.parentNode!==host)host.append(menu);
      const viewport={left:vv?.offsetLeft||0,top:vv?.offsetTop||0,width:vv?.width||window.innerWidth,height:vv?.height||window.innerHeight};
      const bounds=sourceMenuBounds(trigger.getBoundingClientRect(),viewport);
      const set=(k,v)=>menu.style.setProperty(k,v,'important');
      set('position','fixed');set('inset','auto');set('left',bounds.left+'px');set('top',bounds.top+'px');
      set('width',bounds.width+'px');set('max-width',bounds.width+'px');set('max-height',bounds.height+'px');
      set('box-sizing','border-box');set('transform','none');set('margin','0');set('overflow-x','hidden');set('overflow-y','auto');set('z-index','60');
      set('overscroll-behavior','contain');
    };
    window.addEventListener('resize',apply);vv?.addEventListener('resize',apply);vv?.addEventListener('scroll',apply);
    root.addEventListener('scroll',apply,true);document.addEventListener('fullscreenchange',apply);document.addEventListener('webkitfullscreenchange',apply);
    sourceMenuCleanup=()=>{
      window.removeEventListener('resize',apply);vv?.removeEventListener('resize',apply);vv?.removeEventListener('scroll',apply);
      root.removeEventListener('scroll',apply,true);document.removeEventListener('fullscreenchange',apply);document.removeEventListener('webkitfullscreenchange',apply);
      if(home.isConnected&&menu.parentNode!==home)home.append(menu);
      for(const k of ['position','inset','left','top','width','max-width','max-height','box-sizing','transform','margin','overflow-x','overflow-y','z-index','overscroll-behavior'])menu.style.removeProperty(k);
    };
    apply();
  }
  function toggleSourceMenu(force) {
    const menu = overlay?.querySelector('#zpv-source-menu');
    const button = overlay?.querySelector('#zpv-change');
    if (!menu || !button) return;
    const open = typeof force === 'boolean' ? force : menu.hidden;
    menu.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if(fittedSourceMenu){if(open)fitSourceMenu(menu,button);else stopSourceMenuFit();}
    if (open) (menu.querySelector('[aria-pressed=true]') || menu.querySelector('button'))?.focus(fittedSourceMenu?{preventScroll:true}:undefined);
  }

  function renderServers() {
    const host = overlay?.querySelector('#zpv-source-menu');
    if (!host) return;
    host.replaceChildren();
    if(AUTO_PLAYBACK_PREVIEW&&!tvPlayback&&currentSource&&!activeAttempt?.confirmed){
      const alternate=button('Try another source',()=>{
        if(!overlay||!currentSource||activeAttempt?.confirmed)return;
        autoRecoverFailedSource('Viewer requested another source.',true);
      });
      alternate.classList.add('zpv-source','zpv-recovery-next');
      alternate.setAttribute('aria-label','Try another source because this one is not playing');
      host.append(alternate);
    }
    const sources = configuredForCurrent();
    // Keep CineSrc at the top of the website's available source menu.
    // This changes only presentation, not user/server authentication.
    if (!tvPlayback) {
      const shownDefault = staffDefaultProvider || (CINESRC_PRIMARY ? 'cinesrc' : null);
      if(shownDefault) sources.sort((left,right) =>
        Number(right.provider===shownDefault)-Number(left.provider===shownDefault));
    }
    for (const group of GROUPS) {
      const choices = sources.filter(source => PROVIDERS.find(provider => provider.id === source.provider)?.group === group);
      // Never offer a demo video as a TV movie/episode server.
      if (!tvPlayback && group === 'Beta / Testing') choices.push(DEMO);
      if (!choices.length) continue;
      host.append(make('div', 'zpv-source-heading', group === 'Premium' && !tvPlayback && !premiumSignedIn ? 'Sign in to unlock' : group));
      for (const source of choices) {
        const name = source.demo ? 'Demo video' : source.name || PROVIDERS.find(provider => provider.id === source.provider)?.name || source.provider;
        const option = make('button', 'zpv-source', name);
        option.type = 'button';
        option.dataset.provider = source.provider;
        if (staffDefaultProvider && source.provider === staffDefaultProvider && !premiumLocked(source)) {
          option.append(make('small', '', '✦ Staff-selected default'));
        } else if (!staffDefaultProvider && CINESRC_PRIMARY && !tvPlayback && source.provider === 'cinesrc' &&
          (mobileCineSrcDefault() || !userPreferredProvider()) && !recentlyFailed(source) && !premiumLocked(source)) {
          option.append(make('small', '', '✦ Default'));
        }
        const evidence = readSourceMemory()[key()]?.[source.provider] || {};
        const confirmedAt = Number(evidence.successAt) || 0;
        const failedAt = Number(evidence.failureAt) || 0;
        if (confirmedAt > failedAt && Date.now() - confirmedAt < SOURCE_SUCCESS_MAX_AGE_MS) {
          option.append(make('small','','✓ Worked for this title'));
        } else if (recentlyFailed(source)) {
          option.append(make('small','','⚠ Recently failed'));
        }
        option.setAttribute('aria-pressed', String(currentSource?.provider === source.provider && currentSource?.url === source.url));
        if (premiumLocked(source)) {
          option.classList.add('zpv-source-locked');
          option.setAttribute('aria-disabled', 'true');
          option.setAttribute('aria-label', `${name} — Premium, free sign-in required`);
          option.append(make('small', '', '🔒 FREE ACCOUNT'));
          option.addEventListener('click', openPremiumUnlock);
        } else option.addEventListener('click', () => {
          if (!source.demo) {
            if (tvPlayback) tvPlayback.setPreferredProvider?.(source.provider);
            else storeUserPreferredProvider(source.provider);
          }
          if (currentSource && currentSource.provider !== source.provider) telemetry('switch', currentSource);
          if(AUTO_PLAYBACK_PREVIEW)automaticRecoveryTried=new Set();
          play(source);
        });
        host.append(option);
      }
    }
  }

  function initialSource(preferredProvider) {
    const accessible = configuredForCurrent().filter(item => !premiumLocked(item));
    // A title/episode repair takes precedence over the site's generic preference.
    // If unavailable on this device or recently reported failing, fall back safely.
    const staffChoice=accessible.find(item=>item.provider===staffDefaultProvider);
    if(staffChoice && !recentlyFailed(staffChoice))return staffChoice;
    // Mobile movie/episode starts prefer the configured default over learned rankings.
    // Respect staff repairs, access controls, source blocks and recent explicit failures.
    if(mobileCineSrcDefault()){
      const mobileDefault=accessible.find(item=>item.provider===DEFAULT_WEBSITE_PROVIDER&&!item.demo&&!recentlyFailed(item));
      if(mobileDefault)return mobileDefault;
    }
    if(AUTO_PLAYBACK_PREVIEW){const shared=accessible.find(item=>item.provider===sharedVerifiedProvider&&!item.demo&&!recentlyFailed(item));if(shared)return shared;return smartSourceOrder(accessible,preferredProvider||DEFAULT_WEBSITE_PROVIDER)[0];}
    const tvPreference = tvPlayback?.preferredProvider?.();
    const effectivePreference = tvPlayback
      ? (tvPreference || 'cinesrc')
      : (preferredProvider || userPreferredProvider() || DEFAULT_WEBSITE_PROVIDER);
    // Manual choices win unless their own provider explicitly failed recently.
    // Otherwise reuse sources confirmed for THIS title before the website default.
    const preferred = accessible.find(item => item.provider === effectivePreference);
    if (tvPlayback && preferred) return preferred; // CineSrc only: remote commands.
    const explicit = preferredProvider || userPreferredProvider();
    if (explicit && preferred && !recentlyFailed(preferred)) return preferred;
    // Historical reliability scores can otherwise promote other providers above
    // the site's default. A fresh viewer should get CineSrc first whenever
    // it is accessible and has not been reported failing for this title.
    if (CINESRC_PRIMARY && !explicit && preferred && !recentlyFailed(preferred) && (!WEBSITE_RELIABILITY||Number(healthScores[preferred.provider]||0)>-10||!accessible.some(item=>!recentlyFailed(item)&&Number(healthScores[item.provider]||0)>=5))) {
      return preferred;
    }
    return smartSourceOrder(accessible, effectivePreference)[0];
  }
  // Staging-only routing for the first-party player. It never resolves third-party iframe media.
  async function findNativeRoute(requested,requestedSeason,requestedEpisode){
    if(!NATIVE_ROUTING_PREVIEW)return null;
    const match=/^(movie|tv)-([1-9]\d{0,9})$/.exec(requested||'');
    if(!match)return null;
    const type=match[1],id=match[2];
    const path=type==='movie'?'/embed/movie/'+id:'/embed/tv/'+id+'/'+requestedSeason+'/'+requestedEpisode;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),1800);
    try{
      const params=new URLSearchParams({type,id,season:String(requestedSeason),episode:String(requestedEpisode)});
      const response=await fetch('/api/player/native-route?'+params,{credentials:'same-origin',cache:'no-store',signal:controller.signal});
      if(!response.ok)return null;
      const data=await response.json();
      return data.configured===true&&data.path===path?path:null;
    }catch{return null;}finally{clearTimeout(timer);}
  }
  function showNativeCinema(path,opening){
    if(!NATIVE_ROUTING_PREVIEW||overlay!==opening||!path||currentSource||blockedProviders.has('zorvi-native')||(staffDefaultProvider&&staffDefaultProvider!=='zorvi-native'))return false;
    const shell=opening.querySelector('.zpv-shell');
    if(!shell)return false;
    const layer=make('div','zpv-native-route');
    const bar=make('div','zpv-native-route-bar');
    const back=make('button','zpv-btn','← Back');back.type='button';
    back.setAttribute('aria-label','Return to title details');back.addEventListener('click',close);
    const title=make('span','zpv-native-route-title',mediaTitle);
    const alternate=make('button','zpv-btn','Other playback options');alternate.type='button';
    const frame=make('iframe','zpv-native-route-frame');
    frame.title='Zorvi Native Cinema';frame.allow='autoplay; fullscreen; picture-in-picture';frame.allowFullscreen=true;
    frame.src=path+'?embedded=1';
    alternate.addEventListener('click',()=>{
      if(overlay!==opening)return;
      frame.src='about:blank';layer.remove();shell.hidden=false;
      opening.classList.remove('zpv-native-route-open');
      opening.querySelector('.zpv-btn')?.focus({preventScroll:true});
      loadPreferredServer();
    });
    bar.append(back,title,alternate);layer.append(bar,frame);
    shell.hidden=true;opening.classList.add('zpv-native-route-open');opening.append(layer);
    back.focus({preventScroll:true});return true;
  }
  function loadPreferredServer(preferredProvider) {
    const source = initialSource(preferredProvider);
    if (source) {
      if (tvPlayback) { triedSources = new Set(); autoSourceActive = true; }
      play(source, Boolean(tvPlayback));
      return;
    }
    renderServers();
    prompt(AUTO_PLAYBACK_PREVIEW?'Playback unavailable':'Choose a streaming server',AUTO_PLAYBACK_PREVIEW?'Please try again later or report a playback problem.':'No stream is configured for this title.');
    status(AUTO_PLAYBACK_PREVIEW?'Playback unavailable':'Waiting for source');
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
    const toggle = button(CINEMA_LAYOUT_PREVIEW?'Episodes ▾':'Seasons ▾', () => {
      if (overlay?.dataset.playerStyle ? !panel.hidden : mode === 'seasons') {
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
      return playerRequestDeadline(async options=>{
        const response=await fetch(path,options);
        if(!response.ok)throw new Error('Episode information unavailable');
        return response.json();
      },8000);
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
        if(overlay?.dataset.playerStyle&&nextMode==='episodes'){const back=button('← All seasons',()=>void render('seasons'));panel.insertBefore(back,list);}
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
              if(overlay?.dataset.playerStyle){mode='';ticket++;panel.hidden=true;toggle.setAttribute('aria-expanded','false');}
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

  function reportWatchIdentity(eventName) {
    if (!overlay || !mediaId) return;
    const matched = /^(movie|tv)-([1-9]\d{0,9})$/.exec(mediaId);
    if (!matched) return;
    document.dispatchEvent(new CustomEvent(eventName, { detail: {
      media_type: matched[1], media_id: Number(matched[2]),
      season_number: matched[1] === 'tv' ? season : 0,
      episode_number: matched[1] === 'tv' ? episode : 0,
      title: mediaTitle
    }}));
  }

  function reportPlaybackState(state) {
    if (!overlay) return;
    cinemaIdle?.setPlayback(state);
    // A test clip is not evidence that the selected title is actually playing.
    if (currentSource?.demo && state === 'playing') return;
    document.dispatchEvent(new CustomEvent('zorvi:watch-playback-state', {detail:{state}}));
  }

  let availabilityEpisodeTicket=0;
  async function switchEpisode(nextSeason, nextEpisode, preferredProvider = currentSource?.provider) {
    const newSeason = episodeNumber(nextSeason);
    const newEpisode = episodeNumber(nextEpisode);
    const sameEpisode = newSeason === season && newEpisode === episode;
    if (sameEpisode && currentSource) return;
    if(WEBSITE_RELIABILITY&&typeof window.zorviCheckTitleAvailability==='function'){
      const ticket=++availabilityEpisodeTicket,opening=overlay,requested=mediaId;
      const availability=await window.zorviCheckTitleAvailability(requested,newSeason,newEpisode);
      if(ticket!==availabilityEpisodeTicket||overlay!==opening||mediaId!==requested||!overlay)return;
      if(availability?.status==='coming_soon'){
        status('This episode is coming soon.');
        return;
      }
    }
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
    reportWatchIdentity('zorvi:watch-page-changed');
    reportPlaybackState('unconfirmed');
    const requestedKey=key();
    void refreshSourceBlocks().then(()=>{
      if(overlay&&key()===requestedKey&&!currentSource)loadPreferredServer(preferredProvider);
    });
    syncEpisodePicker?.();
  }

  function close() {
    if (!overlay) return;
    stopSourceMenuFit();
    cinemaIdle?.dispose();cinemaIdle=null;
    if(cinemaFullscreenSession?.target===overlay)releaseCinemaFullscreen();
    document.body.classList.remove('zpv-cinema-preview-open','zpv-themed-open');
    mobileFullscreen?.dispose();mobileFullscreen=null;
    sourcePolicyTicket++;
    blockedProviders=new Set();staffDefaultProvider=null;
    document.dispatchEvent(new Event('zorvi:watch-page-closed'));
    stopMedia();
    overlay.remove();
    overlay = null;
    syncEpisodePicker = null;
    currentSource = null;
    activeAttempt = null;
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

  // Fullscreen never replaces or reloads the playing iframe/video. If the browser
  // cannot fullscreen a container (e.g. some iPhone browsers), expand in-page.
  function createMobileFullscreen(root,frame,control,exit,doc=document,win=window){
    let mode='',revision=0,timer=null,disposed=false,scrollTop=0;
    const viewport=win.visualViewport;
    const nativeElement=()=>doc.fullscreenElement||doc.webkitFullscreenElement||null;
    const nativeExit=()=>doc.exitFullscreen||doc.webkitExitFullscreen;
    const syncViewport=()=>{
      if(disposed)return;
      root.style.setProperty('--zpv-vp-height',Math.round(viewport?.height||win.innerHeight)+'px');
      root.style.setProperty('--zpv-vp-width',Math.round(viewport?.width||win.innerWidth)+'px');
      root.style.setProperty('--zpv-vp-top',Math.round(viewport?.offsetTop||0)+'px');
      root.style.setProperty('--zpv-vp-left',Math.round(viewport?.offsetLeft||0)+'px');
    };
    const clearTimer=()=>{if(timer!==null){win.clearTimeout(timer);timer=null;}};
    const clearViewport=()=>{for(const key of ['height','width','top','left'])root.style.removeProperty('--zpv-vp-'+key);};
    function render(next){
      if(disposed)return;
      mode=next;
      root.classList.toggle('zpv-mobile-viewport',mode==='viewport');
      frame.classList.toggle('zpv-mobile-expanded',mode==='viewport'||mode==='native');
      exit.hidden=mode!=='viewport'&&mode!=='native';
      control.setAttribute('aria-pressed',String(Boolean(mode)));
      syncViewport();
    }
    function restore(){
      clearTimer();revision++;render('');
      syncViewport();
      root.scrollTop=scrollTop;root.scrollLeft=0;
      if(control.isConnected)control.focus({preventScroll:true});
      root.scrollLeft=0;
    }
    function changed(){
      if(disposed)return;
      if(nativeElement()===frame){clearTimer();render('native');}
      else if(mode==='native')restore();
    }
    function fallback(ticket){
      if(disposed||ticket!==revision||mode!=='pending')return;
      clearTimer();render('viewport');
    }
    function enter(){
      if(disposed||mode)return;
      scrollTop=root.scrollTop;const ticket=++revision;render('pending');
      const request=frame.requestFullscreen||frame.webkitRequestFullscreen||frame.webkitRequestFullScreen;
      if(typeof request!=='function'){fallback(ticket);return;}
      try{
        const result=request.call(frame);
        if(nativeElement()===frame){changed();return;}
        if(result&&typeof result.then==='function'){
          result.then(()=>{if(disposed||ticket!==revision)return;if(nativeElement()===frame)changed();else fallback(ticket);},()=>fallback(ticket));
        }else timer=win.setTimeout(()=>{if(nativeElement()===frame)changed();else fallback(ticket);},450);
      }catch{fallback(ticket);}
    }
    function leave(){
      if(!mode||disposed)return false;
      if(nativeElement()===frame){
        const closeNative=nativeExit();
        if(typeof closeNative==='function'){try{const result=closeNative.call(doc);if(result&&typeof result.catch==='function')result.catch(()=>{});}catch{}}
        if(nativeElement()===frame)return true;
      }
      restore();return true;
    }
    const toggle=()=>{if(mode)leave();else enter();};
    doc.addEventListener('fullscreenchange',changed);doc.addEventListener('webkitfullscreenchange',changed);
    viewport?.addEventListener('resize',syncViewport);viewport?.addEventListener('scroll',syncViewport);
    win.addEventListener('resize',syncViewport);
    root.classList.add('zpv-mobile-fitted');syncViewport();
    return {toggle,leave,active:()=>Boolean(mode),dispose(){
      if(disposed)return;clearTimer();revision++;
      if(nativeElement()===frame){try{const result=nativeExit()?.call(doc);result?.catch?.(()=>{});}catch{}}
      render('');disposed=true;root.classList.remove('zpv-mobile-fitted');clearViewport();
      doc.removeEventListener('fullscreenchange',changed);doc.removeEventListener('webkitfullscreenchange',changed);
      viewport?.removeEventListener('resize',syncViewport);viewport?.removeEventListener('scroll',syncViewport);
      win.removeEventListener('resize',syncViewport);
    }};
  }

  // Only Zorvi chrome is hidden. No iframe interaction or playback commands.
  function createCinemaIdle(root,wake,back,doc=document,clock=window){
    const idleClass='zpv-cinema-idle';
    const blocked='.zpv-source-menu:not([hidden]),.zpv-picker:not([hidden]),.zpv-premium-unlock,.zpv-unavailable,.zpv-finder-strip:not([hidden]),.zpv-auto-help:not([hidden]),.zpv-binge,.zpv-mobile-extra-actions:not([hidden])';
    let timer=null,disposed=false,keyboard=false,lastPlayback='';
    function clear(){if(timer!==null){clock.clearTimeout(timer);timer=null;}}
    function protectedUI(){
      return root.classList.contains('zpv-mobile-viewport')||Boolean(root.querySelector(blocked))||
        (keyboard&&Boolean(doc.activeElement?.closest?.('.zpv-header,.zpv-controls,.zpv-episode')));
    }
    function schedule(){
      clear();if(disposed)return;
      timer=clock.setTimeout(()=>{
        timer=null;if(disposed)return;
        if(protectedUI()){root.classList.remove(idleClass);schedule();return;}
        root.classList.add(idleClass);
      },5000);
    }
    function reveal(){if(disposed)return;root.classList.remove(idleClass);schedule();}
    function pointer(event){keyboard=false;if(event.target===wake||wake.contains(event.target))return;reveal();}
    function key(event){keyboard=true;if(event.target===wake&&(event.key==='Enter'||event.key===' '))return;reveal();}
    function focus(event){if(event.target===wake)return;reveal();}
    function clickWake(event){keyboard=event.detail===0;reveal();back.focus({preventScroll:true});}
    const listeners=[['pointermove',pointer],['pointerdown',pointer],['touchstart',pointer],['keydown',key],['focusin',focus],['scroll',reveal]];
    for(const [name,handler] of listeners)root.addEventListener(name,handler,true);
    wake.addEventListener('click',clickWake);
    const observer=new MutationObserver(()=>{if(root.classList.contains(idleClass)&&protectedUI())reveal();});
    observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','aria-expanded']});
    schedule();
    return {reveal,setPlayback(state){
      // The idle clock is driven by viewer input, not repeating provider events.
      if(state===lastPlayback)return;
      lastPlayback=state;
      if(state==='unconfirmed'||state==='ended')reveal();
    },dispose(){
      disposed=true;clear();observer.disconnect();for(const [name,handler] of listeners)root.removeEventListener(name,handler,true);
      wake.removeEventListener('click',clickWake);root.classList.remove(idleClass);
    }};
  }

  // Only expose direct transport for a real, locally accessible HTML video.
  // Never infer iframe support or change provider selection.
  let themedTransportCleanup=null;
  function primeTransportIcon(control,kind,label){
  const paths={play:'<path d="M8 5v14l12-7z" fill="currentColor" stroke="none"/>',pause:'<path d="M7 5h4v14H7zm6 0h4v14h-4z" fill="currentColor" stroke="none"/>',rewind:'<path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/><text x="12" y="15.5" text-anchor="middle" font-size="8" stroke="none" fill="currentColor" font-weight="700">10</text>',forward:'<path d="M20 10a8 8 0 1 0-2 8M20 4v6h-6"/><text x="12" y="15.5" text-anchor="middle" font-size="8" stroke="none" fill="currentColor" font-weight="700">10</text>',volume:'<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',muted:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>',fullscreen:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>'};
  if(!paths[kind])return;
  if(control.dataset.primeIcon!==kind){control.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[kind]+'</svg>';control.dataset.primeIcon=kind;}
  control.setAttribute('aria-label',label);control.title=label;
}
  function installThemedTransport(media){
    const root=overlay;
    if(!root||!root.dataset.playerStyle||tvPlayback)return;
    const embedded=media.tagName==='IFRAME';
    if(embedded&&(currentSource?.provider!=='cinesrc'||!currentSource?.documented||new URL(media.src).origin!=='https://cinesrc.st'))return;
    const toolbar=root.querySelector('.zpv-controls');
    if(!toolbar)return;
    themedTransportCleanup?.();
    const bar=make('div','zpv-themed-transport');
    bar.setAttribute('role','group');bar.setAttribute('aria-label','Playback controls');
    const row=make('div','zpv-themed-controls'),timeline=make('input','zpv-themed-timeline'),clock=make('span','zpv-themed-clock');
    timeline.type='range';timeline.min='0';timeline.max='1';timeline.step='0.1';timeline.disabled=true;timeline.setAttribute('aria-label','Playback position');
    const remote={ready:false,time:0,duration:0,paused:true,muted:false,pausedKnown:false,mutedKnown:false};
    function send(command,args=[]){if(embedded&&media.isConnected&&overlay===root&&media===root.querySelector('.zpv-screen iframe'))media.contentWindow?.postMessage({type:'cinesrc:command',command,args},'https://cinesrc.st');}
    function snapshot(){return embedded?remote:{ready:true,time:media.currentTime,duration:media.duration,paused:media.paused||media.ended,muted:media.muted,pausedKnown:true,mutedKnown:true};}
    function seek(n){const s=snapshot();if(!s.ready||!Number.isFinite(s.duration)||s.duration<=0)return;const target=Math.max(0,Math.min(s.duration,n));if(embedded)send('seek',[target]);else try{media.currentTime=target;}catch{}}
    const rewind=button('↶ 10',()=>seek(snapshot().time-10));rewind.setAttribute('aria-label','Rewind 10 seconds');
    const play=button('Play',()=>{const s=snapshot();if(!s.ready||!s.pausedKnown)return;if(embedded)send(s.paused?'play':'pause');else if(s.paused)media.play().catch(()=>status('Press Play to resume.'));else media.pause();});play.classList.add('zpv-themed-play');
    const forward=button('10 ↷',()=>seek(snapshot().time+10));forward.setAttribute('aria-label','Forward 10 seconds');
    const mute=button('Mute',()=>{const s=snapshot();if(!s.ready||!s.mutedKnown)return;if(embedded)send('setMuted',[!s.muted]);else media.muted=!s.muted;});
    const format=n=>{n=Math.max(0,Math.floor(Number(n)||0));const h=Math.floor(n/3600),m=Math.floor(n/60)%60;return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(n%60).padStart(2,'0');};
    function sync(){
      const s=snapshot(),ready=s.ready&&Number.isFinite(s.duration)&&s.duration>0,current=Math.max(0,Number(s.time)||0);
      timeline.disabled=rewind.disabled=forward.disabled=!ready;
      play.disabled=!s.ready||!s.pausedKnown;mute.disabled=!s.ready||!s.mutedKnown;
      timeline.max=String(ready?s.duration:1);timeline.value=String(ready?Math.min(current,s.duration):0);
      timeline.style.setProperty('--zpv-fill',(ready?Math.min(100,100*current/s.duration):0)+'%');
      timeline.setAttribute('aria-valuetext',format(current));clock.textContent=format(current)+' / '+(ready?format(s.duration):'–:––');
      if(root.dataset.playerStyle==='prime'){
        primeTransportIcon(play,s.paused?'play':'pause',s.paused?'Play':'Pause');
        primeTransportIcon(mute,s.muted?'muted':'volume',s.muted?'Unmute':'Mute');
      }else{play.textContent=s.paused?'▶ Play':'Ⅱ Pause';play.setAttribute('aria-label',s.paused?'Play':'Pause');mute.textContent=s.muted?'Unmute':'Mute';}
      mute.setAttribute('aria-pressed',String(s.muted));
    }
    function queryState(){for(const command of ['getPaused','getMuted','getCurrentTime','getDuration'])send(command);}
    function onMessage(event){
      if(event.origin!=='https://cinesrc.st'||event.source!==media.contentWindow||overlay!==root||!media.isConnected)return;
      const d=event.data;if(!d||typeof d!=='object'||typeof d.type!=='string'||!d.type.startsWith('cinesrc:'))return;
      if(d.type==='cinesrc:ready'){remote.ready=true;queryState();}
      else if(d.type==='cinesrc:play'||d.type==='cinesrc:pause'||d.type==='cinesrc:ended'){remote.ready=true;remote.paused=d.type!=='cinesrc:play';remote.pausedKnown=true;}
      else if(d.type==='cinesrc:error'){remote.ready=false;remote.pausedKnown=false;remote.mutedKnown=false;}
      else if(d.type==='cinesrc:volumechange'&&typeof d.muted==='boolean'){remote.muted=d.muted;remote.mutedKnown=true;}
      else if(d.type==='cinesrc:response'){
        if(d.command==='getPaused'&&typeof d.result==='boolean'){remote.paused=d.result;remote.pausedKnown=true;remote.ready=true;}
        if(d.command==='getMuted'&&typeof d.result==='boolean'){remote.muted=d.result;remote.mutedKnown=true;}
        if(d.command==='getCurrentTime'&&Number.isFinite(d.result)&&d.result>=0)remote.time=d.result;
        if(d.command==='getDuration'&&Number.isFinite(d.result)&&d.result>0&&d.result<=86400)remote.duration=d.result;
      }else if(!['cinesrc:timeupdate','cinesrc:loadedmetadata','cinesrc:seeked','cinesrc:seeking'].includes(d.type))return;
      if(Number.isFinite(d.currentTime)&&d.currentTime>=0)remote.time=d.currentTime;
      if(Number.isFinite(d.duration)&&d.duration>0&&d.duration<=86400)remote.duration=d.duration;
      sync();
    }
    timeline.addEventListener('input',()=>seek(Number(timeline.value)));
    if(root.dataset.playerStyle==='prime'){primeTransportIcon(rewind,'rewind','Rewind 10 seconds');primeTransportIcon(forward,'forward','Forward 10 seconds');row.append(rewind,play,forward,mute,clock);}else row.append(play,rewind,forward,mute,clock);bar.append(timeline,row);toolbar.prepend(bar);
    const events=['loadedmetadata','durationchange','timeupdate','play','pause','ended','volumechange','emptied'];
    if(embedded){window.addEventListener('message',onMessage);media.addEventListener('load',queryState);queryState();}
    else events.forEach(name=>media.addEventListener(name,sync));
    sync();
    // Keep the provider/native controls available for captions, quality and other supported options.
    themedTransportCleanup=()=>{if(embedded){window.removeEventListener('message',onMessage);media.removeEventListener('load',queryState);}else events.forEach(name=>media.removeEventListener(name,sync));bar.remove();};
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

  let availabilityOpenTicket=0;
  // Fullscreen must be requested in the initiating click, before awaiting availability.
  // Fullscreen the document, not the video, so Zorvi's controls stay accessible.
  let cinemaFullscreenSession=null,cinemaOpening=false;
  function themedCinemaRequested(){
    const root=document.documentElement,look=root.dataset.zsiteStyle||root.dataset.zstyle;
    return ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&!tvPlayback&&!root.classList.contains('zorvi-tv')&&['netflix','prime'].includes(look);
  }
  const cinemaFullscreenElement=()=>document.fullscreenElement||document.webkitFullscreenElement||null;
  function mobileLandscapeRequested(){return ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&!tvPlayback&&!document.documentElement.classList.contains('zorvi-tv')&&(/Android|iPhone|iPod|iPad|Mobile/i.test(navigator.userAgent||'')||(navigator.maxTouchPoints>0&&matchMedia('(max-width:1024px), (max-height:600px)').matches)||matchMedia('(pointer:coarse) and (max-width:1024px), (pointer:coarse) and (max-height:600px)').matches);}
  function unlockCinemaOrientation(session){if(!session?.orientationLocked)return;session.orientationLocked=false;try{window.screen?.orientation?.unlock?.();}catch{}}
  function lockCinemaOrientation(session){
    if(!session?.mobile||session.cancelled||session.orientationRequested||cinemaFullscreenElement()!==session.target)return;
    const orientation=window.screen?.orientation;if(typeof orientation?.lock!=='function')return;
    session.orientationRequested=true;
    try{Promise.resolve(orientation.lock('landscape')).then(()=>{session.orientationLocked=true;if(session.cancelled||cinemaFullscreenSession!==session){if(!cinemaFullscreenSession?.orientationRequested)unlockCinemaOrientation(session);}},()=>{});}catch{}
  }
  function releaseCinemaFullscreen(session=cinemaFullscreenSession){
    if(!session)return;
    session.cancelled=true;
    unlockCinemaOrientation(session);
    if(cinemaFullscreenSession===session)cinemaFullscreenSession=null;
    if(cinemaFullscreenElement()===session.target){
      try{const result=(document.exitFullscreen||document.webkitExitFullscreen)?.call(document);result?.catch?.(()=>{});}catch{}
    }
  }
  function requestCinemaFullscreen(target=overlay){
    if(!target?.isConnected||cinemaFullscreenElement()||cinemaFullscreenSession)return;
    const request=target.requestFullscreen||target.webkitRequestFullscreen||target.webkitRequestFullScreen;
    if(typeof request!=='function')return;
    const session={target,owned:false,cancelled:false,mobile:mobileLandscapeRequested(),orientationRequested:false,orientationLocked:false};cinemaFullscreenSession=session;
    function settle(){session.owned=cinemaFullscreenElement()===target;if(session.cancelled){if(session.owned)releaseCinemaFullscreen(session);return;}if(!session.owned&&cinemaFullscreenSession===session)cinemaFullscreenSession=null;syncCinemaFullscreen();}
    try{const result=request.call(target);if(result&&typeof result.then==='function')result.then(settle,settle);else if(cinemaFullscreenElement()===target)settle();else setTimeout(settle,450);}catch{settle();}
  }
  function syncCinemaFullscreen(){
    const active=Boolean(cinemaFullscreenElement());
    if(cinemaFullscreenSession){const session=cinemaFullscreenSession;if(cinemaFullscreenElement()===session.target){session.owned=true;lockCinemaOrientation(session);}else if(session.owned){session.cancelled=true;unlockCinemaOrientation(session);cinemaFullscreenSession=null;}}
    const control=overlay?.querySelector('[data-cinema-fullscreen]');
    if(control){control.setAttribute('aria-pressed',String(active));control.setAttribute('aria-label',active?'Exit fullscreen':'Fullscreen');control.title=active?'Exit fullscreen':'Fullscreen';}
  }
  document.addEventListener('fullscreenchange',syncCinemaFullscreen);
  document.addEventListener('webkitfullscreenchange',syncCinemaFullscreen);
  async function openFromWatch(event){
    if(!themedCinemaRequested()&&!mobileLandscapeRequested()){void open();return;}
    if(overlay||cinemaOpening||!getCurrentId())return;
    cinemaOpening=true;
    const pending=make('div','zpv-fullscreen-pending','Opening player…');
    pending.setAttribute('role','status');
    if(mobileLandscapeRequested())pending.dataset.mobileLandscape='1';
    document.body.append(pending);
    if(event.isTrusted||navigator.userActivation?.isActive)requestCinemaFullscreen(pending);
    try{await open(pending);}finally{cinemaOpening=false;if(overlay!==pending){if(cinemaFullscreenSession?.target===pending)releaseCinemaFullscreen();pending.remove();}}
  }
  async function open(pending=null) {
    if (overlay) return;
    const requested=getCurrentId();
    if(!requested)return;
    if(WEBSITE_RELIABILITY&&typeof window.zorviCheckTitleAvailability==='function'){
      const ticket=++availabilityOpenTicket;
      const requestedSeason=requested.startsWith('tv-')&&typeof currentSeason!=='undefined'?episodeNumber(currentSeason):0;
      const requestedEpisode=requested.startsWith('tv-')&&typeof currentEpisode!=='undefined'?episodeNumber(currentEpisode):0;
      // A metadata check failure cannot prevent the player shell from opening.
      const availability=await playerRequestDeadline(()=>window.zorviCheckTitleAvailability(requested,requestedSeason,requestedEpisode),5500).catch(()=>null);
      if(ticket!==availabilityOpenTicket||overlay||getCurrentId()!==requested)return;
      if(requestedSeason&&typeof currentSeason!=='undefined'&&episodeNumber(currentSeason)!==requestedSeason)return;
      if(requestedEpisode&&typeof currentEpisode!=='undefined'&&episodeNumber(currentEpisode)!==requestedEpisode)return;
      if(availability?.status==='coming_soon'){
        if(typeof notify==='function')notify('Coming soon — this title or episode is not yet released.');
        return;
      }
    }
    mediaId = getCurrentId();
    if (!mediaId) return;
    blockedProviders=new Set();staffDefaultProvider=null;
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

    overlay = pending||make('div', 'zpv-overlay');
    if(pending){pending.className='zpv-overlay';pending.replaceChildren();}
    if(mobileLandscapeRequested()||pending?.dataset.mobileLandscape==='1')overlay.classList.add('zpv-mobile-landscape-session');
    const mobileCompact=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&overlay.classList.contains('zpv-mobile-landscape-session');if(mobileCompact)overlay.classList.add('zpv-mobile-compact-player');
    if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&!tvPlayback&&!document.documentElement.classList.contains('zorvi-tv')){const look=document.documentElement.dataset.zsiteStyle||document.documentElement.dataset.zstyle;if(['netflix','prime'].includes(look))overlay.dataset.playerStyle=look;}
    if(AUTO_PLAYBACK_PREVIEW)overlay.classList.add('zpv-auto-preview');
    if(CINEMA_LAYOUT_PREVIEW)overlay.classList.add('zpv-cinema-layout');
    if(CINEMA_LAYOUT_PREVIEW&&['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&matchMedia('(max-width:760px), (max-width:1000px) and (max-height:560px) and (pointer:coarse)').matches)overlay.classList.add('zpv-touch-polish');
    overlay.setAttribute('role', 'dialog');
    overlay.removeAttribute('aria-live');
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
    if(!overlay.dataset.playerStyle)brand.append(make('span', '', '✦'));
    const utilities = make('div', 'zpv-utilities');
    const back = button('← Back', close);
    utilities.append(back);
    if (!tvPlayback&&!overlay.dataset.playerStyle) utilities.append(button('◯ Profile', openProfile));
    header.append(brand, utilities);

    const heading = make('div', 'zpv-heading');
    heading.append(make('div', 'zpv-kicker', 'ZORVI · CINEMA MODE'), make('h1', 'zpv-title', mediaTitle));
    if (series) heading.append(make('div', 'zpv-episode-caption', `Season ${season} · Episode ${episode}`));

    const theater = make('main', 'zpv-theater');
    const frame = make('section', 'zpv-frame');
    const screen = make('div', 'zpv-screen');
    const toolbar = make('div', 'zpv-controls');
    const state = make('div', 'zpv-state');
    state.append(make('i', 'zpv-dot'), make('span', 'zpv-status', CINEMA_LAYOUT_PREVIEW?'':AUTO_PLAYBACK_PREVIEW?'Preparing playback…':'Selecting a server…'));
    if(CINEMA_LAYOUT_PREVIEW)state.setAttribute('role','status');
    const actions = make('div', 'zpv-right zpv-actions');
    const sourceAnchor = make('div', 'zpv-menu-anchor');
    const sourceButton = button(AUTO_PLAYBACK_PREVIEW?'Playback options':'⇄ Change Source', () => toggleSourceMenu());
    sourceButton.id = 'zpv-change';
    sourceButton.setAttribute('aria-expanded', 'false');
    sourceButton.setAttribute('aria-controls', 'zpv-source-menu');
    const menu = make('div', 'zpv-source-menu');
    menu.id = 'zpv-source-menu';
    menu.hidden = true;
    sourceAnchor.append(sourceButton, menu);
    const findSourceButton = button('Find working source for me', startSourceFinder);
    findSourceButton.id = 'zpv-find-source';
    if (tvPlayback) findSourceButton.hidden = configuredForCurrent().length < 2;
    if(AUTO_PLAYBACK_PREVIEW){sourceAnchor.hidden=true;findSourceButton.hidden=true;}
    actions.append(sourceAnchor);
    if(!tvPlayback)actions.append(button('Report problem',reportPlaybackIssue));
    if(AUTO_PLAYBACK_PREVIEW&&!tvPlayback)actions.append(button('Playback help',()=>{sourceAnchor.hidden=!sourceAnchor.hidden;if(!sourceAnchor.hidden)sourceButton.focus();else toggleSourceMenu(false)}));
    const retryButton=button('↻ Retry',retryCurrentSource);retryButton.id='zpv-retry';
    const fullscreenButton=button('▣ Fullscreen',()=>{
      if(overlay?.dataset.playerStyle||overlay?.classList.contains('zpv-mobile-landscape-session')){if(cinemaFullscreenElement()){try{const result=(document.exitFullscreen||document.webkitExitFullscreen)?.call(document);result?.catch?.(()=>{});}catch{}}else requestCinemaFullscreen();return;}
      if(mobileFullscreen){mobileFullscreen.toggle();return;}
      screen.requestFullscreen?.().catch(()=>status('Use the fullscreen control inside the player.'));
    });
    if(overlay.dataset.playerStyle){fullscreenButton.dataset.cinemaFullscreen='1';fullscreenButton.textContent='⛶';fullscreenButton.setAttribute('aria-label','Fullscreen');fullscreenButton.title='Fullscreen';if(overlay.dataset.playerStyle==='prime')primeTransportIcon(fullscreenButton,'fullscreen','Fullscreen');}
    actions.append(findSourceButton,retryButton,fullscreenButton);
    if(!overlay.dataset.playerStyle)actions.append(button('✧ Ambient', () => overlay?.classList.toggle('zpv-no-ambient')));
    if(mobileCompact){
      const extras=make('div','zpv-mobile-extra-actions');extras.id='zpv-mobile-extra-actions';extras.hidden=true;
      for(const item of [...actions.children])if(item!==fullscreenButton)extras.append(item);
      const more=button('⋯',()=>{const open=extras.hidden;extras.hidden=!open;more.setAttribute('aria-expanded',String(open));if(!open)toggleSourceMenu(false);});more.classList.add('zpv-mobile-more');more.setAttribute('aria-label','Playback options');more.setAttribute('aria-controls',extras.id);more.setAttribute('aria-expanded','false');
      fullscreenButton.textContent='⛶';fullscreenButton.setAttribute('aria-label','Fullscreen');fullscreenButton.classList.add('zpv-mobile-fullscreen');
      actions.append(more,extras);
    }
    toolbar.append(state, actions);
    frame.append(screen, toolbar);
    if(!overlay.dataset.playerStyle&&!overlay.classList.contains('zpv-mobile-landscape-session')&&mobileFullscreenPreview&&matchMedia('(pointer:coarse), (max-width:760px)').matches){
      const exit=button('×',()=>mobileFullscreen?.leave());
      exit.setAttribute('aria-label','Exit fullscreen');exit.title='Exit fullscreen';
      exit.classList.add('zpv-fullscreen-exit');exit.hidden=true;
      fullscreenButton.setAttribute('aria-pressed','false');
      frame.append(exit);
      mobileFullscreen=createMobileFullscreen(overlay,frame,fullscreenButton,exit);
    }
    theater.append(frame);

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
                      button('Next Episode →', async () => {if(!overlay?.dataset.playerStyle){switchEpisode(season,episode+1);return;}const root=overlay,selected=key();const next=await getNextEpisode();if(overlay===root&&key()===selected)void switchEpisode(next.season,next.episode);}),
                      autoplayButton());
      controls.append(picker);
      theater.append(controls);
    }
    if(CINEMA_LAYOUT_PREVIEW){
      back.setAttribute('aria-label','Back to title details');
      header.prepend(back);
      header.insertBefore(heading,brand);
      shell.append(header,theater);
    }else shell.append(header, heading, theater);
    overlay.append(shell);
    if(!overlay.isConnected)document.body.append(overlay);
    if(overlay.dataset.playerStyle){document.body.classList.add('zpv-themed-open');syncCinemaFullscreen();}
    if(overlay.classList.contains('zpv-mobile-landscape-session')){if(!fullscreenButton.hasAttribute('data-cinema-fullscreen'))fullscreenButton.dataset.cinemaFullscreen='1';syncCinemaFullscreen();}
    if(CINEMA_LAYOUT_PREVIEW){
      document.body.classList.add('zpv-cinema-preview-open');
      const wake=make('button','zpv-btn zpv-cinema-wake','Show controls');
      wake.type='button';wake.setAttribute('aria-label','Show cinema controls');
      if(overlay.dataset.playerStyle||mobileCompact){wake.textContent='⋯';wake.title='Show playback controls';}
      overlay.append(wake);cinemaIdle=createCinemaIdle(overlay,wake,back);
    }
    reportWatchIdentity('zorvi:watch-page-opened');
    // Native <video> events are trustworthy; external iframes must send an
    // origin-checked provider event before we report playback as confirmed.
    overlay.addEventListener('playing', event => {
      if (event.target?.tagName === 'VIDEO') reportPlaybackState('playing');
    }, true);
    overlay.addEventListener('pause', event => {
      if (event.target?.tagName === 'VIDEO') reportPlaybackState('paused');
    }, true);
    overlay.addEventListener('ended', event => {
      if (event.target?.tagName === 'VIDEO') reportPlaybackState('ended');
    }, true);
    if(!mobileCompact)back.focus();
    const opening = overlay;
    // Give direct episode links time to set their season and episode fields.
    const requestedKey=key();
    const nativeLookup=NATIVE_ROUTING_PREVIEW?findNativeRoute(mediaId,season,episode):Promise.resolve(null);
    void Promise.allSettled([checkPremiumSession(),refreshSourceBlocks(),nativeLookup]).then(results=>{
      if(overlay!==opening||key()!==requestedKey||currentSource)return;
      const path=results[2]?.status==='fulfilled'?results[2].value:null;
      if(!showNativeCinema(path,opening))loadPreferredServer();
    });
  }

  // Stellar provides an origin-bound event API, NOT a documented command API.
  // We can observe play/pause/progress/ended, but must not pretend Zorvi's TV
  // transport can seek or pause this third-party iframe remotely.
  function initializeStellar(frame, source) {
    if (source.provider !== 'stellar' || currentSource !== source ||
        !frame.isConnected || frame.contentWindow !== overlay?.querySelector('.zpv-screen iframe')?.contentWindow) return;
    try {
      frame.contentWindow.postMessage({ type: 'STELLAR_EMBED_INIT' }, STELLAR_ORIGIN);
    } catch (_) { /* Provider may be unavailable; other sources remain selectable. */ }
  }

  // Optional status updates, only if the currently loaded iframe sends them.
  window.addEventListener('message', event => {
    const nativeFrame=overlay?.querySelector('.zpv-native-route-frame');
    if(nativeFrame&&event.source===nativeFrame.contentWindow&&event.origin===location.origin&&event.data?.type==='zorvi:native-close'){close();return;}
    const iframe = overlay?.querySelector('.zpv-screen iframe');
    if (!iframe || event.source !== iframe.contentWindow || !currentSource?.documented||(AUTO_PLAYBACK_PREVIEW&&!currentAttemptMatches(activeAttempt,currentSource,iframe))) return;
    const expectedOrigin = new URL(currentSource.url).origin;
    if (event.origin !== expectedOrigin || !event.data || typeof event.data !== 'object') return;
    const data = event.data;
    if (currentSource.provider === 'stellar' && data.type === 'STELLAR_EMBED_READY') {
      initializeStellar(iframe, currentSource);
      return;
    }
    const stellarEvent = currentSource.provider === 'stellar' && data.type === 'PLAYER_EVENT'
      ? data.data?.event : '';
    const playbackEvent = ['cinesrc', 'vidcore'].includes(currentSource.provider) ? data.type
      : currentSource.provider === 'vixsrc' && data.type === 'PLAYER_EVENT' ? data.data?.event : stellarEvent;
    if (['cinesrc:play', 'vidcore:play', 'play', 'playing'].includes(playbackEvent)) {
      iframe.dataset.zorviPlayback = 'active';
      markSourceStarted(currentSource);
      reportPlaybackState('playing');
    }
    if(AUTO_PLAYBACK_PREVIEW&&['cinesrc:ended','vidcore:ended','ended'].includes(playbackEvent)){clearRecoveryError();cancelSourceTimer();}
    if(AUTO_PLAYBACK_PREVIEW&&['cinesrc:pause','vidcore:pause','pause'].includes(playbackEvent)&&activeAttempt){activeAttempt.lastPosition=null;activeAttempt.lastProgressAt=null;}
    if (['cinesrc:pause', 'cinesrc:ended', 'cinesrc:error', 'vidcore:pause', 'vidcore:ended', 'vidcore:error', 'pause', 'ended', 'error'].includes(playbackEvent)) {
      iframe.dataset.zorviPlayback = 'idle';
      reportPlaybackState(['cinesrc:pause', 'vidcore:pause', 'pause'].includes(playbackEvent) ? 'paused' :
        ['cinesrc:ended', 'vidcore:ended', 'ended'].includes(playbackEvent) ? 'ended' : 'unconfirmed');
    }
    // Forward only origin-checked provider timestamps to account progress.
    // Iframe load and guessed player positions are never interpreted as playback.
    const timeline = currentSource.provider === 'stellar' ? data.data : data;
    const eventType = currentSource.provider === 'stellar' ? stellarEvent : playbackEvent;
    if (['timeupdate','time_update','progress','cinesrc:timeupdate',
      'vidcore:timeupdate','ended','cinesrc:ended','vidcore:ended'].includes(eventType)) {
      const seconds = Number(timeline?.currentTime ?? timeline?.current_time ?? timeline?.time);
      const duration = Number(timeline?.duration);
      if (Number.isFinite(seconds) && Number.isFinite(duration) && duration > 0 &&
          duration <= 86400 && seconds >= 0 && seconds <= duration + 2) {
        if(!/ended$/.test(eventType))observeRecoveryProgress(currentSource,iframe,seconds);
        overlay?.dispatchEvent(new CustomEvent('zorvi:provider-progress', { bubbles: true,
          detail: { position_seconds: Math.min(seconds,duration),duration_seconds: duration,
            source_id:currentSource.provider,completed:/ended$/.test(eventType) } }));
      }
    }
    if (currentSource.provider === 'stellar' && data.type === 'PLAYER_EVENT') {
      if (stellarEvent === 'play') status('Stellar reports playback started.');
      if (stellarEvent === 'ended') onEpisodeCompleted(currentSource);
      // Only act on an explicit error, not a loading timeout or iframe load.
      if (stellarEvent === 'error') queueRecoveryFailure(currentSource,iframe,'Stellar reported an error.');
    }
    if (currentSource.provider === 'cinesrc') {
      if (event.data.type === 'cinesrc:play') status('CineSrc reports playback started.');
      if (event.data.type === 'cinesrc:error') {
        queueRecoveryFailure(currentSource,iframe,'CineSrc reported an error.');
      }
      if (event.data.type === 'cinesrc:ended') onEpisodeCompleted(currentSource);
    }
    if (currentSource.provider === 'vidcore') {
      if (event.data.type === 'vidcore:play') status('VidCore reports playback started.');
      if (event.data.type === 'vidcore:ended') onEpisodeCompleted(currentSource);
      if(AUTO_PLAYBACK_PREVIEW&&event.data.type==='vidcore:error')queueRecoveryFailure(currentSource,iframe,'Playback error.');
    }
    if (currentSource.provider === 'vixsrc' && event.data.type === 'PLAYER_EVENT') {
      if (event.data.data?.event === 'play') status('VixSrc reports playback started.');
      if (event.data.data?.event === 'error') {
        queueRecoveryFailure(currentSource,iframe,'Provider reported an error.');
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
    event.preventDefault(); event.stopImmediatePropagation(); void openFromWatch(event);
  }, true);
  document.addEventListener('keydown', event => {
    if (!overlay) return;
    if (event.key === 'Escape' || event.key === 'BrowserBack' || event.key === 'GoBack') {
      event.preventDefault(); event.stopImmediatePropagation();
      if(mobileFullscreen?.active()){mobileFullscreen.leave();return;}
      if (!overlay.querySelector('#zpv-source-menu')?.hidden) {
        toggleSourceMenu(false);
        overlay.querySelector('#zpv-change')?.focus();
      } else if(overlay.dataset.playerStyle&&!overlay.querySelector('#zpv-season-picker')?.hidden&&overlay.querySelector('#zpv-season-picker')) {
        overlay.querySelector('[aria-controls="zpv-season-picker"]')?.click();
        overlay.querySelector('[aria-controls="zpv-season-picker"]')?.focus();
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
