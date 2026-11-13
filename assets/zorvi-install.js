'use strict';

(() => {
  const ua = navigator.userAgent;
  const apple = /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const handheld = apple || android || matchMedia('(pointer: coarse) and (max-width: 1024px)').matches;
  const standalone = matchMedia('(display-mode: standalone)');
  const fullscreen = matchMedia('(display-mode: fullscreen)');
  const installed = () => standalone.matches || fullscreen.matches || navigator.standalone === true;
  const storageKey = 'zorvi-install-dismissed-until';
  let nativePrompt;
  let promptCard;
  let primary;
  let steps;
  let dismissed = false;
  let installedHere = false;
  let busy = false;

  function snoozed() {
    try { return Number(localStorage.getItem(storageKey)) > Date.now(); }
    catch { return false; }
  }

  function hide() {
    if (promptCard) promptCard.hidden = true;
  }

  function show() {
    if (!promptCard || !handheld || dismissed || installedHere || installed() || snoozed()) return;
    promptCard.hidden = false;
    primary.textContent = nativePrompt ? 'Install Zorvi' : 'Show me how';
  }

  window.addEventListener('beforeinstallprompt', event => {
    if (!handheld) return;
    event.preventDefault();
    nativePrompt = event;
    show();
  });
  window.addEventListener('appinstalled', () => {
    nativePrompt = null;
    installedHere = true;
    hide();
  });
  for (const mode of [standalone, fullscreen]) {
    mode.addEventListener('change', () => installed() ? hide() : show());
  }

  function buildPrompt() {
    if (!handheld || installed() || installedHere || snoozed()) return;
    promptCard = document.createElement('aside');
    promptCard.className = 'zinstall';
    promptCard.setAttribute('aria-label', 'Install Zorvi');
    promptCard.hidden = true;
    promptCard.innerHTML = `
      <div class="zinstall-heading">
        <img class="zinstall-icon" src="/assets/zorvi-icon-192.png" alt="" width="40" height="40">
        <div><h2>Add Zorvi to your home screen</h2><p>Open Zorvi in its own app window.</p></div>
        <button class="zinstall-close" type="button" aria-label="Dismiss install prompt">×</button>
      </div>
      <button class="zinstall-action" type="button" aria-expanded="false" aria-controls="zorvi-install-steps"></button>
      <p class="zinstall-steps" id="zorvi-install-steps" hidden></p>
    `;
    primary = promptCard.querySelector('.zinstall-action');
    steps = promptCard.querySelector('.zinstall-steps');
    steps.textContent = apple
      ? 'In Safari, tap Share → Add to Home Screen. Turn on Open as Web App if shown, then tap Add.'
      : 'Open your browser menu and choose Install app or Add to Home screen.';
    promptCard.querySelector('.zinstall-close').addEventListener('click', () => {
      dismissed = true;
      try { localStorage.setItem(storageKey, String(Date.now() + 7 * 24 * 60 * 60 * 1000)); } catch {}
      hide();
    });
    primary.addEventListener('click', async () => {
      if (busy) return;
      if (!nativePrompt) {
        steps.hidden = !steps.hidden;
        primary.setAttribute('aria-expanded', String(!steps.hidden));
        return;
      }
      const event = nativePrompt;
      nativePrompt = null;
      busy = true;
      primary.disabled = true;
      try {
        await event.prompt();
        const choice = await event.userChoice;
        if (choice?.outcome === 'accepted') {
          installedHere = true;
          hide();
        }
      } catch {
        steps.hidden = false;
        primary.setAttribute('aria-expanded', 'true');
      } finally {
        busy = false;
        primary.disabled = false;
        show();
      }
    });
    document.body.append(promptCard);
    show();
  }

  if (window.isSecureContext && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/zorvi-sw.js').catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildPrompt, { once: true });
  else buildPrompt();
})();
