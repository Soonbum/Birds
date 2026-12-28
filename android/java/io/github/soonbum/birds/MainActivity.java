package io.github.soonbum.birds;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 앱 안에 담긴 웹 화면(assets/www)을 인터넷 없이 보여 준다. */
public class MainActivity extends Activity {
  // 안드로이드가 앱 내부 파일용으로 비워 둔 주소. 실제로 접속하지 않는다
  private static final String HOST = "appassets.androidplatform.net";
  private static final int MIN_WEBVIEW = 90;
  private static final Map<String, String> MIME = new HashMap<>();
  static {
    MIME.put("html", "text/html"); MIME.put("js", "text/javascript"); MIME.put("css", "text/css"); MIME.put("svg", "image/svg+xml"); MIME.put("webp", "image/webp");
    MIME.put("woff2", "font/woff2"); MIME.put("woff", "font/woff"); MIME.put("webmanifest", "application/manifest+json");
  }
  private WebView web;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(169, 207, 220));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true); // 키우던 새를 저장한다
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setTextZoom(100);
    // 버튼을 조금 길게 눌러도 글자 선택으로 바뀌지 않게 한다
    web.setOnLongClickListener(v -> true);
    web.setHapticFeedbackEnabled(false);
    web.setWebViewClient(new Local());
    setContentView(web);
    fullscreen();
    Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(s.getUserAgentString());
    if (m.find() && Integer.parseInt(m.group(1)) < MIN_WEBVIEW) {
      new AlertDialog.Builder(this).setTitle("화면 구성 요소가 오래되었어요")
        .setMessage("Android System WebView(또는 Chrome)를 업데이트한 뒤 다시 열어 주세요. 지금 버전: " + m.group(1) + ", 필요한 버전: " + MIN_WEBVIEW + " 이상")
        .setPositiveButton("확인", null).show();
    }
    web.loadUrl("https://" + HOST + "/index.html");
  }

  private void fullscreen() {
    if (Build.VERSION.SDK_INT >= 30) {
      WindowInsetsController c = getWindow().getInsetsController();
      if (c != null) { c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE); c.hide(WindowInsets.Type.systemBars()); }
      getWindow().setDecorFitsSystemWindows(false);
    } else {
      getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }
  }

  @Override public void onWindowFocusChanged(boolean focus) { super.onWindowFocusChanged(focus); if (focus) fullscreen(); }
  @Override protected void onPause() { web.onPause(); super.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }

  private final class Local extends WebViewClient {
    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
      Uri u = r.getUrl(); String path = u.getPath();
      if (HOST.equals(u.getHost()) && path != null && !path.contains("..")) {
        if (path.equals("/")) path = "/index.html";
        String ext = path.substring(path.lastIndexOf('.') + 1), type = MIME.get(ext);
        try { return new WebResourceResponse(type == null ? "application/octet-stream" : type, type != null && (type.startsWith("text") || type.contains("svg") || type.contains("json")) ? "utf-8" : null, getAssets().open("www" + path)); } catch (IOException e) { /* 아래에서 404 */ }
      }
      return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
    }
    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
  }
}
