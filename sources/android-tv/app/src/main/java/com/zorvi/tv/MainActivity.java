package com.zorvi.tv;

import android.app.Activity;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public final class MainActivity extends Activity {
  private WebView web;

  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
    web = new WebView(this);
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    web.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
    // Remote-control Enter events forwarded to JS may not receive WebView's user-gesture token.
    web.getSettings().setMediaPlaybackRequiresUserGesture(false);
    web.setWebViewClient(new WebViewClient() {
      @Override public void onPageFinished(WebView view, String url) {
        view.evaluateJavascript("try{window.zorviTvRestoreFocus&&window.zorviTvRestoreFocus()}catch(e){}", null);
      }
    });
    web.setFocusable(true);
    web.setFocusableInTouchMode(true);
    setContentView(web);
    web.loadUrl("https://zorvi.live/tv?app=firetv&ui=remote-v3");
    web.requestFocus();
  }

  @Override public boolean dispatchKeyEvent(KeyEvent event) {
    if (web != null && event.getAction() == KeyEvent.ACTION_DOWN) {
      final String key;
      switch (event.getKeyCode()) {
        case KeyEvent.KEYCODE_DPAD_LEFT: key = "ArrowLeft"; break;
        case KeyEvent.KEYCODE_DPAD_RIGHT: key = "ArrowRight"; break;
        case KeyEvent.KEYCODE_DPAD_UP: key = "ArrowUp"; break;
        case KeyEvent.KEYCODE_DPAD_DOWN: key = "ArrowDown"; break;
        case KeyEvent.KEYCODE_DPAD_CENTER:
        case KeyEvent.KEYCODE_ENTER: key = "Enter"; break;
        case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: key = "MediaPlayPause"; break;
        case KeyEvent.KEYCODE_MEDIA_PLAY: key = "MediaPlay"; break;
        case KeyEvent.KEYCODE_MEDIA_PAUSE: key = "MediaPause"; break;
        case KeyEvent.KEYCODE_MEDIA_REWIND: key = "MediaRewind"; break;
        case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD: key = "MediaFastForward"; break;
        default: key = null;
      }
      if (key != null) {
        web.evaluateJavascript("try{window.zorviTvRemoteKey&&window.zorviTvRemoteKey('" + key + "')}catch(e){}", null);
        return true;
      }
    }
    return super.dispatchKeyEvent(event);
  }

  @Override public void onBackPressed() {
    if (web != null) web.evaluateJavascript(
      "try{if(!window.zorviTvBack||!window.zorviTvBack())history.back()}catch(e){history.back()}", null);
    else super.onBackPressed();
  }

  @Override protected void onDestroy() {
    if (web != null) { web.destroy(); web = null; }
    super.onDestroy();
  }
}
