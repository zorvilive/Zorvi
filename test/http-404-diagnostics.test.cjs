'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createHttp404Diagnostics, normalizeDiagnosticPath } = require('../zorvi-http-404-diagnostics');

function invoke(middleware, {
  status = 404,
  method = 'GET',
  path = '/missing',
  headers = {}
} = {}) {
  const req = {
    method,
    path,
    headers,
    get(name) { return headers[name.toLowerCase()] || ''; }
  };
  const res = new EventEmitter();
  res.statusCode = status;
  let nextCalls = 0;
  middleware(req, res, () => { nextCalls++; });
  res.emit('finish');
  return nextCalls;
}

test('normalizes query strings and redacts identifier-like path segments', () => {
  assert.equal(normalizeDiagnosticPath('/api/media/movie/123456789?token=private'), '/api/media/movie/:id');
  assert.equal(normalizeDiagnosticPath('/party/550e8400-e29b-41d4-a716-446655440000/events'), '/party/:id/events');
  assert.equal(normalizeDiagnosticPath('/assets/app-0123456789abcdef0123456789abcdef.js'), '/assets/:id');
});

test('records only 404s with bounded, privacy-safe route context', () => {
  const entries = [];
  const logger = {
    info: value => entries.push(JSON.parse(value)),
    warn: value => entries.push(JSON.parse(value))
  };
  const middleware = createHttp404Diagnostics({ logger, clock: () => 120000 });
  const calls = invoke(middleware, {
    status: 404,
    path: '/api/media/movie/123456789?secret=query-value',
    headers: {
      host: 'zorvi.live',
      referer: 'https://zorvi.live/profile/987654321?session=private',
      'user-agent': 'curl/8.0 private-agent-marker',
      cookie: 'zorvi_sid=private-cookie',
      'x-forwarded-for': '192.0.2.1'
    }
  });
  assert.equal(calls, 1);
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0], {
    level: 'info',
    event: 'http_404',
    method: 'GET',
    route_group: 'api',
    path: '/api/media/movie/:id',
    traffic: 'automated',
    referer: 'same-origin',
    referer_path: '/profile/:id'
  });
  const serialized = JSON.stringify(entries);
  for (const secret of ['secret', 'query-value', 'private-agent-marker', 'private-cookie', '192.0.2.1', '987654321']) {
    assert.equal(serialized.includes(secret), false, 'diagnostic leaked ' + secret);
  }
});

test('ignores non-404 responses and deduplicates the same route for one minute', () => {
  let now = 180000;
  const entries = [];
  const logger = { info: value => entries.push(JSON.parse(value)), warn: value => entries.push(JSON.parse(value)) };
  const middleware = createHttp404Diagnostics({ logger, clock: () => now });
  invoke(middleware, { status: 200, path: '/healthy' });
  invoke(middleware, { status: 404, path: '/missing/42' });
  invoke(middleware, { status: 404, path: '/missing/42' });
  assert.equal(entries.length, 1);
  now += 60001;
  invoke(middleware, { status: 404, path: '/missing/42' });
  assert.equal(entries.filter(row => row.event === 'http_404').length, 2);
});

test('caps distinct 404 diagnostics per minute and reports the cap once', () => {
  let now = 240000;
  const entries = [];
  const logger = { info: value => entries.push(JSON.parse(value)), warn: value => entries.push(JSON.parse(value)) };
  const middleware = createHttp404Diagnostics({ logger, clock: () => now, maxEventsPerMinute: 1 });
  invoke(middleware, { status: 404, path: '/missing-one' });
  invoke(middleware, { status: 404, path: '/missing-two' });
  invoke(middleware, { status: 404, path: '/missing-three' });
  assert.equal(entries.filter(row => row.event === 'http_404').length, 1);
  assert.equal(entries.filter(row => row.event === 'http_404_diagnostic_limit').length, 1);
  now += 60000;
  invoke(middleware, { status: 404, path: '/missing-two' });
  assert.equal(entries.filter(row => row.event === 'http_404').length, 2);
});
