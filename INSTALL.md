# Z23 Zorvi announcements and cinema navigation

Apply this update to the Z22 Zorvi project. Extract the ZIP and copy `server.js`, `index.html`, and `zorvi-admin-routes.js` into the repository root. Copy the seven files under `assets/` into the repository's existing `assets/` directory. If you have made newer changes to any of those files, merge the changes into the current version before pushing. Render creates the announcement table on startup using Zorvi's existing PostgreSQL connection.

In `/admin`, open **Global announcement** on the overview. Enter up to 360 characters and select **Publish**, **Update**, or **Take down**. Open pages check for changes about every ten seconds while visible. The message stays in the database until an admin changes or removes it.

The banner hides while media is playing in that tab. For embedded players that do not report playback state to Zorvi, it hides while the player is open.

In Cinema Mode, the **ZORVI** logo opens Home. For series, **Seasons** opens the season list. Choose a season to see its episodes, then press **Seasons** again to return to the season list.

**Continue Watching** is in the navigation and at the top of Home's discovery section. Signed-in viewers can reopen their exact saved episode. Native playback can resume at its measured time. External embeds record the title or episode opened.
