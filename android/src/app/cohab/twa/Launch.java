package app.cohab.twa;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.net.Uri;
import android.os.Bundle;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import java.util.Arrays;

// CoHab as an Android app: opens cohabapp.vercel.app full screen in Chrome (a Trusted Web
// Activity, so the site and the app share sign-in, notifications and updates). It also owns
// cohab:// addresses, so NFC tags written that way open with one tap, no "Open link?" prompt.
public class Launch extends Activity {
    static final String SITE = "https://cohabapp.vercel.app";
    // Keep in step with versionCode in AndroidManifest.xml and LATEST_APP in lib/app-version.ts.
    static final int VERSION = 6;
    private CustomTabsServiceConnection conn;
    boolean launched;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        // Android 13+: ask once to show notifications (for countdowns), then carry on.
        if (Build.VERSION.SDK_INT >= 33 && b == null && Intent.ACTION_MAIN.equals(getIntent().getAction())
                && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED
                && !getSharedPreferences("cohab", MODE_PRIVATE).getBoolean("asked_notify", false)) {
            getSharedPreferences("cohab", MODE_PRIVATE).edit().putBoolean("asked_notify", true).apply();
            requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, 7);
            return;
        }
        open(getIntent());
    }

    @Override public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        open(getIntent());
    }

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        launched = false;
        open(i);
    }

    // cohab://tag/123 -> https://cohabapp.vercel.app/tag/123 (only CoHab's own site, ever).
    static Uri target(Intent i) {
        Uri d = i == null ? null : i.getData();
        if (d == null) return Uri.parse(SITE + "/?from=app&v=" + VERSION);
        if ("cohab".equals(d.getScheme())) {
            String rest = (d.getHost() == null ? "" : "/" + d.getHost()) + (d.getEncodedPath() == null ? "" : d.getEncodedPath());
            String q = d.getEncodedQuery();
            return Uri.parse(SITE + rest + "?" + (q == null ? "" : q + "&") + "from=app&v=" + VERSION);
        }
        if ("https".equals(d.getScheme()) && "cohabapp.vercel.app".equals(d.getHost())) return d;
        return Uri.parse(SITE);
    }

    private void open(Intent intent) {
        final Uri url = target(intent);
        watchForCountdown(intent);
        String chrome = CustomTabsClient.getPackageName(this, Arrays.asList("com.android.chrome", "com.chrome.beta", "com.chrome.dev"), true);
        if (chrome == null) chrome = CustomTabsClient.getPackageName(this, null);
        if (chrome == null) {
            // No browser that can host it: just open the page.
            startActivity(new Intent(Intent.ACTION_VIEW, url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
            return;
        }
        if (conn != null) {
            try { unbindService(conn); } catch (Exception ignored) {}
        }
        conn = new Conn(this, url);
        if (!CustomTabsClient.bindCustomTabsService(this, chrome, conn)) {
            startActivity(new Intent(Intent.ACTION_VIEW, url).setPackage(chrome));
            finish();
        }
    }

    // A tag tap (cohab://tap/…, tag/…, t/…) may start a countdown: look for it in the background.
    private void watchForCountdown(Intent intent) {
        Uri d = intent == null ? null : intent.getData();
        if (d == null) return;
        String kind, path;
        if ("cohab".equals(d.getScheme())) {
            kind = d.getHost();
            path = d.getPath() == null ? "" : d.getPath().replace("/", "");
        } else if ("https".equals(d.getScheme()) && "cohabapp.vercel.app".equals(d.getHost()) && d.getPathSegments().size() == 2) {
            // Tags written from a browser hold the web address: same thing.
            kind = d.getPathSegments().get(0);
            path = d.getPathSegments().get(1);
        } else return;
        if (kind == null || path.isEmpty() || !(kind.equals("tap") || kind.equals("tag") || kind.equals("t"))) return;
        try {
            startService(new Intent(this, CountdownService.class).putExtra("kind", kind).putExtra("id", path));
        } catch (Exception ignored) {
            // Background start not allowed right now: the countdown still shows in CoHab.
        }
    }

    @Override protected void onDestroy() {
        if (conn != null) {
            try { unbindService(conn); } catch (Exception ignored) {}
        }
        super.onDestroy();
    }

    // Named, not anonymous: the Android dexer used here trips on anonymous classes.
    static final class Conn extends CustomTabsServiceConnection {
        private final Launch host;
        private final Uri url;
        Conn(Launch host, Uri url) { this.host = host; this.url = url; }

        @Override public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            if (host.launched) return;
            host.launched = true;
            client.warmup(0);
            CustomTabsSession session = client.newSession(null);
            // Android's own bars follow the phone's light or dark mode, so they sit under CoHab's
            // tab bar without a cream strip in dark mode.
            int bg = 0xFFF3EBD6;
            int night = 0xFF161B24;
            new TrustedWebActivityIntentBuilder(url)
                .setColorScheme(CustomTabsIntent.COLOR_SCHEME_SYSTEM)
                .setDefaultColorSchemeParams(new CustomTabColorSchemeParams.Builder().setToolbarColor(bg).setNavigationBarColor(bg).setNavigationBarDividerColor(bg).build())
                .setColorSchemeParams(CustomTabsIntent.COLOR_SCHEME_DARK, new CustomTabColorSchemeParams.Builder().setToolbarColor(night).setNavigationBarColor(night).setNavigationBarDividerColor(night).build())
                .build(session)
                .launchTrustedWebActivity(host);
            host.finish();
        }

        @Override public void onServiceDisconnected(ComponentName name) {}
    }
}
