ZORVI WATCH-PAGE TIME TRACKING — DROP-IN PATCH
Based on the supplied "Zorvi-main (2).zip" source.

INSTALL:
1. Back up your current repository and database.
2. Copy ALL included files to your GitHub repository ROOT, preserving the
   assets/ directory. The included HTML files refer to assets by this path.
3. Commit, push, and redeploy your Node/Express hosting service (e.g., Render).
4. Once deployed, sign in to a Zorvi user account, open a movie/episode viewer
   and keep that tab visible for 30-60 seconds, then close the viewer.
5. Sign in as admin, open /admin and refresh. Check "TIME ON WATCH PAGES"
   and the Users & Activity table's per-user page time column.

WHAT THIS DOES:
- Tracks visible time spent inside Zorvi's movie and episode viewer overlay.
- Counts time from the moment the viewing page opens (not the Play button).
- Tracks only signed-in members, stops while tab is hidden, and caps the time
  credited across long browser sleep/background gaps.
- Keeps Continue Watching's existing playback progress code untouched.
- Creates two new PostgreSQL tables on server startup.
- Keeps admin registered-user counts available if optional activity data fails.

IMPORTANT:
- Time shown is VIEWER PAGE TIME, not actual video playback time.
- Previous watch-page time cannot be retroactively reconstructed.
- Backend requires writable PostgreSQL database and existing admin config.
- This patch has been syntax-checked and passed 8 unit tests; it has NOT been
  tested against your live deployed Zorvi account/database.
- If your GitHub repository changed after the supplied ZIP was created, compare
  current files before overwriting them, especially assets/zorvi-player.js.
