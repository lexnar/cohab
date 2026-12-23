package app.cohab.twa;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.DateFormat;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONObject;

// After a tag tap, asks CoHab whether that tap started a countdown (the washer). If it did,
// shows a live "Washer · 41:12" countdown in the notification shade that clears itself when
// time is up (CoHab's own "Washer is done" notification takes over from there).
public class CountdownService extends Service {
    static final String CHANNEL = "countdowns";

    @Override public IBinder onBind(Intent i) { return null; }

    @Override public int onStartCommand(final Intent intent, int flags, final int startId) {
        final String kind = intent == null ? null : intent.getStringExtra("kind");
        final String id = intent == null ? null : intent.getStringExtra("id");
        if (kind == null || id == null) { stopSelf(startId); return START_NOT_STICKY; }
        new Thread(new Look(this, kind, id, startId)).start();
        return START_NOT_STICKY;
    }

    private JSONObject fetch(String kind, String id) throws Exception {
        URL url = new URL(Launch.SITE + "/api/countdown?kind=" + Uri.encode(kind) + "&id=" + Uri.encode(id));
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setConnectTimeout(8000);
        conn.setReadTimeout(8000);
        try {
            if (conn.getResponseCode() != 200) return null;
            InputStream in = conn.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            JSONObject root = new JSONObject(out.toString("UTF-8"));
            return root.isNull("countdown") ? null : root.getJSONObject("countdown");
        } finally {
            conn.disconnect();
        }
    }

    private void show(JSONObject c) throws Exception {
        String label = c.optString("label", "Timer");
        long ends = parseIso(c.getString("ends_at"));
        long left = ends - System.currentTimeMillis();
        if (left <= 0) return;
        String next = c.isNull("next") ? null : c.optString("next", null);
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Countdowns", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Washer, dryer and other countdowns while they run");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        DateFormat clock = DateFormat.getTimeInstance(DateFormat.SHORT);
        String text = "Done around " + clock.format(new Date(ends)) + (next != null ? " · then " + next : "");
        PendingIntent open = PendingIntent.getActivity(this, 0,
            new Intent(this, Launch.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(label)
            .setContentText(text)
            .setWhen(ends)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(open)
            .setCategory(Notification.CATEGORY_PROGRESS);
        if (Build.VERSION.SDK_INT >= 24) b.setChronometerCountDown(true);
        if (Build.VERSION.SDK_INT >= 26) b.setTimeoutAfter(left);
        nm.notify(c.optString("id", label).hashCode(), b.build());
    }

    static long parseIso(String s) throws Exception {
        // e.g. 2026-12-23T05:40:00.123+00:00 or ...Z
        String t = s.replace("Z", "+00:00");
        int plus = Math.max(t.lastIndexOf('+'), t.lastIndexOf('-'));
        String base = t.substring(0, plus);
        String zone = t.substring(plus);
        if (base.contains(".")) base = base.substring(0, base.indexOf('.'));
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("GMT" + zone));
        return f.parse(base).getTime();
    }

    // Named, not anonymous: the Android dexer used here trips on anonymous classes.
    static final class Look implements Runnable {
        private final CountdownService svc;
        private final String kind, id;
        private final int startId;
        Look(CountdownService svc, String kind, String id, int startId) { this.svc = svc; this.kind = kind; this.id = id; this.startId = startId; }

        @Override public void run() {
            try {
                // The tap is being logged in Chrome right now; give it a moment, then look.
                for (int i = 0; i < 8; i++) {
                    Thread.sleep(i == 0 ? 2500 : 2000);
                    JSONObject c = svc.fetch(kind, id);
                    if (c != null) { svc.show(c); break; }
                }
            } catch (Exception ignored) {
            } finally {
                svc.stopSelf(startId);
            }
        }
    }
}
