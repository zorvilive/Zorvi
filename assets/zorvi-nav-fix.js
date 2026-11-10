'use strict';
/* Make the existing Zorvi avatar a real Profile / Login navigation control.
   Keeps the original authentication implementation unchanged. */
(() => {
  const avatar=document.getElementById('openAccount');
  if(!avatar)return;
  const fixLabel=()=>{
    avatar.setAttribute('aria-label','Open Zorvi profile');
    // app.js used to set title to the user's email. Remove it even when
    // a later sign-in/session refresh tries to set it again.
    if(avatar.hasAttribute('title'))avatar.removeAttribute('title');
  };
  fixLabel();
  new MutationObserver(fixLabel).observe(avatar,{attributes:true,attributeFilter:['title']});
  // Profile extension added an extra link. Keep the header uncluttered.
  document.querySelectorAll('.z-profile-link').forEach(link=>link.hidden=true);
  document.addEventListener('click',event=>{
    const hit=event.target.closest?.('#openAccount');if(!hit)return;
    event.preventDefault();event.stopImmediatePropagation();
    avatar.disabled=true;
    fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'})
      .then(response=>response.ok?response.json():{user:null})
      .then(data=>{location.assign(data.user?'/profile':'/login');})
      .catch(()=>{location.assign('/login');})
      .finally(()=>{avatar.disabled=false;});
  },true);
})();
