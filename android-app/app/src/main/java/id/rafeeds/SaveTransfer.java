package id.rafeeds;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.nio.file.Files;
import java.nio.file.StandardOpenOption;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.function.BooleanSupplier;
import java.util.function.LongConsumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Menyalin satu file tanpa menyimpan kredensial atau bergantung pada UI Android. */
final class SaveTransfer {
    interface Source { HttpURLConnection open(long from) throws IOException; }
    private static final class InvalidRange extends IOException {
        InvalidRange() { super("rentang berbeda"); }
    }
    private static final Pattern RANGE = Pattern.compile("bytes (\\d+)-(\\d{1,18})/(\\d+)");

    private final Source source;
    private final BooleanSupplier stopped;
    private final LongConsumer progress;
    private final long size;
    private final String md5;

    SaveTransfer(long size, String md5, Source source, BooleanSupplier stopped, LongConsumer progress) {
        this.size = size;
        this.md5 = md5;
        this.source = source;
        this.stopped = stopped;
        this.progress = progress;
    }

    /** Android 8–9 belum menyediakan penamaan otomatis MediaStore. Null berarti sudah ada. */
    static File legacyTarget(File dir, String name, long size) throws IOException {
        int dot = name.lastIndexOf('.');
        String base = dot > 0 ? name.substring(0, dot) : name, ext = dot > 0 ? name.substring(dot) : "";
        for (int n = 0; n < 1000; n++) {
            File file = new File(dir, n == 0 ? name : base + " (" + n + ")" + ext);
            if (!file.exists()) return file;
            if (file.isFile() && file.length() == size) return null;
        }
        throw new IOException("nama sudah dipakai");
    }

    void writeNew(File file) throws IOException, InterruptedException, GeneralSecurityException {
        Files.createDirectories(file.getParentFile().toPath());
        // Bila nama sudah diambil aplikasi lain, gagal sebelum masuk ke blok pembersihan.
        OutputStream created = Files.newOutputStream(file.toPath(), StandardOpenOption.CREATE_NEW);
        boolean ok = false;
        try {
            try (OutputStream out = created) { write(out); }
            ok = true;
        } finally {
            if (!ok) Files.deleteIfExists(file.toPath());
        }
    }

    private void check() throws InterruptedException {
        if (stopped.getAsBoolean()) throw new InterruptedException();
    }

    /** Drive boleh mengirim sebagian rentang, tetapi posisi dan ukuran file harus tetap cocok. */
    static long rangeLimit(HttpURLConnection c, long from, long size) throws InvalidRange {
        Matcher range = RANGE.matcher(String.valueOf(c.getHeaderField("Content-Range")));
        if (range.matches() && range.group(1).equals(Long.toString(from))
                && range.group(3).equals(Long.toString(size))) {
            long end = Long.parseLong(range.group(2));
            if (end >= from && end < size) return end + 1;
        }
        throw new InvalidRange();
    }

    void write(OutputStream out) throws IOException, InterruptedException, GeneralSecurityException {
        MessageDigest sum = MessageDigest.getInstance("MD5");
        byte[] b = new byte[128 * 1024];
        HttpURLConnection c = null;
        InputStream in = null;
        long limit = 0;
        int failed = 0;
        try {
            for (long done = 0; done < size; ) {
                check();
                int n;
                try {
                    if (in == null) {
                        c = source.open(done);
                        int status = c.getResponseCode();
                        if (status == 200) throw new InvalidRange();
                        if (status != 206) throw new IOException("HTTP " + status);
                        limit = rangeLimit(c, done, size);
                        in = c.getInputStream();
                    }
                    n = in.read(b, 0, (int) Math.min(b.length, limit - done));
                    if (n <= 0) throw new IOException("putus");
                } catch (IOException e) {
                    if (c != null) c.disconnect();
                    c = null;
                    in = null;
                    if (e instanceof InvalidRange || ++failed > 6) throw e;
                    for (int i = 0; i < 10 * failed; i++) {
                        check();
                        Thread.sleep(150);
                    }
                    continue;
                }
                // Hanya bacaan jaringan yang diulang. Gagal menulis bisa meninggalkan sebagian byte.
                check();
                out.write(b, 0, n);
                sum.update(b, 0, n);
                done += n;
                failed = 0;
                progress.accept(done);
                if (done == limit) {
                    c.disconnect();
                    c = null;
                    in = null;
                }
            }
        } finally {
            if (c != null) c.disconnect();
        }
        check();
        out.flush();
        StringBuilder hex = new StringBuilder();
        for (byte x : sum.digest()) hex.append(String.format("%02x", x));
        if (!md5.isEmpty() && !md5.equals(hex.toString())) throw new IOException("isi berbeda");
    }
}
