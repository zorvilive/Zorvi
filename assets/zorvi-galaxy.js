'use strict';
/* Animated background for Zorvi browse pages. Intentionally never overlays player content. */
(() => {
  function initialize() {
    const scene=document.querySelector('.galaxy-atmosphere');
    if (!scene || scene.querySelector('.zgalaxy-starfield')) return;
    if (document.querySelector('.tv-interface,.zorvi-tv-app') || document.body.classList.contains('tv-playing')) return;
    const nebula=document.createElement('div');
    const stars=document.createElement('div');
    const meteors=document.createElement('div');
    nebula.className='zgalaxy-nebula';
    stars.className='zgalaxy-starfield';
    meteors.className='zgalaxy-meteors';
    [nebula,stars,meteors].forEach(el=>el.setAttribute('aria-hidden','true'));
    const mobile=window.matchMedia('(max-width:680px)').matches;
    const count=mobile?28:74;
    const colors=['#ffffff','#ddceff','#c0e9ff','#ffcbef','#a8a7ff'];
    // Seeded placement: stars do not jump to new positions after refreshing.
    let seed=8347291;
    const rnd=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
    for(let i=0;i<count;i++) {
      const star=document.createElement('span');
      star.className='zgalaxy-star'+(i%11===0?' is-bright':'');
      const size=i%11===0 ? 2.8+rnd()*1.8 : 1.2+rnd()*1.7;
      star.style.setProperty('--galaxy-x',(rnd()*98+1).toFixed(2)+'%');
      star.style.setProperty('--galaxy-y',(rnd()*96+2).toFixed(2)+'%');
      star.style.setProperty('--galaxy-size',size.toFixed(1)+'px');
      star.style.setProperty('--galaxy-color',colors[Math.floor(rnd()*colors.length)]);
      star.style.setProperty('--galaxy-opacity',(0.55+rnd()*0.42).toFixed(2));
      star.style.setProperty('--galaxy-twinkle',(3+rnd()*6).toFixed(2)+'s');
      star.style.setProperty('--galaxy-float',(16+rnd()*20).toFixed(2)+'s');
      star.style.setProperty('--galaxy-delay',(-rnd()*15).toFixed(2)+'s');
      stars.append(star);
    }
    if(!mobile){
      for(let i=0;i<2;i++){
        const meteor=document.createElement('span');
        meteor.className='zgalaxy-meteor';
        meteor.style.setProperty('--meteor-x',(70+i*18)+'%');
        meteor.style.setProperty('--meteor-y',(12+i*26)+'%');
        meteor.style.setProperty('--meteor-delay',(i*9.5)+'s');
        meteors.append(meteor);
      }
    }
    scene.append(nebula,stars,meteors);
    const onVisibility=()=>scene.classList.toggle('zgalaxy-paused',document.hidden);
    document.addEventListener('visibilitychange',onVisibility);
    onVisibility();
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',initialize,{once:true});
  else initialize();
})();
