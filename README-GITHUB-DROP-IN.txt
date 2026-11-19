ZORVI WATCH TOGETHER — GITHUB DROP-IN UPDATE
================================================
Source: Zorvi-main (2)(2).zip plus the newer TV-Series-Host-Handover-CineSrc
feature patch. Newer party modules are preserved because the full source ZIP
contains older versions of those feature files.

INSTALL
1. Create a backup GitHub branch before merging.
2. Extract ZIP contents into the repository ROOT (not a new nested folder).
   Overwrite matching paths and keep files within assets/ in their folder.
3. Commit and deploy. Hard refresh if browsers have cached old scripts.
4. Test movies and series with two accounts on mobile and desktop.

WHAT CHANGED
- Host-only PLAY FOR EVERYONE and PAUSE FOR EVERYONE controls.
- Simpler Sync label, host/guest intro, button-based server selector.
- Shorter user-facing statuses, without removing actual error handling.
- Host Play publishes the room command without waiting for iframe telemetry.
- CineSrc guest player receives initial seek on iframe load when supported.
- Closed rooms reset the party playback position, not personal progress.
- Direct episode clicks no longer re-trigger a duplicate asynchronous switch.
- Server-selection styles updated to match Zorvi.

LIMITATIONS
- Third-party cross-origin iframe providers may ignore commands or require
  an initial user click to enable autoplay. This patch cannot override that.
- Real streaming availability and simultaneous playback have not been verified
  in an external browser here. Do not consider those guarantees established.
- The metadata service, account permissions, member limits, full-site analytics,
  personal Continue Watching, and watch-page timers are not intentionally changed.
