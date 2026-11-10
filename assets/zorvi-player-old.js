'use strict';
/*
  ZORVI PLAYER V2 — complete drop-in replacement for assets/zorvi-player.js
  Works with the existing Zorvi app.js, index.html, server.js and SQLite database.
  This intentionally does not scrape or auto-link unverified movie streaming sites.
  Configure only media streams and embeds you're authorized to distribute.
*/
(() => {
  // Registry labels are for the selector ONLY. They do not mean these services
  // actually host the selected title or grant Zorvi permission to stream it.
  const PROVIDERS = [
    { id: 'vidlink',     name: 'VidLink',    group: 'Premium',      supports: ['movie', 'tv'] },
    { id: 'cinesrc',     name: 'CineSrc',    group: 'Premium',      supports: ['movie', 'tv'] },
    { id: 'superembed',  name: 'SuperEmbed', group: 'More Servers', supports: ['movie', 'tv'] },
    { id: '2embed',      name: '2Embed',     group: 'More Servers', supports: ['movie', 'tv'] },
    { id: 'nontongo',    name: 'NontonGo',  group: 'More Servers', supports: ['movie', 'tv'] },
    { id: 'vidsrc',     name: 'VidSrc.to',  group: 'More Servers', supports: ['movie', 'tv'] },
    { id: 'vidfast',    name: 'VidFast',    group: 'More Servers', supports: ['movie', 'tv'] },
    { id: 'videasy',    name: 'Videasy',    group: 'More Servers', supports: ['movie', 'tv'] },
    { id: 'vixsrc',     name: 'VixSrc',     group: 'More Servers', supports: ['movie', 'tv'] },
    { id: 'vidnest',    name: 'VidNest',    group: 'More Servers', supports: ['movie', 'tv'] },
    { id: 'my-server',  name: 'My Media Server', group: 'Premium', supports: ['movie', 'tv'] }
  ];
  const GROUPS = ['Premium', 'More Servers', 'Beta / Testing'];

  // Complete per-title/episode stream map. Populate only with authorized links.
  // Movie key: 'movie-<TMDB ID>'; episode key: 'tv-<TMDB ID>-s<season>-e<episode>'.
  // Example (leave commented until you have permission and the actual file):
  // 'movie-12345': [
  //   { provider: 'my-server', kind: 'mp4', url: '/assets/videos/licensed-film.mp4',
  //     subtitles: [{ label:'English', lang:'en', url:'/assets/subtitles/film-en.vtt' }] }
  // ],
  // 'tv-60735-s1-e12': [
  //   { provider: 'my-server', kind: 'mp4', url: '/assets/videos/authorized-episode.mp4' }
  // ]
  const SOURCES_BY_TITLE = {};

  // Required only for explicitly authorized iframe players. Exact hostnames.
  const TRUSTED_IFRAME_HOSTS = new Set([
    // 'player.your-licensed-provider.example'
  ]);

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
    const entries = SOURCES_BY_TITLE[key()];
    return Array.isArray(entries) ? entries.filter(source => {
      const provider = PROVIDERS.find(p => p.id === source.provider);
      return provider && provider.supports.includes(mediaId.startsWith('tv-') ? 'tv' : 'movie') && urlFor(source);
    }) : [];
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
      const frame = make('iframe');
      frame.title = `Authorized player — ${source.name || source.provider}`;
      frame.src = url.href;
      frame.sandbox = 'allow-scripts allow-same-origin allow-presentation';
      frame.allow = 'autoplay; fullscreen; picture-in-picture';
      frame.referrerPolicy = 'no-referrer';
      frame.allowFullscreen = true;
      screen.append(frame);
      status('Embedded provider selected. Its availability and progress cannot be automatically verified by Zorvi.');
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
      status('Playback ended. Use Next Episode if available.');
    });
    video.addEventListener('waiting', () => status('Buffering… You can retry or switch to another configured source.'));
    video.addEventListener('playing', () => status(source.demo ? 'Public-domain demo clip, NOT the selected movie or episode.' : 'Now playing configured media. Progress is stored on this browser only.'));
    video.addEventListener('error', () => status('Playback failed. Check the URL, format, availability, cross-origin permissions or try another configured source.'));
    screen.append(video);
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
        btn.append(make('small', '', source ? `${source.kind.toUpperCase()} · Configured for this ${mediaId.startsWith('tv-') ? 'episode' : 'movie'}` : 'Not configured or not authorized for this title'));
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
    prompt(`Season ${season} · Episode ${episode}`, 'Choose a licensed source configured for this episode, or run the sample player test.');
    status(`Episode selected: S${season} E${episode}. Playback availability has not been verified.`);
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
    panel.append(make('p', 'zpv-subtitle', 'Servers without a verified, authorized source for this title are disabled. No fake online indicators.'));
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
    panel.append(make('p', 'zpv-note', 'Playback progress saves to this browser only. Embedded providers may not expose playback progress. Episode numbers are manual until the TMDB episode metadata API is connected.'));
    grid.append(stage, panel); shell.append(head, grid); overlay.append(shell);
    document.body.append(overlay);
    prompt('Choose a streaming server', 'A public-domain sample is available for player testing. Full movie and episode streams require authorized sources configured for that title.');
    renderServers();
    closeButton.focus();
  }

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
