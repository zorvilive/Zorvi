/* Zorvi free account welcome: browser/mobile, nonblocking guest option. */
(() => {
  'use strict';
  // The Android mobile app's account-or-guest choice replaces this generic welcome on both Zorvi hosts.
  if (['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()) &&
      new URLSearchParams(location.search).get('zorviMobileApp') === '1') return;
  const key = 'zorvi:free-account-welcome:skipped:v1';
  const dialog = document.getElementById('zorviWelcomeDialog');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const create = document.getElementById('zorviWelcomeCreate');
  const skip = document.getElementById('zorviWelcomeSkip');
  const close = document.getElementById('zorviWelcomeClose');
  const canStore = (value) => { try { localStorage.setItem(key, value); } catch (_) {} };
  const skipped = () => { try { return localStorage.getItem(key) === 'yes'; } catch (_) { return false; } };
  if (skipped()) return;
  let previouslyFocused = null;
  const dismiss = (remember) => {
    if (remember) canStore('yes');
    if (dialog.open) dialog.close();
    if (previouslyFocused?.isConnected) previouslyFocused.focus({ preventScroll: true });
  };
  for (const button of [skip, close]) button?.addEventListener('click', () => dismiss(true));
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(true); });
  dialog.addEventListener('click', event => {
    if (event.target === dialog) dismiss(true);
  });
  create?.addEventListener('click', () => {
    // Do not build a second registration flow: invoke the actual site's form.
    dismiss(true);
    const openAccount = document.getElementById('openAccount');
    const registerTab = document.getElementById('tabRegister');
    if (openAccount && registerTab) {
      openAccount.click();
      registerTab.click();
      document.getElementById('emailInput')?.focus();
    } else {
      window.location.assign('/register');
    }
  });
  async function maybeWelcome() {
    if (skipped() || dialog.open) return;
    // Don't interrupt existing dialogs, media playback, or dedicated auth routes.
    if (!['/', '/index.html'].includes(location.pathname)) return;
    if (!document.getElementById('accountOverlay')?.hidden) return;
    if (document.getElementById('searchOverlay')?.hidden === false) return;
    if (document.querySelector('.zpv-overlay')) return;
    try {
      const response = await fetch('/api/auth/me', { credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!response.ok) return; // Don't claim visitor is signed out when session is unavailable.
      const data = await response.json();
      if (data?.user) return;
      if (skipped() || document.querySelector('.zpv-overlay') || !document.getElementById('accountOverlay')?.hidden || !document.getElementById('searchOverlay')?.hidden) return;
      previouslyFocused = document.activeElement;
      dialog.showModal();
      create?.focus();
    } catch (_) { /* If auth can't be checked, don't show a misleading prompt. */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', maybeWelcome, { once: true });
  else void maybeWelcome();
})();
