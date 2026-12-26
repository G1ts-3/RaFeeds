package id.rafeeds;

final class Versions {
    private Versions() { }

    /** Membandingkan X.Y.Z sebagai angka. Bentuk lain tidak pernah dianggap lebih baru. */
    static boolean newer(String next, String now) {
        String form = "\\d{1,5}(\\.\\d{1,5}){1,3}";
        if (!next.matches(form) || !now.matches(form)) return false;
        String[] a = next.split("\\."), b = now.split("\\.");
        for (int i = 0; i < Math.max(a.length, b.length); i++) {
            int x = i < a.length ? Integer.parseInt(a[i]) : 0, y = i < b.length ? Integer.parseInt(b[i]) : 0;
            if (x != y) return x > y;
        }
        return false;
    }
}
