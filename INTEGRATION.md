# Backend integration

This folder includes the LAST AVAILABLE Zorvi Render `server.js` from the user library (November 10), plus the new `/api/tv/catalog` endpoint. **Back up your current GitHub `server.js` first.** If your live server.js has more recent changes, DO NOT overwrite it with this file. Instead copy the single `app.get('/api/tv/catalog', ...)` route into your current server right after the existing catalog route loop. This must go after the `tmdb` helper and before the catch-all routes. The TV frontend falls back to old catalogs if this endpoint is missing, but region/language shelves need it.

TMDB metadata region filters DO NOT confirm streaming availability or territorial rights. Preferred audio requires actual audio tracks from the licensed provider; a language selection cannot force a dub.
