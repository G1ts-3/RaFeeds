package id.rafeeds;

public final class YouTubeFaceTest {
    private static final String IMAGE = "https://yt3.googleusercontent.com/fixture=s900-no-rj";
    private static final String CHANNEL = "https://www.youtube.com/channel/UC0123456789abcdefghijAB";

    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }

    private static String html(String url, String image, String title) {
        return "<meta property=\"og:title\" content=\"" + title + "\">"
            + "<meta content=\"" + image + "\" property=\"og:image\">"
            + "<meta property=\"og:url\" content=\"" + url + "\">";
    }

    public static void main(String[] args) throws Exception {
        check(YouTubeFace.valid("Nara_Kota"), "nama arsip");
        check(YouTubeFace.valid("Kanal すし"), "nama Unicode");
        check(!YouTubeFace.valid("../rahasiaku"), "input path");
        check(YouTubeFace.page("東京").equals("https://www.youtube.com/@%E6%9D%B1%E4%BA%AC"), "encoding");
        check("Nara_Kota".equals(YouTubeFace.exactHandle("Nara_Kota")), "handle asli");
        check("narakota".equals(YouTubeFace.alternateHandle("Nara_Kota")), "nama di arsip");
        check(YouTubeFace.alternateHandle("@Nara_Kota") == null, "handle eksplisit tidak ditebak");
        check(IMAGE.equals(YouTubeFace.fromPage(html(CHANNEL, IMAGE, "Nara Kota"), "Nara_Kota", true)), "foto cocok");
        check(YouTubeFace.fromPage(html(CHANNEL, IMAGE, "Nara Kota Lain"), "Nara_Kota", true) == null, "beda kanal");
        check(YouTubeFace.fromPage(html("https://www.youtube.com/watch?v=1", IMAGE, "Nara Kota"), "Nara_Kota", true) == null, "halaman video");
        check(YouTubeFace.fromPage(html(CHANNEL, "https://yt3.googleusercontent.com.bad.test/fake", "Nara Kota"), "Nara_Kota", true) == null, "CDN palsu");
        check(!YouTubeFace.trusted("https://nara@yt3.googleusercontent.com/fake"), "URL dengan kredensial");
        System.out.println("YouTubeFace OK");
    }
}
