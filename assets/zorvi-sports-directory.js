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
    const url = new URL('/sports', location.origin);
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
    const meta = [...new Set([entry.category, entry.league].filter(Boolean))].join(' · ');
    if (meta) details.append(element('span', 'match-meta', meta));
    row.append(element('span', entry.live ? 'when live' : 'when', when), details);
    if (entry.video && (entry.live || entry.channel)) {
      const link = element('a', 'watch', 'Watch');
      const url = listingUrl();
      url.searchParams.set('watch', 'raptor:' + entry.id);
      link.href = url.pathname + url.search;
      link.setAttribute('aria-label', 'Watch ' + entry.title);
      row.append(link);
    } else if (entry.live || entry.channel) {
      row.append(element('span', 'status', 'Unavailable'));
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
    if (loading) return;
    loading = true;
    const status = $('listingStatus');
    status.replaceChildren('Refreshing listings…');
    try {
      const data = await fetchJson('/api/sports/raptor');
      entries = data.entries;
      loaded = true;
      status.textContent = '';
      render();
    } catch {
      const retry = element('button', 'action', 'Retry');
      retry.type = 'button';
      retry.addEventListener('click', refresh);
      status.replaceChildren(loaded ? 'Showing the last loaded schedule. ' : 'Sports listings are temporarily unavailable. ', retry);
    } finally {
      loading = false;
    }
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
  render();
  void refresh();
  setInterval(() => { if (!document.hidden) void refresh(); }, 60_000);
})();
