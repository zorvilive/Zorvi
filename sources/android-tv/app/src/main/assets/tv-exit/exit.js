(() => {
  if (!['/tv', '/tv/'].includes(location.pathname)) return;

  function requestExit() {
    browser.runtime.sendNativeMessage('zorvi_tv', 'requestExit').catch(() => {
      // The native Menu shortcut is available even if messaging fails.
    });
  }

  // Only this native GeckoView extension adds the Exit action, never the public
  // website or Fire TV browsers that lack the native close-app capability.
  const style = document.createElement('style');
  style.textContent = `
    .tv-tools .tv-app-exit-button {
      display: inline-flex; align-items: center; justify-content: center;
      gap: calc(.45 * var(--u, 12px)); min-height: calc(2.9 * var(--u, 12px));
      padding: 0 calc(.95 * var(--u, 12px)); border-radius: 999px;
      border: 1px solid rgba(216,194,255,.28);
      color: #f3eafa; background: rgba(90,51,122,.24);
      font: 650 calc(1.0 * var(--u, 12px))/1 'Outfit',sans-serif;
      white-space: nowrap; cursor: pointer;
    }
    .tv-tools .tv-app-exit-button svg {
      width: calc(1.35 * var(--u, 12px));
      height: calc(1.35 * var(--u, 12px));
      flex: none; fill: none; stroke: currentColor; stroke-width: 2;
      stroke-linecap: round; stroke-linejoin: round;
    }
    .tv-tools .tv-app-exit-button:is(:hover,:focus-visible) {
      outline: calc(.14 * var(--u, 12px)) solid #fff;
      outline-offset: calc(.12 * var(--u, 12px));
      border-color: #eee0ff; background: rgba(164,107,212,.38);
    }
    @media (prefers-reduced-motion: reduce) {
      .tv-tools .tv-app-exit-button { transition: none; }
    }
  `;
  document.head.append(style);

  function makeExitButton(className, label) {
    const exit = document.createElement('button');
    exit.type = 'button';
    exit.className = className;
    exit.textContent = label;
    exit.setAttribute('aria-label', 'Exit Zorvi and return to Fire TV');
    exit.addEventListener('click', event => {
      if (event.isTrusted) requestExit();
    });
    return exit;
  }

  const tools = document.querySelector('.tv-tools');
  if (tools && !tools.querySelector('.tv-app-exit-button')) {
    const exit = makeExitButton('tv-app-exit-button', 'Exit');
    const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    glyph.setAttribute('viewBox', '0 0 24 24');
    glyph.setAttribute('aria-hidden', 'true');
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    ring.setAttribute('d', 'M7 5.5a8 8 0 1 0 10 0M12 3v9');
    glyph.append(ring);
    exit.prepend(glyph);
    tools.append(exit);
  }

  const actions = document.querySelector('#tvPreferencesForm .tv-locale-actions');
  if (actions && !actions.querySelector('.tv-native-settings-exit')) {
    actions.append(makeExitButton('tv-locale-signout tv-native-settings-exit', 'Exit app'));
  }

  const guide = document.querySelector('.tv-remote-guide');
  if (guide) guide.append('  ·  Menu Exit app');

  // The site's capture handlers consume Back in the player, search and settings.
  // Only an unhandled Back on the Home screen should reach the native prompt.
  window.addEventListener('keydown', event => {
    if (!event.isTrusted || event.defaultPrevented || event.repeat ||
        !['Escape', 'BrowserBack', 'GoBack'].includes(event.key)) return;
    if (!document.querySelector('[data-tv-view="home"][aria-current="page"]') ||
        document.fullscreenElement || document.querySelector('.zpv-overlay')) return;
    const dialogs = document.querySelectorAll('dialog[open], [aria-modal="true"]:not([hidden])');
    if (Array.from(dialogs).some(dialog => dialog.getClientRects().length)) return;
    event.preventDefault();
    requestExit();
  });
})();
