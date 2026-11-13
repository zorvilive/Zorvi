'use strict';

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>Zorvi is offline</title><style>:root{color-scheme:dark}body{font:1rem system-ui;background:#090714;color:#f8f1ff;' +
    'margin:12vh auto 0;width:min(90%,32rem)}a{color:#e2baff}</style><h1>Zorvi is offline</h1>' +
    '<p>Reconnect to the internet, then reopen this page.</p><a href="">Try again</a></html>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  )));
});
