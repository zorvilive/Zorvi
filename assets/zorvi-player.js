'use strict';
/*
  ZORVI PLAYER V3.1 (NO SANDBOX) — documented third-party embed adapters, drop-in replacement for assets/zorvi-player.js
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
    { id: 'cinesrc', name: 'CineSrc', group: 'Premium', host: 'cinesrc.st',
      path: (kind,id,s,e) => kind === 'movie' ? `/embed/movie/${id}` : `/embed/tv/${id}?s=${s}&e=${e}` },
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
    { id: 'my-server', name: 'My Media Server', group: 'Premium', local: true }
  ];
  const GROUPS = ['Premium', 'More Servers', 'Beta / Testing'];

  // Optional precise markers, in seconds from the beginning of an episode/movie.
  // Example: 'tv-1399-s1-e1': 91, 'movie-155': 75.
  // Without a marker, Skip Intro uses a clearly labelled approximate 85-second jump.
  const INTRO_END_MARKERS = Object.freeze({});
  const DEFAULT_INTRO_SKIP_SECONDS = 85;
  const EPISODES_UNTIL_CHECK = 3;
  const NEXT_EPISODE_DELAY_SECONDS = 6;

  // Your own authorized MP4, WebM or licensed player streams can be added here.
  // Movie: 'movie-<TMDB_ID>'. Episode: 'tv-<TMDB_ID>-s<SEASON>-e<EPISODE>'.
  const SOURCES_BY_TITLE = {
    // 'movie-12345': [{ provider: 'my-server',kind:'mp4',url:'/assets/videos/film.mp4' }]
  };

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
  let nextEpisodeTimer = null;
  let nextEpisodeCountdown = null;
  let currentActiveVideo = null;
  let skipButton = null;

  const css = `
    .zpv-overlay{position:fixed;inset:0;z-index:2147483000;overflow:auto;background:rgba(4,3,11,.95);backdrop-filter:blur(15px);color:#f6f2ff;font-family:inherit}
    .zpv-shell{max-width:1230px;margin:0 auto;padding:24px 18px 40px}
    .zpv-head{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px}
    .zpv-brand{font-size:12px;letter-spacing:.18em;color:#c59bff;font-weight:800}
    .zpv-title{font-size:clamp(19px,3vw,31px);font-weight:800;line-height:1.12;margin:5px 0}
    .zpv-close,.zpv-btn{background:#241831;border:1px solid #735291;color:#f6f0ff;border-radius:10px;padding:10px 13px;font:inherit;font-size:13px;cursor:pointer}
    .zpv-close:hover,.zpv-close:focus-visible,.zpv-btn:hover,.zpv-btn:focus-visible{border-color:#dabaff;outline:2px solid #c6a1fa;outline-offset:2px}
    .zpv-grid{display:grid;grid-template-columns:minmax(0,1fr) 325px;gap:16px;align-items:start}
    .zpv-stage,.zpv-panel{min-width:0;background:#110b20;border:1px solid #493360;border-radius:16px;overflow:hidden}
    .zpv-screen{aspect-ratio:16/9;background:radial-gradient(ellipse at 48% 40%,#292047,#070610 74%);display:grid;place-items:center}
    .zpv-screen video,.zpv-screen iframe{display:block;width:100%;height:100%;border:0;background:#000}
    .zpv-prompt{text-align:center;max-width:420px;padding:20px;color:#b9abca;line-height:1.6;font-size:14px}
    .zpv-prompt strong{display:block;color:#f8f3ff;font-size:20px;margin-bottom:9px}
    .zpv-bottom{padding:14px 16px;border-top:1px solid #392945}
    .zpv-status{font-size:13px;color:#cec0dc;line-height:1.5}
    .zpv-actions{display:flex;gap:8px;margin-top:11px;flex-wrap:wrap}
    .zpv-panel{padding:16px}
    .zpv-panel h2{font-size:18px;margin:2px 0 6px}.zpv-subtitle{font-size:12px;color:#a99abb;line-height:1.5;margin:0 0 16px}
    .zpv-episode{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding-bottom:14px}
    .zpv-episode label{font-size:12px;color:#bfa9d7}.zpv-episode input{box-sizing:border-box;width:100%;margin-top:5px;background:#1e152a;border:1px solid #684d80;border-radius:8px;color:white;padding:9px;font:inherit}
    .zpv-episode-controls{grid-column:1/-1;display:flex;gap:8px}.zpv-episode-controls button{flex:1}
    .zpv-group{border-top:1px solid #392944;padding:12px 0 5px}.zpv-group h3{font-size:11px;letter-spacing:.13em;text-transform:uppercase;color:#d2b4fc;margin:2px 0 10px}
    .zpv-source{display:block;text-align:left;width:100%;padding:11px 12px;margin:7px 0;border:1px solid #57416a;border-radius:10px;background:#20182e;color:#f9f4ff;font:inherit;font-size:13px;cursor:pointer}
    .zpv-source small{display:block;color:#b09fbf;margin-top:4px;font-size:11px;line-height:1.35}
    .zpv-source[aria-pressed="true"]{border-color:#cb9cff;background:#3a2853;box-shadow:inset 0 0 0 1px #b78beb}
    .zpv-source:disabled{opacity:.54;cursor:not-allowed}
    .zpv-source:not(:disabled):hover,.zpv-source:not(:disabled):focus-visible{border-color:#d3b3ff;outline:2px solid #c6a1fa;outline-offset:2px}
    .zpv-note{font-size:11px;line-height:1.5;color:#a28dac;margin-top:11px}
    .zpv-skip{background:rgba(84,41,139,.94);border-color:#b280fa;font-weight:750}
    .zpv-binge{position:absolute;inset:0;z-index:4;background:rgba(8,5,22,.95);display:flex;align-items:center;justify-content:center;padding:24px;text-align:center}
    .zpv-screen{position:relative}
    .zpv-binge-inner{max-width:470px;color:#f8f4ff}.zpv-binge-inner h3{font-size:clamp(23px,4vw,35px);margin:0 0 14px}.zpv-binge-inner p{color:#bdaccd;line-height:1.5}
    .zpv-binge-actions{display:flex;justify-content:center;gap:10px;flex-wrap:wrap;margin-top:22px}
    .zpv-binge-primary{background:#762be6;border-color:#a17bf7}
    .zpv-btn[hidden]{display:none!important}
    @media(max-width:860px){.zpv-grid{grid-template-columns:1fr}.zpv-shell{padding:14px 12px 30px}.zpv-panel{padding:13px}}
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
  function configuredForCurrent() {
    const media = /^(movie|tv)-([1-9]\d*)$/.exec(mediaId || '');
    if (!media) return [];
    const kind = media[1], id = Number(media[2]);
    if (!Number.isSafeInteger(id)) return [];
    const result = [];
    const manual = SOURCES_BY_TITLE[key()] || [];
    for (const source of manual) {
      const provider = PROVIDERS.find(p => p.id === source.provider);
      if (provider && urlFor(source)) result.push(source);
    }
    for (const provider of PROVIDERS) {
      if (!provider.host) continue;
      const url = `https://${provider.host}${provider.path(kind,id,season,episode)}`;
      const source = { provider: provider.id, name: provider.name, kind: 'iframe', url, documented: true };
      if (urlFor(source)) result.push(source);
    }
    return result;
  }
  function status(message) {
    if (overlay) overlay.querySelector('.zpv-status').textContent = message;
  }
  function prompt(headline, message) {
    if (!overlay) return;
    const screen = overlay.querySelector('.zpv-screen');
    screen.replaceChildren();
    const promptBox = make('div', 'zpv-prompt');
    promptBox.append(make('strong', '', headline), make('span', '', message));
    screen.append(promptBox);
  }
  function stopMedia() {
    if (nextEpisodeTimer) { clearTimeout(nextEpisodeTimer); nextEpisodeTimer = null; }
    if (nextEpisodeCountdown) { clearInterval(nextEpisodeCountdown); nextEpisodeCountdown = null; }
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
    if (!overlay || !mediaId?.startsWith('tv-')) return;
    const next = await getNextEpisode();
    if (!overlay) return;
    switchEpisode(next.season,next.episode);
    // The same server may offer the next episode, but it is not guaranteed.
    const source = configuredForCurrent().find(item => item.provider===previousProvider);
    if (source) {play(source);status('Next episode selected. Waiting for playback from the selected server.');}
    else status('Next episode selected. Choose a compatible source.');
  }
  function onEpisodeCompleted(source) {
    if (!overlay || !mediaId?.startsWith('tv-') || !source || source.demo) return;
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
      {label:'Cancel autoplay',action:()=>{if(nextEpisodeTimer)clearTimeout(nextEpisodeTimer);if(nextEpisodeCountdown)clearInterval(nextEpisodeCountdown);nextEpisodeTimer=null;nextEpisodeCountdown=null;status('Autoplay cancelled.');}},
      {label:'Play next now',primary:true,action:()=>{if(nextEpisodeTimer)clearTimeout(nextEpisodeTimer);if(nextEpisodeCountdown)clearInterval(nextEpisodeCountdown);nextEpisodeTimer=null;nextEpisodeCountdown=null;continueToNext(provider);}}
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
  function play(source) {
    if (!overlay) return;
    const url = urlFor(source);
    if (!url) { status('Source rejected: invalid URL or unapproved embedded player.'); return; }
    stopMedia();
    currentSource = source;
    renderServers();
    const screen = overlay.querySelector('.zpv-screen');
    screen.replaceChildren();
    if (source.kind === 'iframe') {
      status('This iframe does not expose seeking or precise episode completion unless its provider sends supported player events.');
      const frame = make('iframe');
      frame.title = `External provider player — ${source.name || source.provider}`;
      frame.src = url.href;
      // NOTE: iframe sandbox is intentionally omitted for compatibility with
      // external players that reject sandboxed embeds. An unsandboxed iframe
      // can open popups and navigate visitors; keep this for local testing
      // only until each provider's security and distribution rights are vetted.
      frame.allow = 'autoplay; fullscreen; picture-in-picture';
      frame.referrerPolicy = 'no-referrer';
      frame.allowFullscreen = true;
      screen.append(frame);
      frame.addEventListener('load', () => status('Embedded page loaded. This does not confirm the selected video is available or playing.'));
      status('Loading the external player. A documented embed is not a verified playable stream.');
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
    video.addEventListener('playing', () => status(source.demo ? 'Public-domain demo clip, NOT the selected movie or episode.' : 'Now playing configured media. Progress is stored on this browser only.'));
    video.addEventListener('error', () => status('Playback failed. Check the URL, format, availability, cross-origin permissions or try another configured source.'));
    screen.append(video);
    currentActiveVideo = video;
    if (!source.demo) installSkipIntro(video);
    video.play().catch(() => { /* user can press play manually */ });
    status(source.demo ? 'This is a CC0 demo video, NOT the selected title.' : 'Loading configured media source…');
    video.focus();
  }
  function renderServers() {
    if (!overlay) return;
    const host = overlay.querySelector('.zpv-groups');
    host.replaceChildren();
    const sources = configuredForCurrent();
    for (const group of GROUPS) {
      const section = make('section', 'zpv-group');
      section.append(make('h3', '', group));
      const providers = PROVIDERS.filter(p => p.group === group);
      for (const provider of providers) {
        const source = sources.find(s => s.provider === provider.id);
        const btn = make('button', 'zpv-source', provider.name);
        btn.type = 'button';
        btn.disabled = !source;
        btn.setAttribute('aria-pressed', String(Boolean(source && currentSource === source)));
        btn.append(make('small', '', source ? (source.documented ? 'Documented embed · actual playback unverified' : `${source.kind.toUpperCase()} · configured media`) : 'No source configured'));
        if (source) btn.addEventListener('click', () => play(source));
        section.append(btn);
      }
      if (group === 'Beta / Testing') {
        const demoButton = make('button', 'zpv-source', 'Demo player · Sample video');
        demoButton.type = 'button';
        demoButton.setAttribute('aria-pressed', String(currentSource === DEMO));
        demoButton.append(make('small', '', 'CC0 sample · Never the selected movie or episode'));
        demoButton.addEventListener('click', () => play(DEMO));
        section.append(demoButton);
      }
      host.append(section);
    }
  }
  function switchEpisode(nextSeason, nextEpisode) {
    season = Math.max(1, Math.min(999, Number(nextSeason) || 1));
    episode = Math.max(1, Math.min(999, Number(nextEpisode) || 1));
    stopMedia(); currentSource = null;
    overlay.querySelector('[data-episode=season]').value = String(season);
    overlay.querySelector('[data-episode=episode]').value = String(episode);
    renderServers();
    prompt(`Season ${season} · Episode ${episode}`, 'Choose a provider to request this episode. Check availability inside the player.');
    status(`Episode selected: S${season} E${episode}. Choose a provider to load the embed.`);
  }
  function close() {
    if (!overlay) return;
    stopMedia();
    overlay.remove(); overlay = null; currentSource = null;
    const detail = $('detailOverlay');
    if (hiddenDetail && detail) detail.hidden = false;
    else document.body.classList.remove('modal-open');
    if (previousFocus?.isConnected) previousFocus.focus();
  }
  function open() {
    if (overlay) return;
    mediaId = getCurrentId();
    if (!mediaId) { window.alert('Open the movie or show details before clicking Watch.'); return; }
    mediaTitle = $('detailTitle')?.textContent?.trim() || 'Selected title';
    season = 1; episode = 1; currentSource = null; lastProgressTime = 0;
    completedEpisodeKeys.clear(); completedEpisodes = 0;
    previousFocus = document.activeElement;
    hiddenDetail = Boolean($('detailOverlay') && !$('detailOverlay').hidden);
    if ($('detailOverlay')) $('detailOverlay').hidden = true;
    document.body.classList.add('modal-open');
    overlay = make('div', 'zpv-overlay');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `Zorvi player for ${mediaTitle}`);
    const shell = make('div', 'zpv-shell');
    const head = make('div', 'zpv-head');
    const title = make('div');
    title.append(make('div', 'zpv-brand', 'ZORVI · PLAYER'), make('div', 'zpv-title', mediaTitle));
    const closeButton = make('button', 'zpv-close', '✕ Close');
    closeButton.type = 'button';
    closeButton.addEventListener('click', close);
    head.append(title, closeButton);
    const grid = make('div', 'zpv-grid');
    const stage = make('section', 'zpv-stage');
    stage.append(make('div', 'zpv-screen'));
    const bottom = make('div', 'zpv-bottom');
    bottom.append(make('div', 'zpv-status', 'Select a source to start playback.'));
    const actions = make('div', 'zpv-actions');
    const retry = make('button', 'zpv-btn', 'Retry source');
    retry.type = 'button';
    retry.addEventListener('click', () => { if (currentSource) play(currentSource); });
    actions.append(retry);
    bottom.append(actions); stage.append(bottom);
    const panel = make('aside', 'zpv-panel');
    panel.append(make('h2', '', 'Streaming servers'));
    panel.append(make('p', 'zpv-subtitle', 'Select a provider to load its published embed player. Listing is not a guarantee of availability, safety or licensing.'));
    if (mediaId.startsWith('tv-')) {
      const controls = make('div', 'zpv-episode');
      for (const [labelText, prop] of [['Season', 'season'], ['Episode', 'episode']]) {
        const label = make('label', '', labelText);
        const field = make('input');
        field.type = 'number'; field.min = '1'; field.max = '999'; field.step = '1'; field.value = '1';
        field.dataset.episode = prop;
        field.setAttribute('aria-label', labelText);
        field.addEventListener('change', () => switchEpisode(
          controls.querySelector('[data-episode=season]').value,
          controls.querySelector('[data-episode=episode]').value
        ));
        label.append(field); controls.append(label);
      }
      const epActions = make('div', 'zpv-episode-controls');
      const previous = make('button', 'zpv-btn', '← Previous');
      const next = make('button', 'zpv-btn', 'Next Episode →');
      previous.addEventListener('click', () => switchEpisode(season, episode - 1));
      next.addEventListener('click', () => switchEpisode(season, episode + 1));
      epActions.append(previous, next); controls.append(epActions); panel.append(controls);
    }
    panel.append(make('div', 'zpv-groups'));
    panel.append(make('p', 'zpv-note', 'Direct video supports Skip Intro, next-episode autoplay and a viewing check every three completed episodes. External iframes only support these controls when their provider exposes a working player API. A manual Next Episode button is always available for shows.'));
    grid.append(stage, panel); shell.append(head, grid); overlay.append(shell);
    document.body.append(overlay);
    prompt('Choose a streaming server', 'Each provider opens its own embedded player. If it fails, choose another. Zorvi cannot confirm which titles are available.');
    renderServers();
    closeButton.focus();
  }

  // Optional status updates, only if the currently loaded iframe sends them.
  window.addEventListener('message', event => {
    const iframe = overlay?.querySelector('.zpv-screen iframe');
    if (!iframe || event.source !== iframe.contentWindow || !currentSource?.documented) return;
    const expectedOrigin = new URL(currentSource.url).origin;
    if (event.origin !== expectedOrigin || !event.data || typeof event.data !== 'object') return;
    if (currentSource.provider === 'cinesrc') {
      if (event.data.type === 'cinesrc:play') status('CineSrc reports playback started.');
      if (event.data.type === 'cinesrc:error') status('CineSrc reported an error. Select another server.');
      if (event.data.type === 'cinesrc:ended') onEpisodeCompleted(currentSource);
    }
    if (currentSource.provider === 'vixsrc' && event.data.type === 'PLAYER_EVENT') {
      if (event.data.data?.event === 'play') status('VixSrc reports playback started.');
      if (event.data.data?.event === 'ended') onEpisodeCompleted(currentSource);
    }
  });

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
      event.preventDefault(); event.stopImmediatePropagation(); close(); return;
    }
    if (event.key === 'Tab') {
      const focusables = [...overlay.querySelectorAll('button:not([disabled]),input:not([disabled]),video[controls]')];
      if (!focusables.length) return;
      if (event.shiftKey && document.activeElement === focusables[0]) {
        event.preventDefault(); focusables.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === focusables.at(-1)) {
        event.preventDefault(); focusables[0].focus();
      }
    }
  }, true);
})();
