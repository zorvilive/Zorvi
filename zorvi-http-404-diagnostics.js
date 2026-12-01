'use strict';

const AUTOMATED_AGENT = /\b(?:bot|crawler|spider|slurp|curl|wget|python|scrapy|scanner|headless|uptime|monitor)\b/i;
const UUID_SEGMENT = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const LONG_ID_SEGMENT = /^(?:\d{1,20}|[a-f0-9]{24,}|[a-z0-9_-]{32,})$/i;
const ENCODED_ID_SEGMENT = /^(?:%[a-f0-9]{2}){8,}$/i;
const ALLOWED_METHODS = new Set(['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS']);

function normalizeDiagnosticPath(value) {
  const raw = String(value || '/').split('?', 1)[0] || '/';
  const normalized = raw.split('/').map(segment => {
    if (!segment) return '';
    let decoded = segment;
    try { decoded = decodeURIComponent(segment); } catch {}
    if (UUID_SEGMENT.test(decoded) || LONG_ID_SEGMENT.test(decoded) || ENCODED_ID_SEGMENT.test(segment)) return ':id';
    return segment.slice(0, 64);
  }).join('/');
  return (normalized || '/').slice(0, 180);
}

function createHttp404Diagnostics({
  logger = console,
  clock = Date.now,
  dedupeMs = 60000,
  maxKeys = 256,
  maxEventsPerMinute = 60
} = {}) {
  const recent = new Map();
  let activeMinute = -1;
  let emittedThisMinute = 0;
  let limitWarningEmitted = false;

  return function http404Diagnostics(req, res, next) {
    res.once('finish', () => {
      if (res.statusCode !== 404) return;

      const now = clock();
      const minute = Math.floor(now / 60000);
      if (minute !== activeMinute) {
        activeMinute = minute;
        emittedThisMinute = 0;
        limitWarningEmitted = false;
      }

      const method = ALLOWED_METHODS.has(req.method) ? req.method : 'OTHER';
      const path = normalizeDiagnosticPath(req.path || '/');
      const key = method + ':' + path;
      const lastSeen = recent.get(key);
      if (lastSeen !== undefined && now - lastSeen < dedupeMs) return;

      if (emittedThisMinute >= maxEventsPerMinute) {
        if (!limitWarningEmitted) {
          limitWarningEmitted = true;
          logger.warn(JSON.stringify({
            level: 'warn',
            event: 'http_404_diagnostic_limit',
            window_minutes: 1,
            max_events: maxEventsPerMinute
          }));
        }
        return;
      }

      recent.set(key, now);
      if (recent.size > maxKeys) recent.delete(recent.keys().next().value);
      emittedThisMinute++;

      const getHeader = name => {
        try {
          if (typeof req.get === 'function') return String(req.get(name) || '');
        } catch {}
        return String(req.headers?.[name.toLowerCase()] || '');
      };
      const userAgent = getHeader('user-agent');
      const traffic = AUTOMATED_AGENT.test(userAgent) ? 'automated' : 'browser_or_unknown';

      let referer = 'none';
      let refererPath = '';
      const rawReferer = getHeader('referer');
      if (rawReferer) {
        try {
          const parsed = new URL(rawReferer);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            const requestHost = getHeader('host').split(':')[0].toLowerCase();
            referer = requestHost && parsed.hostname.toLowerCase() === requestHost ? 'same-origin' : 'external';
            refererPath = normalizeDiagnosticPath(parsed.pathname);
          } else {
            referer = 'invalid';
          }
        } catch {
          referer = 'invalid';
        }
      }

      const routeGroup = path.split('/').filter(Boolean)[0] || 'root';
      logger.info(JSON.stringify({
        level: 'info',
        event: 'http_404',
        method,
        route_group: routeGroup,
        path,
        traffic,
        referer,
        referer_path: refererPath
      }));
    });
    next();
  };
}

module.exports = { createHttp404Diagnostics, normalizeDiagnosticPath };
