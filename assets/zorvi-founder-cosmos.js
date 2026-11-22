/* Founder’s Galaxy: opt-in cinematic starfield. No canvas appears on normal Zorvi. */
(() => {
  'use strict';
  if (!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) return;
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const host = document.querySelector('.zf-animated-sky');
  if (!host || host.querySelector('.zf-cosmos-canvas')) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'zf-cosmos-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.setAttribute('role', 'presentation');
  host.append(canvas);
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx) { canvas.remove(); return; }
  let width = 0, height = 0, stars = [], trails = [];
  let active = false, raf = 0, lastFrame = 0, startTime = performance.now();
  const colors = ['255,230,177','180,216,255','255,250,231','209,189,255'];
  const mobile = () => innerWidth < 770 || matchMedia('(pointer: coarse)').matches;
  const rand = (min, max) => min + Math.random() * (max - min);
  const wrap = (value, max) => ((value % max) + max) % max;
  function resize() {
    const bounds = host.getBoundingClientRect();
    width = Math.max(1, Math.round(bounds.width || innerWidth));
    height = Math.max(1, Math.round(bounds.height || innerHeight));
    const ratio = Math.min(devicePixelRatio || 1, mobile() ? 1.15 : 1.55);
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.min(mobile() ? 105 : 210, Math.max(65, Math.floor(width * height / (mobile() ? 5800 : 4600))));
    stars = Array.from({length: count}, (_, i) => {
      const layer = i % 3;
      return {
        x: Math.random() * width, y: Math.random() * height,
        r: layer === 0 ? rand(.65, 1.15) : layer === 1 ? rand(1, 1.7) : rand(1.55, 2.65),
        speed: layer === 0 ? rand(3, 7) : layer === 1 ? rand(9, 15) : rand(18, 28),
        alpha: layer === 0 ? rand(.34, .56) : layer === 1 ? rand(.51, .77) : rand(.76, .98),
        phase: rand(0, Math.PI * 2), tint: colors[i % colors.length], layer
      };
    });
    trails = [
      {period: 7.8, offset: 1.8, y: .20, dx: 1, length: mobile() ? 110 : 245},
      {period: 11.2, offset: 6.7, y: .46, dx: -1, length: mobile() ? 95 : 200},
      {period: 15.4, offset: 11, y: .74, dx: 1, length: mobile() ? 100 : 185}
    ];
  }
  function star(x, y, radius, tint, alpha, bright) {
    if (alpha <= 0) return;
    if (bright) {
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius * 6);
      glow.addColorStop(0, 'rgba(' + tint + ',' + (alpha * .47).toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(' + tint + ',0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, radius * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(' + tint + ',' + (alpha * .56).toFixed(3) + ')';
      ctx.lineWidth = .75;
      ctx.beginPath();
      ctx.moveTo(x - radius * 4, y);
      ctx.lineTo(x + radius * 4, y);
      ctx.moveTo(x, y - radius * 4);
      ctx.lineTo(x, y + radius * 4);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(' + tint + ',' + alpha.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  function comet(t, trail) {
    const p = ((t + trail.offset) % trail.period) / trail.period;
    if (p > .38) return;
    const u = p / .38;
    const alpha = Math.sin(Math.PI * u) * .91;
    const x = trail.dx > 0 ? -trail.length + (width + trail.length * 2) * u
      : width + trail.length - (width + trail.length * 2) * u;
    const y = trail.y * height + (u - .5) * height * .25;
    const grad = ctx.createLinearGradient(x - trail.dx * trail.length, y - trail.length * .28, x, y);
    grad.addColorStop(0, 'rgba(189,218,255,0)');
    grad.addColorStop(.62, 'rgba(186,207,255,' + (alpha * .23).toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(255,231,165,' + alpha.toFixed(3) + ')');
    ctx.lineCap = 'round';
    ctx.lineWidth = mobile() ? 1.7 : 2.2;
    ctx.strokeStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - trail.dx * trail.length, y - trail.length * .28);
    ctx.lineTo(x, y);
    ctx.stroke();
    star(x, y, mobile() ? 1.7 : 2.6, '255,234,178', alpha, true);
  }
  function paint(now) {
    if (!active) return;
    raf = requestAnimationFrame(paint);
    const interval = mobile() ? 1000 / 24 : 1000 / 30;
    if (now - lastFrame < interval) return;
    lastFrame = now;
    const t = (now - startTime) / 1000;
    ctx.clearRect(0, 0, width, height);
    // Diagonal moving gold stardust streams, deliberately visible on dark surfaces.
    for (let band = 0; band < 3; band++) {
      const y = (height * (.23 + .28 * band)) + Math.sin(t * .39 + band * 2.3) * 70;
      const gradient = ctx.createLinearGradient(0, y - 48, 0, y + 48);
      const power = .045 + .035 * Math.sin(t * .72 + band * 1.2);
      gradient.addColorStop(0, 'rgba(242,194,105,0)');
      gradient.addColorStop(.5, 'rgba(242,194,105,' + Math.max(0,power).toFixed(3) + ')');
      gradient.addColorStop(1, 'rgba(242,194,105,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, y - 48, width, 96);
    }
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const x = wrap(s.x + t * s.speed, width);
      const y = wrap(s.y + Math.sin(t * .37 + s.phase) * (s.layer + 1) * 3 - t * s.speed * .13, height);
      const a = Math.min(1, s.alpha * (.65 + .35 * Math.sin(t * 1.5 + s.phase)));
      star(x, y, s.r, s.tint, a, s.layer === 2 && i % 3 === 2);
    }
    for (const trail of trails) comet(t, trail);
  }
  function sync() {
    const visible = !document.hidden && root.classList.contains('zui-founder-theme') && !reduced.matches;
    if (visible === active) return;
    active = visible;
    if (active) { resize(); lastFrame = 0; raf = requestAnimationFrame(paint); }
    else { cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, width, height); }
  }
  resize();
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('resize', () => { if (active) resize(); }, { passive: true });
  reduced.addEventListener?.('change', sync);
  window.addEventListener('pagehide', () => { active = false; cancelAnimationFrame(raf); }, { once: true });
  sync();
})();
