package app.cohab.twa;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;

// An invisible stop the CoHab site uses from inside the app:
//   cohablive://<chore id>  a load was just started in CoHab: show its live countdown.
//   cohabnotify://ask       notifications are off: ask again, or open CoHab's notification settings.
// It closes right away, so CoHab stays on screen underneath.
public class Handoff extends Activity {
    static final int ASK = 8;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Uri d = getIntent() == null ? null : getIntent().getData();
        String scheme = d == null ? "" : String.valueOf(d.getScheme());
        if ("cohablive".equals(scheme)) {
            String id = d.getHost();
            if (id != null && id.matches("[0-9a-fA-F-]{36}")) {
                try {
                    startService(new Intent(this, CountdownService.class).putExtra("kind", "tap").putExtra("id", id));
                } catch (Exception ignored) {}
            }
            done();
            return;
        }
        if ("cohabnotify".equals(scheme)) {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED
                    && (shouldShowRequestPermissionRationale("android.permission.POST_NOTIFICATIONS")
                        || !getSharedPreferences("cohab", MODE_PRIVATE).getBoolean("asked_notify", false))) {
                getSharedPreferences("cohab", MODE_PRIVATE).edit().putBoolean("asked_notify", true).apply();
                requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, ASK);
                return;
            }
            openSettings();
            done();
            return;
        }
        done();
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        // Turned down again (Android stops asking after twice): go straight to the switch.
        if (results.length == 0 || results[0] != PackageManager.PERMISSION_GRANTED) openSettings();
        done();
    }

    private void openSettings() {
        try {
            Intent i = Build.VERSION.SDK_INT >= 26
                ? new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())
                : new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
            startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) {}
    }

    private void done() {
        finish();
        overridePendingTransition(0, 0);
    }
}
