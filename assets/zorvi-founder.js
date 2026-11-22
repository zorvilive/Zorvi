/* Zorvi Founder Edition — account-saved theme for all members, earned OG badges. */
(() => {
  'use strict';
  const hostName = location.hostname.toLowerCase();
  const isRenderPreview = hostName === 'zorvi.onrender.com';
  if (!isRenderPreview && hostName !== 'zorvi.live' && hostName !== 'www.zorvi.live') return;
  const startsAt = Date.parse('2026-11-22T08:00:00.000Z');
  const endsAt = Date.parse('2026-11-23T08:00:00.000Z');
  const preview = isRenderPreview && new URLSearchParams(location.search).get('founderPreview') === '1';
  let state = null;
  let demoEnabled = true;
  const $ = id => document.getElementById(id);
  const make = (tag, className, html) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (html != null) element.innerHTML = html; // All strings are controlled static markup.
    return element;
  };
  const isOwner = () => Boolean(state && state.eligible); // Earned OG badge only.
  const hasThemeAccess = () => Boolean(state && state.theme_available); // All registered members.
  const isDemo = () => Boolean(preview && !hasThemeAccess());
  const themeOn = () => hasThemeAccess() ? Boolean(state.enabled) : isDemo() && demoEnabled;
  function applyTheme() {
    const root = document.documentElement;
    root.classList.toggle('zui-founder-theme', themeOn());
    if (themeOn()) root.classList.add('zui-active');
    else if (typeof window.ZorviAppearance?.sync === 'function') void window.ZorviAppearance.sync();
    syncFounderBrand();
    if (themeOn()) {
      installFounderBackground();
      installFounderHeroLighting();
      loadFounderCosmos();
    }
  }
  let cosmosRequested = false;
  function loadFounderCosmos() {
    if (cosmosRequested || !document.querySelector('.zf-animated-sky')) return;
    cosmosRequested = true;
    const script = document.createElement('script');
    script.src = '/assets/zorvi-founder-cosmos.js?v=cinematic-20261122-1';
    script.onerror = () => { cosmosRequested = false; script.remove(); };
    document.head.append(script);
  }
  // Render-only Founder countdown concept. The server's event deadline is
  // authoritative; this clock never grants or extends OG eligibility.
  const founderCountdowns=new Set();
  let founderCountdownTicker=null;
  const founderDeadline=()=>Number.isFinite(Number(state?.ends_at))
    ? Number(state.ends_at) : endsAt;
  function updateFounderCountdowns(){
    const remaining=Math.max(0,Math.ceil((founderDeadline()-Date.now())/1000));
    if(!remaining){
      founderCountdowns.forEach(node=>node.remove());
      founderCountdowns.clear();
      if(founderCountdownTicker!==null){
        clearInterval(founderCountdownTicker);
        founderCountdownTicker=null;
      }
      // The promotional registration offer disappears at the real deadline.
      $('zf-auth-promo')?.remove();
      if(!isOwner()&&!isDemo())$('zf-promo')?.remove();
      return;
    }
    const hours=Math.floor(remaining/3600);
    const minutes=Math.floor((remaining%3600)/60);
    const seconds=remaining%60;
    const values={hours,minutes,seconds};
    for(const node of founderCountdowns){
      if(!node.isConnected){founderCountdowns.delete(node);continue;}
      for(const unit of ['hours','minutes','seconds']){
        const target=node.querySelector('[data-zf-unit="'+unit+'"]');
        if(target)target.textContent=String(values[unit]).padStart(2,'0');
      }
    }
    if(!founderCountdowns.size&&founderCountdownTicker!==null){
      clearInterval(founderCountdownTicker);founderCountdownTicker=null;
    }
  }
  function mountFounderCountdown(parent){
    // Approved countdown runs on all supported Zorvi website domains.
    // Eligibility and the closing time remain server-controlled.
    if(!parent||parent.querySelector('.zf-event-countdown'))return;
    if(Date.now()<startsAt||Date.now()>=founderDeadline())return;
    const block=make('div','zf-event-countdown',
      '<div class="zf-event-countdown-top"><span class="zf-event-spark" aria-hidden="true">✦</span>'+
      '<span>FOUNDER ACCESS CLOSES IN</span><span class="zf-event-mini">NOV 23 · 12 AM PT</span></div>'+
      '<div class="zf-event-countdown-units" aria-hidden="true">'+
      '<span class="zf-event-tile"><strong data-zf-unit="hours">00</strong><small>HOURS</small></span>'+
      '<i class="zf-event-separator">:</i>'+
      '<span class="zf-event-tile"><strong data-zf-unit="minutes">00</strong><small>MINS</small></span>'+
      '<i class="zf-event-separator">:</i>'+
      '<span class="zf-event-tile"><strong data-zf-unit="seconds">00</strong><small>SECS</small></span></div>'+
      '<p class="zf-event-countdown-note">Your OG Founder badge is permanent if earned before the deadline.</p>');
    block.setAttribute('role','timer');
    block.setAttribute('aria-label','Founder promotion ends at midnight Pacific time, November 23, 2026');
    block.setAttribute('aria-live','off');
    parent.append(block);
    founderCountdowns.add(block);
    updateFounderCountdowns();
    if(founderCountdownTicker===null)
      founderCountdownTicker=setInterval(updateFounderCountdowns,1000);
    window.addEventListener('pagehide',()=>{
      if(founderCountdownTicker!==null){
        clearInterval(founderCountdownTicker);founderCountdownTicker=null;
      }
    },{once:true});
  }
  function showRegistrationBanner() {
    if (location.pathname !== '/register' || Date.now() < startsAt || Date.now() >= endsAt) return;
    const card = document.querySelector('.auth-card');
    const target = card?.querySelector('.auth-eyebrow');
    if (!card || !target || $('zf-auth-promo')) return;
    const banner = make('section','zf-auth-promo',
      '<small>✦ NOVEMBER 22 ONLY · FOUNDER EDITION</small><strong>Unlock your permanent OG status</strong>' +
      '<p>Create your Zorvi account today to receive the <em>OG Founder badge</em>, golden profile effects and the <em>exclusive Founder theme</em>. Yours to keep forever.</p>');
    card.insertBefore(banner,target);
    mountFounderCountdown(banner);
  }
  function showHomeBanner() {
    const main = $('mainContent');
    if (!main || $('zf-promo')) return;
    const eventActive = Date.now() >= startsAt && Date.now() < endsAt;
    if (!eventActive && !isOwner() && !isDemo()) return;
    const ownerText = isOwner();
    const desc = ownerText
      ? 'Your permanent badge, golden profile and exclusive theme are ready.'
      : 'Sign up today for a permanent OG badge, gold profile effects and a private theme.';
    const banner = make('section','zf-promo',
      '<div class="zf-promo-content"><div class="zf-promo-crown" aria-hidden="true">♛</div><div>' +
      '<small>'+(ownerText?'FOUNDERS EDITION · UNLOCKED':(isDemo()?'FOUNDER EDITION · PREVIEW':'24-HOUR FOUNDER EVENT · NOV 22'))+'</small>' +
      '<strong>'+(ownerText?'Welcome to the Founders Club':'Become a Zorvi OG Founder')+'</strong>' +
      '<span>'+desc+'</span></div></div>' +
      '<a href="'+(ownerText?'/profile':'/register')+'">'+(ownerText?'View my rewards':'Claim Founder rewards')+'</a>');
    main.insertBefore(banner,main.firstChild);
    mountFounderCountdown(banner);
  }
  function showProfileBadge() {
    if (!location.pathname.startsWith('/profile') || (!isOwner() && !isDemo())) return;
    const hero = document.querySelector('.profile-hero');
    const title = $('profileName');
    if (!hero || !title || $('zf-nameplate')) return;
    document.body.classList.add('zf-founder-profile');
    const plate = make('span','zf-nameplate',isDemo() ? '♛ &nbsp;OG FOUNDER · DESIGN PREVIEW' : '♛ &nbsp;OG FOUNDER · 2026');
    plate.id='zf-nameplate';
    if(isDemo())plate.dataset.preview='true';
    title.parentElement.insertBefore(plate,title);
    if (location.pathname.replace(/\/$/,'') === '/profile') {
      const detail = make('section','zf-member-box',
        '<div><strong>✦ '+(isDemo()?'Founder Edition preview':'Your Founder rewards are unlocked')+'</strong>' +
        '<p>'+(isDemo()
          ? 'This preview lets you test the badge and theme. It does not grant membership or change your saved settings.'
          : 'Permanent OG Founder badge · gold name and avatar frame · exclusive Founder theme.')+'</p></div>' +
        '<a href="/profile/settings'+(isDemo()?'?founderPreview=1':'')+'#appearance">View Founder theme</a>');
      const area = $('routeContent');
      if (area) area.parentElement.insertBefore(detail,area);
    }
  }

  // The Founder crest REPLACES the original site mark in the top header.
  // Keep the same button/link element, handlers and home-navigation behavior.
  let founderBrand = null, originalBrandMarkup = null, originalBrandLabel = null;
  const founderBrandMarkup =
    '<span class="zf-brand-sigil" aria-hidden="true">' +
      '<span class="zf-brand-ring zf-brand-ring-outer"></span>' +
      '<span class="zf-brand-ring zf-brand-ring-inner"></span>' +
      '<span class="zf-brand-star">✧</span>' +
    '</span>' +
    '<span class="zf-brand-lettering"><strong>ZORVI</strong>' +
    '<small>✦ FOUNDER’S GALAXY ✦</small></span>';
  function findSiteBrand() {
    return document.querySelector([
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
      'header .brand'
    ].join(','));
  }
  function syncFounderBrand() {
    const element = founderBrand || findSiteBrand();
    if (!element) return;
    if (!founderBrand) {
      founderBrand = element;
      originalBrandMarkup = element.innerHTML;
      originalBrandLabel = element.getAttribute('aria-label');
    }
    if (themeOn()) {
      if (!element.classList.contains('zf-founder-brand')) {
        element.innerHTML = founderBrandMarkup;
        element.classList.add('zf-founder-brand');
        element.setAttribute('aria-label','Zorvi Founder Edition — Home');
      }
    } else if (element.classList.contains('zf-founder-brand')) {
      element.classList.remove('zf-founder-brand');
      element.innerHTML = originalBrandMarkup;
      if (originalBrandLabel == null) element.removeAttribute('aria-label');
      else element.setAttribute('aria-label',originalBrandLabel);
    }
    // Remove the old oversized Founder overlay from the featured-film hero.
    document.getElementById('zf-hero-identity')?.remove();
  }
  function installFounderBackground() {
    // Use the existing BACKGROUND containers so motion stays behind all content.
    // No canvas/intervals/particles over the player, page or accessible controls.
    let host = document.querySelector('.galaxy-atmosphere, .nebula');
    if (!host) {
      host = make('div', 'zf-global-space');
      host.setAttribute('aria-hidden', 'true');
      document.body.classList.add('zf-has-global-space');
      document.body.prepend(host);
    }
    if (host.querySelector('.zf-animated-sky')) return;
    const sky = make('div','zf-animated-sky',
      '<span class="zf-aurora zf-aurora-gold"></span>' +
      '<span class="zf-aurora zf-aurora-blue"></span>' +
      '<span class="zf-aurora zf-aurora-violet"></span>' +
      '<span class="zf-cosmic-ribbon zf-cosmic-ribbon-one"></span>' +
      '<span class="zf-cosmic-ribbon zf-cosmic-ribbon-two"></span>' +
      '<span class="zf-stars zf-stars-near"></span>' +
      '<span class="zf-stars zf-stars-far"></span>' +
      '<span class="zf-shooting-star zf-shooting-star-one"></span>' +
      '<span class="zf-shooting-star zf-shooting-star-two"></span>');
    sky.setAttribute('aria-hidden','true');
    // Layer on TOP of the dark vignette; the UI itself stays above this backdrop.
    host.append(sky);
  }
  // Local hero lighting appears above artwork but below captions, buttons and poster.
  // This is NOT a logo or watermark over the featured film.
  function installFounderHeroLighting() {
    const hero = document.getElementById('heroSection');
    if (!hero || hero.querySelector('.zf-hero-atmosphere')) return;
    const lights = make('div', 'zf-hero-atmosphere',
      '<span class="zf-hero-ribbon"></span>' +
      '<span class="zf-hero-stardust"></span>' +
      '<span class="zf-hero-orbit"></span>' +
      '<span class="zf-hero-comet zf-hero-comet-one"></span>' +
      '<span class="zf-hero-comet zf-hero-comet-two"></span>' +
      '<span class="zf-hero-glimmer zf-glimmer-one"></span>' +
      '<span class="zf-hero-glimmer zf-glimmer-two"></span>' +
      '<span class="zf-hero-glimmer zf-glimmer-three"></span>');
    lights.setAttribute('aria-hidden', 'true');
    const existing = hero.querySelector('.hero-content');
    if (existing) hero.insertBefore(lights, existing);
    else hero.append(lights);
  }
  function installFounderIdentity() {
    if (!isOwner() && !isDemo() && !themeOn()) return;
    if (themeOn()) installFounderBackground();
    installFounderHeroLighting();
    syncFounderBrand();
    const profileHero = document.querySelector('.profile-hero');
    if (profileHero && !profileHero.querySelector('.zf-profile-watermark')) {
      const watermark = make('span','zf-profile-watermark','✦');
      watermark.setAttribute('aria-hidden','true');
      profileHero.append(watermark);
    }
  }
  function mountThemeCard() {
    if ((!hasThemeAccess() && !isDemo()) || location.pathname !== '/profile/settings') return false;
    const studio = document.querySelector('#zuiAppearancePane .zui-studio');
    const footer = studio?.querySelector('.zui-studio-footer');
    if (!studio || !footer) return false;
    if ($('zf-theme-option')) return true;
    const card = make('section','zf-theme-option',
      '<div class="zf-theme-visual"><div class="zf-theme-emblem" aria-hidden="true"><span>✦</span></div><div>' +
      '<small>✦ THE FIRST LIGHT · '+(isDemo()?'DESIGN PREVIEW':(isOwner()?'OG FOUNDER EDITION':'AVAILABLE TO ALL ZORVI MEMBERS'))+'</small>' +
      '<strong>Founder’s Galaxy — Ascendant</strong><p>Golden nebulae, orbiting constellations, midnight-sapphire panels and cinematic motion. Available to all registered members; your OG Founder badge remains an earned reward.</p></div></div>' +
      '<button type="button" id="zf-theme-switch"></button><div class="zf-theme-feedback" id="zf-theme-feedback" role="status" aria-live="polite"></div>');
    card.id='zf-theme-option';
    studio.insertBefore(card,footer);
    const button = $('zf-theme-switch');
    const feedback = $('zf-theme-feedback');
    const repaint = () => { button.textContent=themeOn()?'Use original appearance':(isDemo()?'Preview Founder theme':'Activate Founder theme'); };
    repaint();
    button.addEventListener('click',async () => {
      button.disabled=true;
      feedback.textContent='';
      try {
        if (isDemo()) demoEnabled=!demoEnabled;
        else {
          const response = await fetch('/api/founder/theme',{
            method:'PUT',credentials:'same-origin',cache:'no-store',
            headers:{'Content-Type':'application/json'},body:JSON.stringify({enabled:!state.enabled})
          });
          const data = await response.json().catch(()=>({}));
          if(!response.ok)throw new Error(data.error||'Could not save theme. Try again.');
          state.enabled=Boolean(data.enabled);
        }
        applyTheme();
        repaint();
        feedback.textContent=isDemo()?'Preview updated. Nothing was saved.':(themeOn()?'Founder theme saved to your account.':'Original appearance restored.');
      } catch(error){ feedback.textContent=error.message||'Could not update theme.'; }
      finally{button.disabled=false;}
    });
    return true;
  }
  function waitForThemeCard() {
    if (mountThemeCard()) return;
    if (location.pathname !== '/profile/settings') return;
    const target = $('routeContent') || document.body;
    const observer = new MutationObserver(() => { if(mountThemeCard())observer.disconnect(); });
    observer.observe(target,{childList:true,subtree:true});
    window.addEventListener('pagehide',()=>observer.disconnect(),{once:true});
  }
  async function boot() {
    let data;
    try {
      const response=await fetch('/api/founder/status',{credentials:'same-origin',cache:'no-store'});
      if (!response.ok) return;
      data=await response.json();
    } catch(_) { return; }
    state=data;
    showRegistrationBanner();
    showHomeBanner();
    showProfileBadge();
    installFounderIdentity();
    applyTheme();
    // Appearance Studio can finish its own asynchronous sync after this addon.
    // Keep the preview active without overwriting the user's saved preferences.
    const root = document.documentElement;
    new MutationObserver(() => {
      if (themeOn() && !root.classList.contains('zui-active')) root.classList.add('zui-active');
    }).observe(root, { attributes:true, attributeFilter:['class'] });
    waitForThemeCard();
    window.addEventListener('zorvi:appearance-changed',()=>{
      if(themeOn())requestAnimationFrame(()=>document.documentElement.classList.add('zui-active'));
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>void boot(),{once:true});
  else void boot();
})();
