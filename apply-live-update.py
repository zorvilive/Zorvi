#!/usr/bin/env python3
"""Idempotent, conservative merge into the existing Zorvi repository.

Only edits small integration anchors in server.js and zorvi-admin.html.
Never replaces application code or silently overwrites unknown anchors.
"""
from __future__ import annotations
import datetime
from pathlib import Path
import shutil
import sys

ROOT = Path(__file__).resolve().parent
BACKUP = ROOT / '.zorvi-live-backups'
REQUIRED = ['zorvi-live.html', 'zorvi-live-admin.html', 'zorvi-live-routes.js',
            'assets/zorvi-live.css', 'assets/zorvi-live.js',
            'assets/zorvi-live-admin.css', 'assets/zorvi-live-admin.js']
for name in REQUIRED + ['server.js', 'zorvi-admin.html']:
    if not (ROOT / name).is_file():
        sys.exit(f'Missing {name}. Extract the update into the root of your Zorvi repository, not a subfolder.')

server_path = ROOT / 'server.js'
admin_path = ROOT / 'zorvi-admin.html'
server = server_path.read_text(encoding='utf-8')
admin = admin_path.read_text(encoding='utf-8')

retention_anchor = "  const initializeRetention = require('./zorvi-retention-routes')({ app, query, requireUser, asyncHandler, tmdb });"
logo_anchor = "  app.get('/zorvi-tab-icon.svg'"
sports_route = "  app.get(['/sports', '/sports/'], (req, res) => res.sendFile(page('zorvi-sports.html')));"
init_anchor = "    await admin.initialize();"
admin_anchor = '<div class="sidebar-bottom">'

missing=[]
if "const liveHub = require('./zorvi-live-routes')" not in server and retention_anchor not in server: missing.append('sports/server initialization anchor')
if "app.get('/admin/live'" not in server and logo_anchor not in server: missing.append('admin route anchor')
if "await liveHub.initialize()" not in server and init_anchor not in server: missing.append('database initialization anchor')
if "page('zorvi-live.html')" not in server and sports_route not in server: missing.append('sports page route')
if 'href="/admin/live"' not in admin and admin_anchor not in admin: missing.append('admin navigation anchor')
if missing:
    sys.exit('No files changed. Unknown repository version; cannot safely merge: ' + ', '.join(missing))

if "const liveHub = require('./zorvi-live-routes')" not in server:
    server = server.replace(retention_anchor,
        "  const liveHub = require('./zorvi-live-routes')({ app, query, requireUser, asyncHandler, isAdmin: admin.isAdmin });\n" + retention_anchor, 1)
if "app.get('/admin/live'" not in server:
    server = server.replace(logo_anchor,
        "  app.get('/admin/live', asyncHandler(async (req, res) => {\n"
        "    const user = await userFromRequest(req);\n"
        "    if (!user) return res.redirect(302, '/login?return=%2Fadmin%2Flive');\n"
        "    if (!admin.isAdmin(user)) return res.status(403).type('text/plain').send('Admin access denied');\n"
        "    res.set('Cache-Control', 'private, no-store').sendFile(page('zorvi-live-admin.html'));\n"
        "  }));\n" + logo_anchor, 1)
if "await liveHub.initialize()" not in server:
    server = server.replace(init_anchor, init_anchor + '\n    await liveHub.initialize();', 1)
if "page('zorvi-live.html')" not in server:
    server = server.replace(sports_route,
        "  app.get(['/sports', '/sports/'], (req, res) => res.sendFile(page('zorvi-live.html')));\n"
        "  app.get('/sports-classic', (req, res) => res.sendFile(page('zorvi-sports.html')));", 1)
if 'href="/admin/live"' not in admin:
    admin = admin.replace(admin_anchor,
        '<div class="sidebar-label">CONTENT</div><nav class="section-nav">'
        '<a class="nav-action" href="/admin/live"><span>◉</span> Live &amp; PPV Manager</a></nav>'
        + admin_anchor, 1)

changed=[]
for p, current, desired in [(server_path, server_path.read_text(encoding='utf-8'), server),
                            (admin_path, admin_path.read_text(encoding='utf-8'), admin)]:
    if current == desired: continue
    BACKUP.mkdir(exist_ok=True)
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d-%H%M%S')
    destination=BACKUP / f'{p.name}.{stamp}.bak'
    shutil.copy2(p,destination)
    p.write_text(desired,encoding='utf-8')
    changed.append(p.name)
print('Zorvi Live integration complete.' if changed else 'Zorvi Live integration already installed; no changes needed.')
print('Updated files:', ', '.join(changed) or 'none')
print('New public page: /sports | Old version: /sports-classic | Admin: /admin/live')
print('Important: no TimStreams streams are imported automatically. Add only authorized provider URLs in the admin manager.')
