package id.rafeeds;

import java.io.IOException;
import java.io.InputStream;

/**
 * Aliran media yang baru dibuka saat byte pertama dibaca. WebView melewati sendiri awal rentang dengan
 * skip() dan memakai available() sebagai ukuran file, jadi sebelum pembacaan pertama keduanya hanya
 * mencatat posisi. Koneksi putus di tengah dilanjutkan sekali dari posisi terakhir.
 */
final class RangeStream extends InputStream {
    interface Opener { InputStream open(long start) throws IOException; }

    private final Opener opener;
    private final long size, start;
    private long pos, skipped, opened;
    private boolean reading, closed;
    private InputStream in;

    RangeStream(Opener opener, long size, long start) {
        this.opener = opener;
        this.size = size;
        this.start = start;
        this.pos = start;
    }

    @Override public int available() {
        return (int) Math.min(Integer.MAX_VALUE, reading ? size - pos : size);
    }

    @Override public long skip(long n) throws IOException {
        if (n <= 0) return 0;
        if (!reading) {
            // Rentang sudah dimulai di "start". Lewati hanya kelebihannya.
            long total = Math.min(size, skipped + n), moved = total - skipped;
            skipped = total;
            pos = Math.max(start, skipped);
            return moved;
        }
        long moved = 0;
        byte[] scratch = new byte[16384];
        while (moved < n) {
            int r = read(scratch, 0, (int) Math.min(scratch.length, n - moved));
            if (r < 0) break;
            moved += r;
        }
        return moved;
    }

    @Override public int read() throws IOException {
        byte[] one = new byte[1];
        return read(one, 0, 1) < 0 ? -1 : one[0] & 255;
    }

    @Override public int read(byte[] b, int off, int len) throws IOException {
        if (len == 0) return 0;
        reading = true;
        for (int attempt = 0; ; attempt++) {
            if (closed) throw new IOException("closed");
            if (pos >= size) return -1;
            try {
                if (in == null) {
                    in = opener.open(pos);
                    opened = pos;
                }
                int n = in.read(b, off, (int) Math.min(len, size - pos));
                if (n < 0 && pos > opened) {
                    // Potongan dari cache habis, sambung dari jaringan.
                    shut();
                    attempt = -1;
                    continue;
                }
                if (n < 0) throw new IOException("Aliran berakhir sebelum waktunya.");
                pos += n;
                return n;
            } catch (IOException e) {
                shut();
                if (attempt > 0 || closed) throw e;
            }
        }
    }

    private void shut() {
        InputStream old = in;
        in = null;
        if (old != null) try { old.close(); } catch (IOException ignored) { }
    }

    @Override public void close() {
        closed = true;
        shut();
    }
}
