package id.rafeeds.demo;

import android.app.Activity;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;

/** Offline demo. No network permission, native JavaScript bridge or device file access. */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView view;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        setContentView(view);
        if (Build.VERSION.SDK_INT >= 35) {
            view.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override
                public WindowInsets onApplyWindowInsets(View v, WindowInsets insets) {
                    android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                    v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                    return WindowInsets.CONSUMED;
                }
            });
        }
        WebSettings settings = view.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onConsoleMessage(ConsoleMessage msg) {
                if (msg.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                    Log.e("RaFeeds", msg.sourceId() + ":" + msg.lineNumber() + " " + msg.message());
                }
                return super.onConsoleMessage(msg);
            }
        });
        view.setWebViewClient(new WebViewClient() {
            @Override public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                Log.e("RaFeeds", "ERR " + req.getUrl() + " " + err.getErrorCode() + " " + err.getDescription());
            }
            @Override public void onReceivedHttpError(WebView v, WebResourceRequest req, WebResourceResponse res) {
                Log.e("RaFeeds", "HTTP " + req.getUrl() + " " + res.getStatusCode());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                return !local(request.getUrl());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!local(uri) || !"GET".equals(req.getMethod())) return unavailable();
                String path = uri.getPath();
                if (path == null) return unavailable();
                String file = path.substring(1);
                if (req.isForMainFrame()) file = "index.html";
                else if (!file.matches("(assets|demo|icons)/[a-zA-Z0-9_-]+[.](js|css|png|webp|mp4)")) {
                    return unavailable();
                }
                String mime;
                switch (file.substring(file.lastIndexOf('.') + 1)) {
                    case "html": mime = "text/html"; break;
                    case "js": mime = "text/javascript"; break;
                    case "css": mime = "text/css"; break;
                    case "png": mime = "image/png"; break;
                    case "webp": mime = "image/webp"; break;
                    case "mp4": mime = "video/mp4"; break;
                    default: return unavailable();
                }
                try {
                    InputStream stream = getAssets().open(file);
                    return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null,
                        200, "OK", Collections.singletonMap("Cache-Control", "no-store"), stream);
                } catch (IOException ex) { return unavailable(); }
            }
        });
        view.loadUrl("https://" + HOST + "/");
    }

    private static boolean local(Uri url) {
        return "https".equals(url.getScheme()) && HOST.equals(url.getAuthority());
    }

    private static WebResourceResponse unavailable() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    @Override public void onBackPressed() {
        if (view.canGoBack()) view.goBack();
        else super.onBackPressed();
    }
    @Override protected void onPause() {
        view.evaluateJavascript("document.querySelectorAll('video').forEach(v=>v.pause())", null);
        view.onPause();
        super.onPause();
    }
    @Override protected void onResume() { super.onResume(); view.onResume(); }
    @Override protected void onDestroy() { view.destroy(); super.onDestroy(); }
}
