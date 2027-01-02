package id.rafeeds;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.util.ArrayList;
import java.util.List;

/** Rentang dan transfer 9 GiB dengan aliran sintetis. Tidak menulis media ke disk. */
public final class LargeMediaTest {
    private static final long SIZE = 9L << 30;

    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private static void seek() throws Exception {
        for (long offset : new long[] {0, SIZE / 2, SIZE - 4}) {
            // Seperti MainActivity, WebView hanya melihat panjang potongan. Posisi Drive tetap 64 bit.
            List<Long> opened = new ArrayList<>();
            try (RangeStream part = new RangeStream(start -> {
                opened.add(offset + start);
                return new ByteArrayInputStream(new byte[] {1, 2});
            }, 4, 0)) {
                check(part.available() == 4 && part.readAllBytes().length == 4, "panjang potongan");
                check(opened.equals(List.of(offset, offset + 2)), "sambungan bergeser");
            }
        }
    }

    private static HttpURLConnection reply(long from, long until) {
        return new HttpURLConnection(null) {
            @Override public void connect() {}
            @Override public void disconnect() {}
            @Override public boolean usingProxy() { return false; }
            @Override public int getResponseCode() { return 206; }
            @Override public String getHeaderField(String key) {
                return "Content-Range".equals(key) ? "bytes " + from + "-" + (until - 1) + "/" + SIZE : null;
            }
            @Override public InputStream getInputStream() {
                return new InputStream() {
                    long left = until - from;
                    @Override public int read() { throw new AssertionError("pembacaan byte tunggal"); }
                    @Override public int read(byte[] b, int off, int len) {
                        if (left == 0) return -1;
                        int n = (int) Math.min(len, left);
                        left -= n;
                        return n; // Buffer SaveTransfer selalu berisi nol.
                    }
                };
            }
        };
    }

    public static void main(String[] args) throws Exception {
        seek();
        long split = (1L << 32) + 123;
        List<Long> opened = new ArrayList<>();
        long[] written = {0}, progress = {0};
        SaveTransfer transfer = new SaveTransfer(SIZE, "", from -> {
            opened.add(from);
            return reply(from, from == 0 ? split : SIZE);
        }, () -> false, done -> {
            check(done == written[0] && done > progress[0], "kemajuan unduhan");
            progress[0] = done;
        });
        transfer.write(new OutputStream() {
            @Override public void write(int b) { throw new AssertionError("penulisan byte tunggal"); }
            @Override public void write(byte[] b, int off, int len) {
                check(len <= 128 * 1024, "buffer terlalu besar");
                written[0] += len;
            }
        });
        check(opened.equals(List.of(0L, split)), "posisi sambungan setelah 4 GiB");
        check(progress[0] == SIZE, "ukuran akhir");
        System.out.println("LargeMedia OK, " + written[0] + " bytes");
    }
}
