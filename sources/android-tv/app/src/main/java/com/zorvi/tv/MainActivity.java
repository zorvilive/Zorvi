package com.zorvi.tv;

import android.app.Activity;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;

import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoSessionSettings;
import org.mozilla.geckoview.GeckoView;

/**
 * Side-by-side Fire TV video-rendering diagnostic: embedded GeckoView only.
 * The exact existing Zorvi /tv UI and embedded video sources stay on zorvi.live.
 * No browser bar, external browser, native substitute catalog, or website edits.
 */
public final class MainActivity extends Activity {
    private static final String SITE = "https://zorvi.live/tv";
    private static GeckoRuntime runtime;
    private GeckoView view;
    private GeckoSession session;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);

        view = new GeckoView(this);
        view.setFocusable(true);
        view.setFocusableInTouchMode(true);
        setContentView(view);
        if (runtime == null) runtime = GeckoRuntime.create(getApplicationContext());

        GeckoSessionSettings config = new GeckoSessionSettings.Builder()
                .allowJavascript(true)
                .viewportMode(GeckoSessionSettings.VIEWPORT_MODE_DESKTOP)
                .displayMode(GeckoSessionSettings.DISPLAY_MODE_FULLSCREEN)
                // Existing TV site recognizes ZorviTV/ and gives TV-specific controls.
                .userAgentOverride("Mozilla/5.0 (Android 11; TV; rv:160.0) Gecko/20100101 Firefox/160.0 ZorviTV/1.5 FireOS")
                .build();
        session = new GeckoSession(config);
        // GeckoView's own surface renders the page and fullscreen videos.
        session.setContentDelegate(new GeckoSession.ContentDelegate() {});
        session.setPermissionDelegate(new GeckoSession.PermissionDelegate() {
            @Override public GeckoResult<Integer> onContentPermissionRequest(
                    GeckoSession browser, ContentPermission permission) {
                if (permission.permission == PERMISSION_AUTOPLAY_AUDIBLE ||
                        permission.permission == PERMISSION_AUTOPLAY_INAUDIBLE) {
                    // Play comes from the TV remote and can be triggered by Zorvi's
                    // CineSrc iframe adapter rather than a direct HTML click.
                    return GeckoResult.fromValue(ContentPermission.VALUE_ALLOW);
                }
                // Do not silently grant DRM, camera, mic, geolocation, etc.
                return GeckoResult.fromValue(ContentPermission.VALUE_DENY);
            }
        });
        session.open(runtime);
        view.setSession(session);
        session.loadUri(SITE);
        view.requestFocus();
    }

    @Override public void onBackPressed() {
        if (view == null) { super.onBackPressed(); return; }
        // The existing Zorvi TV page closes the movie/episode overlay on Escape.
        // Its in-app mode does not create a history entry for every overlay.
        long now = SystemClock.uptimeMillis();
        view.dispatchKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ESCAPE, 0));
        view.dispatchKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ESCAPE, 0));
    }

    @Override protected void onDestroy() {
        if (view != null) { view.releaseSession(); view = null; }
        if (session != null) { session.close(); session = null; }
        super.onDestroy();
    }
}
