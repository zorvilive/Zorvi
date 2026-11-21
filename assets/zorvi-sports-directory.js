'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const views = new Set(['all', 'live', 'schedule', 'channels', 'ppv']);
  const limits = new Map();
  const localTime = new Intl.DateTimeFormat(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
  });
  const alphabetic = (a, b) => a.localeCompare(b);
  const byStart = (a, b) => (a.start || '9999').localeCompare(b.start || '9999') || alphabetic(a.title, b.title);
  let entries = [];
  let raptorEntries = [];
  let discoveredPpv = [];
  const PPV_SEEN_KEY = 'zorvi-ppv-seen-v2';
  let newPpv = [];
  function readSeen() {
    try { const ids=JSON.parse(localStorage.getItem(PPV_SEEN_KEY));
      return Array.isArray(ids)?new Set(ids.filter(x=>typeof x==='string').slice(-500)):null;
    } catch {return null;}
  }
  function saveSeen(ids) {
    try {localStorage.setItem(PPV_SEEN_KEY,JSON.stringify([...ids].slice(-500)));} catch {}
  }
  let seenPpv = readSeen();
  function rebuildEntries() {
    // Distinct source IDs avoid multiple Watch actions for a single event.
    const merged = new Map();
    for(const e of [...raptorEntries,...discoveredPpv]) { if(e?.id && !merged.has(e.id))merged.set(e.id,e); }
    entries = [...merged.values()];
  }
  function updatePpvNotice() {
    const ppvs=entries.filter(e=>e.ppv && !e.channel && e.start && Date.parse(e.start)>Date.now()-12*3600e3);
    const keys=ppvs.map(e=>e.id);
    if(seenPpv === null){seenPpv = new Set(keys);saveSeen(seenPpv);return;}
    newPpv = ppvs.filter(e=>!seenPpv.has(e.id)).slice(0,30);
    const notice=$('zliveNewPPV');
    const count=$('zliveNewPPVCount');
    if(notice && count){
      count.textContent=newPpv.length ? newPpv.length+' newly listed PPV event'+(newPpv.length===1?'':'s') : '';
      notice.hidden=!newPpv.length;
    }
    const ppvButton=document.querySelector('#views button[data-view="ppv"]');
    if(ppvButton){
      ppvButton.textContent = newPpv.length?'PPV · '+newPpv.length+' new':'PPV';
    }
  }
  function acknowledgePpv() {
    if(!seenPpv)seenPpv=new Set();
    for(const e of entries.filter(e=>e.ppv))seenPpv.add(e.id);
    saveSeen(seenPpv);newPpv=[];updatePpvNotice();
  }

  let view = 'all';
  let sport = '';
  let loaded = false;
  let loading = false;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function readLocation() {
    const params = new URLSearchParams(location.search);
    const requested = params.get('view');
    view = ['tv', 'uk'].includes(requested) ? 'channels' : views.has(requested) ? requested : 'all';
    sport = params.get('sport') || '';
    if (sport === 'Hockey') sport = 'Ice Hockey';
  }

  function listingUrl() {
    const url = new URL('/sports-ppv', location.origin);
    if (view !== 'all') url.searchParams.set('view', view);
    if (sport) url.searchParams.set('sport', sport);
    return url;
  }

  function renderRow(entry) {
    const row = element('article', 'row');
    const date = entry.start ? localTime.format(new Date(entry.start)) : '';
    const when = entry.live ? 'Live' : entry.channel ? '24/7' : date || 'Time TBD';
    const details = element('div', 'event-text');
    details.append(element('span', 'match-title', entry.title));
    const meta = [...new Set([entry.category, entry.league, entry.ppv ? 'PPV event' : '', entry.broadcast].filter(Boolean))].join(' · ');
    if (meta) details.append(element('span', 'match-meta', meta));
    row.append(element('span', entry.live ? 'when live' : 'when', when), details);
    if (entry.video && (entry.live || entry.channel)) {
      const link = element('a', 'watch', 'Watch');
      const url = listingUrl();
      url.searchParams.set('watch', 'raptor:' + entry.id);
      link.href = url.pathname + url.search;
      link.setAttribute('aria-label', 'Watch ' + entry.title);
      row.append(link);
    } else if(entry.detailsUrl && /^https:\/\//.test(entry.detailsUrl)) {
      const info=element('a','watch',entry.live?'Event details':'Event info');
      info.href=entry.detailsUrl;info.target='_blank';info.rel='noopener noreferrer';
      row.append(info);
    } else if (entry.live || entry.channel) {
      row.append(element('span', 'status', 'No player'));
    } else if(entry.ppv) {
      row.append(element('span','status','Upcoming'));
    }
    return row;
  }

  function renderGroup(host, label, rows) {
    if (!rows.length) return;
    const section = element('section', 'group');
    const heading = element('h2', '', label);
    heading.append(element('span', 'count', String(rows.length)));
    const list = element('div', 'rows');
    let limit = limits.get(label) || 8;
    for (const entry of rows.slice(0, limit)) list.append(renderRow(entry));
    section.append(heading, list);
    if (rows.length > limit) {
      const more = element('button', 'action more', 'Show more ' + label.toLowerCase());
      more.type = 'button';
      more.addEventListener('click', () => {
        const next = Math.min(rows.length, limit + 16);
        for (const entry of rows.slice(limit, next)) list.append(renderRow(entry));
        limit = next;
        limits.set(label, next);
        if (next === rows.length) more.remove();
      });
      section.append(more);
    }
    host.append(section);
  }

  function render() {
    const host = $('groups');
    host.replaceChildren();
    for (const button of $('views').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    }
    const scoped = entries.filter(entry => {
      if (view === 'channels') return entry.channel;
      if (view === 'live') return entry.live && !entry.channel;
      if (view === 'schedule') return !entry.live && !entry.channel;
      if (view === 'ppv') return entry.ppv;
      return true;
    });
    const sports = [...new Set(scoped.map(entry => entry.category).filter(Boolean))].sort(alphabetic);
    if (sport && !sports.includes(sport)) sports.push(sport);
    const filters = $('sportFilters');
    filters.replaceChildren();
    for (const name of ['', ...sports]) {
      const button = element('button', '', name || 'All sports');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(sport === name));
      button.addEventListener('click', () => {
        sport = name;
        limits.clear();
        history.replaceState(null, '', listingUrl());
        render();
        [...filters.children].find(item => item.getAttribute('aria-pressed') === 'true')?.focus();
      });
      filters.append(button);
    }
    const search = $('eventSearch').value.trim().toLowerCase();
    const visible = scoped.filter(entry => (!sport || entry.category === sport) &&
      [entry.title, entry.category, entry.league].join(' ').toLowerCase().includes(search));
    if (!visible.length) {
      if (loaded) host.append(element('p', 'empty', 'No listings match these filters.'));
      return;
    }
    if (view === 'ppv') {
      renderGroup(host, 'Pay-per-view', visible.sort(byStart));
      return;
    }
    const live = visible.filter(entry => entry.live && !entry.channel);
    const scheduled = visible.filter(entry => !entry.live && !entry.channel);
    const channels = visible.filter(entry => entry.channel);
    renderGroup(host, 'Live now', live.sort(byStart));
    for (const category of [...new Set(scheduled.map(entry => entry.category || 'Other sports'))].sort(alphabetic)) {
      renderGroup(host, category, scheduled.filter(entry => (entry.category || 'Other sports') === category).sort(byStart));
    }
    renderGroup(host, '24/7 channels', channels.sort((a, b) => alphabetic(a.title, b.title)));
  }

  async function fetchJson(url) {
    const response = await fetch(url, { signal: AbortSignal.timeout(18_000) });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Unable to load this page.');
    return data;
  }

  async function refresh() {
    if (loading || document.hidden) return;
    loading = true;
    const status = $('listingStatus');
    if(!loaded)status.textContent='Loading sports and PPV listings…';
    try {
      // Existing live listings keep their current provider; publicly announced
      // PPV metadata is merged independently, so a failed stream feed does not
      // erase upcoming event announcements (and vice versa).
      const [liveResult, ppvResult]=await Promise.allSettled([
        fetchJson('/api/sports/raptor'),
        fetchJson('/api/sports/updates')
      ]);
      if(liveResult.status==='fulfilled' && Array.isArray(liveResult.value.entries))
        raptorEntries=liveResult.value.entries;
      if(ppvResult.status==='fulfilled' && Array.isArray(ppvResult.value.ppv)) {
        discoveredPpv=ppvResult.value.ppv.map(e=>({
          id:'official:'+e.id, title:e.title, category:e.sport || 'Sports',
          league:e.league || '', start:e.start, channel:false,
          live:e.status==='live', ppv:true, video:false,
          broadcast:e.broadcast || '', detailsUrl:e.detailsUrl || null
        }));
      }
      if(liveResult.status==='rejected' && ppvResult.status==='rejected' && !loaded)
        throw new Error('Sports data providers unavailable');
      rebuildEntries();
      loaded=true;
      updatePpvNotice();
      render();
      if(liveResult.status==='rejected' || ppvResult.status==='rejected')
        status.textContent='Showing available listings; one event source is temporarily unavailable.';
      else status.textContent='Listings update automatically · Last checked '+new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
    } catch {
      const retry = element('button', 'action', 'Retry');
      retry.type = 'button';retry.addEventListener('click',refresh);
      status.replaceChildren(loaded?'Showing recently loaded listings. ':'Event listings are temporarily unavailable. ', retry);
    } finally {loading=false;}
  }

  async function watch(id) {
    $('directory').hidden = true;
    $('viewer').hidden = false;
    const url = new URL(location.href);
    $('backLink').href = listingUrl().href;
    $('watchTitle').textContent = url.searchParams.get('title')?.slice(0, 160) || 'Live player';
    const stage = $('watchStage');
    try {
      if (!id.startsWith('raptor:')) throw Error('This watch link is from the previous lineup. Choose a listing from Sports.');
      const { entry, embed } = await fetchJson('/api/sports/raptor/' + encodeURIComponent(id.slice(7)));
      $('watchTitle').textContent = entry.title;
      $('watchMeta').textContent = [entry.category, entry.league].filter(Boolean).join(' · ');
      if (!embed) throw Error('This listing does not have a player available.');
      const playerUrl = new URL(embed);
      if (playerUrl.origin !== 'https://ntv.st' || playerUrl.pathname !== '/embed') throw Error('The player is unavailable.');
      const frame = element('iframe');
      frame.title = entry.title + ' player';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.src = playerUrl.href;
      stage.replaceChildren(frame);
    } catch (error) {
      stage.replaceChildren(element('p', '', error.message));
    }
  }

  readLocation();
  const id = new URLSearchParams(location.search).get('watch');
  if (id !== null) {
    void watch(id);
    return;
  }
  $('views').addEventListener('click', event => {
    const button = event.target.closest('button[data-view]');
    if (!button) return;
    view = button.dataset.view;
    sport = '';
    limits.clear();
    history.replaceState(null, '', listingUrl());
    render();
  });
  $('eventSearch').addEventListener('input', () => {
    limits.clear();
    render();
  });
  // Clicking a new-PPV notification opens the PPV filter without interrupting playback.
  $('zliveViewPPV')?.addEventListener('click',()=>{
    view='ppv';sport='';limits.clear();acknowledgePpv();
    history.replaceState(null,'',listingUrl());render();
    $('views').scrollIntoView({behavior:'smooth',block:'nearest'});
  });
  $('zliveDismissPPV')?.addEventListener('click',acknowledgePpv);
  render();
  void refresh();
  const updateTimer=setInterval(()=>{if(!document.hidden)void refresh();},60_000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
  window.addEventListener('focus',()=>{if(!document.hidden)void refresh();});
  window.addEventListener('pagehide',()=>clearInterval(updateTimer),{once:true});
})();
