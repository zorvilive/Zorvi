# Zorvi — Universal Get App / Smart TV Quick Access (GitHub drop-in)

**Existing project, not a rebuild.** This update is based on the supplied Zorvi archive + the November 16 Firestick/admin patch. It adds an always-available **Get App** guide to the Zorvi website and updates the existing TV **Get Zorvi** guide. No server, database, admin panel, accounts, or streaming logic is replaced.

## How to upload to GitHub

1. Back up your current Zorvi GitHub repository, especially if commits have been added since the two supplied archives.
2. Download and **extract this ZIP**. Its folder contains `index.html`, `zorvi-tv.html`, and the `assets/` directory. Upload those files into **the root of the existing GitHub repo**, preserving `assets/` as a folder. Merge / commit changes and redeploy your hosting service.
3. Do NOT upload just the ZIP and expect the website to change. `README.md` may remain in GitHub or be omitted. Do not delete any other existing repo files.
4. If your live GitHub files have newer modifications to `index.html`, `zorvi-tv.html`, `assets/zorvi-tv.js`, or `assets/zorvi-tv.css`, **merge instead of blindly overwriting**. The latter two files are the most recent Firestick versions from the supplied update.

## What users see

- iPhone/iPad: `Get App` button -> Safari Add to Home Screen instructions. Zorvi already has its mobile web-app manifest and install prompt.
- Android: `Get App` -> browser Install app / Add to Home screen instructions. Existing native PWA prompt remains intact.
- Windows/Mac: `Get App` -> browser install or shortcut guide.
- Samsung TV: visiting the main site auto-redirects to `/tv`. `Get Zorvi` -> Samsung Internet bookmark instructions.
- LG Smart TV: visiting the main site auto-redirects to `/tv`. `Get Zorvi` -> LG web browser bookmark instructions.
- Other recognized TV browser user agents: `/tv` with TV-brand-specific guides or the generic TV fallback.
- Existing Zorvi Firestick app wrapper: install prompt hidden; keep using the app.

All guides are available to **every visitor**, not tied to a single person, account, location, or country.

## Test URLs (on your hosted domain)

- `/?install=1`: force-open the universal web install instructions for demo/testing.
- `/tv?setup=1`: force-open TV bookmark instructions. Choose Samsung / LG / Fire TV / Other with your remote.
- `/tv`: the direct TV shortcut link. TV players and login still depend on the existing backend and each browser’s capabilities.
- `/?desktop=1`: avoid TV auto-redirect if a browser has a TV-like user agent.

## Technical limitations

This **does not create** a signed Tizen `.wgt`, LG `.ipk`, native Smart Hub/Launcher tile, or downloadable Fire TV app. Samsung/LG TV browsers generally **do not** support mobile-style website-to-app install in the same way as phone browsers. Browser bookmarks/favorites are the achievable fallback; some models do not offer them or automatically expose them on the TV home screen. Fullscreen and streaming provider support varies across TV browsers. Test on physical TVs before claiming full compatibility.

No new npm dependencies, databases, or API routes. Uses existing icon files: `assets/zorvi-icon-192.png` and `assets/zorvi-icon-512.png` already in Zorvi.
