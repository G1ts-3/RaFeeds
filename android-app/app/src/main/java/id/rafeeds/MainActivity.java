package id.rafeeds;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Semua permintaan halaman dijawab di sini: aset paket, otorisasi, dan GET Drive tertentu.
 * WebView sendiri tidak pernah menghubungi internet dan tidak pernah menerima token.
 */
public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        + "img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self' blob:; object-src 'none'; "
        + "base-uri 'self'; frame-src 'none'";
    private static final Pattern API =
        Pattern.compile("/drive/v3/(about|files|files/[a-zA-Z0-9_-]{1,256}|changes|changes/startPageToken)");
    private static final Pattern MEDIA = Pattern.compile("/media/([a-zA-Z0-9_-]{1,256})");
    private static final Pattern MKV_SURFACE = Pattern.compile("/mkv-surface/([a-f0-9-]{36})");
    private static final Pattern THUMB = Pattern.compile("/(thumb|prefetch)/([a-zA-Z0-9_-]{1,256})");
    private static final Pattern ASSET =
        Pattern.compile("/((?:assets|demo|icons)/[a-zA-Z0-9_-]+[.](js|css|png|webp|mp4))");
    private static final Pattern RANGE = Pattern.compile("bytes=(\\d{1,18})-(\\d{0,18})");
    private static final Pattern VIDEO_WORKER = Pattern.compile("/assets/video-worker-[a-zA-Z0-9_-]+[.]js");
    private WebView view;
    private FrameLayout frame;
    private DriveGate gate;
    private FaceGate faces;
    private UpdateGate updates;
    private SaveGate saves;
    private MkvPreview mkvPreview;
    private String stoppedPreview;
    private volatile boolean foreground;
    private static final int PICK = 71;
    private ValueCallback<Uri[]> picked;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        installVideoWorker(getApplicationContext().getAssets());
        gate = new DriveGate(this);
        faces = new FaceGate(this);
        updates = new UpdateGate(this);
        saves = new SaveGate(this, gate);
        view = new WebView(this);
        view.setBackgroundColor(0);
        // WebView mengabaikan padding miliknya sendiri, jadi jarak dari status bar dipasang di pembungkusnya.
        frame = new FrameLayout(this);
        frame.addView(view);
        setContentView(frame);
        // Android 15 mewajibkan layar tepi ke tepi. Android 11 sampai 14 memakai jalur yang sama agar perilakunya seragam.
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        WebSettings settings = view.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (local(uri)) return false;
                if (request.hasGesture() && "https".equals(uri.getScheme())
                        && ("drive.google.com".equals(uri.getHost()) || "docs.google.com".equals(uri.getHost()))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (ActivityNotFoundException ignored) { }
                }
                return true;
            }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
                recreate();
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!local(uri) || !"GET".equals(req.getMethod())) return error(404, "Not Found");
                try { return serve(uri, req); }
                catch (IOException | RuntimeException e) { return error(502, "Bad Gateway"); }
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
                if (picked != null) picked.onReceiveValue(null);
                picked = done;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT).setType("image/*")
                    .addCategory(Intent.CATEGORY_OPENABLE);
                try { startActivityForResult(intent, PICK); }
                catch (ActivityNotFoundException e) {
                    picked = null;
                    return false;
                }
                return true;
            }
        });
        if (state == null || view.restoreState(state) == null) view.loadUrl("https://" + HOST + "/");
    }

    // WebView memuat skrip pekerja melalui klien terpisah. Batasi ke skrip dalam APK.
    private static void installVideoWorker(AssetManager assets) {
        ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!local(uri) || !"GET".equals(req.getMethod()) ||
                        !VIDEO_WORKER.matcher(String.valueOf(uri.getPath())).matches()) return error(404, "Not Found");
                return videoWorker(assets, uri.getPath());
            }
        });
    }

    private static WebResourceResponse videoWorker(AssetManager assets, String path) {
        Map<String, String> h = headers();
        h.put("Service-Worker-Allowed", "/");
        h.put("Content-Security-Policy", "default-src 'none'");
        try {
            return new WebResourceResponse("text/javascript", "UTF-8", 200, "OK", h, assets.open(path.substring(1)));
        } catch (IOException e) { return error(404, "Not Found"); }
    }

    private WebResourceResponse serve(Uri uri, WebResourceRequest req) throws IOException {
        String path = String.valueOf(uri.getPath());
        if (req.isForMainFrame()) {
            Map<String, String> h = headers();
            h.put("Content-Security-Policy", CSP);
            return new WebResourceResponse("text/html", "UTF-8", 200, "OK", h, getAssets().open("index.html"));
        }
        if (VIDEO_WORKER.matcher(path).matches()) return videoWorker(getAssets(), path);
        if (path.equals("/auth/connect")) return json(gate.connect(uri.getQueryParameter("mode")).toString());
        if (path.equals("/auth/forget")) {
            runOnUiThread(this::closeMkvPreview);
            SaveGate.cancel();
            gate.forget();
            faces.clear();
            return json("{}");
        }
        String range = null;
        for (Map.Entry<String, String> e : req.getRequestHeaders().entrySet()) {
            if ("Range".equalsIgnoreCase(e.getKey())) range = e.getValue();
        }
        Matcher m = API.matcher(path);
        if (m.matches()) return drive(m.group(1), uri.getEncodedQuery(), range);
        m = MKV_SURFACE.matcher(path);
        if (m.matches()) {
            String key = m.group(1);
            if (uri.getQueryParameter("state") != null) return mkvState(key);
            String file = uri.getQueryParameter("id");
            if (file != null && !file.matches("[a-zA-Z0-9_-]{1,256}")) return error(404, "Not Found");
            runOnUiThread(() -> previewMkv(uri, key, file));
            return json("{}");
        }
        m = MEDIA.matcher(path);
        if (m.matches()) {
            String id = m.group(1), type = String.valueOf(uri.getQueryParameter("type"));
            if (!type.matches("video/(mp4|webm|quicktime|mp2ts?|x-flv)|audio/(mp4|mpeg|x-m4a)")) return error(404, "Not Found");
            // Wadah QuickTime dari HP umumnya kompatibel dengan pembaca MP4.
            String version = version(uri);
            String from = uri.getQueryParameter("from");
            if (from != null) {
                // Potongan biasa tanpa Range, karena WebView menghitung posisi Range dengan bilangan 2 GB.
                long at = Long.parseLong(from), size = Long.parseLong(uri.getQueryParameter("size"));
                if (at < 0 || at >= size) return error(416, "Range Not Satisfiable");
                long length = Math.min(Long.parseLong(uri.getQueryParameter("length")), size - at);
                if (length <= 0 || length > 1 << 30) return error(416, "Range Not Satisfiable");
                if ("video/mp4".equals(type)) {
                    return stream(start -> gate.mp4Part(id, at + start, at + length, size),
                        length, "application/octet-stream", null);
                }
                return stream(start -> gate.media(id, version, at + start), length, "application/octet-stream", null);
            }
            return stream(start -> gate.media(id, version, start), Long.parseLong(uri.getQueryParameter("size")),
                "video/quicktime".equals(type) ? "video/mp4" : type, range);
        }
        if (path.equals("/me")) {
            File file = gate.me();
            return file == null ? error(404, "Not Found")
                : new WebResourceResponse("image/jpeg", null, 200, "OK", headers(), new FileInputStream(file));
        }
        if (path.startsWith("/faces/")) return faces(path, uri);
        if (path.startsWith("/update/")) return update(path);
        if (path.startsWith("/screen/")) return screen(path);
        if (path.startsWith("/save/")) return save(path, String.valueOf(uri.getQueryParameter("id")));
        m = THUMB.matcher(path);
        if (m.matches()) {
            String id = m.group(2), version = version(uri);
            if ("prefetch".equals(m.group(1))) {
                gate.prefetch(id, version, Long.parseLong(uri.getQueryParameter("size")),
                    "1".equals(uri.getQueryParameter("fresh")));
                return json("{}");
            }
            int width = Integer.parseInt(uri.getQueryParameter("w"));
            if (width < 64 || width > 2048) return error(404, "Not Found");
            File file = gate.thumb(id, version, width);
            if (file == null) return error(404, "Not Found");
            Map<String, String> h = headers();
            h.put("Cache-Control", "private, max-age=86400");
            return new WebResourceResponse("image/jpeg", null, 200, "OK", h, new FileInputStream(file));
        }
        m = ASSET.matcher(path);
        if (!m.matches()) return error(404, "Not Found");
        String file = m.group(1);
        switch (m.group(2)) {
            case "js": return asset(file, "text/javascript");
            case "css": return asset(file, "text/css");
            case "png": return asset(file, "image/png");
            case "webp": return asset(file, "image/webp");
            default:
                long size;
                try (AssetFileDescriptor fd = getAssets().openFd(file)) { size = fd.getLength(); }
                return stream(start -> {
                    InputStream in = getAssets().open(file);
                    for (long left = start; left > 0; ) {
                        long n = in.skip(left);
                        if (n <= 0) throw new IOException("skip");
                        left -= n;
                    }
                    return in;
                }, size, "video/mp4", range);
        }
    }

    private static String version(Uri uri) {
        return String.valueOf(uri.getQueryParameter("v")).replaceAll("[^a-zA-Z0-9]", "");
    }

    private WebResourceResponse drive(String path, String query, String range) throws IOException {
        HttpURLConnection c = gate.fetch(path + (query == null ? "" : "?" + query), range);
        int code = c.getResponseCode();
        if (code < 200 || (code >= 300 && code < 400)) {
            c.disconnect();
            return error(502, "Bad Gateway");
        }
        InputStream body = code < 400 ? c.getInputStream() : c.getErrorStream();
        if (body == null) body = new ByteArrayInputStream(new byte[0]);
        Map<String, String> h = headers();
        for (String name : new String[] {"Content-Type", "Content-Range", "Retry-After"}) {
            if (c.getHeaderField(name) != null) h.put(name, c.getHeaderField(name));
        }
        if (query != null && query.contains("alt=media") && c.getHeaderField("Content-Length") != null) {
            h.put("Content-Length", c.getHeaderField("Content-Length"));
        }
        String type = c.getContentType();
        String mime = type == null ? "application/octet-stream" : type.split(";")[0].trim();
        String reason = c.getResponseMessage();
        return new WebResourceResponse(mime, mime.equals("application/json") ? "UTF-8" : null, code,
            reason == null || reason.isEmpty() ? "Status" : reason, h, DriveGate.owned(c, body));
    }

    private static WebResourceResponse stream(RangeStream.Opener opener, long size, String mime, String range) {
        if (size <= 0) return error(404, "Not Found");
        Map<String, String> h = headers();
        h.put("Accept-Ranges", "bytes");
        Matcher m = RANGE.matcher(range == null ? "" : range);
        if (!m.matches()) {
            h.put("Content-Length", String.valueOf(size));
            return new WebResourceResponse(mime, null, 200, "OK", h, new RangeStream(opener, size, 0));
        }
        long start = Long.parseLong(m.group(1));
        long end = m.group(2).isEmpty() ? size - 1 : Math.min(size - 1, Long.parseLong(m.group(2)));
        if (start > end) return error(416, "Range Not Satisfiable");
        h.put("Content-Range", "bytes " + start + "-" + end + "/" + size);
        h.put("Content-Length", String.valueOf(end - start + 1));
        return new WebResourceResponse(mime, null, 206, "Partial Content", h, new RangeStream(opener, end + 1, start));
    }

    private WebResourceResponse asset(String file, String mime) {
        try {
            return new WebResourceResponse(mime, mime.startsWith("text/") ? "UTF-8" : null, 200, "OK",
                headers(), getAssets().open(file));
        } catch (IOException e) { return error(404, "Not Found"); }
    }

    private static WebResourceResponse json(String body) {
        return new WebResourceResponse("application/json", "UTF-8", 200, "OK", headers(),
            new ByteArrayInputStream(body.getBytes(StandardCharsets.UTF_8)));
    }

    private static WebResourceResponse error(int code, String reason) {
        return new WebResourceResponse("text/plain", "UTF-8", code, reason, headers(),
            new ByteArrayInputStream(new byte[0]));
    }

    private static Map<String, String> headers() {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-store");
        h.put("X-Content-Type-Options", "nosniff");
        return h;
    }

    private WebResourceResponse faces(String path, Uri uri) throws IOException {
        try {
            if (path.equals("/faces/list")) return json(faces.list().toString());
            String platform = uri.getQueryParameter("p"), handle = uri.getQueryParameter("h");
            if (!FaceGate.valid(platform, handle)) return error(404, "Not Found");
            if (path.equals("/faces/get")) return json(faces.get(platform, handle).toString());
            File file = faces.file(platform, handle);
            if (!path.equals("/faces/img") || !file.isFile()) return error(404, "Not Found");
            return new WebResourceResponse("image/jpeg", null, 200, "OK", headers(), new FileInputStream(file));
        } catch (JSONException e) { return error(502, "Bad Gateway"); }
    }

    private WebResourceResponse update(String path) {
        try {
            switch (path) {
                case "/update/check": return json(updates.check().toString());
                case "/update/download":
                    updates.download();
                    return json(updates.state().toString());
                case "/update/state": return json(updates.state().toString());
                case "/update/install": return json(new JSONObject().put("result", updates.install()).toString());
                default: return error(404, "Not Found");
            }
        } catch (JSONException e) { return error(502, "Bad Gateway"); }
    }

    private WebResourceResponse save(String path, String id) {
        try {
            if (path.equals("/save/state")) return json(SaveGate.state().toString());
            if (path.equals("/save/cancel")) {
                SaveGate.cancel();
                return json("{}");
            }
            if (path.equals("/save/start") && id.matches("[a-zA-Z0-9_-]{1,256}")) {
                return json(new JSONObject().put("result", saves.start(id)).toString());
            }
            return error(404, "Not Found");
        } catch (JSONException e) { return error(502, "Bad Gateway"); }
    }

    /** Tombol putar layar di pemutar. "auto" mengembalikan pilihan ke pengaturan HP. */
    private WebResourceResponse screen(String path) {
        int way;
        switch (path) {
            case "/screen/landscape": way = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE; break;
            case "/screen/portrait": way = ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT; break;
            case "/screen/auto": way = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED; break;
            default: return error(404, "Not Found");
        }
        runOnUiThread(() -> {
            setRequestedOrientation(way);
            if (Build.VERSION.SDK_INT < 30) return;
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars == null) return;
            // Mendatar berarti menonton, jadi status bar disembunyikan sampai diusap.
            if (way == ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            } else bars.show(WindowInsets.Type.systemBars());
        });
        return json("{}");
    }

    private static boolean local(Uri url) {
        return "https".equals(url.getScheme()) && HOST.equals(url.getAuthority());
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        if (request == DriveGate.REQUEST) gate.answer(data); // Data hasil gagal memuat alasan dari Google.
        else if (request == UpdateGate.ALLOW) updates.allowed();
        else if (request == PICK) {
            if (picked != null) picked.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            picked = null;
        } else super.onActivityResult(request, result, data);
    }

    @Override protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        view.saveState(out);
    }

    @Override public void onBackPressed() {
        if (view.canGoBack()) view.goBack();
        else moveTaskToBack(true); // Tetap hidup supaya dibuka lagi tanpa memuat ulang.
    }
    @Override protected void onPause() {
        foreground = false;
        closeMkvPreview();
        view.evaluateJavascript("document.querySelectorAll('video').forEach(v=>v.pause())", null);
        view.onPause();
        super.onPause();
    }
    private WebResourceResponse mkvState(String key) {
        java.util.concurrent.CountDownLatch done = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.atomic.AtomicReference<String> reply = new java.util.concurrent.atomic.AtomicReference<>("{}");
        runOnUiThread(() -> {
            try {
                if (mkvPreview != null && key.equals(mkvPreview.key))
                    reply.set(new JSONObject().put("state", mkvPreview.state()).toString());
            } catch (JSONException ignored) { }
            finally { done.countDown(); }
        });
        try { done.await(250, java.util.concurrent.TimeUnit.MILLISECONDS); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); }
        return json(reply.get());
    }
    private void closeMkvPreview() {
        if (mkvPreview != null) {
            stoppedPreview = mkvPreview.key;
            mkvPreview.close();
            mkvPreview = null;
            frame.setBackgroundColor(0);
        }
    }

    private void previewMkv(Uri uri, String key, String file) {
        if ("1".equals(uri.getQueryParameter("stop"))) {
            stoppedPreview = key;
            if (mkvPreview != null && key.equals(mkvPreview.key)) closeMkvPreview();
            return;
        }
        if (!foreground || isFinishing() || key.equals(stoppedPreview)) return;
        try {
            String seek = uri.getQueryParameter("seek");
            if (seek != null) {
                if (mkvPreview != null && key.equals(mkvPreview.key)) mkvPreview.seek(Long.parseLong(seek));
                return;
            }
            int viewport = Integer.parseInt(uri.getQueryParameter("vw"));
            if (viewport <= 0 || view.getWidth() <= 0) return;
            float scale = (float) view.getWidth() / viewport;
            int x = Math.round(Integer.parseInt(uri.getQueryParameter("x")) * scale);
            int y = Math.round(Integer.parseInt(uri.getQueryParameter("y")) * scale);
            int w = Math.round(Integer.parseInt(uri.getQueryParameter("w")) * scale);
            int h = Math.round(Integer.parseInt(uri.getQueryParameter("h")) * scale);
            if (x < 0 || y < 0 || x >= view.getWidth() || y >= view.getHeight() || w <= 0 || h <= 0) return;
            w = Math.min(w, view.getWidth() - x);
            h = Math.min(h, view.getHeight() - y);
            if (file != null) {
                long size = Long.parseLong(uri.getQueryParameter("size"));
                if (size <= 0 || w <= 0 || h <= 0) return;
                boolean peek = "1".equals(uri.getQueryParameter("peek"));
                boolean mp4 = peek && "mp4".equals(uri.getQueryParameter("type"));
                closeMkvPreview();
                frame.setBackgroundColor(peek ? 0 : 0xFF070809);
                mkvPreview = new MkvPreview(key, frame,
                    new MkvRangeSource(size, (at, until) ->
                        mp4 ? gate.mp4Part(file, at, until, size) : gate.mkvPart(file, at, until, size)),
                    peek, mp4);
                String from = uri.getQueryParameter("from");
                mkvPreview.start(from == null ? 0 : Long.parseLong(from));
            }
            if (mkvPreview != null && key.equals(mkvPreview.key))
                mkvPreview.place(x, y, w, h, !"0".equals(uri.getQueryParameter("muted")),
                    !"0".equals(uri.getQueryParameter("playing")), "1".equals(uri.getQueryParameter("fill")));
        } catch (NumberFormatException ignored) { }
    }
    @Override protected void onResume() { super.onResume(); foreground = true; view.onResume(); }
    @Override protected void onDestroy() { view.destroy(); super.onDestroy(); }
}
