package id.rafeeds;

import android.content.Context;
import android.net.Uri;
import androidx.annotation.OptIn;
import androidx.media3.common.AudioAttributes;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.datasource.BaseDataSource;
import androidx.media3.datasource.DataSpec;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.ProgressiveMediaSource;
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy;
import androidx.media3.extractor.Extractor;
import androidx.media3.extractor.mkv.MatroskaExtractor;
import androidx.media3.extractor.mp4.Mp4Extractor;
import androidx.media3.extractor.mp4.FragmentedMp4Extractor;
import java.io.IOException;

/** MKV dialirkan lewat ekstraktor Matroska Media3 dan dekoder Android. */
@OptIn(markerClass = UnstableApi.class)
final class MkvPlayer {
    static ExoPlayer createPlayer(Context context, MkvRangeSource source, boolean focus, boolean mp4) {
        DefaultLoadControl buffers = new DefaultLoadControl.Builder()
            .setBufferDurationsMs(10000, 30000, 1000, 2500)
            .setTargetBufferBytes(16 * 1024 * 1024)
            .build();
        ExoPlayer video = new ExoPlayer.Builder(context).setLoadControl(buffers).build();
        video.setAudioAttributes(new AudioAttributes.Builder().setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build(), focus);
        ProgressiveMediaSource.Factory media = new ProgressiveMediaSource.Factory(
            () -> new RangedDataSource(source), () -> mp4 ? new Extractor[] { new Mp4Extractor(), new FragmentedMp4Extractor() }
                : new Extractor[] { new MatroskaExtractor() });
        media.setLoadErrorHandlingPolicy(new DefaultLoadErrorHandlingPolicy(2));
        // URI ini hanya dipakai untuk identitas MediaItem. Bytes diambil oleh DriveGate.
        video.setMediaSource(media.createMediaSource(MediaItem.fromUri(mp4 ? "rafeeds:///video.mp4" : "rafeeds:///video.mkv")));
        return video;
    }

    /** Mengubah pembacaan berurutan dan seek Media3 menjadi pembacaan byte 64-bit. */
    private static final class RangedDataSource extends BaseDataSource {
        private final MkvRangeSource source;
        private Uri uri;
        private long position, remaining;

        RangedDataSource(MkvRangeSource source) {
            super(true);
            this.source = source;
        }

        @Override public long open(DataSpec spec) throws IOException {
            transferInitializing(spec);
            position = spec.position;
            if (position > source.size()) throw new IOException("Posisi berkas MKV di luar batas");
            remaining = source.size() - position;
            if (spec.length != C.LENGTH_UNSET) remaining = Math.min(remaining, spec.length);
            uri = spec.uri;
            transferStarted(spec);
            return spec.length == C.LENGTH_UNSET ? remaining : spec.length;
        }

        @Override public int read(byte[] out, int offset, int wanted) throws IOException {
            if (wanted == 0) return 0;
            if (remaining == 0) return C.RESULT_END_OF_INPUT;
            int n = source.readAt(position, out, offset, (int) Math.min(wanted, remaining));
            if (n == -1) throw new IOException("Berkas MKV terputus");
            position += n;
            remaining -= n;
            bytesTransferred(n);
            return n;
        }

        @Override public Uri getUri() { return uri; }

        @Override public void close() {
            if (uri != null) {
                uri = null;
                transferEnded();
            }
        }
    }
}
