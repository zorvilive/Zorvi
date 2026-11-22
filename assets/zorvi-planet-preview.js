/* Zorvi orbital identity v3 — actual DOM/SVG motion, only on the Render test host.
   The original purple ringed planet is retained, with layered orbit geometry,
   a travelling energy streak, refracted planet light and twinkling satellites.
   Gold Founder identity, page navigation and TV player are not modified. */
(() => {
  'use strict';
  if(location.hostname.toLowerCase() !== 'zorvi.onrender.com') return;

  const root=document.documentElement;
  const logoSelectors=[
    'header.topbar > .brand',
    'header.z-header > .logo',
    'header.auth-header > .auth-logo',
    'header.zwlt-header .zwlt-logo',
    'header.zr-header .zr-brand',
    'header.site-nav .brand',
    'header.top > .brand',
    'header.zl-header .zl-brand',
    'header.party-topbar > .brand',
    'body.zresp-admin .sidebar > a.brand',
    'header.pv-top .pv-logo',
    'header a.brand',
    'header a.logo'
  ];
  // Using a vector image keeps the far and near halves of the tilted ring
  // correctly layered around the opaque purple planet, not on top of it.
  const planetMarkup=String.raw`
    <svg class="zpv-celestial" viewBox="0 0 104 84" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="zpv-v3-halo"><stop stop-color="#d49bff" stop-opacity=".48"/><stop offset=".56" stop-color="#a35efa" stop-opacity=".25"/><stop offset="1" stop-color="#6735d7" stop-opacity="0"/></radialGradient>
        <radialGradient id="zpv-v3-sphere" cx=".30" cy=".22" r=".86">
          <stop offset="0" stop-color="#f8dbff"/><stop offset=".13" stop-color="#c78bfa"/><stop offset=".39" stop-color="#8743d5"/>
          <stop offset=".72" stop-color="#512297"/><stop offset="1" stop-color="#170c46"/>
        </radialGradient>
        <linearGradient id="zpv-v3-ring" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#e7a6ff"/><stop offset=".35" stop-color="#b75cf9"/><stop offset=".7" stop-color="#f8c7ff"/><stop offset="1" stop-color="#aa5fff"/>
        </linearGradient>
        <linearGradient id="zpv-v3-flare" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#fffdfd"/><stop offset=".52" stop-color="#ffeaff"/><stop offset="1" stop-color="#d7a4ff"/>
        </linearGradient>
        <linearGradient id="zpv-v3-aurora" x1="0" y1="0" x2="1" y2="1">
          <stop stop-color="#fff1fa" stop-opacity="0"/><stop offset=".44" stop-color="#f5b7ff" stop-opacity=".27"/><stop offset=".55" stop-color="#a2baff" stop-opacity=".10"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
        </linearGradient>
        <clipPath id="zpv-v3-disk-clip"><circle cx="52" cy="42" r="27.4"/></clipPath>
      </defs>
      <circle class="zpv-outer-aura" cx="52" cy="42" r="43" fill="url(#zpv-v3-halo)"/>
      <g class="zpv-orbit-system">
        <ellipse class="zpv-orbit-under" cx="52" cy="42" rx="48" ry="16"
           fill="none" stroke="url(#zpv-v3-ring)" stroke-width="1.65" opacity=".85"/>
        <ellipse class="zpv-orbit-energy-back" cx="52" cy="42" rx="48" ry="16"
           fill="none" stroke="#f5d9ff" stroke-width="2.7" stroke-linecap="round"
           stroke-dasharray="17 286"/>
        <circle class="zpv-disk-shadow" cx="52" cy="42" r="29" fill="#5422a3" opacity=".24"/>
        <circle class="zpv-disk" cx="52" cy="42" r="27.4" fill="url(#zpv-v3-sphere)"/>
        <g clip-path="url(#zpv-v3-disk-clip)">
          <ellipse class="zpv-band" cx="47" cy="46" rx="50" ry="11" fill="url(#zpv-v3-aurora)"
            transform="rotate(-19 52 42)"/>
          <ellipse class="zpv-band-2" cx="58" cy="34" rx="42" ry="5" fill="#e8b0ff" opacity=".12"
            transform="rotate(23 52 42)"/>
          <ellipse cx="43" cy="32" rx="15" ry="10" fill="#fff" opacity=".08"/>
        </g>
        <circle cx="52" cy="42" r="27.4" fill="none" stroke="#f2d1ff"
          stroke-opacity=".24" stroke-width=".65"/>
        <g class="zpv-core-flare">
          <path class="zpv-core-rays" d="M52 16V68M24 42H80" stroke="#ffe8ff"
            stroke-width=".75" stroke-linecap="round" opacity=".40"/>
          <path class="zpv-core-star" d="M52 22 C55.2 34 59.5 39 73 42 C59.5 45 55.2 50 52 62 C48.8 50 44.5 45 31 42 C44.5 39 48.8 34 52 22Z"
            fill="url(#zpv-v3-flare)"/>
        </g>
        <path class="zpv-orbit-front-under" d="M4 42 C4 51 26 58 52 58 C78 58 100 51 100 42"
          fill="none" stroke="#9b4de0" stroke-width="4" stroke-opacity=".26"/>
        <path class="zpv-orbit-front" d="M4 42 C4 51 26 58 52 58 C78 58 100 51 100 42"
          fill="none" stroke="url(#zpv-v3-ring)" stroke-width="2.2" stroke-linecap="round"/>
        <path class="zpv-orbit-energy-front" d="M4 42 C4 51 26 58 52 58 C78 58 100 51 100 42"
          fill="none" stroke="#fff2ff" stroke-width="2.9" stroke-linecap="round"
          stroke-dasharray="16 170"/>
        <circle class="zpv-satellite" r="2.0" fill="#fff9ff">
          <animateMotion dur="4.6s" repeatCount="indefinite" path="M4 42 C4 21 26 26 52 26 C78 26 100 21 100 42 C100 63 78 58 52 58 C26 58 4 63 4 42"/>
        </circle>
      </g>
      <g class="zpv-orbit-dust">
        <circle class="zpv-dust-dot zpv-dust-a" cx="7" cy="18" r="1.1" fill="#efd5ff"/>
        <circle class="zpv-dust-dot zpv-dust-b" cx="92" cy="11" r=".9" fill="#f6d5ff"/>
        <circle class="zpv-dust-dot zpv-dust-c" cx="94" cy="74" r="1.1" fill="#ffcef7"/>
        <path class="zpv-dust-spark" d="M85 61v8m-4-4h8" stroke="#e4b2ff" stroke-width=".8"/>
      </g>
    </svg>`;
  // Each page only has one main header logo; don't alter duplicate footer marks.
  const findLogo=()=>document.querySelector(logoSelectors.join(','));
  // Canonical Profile identity, shared by every page. Do not reuse the
  // homepage's .brand-planet: its legacy pseudo-elements and transforms
  // made Home render differently from Profile despite shared CSS.
  function ensurePlanet(logo){
    if(!logo || logo.classList.contains('zf-founder-brand') ||
      root.classList.contains('zui-founder-theme')) return;
    if(logo.querySelector(':scope > .zpv-planet > svg.zpv-celestial') &&
      logo.querySelector(':scope > .zpv-wordmark > .zpv-name') &&
      logo.querySelector(':scope > .zpv-wordmark > .zpv-brand-sparkle') &&
      logo.children.length===2) {
      if(!logo.classList.contains('zpv-logo-brand'))
        logo.classList.add('zpv-logo-brand');
      return;
    }
    // Build from a single literal template, irrespective of the original page.
    const planet=document.createElement('span');
    planet.className='zpv-planet';
    planet.setAttribute('aria-hidden','true');
    planet.innerHTML=planetMarkup;
    const wordmark=document.createElement('span');
    wordmark.className='zpv-wordmark';
    const name=document.createElement('span');
    name.className='zpv-name';
    name.textContent='ZORVI';
    const sparkle=document.createElement('span');
    sparkle.className='zpv-brand-sparkle';
    sparkle.setAttribute('aria-hidden','true');
    sparkle.textContent='✦';
    wordmark.append(name,sparkle);
    logo.replaceChildren(planet,wordmark);
    logo.classList.add('zpv-logo-brand');
    if (!logo.hasAttribute('aria-label')) logo.setAttribute('aria-label', logo.getAttribute('href') === '/' || logo.dataset.page === 'home' ? 'Zorvi home' : 'Zorvi');
  }
  // Strictly idempotent: assigning the same root class inside a class
  // MutationObserver creates an endless mutation/microtask loop in browsers.
  function sync(){
    if (!root.classList.contains('zpv-logo-on')) root.classList.add('zpv-logo-on');
    if (!root.classList.contains('zui-founder-theme')) ensurePlanet(findLogo());
  }
  // Paint the first 10 viewport pixels with the very same full-height
  // atmosphere as the page. This eliminates the dark top-edge seam without
  // moving the header or placing a solid bar above the site.
  function syncTopEdge(){
    if(!document.body || document.body.classList.contains('zresp-tv'))return;
    let edge=document.getElementById('zpvTopEdge');
    if(!edge){
      edge=document.createElement('div');
      edge.id='zpvTopEdge';
      edge.className='zpv-top-edge';
      edge.setAttribute('aria-hidden','true');
      document.body.append(edge);
    }
    const source=document.querySelector('body > .nebula, body > .galaxy-atmosphere') || document.body;
    const computed=getComputedStyle(source);
    edge.style.background=computed.background;
    edge.style.backgroundColor=computed.backgroundColor;
    edge.style.backgroundSize=computed.backgroundSize;
    edge.style.backgroundPosition=computed.backgroundPosition;
    edge.style.backgroundRepeat=computed.backgroundRepeat;
  }
  function boot(){
    if (!document.querySelector('link[href*="family=Outfit"]')) {
      const fontLink=document.createElement('link');
      fontLink.rel='stylesheet';
      fontLink.href='https://fonts.googleapis.com/css2?family=Outfit:wght@700;800&display=swap';
      fontLink.dataset.zpvFont='true';
      document.head.append(fontLink);
    }
    sync();
    syncTopEdge();
    const logo=findLogo();
    if(logo){
      // Founder toggle restores the original brand HTML: reattach this
      // animation only when the purple brand is selected again.
      const observer=new MutationObserver(()=>{
        if(!root.classList.contains('zui-founder-theme')) ensurePlanet(logo);
      });
      observer.observe(logo,{childList:true});
    }
    // Do not change <html>'s class from this callback. That would
    // retrigger this observer and freeze the site before first paint.
    new MutationObserver(()=>{
      if (!root.classList.contains('zui-founder-theme')) ensurePlanet(findLogo());
      syncTopEdge();
    }).observe(root,{attributes:true,attributeFilter:['class']});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();