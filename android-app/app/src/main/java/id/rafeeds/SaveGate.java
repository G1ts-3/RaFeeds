package id.rafeeds;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.StatFs;
import android.os.SystemClock;
import android.provider.MediaStore;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Menyimpan file asli dari Drive ke Galeri. Pengelola unduhan bawaan Android tidak dipakai karena
 * akan menyimpan token di basis datanya. Token tetap di DriveGate.
 */
final class SaveGate {
    /** File di atas ukuran ini memakai layanan latar depan, supaya tetap jalan saat aplikasi ditinggal. */
    private static final long LARGE = 10L * 1024 * 1024;
    private static final String ALBUM = "RaFeeds";
    static final class Item {
        volatile String state = "waiting", name = "";
        volatile long done, total;
        volatile boolean stop;
        volatile Uri uri;
        volatile String type = "";
    }
    private static final Map<String, Item> items = new LinkedHashMap<>();
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static boolean swept;
    private final Activity activity;
    private final Context app;
    private final DriveGate gate;

    SaveGate(Activity activity, DriveGate gate) {
        this.activity = activity;
        this.app = activity.getApplicationContext();
        this.gate = gate;
        if (!swept && Build.VERSION.SDK_INT >= 29) worker.execute(this::sweep);
        swept = true;
    }

    /** Sisa unduhan yang terhenti karena aplikasinya dimatikan. Hanya file milik aplikasi ini yang terlihat. */
    @SuppressWarnings("deprecation")
    private void sweep() {
        ContentResolver files = app.getContentResolver();
        for (String type : new String[] {"image/", "video/", "audio/"}) {
            Uri table = table(type), all = Build.VERSION.SDK_INT < 30 ? MediaStore.setIncludePending(table) : table;
            Bundle query = new Bundle();
            query.putString(ContentResolver.QUERY_ARG_SQL_SELECTION, "is_pending=1 AND owner_package_name=?");
            query.putStringArray(ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS, new String[] {app.getPackageName()});
            if (Build.VERSION.SDK_INT >= 30) query.putInt(MediaStore.QUERY_ARG_MATCH_PENDING, MediaStore.MATCH_ONLY);
            try (Cursor c = files.query(all, new String[] {"_id"}, query, null)) {
                while (c != null && c.moveToNext()) files.delete(ContentUris.withAppendedId(table, c.getLong(0)), null, null);
            } catch (RuntimeException ignored) { }
        }
    }

    /** started, atau permission bila Android lama perlu izin penyimpanan dulu. */
    String start(String id) {
        if (Build.VERSION.SDK_INT < 29 && activity.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                != PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(new String[] {Manifest.permission.WRITE_EXTERNAL_STORAGE}, 73);
            return "permission";
        }
        Item item;
        synchronized (items) {
            Item old = items.get(id);
            if (old != null && active(old)) return "started";
            item = new Item();
            items.remove(id);
            items.put(id, item);
        }
        worker.execute(() -> run(id, item));
        return "started";
    }

    /** state: waiting, loading, done, exists, space, cancelled, gone, atau network. Yang selesai dilaporkan sekali. */
    static JSONObject state() throws JSONException {
        JSONObject out = new JSONObject();
        synchronized (items) {
            for (Map.Entry<String, Item> e : items.entrySet()) {
                Item i = e.getValue();
                out.put(e.getKey(), new JSONObject().put("state", i.state).put("done", i.done).put("total", i.total)
                    .put("audio", i.type.startsWith("audio/")));
            }
            items.values().removeIf(i -> !active(i));
        }
        return out;
    }

    static void cancel() {
        synchronized (items) { for (Item i : items.values()) i.stop = true; }
    }

    /** Layanan menunggu seluruh antrean, karena Android menolak menyalakannya lagi dari latar belakang. */
    static boolean busy() {
        synchronized (items) {
            for (Item i : items.values()) if (active(i)) return true;
        }
        return false;
    }

    private static boolean active(Item i) { return "waiting".equals(i.state) || "loading".equals(i.state); }

    private void run(String id, Item item) {
        String result = "network";
        boolean large = false;
        try {
            if (item.stop) throw new InterruptedException();
            JSONObject info = info(id);
            if (info == null) { result = "gone"; return; }
            item.type = info.getString("mimeType");
            item.name = name(info.getString("name"), item.type);
            long size = Long.parseLong(info.getString("size"));
            if (!item.type.matches("(image|video|audio)/[a-z0-9.+-]+") || size <= 0) { result = "gone"; return; }
            if (exists(item, size)) { result = "exists"; return; }
            if (new StatFs(Environment.getExternalStorageDirectory().getPath()).getAvailableBytes() < size + (100L << 20)) {
                result = "space";
                return;
            }
            item.total = size;
            item.state = "loading";
            large = size > LARGE;
            if (large) SaveService.begin(activity, item);
            copy(id, item, size, info.optString("md5Checksum"));
            result = "done";
        } catch (InterruptedException e) { result = "cancelled"; }
        catch (IOException | JSONException | GeneralSecurityException | RuntimeException e) { result = item.stop ? "cancelled" : "network"; }
        finally {
            item.state = result;
            if (large) SaveService.report(app, item);
            SaveService.settle();
        }
    }

    private JSONObject info(String id) throws IOException, JSONException {
        HttpURLConnection c = gate.fetch("files/" + id + "?fields=name,size,mimeType,md5Checksum,trashed", null);
        int code = c.getResponseCode();
        if (code != 200) {
            c.disconnect();
            if (code == 404 || code == 403) return null;
            throw new IOException("HTTP " + code);
        }
        try (InputStream in = c.getInputStream()) {
            byte[] all = new byte[65536];
            int n = 0;
            for (int r; n < all.length && (r = in.read(all, n, all.length - n)) > 0; ) n += r;
            JSONObject o = new JSONObject(new String(all, 0, n, StandardCharsets.UTF_8));
            return o.optBoolean("trashed") ? null : o;
        }
    }

    /** Nama dari Drive bisa memuat apa saja, jadi hanya bagian yang aman untuk nama file yang dipakai. */
    private static String name(String raw, String type) {
        String s = raw.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").replaceFirst("^[.\\s]+", "");
        int dot = s.lastIndexOf('.');
        String base = dot > 0 ? s.substring(0, dot) : s, ext = dot > 0 ? s.substring(dot) : "";
        // Audio TikTok bernama .m4a sering berisi MP3.
        if (type.equals("audio/mpeg")) ext = ".mp3";
        if (base.isEmpty()) base = "media";
        return (base.length() > 150 ? base.substring(0, 150) : base) + ext;
    }

    private static String folder(String type) {
        return (type.startsWith("audio/") ? Environment.DIRECTORY_MUSIC : Environment.DIRECTORY_DCIM) + "/" + ALBUM;
    }

    private static Uri table(String type) {
        String volume = MediaStore.VOLUME_EXTERNAL_PRIMARY;
        return type.startsWith("image/") ? MediaStore.Images.Media.getContentUri(volume)
            : type.startsWith("video/") ? MediaStore.Video.Media.getContentUri(volume)
            : MediaStore.Audio.Media.getContentUri(volume);
    }

    private boolean exists(Item item, long size) {
        if (Build.VERSION.SDK_INT < 29) {
            File f = new File(Environment.getExternalStoragePublicDirectory(folder(item.type)), item.name);
            return f.length() == size;
        }
        try (Cursor c = app.getContentResolver().query(table(item.type), new String[] {"_id"},
                "_display_name=? AND _size=? AND relative_path=?",
                new String[] {item.name, String.valueOf(size), folder(item.type) + "/"}, null)) {
            return c != null && c.moveToFirst();
        }
    }

    private void copy(String id, Item item, long size, String md5)
            throws IOException, InterruptedException, GeneralSecurityException {
        ContentResolver files = app.getContentResolver();
        File file = null;
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put("_display_name", item.name);
            v.put("mime_type", item.type);
            v.put("relative_path", folder(item.type));
            v.put("is_pending", 1);
            item.uri = files.insert(table(item.type), v);
            if (item.uri == null) throw new IOException("insert");
        } else {
            File dir = Environment.getExternalStoragePublicDirectory(folder(item.type));
            dir.mkdirs();
            file = new File(dir, item.name);
        }
        boolean ok = false;
        try (OutputStream out = file == null ? files.openOutputStream(item.uri, "w") : new FileOutputStream(file)) {
            if (out == null) throw new IOException("open");
            MessageDigest sum = MessageDigest.getInstance("MD5");
            byte[] b = new byte[128 * 1024];
            // Jaringan yang putus dilanjutkan dari byte terakhir.
            for (int failed = 0; item.done < size; ) {
                HttpURLConnection c = null;
                try {
                    c = gate.fetch("files/" + id + "?alt=media", "bytes=" + item.done + "-");
                    if (c.getResponseCode() != 206) throw new IOException("HTTP " + c.getResponseCode());
                    InputStream in = c.getInputStream();
                    for (int n; item.done < size && (n = in.read(b, 0, (int) Math.min(b.length, size - item.done))) > 0; ) {
                        if (item.stop) throw new InterruptedException();
                        out.write(b, 0, n);
                        sum.update(b, 0, n);
                        item.done += n;
                        failed = 0;
                        if (size > LARGE) SaveService.progress(app, item);
                    }
                    if (item.done < size) throw new IOException("putus");
                } catch (IOException e) {
                    if (item.stop) throw new InterruptedException();
                    if (++failed > 6) throw e;
                    SystemClock.sleep(1500L * failed);
                } finally { if (c != null) c.disconnect(); }
            }
            out.flush();
            StringBuilder hex = new StringBuilder();
            for (byte x : sum.digest()) hex.append(String.format("%02x", x));
            if (!md5.isEmpty() && !md5.equals(hex.toString())) throw new IOException("isi berbeda");
            ok = true;
        } finally {
            if (!ok) {
                if (file == null) files.delete(item.uri, null, null);
                else file.delete();
            }
        }
        if (file == null) {
            ContentValues v = new ContentValues();
            v.put("is_pending", 0);
            files.update(item.uri, v, null, null);
        } else MediaScannerConnection.scanFile(app, new String[] {file.getPath()}, new String[] {item.type},
            (path, uri) -> item.uri = uri);
    }
}
