/* Responsive single-row Zorvi PC header. Moves existing nav items into More;
   does not clone/remove page handlers or modify mobile navigation. */
(function () {
  'use strict';
  const bar = document.querySelector('.topbar');
  const nav = document.getElementById('topnav');
  const more = document.getElementById('navMore');
  const actions = bar && bar.querySelector('.header-actions');
  const brand = bar && bar.querySelector('.brand');
  const menu = more && more.querySelector('.nav-more-links');
  if (!bar || !nav || !more || !actions || !brand || !menu) return;
  const originals = Array.from(nav.children).filter(function (el) { return el !== more; });
  const shrinkPriority = ['coming-soon', 'trending', 'anime', 'list', 'live', 'series', 'movies'];
  let frame = 0;

  function nodeKind(el) {
    if (el.classList.contains('z-sports-tab')) return 'live';
    return el.getAttribute('data-page') || '';
  }
  function restore() {
    originals.forEach(function (item) { nav.insertBefore(item, more); });
  }
  function requiredNavWidth() {
    const s = getComputedStyle(nav);
    const gap = parseFloat(s.columnGap || s.gap) || 0;
    return (parseFloat(s.paddingLeft) || 0) + (parseFloat(s.paddingRight) || 0) +
      Array.from(nav.children).reduce(function (sum, el) {
        return sum + el.getBoundingClientRect().width;
      }, 0) + Math.max(0, nav.children.length - 1) * gap;
  }
  function availableNavWidth() {
    const s = getComputedStyle(bar);
    const gap = parseFloat(s.columnGap || s.gap) || 0;
    return bar.clientWidth - (parseFloat(s.paddingLeft) || 0) -
      (parseFloat(s.paddingRight) || 0) - brand.getBoundingClientRect().width -
      actions.getBoundingClientRect().width - 2 * gap - 8;
  }
  function fit() {
    frame = 0;
    if(location.hostname.toLowerCase()==='zorvi.onrender.com'&&['netflix','prime'].includes(document.documentElement.dataset.zstyle)){restore();return;}
    if (window.innerWidth <= 1120) { restore(); return; }
    // In-place rearrangement maintains event listeners and exact destinations.
    restore();
    for (const kind of shrinkPriority) {
      if (requiredNavWidth() <= availableNavWidth()) break;
      const item = originals.find(function (el) { return nodeKind(el) === kind; });
      if (item && item.parentElement === nav) menu.insertBefore(item, menu.querySelector('.nav-more-friends'));
    }
    // Preserve original ordering inside More for keyboard/remote access.
    const moved = originals.filter(function (item) { return item.parentElement === menu; });
    moved.forEach(function (item) { menu.insertBefore(item, menu.querySelector('.nav-more-friends')); });
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(fit); }
  window.addEventListener('resize', schedule, {passive:true});
  window.addEventListener('zorvi:browse-style-changed',schedule);
  window.addEventListener('orientationchange', schedule, {passive:true});
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(schedule);
    observer.observe(actions); observer.observe(brand); observer.observe(bar);
  }
  const mutation = new MutationObserver(schedule);
  mutation.observe(actions, {childList:true});
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  schedule();
  // Handle any menu item moved into More; preserve the existing page handler.
  menu.addEventListener('click', function (event) {
    if (event.target.closest('.topnav-item')) more.open = false;
  });
})();
