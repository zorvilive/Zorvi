'use strict';
/* Zorvi Christmas Mode: device-local, optional, accessible, no network requests. */
(() => {
  const KEY = 'zorvi_christmas_mode_v1';
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let enabled = false;
  let snowLayer;
  let garland;
  let button;
  let motionChanged = () => {};

  function read() {
    try { return window.localStorage.getItem(KEY) === 'on'; } catch { return false; }
  }
  function store(value) {
    try { window.localStorage.setItem(KEY, value ? 'on' : 'off'); } catch { /* session only */ }
  }
  function buildSnow() {
    if (!enabled || motion.matches || document.hidden || snowLayer) return;
    const layer = document.createElement('div');
    layer.className = 'zchristmas-snow';
    layer.setAttribute('aria-hidden', 'true');
    const amount = window.matchMedia('(max-width: 600px)').matches ? 18 : 38;
    // Repeatable pseudo-random placement keeps the animation visually balanced.
    for (let i = 0; i < amount; i++) {
      const flake = document.createElement('span');
      flake.className = 'zchristmas-flake';
      flake.textContent = i % 5 === 0 ? '✦' : '❄';
      const x = (i * 71 + i * i * 13) % 100;
      const size = 9 + ((i * 19) % 13);
      flake.style.setProperty('--start-x', `${x}vw`);
      flake.style.setProperty('--drift', `${(i % 2 ? 1 : -1) * (18 + (i * 7) % 110)}px`);
      flake.style.setProperty('--flake-size', `${size}px`);
      flake.style.setProperty('--fall-time', `${13 + (i * 13) % 17}s`);
      flake.style.setProperty('--fall-delay', `${-((i * 11) % 24)}s`);
      flake.style.setProperty('--flake-opacity', String(0.26 + ((i * 9) % 7) * 0.08));
      layer.append(flake);
    }
    document.body.append(layer);
    snowLayer = layer;
  }
  function syncEffects() {
    document.documentElement.classList.toggle('zchristmas-on', enabled);
    if (button) {
      button.setAttribute('aria-pressed', String(enabled));
      button.setAttribute('aria-label', enabled ? 'Turn Christmas mode off' : 'Turn Christmas mode on');
      button.title = enabled ? 'Turn Christmas Mode off' : 'Turn Christmas Mode on';
      button.innerHTML = enabled ? '<span aria-hidden="true">🎄</span> Christmas On' : '<span aria-hidden="true">🎄</span> Christmas Mode';
    }
    if (enabled) {
      if (!garland) {
        garland = document.createElement('div');
        garland.className = 'zchristmas-garland';
        garland.setAttribute('aria-hidden', 'true');
        document.body.append(garland);
      }
      buildSnow();
    } else {
      garland?.remove();
      garland = null;
    }
    if (!enabled || motion.matches || document.hidden) {
      snowLayer?.remove();
      snowLayer = null;
    }
  }
  function init() {
    // TV browser visitors use the separate TV experience, intentionally unchanged.
    if (document.querySelector('.tv-interface, .zorvi-tv-app') || document.body.classList.contains('tv-playing')) return;
    const help = document.querySelector('.zhelp-widget');
    const holder = help || document.createElement('div');
    if (help) help.classList.add('zchristmas-has-toggle');
    else {
      holder.className = 'zchristmas-controls';
      const helpLink = document.createElement('a');
      helpLink.href = '/help';
      helpLink.className = 'zchristmas-help-link';
      helpLink.textContent = 'Help';
      const donateLink = document.createElement('a');
      donateLink.href = '/support';
      donateLink.className = 'zchristmas-donate-link';
      donateLink.textContent = 'Donate';
      donateLink.setAttribute('aria-label', 'Donate to support Zorvi');
      holder.append(donateLink, helpLink);
      document.body.append(holder);
    }
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'zchristmas-toggle';
    button.setAttribute('aria-pressed', 'false');
    // Insert before Help when the floating widget exists.
    holder.insertBefore(button, holder.firstChild);
    button.addEventListener('click', () => { enabled = !enabled; store(enabled); syncEffects(); });
    enabled = read();
    syncEffects();
    // The existing Christmas/Help group owns this footer. Load the optional
    // title-request feature here so the main homepage HTML stays untouched.
    if (!document.querySelector('script[data-zorvi-requests]')) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = '/assets/zorvi-title-requests.css?v=feature-request-20261122';
      css.dataset.zorviRequests = 'style';
      document.head.append(css);
      const script = document.createElement('script');
      script.src = '/assets/zorvi-title-requests.js?v=feature-request-20261122';
      script.dataset.zorviRequests = 'script';
      document.head.append(script);
    }
    document.addEventListener('visibilitychange', syncEffects);
    window.addEventListener('storage', e => { if (e.key === KEY) { enabled = read(); syncEffects(); } });
    motionChanged = syncEffects;
    if (motion.addEventListener) motion.addEventListener('change', motionChanged);
    else if (motion.addListener) motion.addListener(motionChanged);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
