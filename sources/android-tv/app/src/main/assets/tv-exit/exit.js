(() => {
  if (!['/tv', '/tv/'].includes(location.pathname)) return;

  function requestExit() {
    browser.runtime.sendNativeMessage('zorvi_tv', 'requestExit').catch(() => {
      // The native Menu shortcut is available even if messaging fails.
    });
  }

  const actions = document.querySelector('#tvPreferencesForm .tv-locale-actions');
  if (actions) {
    const exit = document.createElement('button');
    exit.type = 'button';
    exit.className = 'tv-locale-signout';
    exit.textContent = 'Exit app';
    exit.addEventListener('click', event => {
      if (event.isTrusted) requestExit();
    });
    actions.append(exit);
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
