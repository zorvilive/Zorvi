/* More animated Zorvi backgrounds — for Zorvi supported web hosts.
   A single inert decorative layer; no canvas loop or DOM observer.
   Keeps playback, the Founder cosmos, Christmas, themes and navigation untouched. */
(() => {
  'use strict';
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) return;
  const phone = ['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()) && matchMedia('(max-width:760px), (max-width:1000px) and (max-height:560px) and (pointer:coarse)');
  function mount(){
    if (phone && phone.matches) {
      document.querySelector('body > .zambient-atmosphere')?.remove();
      document.documentElement.classList.remove('zambient-on');
      return;
    }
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
      'za-comet za-comet-a','za-comet za-comet-b','za-comet za-comet-c'
    ];
    const fragment=document.createDocumentFragment();
    for(const className of names){
      const element=document.createElement('span');
      element.className=className;
      fragment.append(element);
    }
    // A few tiny independent stars create constant spatial motion.
    // Stable parameters avoid timers and keep this inexpensive on mobile.
    const starlets=[
      [8,24,9,-5,2.3,30],[17,61,11,-2,1.7,23],[37,45,8.5,-6,2.1,28],
      [53,16,12,-4.3,1.7,27],[62,70,9.5,-1.4,2.5,34],[75,31,13,-8,1.7,21],
      [87,58,8.2,-4,2.2,32],[24,84,11.5,-9,1.6,19],
      [43,73,10.3,-7,1.8,21],[71,13,8.7,-3,2.5,34],
      [12,48,12.5,-10,1.6,27],[85,84,10.7,-5.7,2,23]
    ];
    starlets.forEach(([x,y,speed,delay,size,tail])=>{
      const star=document.createElement('span');
      star.className='za-flying-star';
      star.style.setProperty('--za-fly-x',x+'%');
      star.style.setProperty('--za-fly-y',y+'%');
      star.style.setProperty('--za-fly-speed',speed+'s');
      star.style.setProperty('--za-fly-delay',delay+'s');
      star.style.setProperty('--za-fly-size',size+'px');
      star.style.setProperty('--za-tail',tail+'px');
      fragment.append(star);
    });
    host.append(fragment);
    body.append(host);
    document.documentElement.classList.add('zambient-on');
  }
  if (phone) phone.addEventListener('change', mount);
  if(document.readyState==='loading')
    document.addEventListener('DOMContentLoaded',mount,{once:true});
  else mount();
})();