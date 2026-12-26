package id.rafeeds;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Pembaruan dari GitHub Releases. APK hanya dibuka bila isi, paket, versi dan tanda tangannya cocok. */
final class UpdateGate {
    static final int ALLOW = 72;
    private static final String LATEST = "https://api.github.com/repos/G1ts-3/RaFeeds/releases/latest";
    private static final String FILES = "https://github.com/G1ts-3/RaFeeds/releases/download/";
    private static final int MAX = 100 * 1024 * 1024;
    private final Activity activity;
    private final File dir;
    private JSONObject asset;
    private volatile boolean busy;
    private volatile String state = "idle";
    private volatile long done, total;
    private volatile File ready;

    UpdateGate(Activity activity) {
        this.activity = activity;
        dir = new File(activity.getCacheDir(), "update");
    }

    /** status: ok, none (belum ada rilis), limited, atau network. */
    synchronized JSONObject check() throws JSONException {
        JSONObject out = new JSONObject().put("current", BuildConfig.VERSION_NAME);
        try {
            HttpURLConnection c = latest();
            JSONObject release;
            try {
                int code = c.getResponseCode();
                if (code == 404) return out.put("status", "none");
                if (code == 403 || code == 429) return out.put("status", "limited");
                if (code != 200) return out.put("status", "network");
                try (InputStream in = c.getInputStream()) { release = new JSONObject(text(in)); }
            } finally { c.disconnect(); }
            String latest = release.getString("tag_name").replaceFirst("^v", "");
            JSONObject found = null;
            JSONArray assets = release.getJSONArray("assets");
            for (int i = 0; i < assets.length(); i++) {
                JSONObject a = assets.getJSONObject(i);
                if (a.getString("name").endsWith(".apk") && a.getString("browser_download_url").startsWith(FILES)) found = a;
            }
            boolean newer = found != null && Versions.newer(latest, BuildConfig.VERSION_NAME);
            if (!busy) asset = newer ? found : null;
            out.put("status", "ok").put("latest", latest).put("newer", newer).put("notes", release.optString("body"));
            if (newer) out.put("size", found.getLong("size"));
            else if (!busy) wipe();
            return out;
        } catch (IOException e) { return out.put("status", "network"); }
    }

    /** state: idle, loading, ready, network, atau invalid. */
    JSONObject state() throws JSONException {
        return new JSONObject().put("state", state).put("done", done).put("total", total);
    }

    synchronized void download() {
        if (busy || asset == null) return;
        JSONObject target = asset;
        busy = true;
        done = 0;
        ready = null;
        state = "loading";
        new Thread(() -> {
            try {
                File file = fetch(target);
                verify(file);
                ready = file;
                state = "ready";
            } catch (IOException e) { state = "network"; }
            catch (GeneralSecurityException | JSONException | RuntimeException e) {
                wipe();
                state = "invalid";
            } finally { busy = false; }
        }).start();
    }

    /** opened, permission (halaman izin dibuka), atau missing. */
    String install() {
        File file = ready;
        if (file == null || !file.isFile()) return "missing";
        try {
            if (!activity.getPackageManager().canRequestPackageInstalls()) {
                Intent allow = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + activity.getPackageName()));
                activity.startActivityForResult(allow, ALLOW);
                return "permission";
            }
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".update", file);
            activity.startActivity(new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            return "opened";
        } catch (ActivityNotFoundException e) { return "missing"; }
    }

    /** Kembali dari halaman izin: lanjut memasang bila sudah diizinkan. */
    void allowed() {
        if (activity.getPackageManager().canRequestPackageInstalls()) install();
    }

    private File fetch(JSONObject a) throws IOException, JSONException, GeneralSecurityException {
        long size = a.getLong("size");
        if (size <= 0 || size > MAX) throw new GeneralSecurityException("size");
        total = size;
        wipe();
        dir.mkdirs();
        File out = new File(dir, "RaFeeds.apk");
        String url = a.getString("browser_download_url");
        HttpURLConnection c = open(url);
        for (int i = 0; i < 3 && c.getResponseCode() / 100 == 3; i++) {
            URL next = new URL(new URL(url), String.valueOf(c.getHeaderField("Location")));
            c.disconnect();
            if (!"https".equals(next.getProtocol()) || !next.getHost().endsWith(".githubusercontent.com")) {
                throw new GeneralSecurityException("host");
            }
            c = open(url = next.toString());
        }
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            try (InputStream in = c.getInputStream(); FileOutputStream o = new FileOutputStream(out)) {
                byte[] b = new byte[32768];
                for (int n; (n = in.read(b)) >= 0; ) {
                    done += n;
                    if (done > size) throw new GeneralSecurityException("size");
                    sha.update(b, 0, n);
                    o.write(b, 0, n);
                }
            }
        } finally { c.disconnect(); }
        if (done != size) throw new IOException("terputus");
        StringBuilder hex = new StringBuilder("sha256:");
        for (byte x : sha.digest()) hex.append(String.format(Locale.ROOT, "%02x", x));
        String digest = a.optString("digest");
        if (digest.startsWith("sha256:") && !digest.equals(hex.toString())) throw new GeneralSecurityException("sha256");
        return out;
    }

    @SuppressWarnings("deprecation")
    private void verify(File file) throws GeneralSecurityException {
        PackageManager pm = activity.getPackageManager();
        PackageInfo mine, next = pm.getPackageArchiveInfo(file.getPath(), PackageManager.GET_SIGNATURES);
        try { mine = pm.getPackageInfo(activity.getPackageName(), PackageManager.GET_SIGNATURES); }
        catch (PackageManager.NameNotFoundException e) { throw new GeneralSecurityException(e); }
        if (next == null || !mine.packageName.equals(next.packageName) || next.versionCode <= mine.versionCode
                || !same(mine.signatures, next.signatures)) throw new GeneralSecurityException("apk");
    }

    private static boolean same(Signature[] a, Signature[] b) {
        return a != null && b != null && a.length > 0 && Arrays.equals(a, b);
    }

    private void wipe() {
        ready = null;
        if (!"loading".equals(state)) state = "idle";
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) f.delete();
    }

    /** Sambungan yang menggantung ditinggalkan lalu dicoba sekali lagi. */
    private static HttpURLConnection latest() throws IOException {
        for (int i = 0; ; i++) {
            HttpURLConnection c = open(LATEST);
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            try {
                c.getResponseCode();
                return c;
            } catch (IOException e) {
                c.disconnect();
                if (i > 0) throw e;
            }
        }
    }

    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(false);
        c.setRequestProperty("User-Agent", "RaFeeds/" + BuildConfig.VERSION_NAME);
        return c;
    }

    private static String text(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] b = new byte[16384];
        for (int n; (n = in.read(b)) >= 0; ) {
            out.write(b, 0, n);
            if (out.size() > 1024 * 1024) throw new IOException("terlalu besar");
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }
}
