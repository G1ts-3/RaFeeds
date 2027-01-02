package id.rafeeds;

import android.content.Context;
import android.graphics.Color;
import android.view.Gravity;
import android.view.TextureView;
import android.view.View;
import android.widget.FrameLayout;
import androidx.annotation.OptIn;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.C;
import androidx.media3.common.Player;
import androidx.media3.common.VideoSize;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.ui.AspectRatioFrameLayout;
import org.json.JSONException;
import org.json.JSONObject;

/** Permukaan video di atas bagian media kartu WebView. Input tetap diterima kartu. */
@OptIn(markerClass = UnstableApi.class)
final class MkvPreview {
    final String key;
    private final MkvRangeSource source;
    private final FrameLayout host;
    private final FrameLayout surface;
    private final AspectRatioFrameLayout picture;
    private final ExoPlayer player;

    MkvPreview(String key, FrameLayout host, MkvRangeSource source, boolean preview, boolean mp4) {
        this.key = key;
        this.host = host;
        this.source = source;
        Context context = host.getContext();
        surface = new FrameLayout(context);
        surface.setAlpha(preview ? 0 : 1);
        if (!preview) surface.setBackgroundColor(Color.BLACK);
        surface.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        picture = new AspectRatioFrameLayout(context);
        surface.addView(picture, new FrameLayout.LayoutParams(-1, -1, Gravity.CENTER));
        TextureView texture = new TextureView(context);
        picture.addView(texture, new FrameLayout.LayoutParams(-1, -1));
        player = MkvPlayer.createPlayer(context, source, !preview, mp4);
        if (preview) player.setRepeatMode(Player.REPEAT_MODE_ONE);
        player.setVolume(0);
        player.setVideoTextureView(texture);
        player.addListener(new Player.Listener() {
            @Override public void onVideoSizeChanged(VideoSize size) {
                if (size.width > 0 && size.height > 0)
                    picture.setAspectRatio((float) size.width * size.pixelWidthHeightRatio / size.height);
            }

            @Override public void onRenderedFirstFrame() {
                surface.setAlpha(1);
                if (BuildConfig.DEBUG) android.util.Log.d("RaMkv", "inline frame");
            }

            @Override public void onPlayerError(PlaybackException error) {
                if (preview) surface.setAlpha(0);
            }
        });
        if (preview) host.addView(surface, new FrameLayout.LayoutParams(1, 1));
        else host.addView(surface, 0, new FrameLayout.LayoutParams(1, 1));
    }

    void start(long position) { if (position > 0) player.seekTo(position); player.prepare(); }

    void place(int x, int y, int width, int height, boolean muted, boolean playing, boolean fill) {
        boolean visible = width > 0 && height > 0;
        surface.setVisibility(visible ? View.VISIBLE : View.INVISIBLE);
        if (visible) {
            FrameLayout.LayoutParams size = new FrameLayout.LayoutParams(width, height);
            size.leftMargin = x;
            size.topMargin = y;
            surface.setLayoutParams(size);
        }
        picture.setResizeMode(fill ? AspectRatioFrameLayout.RESIZE_MODE_ZOOM : AspectRatioFrameLayout.RESIZE_MODE_FIT);
        player.setVolume(muted ? 0 : 1);
        if (!visible || !playing) player.pause();
        else if (!player.getPlayWhenReady() && player.getPlayerError() == null) player.play();
    }

    void seek(long time) { if (time >= 0) player.seekTo(time); }

    JSONObject state() throws JSONException {
        int state = player.getPlaybackState();
        PlaybackException error = player.getPlayerError();
        long duration = player.getDuration();
        JSONObject data = new JSONObject().put("time", player.getCurrentPosition() / 1000.0)
            .put("duration", duration == C.TIME_UNSET ? 0 : duration / 1000.0)
            .put("ready", state == Player.STATE_READY)
            .put("buffering", state == Player.STATE_BUFFERING)
            .put("ended", state == Player.STATE_ENDED);
        VideoSize size = player.getVideoSize();
        if (size.width > 0 && size.height > 0)
            data.put("width", Math.round(size.width * size.pixelWidthHeightRatio)).put("height", size.height);
        if (error != null) data.put("error", error.errorCode >= 2000 && error.errorCode < 3000
            ? "Sambungan ke berkas MKV terputus." : "Video MKV tidak bisa diputar pada perangkat ini.");
        return data;
    }

    void close() {
        source.stop();
        player.release();
        host.removeView(surface);
        new Thread(source::close, "mkv-preview-close").start();
    }
}
