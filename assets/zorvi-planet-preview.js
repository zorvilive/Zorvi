/* Zorvi orbital identity v3 — actual DOM/SVG motion, on Zorvi's supported website domains.
   The original purple ringed planet is retained, with layered orbit geometry,
   a travelling energy streak, refracted planet light and twinkling satellites.
   Gold Founder identity, page navigation and TV player are not modified. */
(() => {
  'use strict';
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) return;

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
    'header .brand',
    'header a.brand',
    'header a.logo'
  ];
  // One identical, self-contained version of the approved Profile planet
  // for all pages. Page styles cannot alter this SVG's internal orbit.
  const PLANET_URL='/assets/zorvi-profile-planet.svg?v=profile-identical-20261122-1';
  const phone = ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()) && matchMedia('(max-width:760px), (max-width:1000px) and (max-height:560px) and (pointer:coarse)');
  const planetSource = () => phone && phone.matches ? '/assets/zorvi-phone-planet.svg' : PLANET_URL;
  const findLogo=()=>document.querySelector(logoSelectors.join(','));
  function ensurePlanet(logo){
    if(!logo || logo.classList.contains('zf-founder-brand') ||
      root.classList.contains('zui-founder-theme'))return;
    const ready=logo.querySelector(':scope > img.zpv-planet[src]') &&
      logo.querySelector(':scope > .zpv-wordmark > .zpv-name') &&
      logo.querySelector(':scope > .zpv-wordmark > .zpv-brand-sparkle') &&
      logo.children.length===2;
    if(ready){
      const image = logo.querySelector('img.zpv-planet');
      if (image.getAttribute('src') !== planetSource()) image.src = planetSource();
      if(!logo.classList.contains('zpv-logo-brand'))
        logo.classList.add('zpv-logo-brand');
      return;
    }
    const planet=document.createElement('img');
    planet.className='zpv-planet';
    planet.setAttribute('src',planetSource());
    planet.setAttribute('alt','');
    planet.setAttribute('aria-hidden','true');
    planet.setAttribute('draggable','false');
    planet.decoding='async';
    planet.width=104;planet.height=84;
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
    // Do not replace the link/button itself: preserve handlers and routing.
    logo.replaceChildren(planet,wordmark);
    logo.classList.add('zpv-logo-brand');
    // Give non-home destinations an accurate accessible name while keeping
    // the single visual Profile logo identical on every page.
    const href=(logo.getAttribute('href')||'').split(/[?#]/)[0];
    const label=href==='/livetv' ? 'Zorvi Live TV' :
      href==='/admin' ? 'Zorvi Admin Studio' :
      href==='/sports-ppv' ? 'Zorvi Sports' :
      href && href!=='/' ? 'Zorvi navigation' : 'Zorvi home';
    const currentLabel=logo.getAttribute('aria-label')||'';
    if(!currentLabel || (href && href!=='/' && /^Zorvi home$/i.test(currentLabel)))
      logo.setAttribute('aria-label',label);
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
    if (phone) phone.addEventListener('change', sync);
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