/* Render-only orbital Zorvi planet. Existing links remain intact. */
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
  'header a.brand',
  'header a.logo',
  'header .brand'
 ];
 function makePlanet(){
  const mark=document.createElement('span');mark.className='zpv-planet';
  mark.setAttribute('aria-hidden','true');
  const ring=document.createElement('span');ring.className='zpv-ring-track';
  const star=document.createElement('span');star.className='zpv-planet-star';
  mark.append(ring,star);return mark;
 }
 function sync(){
  if(!root.classList.contains('zpv-logo-on'))root.classList.add('zpv-logo-on');
  const link=document.querySelector(selectors.join(','));
  if(!link||link.classList.contains('zf-founder-brand'))return;
  link.classList.add('zpv-logo-brand');
  const native=link.querySelector('.brand-planet');
  if(native){native.classList.add('zpv-orbiting');return;}
  if(!link.querySelector(':scope > .zpv-planet'))link.prepend(makePlanet());
 }
 function start(){
  sync();
  new MutationObserver(()=>{
   if(!root.classList.contains('zui-founder-theme'))sync();
  }).observe(root,{attributes:true,attributeFilter:['class']});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});
 else start();
})();