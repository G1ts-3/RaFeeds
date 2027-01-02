package id.rafeeds;

import java.io.Closeable;
import java.io.IOException;
import java.io.InputStream;

/** Jendela baca MKV untuk dekoder Android. Posisi file selalu 64 bit. */
final class MkvRangeSource implements Closeable {
    interface Open { InputStream open(long start, long end) throws IOException; }
    private final long size;
    private final Open open;
    private final byte[] window = new byte[2 * 1024 * 1024];
    private long start = -1, end;
    private int loaded;
    private RangeStream input;
    private volatile boolean stopped;

    MkvRangeSource(long size, Open open) {
        this.size = size;
        this.open = open;
    }

    long size() { return size; }
    void stop() { stopped = true; }

    synchronized int readAt(long position, byte[] out, int offset, int wanted) throws IOException {
        if (stopped || position < 0) throw new IOException("Sumber MKV ditutup");
        if (wanted == 0) return 0;
        if (position >= size) return -1;
        int total = (int) Math.min(wanted, size - position);
        for (int copied = 0; copied < total;) {
            copied += copy(position + copied, out, offset + copied, total - copied);
        }
        return total;
    }

    private int copy(long position, byte[] out, int offset, int wanted) throws IOException {
        if (stopped) throw new IOException("Sumber MKV ditutup");
        if (position < start || position >= end) {
            shut();
            start = position;
            end = start + Math.min(window.length, size - start);
            loaded = 0;
            final long until = end;
            input = new RangeStream(at -> {
                if (stopped) throw new IOException("Sumber MKV ditutup");
                return open.open(at, until);
            }, until, start);
        }
        int from = (int) (position - start);
        int count = (int) Math.min(wanted, end - position);
        while (loaded < from + count) {
            if (stopped) throw new IOException("Sumber MKV ditutup");
            int read = input.read(window, loaded, from + count - loaded);
            if (read <= 0) throw new IOException("Potongan MKV tidak lengkap");
            loaded += read;
        }
        System.arraycopy(window, from, out, offset, count);
        if (loaded == end - start) shut();
        return count;
    }

    private void shut() {
        if (input != null) input.close();
        input = null;
    }

    @Override public synchronized void close() {
        stop();
        shut();
    }
}
