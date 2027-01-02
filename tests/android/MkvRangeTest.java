package id.rafeeds;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

public final class MkvRangeTest {
    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    public static void main(String[] args) throws Exception {
        long size = 9L << 30;
        List<Long> offsets = new ArrayList<>();
        try (MkvRangeSource source = new MkvRangeSource(size, (from, until) -> {
            offsets.add(from);
            check(until - from <= 2L * 1024 * 1024, "permintaan terlalu besar");
            // Respons pertama dipotong. Posisi byte berikutnya harus tetap tepat.
            int count = from == 0 ? 2 : (int) Math.min(until - from, 8);
            byte[] bytes = new byte[count];
            for (int i = 0; i < count; i++) bytes[i] = (byte) (from + i);
            return new ByteArrayInputStream(bytes);
        })) {
            byte[] b = new byte[16];
            check(source.size() == size, "panjang MKV");
            check(source.readAt(0, b, 0, 5) == 5 && b[4] == 4, "baca awal");
            check(source.readAt(1, b, 3, 2) == 2 && b[4] == 2, "pakai jendela baca");
            long seek = (1L << 32) + 33;
            check(source.readAt(seek, b, 1, 4) == 4 && b[1] == 33, "seek di atas 4 GiB");
            check(source.readAt(size - 3, b, 0, 10) == 3 && b[0] == (byte) (size - 3), "panjang akhir");
            check(source.readAt(size, b, 0, 1) == -1, "akhir berkas");
            check(offsets.equals(List.of(0L, 2L, seek, size - 3)), "offset salah");
            source.stop();
            try { source.readAt(0, b, 0, 1); throw new AssertionError("masih terbaca"); }
            catch (IOException expected) { }
        }
        int window = 2 * 1024 * 1024;
        byte[] across = new byte[window + 2];
        try (MkvRangeSource source = new MkvRangeSource(across.length, (from, until) -> {
            byte[] b = new byte[(int) (until - from)];
            java.util.Arrays.fill(b, (byte) (from == 0 ? 5 : 9));
            return new ByteArrayInputStream(b);
        })) {
            check(source.readAt(0, across, 0, across.length) == across.length &&
                across[window - 1] == 5 && across[window] == 9, "frame melintasi batas jaringan");
        }
        System.out.println("MkvRange OK");
    }
}
