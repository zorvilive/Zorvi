package com.zorvi.tv;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.res.AssetManager;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Zorvi Fire TV host for the EXISTING TV website.
 *
 * Reuses zorvi.live/tv and its own embedded-player adapters, selected servers,
 * account UI, episodes, progress, and remote-focused controls. Unlike the old
 * direct-stream-only VideoView prototype, the player lives in the TV website.
 *
 * Cross-origin video provider compatibility varies by provider and WebView;
 * this app does not extract, proxy, or bypass their playback restrictions.
 */
public final class MainActivity extends Activity {
    private static final String TV_URL = "https://zorvi.live/tv";
    private FrameLayout root;
    private FrameLayout statusLayer;
    private TextView statusText;
    private Button retryButton;
    private WebView browser;
    private View fullscreenVideo;
    private WebChromeClient.CustomViewCallback fullscreenCallback;
    private boolean loadFailed;
    private int pageSequence = 0;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        showImmersive();
        root = new FrameLayout(this);
        getWindow().setStatusBarColor(Color.BLACK);
        root.setBackgroundColor(Color.BLACK);
        setContentView(root);
        configureBrowser();
        buildStatusLayer();
        browser.loadUrl(TV_URL);
    }

    private void showImmersive() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN |
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY |
            View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
            View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
            View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        );
    }

    private int dp(int number) {
        return Math.round(getResources().getDisplayMetrics().density * number);
    }

    private static boolean isZorviUrl(Uri uri) {
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) return false;
        String host = uri.getHost();
        return host != null && ("zorvi.live".equalsIgnoreCase(host) || "www.zorvi.live".equalsIgnoreCase(host));
    }

    private void configureBrowser() {
        browser = new WebView(this);
        // The previous APK made the ENTIRE WebView opaque (#0a0612),
        // defeating Zorvi's earlier .tv-playing transparent CSS workaround.
        // Keep the NATIVE root black, but make WebView's backing surface clear
        // so Fire OS can composite a video surface underneath the HTML layer.
        browser.setBackgroundColor(Color.TRANSPARENT);
        // Let Fire OS choose the WebView compositor layer. Forcing a hardware
        // layer here can obscure the independent video decoder SurfaceView.
        browser.setFocusable(true);
        browser.setFocusableInTouchMode(true);
        browser.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setLoadsImagesAutomatically(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) settings.setSafeBrowsingEnabled(true);

        // TV-site JavaScript recognizes the app by the appended marker.
        settings.setUserAgentString(settings.getUserAgentString() + " ZorviTV/1.4 FireOS");
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        // Embedded video providers may require cookies under their own origin.
        cookies.setAcceptThirdPartyCookies(browser, true);

        browser.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (!request.isForMainFrame()) return false;
                Uri destination = request.getUrl();
                if (isSilkBridgeUrl(destination)) {
                    openSilkPlayback(destination);
                    return true;
                }
                // External sites are not permitted to replace the Zorvi home screen.
                return !isZorviUrl(destination);
            }

            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri destination = Uri.parse(url);
                if (isSilkBridgeUrl(destination)) {
                    openSilkPlayback(destination);
                    return true;
                }
                return !isZorviUrl(destination);
            }

            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                loadFailed = false;
                pageSequence++;
                showStatus("Loading Zorvi TV…", false);
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (loadFailed) return;
                final int loadedPage = pageSequence;
                // Keep the native dark splash on top until the APP-ONLY TV
                // stylesheet has been injected and the next WebView frame can paint.
                // Previously the splash was removed before evaluateJavascript ran,
                // exposing a white, unstyled 'Zorvi' page and layout reflow.
                applyNativeTvTheme(() -> {
                    if (loadFailed || loadedPage != pageSequence || isFinishing()) return;
                    statusLayer.setVisibility(View.GONE);
                    browser.requestFocus();
                    restoreFocus();
                });
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    loadFailed = true;
                    showStatus("Could not reach zorvi.live. Check your internet connection.", true);
                }
            }

            @Override public void onReceivedHttpError(WebView view, WebResourceRequest request,
                    android.webkit.WebResourceResponse response) {
                if (request.isForMainFrame() && response.getStatusCode() >= 400) {
                    loadFailed = true;
                    showStatus("Zorvi is unavailable (HTTP " + response.getStatusCode() + ").", true);
                }
            }
        });

        browser.setWebChromeClient(new WebChromeClient() {
            @Override public void onShowCustomView(View view, CustomViewCallback callback) {
                if (fullscreenVideo != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                fullscreenVideo = view;
                fullscreenCallback = callback;
                // Keep the underlying WebView attached: Fire OS WebView video
                // surfaces can stop painting when their owner is set to GONE.
                statusLayer.setVisibility(View.GONE);
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                view.requestFocus();
                showImmersive();
            }

            @Override public void onHideCustomView() {
                closeFullscreen();
            }

            @Override public boolean onCreateWindow(WebView view, boolean isDialog,
                    boolean isUserGesture, android.os.Message resultMsg) {
                // Never let external-player popup windows hijack the app.
                return false;
            }

            @Override public void onPermissionRequest(PermissionRequest request) {
                // A movie player does not need a TV camera or microphone.
                request.deny();
            }
        });
        root.addView(browser, new FrameLayout.LayoutParams(-1, -1));
    }

    private void buildStatusLayer() {
        statusLayer = new FrameLayout(this);
        statusLayer.setBackgroundColor(0xff10091d);
        LinearLayout column = new LinearLayout(this);
        column.setOrientation(LinearLayout.VERTICAL);
        column.setGravity(Gravity.CENTER);
        column.setPadding(dp(26), dp(20), dp(26), dp(20));

        TextView logo = new TextView(this);
        logo.setText("ZORVI");
        logo.setTextSize(40);
        logo.setTextColor(0xffd3a6ff);
        logo.setGravity(Gravity.CENTER);
        column.addView(logo, new LinearLayout.LayoutParams(-1, dp(80)));

        statusText = new TextView(this);
        statusText.setTextSize(18);
        statusText.setTextColor(Color.WHITE);
        statusText.setGravity(Gravity.CENTER);
        column.addView(statusText, new LinearLayout.LayoutParams(-1, dp(62)));

        retryButton = new Button(this);
        retryButton.setText("Try again");
        retryButton.setAllCaps(false);
        retryButton.setOnClickListener(v -> browser.loadUrl(TV_URL));
        column.addView(retryButton, new LinearLayout.LayoutParams(dp(220), dp(58)));

        FrameLayout.LayoutParams center = new FrameLayout.LayoutParams(dp(600), -2, Gravity.CENTER);
        statusLayer.addView(column, center);
        root.addView(statusLayer, new FrameLayout.LayoutParams(-1, -1));
        showStatus("Loading Zorvi TV…", false);
    }

    private void showStatus(String message, boolean error) {
        if (statusLayer == null) return;
        statusText.setText(message);
        retryButton.setVisibility(error ? View.VISIBLE : View.GONE);
        statusLayer.setVisibility(View.VISIBLE);
        if (error) retryButton.requestFocus();
    }

    private void applyNativeTvTheme(Runnable onReady) {
        if (browser == null) return;
        try (InputStream in = getAssets().open("fire-tv-overrides.css");
             ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
            byte[] data = new byte[4096];
            int read;
            while ((read = in.read(data)) != -1) buffer.write(data, 0, read);
            String css = buffer.toString("UTF-8");
            String js = "(function(){if(!document.documentElement.classList.contains('zorvi-tv'))return;" +
                "document.documentElement.classList.add('zorvi-fire-native');" +
                "var el=document.getElementById('zorvi-native-theme');" +
                "if(!el){el=document.createElement('style');el.id='zorvi-native-theme';document.head.appendChild(el);}" +
                "el.textContent=" + JSONObject.quote(css) + ";})();";
            browser.evaluateJavascript(js, result -> {
                // The local script installs a trusted MAIN-FRAME click listener.
                // It navigates to an internal custom URI which this Activity
                // intercepts; it never exposes an Android JavascriptInterface
                // to untrusted cross-origin video iframes.
                try (InputStream bridgeStream = getAssets().open("fire-tv-silk-bridge.js");
                     ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                    byte[] chunk = new byte[4096];
                    int length;
                    while ((length = bridgeStream.read(chunk)) != -1) bytes.write(chunk, 0, length);
                    browser.evaluateJavascript(bytes.toString("UTF-8"), ignored -> browser.postDelayed(onReady, 220));
                } catch (Exception missingBridge) {
                    browser.postDelayed(onReady, 220);
                }
            });
        } catch (Exception ignored) {
            // Missing optional CSS must not make the startup screen permanent.
            if (browser != null) browser.postDelayed(onReady, 220);
        }
    }

    private static boolean isSilkBridgeUrl(Uri uri) {
        // Only an HTTPS main-frame navigation on our exact domain and
        // purpose-specific path may launch Silk. No arbitrary browser URLs.
        return isZorviUrl(uri) && "/__zorvi_native_silk".equals(uri.getPath());
    }

    private void openSilkPlayback(Uri route) {
        if (!isSilkBridgeUrl(route)) return;
        final String media = route.getQueryParameter("media");
        if (media == null || !media.matches("^(movie|tv)-[1-9][0-9]{0,9}$")) return;
        final int season = boundedEpisode(route.getQueryParameter("season"));
        final int episode = boundedEpisode(route.getQueryParameter("episode"));
        final String url = TV_URL + "?watch=" + Uri.encode(media) +
            "&season=" + season + "&episode=" + episode;
        // Stop the current embedded player before handing playback to Silk.
        // Native Back can merely reveal hidden controls, so click the real
        // close button instead to avoid a second audio stream in the background.
        if (browser != null) {
            browser.evaluateJavascript(
                "(function(){ try { var close=document.querySelector('.zpv-overlay .zpv-utilities button');" +
                "if(close) close.click(); } catch(e){} })();",
                ignored -> openInBrowser(url));
        } else openInBrowser(url);
    }

    private static int boundedEpisode(String value) {
        try {
            int number = Integer.parseInt(value);
            return number >= 1 && number <= 500 ? number : 1;
        } catch (Exception ignored) { return 1; }
    }

    private void openInBrowser(String target) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(target));
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        intent.setPackage("com.amazon.cloud9"); // Amazon Silk on Fire TV.
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException exception) {
            // Other Android TV devices may use a different browser.
            intent.setPackage(null);
            try { startActivity(intent); }
            catch (ActivityNotFoundException missingBrowser) {
                new AlertDialog.Builder(this)
                    .setTitle("Browser unavailable")
                    .setMessage("Open " + TV_URL + " in a supported TV browser.")
                    .setPositiveButton("OK", (d, which) -> restoreFocus())
                    .show();
            }
        }
    }

    private void playbackHelp() {
        final String[] options = {
            "Try another source in Zorvi",
            "Open Zorvi in Fire TV browser",
            "Reload Zorvi TV",
            "Cancel"
        };
        new AlertDialog.Builder(this)
            .setTitle("Playback help")
            .setMessage("If you hear audio but see a black picture, the Fire TV WebView " +
                "or selected player may not render that source. Try another source or open Zorvi in Silk.")
            .setItems(options, (dialog, which) -> {
                if (which == 0) {
                    if (browser != null) browser.evaluateJavascript(
                        "(function(){var b=document.getElementById('tvServerButton') ||" +
                        "document.getElementById('zpv-change');if(b)b.click();})()", null);
                    restoreFocus();
                } else if (which == 1) openInBrowser(TV_URL);
                else if (which == 2 && browser != null) browser.reload();
                else restoreFocus();
            }).show();
    }

    private void restoreFocus() {
        if (browser == null) return;
        browser.evaluateJavascript(
            "if (typeof window.zorviTvRestoreFocus === 'function') window.zorviTvRestoreFocus();", null);
    }

    private void closeFullscreen() {
        if (fullscreenVideo == null) return;
        View old = fullscreenVideo;
        WebChromeClient.CustomViewCallback callback = fullscreenCallback;
        fullscreenVideo = null;
        fullscreenCallback = null;
        root.removeView(old);
        if (callback != null) callback.onCustomViewHidden();
        restoreFocus();
        showImmersive();
    }

    private void handleBack() {
        if (fullscreenVideo != null) {
            closeFullscreen();
            return;
        }
        if (loadFailed) {
            browser.loadUrl(TV_URL);
            return;
        }
        // First let the Zorvi TV website dismiss its player, source picker,
        // episode selector, modal, or details screen.
        browser.evaluateJavascript(
            "(function(){ try { return typeof window.zorviTvBack === 'function' " +
            "&& window.zorviTvBack() === true; } catch(e) { return false; } })();",
            handled -> {
                if (isFinishing() || isDestroyed()) return;
                if ("true".equals(handled)) {
                    restoreFocus();
                } else if (browser.canGoBack()) {
                    browser.goBack();
                } else {
                    new AlertDialog.Builder(this)
                        .setTitle("Exit Zorvi?")
                        .setMessage("Return to your Fire TV home screen?")
                        .setPositiveButton("Exit", (dialog, which) -> finish())
                        .setNegativeButton("Stay", (dialog, which) -> restoreFocus())
                        .show();
                }
            });
    }

    private static String remoteKeyName(int code) {
        switch (code) {
            case KeyEvent.KEYCODE_DPAD_LEFT: return "ArrowLeft";
            case KeyEvent.KEYCODE_DPAD_RIGHT: return "ArrowRight";
            case KeyEvent.KEYCODE_DPAD_UP: return "ArrowUp";
            case KeyEvent.KEYCODE_DPAD_DOWN: return "ArrowDown";
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER: return "Enter";
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: return "MediaPlayPause";
            case KeyEvent.KEYCODE_MEDIA_PLAY: return "MediaPlay";
            case KeyEvent.KEYCODE_MEDIA_PAUSE: return "MediaPause";
            case KeyEvent.KEYCODE_MEDIA_REWIND: return "MediaRewind";
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: return "MediaFastForward";
            default: return null;
        }
    }

    @Override public boolean dispatchKeyEvent(KeyEvent event) {
        int code = event.getKeyCode();
        if (code == KeyEvent.KEYCODE_MENU) {
            if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) playbackHelp();
            return true;
        }
        if (code == KeyEvent.KEYCODE_BACK || code == KeyEvent.KEYCODE_ESCAPE) {
            if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) handleBack();
            return true;
        }
        if (fullscreenVideo == null && statusLayer != null &&
                statusLayer.getVisibility() != View.VISIBLE) {
            String remoteKey = remoteKeyName(code);
            if (remoteKey != null) {
                // WebView key focus often stays trapped in third-party iframes.
                // Forward once to Zorvi's existing remote navigation bridge.
                if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
                    browser.evaluateJavascript(
                        "if (typeof window.zorviTvRemoteKey === 'function') " +
                        "window.zorviTvRemoteKey('" + remoteKey + "');", null);
                }
                return true;
            }
        }
        return super.dispatchKeyEvent(event);
    }

    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) showImmersive();
    }

    @Override protected void onPause() {
        if (browser != null) browser.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (browser != null) browser.onResume();
        if (fullscreenVideo == null) restoreFocus();
    }

    @Override protected void onDestroy() {
        if (fullscreenVideo != null) closeFullscreen();
        if (browser != null) {
            browser.stopLoading();
            root.removeView(browser);
            browser.destroy();
            browser = null;
        }
        super.onDestroy();
    }
}
