# Zorvi Samsung Internet — WGT Download Error Fix

## The issue
Samsung Internet on Samsung Smart TVs can refuse to download unknown executable / app package formats such as `.wgt` and display **“This function is not supported”**. A valid file hosted by Zorvi does not change this browser restriction. Do not rename the WGT as a video or image or assume changing its MIME type fixes the restriction.

## GitHub drop-in
1. Back up the latest Zorvi repo.
2. **Extract this ZIP, then upload its `assets/` folder contents to the `assets/` folder of your existing repo.** Merge, do not overwrite any newer custom edits.
3. Commit and redeploy (Render or your existing deployment).
4. On a Samsung TV open Zorvi → Get TV App → Samsung. The broken download button is now replaced by a readable WGT URL and a QR code to get the file from a phone or computer.
5. On a PC/mobile the download button remains available, provided the WGT exists at `assets/downloads/zorvi-samsung.wgt`.

This ZIP **does not contain any new WGT/APK/IPK** and does not change your existing account, login, movie pages, TV remote controls or download binaries. It patches only the selector UI. Keep the package files from your previous release at their original paths.

## Important Samsung limits
- Samsung TVs won't magically save a `.wgt` through their built-in Internet browser. A third-party installer cannot make the TV browser save the file unless it has an independent file-fetch/install capability.
- If a TV-based installer can accept a direct package URL, use `https://zorvi.onrender.com/assets/downloads/zorvi-samsung.wgt`. Otherwise use the QR code on a phone/computer to retrieve the file, then use an authorized installer.
- Apps2Samsung can sign and sideload custom WGTs from a device on the same local network. Apps2Samsung TV-Store supports installs on the TV once installed and armed, including configured independent repositories.
- The previously provided Zorvi WGT is UNSIGNED, a BETA wrapper that opens Zorvi's live `/tv` page. It is **not validated on physical TVs**. Installation, account sessions, remote D-pad behavior, and actual video playback are still unverified. The patch does not solve those separate issues.
- The QR points to `https://zorvi.onrender.com/assets/downloads/zorvi-samsung.wgt`. If you change your website address, regenerate this QR PNG with the new public URL; the text displayed on the TV uses the current site origin automatically.

## Files
- `assets/zorvi-tv-downloads.js` — Samsung-browser-specific safe handoff
- `assets/zorvi-tv-downloads.css` — styling for handoff panel
- `assets/zorvi-samsung-wgt-qr.png` — QR for the production Render URL

## Validate
- `node --check assets/zorvi-tv-downloads.js`
- Ensure `https://zorvi.onrender.com/assets/downloads/zorvi-samsung.wgt` actually returns the `.wgt` file (not an HTML fallback). If the URL is broken, upload the WGT from your existing beta release.
- Confirm on a real Samsung TV. No real-device test was possible here.

## Installer documentation
- https://github.com/Apps2Samsung/Apps2Samsung
- https://github.com/Apps2Samsung/TV-Store
