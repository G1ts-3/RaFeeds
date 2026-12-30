package id.rafeeds;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Uji JVM mandiri dengan respons Drive fiktif, tanpa perangkat atau koneksi jaringan. */
public final class SaveTransferTest {
    private static final byte[] DATA = {1, 2, 3, 4, 5};
    private static final String MD5 = "7cfdd07889b3295d6a550914ab35e068";

    private static final class Reply extends HttpURLConnection {
        final String range;
        final byte[] body;
        boolean closed;

        Reply(String range, int start, int end) {
            super(null);
            this.range = range;
            body = Arrays.copyOfRange(DATA, start, end);
        }

        @Override public void connect() {}
        @Override public boolean usingProxy() { return false; }
        @Override public void disconnect() { closed = true; }
        @Override public int getResponseCode() { return range == null ? 200 : 206; }
        @Override public String getHeaderField(String key) { return "Content-Range".equals(key) ? range : null; }
        @Override public InputStream getInputStream() { return new ByteArrayInputStream(body); }
    }

    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private static void resume() throws Exception {
        List<Long> offsets = new ArrayList<>(), progress = new ArrayList<>();
        Reply[] replies = {
            new Reply("bytes 0-4/5", 0, 2), // koneksi putus sebelum akhir rentang
            new Reply("bytes 2-3/5", 2, 4), // respons parsial yang sah
            new Reply("bytes 4-4/5", 4, 5)
        };
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        new SaveTransfer(5, MD5, from -> {
            offsets.add(from);
            return replies[offsets.size() - 1];
        }, () -> false, progress::add).write(out);
        check(offsets.equals(List.of(0L, 2L, 4L)), "posisi sambungan");
        check(progress.equals(List.of(2L, 4L, 5L)), "kemajuan");
        check(Arrays.equals(DATA, out.toByteArray()), "isi unduhan");
        for (Reply reply : replies) check(reply.closed, "koneksi tertinggal");
    }

    private static void rejectBadRanges() throws Exception {
        for (String range : new String[] {null, "", "bytes 1-4/5", "bytes 0-4/9", "bytes 0-5/5"}) {
            Reply reply = new Reply(range, 0, 5);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try {
                new SaveTransfer(5, "", from -> reply, () -> false, n -> {}).write(out);
                throw new AssertionError("rentang diterima " + range);
            } catch (IOException expected) {
                check(reply.closed && out.size() == 0, "byte dari rentang salah tertulis");
            }
        }
    }

    private static void diskError() throws Exception {
        List<Long> attempts = new ArrayList<>();
        try {
            new SaveTransfer(5, MD5, from -> {
                attempts.add(from);
                return new Reply("bytes 0-4/5", 0, 5);
            }, () -> false, n -> {}).write(new OutputStream() {
                @Override public void write(int b) throws IOException { throw new IOException("penuh"); }
            });
            throw new AssertionError("penulisan dianggap berhasil");
        } catch (IOException expected) {
            check(attempts.equals(List.of(0L)), "disk penuh memicu unduhan ulang");
        }
    }

    private static void legacy() throws Exception {
        Path dir = Files.createTempDirectory("rafeeds-test-");
        Path old = dir.resolve("foto.jpg"), next = dir.resolve("foto (1).jpg");
        byte[] original = {9, 8, 7};
        SaveTransfer.Source source = from -> new Reply("bytes 0-4/5", 0, 5);
        try {
            Files.write(old, original);
            File file = SaveTransfer.legacyTarget(dir.toFile(), "foto.jpg", 5);
            check(next.toFile().equals(file), "nama bentrok");
            try {
                new SaveTransfer(5, "salah", source, () -> false, n -> {}).writeNew(file);
                throw new AssertionError("MD5 keliru diterima");
            } catch (IOException expected) {
                check(Files.notExists(next), "sisa file rusak");
            }
            boolean[] stop = {false};
            try {
                new SaveTransfer(5, MD5, source, () -> stop[0], n -> stop[0] = true).writeNew(file);
                throw new AssertionError("pembatalan diabaikan");
            } catch (InterruptedException expected) {
                check(Files.notExists(next), "sisa file batal");
            }
            SaveTransfer transfer = new SaveTransfer(5, MD5, source, () -> false, n -> {});
            transfer.writeNew(file);
            check(Arrays.equals(DATA, Files.readAllBytes(next)), "file baru tidak utuh");
            check(SaveTransfer.legacyTarget(dir.toFile(), "foto.jpg", 5) == null, "salinan ganda");
            try {
                transfer.writeNew(old.toFile());
                throw new AssertionError("nama yang sudah diambil ditimpa");
            } catch (FileAlreadyExistsException expected) {
                check(Arrays.equals(original, Files.readAllBytes(old)), "file lama berubah");
            }
        } finally {
            Files.deleteIfExists(next);
            Files.deleteIfExists(old);
            Files.delete(dir);
        }
    }

    public static void main(String[] args) throws Exception {
        resume();
        rejectBadRanges();
        diskError();
        legacy();
        System.out.println("SaveTransfer OK");
    }
}
