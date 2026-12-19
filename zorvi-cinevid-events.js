'use strict';

const ORIGIN = 'https://cinevid.sbs';
const CACHE_MS = 60_000;
const text = (value, max = 120) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const sportNames = new Map([
  ['soccer', 'Football'],
  ['ice hockey', 'Hockey'],
  ['fighting', 'MMA'],
  ['mixed martial arts', 'MMA']
]);

function providerUrl(path, prefix) {
  if (typeof path !== 'string' || !path.startsWith(prefix) || path.length > 2048) return null;
  try {
    const url = new URL(path, ORIGIN);
    if (url.origin === ORIGIN && url.pathname.startsWith(prefix)) return url.href;
  } catch {}
  return null;
}

function normalizeEvent(row) {
  const id = text(row?.id, 80);
  const title = text(row?.title, 160);
  const date = text(row?.date);
  const time = text(row?.time);
  const rawStatus = text(row?.status).toLowerCase();
  const start = new Date(date + 'T' + time + 'Z');
  if (!/^[a-z0-9_-]{1,64}$/i.test(id) || !title || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !/^\d{2}:\d{2}(?::\d{2})?$/.test(time) || !Number.isFinite(start.getTime())) return null;
  if (!['ns', 'live'].includes(rawStatus)) return null;

  const sport = text(row.sport, 50);
  const scores = /^(\d+)\s*:\s*(\d+)$/.exec(text(row.score));
  const names = title.split(/\s+vs\.?\s+/i);
  const status = rawStatus === 'live' ? 'live' : 'scheduled';
  const event = {
    id: 'cinevid:' + id, title, sport: sportNames.get(sport.toLowerCase()) || sport || 'Other',
    league: text(row.league), start: start.toISOString(), status, video: false,
    venue: text(row.venue), image: providerUrl(row.thumbnail, '/api/public/img/'),
    ppv: row.ppv === true || row.isPPV === true
  };
  if (names.length === 2) {
    event.home = { name: names[0], score: scores?.[1], logo: providerUrl(row.homeTeamImage, '/api/public/img/') };
    event.away = { name: names[1], score: scores?.[2], logo: providerUrl(row.awayTeamImage, '/api/public/img/') };
  }
  return event;
}

// Metadata-only circuit breaker: preserve a bounded last-known schedule, never
// represent cached live status/scores as current, and respect retry delays.
const MAX_STALE_MS = 6 * 60 * 60 * 1000;
const MAX_RETRY_MS = 15 * 60 * 1000;
function createEventFeed({ request = (...args) => fetch(...args), clock = Date.now, warn = (...args) => console.warn(...args), schedule = (fn, ms) => setTimeout(fn, ms), cancelSchedule = handle => clearTimeout(handle) } = {}) {
  let snapshot = null, expires = 0, pending = null, retryAt = 0, failures = 0, retryTimer = null;
  function clearRetryTimer() {
    if (retryTimer !== null) { cancelSchedule(retryTimer); retryTimer = null; }
  }
  function scheduleRetry(delay) {
    clearRetryTimer();
    try {
      retryTimer = schedule(() => { retryTimer = null; return loadEvents(); }, delay + 25);
      retryTimer?.unref?.();
    } catch { retryTimer = null; }
  }
  let lastAttempt = null, lastFailure = null, lastStatus = null, failedAttempts = 0, successfulAttempts = 0, recoveredAttempts = 0, cooldownRequests = 0;
  function staleResult(now) {
    const retryAfter = Math.max(1, Math.ceil((retryAt-now)/1000));
    if (!snapshot || now - Date.parse(snapshot.updatedAt) > MAX_STALE_MS)
      return {events:[],updatedAt:null,partial:true,stale:false,unavailable:true,retryAfter};
    const events = snapshot.events.filter(event => event.status === 'scheduled' && Date.parse(event.start) > now)
      .map(event => {
        const copy = {...event,video:false};
        if (copy.home) copy.home = {...copy.home,score:undefined};
        if (copy.away) copy.away = {...copy.away,score:undefined};
        return copy;
      });
    return {events,updatedAt:snapshot.updatedAt,partial:true,stale:true,unavailable:events.length===0,retryAfter};
  }
  async function loadEvents() {
    const now = clock();
    if (pending) return pending;
    if (snapshot && expires > now) return snapshot;
    if (retryAt > now) { cooldownRequests++; return staleResult(now); }
    clearRetryTimer();
    pending = (async () => {
      let retryHint = 0;
      lastAttempt = clock();
      lastStatus = null;
      try {
        const response = await request(ORIGIN + '/api/public/events', {
          headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(6000)
        });
        lastStatus = Number.isInteger(response.status) ? response.status : null;
        if (!response.ok) {
          const hint = response.headers?.get('retry-after');
          if (hint) {
            const seconds = /^\d+$/.test(hint) ? Number(hint)*1000 : Date.parse(hint)-clock();
            if (Number.isFinite(seconds)) retryHint = Math.min(MAX_RETRY_MS,Math.max(0,seconds));
          }
          throw new Error('HTTP ' + response.status);
        }
        const data = await response.json();
        if (!Array.isArray(data.events)) throw new Error('Unexpected event feed');
        const byId = new Map();
        for (const row of data.events) {
          const event = normalizeEvent(row);
          if (event && !byId.has(event.id)) byId.set(event.id, event);
        }
        const events = [...byId.values()].sort((a,b) => a.start.localeCompare(b.start));
        const completed = clock();
        snapshot = {events, updatedAt:new Date(completed).toISOString(),partial:false,stale:false,unavailable:false};
        expires = completed + CACHE_MS;
        successfulAttempts++;
        if (failures) recoveredAttempts++;
        clearRetryTimer();
        retryAt = 0; failures = 0;
        return snapshot;
      } catch (error) {
        failedAttempts++;
        lastFailure = clock();
        failures = Math.min(5,failures+1);
        const delay = Math.min(MAX_RETRY_MS,Math.max(retryHint, CACHE_MS * 2 ** (failures-1)));
        retryAt = clock() + delay;
        // Bound unattended retries. Viewer requests can still retry after the cooldown.
        if(failures<5 && (lastStatus===null||lastStatus>=500||[408,429].includes(lastStatus)))scheduleRetry(delay);
        warn('Sports event feed unavailable:', error.message, 'retry in',Math.ceil(delay/1000),'seconds');
        return staleResult(clock());
      }
    })().finally(() => { pending = null; });
    return pending;
  }
  loadEvents.healthSnapshot = () => {
    const now = clock();
    const fresh = snapshot && expires > now;
    const stale = !fresh && failures > 0 ? staleResult(now) : null;
    const state = pending ? 'checking' : fresh ? 'fresh' : failures > 0 ? (stale && !stale.unavailable ? 'stale' : 'unavailable') : snapshot ? 'expired' : 'not_checked';
    return { state, last_attempt_at:lastAttempt, last_success_at:snapshot ? Date.parse(snapshot.updatedAt) : null, last_failure_at:lastFailure, upstream_status:lastStatus, retry_at:retryAt > now ? retryAt : null, retry_scheduled:Boolean(retryTimer), successful_attempts:successfulAttempts, failed_attempts:failedAttempts, recovered_attempts:recoveredAttempts, cooldown_requests:cooldownRequests, cached_upcoming:stale?.events.length ?? 0 };
  };
  return loadEvents;
}

// Independent schedule recovery. Keep the provider health separate from the
// viewer-facing availability and never promote stale scores or media URLs.
function createScheduleRecovery(primary, backup, clock = Date.now) {
  let pending = null, retryAt = 0, cached = null;
  async function recover() {
    const feed = await primary();
    if (!feed.unavailable || typeof backup !== 'function') {cached=null;return feed;}
    if (pending) return pending;
    const now = clock();
    if (now < retryAt && !cached) return feed;
    if (now < retryAt && cached && now-Date.parse(cached.updatedAt)<=15*60000) {
      return {...cached,events:cached.events.filter(e => Date.parse(e.start)>now),stale:true,
        unavailable:!cached.events.some(e=>Date.parse(e.start)>now)};
    }
    pending = (async () => {
      try {
        const other = await backup();
        const age = clock() - Date.parse(other?.updatedAt || '');
        if (!Number.isFinite(age) || age < 0 || age > 15*60000 || !Array.isArray(other.events)) { cached = null; return feed; }
        const events = other.events.filter(e => e && typeof e.id === 'string' && typeof e.title === 'string' &&
          typeof e.sport === 'string' && e.status === 'scheduled' && Date.parse(e.start) > clock())
          .slice(0,180).map(e => ({id:e.id,title:e.title,sport:e.sport,league:e.league,start:e.start,
            status:'scheduled',video:false,ppv:e.ppv===true,home:e.home?{name:e.home.name,logo:e.home.logo}:undefined,
            away:e.away?{name:e.away.name,logo:e.away.logo}:undefined}));
        cached = {...feed,events,updatedAt:other.updatedAt,source:'Independent schedule directory',
          partial:true,stale:Boolean(other.stale),fallback:true,unavailable:events.length===0};
        return cached;
      } catch { cached = null; return feed; }
      finally { retryAt = clock() + 60000; }
    })().finally(()=>{pending=null;});
    return pending;
  }
  recover.healthSnapshot=()=>({fallback_active:!!cached&&clock()-Date.parse(cached.updatedAt)<=15*60000&&cached.events.some(e=>Date.parse(e.start)>clock()),fallback_updated_at:cached?.updatedAt||null});
  return recover;
}
module.exports = function installCineVidEvents(app, { readFallback } = {}) {
  const loadEvents = createEventFeed();
  const recover = createScheduleRecovery(loadEvents, readFallback);
  app.get(['/api/sports/cinevid/events', '/api/sports/events'], async (req, res) => {
    const feed = await recover();
    if (feed.unavailable) {
      res.set('Cache-Control','no-store').set('Retry-After',String(feed.retryAfter||60));
      return res.status(503).json({...feed,error:'Sports event feed temporarily unavailable.'});
    }
    if (feed.stale) res.set('Cache-Control','no-store');
    res.json(feed);
  });
  return {healthSnapshot:()=>({...loadEvents.healthSnapshot(),...recover.healthSnapshot()})};
};
module.exports.createEventFeed = createEventFeed;

module.exports.createScheduleRecovery = createScheduleRecovery;
