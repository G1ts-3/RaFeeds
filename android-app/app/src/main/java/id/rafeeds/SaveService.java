package id.rafeeds;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;

/** Menjaga unduhan besar tetap berjalan saat aplikasi ditinggal, dengan notifikasi kemajuannya. */
public final class SaveService extends Service {
    private static final int LIVE = 1;
    private static final String CHANNEL = "unduhan", CANCEL = "batal";
    private static volatile SaveService running;
    private static volatile SaveGate.Item current;
    private static long shown;
    private static int finished = 10;
    private PowerManager.WakeLock awake;

    static void begin(Activity activity, SaveGate.Item item) {
        current = item;
        if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            activity.requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 74);
        }
        Context app = activity.getApplicationContext();
        // Bila aplikasi sudah di latar belakang, Android bisa menolak. Unduhannya tetap dicoba.
        try { app.startForegroundService(new Intent(app, SaveService.class)); }
        catch (IllegalStateException ignored) { }
    }

    static void progress(Context app, SaveGate.Item item) {
        if (running == null || SystemClock.elapsedRealtime() - shown < 900) return;
        shown = SystemClock.elapsedRealtime();
        manager(app).notify(LIVE, live(app, item));
    }

    /** Mematikan layanan bila antrean sudah kosong. */
    static void settle() {
        SaveService s = running;
        if (s != null && !SaveGate.busy()) s.finish();
    }

    static void report(Context app, SaveGate.Item item) {
        if ("cancelled".equals(item.state)) return;
        boolean ok = "done".equals(item.state);
        Notification.Builder n = builder(app).setSmallIcon(ok ? android.R.drawable.stat_sys_download_done
                : android.R.drawable.stat_notify_error)
            .setContentTitle(ok ? "Unduhan selesai" : "Unduhan gagal").setContentText(item.name).setAutoCancel(true);
        if (ok && item.uri != null) {
            Intent open = new Intent(Intent.ACTION_VIEW).setDataAndType(item.uri, item.type)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            n.setContentIntent(PendingIntent.getActivity(app, finished, open, PendingIntent.FLAG_IMMUTABLE));
        }
        manager(app).notify(finished++, n.build());
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (intent != null && CANCEL.equals(intent.getAction())) SaveGate.cancel();
        SaveGate.Item item = current;
        Notification n = item == null ? builder(this).setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("Mengunduh").build() : live(this, item);
        if (Build.VERSION.SDK_INT >= 29) startForeground(LIVE, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        else startForeground(LIVE, n);
        running = this;
        if (awake == null) {
            awake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "rafeeds:unduhan");
            awake.acquire(3 * 3600 * 1000L);
        }
        // Unduhan bisa selesai sebelum layanan ini sempat menyala.
        if (!SaveGate.busy()) finish();
        return START_NOT_STICKY;
    }

    private void finish() {
        running = null;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    /** Android 15 membatasi lama layanan jenis ini. */
    @Override public void onTimeout(int id, int type) {
        SaveGate.cancel();
        finish();
    }

    @Override public void onDestroy() {
        running = null;
        if (awake != null && awake.isHeld()) awake.release();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }

    private static NotificationManager manager(Context app) {
        return app.getSystemService(NotificationManager.class);
    }

    private static Notification.Builder builder(Context app) {
        manager(app).createNotificationChannel(
            new NotificationChannel(CHANNEL, "Unduhan", NotificationManager.IMPORTANCE_LOW));
        return new Notification.Builder(app, CHANNEL);
    }

    private static Notification live(Context app, SaveGate.Item item) {
        PendingIntent stop = PendingIntent.getService(app, 0,
            new Intent(app, SaveService.class).setAction(CANCEL), PendingIntent.FLAG_IMMUTABLE);
        PendingIntent open = PendingIntent.getActivity(app, 1,
            new Intent(app, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE);
        int percent = item.total > 0 ? (int) (item.done * 100 / item.total) : 0;
        return builder(app).setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("Mengunduh · " + percent + "%").setContentText(item.name)
            .setProgress(100, percent, item.total <= 0).setOngoing(true).setOnlyAlertOnce(true).setContentIntent(open)
            .addAction(new Notification.Action.Builder(null, "Batal", stop).build()).build();
    }
}
