package id.rafeeds;

import java.io.UnsupportedEncodingException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Foto dari metadata publik halaman kanal YouTube. */
final class YouTubeFace {
    private static final Pattern NAME = Pattern.compile("@?[\\p{L}\\p{N}_. -]{1,64}");
    private static final Pattern HANDLE = Pattern.compile("[\\p{L}\\p{N}_.-]{3,30}");
    private static final Pattern CHANNEL = Pattern.compile("https://www\\.youtube\\.com/channel/UC[A-Za-z0-9_-]{22}/?");
    private static final Pattern META = Pattern.compile("<meta\\b[^>]{1,2500}>", Pattern.CASE_INSENSITIVE);
    private static final Pattern PROPERTY = Pattern.compile("\\sproperty=[\"'](og:[a-z]+)[\"']", Pattern.CASE_INSENSITIVE);
    private static final Pattern CONTENT = Pattern.compile("\\scontent=\"([^\"]{1,2000})\"", Pattern.CASE_INSENSITIVE);

    private YouTubeFace() { }

    static boolean valid(String name) {
        return NAME.matcher(name).matches() && !name.contains("..") && compact(name).length() >= 3;
    }

    private static String compact(String name) {
        return Normalizer.normalize(name, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT)
            .replaceAll("[^\\p{L}\\p{N}]", "");
    }

    static String exactHandle(String name) {
        String handle = name.startsWith("@") ? name.substring(1) : name;
        return HANDLE.matcher(handle).matches() ? handle : null;
    }

    static String alternateHandle(String name) {
        // Nama tampilan yang disimpan sebagai nama berkas sering memakai spasi atau garis bawah.
        if (name.startsWith("@")) return null;
        String handle = compact(name);
        return HANDLE.matcher(handle).matches() && !handle.equalsIgnoreCase(name) ? handle : null;
    }

    static String page(String handle) throws UnsupportedEncodingException {
        return "https://www.youtube.com/@" + URLEncoder.encode(handle, StandardCharsets.UTF_8.name());
    }

    static String fromPage(String html, String name, boolean verifyTitle) {
        String url = null, image = null, title = null;
        Matcher tags = META.matcher(html);
        while (tags.find()) {
            String tag = tags.group();
            Matcher property = PROPERTY.matcher(tag), content = CONTENT.matcher(tag);
            if (!property.find() || !content.find()) continue;
            String value = content.group(1).replace("&amp;", "&").replace("&#39;", "'").replace("&quot;", "\"");
            switch (property.group(1).toLowerCase(Locale.ROOT)) {
                case "og:url": if (url == null) url = value; break;
                case "og:image": if (image == null) image = value; break;
                case "og:title": if (title == null) title = value; break;
                default: break;
            }
            if (url != null && image != null && title != null) break;
        }
        if (url == null || !CHANNEL.matcher(url).matches() || image == null || !trusted(image)) return null;
        if (verifyTitle && (title == null || !compact(name).equals(compact(title)))) return null;
        return image;
    }

    static boolean trusted(String url) {
        try {
            URI uri = URI.create(url);
            return "https".equals(uri.getScheme()) && uri.getUserInfo() == null && uri.getPort() == -1 &&
                ("yt3.googleusercontent.com".equals(uri.getHost()) || "yt3.ggpht.com".equals(uri.getHost()));
        } catch (IllegalArgumentException e) { return false; }
    }
}
