# Zorvi Samsung TV remote patch — November 16, 2026

This package is a **targeted source patch**, NOT a signed Samsung `.wgt` application.

## Files
- `zorvi-tv.js`
- `assets/zorvi-tv.js`

Both files were based on the user's latest `Zorvi-Admin-and-Firestick-Update.zip`. Do not blindly overwrite changes made to the live GitHub repo after that ZIP; merge the diff below.

## Changes
1. Samsung Back / Return (`10009`) is normalized to `GoBack`, so existing Zorvi menus can close one layer at a time.
2. Samsung media keycodes `10252`, `415`, `19`, `412`, `417` map to existing TV player actions.
3. Optional media keys are registered via `tizen.tvinputdevice` only where available; the standard D-pad, Enter and Back are not registered.
4. Tizen packaged app is treated as an installed TV app for the existing player history behavior. Fire TV logic remains.

## Important limits
- This is **not** an installable Samsung TV app. Tizen Studio, a Samsung signing certificate, Tizen `config.xml`, local asset bundling and integration with the remote API are still required.
- The backend's `SameSite: strict` auth cookies and `X-Frame-Options: DENY` prevent a naive embedded remote-webpage wrapper from being a complete implementation. Do NOT weaken global auth or allow arbitrary CORS merely to make a wrapper work.
- For a real Tizen app, preserve the Zorvi TV frontend and build an explicit HTTPS API authentication/pairing flow for Samsung. Package local assets for store-eligible architectures.
- Third-party iframe players may not support Samsung focus or playback control. Test direct, authorized media streams with Samsung APIs for reliable playback.
- No physical Samsung TV or live backend was used in testing; this patch is code-level only.

## Steps to begin
1. Install Samsung Tizen Studio, Samsung TV Extension and Samsung Certificate Extension.
2. On Samsung TV: Apps > Settings, enter 12345, enable Developer Mode, enter PC IP, reboot. Connect through Device Manager (port 26101).
3. Create a **TV Web Application > Basic Project** in Tizen Studio. Let the wizard generate a unique `config.xml` application/package ID; set minimum Tizen version for oldest supported TV (2023 commonly Tizen 7.0).
4. Package the existing `zorvi-tv.html`, `zorvi-tv.css`, `zorvi-tv.js` and player assets locally, with relative resource references and a configured HTTPS backend API.
5. Implement a secure Samsung TV account linking / API auth mechanism instead of relying on web site same-origin cookies.
6. Test Back, 4-way navigation, search, source picker and login on the real TV. Test CineSrc and other providers; compatibility is not guaranteed.
7. Create Samsung author/distributor certificate including your TV DUID, build a signed `.wgt` and Run As > Tizen Web Application.

## Suggested verification before rollout
- [ ] Samsung remote D-pad moves exactly one item, no wrap across shelf boundaries.
- [ ] OK, Back and search keyboard work in menus, modals, player.
- [ ] All TV data loads from production HTTPS API without unrestricted CORS.
- [ ] Device account pairing, Continue Watching and logout work.
- [ ] Player works with supported, authorized formats on Samsung Tizen.
- [ ] TV app update strategy is defined separately from remote server deployments.
