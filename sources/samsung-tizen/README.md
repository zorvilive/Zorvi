# Zorvi Samsung Tizen hosted app

This uses `<tizen:content src="https://zorvi.onrender.com/tv?zorviSamsungApp=1" />`, rather than navigating away from a local stub with `window.location.replace`. The Samsung TV SDK documents this external content configuration, but Samsung restricts hosted applications in its official store. This is a **test build** intended for sideloading on authorized Samsung TVs.

**Deployment order**: upload `zorvi-tv.html` and `assets/zorvi-samsung-remote.js` to your live website first, deploy Render and test `/tv` in Samsung Internet. Then sign `config.xml`/`index.html`/`icon.png` with your Samsung TV certificate using Tizen Studio; install on the target TV using an authorized installer. Keep the original package ID and **same signing certificate** to update an existing installation in place.

**Live website changes**: interface, accounts, catalog and server-side logic are served from the live Zorvi website each time the app starts. The app package itself is **not silently updated** by this mechanism. For Tizen manifest/native privilege/shell changes, distribute a newly signed WGT with a higher version.

**Important limitation**: hosted apps may not expose Samsung/Tizen device APIs to the remote page. D-pad/Enter/Back DOM keyboard handling is implemented in the hosted page. Device testing is essential, and streaming provider playback/DRM support may differ from Fire TV.
