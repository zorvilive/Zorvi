'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '../../../..');
const tvJs = fs.readFileSync(path.join(root, 'assets/zorvi-tv.js'), 'utf8');
const bridgeJs = fs.readFileSync(path.join(root, 'sources/android-tv/app/src/main/assets/fire-tv-silk-bridge.js'), 'utf8');

function parseWebsiteWatch(search) {
  // Run the ACTUAL parser from the website, not a duplicated test-only regex.
  const section = tvJs.match(/  const silkWatchLink = \(\(\) => \{[\s\S]*?\n  \}\)\(\);/);
  assert.ok(section, 'TV website watch parser must exist');
  const script = section[0].replace('const silkWatchLink = ', 'globalThis.silkWatchLink = ') +
    '\n globalThis.silkWatchLink';
  return vm.runInNewContext(script, { location: {search}, URLSearchParams });
}

function bridgeClick({ key='movie-123', season=1, episode=1, clicked=true }={}) {
  const events = new Map(), urls=[];
  const window = {
    location: { assign: url => urls.push(url) },
    addEventListener(type, callback) { events.set(type, callback); }
  };
  const context = {
    window,
    document:{documentElement:{classList:{contains: name => name === 'zorvi-tv'}}},
    setTimeout(callback) { callback(); },
    currentDetail:key, currentSeason:season, currentEpisode:episode,
    encodeURIComponent
  };
  vm.runInNewContext(bridgeJs, context);
  assert.ok(events.has('click'), 'Fire TV Play interception must be installed');
  events.get('click')({target: {closest: selector => clicked && selector === '#detailWatch' ? {} : null}});
  return urls;
}

test('Silk accepts movie title and exact TV season/episode',()=>{
  const movie = parseWebsiteWatch('?watch=movie-123');
  assert.equal(movie.key,'movie-123');
  assert.equal(movie.type,'movie');
  assert.equal(movie.id,123);
  const episode = parseWebsiteWatch('?watch=tv-456&season=4&episode=7');
  assert.equal(episode.key,'tv-456');
  assert.equal(episode.type,'tv');
  assert.equal(episode.season,4);
  assert.equal(episode.episode,7);
});

test('Silk URL parser rejects malformed and unsafe media IDs',()=>{
  for (const value of ['movie-0','movie-001','movie-9%2f123','evil-123','movie-123extra','tv-999999999999','https://example.com','movie-2&redirect=https://evil.example']) {
    const link = parseWebsiteWatch('?watch='+encodeURIComponent(value));
    assert.equal(link, null, 'unsafe watch value '+value);
  }
});

test('Silk URL parser clamps invalid season and episode numbers',()=>{
  const result=parseWebsiteWatch('?watch=tv-15&season=9999&episode=-1');
  assert.equal(result.season,1);
  assert.equal(result.episode,1);
});

test('Fire TV sends only exact selected title/episode to first-party HTTPS handoff',()=>{
  assert.deepEqual(bridgeClick({key:'tv-123',season:2,episode:9}),[
    'https://zorvi.live/__zorvi_native_silk?media=tv-123&season=2&episode=9'
  ]);
  assert.deepEqual(bridgeClick({key:'movie-64'}),[
    'https://zorvi.live/__zorvi_native_silk?media=movie-64&season=1&episode=1'
  ]);
  assert.deepEqual(bridgeClick({key:'tv-23',season:1200,episode:0}),[
    'https://zorvi.live/__zorvi_native_silk?media=tv-23&season=1&episode=1'
  ]);
});

test('Fire TV does not intercept other controls or unsafe movie IDs',()=>{
  assert.deepEqual(bridgeClick({key:'movie-5', clicked:false}),[]);
  assert.deepEqual(bridgeClick({key:'movie-0'}),[]);
  assert.deepEqual(bridgeClick({key:'movie-2/../../escape'}),[]);
  assert.deepEqual(bridgeClick({key:'https://evil.example'}),[]);
});
