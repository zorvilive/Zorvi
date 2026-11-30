'use strict';
/**
 * Zorvi Sports: sports information, permitted PPV event listings and licensed video map.
 * No user accounts, Watch Party logic or third-party stream scraping.
 * The ESPN scoreboard endpoint is public but UNDOCUMENTED; fall back to TheSportsDB.
 */
const fs = require('node:fs');
const path = require('node:path');

const LEAGUES = [
  { key: 'nba', path: 'basketball/nba', sport: 'Basketball', label: 'NBA' },
  { key: 'wnba', path: 'basketball/wnba', sport: 'Basketball', label: 'WNBA' },
  { key: 'nfl', path: 'football/nfl', sport: 'American Football', label: 'NFL' },
  { key: 'mlb', path: 'baseball/mlb', sport: 'Baseball', label: 'MLB' },
  { key: 'nhl', path: 'hockey/nhl', sport: 'Hockey', label: 'NHL' },
  { key: 'premier-league', path: 'soccer/eng.1', sport: 'Football', label: 'Premier League' },
  { key: 'champions-league', path: 'soccer/uefa.champions', sport: 'Football', label: 'Champions League' },
  { key: 'la-liga', path: 'soccer/esp.1', sport: 'Football', label: 'La Liga' },
  { key: 'mls', path: 'soccer/usa.1', sport: 'Football', label: 'MLS' },
  { key: 'ufc', path: 'mma/ufc', sport: 'MMA', label: 'UFC' },
  { key: 'f1', path: 'racing/f1', sport: 'Motorsport', label: 'Formula 1' },
];
const SPORT_SET = new Set([...LEAGUES.map(l => l.sport), 'Boxing', 'Other']);
const STATUS_SET = new Set(['live', 'scheduled', 'finished']);
const MAX_EVENTS = 180;
const FEED_TTL = 2 * 60 * 1000;
const MAX_SCHEDULE_STALE_MS=15*60*1000;
// Old schedule data never proves current scores, live status or playable streams.
function staleSchedule(data,now=Date.now()){
  const age=now-Date.parse(data?.updatedAt||'');
  if(!Number.isFinite(age)||age<0||age>MAX_SCHEDULE_STALE_MS)return null;
  const events=(data.events||[]).filter(e=>e.status==='scheduled'&&Date.parse(e.start)>now).map(e=>({...e,video:false,access:null,geoRestricted:false,home:e.home?{...e.home,score:undefined}:undefined,away:e.away?{...e.away,score:undefined}:undefined}));
  return {...data,events,streamsById:new Map(),stale:true,partial:true,unavailable:events.length===0};
}
// PPV classification is based on explicit provider/organiser metadata, never guessed.
const isExplicitPpv = value => /\b(?:ppv|pay[- ]per[- ]view)\b/i.test(String(value || ''));
const safeString = (s, max = 200) => typeof s === 'string' ? s.trim().slice(0, max) : '';
const isoDate = value => {
  if (typeof value !== 'string') return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
};
function webUrl(raw, allowedHosts) {
  if (typeof raw !== 'string' || raw.length > 2048) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (allowedHosts && !allowedHosts.some(host => url.hostname === host || url.hostname.endsWith('.' + host))) return null;
    if (url.hostname === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) return null;
    return url.href;
  } catch { return null; }
}
function toDay(d) {
  return d.toISOString().slice(0, 10).replaceAll('-', '');
}
async function getJSON(url, timeoutMs = 6800) {
  const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'Zorvi-Sports/1.0 (event-discovery)' }, signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error('Event provider status ' + r.status);
  return r.json();
}
function normalizeEspn(e, league) {
  const id = safeString(String(e.id || ''), 32);
  const start = isoDate(e.date);
  if (!/^\d+$/.test(id) || !start) return null;
  const competition = e.competitions?.[0] || {};
  const sides = Array.isArray(competition.competitors) ? competition.competitors : [];
  const home = sides.find(s => s.homeAway === 'home') || sides[0] || {};
  const away = sides.find(s => s.homeAway === 'away') || sides[1] || {};
  const state = e.status?.type?.state;
  const status = state === 'in' ? 'live' : state === 'post' ? 'finished' : 'scheduled';
  const team = side => ({ name: safeString(side.team?.displayName || side.team?.name || '', 90), short: safeString(side.team?.abbreviation || '', 8), logo: webUrl(side.team?.logo || side.team?.logos?.[0]?.href) || null, score: typeof side.score === 'string' || typeof side.score === 'number' ? String(side.score) : '' });
  return {
    id: 'espn:' + league.key + ':' + id, title: safeString(e.name || e.shortName || 'Upcoming event'),
    sport: league.sport, league: league.label, start, status,
    statusText: safeString(e.status?.type?.shortDetail || e.status?.type?.detail || '', 70),
    home: team(home), away: team(away),
    venue: safeString(competition.venue?.fullName || '', 100),
    image: webUrl(e.competitions?.[0]?.competitors?.[0]?.team?.logo) || null,
    detailsUrl: webUrl(e.links?.find(x => x.isExternal === false)?.href || e.links?.[0]?.href, ['espn.com']) || null,
    ppv: isExplicitPpv([e.name, e.shortName, competition.broadcasts?.map(b => (b.names || []).join(' ')).join(' '), e.status?.type?.detail].join(' ')),
    broadcast: safeString(competition.broadcasts?.map(b => (b.names || []).join(', ')).filter(Boolean).join(', '), 110),
    video: false
  };
}
function normaliseSportsDB(e) {
  const id = String(e.idEvent || ''); const start = isoDate((e.strTimestamp || `${e.dateEvent || ''}T${e.strTime || '00:00:00'}Z`).replace(/Z+$/, 'Z'));
  if (!/^\d+$/.test(id) || !start) return null;
  const statusRaw = safeString(e.strStatus || '', 40).toLowerCase();
  const status = /live|in progress|half time|quarter/.test(statusRaw) ? 'live' : /final|finished|ft|aet/.test(statusRaw) ? 'finished' : 'scheduled';
  return {
    id: 'tsdb:' + id, title: safeString(e.strEvent || 'Sports event'), sport: safeString(e.strSport || 'Other', 45),
    league: safeString(e.strLeague || 'Sports', 65), start, status, statusText: statusRaw,
    home: { name: safeString(e.strHomeTeam || '', 90), short: '', logo: webUrl(e.strHomeTeamBadge) || null, score: e.intHomeScore == null ? '' : String(e.intHomeScore) },
    away: { name: safeString(e.strAwayTeam || '', 90), short: '', logo: webUrl(e.strAwayTeamBadge) || null, score: e.intAwayScore == null ? '' : String(e.intAwayScore) },
    venue: safeString(e.strVenue || '', 100), image: webUrl(e.strThumb || e.strBanner || '') || null, detailsUrl: null,
    ppv: isExplicitPpv([e.strEvent, e.strTVStation, e.strDescriptionEN].join(' ')),
    broadcast: safeString(e.strTVStation || '', 110), video: false
  };
}
function loadConfig() {
  const filename = path.resolve(__dirname, 'zorvi-sports-streams.json');
  try {
    const file = JSON.parse(fs.readFileSync(filename, 'utf8'));
    return { streams: Array.isArray(file.streams) ? file.streams.slice(0, 100) : [], events: Array.isArray(file.events) ? file.events.slice(0, 100) : [], channels: Array.isArray(file.channels) ? file.channels.slice(0, 500) : [] };
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Sports config invalid:', error.message);
    return { streams: [], events: [], channels: [] };
  }
}
// Only configured sources whose distribution rights are confirmed are listed.
// A geographic restriction is NOT an offline status. A source can be viewable
// in one country even when a different country's player rejects it.
// Do not probe providers with proxies, rewrite tokens or bypass their access controls.
function sourceIsOffline(candidate) {
  const status = safeString(candidate?.status || '', 30).toLowerCase();
  return candidate?.available === false || candidate?.offline === true || candidate?.dead === true
    || ['offline', 'dead', 'removed', 'unavailable', 'disconnected'].includes(status);
}
// Streams requiring any kind of login, subscription, account or DRM are never
// catalogued or returned by the playback API. Geography alone is different.
function requiresAccount(candidate) {
  if (!candidate || typeof candidate !== 'object') return false;
  return candidate.requiresAuth === true || candidate.requiresLogin === true
    || candidate.loginRequired === true || candidate.accountRequired === true
    || candidate.subscriptionRequired === true || candidate.needsSubscription === true
    || candidate.paywalled === true || candidate.drm === true
    || ['login', 'sign-in', 'signin', 'account', 'subscription', 'paid', 'authenticated', 'provider-login'].includes(
      safeString(candidate.access || '', 40).toLowerCase());
}
function licensedSource(candidate) {
  if (!candidate || candidate.rightsCleared !== true || sourceIsOffline(candidate)
      || requiresAccount(candidate)) return null;
  const geoRestricted = candidate.geoRestricted === true;
  // Geo restriction alone does not hide a stream. Every other access restriction does.
  if (candidate.restricted === true && !geoRestricted) return null;
  // publicAccess is required even for viewers in a permitted region.
  if (candidate.publicAccess !== true) return null;
  const label = safeString(candidate.label || 'Watch stream', 65);
  const type = safeString(candidate.type, 12).toLowerCase();
  if (!['mp4', 'webm', 'hls', 'iframe'].includes(type)) return null;
  const iframeDomains = safeString(process.env.SPORTS_ALLOWED_EMBED_HOSTS || '', 1000)
    .split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (type === 'iframe' && !iframeDomains.length) return null;
  const url = webUrl(candidate.url, type === 'iframe' ? iframeDomains : null);
  if (!url) return null;
  return { type, url, label, geoRestricted, access: 'direct' };
}
function customEvent(x) {
  if (!/^zorvi:[a-zA-Z0-9_-]{2,48}$/.test(x.id || '')) return null;
  const start = isoDate(x.start);
  if (!start || !safeString(x.title, 140)) return null;
  const status = STATUS_SET.has(x.status) ? x.status : 'scheduled';
  const sport = SPORT_SET.has(x.sport) ? x.sport : 'Other';
  return {
    id: x.id, title: safeString(x.title, 140), sport, league: safeString(x.league || 'Special event', 80),
    start, status, statusText: safeString(x.statusText || '', 75),
    home: { name: safeString(x.home || '', 90), short: '', score: '', logo: null },
    away: { name: safeString(x.away || '', 90), short: '', score: '', logo: null },
    venue: safeString(x.venue || '', 90), image: webUrl(x.poster) || null,
    detailsUrl: webUrl(x.detailsUrl) || null, ppv: x.ppv === true,
    broadcast: safeString(x.broadcast || '', 80), video: false
  };
}
module.exports = function installSportsRoutes(app) {
  let cache = { until: 0, data: null, job: null };
  async function loadFeed() {
    if (cache.data && cache.until > Date.now()) return cache.data;
    if (cache.job) return cache.job;
    cache.job = (async () => {
      const now = new Date();
      // Wider discovery horizon for newly announced future fixtures.
      // UFC events are checked further ahead because major cards are announced early.
      const providerResults = await Promise.allSettled(LEAGUES.map(async league => {
        const horizonDays = league.key === 'ufc' ? 35 : 10;
        const dates = toDay(now) + '-' + toDay(new Date(now.getTime() + horizonDays * 86400e3));
        const api = `https://site.api.espn.com/apis/site/v2/sports/${league.path}/scoreboard?dates=${dates}&limit=60`;
        const json = await getJSON(api);
        return (json.events || []).slice(0, 90).map(e => normalizeEspn(e, league)).filter(Boolean);
      }));
      const events = providerResults.flatMap(r => r.status === 'fulfilled' ? r.value : []);
      const failures = providerResults.filter(r => r.status === 'rejected').length;
      let source = 'Public sports scoreboards (unofficial integration)', fallbackSucceeded=false;
      // Supplement partial ESPN outages as well as total outages. The free
      // TheSportsDB day endpoint is limited, so check a rolling seven-day window
      // and merge by provider ID rather than replacing valid ESPN fixtures.
      if (events.length === 0 || failures > 0) {
        const dates = Array.from({length:7},(_,offset)=>new Date(now.getTime()+offset*86400e3).toISOString().slice(0,10));
        const backupResults = await Promise.allSettled(dates.map(date =>
          getJSON('https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d='+date)
        ));
        const backupEvents = [];
        const existing = new Set(events.map(event=>event.id));
        for (const result of backupResults) {
          if (result.status !== 'fulfilled' || !Array.isArray(result.value?.events)) continue;
          fallbackSucceeded = true;
          for (const raw of result.value.events) {
            const event = normaliseSportsDB(raw);
            if (event && !existing.has(event.id)) { existing.add(event.id); backupEvents.push(event); }
          }
        }
        events.push(...backupEvents);
        if (fallbackSucceeded) source = failures
          ? 'ESPN + TheSportsDB (partial fallback)'
          : 'TheSportsDB (free schedule; limited results)';
      }
      const config = loadConfig();
      for (const custom of config.events) {
        const e = customEvent(custom);
        if (e) events.push(e);
      }
      if(!events.length&&failures>0&&!fallbackSucceeded){
        const stale=staleSchedule(cache.data);
        if(stale){cache.until=Date.now()+60000;cache.data=stale;return stale;}
        cache.data={events:[],source,partial:true,stale:false,unavailable:true,updatedAt:null,streamsById:new Map()};
        cache.until=Date.now()+60000;return cache.data;
      }
      const sourceIds = new Set();
      const unique = events.filter(e => {
        if (sourceIds.has(e.id)) return false;
        sourceIds.add(e.id);
        return true;
      }).sort((a,b) => a.start.localeCompare(b.start));
      const streamsById = new Map();
      for (const stream of config.streams) {
        const id = safeString(stream.id, 90);
        if (!id || !sourceIds.has(id)) continue;
        const validated = licensedSource(stream);
        if (validated) streamsById.set(id, validated);
      }
      // A configured broadcast with account requirements should not advertise
      // its event as a selectable PPV/live-video listing.
      const hiddenEventIds = new Set(config.streams
        .filter(stream => requiresAccount(stream))
        .map(stream => safeString(stream.id, 90)));
      // Preserve PPV events even if a busy match day fills the generic schedule.
      const ordered = [...unique.filter(e => e.ppv), ...unique.filter(e => !e.ppv)].filter((e,i,arr) => arr.findIndex(x => x.id === e.id) === i).slice(0, MAX_EVENTS);
      const visibleEvents = ordered.filter(e => !hiddenEventIds.has(e.id));
      const output = { events: visibleEvents.map(e => {
        const stream = streamsById.get(e.id);
        return { ...e, video: Boolean(stream), access: stream?.access || null,
          geoRestricted: stream?.geoRestricted === true };
      }), source, partial: failures > 0 || fallbackSucceeded, fallback: fallbackSucceeded,
        stale:false, unavailable:visibleEvents.length === 0, updatedAt: new Date().toISOString() };
      cache.data = { ...output, streamsById };
      cache.until = Date.now() + (events.length ? FEED_TTL : 45000);
      return cache.data;
    })().finally(() => { cache.job = null; });
    return cache.job;
  }
  // Live TV returns configured permitted channels, including region-limited ones;
  // offline/dead sources are excluded. No direct stream URLs in catalog responses.
  function availableChannels() {
    const config = loadConfig();
    const usable = new Map();
    for (const item of config.channels) {
      const id = safeString(item?.id, 60);
      if (!/^[a-z0-9][a-z0-9_-]{1,59}$/i.test(id) || usable.has(id)) continue;
      const source = requiresAccount(item) ? null : licensedSource(item.stream);
      if (!source || !safeString(item.name, 110)) continue;
      usable.set(id, { id, name: safeString(item.name, 110), sport: safeString(item.sport || '', 40),
        category: safeString(item.category || 'Live TV', 55), country: safeString(item.country || '', 60),
        logo: webUrl(item.logo) || null, access: source.access,
        geoRestricted: source.geoRestricted === true, source });
    }
    return usable;
  }
  // Cached public worldwide channel metadata + existing local authorized mappings.
  // Stream URL is delivered only from per-channel endpoint, never from the catalog.
  const world = require('./zorvi-world-channels');
  app.get('/api/sports/channels', async (req,res) => {
    try {
      const page=Number(req.query.page)||1,limit=Math.min(60,Math.max(1,Number(req.query.limit)||36));
      const q=safeString(req.query.q,75).toLowerCase(),category=safeString(req.query.category,25).toLowerCase(),country=safeString(req.query.country,8).toUpperCase(),sport=safeString(req.query.sport,40).toLowerCase();
      const remote=await world.queryWorld({page,limit,q,category,country,sport});
      const local=[...availableChannels().values()].filter(c=> (!q||[c.name,c.country,c.category,c.sport].join(' ').toLowerCase().includes(q))&&(!country||c.country.toUpperCase()===country)&&(!category||category==='all'||c.category.toLowerCase()===category)&&(!sport||c.sport.toLowerCase()===sport));
      // Local entries appear first, then remote catalog. Distinct ids prevent duplicates.
      // For accurate server pagination, local channels are appended on page one only.
      const localPublic=page===1?local.map(({source,...c})=>c):[];
      return res.json({...remote,channels:[...localPublic,...remote.channels],total:remote.total+local.length,hasMore:remote.hasMore,
        localCount:local.length});
    }catch(err){console.error('Channel catalog:',err.message);res.status(503).json({channels:[],total:0,error:'Channel feed unavailable',hasMore:false});}
  });
  app.get('/api/sports/channels/:channelId/stream', async (req,res) => {
    const local=availableChannels().get(req.params.channelId);
    if(local)return res.json({stream:local.source,sources:[local.source]});
    if(!/^world-[a-f0-9]{18}$/.test(req.params.channelId))return res.status(404).json({error:'Channel unavailable'});
    try{const sources=await world.getWorldSources(req.params.channelId);if(!sources.length)return res.status(404).json({error:'Channel unavailable'});res.json({stream:sources[0],sources});}
    catch(e){res.status(503).json({error:'Channel feed unavailable'});}
  });
  // Read-only discovery endpoint for live clients. New events appear as feeds update;
  // do not equate a scheduled PPV with a playable stream.
  app.get('/api/sports/updates', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const { streamsById, ...feed } = await loadFeed();
      const current = Date.now();
      const ppv = feed.events.filter(e => e.ppv && e.status !== 'finished' &&
        Date.parse(e.start) >= current - 12 * 3600e3).slice(0, 100);
      return res.json({ ppv, updatedAt: feed.updatedAt, partial: feed.partial,
        source: feed.source, stale:Boolean(feed.stale), refreshSeconds: Math.round(FEED_TTL / 1000) });
    } catch (err) {
      console.warn('Sports discovery refresh:', err.message);
      return res.status(503).json({ error: 'Sports discovery temporarily unavailable' });
    }
  });
  // Background warmup while the Render web process is running. The ordinary
  // request path still refreshes on demand after a sleeping process wakes.
  const sportsRefreshTimer = setInterval(() => {
    loadFeed().catch(err => console.warn('Sports scheduled refresh:', err.message));
  }, 4 * 60 * 1000);
  sportsRefreshTimer.unref?.();
  app.get('/api/sports/events', async (req, res, next) => {
    try {
      const { streamsById, ...feed } = await loadFeed();
      res.json(feed);
    } catch (err) { next(err); }
  });
  app.get('/api/sports/stream/:eventId', async (req, res, next) => {
    try {
      const feed = await loadFeed();
      const source = feed.streamsById.get(req.params.eventId);
      if (!source) return res.status(404).json({ error: 'No authorized video source is configured for this event' });
      res.json({ stream: source, sources: [source] });
    } catch (err) { next(err); }
  });
  // Worldwide Live TV routes, available to desktop, mobile and TV clients.
  require('./zorvi-famelack-live-routes')(app);
  // Schedule only; omit all playback fields and internal stream mappings.
  return {readSchedule:async()=>{const {events,partial,stale,unavailable,updatedAt,source,fallback}=await loadFeed();return {events,partial,stale,unavailable,updatedAt,source,fallback:Boolean(fallback)};}};
};

module.exports.staleSchedule=staleSchedule;
