'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const trackId = /^[A-Za-z0-9_-]{11}$/;
  const storageKey = 'zorvi:music:saved';
  const tracksNode = $('tracks');
  const frameNode = $('playerFrame');
  const catalogStatus = $('catalogStatus');
  let starter = [];
  let saved = [];
  let results = null;
  let resultStatus = '';
  let starterStatus = 'Loading music…';
  let view = 'discover';
  let genre = '';
  let searchRequest;
  let queue = [];
  let activeIndex = -1;
  let playerVersion = 0;
  let youtubePlayer;
  let youtubeAPI;
  let adNoticeDismissed = false;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function cleanTracks(tracks) {
    if (!Array.isArray(tracks)) return [];
    const seen = new Set();
    return tracks.filter(track => {
      if (typeof track?.id !== 'string' || !['audius', 'youtube'].includes(track.provider) ||
          !(track.provider === 'youtube' ? trackId : /^[A-Za-z0-9]{1,16}$/).test(track.id) ||
          typeof track.title !== 'string' || typeof track.artist !== 'string' ||
          typeof track.genre !== 'string' || seen.has(trackKey(track))) return false;
      seen.add(trackKey(track));
      return true;
    }).slice(0, 100);
  }

  try { saved = cleanTracks(JSON.parse(localStorage.getItem(storageKey))); } catch {}

  function trackKey(track) { return track.provider + ':' + track.id; }

  function artworkFor(track) {
    if (track.provider === 'youtube') return 'https://i.ytimg.com/vi/' + track.id + '/hqdefault.jpg';
    try {
      const url = new URL(track.artwork);
      if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
    } catch {}
    return '';
  }

  function artworkImage(track, lazy = false) {
    const src = artworkFor(track);
    if (!src) return null;
    const image = element('img');
    image.src = src;
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    if (lazy) image.loading = 'lazy';
    image.addEventListener('error', () => image.remove(), { once: true });
    return image;
  }

  function saveTrack(track, button) {
    const wasSaved = saved.some(item => trackKey(item) === trackKey(track));
    if (wasSaved) saved = saved.filter(item => trackKey(item) !== trackKey(track));
    else saved = [track, ...saved].slice(0, 100);
    try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch {}
    button.setAttribute('aria-pressed', String(!wasSaved));
    button.textContent = wasSaved ? '＋ Save' : '✓ Saved';
    if (view === 'saved' && wasSaved) render();
  }

  function visibleTracks() {
    if (view === 'saved') return saved;
    if (results !== null) return results;
    return genre ? starter.filter(track => track.genre === genre) : starter;
  }

  function markCurrentTrack() {
    const track = queue[activeIndex];
    for (const button of tracksNode.querySelectorAll('.track-play')) {
      if (track && button.dataset.track === trackKey(track)) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
  }

  function trackCard(track, index, collection) {
    const card = element('article', 'track');
    const play = element('button', 'track-play');
    play.type = 'button';
    play.dataset.track = trackKey(track);
    play.setAttribute('aria-label', `Play ${track.title} by ${track.artist}`);
    const art = element('span', 'art');
    const thumbnail = artworkImage(track, true);
    const mark = element('span', 'play-mark', '▶');
    mark.setAttribute('aria-hidden', 'true');
    if (thumbnail) art.append(thumbnail);
    art.append(mark);
    play.append(art, element('span', 'track-title', track.title), element('span', 'track-artist', track.artist));
    play.addEventListener('click', () => {
      queue = collection.slice();
      playTrack(index, true);
    });
    const isSaved = saved.some(item => trackKey(item) === trackKey(track));
    const save = element('button', 'track-save', isSaved ? '✓ Saved' : '＋ Save');
    save.type = 'button';
    save.setAttribute('aria-pressed', String(isSaved));
    save.setAttribute('aria-label', 'Save ' + track.title);
    save.addEventListener('click', () => saveTrack(track, save));
    card.append(play, save);
    return card;
  }

  function render() {
    const collection = visibleTracks();
    const isDiscover = view === 'discover';
    const isSearch = isDiscover && results !== null;
    $('catalogTitle').textContent = isSearch ? 'Search results' : isDiscover ? 'Discover' : 'Saved tracks';
    $('discover').setAttribute('aria-pressed', String(isDiscover));
    $('saved').setAttribute('aria-pressed', String(!isDiscover));
    $('genres').hidden = !isDiscover || isSearch || !starter.length;
    for (const button of $('genres').children) {
      button.setAttribute('aria-pressed', String(button.dataset.genre === genre));
    }
    catalogStatus.textContent = !isDiscover
      ? (collection.length ? '' : 'Save a track to find it here.')
      : isSearch ? resultStatus : starterStatus;
    tracksNode.replaceChildren(...collection.map((track, index) => trackCard(track, index, collection)));
    markCurrentTrack();
  }

  async function requestTracks(query, signal) {
    const url = '/api/music/tracks' + (query ? '?' + new URLSearchParams({ q: query }) : '');
    const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Music catalog unavailable');
    const data = await response.json();
    return { ...data, tracks: cleanTracks(data.tracks) };
  }

  async function search(query) {
    searchRequest?.abort();
    if (!query) { selectView('discover'); return; }
    const request = new AbortController();
    searchRequest = request;
    view = 'discover';
    results = [];
    resultStatus = 'Searching…';
    render();
    try {
      const data = await requestTracks(query, request.signal);
      if (request.signal.aborted) return;
      results = data.tracks;
      resultStatus = data.searchUnavailable ? 'Catalog search is temporarily unavailable. Showing starter matches.'
        : results.length ? '' : 'No songs matched your search.';
    } catch {
      if (request.signal.aborted) return;
      resultStatus = 'Music search is unavailable. Try again in a moment.';
    }
    render();
  }

  function selectView(nextView) {
    searchRequest?.abort();
    view = nextView;
    results = null;
    genre = '';
    $('musicQuery').value = '';
    render();
  }

  function refreshAdNotice() {
    const probe = $('adProbe');
    const blocked = !probe || probe.getBoundingClientRect().height === 0 || getComputedStyle(probe).visibility === 'hidden';
    $('adNotice').hidden = !blocked || adNoticeDismissed;
  }

  function loadYouTubeAPI() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (!youtubeAPI) {
      youtubeAPI = new Promise((resolve, reject) => {
        const script = element('script');
        const timeout = setTimeout(failed, 7000);
        function failed() {
          clearTimeout(timeout);
          script.remove();
          reject(new Error('YouTube player events unavailable'));
        }
        window.onYouTubeIframeAPIReady = () => {
          clearTimeout(timeout);
          resolve(window.YT);
        };
        script.src = 'https://www.youtube.com/iframe_api';
        script.onerror = failed;
        document.head.append(script);
      }).catch(error => {
        youtubeAPI = undefined;
        throw error;
      });
    }
    return youtubeAPI;
  }

  function playTrack(index, scroll = false) {
    const track = queue[index];
    if (!track) return;
    const version = ++playerVersion;
    activeIndex = index;
    youtubePlayer?.destroy();
    youtubePlayer = undefined;
    frameNode.querySelector('audio')?.pause();
    $('currentTitle').textContent = track.title;
    $('currentArtist').textContent = track.artist;
    $('playerStatus').textContent = '';
    $('previousTrack').disabled = index === 0;
    $('nextTrack').disabled = index === queue.length - 1;
    $('nowPlaying').hidden = false;
    refreshAdNotice();
    markCurrentTrack();

    if (track.provider === 'audius') mountAudius(track, version);
    else mountYouTube(track, version);
    if (scroll && matchMedia('(max-width: 760px)').matches) $('musicPlayer').scrollIntoView({ block: 'start' });
  }

  function mountAudius(track, version) {
    const stage = element('div', 'audio-stage');
    const image = artworkImage(track);
    if (image) stage.append(image);
    const audio = element('audio');
    audio.controls = true;
    audio.preload = 'metadata';
    audio.setAttribute('aria-label', 'Audio player for ' + track.title);
    audio.addEventListener('ended', () => {
      if (version === playerVersion) playTrack(activeIndex + 1);
    });
    audio.addEventListener('error', () => {
      if (version === playerVersion) $('playerStatus').textContent = 'Audio could not load. Open it on Audius or choose another track.';
    });
    audio.src = 'https://api.audius.co/v1/tracks/' + track.id + '/stream?app_name=Zorvi';
    stage.append(audio);
    frameNode.replaceChildren(stage);
    const permalink = typeof track.permalink === 'string' && /^\/[A-Za-z0-9_@.%-]+\/[A-Za-z0-9_.%-]+$/.test(track.permalink)
      ? track.permalink : '/';
    $('sourceLink').href = 'https://audius.co' + permalink;
    $('sourceLink').textContent = 'Audius ↗';
    audio.play().catch(() => {});
  }

  function mountYouTube(track, version) {
    const frame = element('iframe');
    const params = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0', enablejsapi: '1', origin: location.origin });
    frame.title = `YouTube player for ${track.title}`;
    frame.src = 'https://www.youtube.com/embed/' + track.id + '?' + params;
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frameNode.replaceChildren(frame);
    $('sourceLink').href = 'https://www.youtube.com/watch?v=' + track.id;
    $('sourceLink').textContent = 'YouTube ↗';
    loadYouTubeAPI().then(api => {
      if (version !== playerVersion || !frame.isConnected) return;
      youtubePlayer = new api.Player(frame, {
        events: {
          onReady(event) {
            if (version !== playerVersion) return;
            const state = event.target.getPlayerState();
            frame.dataset.zorviPlayback = state === api.PlayerState.PLAYING || state === api.PlayerState.BUFFERING ? 'active' : 'idle';
          },
          onStateChange(event) {
            if (version !== playerVersion) return;
            frame.dataset.zorviPlayback = event.data === api.PlayerState.PLAYING || event.data === api.PlayerState.BUFFERING ? 'active' : 'idle';
            if (event.data === api.PlayerState.ENDED) playTrack(activeIndex + 1);
          },
          onError(event) {
            if (version !== playerVersion) return;
            frame.dataset.zorviPlayback = 'idle';
            const reason = {
              100: 'YouTube reports that this video is unavailable.',
              101: 'YouTube has restricted embedded playback for this video.',
              150: 'YouTube has restricted embedded playback for this video.',
              153: 'YouTube could not verify the site hosting this player.'
            }[event.data] || 'Playback is unavailable in this embed.';
            $('playerStatus').textContent = reason + ' Open it on YouTube or choose another track.';
          }
        }
      });
    }).catch(() => {});
  }

  $('musicSearch').addEventListener('submit', event => {
    event.preventDefault();
    void search($('musicQuery').value.trim());
  });
  $('discover').addEventListener('click', () => selectView('discover'));
  $('saved').addEventListener('click', () => selectView('saved'));
  $('previousTrack').addEventListener('click', () => playTrack(activeIndex - 1));
  $('nextTrack').addEventListener('click', () => playTrack(activeIndex + 1));
  $('checkAds').addEventListener('click', refreshAdNotice);
  $('dismissAds').addEventListener('click', () => {
    adNoticeDismissed = true;
    refreshAdNotice();
  });

  requestTracks('').then(data => {
    starter = data.tracks;
    starterStatus = starter.length ? '' : 'No starter tracks are available.';
    for (const label of ['', ...new Set(starter.map(track => track.genre).filter(Boolean))]) {
      const button = element('button', '', label || 'All');
      button.type = 'button';
      button.dataset.genre = label;
      button.addEventListener('click', () => { genre = label; render(); });
      $('genres').append(button);
    }
    render();
  }).catch(() => {
    starterStatus = 'Music could not load. Refresh to retry.';
    render();
  });
})();
