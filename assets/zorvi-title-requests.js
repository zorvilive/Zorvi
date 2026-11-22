'use strict';
/* Zorvi title suggestions — unobtrusive footer entry and accessible dialog. */
(() => {
  function init() {
    if (document.querySelector('.tv-interface,.zorvi-tv-app') || document.body.classList.contains('tv-playing')) return;
    if (document.querySelector('#zrequest-dialog')) return;
    const help = document.querySelector('.zhelp-widget');
    const fallback = document.querySelector('.zchristmas-controls');
    const holder = help || fallback;
    const makeTrigger = (className, label) => {
      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = className;
      trigger.textContent = label;
      trigger.dataset.zrequestOpen = '';
      trigger.setAttribute('aria-haspopup','dialog');
      trigger.setAttribute('aria-expanded','false');
      trigger.setAttribute('aria-controls','zrequest-dialog');
      return trigger;
    };
    if (holder) {
      const trigger = makeTrigger('zrequest-trigger', '✦ Request');
      const next = holder.querySelector('.zhelp-donate, .zhelp-toggle, .zchristmas-donate-link, .zchristmas-help-link');
      if (next) holder.insertBefore(trigger,next);
      else holder.append(trigger);
    }
    // Phones get a single compact action before the browse content, not another
    // floating group that covers the movie artwork and watch controls.
    if (document.body.classList.contains('zorvi-browse-page')) {
      const home = document.createElement('div');
      home.className = 'zrequest-mobile-shortcut';
      home.setAttribute('aria-label','Requests');
      const donate = document.createElement('a');
      donate.className = 'zrequest-mobile-donate';
      donate.href = '/support';
      donate.textContent = '♡ Donate';
      donate.setAttribute('aria-label', 'Donate to support Zorvi');
      home.append(donate, makeTrigger('zrequest-mobile-action','✦ Request'));
      const main = document.querySelector('#mainContent, .main-stage');
      if (main) main.insertAdjacentElement('beforebegin',home);
    }

    const overlay = document.createElement('div');
    overlay.className = 'zrequest-overlay';
    overlay.hidden = true;
    overlay.innerHTML = `
      <section class="zrequest-dialog" id="zrequest-dialog" role="dialog" aria-modal="true" aria-labelledby="zrequest-title" aria-describedby="zrequest-description" tabindex="-1">
        <header class="zrequest-head">
          <div><div class="zrequest-eyebrow">YOUR WISHLIST · ZORVI</div><h2 id="zrequest-title">Make a request<span>.</span></h2></div>
          <button type="button" class="zrequest-close" aria-label="Close request dialog">×</button>
        </header>
        <p id="zrequest-description" class="zrequest-intro">Want something added to Zorvi? Request a movie, TV series, or new website feature.</p>
        <form class="zrequest-form" novalidate>
          <fieldset class="zrequest-kind"><legend>What would you like to see?</legend>
            <label><input type="radio" name="media_type" value="movie" checked><span>🎬 Movie</span></label>
            <label><input type="radio" name="media_type" value="tv"><span>▤ TV series</span></label>
            <label><input type="radio" name="media_type" value="feature"><span>✦ Feature</span></label>
          </fieldset>
          <label class="zrequest-label" id="zrequest-name-label" for="zrequest-name">Title <span>*</span></label>
          <input id="zrequest-name" name="title" type="text" maxlength="140" minlength="2" placeholder="Movie or series name" autocomplete="off" required>
          <div class="zrequest-row">
            <div class="zrequest-year-field"><label class="zrequest-label" for="zrequest-year">Release year <small>(optional)</small></label><input id="zrequest-year" name="release_year" type="text" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" placeholder="e.g. 2024"></div>
            <div><label class="zrequest-label" for="zrequest-note">Extra details <small>(optional)</small></label><input id="zrequest-note" name="note" type="text" maxlength="350" placeholder="Which version or season?"></div>
          </div>
          <p class="zrequest-feedback" id="zrequest-feedback" role="status" aria-live="polite"></p>
          <button class="zrequest-submit" type="submit">Request <span aria-hidden="true">↗</span></button>
          <p class="zrequest-fineprint">Requests are reviewed by the Zorvi team. Availability isn't guaranteed. Sign in to submit.</p>
        </form>
      </section>`;
    document.body.append(overlay);

    const dialog = overlay.querySelector('.zrequest-dialog');
    const closeButton = overlay.querySelector('.zrequest-close');
    const form = overlay.querySelector('form');
    const titleInput = overlay.querySelector('[name="title"]');
    const feedback = overlay.querySelector('#zrequest-feedback');
    const submit = overlay.querySelector('.zrequest-submit');
    const kindInputs = [...form.querySelectorAll('input[name="media_type"]')];
    const yearField = form.querySelector('.zrequest-year-field');
    const yearInput = form.elements.release_year;
    const nameLabel = overlay.querySelector('#zrequest-name-label');
    const noteInput = form.elements.note;
    const noteLabel = overlay.querySelector('label[for="zrequest-note"]');
    function syncRequestKind() {
      const isFeature = form.elements.media_type.value === 'feature';
      yearField.hidden = isFeature;
      yearInput.disabled = isFeature;
      if (isFeature) yearInput.value = '';
      nameLabel.innerHTML = isFeature ? 'Feature name <span>*</span>' : 'Title <span>*</span>';
      titleInput.placeholder = isFeature ? 'e.g. Download history or playback settings' : 'Movie or series name';
      noteLabel.innerHTML = isFeature ? 'Describe your idea <small>(optional)</small>' : 'Extra details <small>(optional)</small>';
      noteInput.placeholder = isFeature ? 'What should this feature do?' : 'Which version or season?';
    }
    kindInputs.forEach(input => input.addEventListener('change', syncRequestKind));
    syncRequestKind();
    let sending = false;
    let restoreFocus = null;

    function close() {
      if (sending) return;
      overlay.hidden = true;
      document.body.classList.remove('zrequest-open');
      document.querySelectorAll('[data-zrequest-open]').forEach(el => el.setAttribute('aria-expanded','false'));
      if (restoreFocus && restoreFocus.isConnected && restoreFocus.getClientRects().length) restoreFocus.focus({preventScroll:true});
      else document.querySelector('.zrequest-mobile-action,.zrequest-trigger')?.focus({preventScroll:true});
    }
    function open() {
      restoreFocus = document.activeElement;
      overlay.hidden = false;
      document.body.classList.add('zrequest-open');
      document.querySelectorAll('[data-zrequest-open]').forEach(el => el.setAttribute('aria-expanded','true'));
      feedback.textContent = '';
      feedback.classList.remove('zrequest-error');
      titleInput.focus();
    }
    // Delegation works for the homepage shortcut, desktop pill and More menu.
    // The More menu link remains a functional /?request=1 fallback without JS.
    document.addEventListener('click', event => {
      const control = event.target.closest?.('[data-zrequest-open]');
      if (!control || !control.isConnected) return;
      event.preventDefault();
      if (!overlay.hidden) return;
      open();
    });
    closeButton.addEventListener('click',close);
    overlay.addEventListener('click', event => { if(event.target===overlay)close(); });
    // Navigating from another Zorvi page through the More menu opens the request
    // directly on the homepage and removes the query parameter afterwards.
    const params = new URLSearchParams(location.search);
    if (params.get('request') === '1') {
      params.delete('request');
      const query = params.toString();
      history.replaceState(history.state, '', location.pathname + (query ? '?' + query : '') + location.hash);
      open();
    }
    overlay.addEventListener('keydown', event => {
      if (event.key==='Escape') {event.preventDefault();close();return;}
      if (event.key!=='Tab') return;
      const targets = [...dialog.querySelectorAll('button:not([disabled]),input:not([disabled]),a[href]')].filter(x=>x.offsetParent!==null);
      if (!targets.length) { event.preventDefault();dialog.focus();return; }
      if (event.shiftKey && document.activeElement===targets[0]) {event.preventDefault(); targets[targets.length-1].focus();}
      else if (!event.shiftKey && document.activeElement===targets[targets.length-1]) {event.preventDefault();targets[0].focus();}
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (sending) return;
      const title=titleInput.value.trim();
      const year=form.elements.release_year.disabled ? '' : form.elements.release_year.value.trim();
      const note=form.elements.note.value.trim();
      feedback.classList.remove('zrequest-error');
      if(title.length < 2 || title.length > 140){feedback.textContent='Please enter a title between 2 and 140 characters.';titleInput.focus();return;}
      if(year && (!/^\d{4}$/.test(year) || Number(year)<1888 || Number(year)>2100)) {feedback.textContent='Enter a valid four-digit release year, or leave it blank.';form.elements.release_year.focus();return;}
      if(note.length>350){feedback.textContent='Extra details must be 350 characters or fewer.';return;}
      sending=true;submit.disabled=true;submit.textContent='Sending…';feedback.textContent='';
      try {
        const response=await fetch('/api/title-requests',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({title,media_type:form.elements.media_type.value,release_year:year?Number(year):null,note})});
        const data=await response.json().catch(()=>({}));
        if(!response.ok) {
          if(response.status===401) { feedback.innerHTML='Please <a href="/login?return=%2F">sign in</a> to send a request.'; }
          else {feedback.textContent=data.error||'Could not submit your request. Please try again.';}
          feedback.classList.add('zrequest-error');return;
        }
        form.reset();
        syncRequestKind();
        feedback.textContent='Request sent! Thank you — the Zorvi team will review it.';
        feedback.classList.remove('zrequest-error');
      } catch {
        feedback.textContent='Connection problem. Your request was not confirmed; please try again.';
        feedback.classList.add('zrequest-error');
      } finally {sending=false;submit.disabled=false;submit.innerHTML='Request <span aria-hidden="true">↗</span>';}
    });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
