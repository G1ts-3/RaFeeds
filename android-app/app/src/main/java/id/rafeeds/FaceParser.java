package id.rafeeds;

import java.net.URI;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Mencari alamat foto profil di halaman publik. Isi halaman dianggap tak tepercaya. */
final class FaceParser {
    private FaceParser() { }

    /** Linimasa bisa memuat akun lain, jadi foto harus milik objek pengguna yang namanya cocok. */
    static String x(String html, String handle) {
        String link = near(html, "screen_name", handle, "profile_image_url_https", true);
        if (link == null || link.contains("default_profile")) return null;
        return link.replaceFirst("_normal(\\.[a-zA-Z]+)$", "_400x400$1");
    }

    static String tiktok(String html, String handle) {
        return near(html, "uniqueId", handle, "avatarMedium", false);
    }

    /** Nilai kolom terdekat dari nama akun, tanpa melewati nama akun lain. */
    private static String near(String html, String nameKey, String handle, String key, boolean back) {
        String name = '"' + nameKey + "\":\"", wanted = name + handle + '"', field = '"' + key + "\":\"";
        for (int i = html.indexOf(name); i >= 0; i = html.indexOf(name, i + 1)) {
            if (!html.regionMatches(true, i, wanted, 0, wanted.length())) continue;
            int next = html.indexOf(name, i + 1), at = html.indexOf(field, i);
            if (at < 0 || (next >= 0 && at > next)) {
                at = back ? html.lastIndexOf(field, i) : -1;
                if (at < html.lastIndexOf(name, i - 1)) at = -1;
            }
            int from = at + field.length(), to = at < 0 ? -1 : html.indexOf('"', from);
            if (to > from && to - from < 1500) return clean(html.substring(from, to));
        }
        return null;
    }

    static String meta(String html) {
        String link = first(html, "<meta[^>]{0,80}property=\"og:image\"[^>]{0,20}content=\"([^\"]{1,1500})\"");
        // Gambar bawaan situs bukan foto profil.
        if (link == null || !(link.contains("-19/") || link.contains("/avatar/"))) return null;
        return link;
    }

    static boolean trusted(String link) {
        try {
            URI u = URI.create(link);
            return "https".equals(u.getScheme()) && u.getUserInfo() == null && u.getPort() == -1 && u.getHost() != null
                && u.getHost().matches("pbs\\.twimg\\.com|cdn\\.idn\\.media"
                    + "|[a-z0-9-]+(\\.[a-z0-9-]+)*\\.(tiktokcdn(-[a-z]+)?\\.com|cdninstagram\\.com|fbcdn\\.net)");
        } catch (IllegalArgumentException e) { return false; }
    }

    private static String first(String html, String pattern) {
        Matcher m = Pattern.compile(pattern, Pattern.CASE_INSENSITIVE | Pattern.DOTALL).matcher(html);
        return m.find() ? clean(m.group(1)) : null;
    }

    private static String clean(String s) {
        return s.replace("\\u002F", "/").replace("\\u0026", "&").replace("\\/", "/").replace("&amp;", "&");
    }
}
