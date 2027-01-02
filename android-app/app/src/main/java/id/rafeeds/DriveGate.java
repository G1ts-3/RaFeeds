package id.rafeeds;

import android.accounts.Account;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.IntentSender;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.os.Build;
import android.os.SystemClock;
import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Tasks;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.TimeoutException;
import org.json.JSONException;
import org.json.JSONObject;

/** Otorisasi Google dan permintaan GET ke Drive. Token hanya ada di memori proses ini. */
final class DriveGate {
    static final int REQUEST = 41;
    private static final int HEAD = 2 * 1024 * 1024;
    private volatile long playing;
    private volatile int turn;
    private volatile String loading;
    private static final String API = "https://www.googleapis.com/drive/v3/";
    /** Hanya file yang diunggah lewat RaKeepsake. */
    private static final String FILE = "https://www.googleapis.com/auth/drive.file";
    /** Membaca semua file, termasuk unggahan manual. Tidak bisa mengubah apa pun. */
    private static final String READ = "https://www.googleapis.com/auth/drive.readonly";
    private final Activity activity;
    private final AuthorizationClient client;
    private final SharedPreferences prefs;
    private final BlockingQueue<Intent> answers = new ArrayBlockingQueue<>(1);
    private final MediaCache cache;
    private final ExecutorService ahead = Executors.newSingleThreadExecutor();
    private volatile String token;
    private long failedAt;

    DriveGate(Activity activity) {
        this.activity = activity;
        client = Identity.getAuthorizationClient(activity);
        System.setProperty("http.maxConnections", "8");
        prefs = activity.getSharedPreferences("google", Context.MODE_PRIVATE);
        cache = new MediaCache(activity);
        ahead.execute(cache::trim);
    }

    /** Dipanggil dari onActivityResult. */
    void answer(Intent data) {
        answers.clear();
        answers.offer(data == null ? new Intent() : data);
    }

    /** Memblokir thread latar. mode: silent, ask, switch, widen (tambah izin baca), atau file (izin lama). */
    synchronized JSONObject connect(String mode) {
        try {
            // Setelah keluar, akun lama tidak disambungkan lagi tanpa tindakan pengguna.
            if ("silent".equals(mode) && !prefs.contains("account")) return status("consent");
            boolean silent = "silent".equals(mode), wide = silent ? prefs.getBoolean("wide", false) : !"file".equals(mode);
            if (silent && token != null) return status("ok").put("wide", wide);
            String scope = wide ? READ : FILE;
            AuthorizationResult result = authorize("switch".equals(mode), scope);
            if (result.hasResolution()) {
                if (silent) return status("consent");
                PendingIntent pending = result.getPendingIntent();
                if (pending == null) return status("error");
                answers.clear();
                activity.runOnUiThread(() -> {
                    try {
                        activity.startIntentSenderForResult(pending.getIntentSender(), REQUEST, null, 0, 0, 0);
                    } catch (IntentSender.SendIntentException e) { answer(null); }
                });
                Intent data = answers.poll(10, TimeUnit.MINUTES);
                if (data == null || data.getExtras() == null) return status("cancelled").put("sha1", sha1());
                result = client.getAuthorizationResultFromIntent(data);
            }
            if (result.getAccessToken() == null || !result.getGrantedScopes().contains(scope)) {
                return status("cancelled");
            }
            String before = token;
            token = result.getAccessToken();
            HttpURLConnection c = get("about?fields=user(emailAddress)", null);
            try {
                if (c.getResponseCode() != 200) {
                    // Izin tambahan yang gagal tidak memutus sambungan yang sudah berjalan.
                    if ("widen".equals(mode)) token = before;
                    return status("error").put("code", c.getResponseCode());
                }
                String email = new JSONObject(text(c.getInputStream())).getJSONObject("user").optString("emailAddress");
                prefs.edit().putString("account", email).putBoolean("wide", wide).apply();
            } finally { c.disconnect(); }
            return status("ok").put("wide", wide);
        } catch (ExecutionException e) {
            return failed(e.getCause());
        } catch (InterruptedException | TimeoutException | IOException e) {
            return status("network");
        } catch (Exception e) {
            return failed(e);
        }
    }

    void forget() {
        String old = token;
        token = null;
        prefs.edit().clear().apply();
        links.clear();
        cache.clear();
        if (old != null) client.clearToken(ClearTokenRequest.builder().setToken(old).build());
    }

    private AuthorizationResult authorize(boolean pick, String scope)
            throws ExecutionException, InterruptedException, TimeoutException {
        AuthorizationRequest.Builder b = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(new Scope(scope)));
        String email = prefs.getString("account", "");
        if (pick) b.setPrompt(AuthorizationRequest.Prompt.SELECT_ACCOUNT);
        else if (!email.isEmpty()) b.setAccount(new Account(email, "com.google"));
        return Tasks.await(client.authorize(b.build()), 45, TimeUnit.SECONDS);
    }

    private JSONObject failed(Throwable e) {
        int code = e instanceof ApiException ? ((ApiException) e).getStatusCode() : 0;
        String msg = String.valueOf(e == null ? "" : e.getMessage());
        try {
            if (code == CommonStatusCodes.DEVELOPER_ERROR || msg.contains("UNREGISTERED_ON_API_CONSOLE")) {
                return status("unregistered").put("sha1", sha1());
            }
            if (code == CommonStatusCodes.CANCELED) return status("cancelled").put("sha1", sha1());
            if (code == CommonStatusCodes.NETWORK_ERROR || code == CommonStatusCodes.TIMEOUT) return status("network");
            return status("error").put("code", code);
        } catch (JSONException impossible) { return status("error"); }
    }

    private static JSONObject status(String value) {
        try { return new JSONObject().put("status", value); }
        catch (JSONException impossible) { throw new IllegalStateException(impossible); }
    }

    private String sha1() {
        try {
            PackageManager pm = activity.getPackageManager();
            Signature[] signs;
            if (Build.VERSION.SDK_INT >= 28) {
                PackageInfo info = pm.getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNING_CERTIFICATES);
                signs = info.signingInfo.getApkContentsSigners();
            } else {
                signs = pm.getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNATURES).signatures;
            }
            StringBuilder out = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-1").digest(signs[0].toByteArray())) {
                out.append(out.length() > 0 ? ":" : "").append(String.format("%02X", b));
            }
            return out.toString();
        } catch (Exception e) { return ""; }
    }

    /** GET dengan satu kali pembaruan token saat 401. Path sudah divalidasi pemanggil. */
    HttpURLConnection fetch(String path, String range) throws IOException {
        ensure();
        String used = token;
        HttpURLConnection c = get(path, range);
        if (c.getResponseCode() != 401) return c;
        if (!renew(used)) return c;
        c.disconnect();
        return get(path, range);
    }

    /** Halaman boleh tampil sebelum login selesai, jadi permintaan pertama menunggu token di sini. */
    private void ensure() {
        if (token != null) return;
        synchronized (this) {
            if (token != null || !prefs.contains("account")) return;
            if (System.currentTimeMillis() - failedAt < 5000) return;
            connect("silent");
            if (token == null) failedAt = System.currentTimeMillis();
        }
    }

    private synchronized boolean renew(String old) {
        if (old == null) return false;
        if (token == null) return false;
        if (!old.equals(token)) return true;
        try {
            Tasks.await(client.clearToken(ClearTokenRequest.builder().setToken(old).build()), 15, TimeUnit.SECONDS);
            AuthorizationResult r = authorize(false, prefs.getBoolean("wide", false) ? READ : FILE);
            if (r.hasResolution() || r.getAccessToken() == null) return false;
            token = r.getAccessToken();
            return true;
        } catch (Exception e) { return false; }
    }

    private HttpURLConnection get(String path, String range) throws IOException {
        HttpURLConnection c = open(new URL(API + path));
        if (path.contains("alt=media")) c.setRequestProperty("Accept-Encoding", "identity");
        if (range != null) c.setRequestProperty("Range", range);
        return c;
    }

    private HttpURLConnection open(URL url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) url.openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setInstanceFollowRedirects(false);
        c.setUseCaches(false);
        String t = token;
        if (t != null) c.setRequestProperty("Authorization", "Bearer " + t);
        return c;
    }

    /** Batas akhir eksklusif. Offset berkas tetap long, hanya panjang potongan yang masuk WebView. */
    InputStream mp4Part(String id, long from, long until, long size) throws IOException {
        return playerPart(id, from, until, size, false);
    }

    InputStream mkvPart(String id, long from, long until, long size) throws IOException {
        return playerPart(id, from, until, size, true);
    }

    private InputStream playerPart(String id, long from, long until, long size, boolean mkv) throws IOException {
        if (BuildConfig.DEBUG && mkv) android.util.Log.d("RaMkv", "range " + from + "-" + (until - 1));
        HttpURLConnection c = fetch("files/" + id + "?alt=media", "bytes=" + from + "-" + (until - 1));
        try {
            String type = String.valueOf(c.getContentType()).split(";", -1)[0].trim().toLowerCase(java.util.Locale.ROOT);
            boolean allowed = mkv ? type.matches("video/(x-matroska|matroska)|application/(x-matroska|octet-stream)")
                : "video/mp4".equals(type);
            if (BuildConfig.DEBUG && mkv) android.util.Log.d("RaMkv", "range response " + c.getResponseCode() + " " + type);
            if (c.getResponseCode() != 206 || SaveTransfer.rangeLimit(c, from, size) > until ||
                    !allowed) {
                throw new IOException("Potongan video tidak sesuai");
            }
            return playingStream(c);
        } catch (IOException e) {
            c.disconnect();
            throw e;
        }
    }

    /** Pembuka rentang untuk RangeStream. Respons yang mengabaikan Range ditolak. */
    InputStream media(String id, String version, long start) throws IOException {
        String key = "v_" + id + "_" + version;
        playing = SystemClock.elapsedRealtime();
        if (key.equals(loading)) {
            // Persiapan yang sedang berjalan disimpan apa adanya, lalu disambung dari jaringan.
            turn++;
            for (int i = 0; i < 40 && key.equals(loading); i++) SystemClock.sleep(10);
        }
        File head = cache.find(key);
        if (head != null && start < head.length()) {
            InputStream in = new FileInputStream(head);
            if (in.skip(start) == start) return in;
            in.close();
        }
        HttpURLConnection c = fetch("files/" + id + "?alt=media", "bytes=" + start + "-");
        String range = c.getHeaderField("Content-Range");
        if (c.getResponseCode() != 206 || range == null || !range.startsWith("bytes " + start + "-")) {
            c.disconnect();
            throw new IOException("HTTP " + c.getResponseCode());
        }
        return playingStream(c);
    }

    private InputStream playingStream(HttpURLConnection c) throws IOException {
        return new FilterInputStream(owned(c, c.getInputStream())) {
            @Override public int read(byte[] b, int off, int len) throws IOException {
                playing = SystemClock.elapsedRealtime();
                int n = super.read(b, off, len);
                playing = SystemClock.elapsedRealtime();
                return n;
            }
        };
    }

    /** Tautan pratinjau Drive hanya sementara, jadi cukup di memori. */
    private final ConcurrentHashMap<String, String> links = new ConcurrentHashMap<>();

    /** Foto yang sedang diunduh untuk layar. */
    private final AtomicInteger images = new AtomicInteger();

    /** Unduhan latar mengalah selama pemutar masih menarik data. */
    private void yieldToPlayer() {
        for (int i = 0; i < 200 && SystemClock.elapsedRealtime() - playing < 350; i++) SystemClock.sleep(50);
    }

    /** Menutup aliran memutus koneksi agar sisa file tidak ikut terunduh. */
    static InputStream owned(HttpURLConnection c, InputStream in) {
        return new FilterInputStream(in) {
            private boolean done;
            @Override public int read(byte[] b, int off, int len) throws IOException {
                int n = super.read(b, off, len);
                done |= n < 0;
                return n;
            }
            // Respons yang habis dibaca mengembalikan koneksi untuk dipakai lagi.
            @Override public void close() throws IOException {
                if (done) super.close();
                else c.disconnect();
            }
        };
    }

    /** Mengunduh awal video berikutnya supaya langsung bisa diputar. */
    void prefetch(String id, String version, long size, boolean fresh) {
        String key = "v_" + id + "_" + version;
        // Daftar baru membatalkan persiapan lama yang sudah tidak relevan.
        if (fresh) turn++;
        int mine = turn;
        if (cache.find(key) != null) return;
        ahead.execute(() -> {
            if (mine != turn || cache.find(key) != null) return;
            loading = key;
            try {
                long end = Math.min(size, HEAD) - 1;
                HttpURLConnection c = fetch("files/" + id + "?alt=media", "bytes=0-" + end);
                try {
                    if (c.getResponseCode() != 206) return;
                    InputStream in = c.getInputStream();
                    ByteArrayOutputStream out = new ByteArrayOutputStream();
                    byte[] b = new byte[16384];
                    for (int n; mine == turn && out.size() <= end &&
                            (n = in.read(b, 0, (int) Math.min(b.length, end + 1 - out.size()))) > 0; ) {
                        out.write(b, 0, n);
                        if (mine == turn) yieldToPlayer();
                        for (int i = 0; i < 200 && images.get() > 0 && mine == turn; i++) SystemClock.sleep(50);
                    }
                    if ((out.size() == end + 1 || out.size() > 128 * 1024) && token != null) {
                        cache.put(key, out.toByteArray());
                    }
                } finally { c.disconnect(); }
            } catch (IOException ignored) {
            } finally { loading = null; }
        });
    }

    /** Pratinjau buatan Drive untuk foto dan video. Null bila Drive belum punya pratinjau. */
    File thumb(String id, String version, int width) throws IOException {
        String key = "t" + width + "_" + id + "_" + version;
        File old = cache.find(key);
        if (old != null) return old;
        // Hanya latar pemutar layar penuh yang mengalah. Foto yang sedang dilihat tidak pernah menunggu video.
        if (width == 1080) yieldToPlayer();
        images.incrementAndGet();
        try { return thumbnail(key, id, version, width); }
        finally { images.decrementAndGet(); }
    }

    private File thumbnail(String key, String id, String version, int width) throws IOException {
        // Tautan yang baru didapat dipakai ulang untuk ukuran lain, jadi foto tajam cukup satu permintaan.
        String known = links.get(id + "_" + version);
        if (known != null) {
            File file = image(key, known, width);
            if (file != null) return file;
            links.remove(id + "_" + version);
        }
        HttpURLConnection c = fetch("files/" + id + "?fields=thumbnailLink", null);
        String link;
        if (c.getResponseCode() != 200) {
            c.disconnect();
            return null;
        }
        try (InputStream in = c.getInputStream()) {
            link = new JSONObject(text(in)).optString("thumbnailLink");
        } catch (JSONException e) { return null; }
        if (!link.isEmpty()) {
            if (links.size() > 2000) links.clear();
            links.put(id + "_" + version, link);
        }
        return image(key, link, width);
    }

    /** Foto profil akun. Disegarkan sekali sehari. */
    File me() throws IOException {
        File old = cache.find("me_" + System.currentTimeMillis() / 86400000L);
        if (old != null) return old;
        HttpURLConnection c = fetch("about?fields=user(photoLink)", null);
        if (c.getResponseCode() != 200) {
            c.disconnect();
            return null;
        }
        try (InputStream in = c.getInputStream()) {
            String link = new JSONObject(text(in)).getJSONObject("user").optString("photoLink");
            return image("me_" + System.currentTimeMillis() / 86400000L, link, 160);
        } catch (JSONException e) { return null; }
    }

    private File image(String key, String link, int width) throws IOException {
        URL url = link.isEmpty() ? null : new URL(link.replaceFirst("=s\\d+[^=/?]*$", "=s" + width));
        // Token hanya boleh dikirim ke host media Google.
        if (url == null || !"https".equals(url.getProtocol()) || !url.getHost().endsWith(".googleusercontent.com")) {
            return null;
        }
        HttpURLConnection img = open(url);
        String type = String.valueOf(img.getContentType());
        if (img.getResponseCode() != 200 || !type.startsWith("image/")) {
            img.disconnect();
            return null;
        }
        byte[] data;
        try (InputStream in = img.getInputStream()) { data = bytes(in, 12 * 1024 * 1024); }
        if (token == null) throw new IOException("signed out");
        return cache.put(key, data);
    }

    private static String text(InputStream in) throws IOException {
        return new String(bytes(in, 1024 * 1024), StandardCharsets.UTF_8);
    }

    private static byte[] bytes(InputStream in, int max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) >= 0; ) {
            out.write(b, 0, n);
            if (out.size() > max) throw new IOException("terlalu besar");
        }
        return out.toByteArray();
    }
}
