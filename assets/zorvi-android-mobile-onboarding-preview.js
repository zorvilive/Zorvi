/* Shared Zorvi Android app: phones/tablets use mobile account or guest onboarding; TVs keep pairing. */
(() => {
  'use strict';
  const hostname = location.hostname.toLowerCase();
  if (!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(hostname)) return;
  const params = new URLSearchParams(location.search);
  const ua = navigator.userAgent || '';
  const isApp = /\bZorviTV\//i.test(ua);
  const forcedPreview = hostname === 'zorvi.onrender.com' && params.get('zorviMobilePreview') === '1';
  const tv = /(?:\bAFT[A-Z0-9]{3,}\b|Fire[ -]?TV|Android[ -]?TV|GoogleTV|SHIELD Android TV|BRAVIA|SMART[ -]?TV|HbbTV|Tizen|webOS|Roku|Vega[ -]?OS)/i.test(ua)||(hostname==='zorvi.onrender.com'&&(/SHIELD|web0S|NetCast|VIDAA|Vizio|Titan OS|TiVo OS|Viera/i.test(ua)||params.get('zorviSamsungApp')==='1'||params.get('tvremote')==='1'));
  const smallerScreen = Math.min(Number(screen.width) || innerWidth, Number(screen.height) || innerHeight);
  const touch = (navigator.maxTouchPoints || 0) > 0 &&
    (typeof matchMedia !== 'function' || matchMedia('(pointer: coarse)').matches);
  // Some Android web engines under-report touch points; a compact phone UA is also sufficient.
  const phoneOrTabletApp = isApp && /Android/i.test(ua) && !tv &&
    ((touch && smallerScreen <= 1050) || (/Mobile|Phone/i.test(ua) && smallerScreen <= 700));
  if (/^\/(?:tv|firetv|cinema|zorvi-tv\.html)\/?$/i.test(location.pathname)) {
    if (phoneOrTabletApp || forcedPreview) location.replace('/?zorviMobileApp=1');
    return;
  }
  if (!['/', '/index.html'].includes(location.pathname) || params.get('zorviMobileApp') !== '1') return;
  // Manual preview is available on onrender, but live onboarding requires an actual Android app session.
  if (hostname !== 'zorvi.onrender.com' && !phoneOrTabletApp) return;
  window.__zorviAndroidMobileIntro = true;
  const flag = 'zorvi:android-mobile-intro:v1';
  const read = key => { try { return localStorage.getItem(key); } catch (_) { return null; } };
  const save = (key, value) => { try { localStorage.setItem(key, value); } catch (_) {} };
  async function init() {
    if (read(flag) === 'guest') return;
    try {
      const response = await fetch('/api/auth/me', { credentials:'same-origin',
        headers:{ Accept:'application/json' }, cache:'no-store' });
      if (response.ok && (await response.json()).user) return;
    } catch (_) { /* Guest browsing works without a sign-in check. */ }
    if (document.getElementById('zorviMobileAppWelcome')) return;
    const dialog = document.createElement('dialog');
    dialog.id = 'zorviMobileAppWelcome';
    dialog.className = 'zma-welcome';
    dialog.setAttribute('aria-labelledby', 'zmaTitle');
    dialog.setAttribute('aria-describedby', 'zmaDesc');
    dialog.innerHTML = [
      '<div class="zma-content">',
      '<div class="zma-symbol" aria-hidden="true">✦</div>',
      '<p class="zma-eyebrow">ZORVI ON ANDROID</p>',
      '<h2 id="zmaTitle">Your universe, <span>your way.</span></h2>',
      '<p id="zmaDesc">Welcome to Zorvi on your phone. Choose how you want to continue.</p>',
      '<div class="zma-options">',
      '<button type="button" id="zmaCreate" class="zma-primary">Create a free account</button>',
      '<button type="button" id="zmaSignin" class="zma-secondary">Sign in</button>',
      '<button type="button" id="zmaGuest" class="zma-guest">Continue as guest</button>',
      '</div>',
      '<p class="zma-footnote">No TV code required. Guest browsing is available without an account; signing in saves your activity across devices.</p>',
      '</div>'
    ].join('');
    const style = document.createElement('style');
    style.textContent = [
      '.zma-welcome{box-sizing:border-box;width:min(446px,calc(100vw - 24px));max-height:92dvh;padding:0;overflow:auto;',
      'border-radius:24px;border:1px solid #8d68ae7d;color:#fff;',
      'background:radial-gradient(ellipse at 85% 0%,#6f42a64d,transparent 58%),linear-gradient(155deg,#261638,#0d0b19 85%);',
      'box-shadow:0 28px 90px #020007bc;font:inherit}',
      '.zma-welcome::backdrop{background:#05030de8;backdrop-filter:blur(8px)}',
      '.zma-content{padding:clamp(24px,6vw,40px) clamp(19px,6vw,34px) 29px;text-align:center}',
      '.zma-symbol{color:#dabaff;font-size:40px;text-shadow:0 0 30px #b88eff}',
      '.zma-eyebrow{margin:9px 0 8px;font-size:10px;letter-spacing:.23em;font-weight:800;color:#d6b6f8}',
      '.zma-content h2{font-size:clamp(28px,7vw,39px);letter-spacing:-.045em;line-height:1.11;margin:0 0 13px}',
      '.zma-content h2 span{color:#d3a5ff}',
      '#zmaDesc{font-size:14px;line-height:1.6;color:#d7c9e7;margin:0 0 25px}',
      '.zma-options{display:grid;gap:10px}',
      '.zma-options button{width:100%;min-height:52px;border-radius:12px;font:700 15px/1.3 system-ui,sans-serif;padding:12px 15px;cursor:pointer}',
      '.zma-primary{border:1px solid #f1d8ff;color:#21132f;background:linear-gradient(110deg,#f5d6ff,#bd8bff)}',
      '.zma-secondary{border:1px solid #aa82d0;color:#fff;background:#4a305f}',
      '.zma-guest{border:1px solid #6c5581;color:#e7d9f7;background:#21172d}',
      '.zma-options button:focus-visible{outline:3px solid #fff;outline-offset:3px}',
      '.zma-footnote{font-size:11px;line-height:1.55;color:#bcaacb;margin:20px 0 0}',
      '@media(prefers-reduced-motion:reduce){.zma-welcome,.zma-welcome *{animation:none!important;transition:none!important}}'
    ].join('');
    document.head.appendChild(style);
    document.body.appendChild(dialog);
    const guest = () => {
      save(flag, 'guest');
      save('zorvi:free-account-welcome:skipped:v1', 'yes');
      if (dialog.open) dialog.close();
      dialog.remove();
    };
    document.getElementById('zmaGuest').addEventListener('click', guest);
    document.getElementById('zmaCreate').addEventListener('click', () => location.assign('/register?return=%2F'));
    document.getElementById('zmaSignin').addEventListener('click', () => location.assign('/login?return=%2F'));
    dialog.addEventListener('cancel', event => { event.preventDefault(); guest(); });
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
      document.getElementById('zmaCreate').focus();
    } else guest();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => void init(), { once:true });
  else void init();
})();