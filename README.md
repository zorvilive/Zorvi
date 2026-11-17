# Zorvi Samsung TV — Fire TV-style launch & website updates (beta)

This fixes the previous black screen with the small **Open Zorvi** link. That build tried `window.location.replace()` from a tiny local launcher; it did not contain the Fire TV interface. This release switches to the Tizen WRT external start-page mechanism.

## GitHub drop-in files

- `zorvi-tv.html`: preserves the current Fire TV interface and download feature; adds one Samsung remote script. **Merge** if your production page has been changed since the earlier Zorvi download-selector release.
- `assets/zorvi-samsung-remote.js`: Samsung Back=10009, directional navigation normalization, restored focus, TV-specific focus ring. No mouse required for menu navigation, where key events are supported.
- `assets/downloads/zorvi-samsung.wgt`: **UNSIGNED beta Tizen package**, version 1.0.1, same package/application ID as the previous beta; does not contain a functional full-screen app locally—it instructs the Tizen runtime to load the live `/tv` interface directly. It cannot be installed without valid signing and device authorization.
- `sources/samsung-tizen/`: source project to import/build/sign with Tizen Studio.

## Installation order

1. Extract the ZIP and upload `zorvi-tv.html`, `assets/zorvi-samsung-remote.js`, and `assets/downloads/zorvi-samsung.wgt` to the **existing** GitHub repository. Commit and deploy on Render. Do not overwrite other updated site files.
2. Verify `https://zorvi.onrender.com/tv` shows your full Zorvi TV GUI on a computer or TV browser.
3. Sign the package with Tizen Studio and your **existing Samsung TV signing profile**, or use an installer capable of valid TV-specific signing. Don't upload certificates or passwords to GitHub.
4. Install the new signed WGT. An in-place update requires compatible package ID and author-signature identity. If the previous WGT was signed by a different service/profile, an uninstall/reinstall may be needed.
5. On TV check remote arrows, OK, Back, login and an authorized compatible video. Hosted app execution is not verified here on real Samsung hardware.

## What 'auto updates' means

After successful first installation, **web content** is loaded from Zorvi's server each time users open the app. A change to `zorvi-tv.html` or its assets can appear without installing another WGT (usual browser caching may cause a delay; use updated script version query strings). Zorvi user accounts still use its existing hosted database and authentication.

The Tizen package, application permissions, native APIs, and installed app version **do not auto-update from GitHub**. Future changes to them require a re-signed package/install or store-based update channel. Never silently run arbitrary executable scripts downloaded from third-party sources.

## Platform notes

- Tested structurally only (XML, JS syntax, ZIP CRC); **not tested on a Samsung TV**.
- Samsung officially restricts hosted apps submitted to the TV App Store and disables Tizen APIs for hosted content. This is for authorized sideload testing, not promised Samsung-store eligibility.
- A website cannot universally bypass TV signing or Tizen installer authorization.
- Samsung browser or older firmware may have playback limits. Zorvi cannot force third-party servers to play.
- If your real production domain differs from `zorvi.onrender.com`, change `tizen:content`, `access`, and `allow-navigation` before signing.
- Do not upload this unsigned WGT as a *verified installable release* to customers.

Official reference: https://developer.samsung.com/smarttv/develop/faq/hosted-applications.html
