package id.rafeeds;

import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Arrays;

/** Pratinjau dan awal video di penyimpanan pribadi app. Dihapus saat akun keluar, yang lama dibuang lebih dulu. */
final class MediaCache {
    private static final long MAX = 400L * 1024 * 1024;
    private final File dir;

    MediaCache(Context context) { dir = new File(context.getCacheDir(), "media"); }

    /** Mengembalikan file yang sudah ada, atau null. */
    File find(String key) {
        File f = new File(dir, key);
        if (!f.isFile()) return null;
        f.setLastModified(System.currentTimeMillis());
        return f;
    }

    synchronized File put(String key, byte[] data) throws IOException {
        dir.mkdirs();
        File tmp = File.createTempFile("tmp", null, dir), out = new File(dir, key);
        try (FileOutputStream o = new FileOutputStream(tmp)) { o.write(data); }
        if (!tmp.renameTo(out)) {
            tmp.delete();
            throw new IOException("cache");
        }
        return out;
    }

    synchronized void trim() {
        File[] all = dir.listFiles();
        if (all == null) return;
        long total = 0;
        long[] age = new long[all.length];
        Integer[] order = new Integer[all.length];
        for (int i = 0; i < all.length; i++) {
            total += all[i].length();
            age[i] = all[i].lastModified();
            order[i] = i;
        }
        Arrays.sort(order, (a, b) -> Long.compare(age[a], age[b]));
        for (int i = 0; i < order.length && total > MAX; i++) {
            total -= all[order[i]].length();
            all[order[i]].delete();
        }
    }

    synchronized void clear() {
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) f.delete();
    }
}
