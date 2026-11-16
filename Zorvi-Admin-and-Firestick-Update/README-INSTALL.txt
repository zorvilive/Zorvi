ZORVI — ADMIN STABILITY + SIMPLIFIED FIRE TV / FIRESTICK REMOTE UPDATE
Version: 2026-11-16
Based on the user-provided Zorvi-main (2).zip, combined with the previous
Zorvi-Watch-Page-Time-Fix.zip. Contains targeted changed files only.

INSTALLATION
1. Make a backup of the CURRENT GitHub repository and Render database.
2. Extract this ZIP; copy the files directly into the repository root, preserving
   the assets/ folder (do not place them inside an extra nested directory).
3. Review any changes made to your live repository since Zorvi-main (2).zip.
   The files here overwrite their namesakes. Do not overwrite newer live edits
   without merging, especially index.html and assets/zorvi-player.js.
4. Commit the changes and redeploy the Node/Express server on your hosting platform.
5. Hard-refresh /admin and /tv to clear stale cached JavaScript and CSS.
6. Confirm ZORVI_ADMIN_EMAIL and ZORVI_ADMIN_USER_ID are correctly set on the
   server, matching the exact signed-in admin email and immutable database ID.
7. Test with a regular user and a separate admin session after deployment.

ADMIN PANEL
- Keeps the existing overview, watch-page-time reporting and announcement editor.
- Overview and account directory do not disappear if optional activity/watch
  analytics queries fail. Unavailable figures show a dash, not false zeros.
- Users & Activity can search ALL accounts by email, display name or numeric ID
  (previous implementation only loaded up to 100 accounts).
- Users & Activity has Previous / Next pages, 40 accounts per page.
- Refresh and 30-second automatic updates keep the current page selection.
- Directory search and pagination remain protected by the existing admin
  email+user-ID access control, never publicly available.
- Server-side search uses SQL parameters, not browser-generated SQL strings.
- Existing global announcement publishing/removal script is retained.

FIRE TV / FIRESTICK
- Simpler dark-purple interface, clearer fixed focus highlight, less motion.
- No full-catalogue slide animation or focus enlargement that displaces buttons.
- Directional navigation: Left/Right moves one title within current shelf;
  Up/Down moves to the same column on adjacent shelves.
- Row boundaries do not wrap or jump into the top navigation unexpectedly.
- Search keyboard uses a deliberate 6-column D-pad grid.
- Language/Region setup: Up/Down moves between fields, Left/Right changes
  select values, OK confirms the Save & Continue button.
- Supports legacy Android Fire TV keycodes where key names are unavailable.
- Back, home, search, movies, series, My List and existing player code retained.
- Embedded player controls/source selector have less unpredictable focus behavior.
- CineSrc is first in the default Fire TV provider order; users may still
  manually switch streaming sources. It may not work for all titles/devices.

PREVIOUS WATCH-PAGE-TIME FIX INCLUDED
- Tracks signed-in time on visible movie/episode viewing pages rather than
  requiring stream play events.
- Admin shows per-user time on watch pages; this is NOT verified watch time.
- Continue Watching remains playback-progress-based and is NOT redefined.
- Two PostgreSQL analytics tables are initialized on application startup.

TESTS PERFORMED
- Node.js syntax checks for TV JS and admin backend/frontend scripts.
- Automated Chromium browser test with mocked catalog: Home -> hero -> shelf,
  left/right, up/down, keyboard search, Movies / My List, Back from player.
- Automated Chromium browser test with mocked admin APIs: dashboard data,
  all-user directory, next page, searching, refreshing.
- Backend handler tests with a simulated database: admin authorization,
  user search/pagination and fallback if optional stats queries fail.

LIMITATIONS
- This package was NOT tested against your LIVE PostgreSQL database, live
  streaming sources, or a physical Firestick remote. Browser and API tests
  used simulated responses. Full real-device compatibility cannot be promised.
- No ability to control the UI INSIDE an inaccessible third-party iframe can
  be guaranteed by Zorvi, due to browser/webview cross-origin restrictions.
- Original /admin announcement editor still requires its backend endpoints
  and proper admin authorization. No new admin moderation/power features were
  invented or enabled.
- Fixing the interface does not grant third-party content playback rights.
- If the live repo differs, merging is required rather than blindly replacing.

SMOKE TEST AFTER DEPLOY
A. Sign in as admin, open /admin. Check overview figures.
B. Open Users & Activity, search a member outside the newest 100, page forward.
C. Publish then remove a test announcement. Verify it appears/disappears.
D. Open /tv on Firestick. Try each menu, language settings, onscreen keyboard,
   and D-pad moves across/through shelves; try Back from a player.
E. Test a title with CineSrc, then open More / Change Source; verify controls.
F. Confirm a regular signed-in user's watch-page time updates in /admin.
G. Confirm Continue Watching still reflects stored playback progress.
