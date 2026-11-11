'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const Module = require('node:module');
const { test } = require('node:test');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');

// Use a disposable PostgreSQL engine. No Render or network database is used.
const { PGlite } = require(process.env.ZORVI_PGLITE_PATH || '@electric-sql/pglite');

test('Zorvi security boundaries', async t => {
  const db = new PGlite();
  const query = async (sql, values = []) => {
    const result = await db.query(sql, values);
    return { rows: result.rows, rowCount: result.rows.length || result.affectedRows || 0 };
  };
  class TestPool {
    on() {}
    query(sql, values) { return query(sql, values); }
    async connect() { return { query, release() {} }; }
    end() { return db.close(); }
  }
  const originalLoad = Module._load;
  const originalListen = express.application.listen;
  const originalFetch = global.fetch;
  const origin = 'https://zorvi.test';
  let server;
  let markListening;
  const listening = new Promise(resolve => { markListening = resolve; });
  t.after(async () => {
    Module._load = originalLoad;
    express.application.listen = originalListen;
    global.fetch = originalFetch;
    if (server) await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    await db.close();
  });
  Module._load = function (id, ...args) {
    return id === 'pg' ? { Pool: TestPool } : originalLoad.call(this, id, ...args);
  };
  express.application.listen = function (_, __, callback) {
    server = http.createServer(this).listen(0, '127.0.0.1', callback);
    once(server, 'listening').then(markListening);
    return server;
  };
  global.fetch = async input => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://api.themoviedb.org');
    if (/\/(?:movie|tv)\/\d+$/.test(url.pathname)) {
      return Response.json({ title: 'Test movie', name: 'Test show', poster_path: '/sample.jpg' });
    }
    return Response.json({ results: [] });
  };
  Object.assign(process.env, {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://fixture.invalid/disposable',
    PUBLIC_ORIGIN: origin,
    ALLOW_REGISTRATION: '1',
    TMDB_API_KEY: 'fixture',
    ZORVI_ADMIN_EMAIL: '',
    ZORVI_ADMIN_USER_ID: ''
  });
  require('../server.js');
  await Promise.race([listening, new Promise((_, reject) => {
    setTimeout(() => reject(new Error('Test server did not start')), 15000).unref();
  })]);
  Module._load = originalLoad;
  express.application.listen = originalListen;
  const base = 'http://127.0.0.1:' + server.address().port;
  async function request(route, options = {}) {
    const { method = 'GET', cookie, ip = '127.0.0.10', body, rawBody, requestOrigin = origin } = options;
    const response = await originalFetch(base + route, {
      method,
      redirect: 'manual',
      headers: {
        'X-Forwarded-For': ip,
        ...(cookie && { Cookie: cookie }),
        ...(method !== 'GET' && { Origin: requestOrigin }),
        ...((body !== undefined || rawBody !== undefined) && { 'Content-Type': 'application/json' })
      },
      body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body))
    });
    return {
      status: response.status,
      headers: response.headers,
      data: response.headers.get('Content-Type')?.includes('application/json') ? await response.json() : await response.text()
    };
  }
  const cookieOf = result => result.headers.get('Set-Cookie')?.split(';')[0];
  const password = 'Only a local fixture passphrase';
  const newPassword = 'A different local fixture passphrase';
  const credentials = name => ({ email: name + '@example.test', password });
  async function register(name, ip) {
    const result = await request('/api/auth/register', { method: 'POST', body: credentials(name), ip });
    assert.equal(result.status, 201);
    const header = result.headers.get('Set-Cookie');
    assert.match(header, /\bHttpOnly\b/);
    assert.match(header, /\bSecure\b/);
    assert.match(header, /\bSameSite=Strict\b/);
    return { id: result.data.user.id, cookie: cookieOf(result), ip };
  }
  function as(account, route, method = 'GET', body) {
    return request(route, { ...account, method, body });
  }

  await t.test('homepage, catalog, account pages and security headers', async () => {
    for (const route of ['/', '/movies', '/series', '/watch/tv/60572', '/sports', '/profile', '/login']) {
      const result = await request(route);
      assert.equal(result.status, 200, route);
      assert.match(result.headers.get('Content-Type'), /text\/html/);
      assert.match(result.headers.get('Content-Security-Policy'), /base-uri 'none'/);
      assert.match(result.headers.get('Content-Security-Policy'), /object-src 'none'/);
      assert.equal(result.headers.get('X-Frame-Options'), 'DENY');
      assert.equal(result.headers.get('X-Content-Type-Options'), 'nosniff');
      assert.match(result.headers.get('Strict-Transport-Security'), /max-age=31536000/);
    }
    for (const route of ['/api/trending', '/api/movies', '/api/series', '/api/anime', '/api/search?q=Zorvi']) {
      const result = await request(route);
      assert.equal(result.status, 200, route);
      assert.ok(Array.isArray(result.data.results), route);
    }
    assert.equal((await request('/assets/zorvi-activity.js')).status, 200);
  });

  await t.test('private API access and malformed requests', async () => {
    for (const route of ['/api/profile', '/api/progress', '/api/watchlist', '/api/admin/me', '/api/party/mine']) {
      assert.equal((await request(route)).status, 401, route);
    }
    const broken = await request('/API/auth/login', { method: 'POST', rawBody: '{' });
    assert.equal(broken.status, 400);
    assert.equal(broken.headers.get('Cache-Control'), 'no-store');
    assert.equal(broken.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal((await request('/api/auth/login', { method: 'POST', rawBody: JSON.stringify({ value: 'a'.repeat(13000) }) })).status, 413);
    assert.equal((await request('/api/auth/logout', { method: 'POST', requestOrigin: 'https://other.test' })).status, 403);
  });

  await t.test('authentication request quota supplies a retry interval', async () => {
    const options = { method: 'POST', ip: '127.0.0.14', body: {} };
    for (let attempt = 0; attempt < 8; attempt++) {
      assert.equal((await request('/api/auth/login', options)).status, 400);
    }
    const limited = await request('/api/auth/login', options);
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get('Retry-After')) > 0);
  });

  const host = await register('host', '127.0.0.11');
  const guest = await register('guest', '127.0.0.12');
  const outsider = await register('outsider', '127.0.0.13');
  await t.test('accounts keep profile, playback progress and watchlist separate', async () => {
    assert.equal((await as(host, '/api/profile')).data.profile.id, host.id);
    assert.equal((await as(guest, '/api/profile')).data.profile.id, guest.id);
    assert.equal((await as(guest, '/api/admin/me')).status, 403);
    const progress = {
      media_type: 'movie', media_id: 550, title: 'Test movie',
      position_seconds: 12, duration_seconds: 100
    };
    assert.equal((await as(host, '/api/progress', 'PUT', progress)).status, 200);
    assert.equal((await as(guest, '/api/progress')).data.results.length, 0);
    assert.equal((await as(guest, '/api/progress', 'PUT', { ...progress, user_id: host.id, position_seconds: 31 })).status, 200);
    assert.equal((await as(host, '/api/progress')).data.results[0].position_seconds, 12);
    assert.equal((await as(guest, '/api/progress')).data.results[0].position_seconds, 31);
    assert.equal((await as(guest, '/api/progress', 'PUT', { ...progress, position_seconds: -1 })).status, 400);
    assert.equal((await as(host, '/api/watchlist', 'POST', { id: 'movie-550' })).status, 200);
    assert.equal((await as(guest, '/api/watchlist')).data.results.length, 0);
    assert.equal((await as(guest, '/api/watchlist/movie-550', 'DELETE')).status, 200);
    assert.equal((await as(host, '/api/watchlist')).data.results.length, 1);
  });

  await t.test('private Watch Together controls and roster visibility', async () => {
    for (const [account, username] of [[host, 'HostUser'], [guest, 'GuestUser'], [outsider, 'PendingUser']]) {
      assert.equal((await as(account, '/api/social/username', 'PUT', { username })).status, 200);
    }
    for (const [account, username] of [[guest, 'GuestUser'], [outsider, 'PendingUser']]) {
      assert.equal((await as(host, '/api/social/friend-requests', 'POST', { username })).status, 201);
      assert.equal((await as(account, '/api/social/friend-requests/' + host.id + '/respond', 'POST', { accept: true })).status, 200);
    }
    const created = await as(host, '/api/party', 'POST', { media_type: 'movie', media_id: 550 });
    assert.equal(created.status, 201);
    const room = '/api/party/' + created.data.id;
    const playback = { action: 'play', position_seconds: 12 };
    assert.equal((await as(outsider, room)).status, 404);
    assert.equal((await as(outsider, room + '/state', 'POST', playback)).status, 404);
    for (const account of [guest, outsider]) {
      assert.equal((await as(host, room + '/invite', 'POST', { user_id: account.id })).status, 201);
    }
    assert.equal((await as(guest, room + '/join', 'POST')).status, 200);
    const guestRoster = (await as(guest, room)).data.members;
    const hostRoster = (await as(host, room)).data.members;
    assert.deepEqual(guestRoster.map(member => member.role), ['host', 'joined']);
    assert.ok(hostRoster.some(member => member.role === 'pending'));
    assert.equal((await as(guest, room + '/state', 'POST', playback)).status, 403);
    assert.equal((await as(host, room + '/state', 'POST', playback)).status, 200);
    assert.equal((await as(guest, room)).data.party.position_seconds, 12);
    assert.equal((await as(host, room + '/leave', 'POST')).status, 200);
    assert.equal((await as(guest, room)).status, 404);
  });

  await t.test('login, expiry, logout and password rotation', async () => {
    const login = async (name, ip, suppliedPassword = password) =>
      request('/api/auth/login', { method: 'POST', ip, body: { ...credentials(name), password: suppliedPassword } });
    const second = await login('host', host.ip);
    assert.equal(second.status, 200);
    const secondSession = { ...host, cookie: cookieOf(second) };
    const changed = await as(host, '/api/auth/change-password', 'POST', {
      current_password: password, new_password: newPassword
    });
    assert.equal(changed.status, 200);
    assert.equal((await as(host, '/api/profile')).status, 401);
    assert.equal((await as(secondSession, '/api/profile')).status, 401);
    assert.equal((await login('host', host.ip)).status, 401);
    const signedIn = await login('host', host.ip, newPassword);
    assert.equal(signedIn.status, 200);
    const renewed = { ...host, cookie: cookieOf(signedIn) };
    assert.equal((await as(renewed, '/api/profile')).status, 200);
    assert.equal((await as(renewed, '/api/auth/logout', 'POST')).status, 200);
    assert.equal((await as(renewed, '/api/profile')).status, 401);
    await query('UPDATE sessions SET expires_at=$1 WHERE user_id=$2', [Date.now() - 1000, guest.id]);
    assert.equal((await as(guest, '/api/profile')).status, 401);
  });
});

test('login return stays on the current origin', async () => {
  const script = fs.readFileSync(path.join(__dirname, '../assets/zorvi-auth.js'), 'utf8');
  for (const [wanted, expected] of [
    ['/friends', '/friends'], ['/profile/settings?view=security', '/profile/settings?view=security'],
    ['https://other.test', '/profile'], ['//other.test/path', '/profile']
  ]) {
    const elements = new Map();
    let destination;
    const document = {
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, {
          value: '', append() {}, replaceChildren() {}, addEventListener(name, callback) { this[name] = callback; }
        });
        return elements.get(id);
      },
      createTextNode() {},
      createElement() { return {}; }
    };
    vm.runInNewContext(script, {
      URL, URLSearchParams, document,
      location: {
        pathname: '/login', origin: 'https://zorvi.test', search: '?return=' + encodeURIComponent(wanted),
        assign(target) { destination = target; }
      },
      fetch: async () => ({ ok: true, json: async () => ({ user: { id: 1 } }) })
    });
    await elements.get('authForm').submit({ preventDefault() {} });
    assert.equal(destination, 'https://zorvi.test' + expected);
  }
});
