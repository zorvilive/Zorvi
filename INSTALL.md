# Z24 Zorvi TV layout

Apply this update to the Z23 Zorvi project. Extract the ZIP. Copy `server.js` and `zorvi-tv.html` to the repository root, then copy both files under `assets/` into the repository's existing `assets/` directory. If your current server has changes beyond Z23, merge the home and TV routes from the included server into your current file. Push the update and let Render deploy it.

Open `https://zorvi.onrender.com/` from a Fire TV browser. Zorvi opens `/tv` automatically when the browser identifies itself as Fire TV. The regular homepage opens on desktop, phone, and tablet. `https://zorvi.onrender.com/tv` opens TV mode directly, including from a Fire TV app wrapper.

Use the remote's directions to move the focus outline. Press Select to open a title or control. Back closes the player or search and returns to browsing. Use **Player controls** to move focus into a provider's player. Continue Watching uses the same signed-in Zorvi account and reopens the saved season and episode. Provider-specific controls and playback should be checked on the target Fire TV device.

For an Android Fire TV wrapper, load the HTTPS `/tv` URL. The wrapper can call `window.zorviTvBack?.()` on a native Back event. A true result means TV mode handled the event. A false result lets the wrapper handle navigation or exit normally.
