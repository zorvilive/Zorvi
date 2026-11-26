'use strict';
(() => {
  const $ = id => document.getElementById(id);
  function node(tag, label) {
    const el = document.createElement(tag);
    if (label) el.textContent = label;
    return el;
  }
  function link(label, href) {
    const el = node('a', label);
    el.href = href;
    return el;
  }
  function action(label, handler) {
    const el = node('button', label);
    el.type = 'button';
    el.addEventListener('click', handler);
    return el;
  }
  async function api(path, method = 'GET', data) {
    const response = await fetch(path, {
      method, cache: 'no-store', signal: AbortSignal.timeout(45000),
      ...(data && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    });
    const result = response.status === 204 ? {} : await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(result.error || 'Try again shortly.'), { status: response.status });
    return result;
  }
  const login = () => '/login?return=' + encodeURIComponent(location.pathname + location.search);
  const watch = ep => '/watch/tv/' + ep.id + '?season=' + ep.season + '&episode=' + ep.episode;

  const hub = $('sharedLists');
  if (hub) {
    const status = $('sharedStatus');
    const content = $('sharedContent');
    const publicId = location.pathname.split('/').filter(Boolean)[1];
    async function showLists() {
      status.textContent = '';
      content.replaceChildren();
      if (publicId) {
        const list = await api('/api/shared-lists/' + publicId);
        hub.querySelector('h1').textContent = list.title;
        content.append(action('Save this list', async event => {
          const button = event.currentTarget;
          button.disabled = true;
          try {
            await api('/api/shared-lists/' + publicId + '/save', 'PUT');
            status.textContent = 'Saved to your shared watchlists.';
          } catch (error) {
            button.disabled = false;
            if (error.status === 401) location.assign(login());
            else status.textContent = error.message;
          }
        }), action('Copy public link', async () => {
          try {
            await navigator.clipboard.writeText(location.href);
            status.textContent = 'Public link copied.';
          } catch { status.textContent = 'Copy the address from your browser to share this list.'; }
        }), link('My shared watchlists', '/lists'));
        const entries = node('ul');
        for (const item of list.items) {
          const [type, id] = item.id.split('-');
          const row = node('li');
          row.append(link(item.title, (type === 'tv' ? '/series/' : '/movie/') + id));
          entries.append(row);
        }
        content.append(entries);
        return;
      }
      const [lists, saved] = await Promise.all([api('/api/shared-lists'), api('/api/watchlist')]);
      const entries = node('ul');
      for (const list of lists.results) {
        const row = node('li');
        row.append(link(list.title, '/lists/' + list.id), action(list.owned ? 'Unpublish' : 'Remove saved list', async event => {
          if (list.owned && !confirm('Unpublish this list? Its shared link will stop working.')) return;
          const button = event.currentTarget;
          button.disabled = true;
          try { await api('/api/shared-lists/' + list.id, 'DELETE'); row.remove(); }
          catch (error) { status.textContent = error.message; button.disabled = false; }
        }));
        entries.append(row);
      }
      content.append(entries, node('h2', 'Publish a watchlist'));
      if (!saved.results.length) {
        content.append(node('p', 'Save some movies or series to My List first.'), link('Go to My List', '/my-list'));
        return;
      }
      const form = node('form');
      const title = node('input');
      title.required = true;
      title.maxLength = 80;
      title.placeholder = 'List name';
      title.setAttribute('aria-label', 'List name');
      const choices = node('fieldset');
      choices.append(node('legend', 'Choose up to 50 titles from My List'));
      for (const item of saved.results) {
        const label = node('label');
        const input = node('input');
        input.type = 'checkbox';
        input.value = item.id;
        label.append(input, document.createTextNode(item.title));
        choices.append(label);
      }
      const submit = node('button', 'Publish public link');
      form.append(title, choices, submit);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const ids = [...choices.querySelectorAll(':checked')].map(input => input.value);
        submit.disabled = true;
        try {
          const list = await api('/api/shared-lists', 'POST', { title: title.value, ids });
          location.assign('/lists/' + list.id);
        } catch (error) { status.textContent = error.message; submit.disabled = false; }
      });
      content.append(form);
    }
    showLists().catch(error => {
      status.textContent = error.status === 401 ? 'Sign in to create and save lists.' : error.message;
      if (error.status === 401) content.append(link('Sign in', login()));
    });
    return;
  }

  const follow = $('followShow');
  if (!follow) return;
  const bell = $('notifications');
  const panel = $('releaseBell');
  let followed = new Set();
  let episodeRows = [];
  let notices = [];
  let requestNotices = [];
  let notifyPreferences = {email_weekly:false,email_available:false};
  let version = 0;
  const maintenancePreview=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase());
  let pendingFollow = false;
  let unavailable = 0;
  const currentId = () => /^tv-(\d+)$/.exec(typeof currentDetail === 'string' ? currentDetail : '')?.[1];

  function updateButton() {
    const id = currentId();
    follow.hidden = !id;
    follow.disabled = pendingFollow;
    follow.querySelector('span').textContent = followed.has(Number(id)) ? 'Following' : 'Follow Show';
    follow.setAttribute('aria-pressed', String(followed.has(Number(id))));
  }
  function episodeLinks(host, rows, emptyTitle, emptyDetail = '') {
    host.replaceChildren();
    if (!rows.length) {
      const empty = node('div');
      empty.className = 'zret-empty';
      empty.append(node('strong', emptyTitle));
      if (emptyDetail) empty.append(node('span', emptyDetail));
      host.append(empty);
      return;
    }
    for (const ep of rows) {
      const date = new Date(ep.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
      const row = node('div');
      row.className = 'zret-episode' + (ep.unread ? ' is-unread' : '');
      row.append(link(ep.title + ' · S' + ep.season + ' E' + ep.episode, ep.status === 'aired' ? watch(ep) : '/series/' + ep.id),
        node('small', [date, ep.status === 'aired' ? 'Aired · playback unverified' : 'Upcoming', ep.name].filter(Boolean).join(' · ')));
      host.append(row);
    }
  }
  // Keep requested-title updates in the same notification bell as episode
  // updates. Clicking a title searches Zorvi without inventing a TMDB match.
  function renderRequestNotices(host) {
    for (const item of [...requestNotices].reverse()) {
      const row = node('div');
      row.className = 'zret-episode zret-request-alert' + (item.unread ? ' is-unread' : '');
      const feature = item.media_type === 'feature';
      const title = feature ? node('strong', 'Feature added: ' + item.title)
        : link('Added: ' + item.title, '/?search=1');
      if (!feature) {
        title.addEventListener('click', event => {
          event.preventDefault();
          panel.close();
          $('openSearch')?.click();
          const search = $('searchInput');
          if (search) {
            search.value = item.title;
            search.dispatchEvent(new Event('input', { bubbles: true }));
          }
        });
      }
      const info = node('small', feature
        ? 'Your feature request has been marked Added by the Zorvi team.'
        : 'Your ' + (item.media_type === 'tv' ? 'series' : 'movie') +
          ' request has been marked Added. Select to find it in Zorvi.');
      row.append(title,info);
      host.prepend(row);
    }
  }
  function render() {
    const unread = notices.filter(ep => ep.unread);
    const count = unread.length + requestNotices.filter(item => item.unread).length;
    bell.querySelector('.notice-dot').hidden = count === 0;
    bell.setAttribute('aria-label', count ? `Notifications, ${count} unread episode updates` : 'Notifications');
    const signedIn = Boolean(currentUser);
    const hasFollows = signedIn && followed.size > 0;
    const alertTitle = !signedIn ? 'Sign in to see your updates' :
      !hasFollows ? 'No updates yet' : 'You’re all caught up';
    const alertDetail = !signedIn ? 'Your followed shows and alerts will appear here.' :
      !hasFollows ? 'Follow a series to receive new-episode alerts.' :
      'New episode announcements will appear here.';
    const recent = $('releaseNotices');
    episodeLinks(recent, notices, alertTitle, alertDetail);
    if (requestNotices.length) {
      if (!notices.length) recent.replaceChildren();
      renderRequestNotices(recent);
    }
    const upcoming = episodeRows.filter(ep => ep.status === 'upcoming');
    episodeLinks($('upcomingReleases'), upcoming, 'Nothing scheduled yet', 'Check back for upcoming episodes.');
    $('followCalendar').hidden = !hasFollows;
    if (!hasFollows) $('followedTitles').replaceChildren();
    const counter = $('releaseNoticesCount');
    if (counter) {
      const total = notices.length + requestNotices.length;
      counter.hidden = total === 0;
      counter.textContent = total === 1 ? '1 update' : `${total} updates`;
    }
    if (unavailable) $('releaseStatus').textContent = 'Some release dates are temporarily unavailable.';
    const digest = $('releaseDigest');
    if (digest) {
      digest.checked = Boolean(notifyPreferences.email_weekly);
      digest.disabled = !signedIn || !notifyPreferences.email_available;
      const hint = $('releaseDigestHint');
      if (hint) hint.textContent = notifyPreferences.email_available
        ? ''
        : 'Email delivery is unavailable right now. In-site alerts still work.';
    }
  }
  async function refresh() {
    const request = ++version;
    if (!currentUser) {
      followed = new Set(); episodeRows = []; notices = []; requestNotices = []; unavailable = 0;
      notifyPreferences = {email_weekly:false,email_available:false};
      updateButton(); render(); return;
    }
    try {
      const [shows, feed] = await Promise.all([api('/api/follows'), api('/api/releases')]);
      if (request !== version) return;
      followed = new Set(shows.ids);
      episodeRows = feed.results || [];
      notices = Array.isArray(feed.notifications) ? feed.notifications : [];
      requestNotices = Array.isArray(feed.request_notifications) ? feed.request_notifications : [];
      notifyPreferences = feed.preferences || {email_weekly:false,email_available:false};
      unavailable = feed.unavailable || 0;
      $('releaseStatus').textContent = '';
    } catch {
      if (request !== version) return;
      $('releaseStatus').textContent = 'Episode updates could not load. Open notifications to retry.';
    }
    updateButton();
    render();
  }

  // An inexpensive notification-only poll makes the bell update promptly.
  let requestNoticePollBusy = false;
  async function refreshRequestNotices() {
    if (!currentUser || requestNoticePollBusy || (maintenancePreview&&panel.open)) return;
    const userId = String(currentUser.id),pollVersion=version;
    requestNoticePollBusy = true;
    try {
      const result = await api('/api/notifications/requests'+(maintenancePreview?'?episodes=1':''));
      if (!currentUser || String(currentUser.id) !== userId || (maintenancePreview&&(pollVersion!==version||panel.open))) return;
      requestNotices = Array.isArray(result.notifications) ? result.notifications : [];
      if(maintenancePreview&&Array.isArray(result.episode_notifications))notices=result.episode_notifications;
      render();
    } catch { /* Keep the previous inbox on network failure. */ }
    finally { requestNoticePollBusy = false; }
  }
  follow.addEventListener('click', async () => {
    if (!currentUser) { location.assign(login()); return; }
    const id = currentId();
    if (!id) return;
    pendingFollow = true;
    $('followStatus').textContent = '';
    updateButton();
    try {
      const remove = followed.has(Number(id));
      await api('/api/follows/' + id, remove ? 'DELETE' : 'PUT');
      if (remove) followed.delete(Number(id));
      else followed.add(Number(id));
      void refresh();
    } catch (error) {
      $('followStatus').textContent = error.message;
    } finally {
      pendingFollow = false;
      updateButton();
    }
  });
  bell.addEventListener('click', async () => {
    if (panel.open) return;
    panel.showModal();
    await refresh();
    if (!panel.open || !currentUser) return;
    const keys = notices.filter(ep => ep.unread).map(ep => ep.key);
    const ids = requestNotices.filter(item => item.unread).map(item => item.id);
    if (!keys.length && !ids.length) return;
    try {
      await Promise.all([
        ...(keys.length ? [api('/api/notifications/read', 'POST', { keys })] : []),
        ...(ids.length ? [api('/api/notifications/request-read', 'POST', { ids })] : [])
      ]);
      for (const ep of notices) if (keys.includes(ep.key)) ep.unread = false;
      for (const item of requestNotices) if (ids.includes(item.id)) item.unread = false;
      render();
    } catch {
      $('releaseStatus').textContent = 'Could not save notification read status. Try again later.';
    }
  });
  const digest = $('releaseDigest');
  if (digest) digest.addEventListener('change',async () => {
    const requested = digest.checked;
    digest.disabled = true;
    try {
      const result = await api('/api/notifications/preferences','PUT',{email_weekly:requested});
      notifyPreferences = result.preferences;
      $('releaseStatus').textContent = requested ? 'Weekly emails enabled.' : 'Weekly emails disabled.';
    } catch (error) {
      digest.checked = !requested;
      $('releaseStatus').textContent = error.message;
    } finally { render(); }
  });
  $('releaseClose').addEventListener('click', () => panel.close());
  $('followingShows').addEventListener('click', async () => {
    const host = $('followedTitles');
    host.replaceChildren();
    for (const id of followed) {
      const row = node('div');
      const title = link('Show ' + id, '/series/' + id);
      row.append(title, action('Unfollow', async event => {
        const button = event.currentTarget;
        button.disabled = true;
        try { await api('/api/follows/' + id, 'DELETE'); row.remove(); void refresh(); }
        catch (error) { $('releaseStatus').textContent = error.message; button.disabled = false; }
      }));
      host.append(row);
      api('/api/media/tv/' + id).then(show => { title.textContent = show.name || title.textContent; }).catch(() => {});
    }
  });
  document.addEventListener('zorvi:title', updateButton);
  document.addEventListener('zorvi:account', () => { followed = new Set(); episodeRows = []; notices = []; requestNotices = []; void refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
  updateButton();
  render();
  void refresh();
  // The server also refreshes metadata periodically; client refresh is for the visible bell.
  setInterval(() => { if (!document.hidden && currentUser) void refresh(); }, 15*60*1000);
  setInterval(() => { if (!document.hidden && currentUser) void refreshRequestNotices(); }, 30*1000);
})();
