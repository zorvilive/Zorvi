# Zorvi Music

Upload the six project files to the existing Zorvi repository, keeping the two files in `assets/` in that directory. Open `/music` after Render deploys the commit.

| Location | Files |
| --- | --- |
| Repository root | `server.js`, `index.html`, `zorvi-music.html`, `zorvi-music-routes.js` |
| `assets/` | `zorvi-music.css`, `zorvi-music.js` |

The included `server.js` is based on the Z20 hardening release. If your GitHub copy has newer server edits, keep them and add the two Music lines to that copy. Install the API alongside the sports routes with `require('./zorvi-music-routes')(app);`. Add the page route alongside the sports page route with `app.get(['/music','/music/'], (req,res)=>res.sendFile(page('zorvi-music.html')));`. If your homepage has newer edits, copy the Music link into its primary navigation.

Audius discovery, audio streaming, and the starter selections work without a new environment variable. For wider YouTube search, enable YouTube Data API v3 in Google Cloud and add its restricted API key to the Render service as `YOUTUBE_API_KEY`. Keep the key server-side. YouTube controls which videos can play inside an embed, and unavailable videos have a YouTube link.

The Music page checks for a hidden ad slot and offers a dismissible reminder. Playback stays available when the reminder appears.

