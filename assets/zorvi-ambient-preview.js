/* More animated Zorvi backgrounds — preview ONLY.
   A single inert decorative layer; no canvas loop or DOM observer.
   Keeps playback, the Founder cosmos, Christmas, themes and navigation untouched. */
(() => {
  'use strict';
  if(location.hostname.toLowerCase() !== 'zorvi.onrender.com') return;
  function mount(){
    const body=document.body;
    if(!body || body.classList.contains('zresp-tv') ||
      body.classList.contains('tv-playing') ||
      document.querySelector('.tv-interface,.zorvi-tv-app')) return;
    if(body.querySelector(':scope > .zambient-atmosphere'))return;

    const host=document.createElement('div');
    host.className='zambient-atmosphere';
    host.setAttribute('aria-hidden','true');
    host.setAttribute('role','presentation');

    const names=[
      'za-cloud za-cloud-a','za-cloud za-cloud-b','za-cloud za-cloud-c',
      'za-stars za-stars-a','za-stars za-stars-b',
      'za-comet za-comet-a','za-comet za-comet-b'
    ];
    const fragment=document.createDocumentFragment();
    for(const className of names){
      const element=document.createElement('span');
      element.className=className;
      fragment.append(element);
    }
    host.append(fragment);
    body.append(host);
    document.documentElement.classList.add('zambient-on');
  }
  if(document.readyState==='loading')
    document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();