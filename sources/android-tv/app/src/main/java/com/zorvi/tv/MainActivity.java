package com.zorvi.tv;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebSettings;
import android.view.WindowManager;
public final class MainActivity extends Activity {
  private WebView web;
  @Override public void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().setFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN, WindowManager.LayoutParams.FLAG_FULLSCREEN);
    web = new WebView(this);
    web.getSettings().setJavaScriptEnabled(true);
    web.getSettings().setDomStorageEnabled(true);
    web.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
    web.getSettings().setMediaPlaybackRequiresUserGesture(true);
    web.setWebViewClient(new WebViewClient());
    web.setFocusable(true);
    web.setFocusableInTouchMode(true);
    setContentView(web);
    web.loadUrl("https://zorvi.live/tv?app=firetv&ui=20261120v2");
    web.requestFocus();
  }
  @Override public void onBackPressed() {
    if (web != null) web.evaluateJavascript("try{if(!window.zorviTvBack||!window.zorviTvBack())history.back()}catch(e){history.back()}", null);
    else super.onBackPressed();
  }
  @Override protected void onDestroy() { if (web != null) { web.destroy(); web = null; } super.onDestroy(); }
}