/* V2 Zorvi planet: onrender preview, true ringed globe and smooth orbit.
   Operates only on decorative logo markup. Leaves nav listeners and Founder
   gold insignia untouched. */
(() => {
  'use strict';
  if (location.hostname.toLowerCase() !== 'zorvi.onrender.com') return;

  const root=document.documentElement;
  const selectors=[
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
    'header a.logo',
    'header .brand'
  ];
  const findLogo=()=>document.querySelector(selectors.join(','));
  function makeLayer(name) {
    const el=document.createElement('span');
    el.className=name;
    el.setAttribute('aria-hidden','true');
    return el;
  }
  function ensurePlanet(logo){
    if(!logo || logo.classList.contains('zf-founder-brand'))return;
    const native=logo.querySelector(':scope > .brand-planet');
    let planet=native || logo.querySelector(':scope > .zpv-planet');
    if(!planet){
      planet=makeLayer('zpv-planet');
      logo.prepend(planet);
    }
    logo.classList.add('zpv-logo-brand');
    planet.classList.add('zpv-planet');
    // The original planet shell stays intact. Replace only decorative children,
    // not the Zorvi name, Home link, or any interaction handlers.
    if(planet.querySelector(':scope > .zpv-globe'))return;
    const orbitBack=makeLayer('zpv-orbit-back');
    const globe=makeLayer('zpv-globe');
    const star=makeLayer('zpv-planet-star');
    const sheen=makeLayer('zpv-sheen');
    const orbitFront=makeLayer('zpv-orbit-front');
    const glint=makeLayer('zpv-orbit-glint');
    planet.replaceChildren(orbitBack,globe,star,sheen,orbitFront,glint);
  }
  function sync(){
    if(!root.classList.contains('zpv-logo-on'))root.classList.add('zpv-logo-on');
    const logo=findLogo();
    if(logo && !root.classList.contains('zui-founder-theme'))ensurePlanet(logo);
    // The Founder theme owns its own gold header logo.
    // Its toggle may replace the decorative content without replacing the link.
  }
  function boot(){
    sync();
    const logo=findLogo();
    if(logo){
      new MutationObserver(()=>{
        if(!root.classList.contains('zui-founder-theme'))ensurePlanet(logo);
      }).observe(logo,{childList:true});
    }
    new MutationObserver(()=>{
      if(!root.classList.contains('zui-founder-theme')){
        // Let the appearance switch finish restoring the original markup.
        queueMicrotask(sync);
      }
    }).observe(root,{attributes:true,attributeFilter:['class']});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();