# Zorvi — Universal TV Apps (BETA) — GitHub Drop-In

This contains **actual package archives, not empty placeholders**, and the corresponding buildable source projects. All packages launch the **existing** Zorvi TV page at `https://zorvi.onrender.com/tv`, so the website and account service stay on your server. **None has been installed on a physical TV in this environment**, and we could not verify that your live Zorvi server was reachable from a TV. Treat these as **pre-release test builds**, not guaranteed working releases.

## What is included

| File uploaded to your website | Platform | Status |
| --- | --- | --- |
| `assets/downloads/zorvi-android-tv.apk` | Android / Google TV | JAR/v1 signed *minimal beta APK* created without Android SDK; signature and archive validated, **not device-tested**. Native Android icon and additional player features need a full Gradle build. |
| `assets/downloads/zorvi-fire-tv.apk` | Android-based Fire TV | Same signed APK, **not tested** and not designed for Vega OS Fire TV devices. May conflict if an existing Fire TV app uses `com.zorvi.tv` with another signature. |
| `assets/downloads/zorvi-lg.ipk` | LG webOS | Unverified webOS IPK (`ar` / tar package), includes hosted launcher; structure checked. Repackage using official `ares-package` CLI before public distribution. |
| `assets/downloads/zorvi-samsung.wgt` | Samsung Tizen | **UNSIGNED** Tizen web widget archive. Must be signed *for target TV*, e.g. Apps2Samsung or Samsung Tizen Studio. It is **not directly installable** as downloaded. |

The web selector (`index.html`, `zorvi-tv.html`, `assets/zorvi-tv-downloads.*`) recommends the matching platform package. It now labels available packages as **BETA**, and explains manufacturer limitations. Existing web logins and player scripts are untouched.

## Put it in GitHub

1. Back up the existing Zorvi repository. Extract `Zorvi-TV-Apps-GitHub-Release-BETA.zip`.
2. Upload **the ZIP contents**, preserving paths, into the repository root. `assets/downloads/` is where the selector expects the binaries.
3. If `index.html`, `zorvi-tv.html`, or `assets/zorvi-tv-downloads.js` have been edited recently, **merge** this change rather than overwriting newer work. They were based on the user's latest supplied download-selector package.
4. Commit, let Render redeploy, then open `/tv?downloads=1` to test download links. Check the files are served as binary, not your HTML 404 fallback.
5. Only advertise the beta publicly after testing a real TV for login, D-pad focus, Back, video playback, and install/update behavior.

## Samsung bypass — what works and what doesn't

A website cannot sidestep Tizen's mandatory app signature validation. This supplied WGT is a real **unsigned** widget suitable as **input** to an installer capable of signing it for the target TV. **Apps2Samsung** supports installing custom WGTs and managing signing; it typically requires a phone/PC on the TV's network for the initial setup. A separately configured TV-Store can later install compatible catalog packages from the TV. Neither is a universal browser-download -> install system for arbitrary Samsung TVs. References: https://github.com/Apps2Samsung/Apps2Samsung and https://developer.samsung.com/smarttv/develop/tools/additional-tools/vscode/creating-certificates.html .

To sign a WGT yourself: open `sources/samsung-tizen` in Tizen Studio, choose your TV certificate profile, build a **signed package**, authorize the target TV's DUID, and deploy it using Samsung's development tools. **Do not commit signing certificates or passwords.**

## LG

Use official webOS CLI to rebuild from sources: `ares-package sources/lg-webos`. Install only with an authorized webOS installation method, normally Developer Mode or official distribution. A browser download is not an installer. Reference: https://webostv.developer.lge.com/develop/getting-started/build-your-first-web-app .

## Android TV and Fire TV

The APK is a minimalist WebView launcher configured to open the existing Zorvi TV page in an Android TV Activity. The APK was signed with a **private test-stage signing key** in a separate download (not in this public GitHub ZIP). **Keep that signing key privately** if you want to update the test app without uninstalling. The richer Android Studio / Gradle source project under `sources/android-tv/` has a branded icon, banner, fullscreen mode, JS and DOM storage, and a native Back handler; rebuild with an Android SDK and the same signing key before production. Existing Fire TV installs may have a conflicting signature or package name. APK works only on Android-based devices; new Fire TV operating systems may differ.

The built-in web view inherits TV-D-pad handling from the served `/tv` page. It does not guarantee third-party iframe/player keyboard support, and video decoding/DRM formats vary by TV.

## Security and capabilities

- Account login occurs through `zorvi.onrender.com`; users sign in separately on each device, using the same account.
- The app does not contain a new database and cannot repair backend authentication, session persistence, watch stats or video providers.
- Do not promise updates or universal support until testing on actual TVs.
- These wrappers open Zorvi over HTTPS and require online service availability.

## Quick checks already completed

- Android ZIP/DEX header and checksums + binary manifest chunk boundaries validated; JAR signature verified by `jarsigner`.
- Samsung WGT: ZIP integrity and XML format checked; intentionally **not signed**.
- LG IPK: `ar` members and tar archive verified; not validated using LG's official packager.
- JavaScript checked with Node syntax validator.

