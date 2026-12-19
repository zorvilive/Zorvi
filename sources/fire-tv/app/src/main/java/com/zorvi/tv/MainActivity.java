package com.zorvi.tv;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoSessionSettings;
import org.mozilla.geckoview.GeckoView;

/**
 * Zorvi Fire TV: keep the proven GeckoView playback engine and user agent.
 * Startup handoff waits for BOTH first content paint and a completed page load,
 * preventing the blank white intermediate frame shown on slower Fire TVs.
 */
public final class MainActivity extends Activity {
    private static final String SITE = "https://zorvi.live/tv?tv=fire&build=175";
    private static final int BACKGROUND = Color.rgb(9, 7, 22);
    private static GeckoRuntime runtime;

    private FrameLayout root;
    private FrameLayout splash;
    private GeckoView view;
    private GeckoSession session;
    private boolean siteStarted;
    private boolean firstPaint = false;
    private boolean pageComplete = false;
    private boolean splashDismissed = false;

    private boolean retryVisible;
    private FrameLayout retryPanel;
    private boolean waitingForPaint;
    private boolean alternateDisplay;
    private final Runnable timeout = () -> {
        if (firstPaint) finishSplashWhenReady();
        else if (!retryVisible && root != null) {
            recovery("Still opening Zorvi. You can wait or retry.");
            waitingForPaint = true;
        }
    };

    private void recovery(String reason) {
        waitingForPaint = false;
        if (root == null || retryVisible || isFinishing()) return;
        root.removeCallbacks(timeout);
        retryVisible = true;
        FrameLayout panel = new FrameLayout(this);
        retryPanel = panel;
        panel.setBackgroundColor(BACKGROUND);
        TextView message = text(reason + "\n\nPress OK to retry   /   Back to exit", 18,
                Color.WHITE, .02f, true);
        message.setFocusable(true);
        message.setFocusableInTouchMode(true);
        message.setOnClickListener(v -> retry());
        panel.addView(message, new FrameLayout.LayoutParams(-1, -1));
        root.addView(panel, new FrameLayout.LayoutParams(-1, -1));
        message.requestFocus();
    }

    private void retry() {
        if (!retryVisible || isFinishing()) return;
        getIntent().putExtra("alternative", !alternateDisplay);
        recreate();
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }

    private void immersive() {
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    private TextView text(String value, int sp, int color, float spacing, boolean bold) {
        TextView v = new TextView(this);
        v.setText(value);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        v.setTextColor(color);
        v.setLetterSpacing(spacing);
        v.setGravity(Gravity.CENTER);
        if (bold) v.setTypeface(Typeface.create("sans-serif", Typeface.BOLD));
        return v;
    }

    private void showBrandedSplash() {
        splash = new FrameLayout(this);
        // A focusable splash stole D-pad focus before the TV app rendered.
        splash.setFocusable(false);
        splash.setClickable(false);
        splash.setBackground(new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{0xff090617, 0xff1a102b, 0xff080816}));
        root.addView(splash, new FrameLayout.LayoutParams(-1, -1));

        View glow = new View(this);
        GradientDrawable halo = new GradientDrawable();
        halo.setShape(GradientDrawable.OVAL);
        halo.setColors(new int[]{0x598d50cf, 0x00211040});
        halo.setGradientType(GradientDrawable.RADIAL_GRADIENT);
        halo.setGradientRadius(dp(210));
        glow.setBackground(halo);
        splash.addView(glow, new FrameLayout.LayoutParams(dp(420), dp(420), Gravity.CENTER));

        LinearLayout center = new LinearLayout(this);
        center.setOrientation(LinearLayout.VERTICAL);
        center.setGravity(Gravity.CENTER_HORIZONTAL);
        splash.addView(center, new FrameLayout.LayoutParams(-2, -2, Gravity.CENTER));

        TextView symbol = text("✦", 47, 0xffd2a9ff, 0f, true);
        center.addView(symbol, new LinearLayout.LayoutParams(-1, dp(68)));
        TextView brand = text("ZORVI", 61, 0xfff7f1ff, .22f, true);
        center.addView(brand, new LinearLayout.LayoutParams(dp(510), dp(90)));
        TextView tagline = text("YOUR ENTERTAINMENT UNIVERSE", 14, 0xffc4abd9, .26f, false);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(-1, -2);
        tp.topMargin = dp(4);
        center.addView(tagline, tp);
        ProgressBar spinner = new ProgressBar(this);
        spinner.setIndeterminate(true);
        spinner.setIndeterminateTintList(ColorStateList.valueOf(0xffc6a0ff));
        LinearLayout.LayoutParams spin = new LinearLayout.LayoutParams(dp(42), dp(42));
        spin.topMargin = dp(42);
        spin.gravity = Gravity.CENTER_HORIZONTAL;
        center.addView(spinner, spin);
        TextView loading = text("PREPARING YOUR EXPERIENCE", 11, 0xffa998c7, .20f, false);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(18);
        center.addView(loading, lp);
    }

    private void finishSplashWhenReady() {
        if (retryVisible || splashDismissed || !firstPaint || root == null || splash == null) return;
        root.removeCallbacks(timeout);
        splashDismissed = true;
        final FrameLayout shown = splash;
        // CSS and the auth overlay need a moment to settle after page load.
        root.postDelayed(() -> {
            if (isFinishing() || root == null || splash != shown) return;
            shown.animate().alpha(0f).setDuration(350)
                    .withEndAction(() -> {
                        if (root != null && shown.getParent() == root) root.removeView(shown);
                        if (splash == shown) splash = null;
                        if (view != null) view.requestFocus();
                    }).start();
        }, 650);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        immersive();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        root = new FrameLayout(this);
        root.setBackgroundColor(BACKGROUND);
        root.setFitsSystemWindows(false);
        setContentView(root);
        showBrandedSplash();
        // Let Android submit the native splash before loading the Gecko libraries.
        root.getViewTreeObserver().addOnPreDrawListener(new android.view.ViewTreeObserver.OnPreDrawListener() {
            @Override public boolean onPreDraw() {
                if (root == null) return true;
                root.getViewTreeObserver().removeOnPreDrawListener(this);
                root.postOnAnimation(() -> {
                    if (root == null || isFinishing() || retryVisible) return;
                    try {
                        startBrowser();
                    } catch (RuntimeException | LinkageError failure) {
                        android.util.Log.e("ZorviStartup", "Browser initialization failed", failure);
                        recovery("Could not start the TV browser");
                    }
                });
                return true;
            }
        });
    }

    private void startBrowser() {
        view = new GeckoView(this);
        alternateDisplay = getIntent().getBooleanExtra("alternative", false);
        if (alternateDisplay) view.setViewBackend(GeckoView.BACKEND_TEXTURE_VIEW);
        view.coverUntilFirstPaint(BACKGROUND);
        view.setFocusable(true);
        view.setFocusableInTouchMode(true);
        root.addView(view, 0, new FrameLayout.LayoutParams(-1, -1));

        if (runtime == null) runtime = GeckoRuntime.create(getApplicationContext());
        // Keep the working GeckoView playback and embedded player configuration.
        GeckoSessionSettings config = new GeckoSessionSettings.Builder()
                .allowJavascript(true)
                .viewportMode(GeckoSessionSettings.VIEWPORT_MODE_DESKTOP)
                .displayMode(GeckoSessionSettings.DISPLAY_MODE_FULLSCREEN)
                .userAgentOverride("Mozilla/5.0 (Android 11; TV; rv:160.0) Gecko/20100101 Firefox/160.0 ZorviTV/1.5 FireOS")
                .build();
        session = new GeckoSession(config);
        session.setContentDelegate(new GeckoSession.ContentDelegate() {
            @Override public void onFirstContentfulPaint(GeckoSession page) {
                runOnUiThread(() -> {
                    if (root == null || page != session || !siteStarted) return;
                    if (waitingForPaint) {
                        root.removeView(retryPanel);
                        retryPanel = null;
                        waitingForPaint = retryVisible = false;
                    }
                    firstPaint = true;
                    // Slow third-party subresources must not block an already painted sign-in page.
                    if (pageComplete) finishSplashWhenReady();
                    else root.postDelayed(MainActivity.this::finishSplashWhenReady, 3500);
                });
            }
            @Override public void onCrash(GeckoSession page) {
                runOnUiThread(() -> { if (page == session) recovery("The TV page stopped responding"); });
            }
            @Override public void onKill(GeckoSession page) {
                runOnUiThread(() -> { if (page == session) recovery("The TV page was closed"); });
            }
            @Override public void onFullScreen(GeckoSession page, boolean fullScreen) {
                runOnUiThread(() -> immersive());
            }
        });
        session.setProgressDelegate(new GeckoSession.ProgressDelegate() {
            @Override public void onPageStart(GeckoSession page, String url) {
                // Gecko emits a successful about:blank stop before the site even starts.
                if (page != session || splashDismissed) return;
                siteStarted = url != null && url.startsWith("https://zorvi.live/tv");
                firstPaint = pageComplete = false;
            }
            @Override public void onPageStop(GeckoSession page, boolean success) {
                runOnUiThread(() -> {
                    if (page != session || splashDismissed || !siteStarted) return;
                    if (success) {
                        pageComplete = true;
                        finishSplashWhenReady();
                    } else recovery("Unable to connect to Zorvi");
                });
            }
        });
        session.setPermissionDelegate(new GeckoSession.PermissionDelegate() {
            @Override public GeckoResult<Integer> onContentPermissionRequest(
                    GeckoSession page, ContentPermission permission) {
                if (permission.permission == PERMISSION_AUTOPLAY_AUDIBLE ||
                        permission.permission == PERMISSION_AUTOPLAY_INAUDIBLE) {
                    return GeckoResult.fromValue(ContentPermission.VALUE_ALLOW);
                }
                return GeckoResult.fromValue(ContentPermission.VALUE_DENY);
            }
        });
        session.open(runtime);
        view.setSession(session);
        root.postDelayed(timeout, 22000);
        session.loadUri(SITE);
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @Override protected void onResume() {
        super.onResume();
        immersive();
    }

    // Fire OS occasionally gives hardware focus to the Activity rather than GeckoView.
    // Restore engine focus before forwarding D-pad/Select through the normal Android path.
    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        final int key = event.getKeyCode();
        if (retryVisible) {
            if (key == KeyEvent.KEYCODE_DPAD_CENTER || key == KeyEvent.KEYCODE_ENTER ||
                    key == KeyEvent.KEYCODE_NUMPAD_ENTER) {
                if (event.getAction() == KeyEvent.ACTION_UP && !event.isCanceled()) retry();
                return true;
            }
            return super.dispatchKeyEvent(event);
        }
        // An invisible hardware surface can still report successful page loads.
        if (key == KeyEvent.KEYCODE_MENU && event.isLongPress()) {
            recovery("Try a different display mode");
            return true;
        }
        if (key == KeyEvent.KEYCODE_DPAD_LEFT || key == KeyEvent.KEYCODE_DPAD_RIGHT ||
            key == KeyEvent.KEYCODE_DPAD_UP || key == KeyEvent.KEYCODE_DPAD_DOWN ||
            key == KeyEvent.KEYCODE_DPAD_CENTER || key == KeyEvent.KEYCODE_ENTER ||
            key == KeyEvent.KEYCODE_NUMPAD_ENTER) {
            if (view != null && !view.hasFocus()) view.requestFocus();
        }
        return super.dispatchKeyEvent(event);
    }

    @Override public void onBackPressed() {
        if (retryVisible || view == null) { super.onBackPressed(); return; }
        long now = SystemClock.uptimeMillis();
        view.dispatchKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ESCAPE, 0));
        view.dispatchKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ESCAPE, 0));
    }

    @Override protected void onDestroy() {
        if (root != null) root.removeCallbacks(timeout);
        if (splash != null) { splash.animate().cancel(); splash = null; }
        if (view != null) { view.releaseSession(); view = null; }
        if (session != null) { if (session.isOpen()) session.close(); session = null; }
        root = null;
        super.onDestroy();
    }
}
