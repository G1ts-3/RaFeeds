package id.rafeeds;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Foto profil publik langsung dari situs asalnya. Tanpa login, tanpa cookie dan tanpa token Google.
 * App menyebut namanya sendiri dan berhenti saat situs meminta jeda.
 */
final class FaceGate {
    private static final String AGENT = "RaFeeds/" + BuildConfig.VERSION_NAME + " (+https://github.com/G1ts-3/RaFeeds)";
    private static final long DAY = 86400000L;
    private final File dir;
    private final SharedPreferences misses;

    FaceGate(Context context) {
        dir = new File(context.getFilesDir(), "faces");
        misses = context.getSharedPreferences("faces", Context.MODE_PRIVATE);
    }

    static boolean valid(String platform, String handle) {
        if ("youtube".equals(platform)) return handle != null && YouTubeFace.valid(handle);
        return platform != null && handle != null && platform.matches("x|tiktok|instagram|idn")
            && handle.matches("[A-Za-z0-9._]{1,64}") && !handle.contains("..");
    }

    File file(String platform, String handle) {
        return new File(dir, platform + "_" + handle.toLowerCase(Locale.ROOT));
    }

    /** Nama file dan waktu pengambilannya. */
    JSONObject list() throws JSONException {
        JSONObject out = new JSONObject();
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) if (!f.getName().endsWith(".tmp")) out.put(f.getName(), f.lastModified());
        return out;
    }

    /** status: ok, fresh, none, limited (dengan wait dalam detik), atau error. */
    JSONObject get(String platform, String handle) throws JSONException {
        JSONObject out = new JSONObject();
        File file = file(platform, handle);
        long now = System.currentTimeMillis();
        if (now - file.lastModified() < 14 * DAY) return out.put("status", "fresh");
        if (now - misses.getLong(file.getName(), 0) < DAY) return out.put("status", "fresh");
        try {
            String link = find(platform, handle);
            byte[] image = link == null ? null : image(link, "youtube".equals(platform));
            if (image == null) {
                misses.edit().putLong(file.getName(), now).apply();
                return out.put("status", "none");
            }
            save(file, image);
            return out.put("status", "ok").put("key", file.getName()).put("version", file.lastModified());
        } catch (Limited e) {
            return out.put("status", "limited").put("wait", e.wait);
        } catch (IOException e) {
            return out.put("status", "error");
        }
    }

    synchronized void clear() {
        misses.edit().clear().apply();
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) f.delete();
    }

    private synchronized void save(File file, byte[] data) throws IOException {
        dir.mkdirs();
        File tmp = new File(dir, file.getName() + ".tmp");
        try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(data); }
        if (!tmp.renameTo(file)) throw new IOException("faces");
    }

    private static String find(String platform, String handle) throws IOException {
        switch (platform) {
            case "youtube": {
                String exact = YouTubeFace.exactHandle(handle);
                if (exact != null) {
                    String image = YouTubeFace.fromPage(page(YouTubeFace.page(exact), false), handle, false);
                    if (image != null) return image;
                }
                String alternate = YouTubeFace.alternateHandle(handle);
                return alternate == null ? null
                    : YouTubeFace.fromPage(page(YouTubeFace.page(alternate), false), handle, true);
            }
            case "x": return FaceParser.x(
                page("https://syndication.twitter.com/srv/timeline-profile/screen-name/" + handle), handle);
            case "tiktok": return FaceParser.tiktok(page("https://www.tiktok.com/@" + handle), handle);
            case "instagram": return FaceParser.meta(page("https://www.instagram.com/" + handle + "/"));
            default: return FaceParser.meta(page("https://www.idn.app/" + handle));
        }
    }

    private static HttpURLConnection open(String url, boolean follow) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        c.setUseCaches(false);
        c.setInstanceFollowRedirects(follow);
        c.setRequestProperty("User-Agent", AGENT);
        return c;
    }

    private static String page(String url) throws IOException {
        return page(url, true);
    }

    private static String page(String url, boolean follow) throws IOException {
        HttpURLConnection c = open(url, follow);
        try {
            int code = c.getResponseCode();
            if (code == 404 || code == 400) return "";
            if (code == 429 || code == 403 || code == 401) {
                long wait = 1800, reset = c.getHeaderFieldLong("x-rate-limit-reset", 0);
                if (reset > 0) wait = reset - System.currentTimeMillis() / 1000 + 5;
                throw new Limited(Math.max(60, Math.min(3600, wait)));
            }
            if (code != 200) throw new IOException("HTTP " + code);
            try (InputStream in = c.getInputStream()) {
                return new String(bytes(in, 4 * 1024 * 1024), StandardCharsets.UTF_8);
            }
        } finally { c.disconnect(); }
    }

    private static byte[] image(String link, boolean youtube) throws IOException {
        if (!(youtube ? YouTubeFace.trusted(link) : FaceParser.trusted(link))) return null;
        HttpURLConnection c = open(link, false);
        try {
            String type = String.valueOf(c.getContentType());
            if (c.getResponseCode() != 200 || !type.matches("image/(jpeg|png|webp).*")) return null;
            try (InputStream in = c.getInputStream()) { return bytes(in, 3 * 1024 * 1024); }
        } finally { c.disconnect(); }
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

    private static final class Limited extends IOException {
        final long wait;
        Limited(long wait) { this.wait = wait; }
    }
}
